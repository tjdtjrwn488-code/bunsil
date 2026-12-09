import { FormEvent, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { CheckCircle2, PackageCheck, Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';

export type LostItemStatus = '보관중' | '반환 완료';

export interface LostItemRecord {
  id: string;
  itemName: string;
  category: string;
  foundLocation: string;
  status: LostItemStatus;
  ownerId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

interface LostItemRegistryProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  authBusy: boolean;
  authError: string | null;
}

const CATEGORY_SUGGESTIONS = [
  '전자기기',
  '지갑·카드',
  '가방·의류',
  '학용품·도서',
  '우산·생활용품',
  '열쇠·액세서리',
  '기타',
];

const MAX_ITEM_NAME = 80;
const MAX_CATEGORY = 40;
const MAX_LOCATION = 100;

export function LostItemRegistry({
  user,
  authReady,
  onSignIn,
  authBusy,
  authError,
}: LostItemRegistryProps) {
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('');
  const [foundLocation, setFoundLocation] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [items, setItems] = useState<LostItemRecord[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [filterStatus, setFilterStatus] = useState<'전체' | LostItemStatus>('전체');

  // Async boundary error bridge for ErrorBoundary
  const [fatalError, setFatalError] = useState<Error | null>(null);
  if (fatalError) {
    throw fatalError;
  }

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) {
      setItems([]);
      setLoadingList(false);
      return;
    }

    setLoadingList(true);
    const collectionPath = 'lostItems';
    const liveQuery = query(
      collection(db, collectionPath),
      where('ownerId', '==', uid),
      limit(100),
    );

    const unsubscribe = onSnapshot(
      liveQuery,
      (snapshot) => {
        const loaded: LostItemRecord[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            itemName: String(data.itemName ?? ''),
            category: String(data.category ?? ''),
            foundLocation: String(data.foundLocation ?? ''),
            status: data.status === '반환 완료' ? '반환 완료' : '보관중',
            ownerId: String(data.ownerId ?? ''),
            createdAt: (data.createdAt as Timestamp | null) ?? null,
            updatedAt: (data.updatedAt as Timestamp | null) ?? null,
          };
        });

        loaded.sort((a, b) => {
          const aTime = a.createdAt ? a.createdAt.toMillis() : Date.now();
          const bTime = b.createdAt ? b.createdAt.toMillis() : Date.now();
          return bTime - aTime;
        });

        setItems(loaded);
        setLoadingList(false);
      },
      (error) => {
        setLoadingList(false);
        try {
          handleFirestoreError(error, OperationType.LIST, collectionPath);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      },
    );

    return unsubscribe;
  }, [authReady, uid]);

  const counts = useMemo(() => {
    const active = items.filter((item) => item.status === '보관중').length;
    const returned = items.filter((item) => item.status === '반환 완료').length;
    return { total: items.length, active, returned };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filterStatus === '전체') return items;
    return items.filter((item) => item.status === filterStatus);
  }, [items, filterStatus]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    if (!user) {
      setFormError('Firebase Firestore에 저장하려면 먼저 Google 계정으로 로그인해 주세요.');
      return;
    }

    const trimmedName = itemName.trim().slice(0, MAX_ITEM_NAME);
    const trimmedCategory = category.trim().slice(0, MAX_CATEGORY);
    const trimmedLocation = foundLocation.trim().slice(0, MAX_LOCATION);

    if (!trimmedName || !trimmedCategory || !trimmedLocation) {
      setFormError('물품명, 분류, 발견 장소를 모두 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    const collectionPath = 'lostItems';
    try {
      await addDoc(collection(db, collectionPath), {
        itemName: trimmedName,
        category: trimmedCategory,
        foundLocation: trimmedLocation,
        status: '보관중',
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setItemName('');
      setCategory('');
      setFoundLocation('');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, collectionPath);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMarkReturned(item: LostItemRecord) {
    if (!user || item.status === '반환 완료') return;
    setUpdatingId(item.id);
    const docPath = `lostItems/${item.id}`;
    try {
      await updateDoc(doc(db, 'lostItems', item.id), {
        status: '반환 완료',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, docPath);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete(item: LostItemRecord) {
    if (!user) return;
    setDeletingId(item.id);
    const docPath = `lostItems/${item.id}`;
    try {
      await deleteDoc(doc(db, 'lostItems', item.id));
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    } finally {
      setDeletingId(null);
    }
  }

  function formatTimestamp(ts: Timestamp | null): string {
    if (!ts) return '방금 등록';
    const d = ts.toDate();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  }

  return (
    <section
      id="registry"
      aria-labelledby="registry-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <h2 id="registry-heading" className="text-lg font-semibold text-slate-900">
            기능 A. 분실물 등록 · 목록
          </h2>
          <p className="text-sm text-slate-500">
            등록 시 기본 상태는 ‘보관중’으로 Firestore에 저장됩니다.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500 font-mono-num">
          <span>전체 {counts.total}</span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-700 font-medium">보관중 {counts.active}</span>
          <span aria-hidden="true">·</span>
          <span>반환 완료 {counts.returned}</span>
        </div>
      </div>

      {authReady && !user && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-800">
              Firebase Firestore 연동을 위해 로그인이 필요합니다
            </p>
            <p className="text-xs text-slate-500">
              Google 로그인 후 등록한 분실물 목록이 데이터베이스에 안전하게 저장됩니다.
            </p>
            {authError && (
              <p className="text-xs text-rose-600 pt-1">{authError}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void onSignIn()}
            disabled={authBusy}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {authBusy ? '로그인 중...' : 'Google로 로그인'}
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="item-name" className="block text-sm font-medium text-slate-700">
              물품명
            </label>
            <input
              id="item-name"
              name="itemName"
              type="text"
              required
              maxLength={MAX_ITEM_NAME}
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="예: 검정 장우산"
              className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 placeholder:text-slate-400"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="item-category" className="block text-sm font-medium text-slate-700">
              분류
            </label>
            <input
              id="item-category"
              name="category"
              type="text"
              list="lost-category-suggestions"
              required
              maxLength={MAX_CATEGORY}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="예: 우산·생활용품"
              className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 placeholder:text-slate-400"
            />
            <datalist id="lost-category-suggestions">
              {CATEGORY_SUGGESTIONS.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="found-location" className="block text-sm font-medium text-slate-700">
              발견 장소
            </label>
            <input
              id="found-location"
              name="foundLocation"
              type="text"
              required
              maxLength={MAX_LOCATION}
              value={foundLocation}
              onChange={(e) => setFoundLocation(e.target.value)}
              placeholder="예: 본관 1층 로비"
              className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 placeholder:text-slate-400"
            />
          </div>
        </div>

        {formError && (
          <p role="alert" className="text-sm text-rose-600">
            {formError}
          </p>
        )}

        <div className="flex items-center justify-between gap-4 pt-1">
          <p className="text-xs text-slate-500">
            개인정보 보호를 위해 이름·연락처·학번은 입력하지 않습니다.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? '등록 중...' : '등록하기'}</span>
          </button>
        </div>
      </form>

      <div className="border-t border-slate-200 pt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-800">등록된 분실물 목록</h3>
          <div
            role="group"
            aria-label="상태 필터"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {(['전체', '보관중', '반환 완료'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterStatus(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterStatus === tab
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {!authReady || loadingList ? (
          <div className="space-y-2.5" aria-busy="true" aria-label="목록 불러오는 중">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-16 bg-slate-100 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : !user ? (
          <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg">
            <p className="text-sm text-slate-500">
              로그인 후 등록된 분실물 목록을 조회할 수 있습니다.
            </p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg space-y-1">
            <p className="text-sm font-medium text-slate-700">
              {filterStatus === '전체'
                ? '등록된 분실물이 아직 없습니다.'
                : `‘${filterStatus}’ 상태의 분실물이 없습니다.`}
            </p>
            <p className="text-xs text-slate-500">
              위 입력칸에 물품명, 분류, 발견 장소를 입력하고 ‘등록하기’를 눌러주세요.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
            {filteredItems.map((item) => {
              const isReturned = item.status === '반환 완료';
              return (
                <li
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 bg-white hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`text-sm font-semibold truncate ${
                          isReturned ? 'text-slate-500 line-through' : 'text-slate-900'
                        }`}
                      >
                        {item.itemName}
                      </span>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          isReturned ? 'text-slate-500' : 'text-emerald-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.foundLocation}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{formatTimestamp(item.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {!isReturned ? (
                      <button
                        type="button"
                        onClick={() => void handleMarkReturned(item)}
                        disabled={updatingId === item.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <PackageCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{updatingId === item.id ? '처리 중...' : '반환 완료'}</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>반환 완료</span>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDelete(item)}
                      disabled={deletingId === item.id}
                      aria-label={`${item.itemName} 삭제`}
                      title="목록에서 삭제"
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

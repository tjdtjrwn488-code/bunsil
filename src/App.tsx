import { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, logOut, signInWithGoogle } from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LostItemRegistry } from './components/LostItemRegistry';
import { RetentionCalculator } from './components/RetentionCalculator';

function LostAndFoundWorkspace() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  async function handleSignIn() {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      const msg = error instanceof Error ? error.message : '로그인 중 오류가 발생했습니다.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Google 로그인에 실패했습니다. 팝업 차단 설정을 확인해 주세요.');
      }
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    setAuthBusy(true);
    try {
      await logOut();
    } finally {
      setAuthBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            분실물 보관 대장
          </a>

          <nav
            aria-label="주요 기능"
            className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#registry"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              분실물 등록·목록
            </a>
            <a
              href="#calculator"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              보관 기한 판정기
            </a>
          </nav>

          <div className="shrink-0">
            {!authReady ? (
              <span className="text-xs text-slate-400 whitespace-nowrap">확인 중</span>
            ) : user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={authBusy}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {authBusy ? '처리 중...' : '로그아웃'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={authBusy}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {authBusy ? '로그인 중...' : 'Google 로그인'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
            분실물 등록 · 보관 기한 관리
          </h1>
          <p className="text-sm text-slate-600">
            이름·연락처·학번 등 개인정보 입력 없이 습득 물품을 Firestore에 기록하고 보관 기한을 판정합니다.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7">
            <LostItemRegistry
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              authBusy={authBusy}
              authError={authError}
            />
          </div>
          <div className="lg:col-span-5">
            <RetentionCalculator />
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>분실물 보관 · 기한 관리 대장</span>
          <span>개인정보(이름·연락처·학번) 비수집 · 보관 기한은 연습용 가정</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LostAndFoundWorkspace />
    </ErrorBoundary>
  );
}

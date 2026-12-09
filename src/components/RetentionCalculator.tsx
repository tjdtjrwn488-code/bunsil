import { FormEvent, useState } from 'react';
import { AlertTriangle, Calculator, CheckCircle2 } from 'lucide-react';

interface CalculationResult {
  elapsedDays: number;
  retentionDays: number;
  isTransferTarget: boolean;
  remainingDays: number;
}

function getTodayDateString(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function parseUtcDateMillis(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return Date.UTC(year, month - 1, day);
}

export function RetentionCalculator() {
  const [acquiredDate, setAcquiredDate] = useState('');
  const [referenceDate, setReferenceDate] = useState(getTodayDateString);
  const [retentionDaysInput, setRetentionDaysInput] = useState('14');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<CalculationResult | null>(null);

  function handleCalculate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);

    if (!acquiredDate || !referenceDate || !retentionDaysInput.trim()) {
      setResult(null);
      setErrorMessage('습득일, 기준일, 보관 기한(일)을 모두 입력해 주세요.');
      return;
    }

    const acqMs = parseUtcDateMillis(acquiredDate);
    const refMs = parseUtcDateMillis(referenceDate);
    const retentionDays = Number(retentionDaysInput);

    if (acqMs === null || refMs === null) {
      setResult(null);
      setErrorMessage('올바른 날짜 형식을 선택해 주세요.');
      return;
    }

    if (!Number.isInteger(retentionDays) || retentionDays < 1) {
      setResult(null);
      setErrorMessage('보관 기한(일)은 1 이상의 정수로 입력해 주세요.');
      return;
    }

    const elapsedDays = Math.round((refMs - acqMs) / 86_400_000);

    if (elapsedDays < 0) {
      setResult(null);
      setErrorMessage('기준일은 습득일과 같거나 그 이후 날짜여야 합니다.');
      return;
    }

    const isTransferTarget = elapsedDays >= retentionDays;
    const remainingDays = isTransferTarget ? 0 : retentionDays - elapsedDays;

    setResult({
      elapsedDays,
      retentionDays,
      isTransferTarget,
      remainingDays,
    });
  }

  return (
    <section
      id="calculator"
      aria-labelledby="calculator-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
    >
      <div className="space-y-1 border-b border-slate-100 pb-4">
        <h2 id="calculator-heading" className="text-lg font-semibold text-slate-900">
          기능 B. 보관 기한 판정기
        </h2>
        <p className="text-sm text-slate-500">
          습득일과 기준일의 경과일을 계산해 보관 상태를 판정합니다.
        </p>
      </div>

      <form onSubmit={handleCalculate} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="acquired-date" className="block text-sm font-medium text-slate-700">
            습득일
          </label>
          <input
            id="acquired-date"
            name="acquiredDate"
            type="date"
            required
            value={acquiredDate}
            onChange={(e) => setAcquiredDate(e.target.value)}
            className="w-full h-10 px-3 text-sm font-mono-num text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="reference-date" className="block text-sm font-medium text-slate-700">
            기준일
          </label>
          <input
            id="reference-date"
            name="referenceDate"
            type="date"
            required
            value={referenceDate}
            onChange={(e) => setReferenceDate(e.target.value)}
            className="w-full h-10 px-3 text-sm font-mono-num text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="retention-days" className="block text-sm font-medium text-slate-700">
            보관 기한(일)
          </label>
          <input
            id="retention-days"
            name="retentionDays"
            type="number"
            min={1}
            step={1}
            required
            value={retentionDaysInput}
            onChange={(e) => setRetentionDaysInput(e.target.value)}
            placeholder="예: 14"
            className="w-full h-10 px-3 text-sm font-mono-num text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 placeholder:text-slate-400"
          />
        </div>

        {errorMessage && (
          <p role="alert" className="text-sm text-rose-600">
            {errorMessage}
          </p>
        )}

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
        >
          <Calculator className="w-4 h-4" aria-hidden="true" />
          <span>계산하기</span>
        </button>
      </form>

      {result && (
        <div
          aria-live="polite"
          className={`border rounded-lg p-4 space-y-3 ${
            result.isTransferTarget
              ? 'bg-amber-50/70 border-amber-300'
              : 'bg-emerald-50/70 border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">판정 결과</span>
            <span
              className={`inline-flex items-center gap-1.5 text-base font-bold ${
                result.isTransferTarget ? 'text-amber-800' : 'text-emerald-800'
              }`}
            >
              {result.isTransferTarget ? (
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{result.isTransferTarget ? '이관 대상' : '보관 중'}</span>
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-3 border-t border-slate-200/80 pt-3 text-sm">
            <div>
              <dt className="text-xs text-slate-500">경과일 (기준일 − 습득일)</dt>
              <dd className="text-base font-semibold text-slate-900 font-mono-num mt-0.5">
                {result.elapsedDays}일
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">
                {result.isTransferTarget ? '보관 기한' : '남은 일수'}
              </dt>
              <dd className="text-base font-semibold text-slate-900 font-mono-num mt-0.5">
                {result.isTransferTarget
                  ? `${result.retentionDays}일`
                  : `${result.remainingDays}일`}
              </dd>
            </div>
          </dl>
        </div>
      )}

      <p className="text-xs text-slate-400 border-t border-slate-100 pt-3">
        ※ 본 보관 기한 기준은 연습용 가정이며 실제 기관별 규정과 다를 수 있습니다.
      </p>
    </section>
  );
}

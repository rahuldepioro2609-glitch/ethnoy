import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Calculator,
  Calendar,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  History,
  IndianRupee,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';

interface PrivateTestHistoryWorkspaceProps {
  channelHandle: string;
  academyName?: string;
  onNotify: (kind: 'ok' | 'err', message: string) => void;
}

interface PrivateTestAttempt {
  id: string;
  studentName: string;
  studentEmail?: string;
  score: number;
  totalQuestions: number;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  timeTakenSeconds: number;
  revenuePaise: number;
  createdAt: string;
}

interface PrivateTestItem {
  id: string;
  name: string;
  subject: string;
  examLevel: string;
  shareSlug: string;
  serialNumber?: number | null;
  validityMode?: 'period' | 'days' | 'month' | 'lifetime';
  validityDays?: number | null;
  expiresAt?: string | null;
  isExpired?: boolean;
  isFree: boolean;
  pricePaise: number;
  durationMinutes: number;
  questionCount: number;
  sharedAt: string;
  attemptCount: number;
  avgPercentage: number;
  highestPercentage: number;
  avgTimeSeconds: number;
  revenuePaise: number;
  attempts: PrivateTestAttempt[];
}

interface RevenueBucket {
  date?: string;
  month?: string;
  label: string;
  attempts: number;
  paidAttempts: number;
  revenuePaise: number;
}

interface PrivateHistoryPayload {
  overview: {
    totalPrivateTests: number;
    freeTestsCount: number;
    paidTestsCount: number;
    totalAttempts: number;
    totalPaidAttempts: number;
    totalRevenuePaise: number;
    avgScorePercent: number;
    totalSystemGeneratedLinks?: number;
  };
  dailyRevenue: RevenueBucket[];
  monthlyRevenue: RevenueBucket[];
  tests: PrivateTestItem[];
}

function formatTimeMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDateIST(isoStr: string): string {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

function formatDateTimeIST(isoStr: string): string {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
}

function formatRupees(paise: number): string {
  const rs = Math.round(paise / 100);
  return `₹${rs.toLocaleString('en-IN')}`;
}

export const PrivateTestHistoryWorkspace: React.FC<PrivateTestHistoryWorkspaceProps> = ({
  channelHandle,
  academyName,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<PrivateHistoryPayload | null>(null);
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pricingFilter, setPricingFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [revenueView, setRevenueView] = useState<'daily' | 'monthly'>('daily');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Interactive Revenue Calculator state
  const [calcPriceInr, setCalcPriceInr] = useState<number>(49);
  const [calcStudentsPerDay, setCalcStudentsPerDay] = useState<number>(25);
  const [calcDaysPerMonth, setCalcDaysPerMonth] = useState<number>(22);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/mcq-studio/private-test-history', {
        credentials: 'same-origin',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || json?.error || 'Could not load Private Test History.');
      }
      const payload = json as PrivateHistoryPayload;
      setData(payload);
      if (payload.tests.length > 0) {
        setSelectedTestId((prev) =>
          prev && payload.tests.some((t) => t.id === prev) ? prev : payload.tests[0].id,
        );
        const paidTests = payload.tests.filter((t) => !t.isFree && t.pricePaise > 0);
        if (paidTests.length > 0) {
          const avgPrice = Math.round(
            paidTests.reduce((acc, t) => acc + t.pricePaise / 100, 0) / paidTests.length,
          );
          if (avgPrice > 0) setCalcPriceInr(avgPrice);
        }
      } else {
        setSelectedTestId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load private test history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const buildShareUrl = useCallback(
    (test: PrivateTestItem) => {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const rawBase = (channelHandle || academyName || 'academy').replace(/^@/, '').trim().toLowerCase();
      const handle = rawBase.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'academy';
      const rawCode = (test.shareSlug || test.id).trim();
      const code = /^t-[a-z0-9-]+$/i.test(rawCode) ? rawCode : `t-${rawCode.replace(/^t-/i, '')}`;
      return `${origin}/${handle}/${encodeURIComponent(code)}`;
    },
    [academyName, channelHandle],
  );

  const handleCopyLink = async (test: PrivateTestItem) => {
    const url = buildShareUrl(test);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(test.id);
      onNotify('ok', `Private share link copied for "${test.name}".`);
      window.setTimeout(() => setCopiedId((prev) => (prev === test.id ? null : prev)), 2000);
    } catch {
      onNotify('err', 'Could not copy link to clipboard.');
    }
  };

  const filteredTests = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.tests.filter((t) => {
      if (pricingFilter === 'free' && !t.isFree) return false;
      if (pricingFilter === 'paid' && t.isFree) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.examLevel.toLowerCase().includes(q)
      );
    });
  }, [data, pricingFilter, searchQuery]);

  const selectedTest = useMemo(() => {
    if (!data || !selectedTestId) return null;
    return data.tests.find((t) => t.id === selectedTestId) || null;
  }, [data, selectedTestId]);

  const scoreDistribution = useMemo(() => {
    const buckets = [
      { label: '0–39%', min: 0, max: 39, count: 0, color: 'bg-rose-500' },
      { label: '40–59%', min: 40, max: 59, count: 0, color: 'bg-amber-500' },
      { label: '60–79%', min: 60, max: 79, count: 0, color: 'bg-sky-500' },
      { label: '80–100%', min: 80, max: 100, count: 0, color: 'bg-emerald-500' },
    ];
    if (!selectedTest) return buckets;
    for (const a of selectedTest.attempts) {
      const b = buckets.find((x) => a.percentage >= x.min && a.percentage <= x.max);
      if (b) b.count += 1;
    }
    return buckets;
  }, [selectedTest]);

  const handleDownloadCsv = (test: PrivateTestItem) => {
    const headers = [
      'Rank',
      'Student Name',
      'Email ID',
      'Marks Obtained',
      'Max Marks',
      'Percentage (%)',
      'Correct',
      'Wrong',
      'Skipped',
      'Time Taken (mm:ss)',
      'Time Taken (sec)',
      'Submitted At (IST)',
    ];
    const sorted = [...test.attempts].sort(
      (a, b) => b.percentage - a.percentage || a.timeTakenSeconds - b.timeTakenSeconds,
    );
    const rows = sorted.map((a, idx) => [
      String(idx + 1),
      `"${a.studentName.replace(/"/g, '""')}"`,
      `"${(a.studentEmail || '').replace(/"/g, '""')}"`, 
      String(a.marksObtained),
      String(a.maxMarks),
      String(a.percentage),
      String(a.correctCount),
      String(a.wrongCount),
      String(a.skippedCount),
      formatTimeMMSS(a.timeTakenSeconds),
      String(a.timeTakenSeconds),
      `"${formatDateTimeIST(a.createdAt)}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${test.name.replace(/[^a-z0-9-_]+/gi, '_')}_report_card.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify('ok', 'Report card CSV downloaded.');
  };

  const overview = data?.overview || {
    totalPrivateTests: 0,
    freeTestsCount: 0,
    paidTestsCount: 0,
    totalAttempts: 0,
    totalPaidAttempts: 0,
    totalRevenuePaise: 0,
    avgScorePercent: 0,
  };

  const freePct =
    overview.totalPrivateTests > 0
      ? Math.round((overview.freeTestsCount / overview.totalPrivateTests) * 100)
      : 0;
  const paidPct = overview.totalPrivateTests > 0 ? 100 - freePct : 0;

  const activeRevenueSeries =
    revenueView === 'daily' ? data?.dailyRevenue || [] : data?.monthlyRevenue || [];
  const maxSeriesRevenuePaise = Math.max(
    100,
    ...activeRevenueSeries.map((b) => b.revenuePaise),
  );

  // Calculator projections
  const projectedDailyInr = Math.max(0, calcPriceInr) * Math.max(0, calcStudentsPerDay);
  const projectedMonthlyInr = projectedDailyInr * Math.max(1, Math.min(31, calcDaysPerMonth));
  const projectedYearlyInr = projectedMonthlyInr * 12;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#DDD0FF] bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#4F46E5] text-white shadow-sm">
            <History className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-black text-[#1E103C]">Private Test History & Revenue</h2>
            <p className="text-xs font-semibold text-[#5B4E7A]">
              Track Free vs Paid private links, day-wise & month-wise revenue, serial numbers, and student report cards.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {typeof overview.totalSystemGeneratedLinks === 'number' && overview.totalSystemGeneratedLinks > 0 && (
            <span className="rounded-xl border border-[#DDD0FF] bg-[#FAF8FF] px-3 py-2 text-xs font-black text-[#4C1D95]">
              System Serial #{overview.totalSystemGeneratedLinks}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadHistory()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD0FF] bg-[#F5F0FF] px-3.5 py-2 text-xs font-extrabold text-[#5B21B6] hover:bg-[#EDE5FF] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-[#DDD0FF] bg-white py-16">
          <Loader2 className="h-7 w-7 animate-spin text-[#7C3AED]" />
          <p className="mt-2.5 text-xs font-bold text-[#5B4E7A]">Loading private test history...</p>
        </div>
      ) : errorMsg ? (
        <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-bold text-rose-700">
          {errorMsg}
        </div>
      ) : (
        <>
          {/* TOP ANALYTICS: Free vs Paid Graph + Paid Revenue Day/Month Graph & Calculator */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Card 1: Free vs Paid Private Tests Graph */}
            <div className="xl:col-span-5 rounded-3xl border border-[#DDD0FF] bg-white p-5 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-black text-[#1E103C]">
                    <BarChart3 className="h-4 w-4 text-[#7C3AED]" />
                    Free vs Paid Private Tests
                  </h3>
                  <span className="rounded-full bg-[#F5F0FF] px-2.5 py-0.5 text-[11px] font-extrabold text-[#6D28D9]">
                    Total: {overview.totalPrivateTests}
                  </span>
                </div>

                {/* Donut + Legend Visual */}
                <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row">
                  <div
                    className="relative flex h-32 w-32 shrink-0 items-center justify-center rounded-full shadow-inner"
                    style={{
                      background:
                        overview.totalPrivateTests > 0
                          ? `conic-gradient(#10B981 0% ${freePct}%, #F59E0B ${freePct}% 100%)`
                          : '#E2E8F0',
                    }}
                  >
                    <div className="flex h-22 w-22 flex-col items-center justify-center rounded-full bg-white text-center shadow-sm">
                      <span className="text-2xl font-black text-[#1E103C]">
                        {overview.totalPrivateTests}
                      </span>
                      <span className="text-[10px] font-bold uppercase text-slate-500">
                        Tests
                      </span>
                    </div>
                  </div>

                  <div className="w-full flex-1 space-y-3">
                    <div>
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <span className="flex items-center gap-1.5 text-emerald-700">
                          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                          Free Tests
                        </span>
                        <span className="text-slate-900">
                          {overview.freeTestsCount} ({freePct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${freePct}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <span className="flex items-center gap-1.5 text-amber-700">
                          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                          Paid Tests
                        </span>
                        <span className="text-slate-900">
                          {overview.paidTestsCount} ({paidPct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-amber-500 transition-all"
                          style={{ width: `${paidPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2.5 border-t border-slate-100 pt-4">
                <div className="rounded-2xl bg-[#F8F5FF] p-3 text-center">
                  <p className="text-[10px] font-bold uppercase text-[#5B4E7A]">Attempts</p>
                  <p className="mt-0.5 text-lg font-black text-[#1E103C]">
                    {overview.totalAttempts}
                  </p>
                </div>
                <div className="rounded-2xl bg-amber-50 p-3 text-center">
                  <p className="text-[10px] font-bold uppercase text-amber-700">Paid Rev</p>
                  <p className="mt-0.5 text-lg font-black text-amber-900">
                    {formatRupees(overview.totalRevenuePaise)}
                  </p>
                </div>
                <div className="rounded-2xl bg-emerald-50 p-3 text-center">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">Avg Score</p>
                  <p className="mt-0.5 text-lg font-black text-emerald-900">
                    {overview.avgScorePercent}%
                  </p>
                </div>
              </div>
            </div>

            {/* Card 2: Paid Test Revenue Analytics (Day-wise / Month-wise) + Interactive Revenue Calculator */}
            <div className="xl:col-span-7 rounded-3xl border border-[#DDD0FF] bg-white p-5 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-black text-[#1E103C]">
                    <TrendingUp className="h-4 w-4 text-amber-600" />
                    Paid Test Revenue (Day-wise & Month-wise)
                  </h3>
                  <p className="text-[11px] font-semibold text-[#5B4E7A]">
                    Actual earnings from paid private links + interactive revenue calculator below.
                  </p>
                </div>

                <div className="inline-flex rounded-xl border border-[#DDD0FF] bg-[#F8F5FF] p-0.5 text-xs font-extrabold">
                  <button
                    type="button"
                    onClick={() => setRevenueView('daily')}
                    className={`rounded-lg px-3 py-1 transition cursor-pointer ${
                      revenueView === 'daily'
                        ? 'bg-[#7C3AED] text-white shadow-sm'
                        : 'text-[#5B21B6] hover:bg-[#EDE5FF]'
                    }`}
                  >
                    Day-wise (14d)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRevenueView('monthly')}
                    className={`rounded-lg px-3 py-1 transition cursor-pointer ${
                      revenueView === 'monthly'
                        ? 'bg-[#7C3AED] text-white shadow-sm'
                        : 'text-[#5B21B6] hover:bg-[#EDE5FF]'
                    }`}
                  >
                    Month-wise (6m)
                  </button>
                </div>
              </div>

              {/* Actual Paid Revenue Bar Chart */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
                <div className="flex h-32 items-end gap-1.5 sm:gap-2">
                  {activeRevenueSeries.map((bucket) => {
                    const heightPct = Math.max(
                      bucket.revenuePaise > 0 ? 12 : 4,
                      Math.round((bucket.revenuePaise / maxSeriesRevenuePaise) * 100),
                    );
                    return (
                      <div
                        key={bucket.date || bucket.month || bucket.label}
                        className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                        title={`${bucket.label}: ${formatRupees(bucket.revenuePaise)} (${bucket.paidAttempts} paid / ${bucket.attempts} total attempts)`}
                      >
                        <span className="text-[9px] font-extrabold text-amber-800 opacity-80 group-hover:opacity-100">
                          {bucket.revenuePaise > 0 ? formatRupees(bucket.revenuePaise) : ''}
                        </span>
                        <div className="flex w-full flex-1 items-end justify-center">
                          <div
                            className={`w-full max-w-[26px] rounded-t-lg transition-all ${
                              bucket.revenuePaise > 0
                                ? 'bg-gradient-to-t from-amber-500 to-amber-400'
                                : 'bg-slate-200'
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="truncate text-[9px] font-bold text-slate-500">
                          {bucket.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Revenue Calculator */}
              <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-orange-50/40 p-4">
                <div className="flex items-center gap-2 text-xs font-black text-amber-900">
                  <Calculator className="h-4 w-4 text-amber-600" />
                  Paid Test Revenue Calculator (Day-wise & Month-wise)
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block">
                    <span className="text-[11px] font-bold text-slate-700">Test Price (₹)</span>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={calcPriceInr}
                      onChange={(e) => setCalcPriceInr(Math.max(0, Number(e.target.value) || 0))}
                      className="mt-1 w-full rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-sm font-black text-slate-900 outline-none focus:border-amber-500"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-bold text-slate-700">Students / Day</span>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={calcStudentsPerDay}
                      onChange={(e) => setCalcStudentsPerDay(Math.max(0, Number(e.target.value) || 0))}
                      className="mt-1 w-full rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-sm font-black text-slate-900 outline-none focus:border-amber-500"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-bold text-slate-700">Days / Month</span>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={calcDaysPerMonth}
                      onChange={(e) =>
                        setCalcDaysPerMonth(Math.max(1, Math.min(31, Number(e.target.value) || 1)))
                      }
                      className="mt-1 w-full rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-sm font-black text-slate-900 outline-none focus:border-amber-500"
                    />
                  </label>
                </div>

                <div className="mt-3.5 grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-white p-2.5 text-center shadow-xs">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Day-wise Est.</p>
                    <p className="mt-0.5 text-base font-black text-amber-700">
                      ₹{projectedDailyInr.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 text-center shadow-xs">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Month-wise Est.</p>
                    <p className="mt-0.5 text-base font-black text-emerald-700">
                      ₹{projectedMonthlyInr.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 text-center shadow-xs">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Yearly Est.</p>
                    <p className="mt-0.5 text-base font-black text-violet-700">
                      ₹{projectedYearlyInr.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* MIDDLE SECTION: Shared Private Tests List */}
          <div className="rounded-3xl border border-[#DDD0FF] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-[#1E103C]">
                  Shared Private Tests ({filteredTests.length})
                </h3>
                <p className="text-[11px] font-semibold text-[#5B4E7A]">
                  Click any test below to view its student Report Card, marks, completion time & graphs.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search private test..."
                    className="rounded-xl border border-[#DDD0FF] bg-[#FAF8FF] py-1.5 pl-8 pr-3 text-xs font-semibold text-slate-800 outline-none focus:border-[#7C3AED]"
                  />
                </div>
                <div className="inline-flex rounded-xl border border-[#DDD0FF] bg-[#F8F5FF] p-0.5 text-[11px] font-extrabold">
                  {(['all', 'free', 'paid'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setPricingFilter(f)}
                      className={`rounded-lg px-2.5 py-1 capitalize transition cursor-pointer ${
                        pricingFilter === f
                          ? 'bg-[#7C3AED] text-white'
                          : 'text-[#5B21B6] hover:bg-[#EDE5FF]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredTests.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[#DDD0FF] bg-[#FAF8FF] p-8 text-center">
                <FileText className="mx-auto h-8 w-8 text-[#A78BFA]" />
                <p className="mt-2 text-sm font-bold text-[#2E1065]">No private tests found</p>
                <p className="mt-1 text-xs text-[#5B4E7A]">
                  Create a Private Link from Test List or Manage Batch to see it tracked here.
                </p>
              </div>
            ) : (
              <div className="mt-4 max-h-80 overflow-y-auto pr-1 space-y-2">
                {filteredTests.map((test) => {
                  const isSelected = test.id === selectedTestId;
                  const shareUrl = buildShareUrl(test);
                  return (
                    <div
                      key={test.id}
                      onClick={() => setSelectedTestId(test.id)}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition cursor-pointer ${
                        isSelected
                          ? 'border-[#7C3AED] bg-[#F5F0FF] ring-2 ring-[#DDD0FF]'
                          : 'border-slate-200 bg-white hover:border-[#C4B5FD] hover:bg-[#FAF8FF]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-black text-[#1E103C]">
                            {test.name}
                          </span>
                          {test.serialNumber !== null && test.serialNumber !== undefined && (
                            <span className="rounded-full bg-[#1E103C] px-2 py-0.5 text-[10px] font-black text-white">
                              #{test.serialNumber}
                            </span>
                          )}
                          {test.isFree ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                              <Sparkles className="h-2.5 w-2.5" />
                              Free
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                              <IndianRupee className="h-2.5 w-2.5" />
                              {Math.round(test.pricePaise / 100)} Paid
                            </span>
                          )}
                          {test.isExpired ? (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                              Expired
                            </span>
                          ) : test.validityMode === 'lifetime' ? (
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-extrabold text-blue-800">
                              Lifetime
                            </span>
                          ) : test.expiresAt ? (
                            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-extrabold text-violet-800">
                              {test.validityMode === 'days' && test.validityDays
                                ? `${test.validityDays}d · Till ${formatDateIST(test.expiresAt)}`
                                : `Till ${formatDateIST(test.expiresAt)}`}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-[#7C3AED]" />
                            Shared: {formatDateIST(test.sharedAt)}
                          </span>
                          <span>{test.subject}</span>
                          <span>{test.questionCount} Qs · {test.durationMinutes}m</span>
                          <span className="inline-flex items-center gap-1 font-bold text-[#5B21B6]">
                            <Users className="h-3 w-3" />
                            {test.attemptCount} Students
                          </span>
                          {test.attemptCount > 0 && (
                            <span className="font-bold text-emerald-700">
                              Avg: {test.avgPercentage}%
                            </span>
                          )}
                          {!test.isFree && test.revenuePaise > 0 && (
                            <span className="font-extrabold text-amber-700">
                              Rev: {formatRupees(test.revenuePaise)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => void handleCopyLink(test)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#DDD0FF] bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-[#5B21B6] hover:bg-[#F5F0FF] cursor-pointer"
                        >
                          {copiedId === test.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedId === test.id ? 'Copied' : 'Copy Link'}
                        </button>
                        <a
                          href={shareUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-[#7C3AED] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#6D28D9]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* BOTTOM SECTION: Selected Test Report Card Summary + Graphs + Student Table */}
          {selectedTest && (
            <div className="rounded-3xl border border-[#C4B5FD] bg-white p-5 shadow-sm space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#7C3AED]">
                    Test Report Card Summary
                  </p>
                  <h3 className="text-lg font-black text-[#1E103C]">{selectedTest.name}</h3>
                  <p className="text-xs font-semibold text-slate-500">
                    Shared on {formatDateIST(selectedTest.sharedAt)} · {selectedTest.subject} ·{' '}
                    {selectedTest.questionCount} Questions · {selectedTest.durationMinutes} min
                  </p>
                </div>

                {selectedTest.attempts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv(selectedTest)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download CSV Report
                  </button>
                )}
              </div>

              {/* Report Card KPI Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-violet-100 bg-violet-50/70 p-3.5">
                  <p className="flex items-center gap-1 text-[11px] font-bold text-violet-700">
                    <Users className="h-3.5 w-3.5" />
                    Students Attempted
                  </p>
                  <p className="mt-1 text-2xl font-black text-slate-900">
                    {selectedTest.attemptCount}
                  </p>
                </div>
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3.5">
                  <p className="flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                    <Award className="h-3.5 w-3.5" />
                    Avg / Top Score
                  </p>
                  <p className="mt-1 text-2xl font-black text-emerald-900">
                    {selectedTest.avgPercentage}%{' '}
                    <span className="text-xs font-bold text-emerald-700">
                      (Top {selectedTest.highestPercentage}%)
                    </span>
                  </p>
                </div>
                <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-3.5">
                  <p className="flex items-center gap-1 text-[11px] font-bold text-sky-700">
                    <Clock className="h-3.5 w-3.5" />
                    Avg Completion Time
                  </p>
                  <p className="mt-1 text-2xl font-black text-sky-900 tabular-nums">
                    {formatTimeMMSS(selectedTest.avgTimeSeconds)}
                  </p>
                </div>
                <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-3.5">
                  <p className="flex items-center gap-1 text-[11px] font-bold text-amber-700">
                    <IndianRupee className="h-3.5 w-3.5" />
                    Test Revenue
                  </p>
                  <p className="mt-1 text-2xl font-black text-amber-900">
                    {selectedTest.isFree ? 'Free' : formatRupees(selectedTest.revenuePaise)}
                  </p>
                </div>
              </div>

              {selectedTest.attempts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                  <p className="text-sm font-bold text-slate-700">No students have submitted this test yet.</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Share the private link with your students—their scores, marks, and completion times will appear here automatically.
                  </p>
                </div>
              ) : (
                <>
                  {/* Report Card Graphs: Score Distribution + Student Performance Bar Chart */}
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {/* Graph A: Score Distribution */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
                        Score Distribution (Students by %)
                      </h4>
                      <div className="mt-4 space-y-3">
                        {scoreDistribution.map((b) => {
                          const pct =
                            selectedTest.attemptCount > 0
                              ? Math.round((b.count / selectedTest.attemptCount) * 100)
                              : 0;
                          return (
                            <div key={b.label}>
                              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                                <span>{b.label}</span>
                                <span>
                                  {b.count} student{b.count === 1 ? '' : 's'} ({pct}%)
                                </span>
                              </div>
                              <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                                <div
                                  className={`h-full rounded-full ${b.color} transition-all`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Graph B: Student-by-Student Score & Time Comparison */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
                        Student Marks (%) & Time Taken
                      </h4>
                      <div className="mt-3 max-h-44 overflow-y-auto pr-1 space-y-2.5">
                        {selectedTest.attempts.slice(0, 12).map((a) => (
                          <div key={a.id} className="space-y-1">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span className="truncate pr-2 text-slate-800">{a.studentName}</span>
                              <span className="shrink-0 text-[11px] text-slate-600 tabular-nums">
                                <strong className="text-[#5B21B6]">{a.percentage}%</strong> ·{' '}
                                {formatTimeMMSS(a.timeTakenSeconds)}
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#4F46E5]"
                                style={{ width: `${Math.max(4, Math.min(100, a.percentage))}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Detailed Student Report Card Table */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead className="bg-[#F5F0FF] text-[11px] font-black uppercase text-[#4C1D95]">
                        <tr>
                          <th className="px-3.5 py-2.5">#</th>
                          <th className="px-3.5 py-2.5">Student</th>
                          <th className="px-3.5 py-2.5">Email ID</th>
                          <th className="px-3.5 py-2.5">Marks</th>
                          <th className="px-3.5 py-2.5">Score %</th>
                          <th className="px-3.5 py-2.5">C / W / S</th>
                          <th className="px-3.5 py-2.5">Time Taken</th>
                          <th className="px-3.5 py-2.5">Submitted</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white font-semibold text-slate-800">
                        {[...selectedTest.attempts]
                          .sort(
                            (a, b) =>
                              b.percentage - a.percentage ||
                              a.timeTakenSeconds - b.timeTakenSeconds,
                          )
                          .map((a, idx) => (
                            <tr key={a.id} className="hover:bg-[#FAF8FF]">
                              <td className="px-3.5 py-2.5 font-black text-[#6D28D9]">
                                {idx + 1}
                              </td>
                              <td className="px-3.5 py-2.5 font-bold text-slate-900">
                                {a.studentName}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-600">
                                {a.studentEmail || '—'}
                              </td>
                              <td className="px-3.5 py-2.5 tabular-nums">
                                {a.marksObtained} / {a.maxMarks}
                              </td>
                              <td className="px-3.5 py-2.5">
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                                    a.percentage >= 75
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : a.percentage >= 45
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-rose-100 text-rose-700'
                                  }`}
                                >
                                  {a.percentage}%
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 tabular-nums">
                                <span className="text-emerald-700">{a.correctCount}</span> /{' '}
                                <span className="text-rose-600">{a.wrongCount}</span> /{' '}
                                <span className="text-slate-500">{a.skippedCount}</span>
                              </td>
                              <td className="px-3.5 py-2.5 font-extrabold text-sky-800 tabular-nums">
                                {formatTimeMMSS(a.timeTakenSeconds)}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-500">
                                {formatDateTimeIST(a.createdAt)}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

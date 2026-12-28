import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Bot,
  Briefcase,
  ClipboardCheck,
  Code2,
  Crown,
  Download,
  FolderKanban,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import {
  exportLearnerAnalyticsJson,
  fetchLearnerAnalyticsSummary,
  formatBalaTalentError,
  type LearnerAnalyticsSummary,
} from './api';

export interface LearnerAnalyticsPanelProps {
  onOpenProfileSettings: () => void;
}

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe < 60) return `${safe}s`;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function formatPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${Math.round(value * 10) / 10}%`;
}

function formatTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function LearnerAnalyticsPanel({ onOpenProfileSettings }: LearnerAnalyticsPanelProps) {
  const [summary, setSummary] = useState<LearnerAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [podiumView, setPodiumView] = useState<'milestones' | 'activity'>('milestones');

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchLearnerAnalyticsSummary();
      setSummary(result.summary);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const handleExportJson = useCallback(async () => {
    setExporting(true);
    setError(null);
    try {
      const { blob, filename } = await exportLearnerAnalyticsJson();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setExporting(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const podiumPillars = useMemo(() => {
    if (!summary) return [];
    const items =
      podiumView === 'milestones'
        ? [
            { id: 'coding', label: 'Code Passed', sub: 'sandbox runs', value: summary.coding.passedSubmissions },
            { id: 'badges', label: 'Verified Skills', sub: 'CBT badges', value: summary.assessments.verifiedSkillBadges },
            { id: 'modules', label: 'Modules Done', sub: 'learning paths', value: summary.learning.completedModules },
          ]
        : [
            { id: 'subs', label: 'Submissions', sub: 'code practice', value: summary.coding.totalSubmissions },
            { id: 'mentor', label: 'Mentor Turns', sub: 'AI coaching', value: summary.mentor.totalUserMessages },
            { id: 'projects', label: 'Projects', sub: 'portfolio active', value: summary.portfolio.activeProjects },
          ];
    return [...items].sort((a, b) => b.value - a.value);
  }, [summary, podiumView]);

  const first = podiumPillars[0];
  const second = podiumPillars[1];
  const third = podiumPillars[2];

  return (
    <section aria-labelledby="bt-learner-analytics-heading" className="space-y-5">
      {/* SkillMeet Leaderboard Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#2EB4F0] text-[#07111A] shadow-xs">
            <Trophy className="h-5 w-5" />
          </span>
          <div>
            <h2 id="bt-learner-analytics-heading" className="text-lg font-black text-[#1F2328] dark:text-white">
              Achievements &amp; Progress
            </h2>
            <p className="flex items-center gap-1.5 text-xs text-[#656D76] dark:text-[#8B949E]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              Live personal metrics{summary ? ` · Updated ${formatTimestamp(summary.generatedAt)}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#D0D7DE] bg-white p-1 dark:border-[#2D333B] dark:bg-[#161B22]">
            <button
              type="button"
              onClick={() => setPodiumView('milestones')}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                podiumView === 'milestones'
                  ? 'border border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                  : 'text-[#656D76] hover:text-[#1F2328] dark:text-[#8B949E] dark:hover:text-white'
              }`}
            >
              Milestones
            </button>
            <button
              type="button"
              onClick={() => setPodiumView('activity')}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                podiumView === 'activity'
                  ? 'border border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                  : 'text-[#656D76] hover:text-[#1F2328] dark:text-[#8B949E] dark:hover:text-white'
              }`}
            >
              Activity
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleExportJson()}
            disabled={exporting || !summary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D7DE] bg-white px-3 py-1.5 text-xs font-bold text-[#1F2328] hover:border-[#38BDF8] disabled:opacity-50 dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#F0F6FC]"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting…' : 'Export JSON'}
          </button>
          <button
            type="button"
            onClick={() => void loadSummary()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D7DE] bg-white px-3 py-1.5 text-xs font-bold text-[#1F2328] hover:border-[#38BDF8] disabled:opacity-50 dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#F0F6FC]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/50 bg-red-500/10 px-4 py-3 text-sm text-red-900 dark:text-red-200"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !summary ? (
        <div
          role="status"
          className="rounded-2xl border border-[#D0D7DE] bg-white p-8 text-center text-sm text-[#656D76] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#8B949E]"
        >
          Loading your progress analytics…
        </div>
      ) : summary ? (
        <>
          {/* SkillMeet Dark Blueprint Podium (Real Personal Milestones — Zero Fake Peers per ADR-004) */}
          <div
            className="overflow-hidden rounded-2xl border border-[#1E2D3D] px-4 pt-8 pb-0 text-white"
            style={{
              background:
                'radial-gradient(circle at 50% 0%, rgba(46,180,240,0.22), transparent 55%), linear-gradient(180deg, #0D1B2A 0%, #091018 100%)',
              backgroundImage:
                'radial-gradient(circle at 50% 0%, rgba(251,191,36,0.14), transparent 45%), linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(180deg, #0E1B2A 0%, #060A0F 100%)',
              backgroundSize: '100% 100%, 28px 28px, 28px 28px, 100% 100%',
            }}
          >
            {first && second && third && (
              <div className="mx-auto flex max-w-2xl items-end justify-center gap-3 sm:gap-5">
                {/* #2 Silver */}
                <div className="flex w-1/3 max-w-[170px] flex-col items-center">
                  <div className="relative grid h-14 w-14 place-items-center rounded-full border-2 border-slate-300/80 bg-[#16202C] text-lg font-black text-slate-100 shadow-lg">
                    {second.value}
                    <span className="absolute -bottom-2 grid h-5 w-5 place-items-center rounded-full bg-slate-300 text-[10px] font-black text-slate-900">
                      2
                    </span>
                  </div>
                  <p className="mt-3 truncate text-center text-xs font-bold text-white">{second.label}</p>
                  <p className="truncate text-[10px] text-slate-400">{second.sub}</p>
                  <div className="mt-2 flex h-16 w-full flex-col items-center justify-center rounded-t-xl border-x border-t border-slate-500/40 bg-gradient-to-b from-slate-600/30 to-slate-900/60">
                    <span className="text-xl font-black text-white">{second.value}</span>
                    <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">REAL</span>
                  </div>
                </div>

                {/* #1 Gold */}
                <div className="flex w-1/3 max-w-[190px] flex-col items-center">
                  <Crown className="mb-1 h-4 w-4 text-amber-400" />
                  <div className="relative grid h-18 w-18 place-items-center rounded-full border-2 border-amber-400 bg-emerald-700/80 text-2xl font-black text-white shadow-[0_0_24px_rgba(251,191,36,0.35)]">
                    {first.value}
                    <span className="absolute -bottom-2 grid h-5 w-5 place-items-center rounded-full bg-amber-400 text-[10px] font-black text-amber-950">
                      1
                    </span>
                  </div>
                  <p className="mt-3 truncate text-center text-xs font-bold text-white">{first.label}</p>
                  <p className="truncate text-[10px] text-slate-400">{first.sub}</p>
                  <div className="mt-2 flex h-24 w-full flex-col items-center justify-center rounded-t-xl border-x border-t border-amber-400/50 bg-gradient-to-b from-amber-500/25 to-amber-950/60">
                    <span className="text-2xl font-black text-amber-300">{first.value}</span>
                    <span className="text-[9px] font-bold uppercase tracking-widest text-amber-300/80">TOP PILLAR</span>
                  </div>
                </div>

                {/* #3 Bronze */}
                <div className="flex w-1/3 max-w-[170px] flex-col items-center">
                  <div className="relative grid h-14 w-14 place-items-center rounded-full border-2 border-amber-600/80 bg-[#1F1A17] text-lg font-black text-amber-100 shadow-lg">
                    {third.value}
                    <span className="absolute -bottom-2 grid h-5 w-5 place-items-center rounded-full bg-amber-600 text-[10px] font-black text-white">
                      3
                    </span>
                  </div>
                  <p className="mt-3 truncate text-center text-xs font-bold text-white">{third.label}</p>
                  <p className="truncate text-[10px] text-slate-400">{third.sub}</p>
                  <div className="mt-2 flex h-12 w-full flex-col items-center justify-center rounded-t-xl border-x border-t border-amber-700/40 bg-gradient-to-b from-amber-700/25 to-amber-950/50">
                    <span className="text-lg font-black text-amber-200">{third.value}</span>
                    <span className="text-[9px] font-bold uppercase tracking-widest text-amber-300/70">REAL</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <p className="rounded-xl border border-[#D0D7DE] bg-white px-4 py-2.5 text-center text-[11px] text-[#656D76] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#8B949E]">
            Showing your real verified BalaTalent milestones — no synthetic peers or fake rankings are displayed.
          </p>

          {/* 6-Card Personal Progress Breakdown */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* Learning Progress */}
            <article className="rounded-2xl border border-[#D0D7DE] bg-white p-5 dark:border-[#2D333B] dark:bg-[#161B22]">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <BookOpen className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#1F2328] dark:text-white">Learning Progress</h3>
                  <p className="text-[11px] text-[#656D76] dark:text-[#8B949E]">Paths &amp; completed modules</p>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#F6F8FA] p-3 dark:bg-[#1C2128]">
                  <dt className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E]">Total Enrollments</dt>
                  <dd className="mt-1 text-lg font-black text-[#1F2328] dark:text-white">
                    {summary.learning.totalEnrollments}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#F6F8FA] p-3 dark:bg-[#1C2128]">
                  <dt className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E]">Active / Done</dt>
                  <dd className="mt-1 text-lg font-black text-[#1F2328] dark:text-white">
                    {summary.learning.activeEnrollments} / {summary.learning.completedEnrollments}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#F6F8FA] p-3 dark:bg-[#1C2128]">
                  <dt className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E]">Avg. Progress</dt>
                  <dd className="mt-1 text-lg font-black text-emerald-600 dark:text-emerald-400">
                    {formatPct(summary.learning.averageProgressPct)}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#F6F8FA] p-3 dark:bg-[#1C2128]">
                  <dt className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E]">Completed Modules</dt>
                  <dd className="mt-1 text-lg font-black text-[#1F2328] dark:text-white">
                    {summary.learning.completedModules}
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                Study time logged: <strong className="text-[#1F2328] dark:text-white">{formatDuration(summary.learning.totalTimeSpentSeconds)}</strong>
              </p>
            </article>

            {/* Coding Practice */}
            <article className="rounded-2xl border border-[#D0D7DE] bg-white p-5 dark:border-[#2D333B] dark:bg-[#161B22]">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]">
                  <Code2 className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#1F2328] dark:text-white">Coding Practice</h3>
                  <p className="text-[11px] text-[#656D76] dark:text-[#8B949E]">Submissions &amp; queue status</p>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-[#F6F8FA] p-3 dark:bg-[#1C2128]">
                  <dt className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E]">Total</dt>
                  <dd className="mt-1 text-lg font-black text-[#1F2328] dark:text-white">
                    {summary.coding.totalSubmissions}
                  </dd>
                </div>
                <div className="rounded-xl bg-emerald-500/10 p-3">
                  <dt className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Passed</dt>
                  <dd className="mt-1 text-lg font-black text-emerald-700 dark:text-emerald-300">
                    {summary.coding.passedSubmissions}
                  </dd>
                </div>
                <div className="rounded-xl bg-amber-500/10 p-3">
                  <dt className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Queued</dt>
                  <dd className="mt-1 text-lg font-black text-amber-900 dark:text-amber-200">
                    {summary.coding.queuedSubmissions}
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                Queued submissions await the isolated code-runner sandbox host.
              </p>
            </article>

            {/* CBT Skill Assessments */}
            <article className="rounded-2xl border border-[#D0D7DE] bg-white p-5 dark:border-[#2D333B] dark:bg-[#161B22]">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]">
                  <ClipboardCheck className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#1F2328] dark:text-white">CBT Skill Assessments</h3>
                  <p className="text-[11px] text-[#656D76] dark:text-[#8B949E]">Verified badges &amp; avg score</p>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#F6F8FA] p-3 dark:bg-[#1C2128]">
                  <dt className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E]">Verified Badges</dt>
                  <dd className="mt-1 text-lg font-black text-[#1F2328] dark:text-white">
                    {summary.assessments.verifiedSkillBadges}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#38BDF8]/10 p-3">
                  <dt className="text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">Avg. Score</dt>
                  <dd className="mt-1 text-lg font-black text-[#0284C7] dark:text-[#38BDF8]">
                    {formatPct(summary.assessments.averageVerifiedScorePct)}
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                Verified directly from finalized Eltnoy CBT / MCQ exam attempts.
              </p>
            </article>

            {/* AI Career Mentor */}
            <article className="rounded-2xl border border-[#D0D7DE] bg-white p-5 dark:border-[#2D333B] dark:bg-[#161B22]">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-400">
                  <Bot className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#1F2328] dark:text-white">AI Career Mentor</h3>
                  <p className="text-[11px] text-[#656D76] dark:text-[#8B949E]">Guided study &amp; career coaching</p>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-[#F6F8FA] p-3 dark:bg-[#1C2128]">
                  <dt className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E]">Sessions</dt>
                  <dd className="mt-1 text-lg font-black text-[#1F2328] dark:text-white">
                    {summary.mentor.totalSessions}
                  </dd>
                </div>
                <div className="rounded-xl bg-violet-500/10 p-3">
                  <dt className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">Active</dt>
                  <dd className="mt-1 text-lg font-black text-violet-700 dark:text-violet-300">
                    {summary.mentor.activeSessions}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#F6F8FA] p-3 dark:bg-[#1C2128]">
                  <dt className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E]">Your Turns</dt>
                  <dd className="mt-1 text-lg font-black text-[#1F2328] dark:text-white">
                    {summary.mentor.totalUserMessages}
                  </dd>
                </div>
              </dl>
            </article>

            {/* Portfolio & Credentials */}
            <article className="rounded-2xl border border-[#D0D7DE] bg-white p-5 dark:border-[#2D333B] dark:bg-[#161B22]">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <FolderKanban className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#1F2328] dark:text-white">Portfolio &amp; Credentials</h3>
                  <p className="text-[11px] text-[#656D76] dark:text-[#8B949E]">Projects &amp; public share tokens</p>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-[#F6F8FA] p-3 dark:bg-[#1C2128]">
                  <dt className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E]">Active</dt>
                  <dd className="mt-1 text-lg font-black text-[#1F2328] dark:text-white">
                    {summary.portfolio.activeProjects}
                  </dd>
                </div>
                <div className="rounded-xl bg-emerald-500/10 p-3">
                  <dt className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Featured</dt>
                  <dd className="mt-1 text-lg font-black text-emerald-700 dark:text-emerald-300">
                    {summary.portfolio.featuredProjects}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#F6F8FA] p-3 dark:bg-[#1C2128]">
                  <dt className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E]">Archived</dt>
                  <dd className="mt-1 text-lg font-black text-[#1F2328] dark:text-white">
                    {summary.portfolio.archivedProjects}
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                Share links: <strong className="text-[#1F2328] dark:text-white">{summary.portfolio.activeCredentialTokens}</strong> active ·{' '}
                <strong className="text-[#1F2328] dark:text-white">{summary.portfolio.revokedCredentialTokens}</strong> revoked
              </p>
            </article>

            {/* Job Applications Funnel (ADR-002 Youth-Safety Gated) */}
            <article
              className={`rounded-2xl border bg-white p-5 dark:bg-[#161B22] ${
                summary.jobApplications.eligible
                  ? 'border-[#38BDF8]/40'
                  : 'border-amber-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`grid h-9 w-9 place-items-center rounded-lg ${
                      summary.jobApplications.eligible
                        ? 'bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    <Briefcase className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-black text-[#1F2328] dark:text-white">Job Applications</h3>
                    <p className="text-[11px] text-[#656D76] dark:text-[#8B949E]">Adult-only (18+) placements</p>
                  </div>
                </div>
                {!summary.jobApplications.eligible && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                    <Lock className="h-3 w-3" /> Locked
                  </span>
                )}
              </div>

              {!summary.jobApplications.eligible ? (
                <div className="mt-4 space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                    <p className="leading-5">
                      <strong>Youth-Safety Lock:</strong> Placement funnel metrics are hidden for learners under 18 or unverified age. Learning, coding, badges, mentor, and private portfolio remain unlocked.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenProfileSettings}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2EB4F0] px-3 py-1.5 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7]"
                  >
                    Open Safety Settings
                  </button>
                </div>
              ) : (
                <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-[#F6F8FA] p-2.5 dark:bg-[#1C2128]">
                    <dt className="text-[10px] font-semibold text-[#656D76] dark:text-[#8B949E]">Submitted</dt>
                    <dd className="mt-1 text-base font-black text-[#1F2328] dark:text-white">
                      {summary.jobApplications.submitted}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#38BDF8]/10 p-2.5">
                    <dt className="text-[10px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">Review</dt>
                    <dd className="mt-1 text-base font-black text-[#0284C7] dark:text-[#38BDF8]">
                      {summary.jobApplications.underReview}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-indigo-500/10 p-2.5">
                    <dt className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">Shortlisted</dt>
                    <dd className="mt-1 text-base font-black text-indigo-600 dark:text-indigo-300">
                      {summary.jobApplications.shortlisted}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-emerald-500/10 p-2.5">
                    <dt className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">Offered</dt>
                    <dd className="mt-1 text-base font-black text-emerald-700 dark:text-emerald-300">
                      {summary.jobApplications.offered}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-rose-500/10 p-2.5">
                    <dt className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">Rejected</dt>
                    <dd className="mt-1 text-base font-black text-rose-600 dark:text-rose-400">
                      {summary.jobApplications.rejected}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#F6F8FA] p-2.5 dark:bg-[#1C2128]">
                    <dt className="text-[10px] font-semibold text-[#656D76] dark:text-[#8B949E]">Withdrawn</dt>
                    <dd className="mt-1 text-base font-black text-[#1F2328] dark:text-white">
                      {summary.jobApplications.withdrawn}
                    </dd>
                  </div>
                </dl>
              )}
            </article>
          </div>
        </>
      ) : null}
    </section>
  );
}

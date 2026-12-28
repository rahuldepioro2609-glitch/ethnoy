import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  ClipboardCheck,
  Code2,
  Download,
  FolderKanban,
  Lock,
  RefreshCw,
  ShieldCheck,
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

  return (
    <section aria-labelledby="bt-learner-analytics-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-700 text-white">
            <BarChart3 className="h-5 w-5" />
          </span>
          <div>
            <h2 id="bt-learner-analytics-heading" className="text-base font-black text-eltnoy-navy-800">
              Progress &amp; Readiness Analytics
            </h2>
            <p className="text-xs text-slate-500">
              Live personal rollup across your learning paths, coding practice, verified skills, mentor, and portfolio.
              {summary ? ` Updated ${formatTimestamp(summary.generatedAt)}.` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            disabled={exporting || !summary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting…' : 'Export JSON'}
          </button>
          <button
            type="button"
            onClick={() => void loadSummary()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !summary ? (
        <div
          role="status"
          className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600"
        >
          Loading your progress analytics…
        </div>
      ) : summary ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* Learning Progress */}
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-100 text-emerald-700">
                <BookOpen className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-eltnoy-navy-800">Learning Progress</h3>
                <p className="text-[11px] text-slate-500">Paths &amp; completed modules</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Total Enrollments</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">
                  {summary.learning.totalEnrollments}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Active / Completed</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">
                  {summary.learning.activeEnrollments} / {summary.learning.completedEnrollments}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Average Progress</dt>
                <dd className="mt-1 text-lg font-black text-emerald-700">
                  {formatPct(summary.learning.averageProgressPct)}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Completed Modules</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">
                  {summary.learning.completedModules}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] text-slate-600">
              Total study time logged: <strong>{formatDuration(summary.learning.totalTimeSpentSeconds)}</strong>
            </p>
          </article>

          {/* Coding Practice */}
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-100 text-indigo-700">
                <Code2 className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-eltnoy-navy-800">Coding Practice</h3>
                <p className="text-[11px] text-slate-500">Submissions &amp; queue status</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Total</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">
                  {summary.coding.totalSubmissions}
                </dd>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3">
                <dt className="text-[11px] font-semibold text-emerald-700">Passed</dt>
                <dd className="mt-1 text-lg font-black text-emerald-800">
                  {summary.coding.passedSubmissions}
                </dd>
              </div>
              <div className="rounded-xl bg-amber-50 p-3">
                <dt className="text-[11px] font-semibold text-amber-800">Queued</dt>
                <dd className="mt-1 text-lg font-black text-amber-900">
                  {summary.coding.queuedSubmissions}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] text-slate-600">
              Queued submissions await the isolated code-runner sandbox host.
            </p>
          </article>

          {/* CBT Skill Assessments */}
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-sky-100 text-sky-700">
                <ClipboardCheck className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-eltnoy-navy-800">CBT Skill Assessments</h3>
                <p className="text-[11px] text-slate-500">Verified badges &amp; average score</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Verified Badges</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">
                  {summary.assessments.verifiedSkillBadges}
                </dd>
              </div>
              <div className="rounded-xl bg-sky-50 p-3">
                <dt className="text-[11px] font-semibold text-sky-700">Avg. Verified Score</dt>
                <dd className="mt-1 text-lg font-black text-sky-800">
                  {formatPct(summary.assessments.averageVerifiedScorePct)}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] text-slate-600">
              Verified directly from finalized Eltnoy CBT / MCQ exam attempts.
            </p>
          </article>

          {/* AI Career Mentor */}
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-violet-100 text-violet-700">
                <Bot className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-eltnoy-navy-800">AI Career Mentor</h3>
                <p className="text-[11px] text-slate-500">Guided study &amp; career coaching</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Sessions</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">
                  {summary.mentor.totalSessions}
                </dd>
              </div>
              <div className="rounded-xl bg-violet-50 p-3">
                <dt className="text-[11px] font-semibold text-violet-700">Active</dt>
                <dd className="mt-1 text-lg font-black text-violet-800">
                  {summary.mentor.activeSessions}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Your Turns</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">
                  {summary.mentor.totalUserMessages}
                </dd>
              </div>
            </dl>
          </article>

          {/* Portfolio & Credentials */}
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-teal-100 text-teal-700">
                <FolderKanban className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-eltnoy-navy-800">Portfolio &amp; Credentials</h3>
                <p className="text-[11px] text-slate-500">Projects &amp; public share tokens</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Active</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">
                  {summary.portfolio.activeProjects}
                </dd>
              </div>
              <div className="rounded-xl bg-teal-50 p-3">
                <dt className="text-[11px] font-semibold text-teal-700">Featured</dt>
                <dd className="mt-1 text-lg font-black text-teal-800">
                  {summary.portfolio.featuredProjects}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Archived</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">
                  {summary.portfolio.archivedProjects}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] text-slate-600">
              Credential share links: <strong>{summary.portfolio.activeCredentialTokens}</strong> active ·{' '}
              <strong>{summary.portfolio.revokedCredentialTokens}</strong> revoked
            </p>
          </article>

          {/* Job Applications Funnel (ADR-002 Youth-Safety Gated) */}
          <article
            className={`rounded-2xl border bg-white p-5 shadow-xs ${
              summary.jobApplications.eligible ? 'border-sky-200' : 'border-amber-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className={`grid h-9 w-9 place-items-center rounded-lg ${
                    summary.jobApplications.eligible
                      ? 'bg-sky-100 text-sky-700'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <Briefcase className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-eltnoy-navy-800">Job Applications Funnel</h3>
                  <p className="text-[11px] text-slate-500">Adult-only (18+) placements</p>
                </div>
              </div>
              {!summary.jobApplications.eligible && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                  <Lock className="h-3 w-3" /> Locked
                </span>
              )}
            </div>

            {!summary.jobApplications.eligible ? (
              <div className="mt-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
                  <p className="leading-5">
                    <strong>ADR-002 Youth-Safety Lock:</strong> Placement funnel metrics are hidden for
                    learners under 18 or with an unverified age band. All learning, coding, assessment,
                    mentor, and private portfolio progress remains unlocked above.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenProfileSettings}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-900"
                >
                  Open Profile &amp; Safety Settings
                </button>
              </div>
            ) : (
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <dt className="text-[10px] font-semibold text-slate-500">Submitted</dt>
                  <dd className="mt-1 text-base font-black text-slate-900">
                    {summary.jobApplications.submitted}
                  </dd>
                </div>
                <div className="rounded-xl bg-sky-50 p-2.5">
                  <dt className="text-[10px] font-semibold text-sky-700">Under Review</dt>
                  <dd className="mt-1 text-base font-black text-sky-800">
                    {summary.jobApplications.underReview}
                  </dd>
                </div>
                <div className="rounded-xl bg-indigo-50 p-2.5">
                  <dt className="text-[10px] font-semibold text-indigo-700">Shortlisted</dt>
                  <dd className="mt-1 text-base font-black text-indigo-800">
                    {summary.jobApplications.shortlisted}
                  </dd>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2.5">
                  <dt className="text-[10px] font-semibold text-emerald-700">Offered</dt>
                  <dd className="mt-1 text-base font-black text-emerald-800">
                    {summary.jobApplications.offered}
                  </dd>
                </div>
                <div className="rounded-xl bg-rose-50 p-2.5">
                  <dt className="text-[10px] font-semibold text-rose-700">Rejected</dt>
                  <dd className="mt-1 text-base font-black text-rose-800">
                    {summary.jobApplications.rejected}
                  </dd>
                </div>
                <div className="rounded-xl bg-slate-100 p-2.5">
                  <dt className="text-[10px] font-semibold text-slate-600">Withdrawn</dt>
                  <dd className="mt-1 text-base font-black text-slate-800">
                    {summary.jobApplications.withdrawn}
                  </dd>
                </div>
              </dl>
            )}
          </article>
        </div>
      ) : null}
    </section>
  );
}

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
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  exportReadinessAnalyticsCsv,
  fetchReadinessAnalyticsOverview,
  formatAuthoringError,
  type AuthoringMode,
  type ReadinessAnalyticsOverview,
} from './authoringApi';

export interface ReadinessAnalyticsAdminPanelProps {
  mode: AuthoringMode;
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

export function ReadinessAnalyticsAdminPanel({ mode }: ReadinessAnalyticsAdminPanelProps) {
  const [overview, setOverview] = useState<ReadinessAnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchReadinessAnalyticsOverview(mode);
      setOverview(result.overview);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setLoading(false);
    }
  }, [mode]);

  const handleExportCsv = useCallback(async () => {
    setExporting(true);
    setError(null);
    try {
      await exportReadinessAnalyticsCsv(mode);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setExporting(false);
    }
  }, [mode]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const isInstitution = mode === 'institution';

  return (
    <section aria-labelledby="bt-admin-analytics-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-700 text-white">
            <BarChart3 className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="bt-admin-analytics-heading" className="text-base font-black text-slate-900">
                Readiness Analytics Overview
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                {isInstitution ? 'Tenant-Scoped Institution' : 'Platform-Wide Super Admin'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                <ShieldCheck className="h-3 w-3" /> Zero-PII Aggregates
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Aggregate counts and rounded averages only — no learner names, emails, or individual profiles are exposed.
              {overview ? ` Generated ${formatTimestamp(overview.generatedAt)}.` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={exporting || loading}
            aria-label="Export zero-PII readiness analytics as CSV"
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !overview ? (
        <div
          role="status"
          className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600"
        >
          Loading readiness analytics overview…
        </div>
      ) : overview ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* Learners & Age-Band Breakdown */}
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs md:col-span-2 lg:col-span-2">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-100 text-indigo-700">
                <Users className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900">Learners &amp; Age-Band Breakdown</h3>
                <p className="text-[11px] text-slate-500">ADR-002 youth-safety distribution (aggregate counts only)</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Total</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">{overview.learners.total}</dd>
              </div>
              <div className="rounded-xl bg-sky-50 p-3">
                <dt className="text-[11px] font-semibold text-sky-700">18+ Adults</dt>
                <dd className="mt-1 text-lg font-black text-sky-900">{overview.learners.adult18Plus}</dd>
              </div>
              <div className="rounded-xl bg-amber-50 p-3">
                <dt className="text-[11px] font-semibold text-amber-800">Under 18</dt>
                <dd className="mt-1 text-lg font-black text-amber-900">{overview.learners.minorUnder18}</dd>
              </div>
              <div className="rounded-xl bg-slate-100 p-3">
                <dt className="text-[11px] font-semibold text-slate-600">Unverified</dt>
                <dd className="mt-1 text-lg font-black text-slate-800">{overview.learners.unknownAgeBand}</dd>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3">
                <dt className="text-[11px] font-semibold text-emerald-700">Opted In (18+)</dt>
                <dd className="mt-1 text-lg font-black text-emerald-900">{overview.learners.recruitmentOptedIn}</dd>
              </div>
              <div className="rounded-xl bg-teal-50 p-3">
                <dt className="text-[11px] font-semibold text-teal-700">Public Profiles</dt>
                <dd className="mt-1 text-lg font-black text-teal-900">{overview.learners.publicProfiles}</dd>
              </div>
            </dl>
          </article>

          {/* AI Mentor Usage */}
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-violet-100 text-violet-700">
                <Bot className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900">AI Mentor Usage</h3>
                <p className="text-[11px] text-slate-500">Aggregate sessions &amp; turns</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Total Sessions</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">{overview.mentor.totalSessions}</dd>
              </div>
              <div className="rounded-xl bg-violet-50 p-3">
                <dt className="text-[11px] font-semibold text-violet-700">Total Messages</dt>
                <dd className="mt-1 text-lg font-black text-violet-900">{overview.mentor.totalMessages}</dd>
              </div>
            </dl>
          </article>

          {/* Learning Paths & Enrollments */}
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-100 text-emerald-700">
                <BookOpen className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900">Learning Paths &amp; Enrollments</h3>
                <p className="text-[11px] text-slate-500">Curriculum status &amp; completions</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-amber-50 p-2.5">
                <dt className="text-[10px] font-semibold text-amber-800">Draft</dt>
                <dd className="mt-1 text-base font-black text-amber-900">{overview.learningPaths.draft}</dd>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5">
                <dt className="text-[10px] font-semibold text-emerald-700">Published</dt>
                <dd className="mt-1 text-base font-black text-emerald-900">{overview.learningPaths.published}</dd>
              </div>
              <div className="rounded-xl bg-slate-100 p-2.5">
                <dt className="text-[10px] font-semibold text-slate-600">Archived</dt>
                <dd className="mt-1 text-base font-black text-slate-800">{overview.learningPaths.archived}</dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] text-slate-600">
              Enrollments: <strong>{overview.learningPaths.totalEnrollments}</strong> total ·{' '}
              <strong>{overview.learningPaths.completedEnrollments}</strong> completed
            </p>
          </article>

          {/* Coding Challenges & Submissions */}
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-100 text-indigo-700">
                <Code2 className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900">Coding Challenges &amp; Submissions</h3>
                <p className="text-[11px] text-slate-500">Published bank &amp; learner attempts</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Published Challenges</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">{overview.coding.publishedChallenges}</dd>
              </div>
              <div className="rounded-xl bg-indigo-50 p-3">
                <dt className="text-[11px] font-semibold text-indigo-700">Total Submissions</dt>
                <dd className="mt-1 text-lg font-black text-indigo-900">{overview.coding.totalSubmissions}</dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] text-slate-600">
              Passed: <strong>{overview.coding.passedSubmissions}</strong> · Queued:{' '}
              <strong>{overview.coding.queuedSubmissions}</strong>
            </p>
          </article>

          {/* Skill Assessments & Verified Badges */}
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-sky-100 text-sky-700">
                <ClipboardCheck className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900">Skill Assessments &amp; Badges</h3>
                <p className="text-[11px] text-slate-500">CBT bridge verification totals</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-slate-50 p-2.5">
                <dt className="text-[10px] font-semibold text-slate-500">Published</dt>
                <dd className="mt-1 text-base font-black text-slate-900">
                  {overview.assessments.publishedAssessments}
                </dd>
              </div>
              <div className="rounded-xl bg-sky-50 p-2.5">
                <dt className="text-[10px] font-semibold text-sky-700">Badges</dt>
                <dd className="mt-1 text-base font-black text-sky-900">
                  {overview.assessments.verifiedSkillBadges}
                </dd>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5">
                <dt className="text-[10px] font-semibold text-emerald-700">Avg Score</dt>
                <dd className="mt-1 text-base font-black text-emerald-900">
                  {formatPct(overview.assessments.averageVerifiedScorePct)}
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
                <h3 className="text-sm font-black text-slate-900">Portfolio &amp; Credentials</h3>
                <p className="text-[11px] text-slate-500">Project &amp; public verification totals</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-slate-50 p-2.5">
                <dt className="text-[10px] font-semibold text-slate-500">Active</dt>
                <dd className="mt-1 text-base font-black text-slate-900">{overview.portfolio.activeProjects}</dd>
              </div>
              <div className="rounded-xl bg-teal-50 p-2.5">
                <dt className="text-[10px] font-semibold text-teal-700">Featured</dt>
                <dd className="mt-1 text-base font-black text-teal-900">{overview.portfolio.featuredProjects}</dd>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5">
                <dt className="text-[10px] font-semibold text-emerald-700">Active Tokens</dt>
                <dd className="mt-1 text-base font-black text-emerald-900">
                  {overview.portfolio.activeCredentialTokens}
                </dd>
              </div>
            </dl>
          </article>

          {/* Adult-Only Jobs & Placement Funnel */}
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs md:col-span-2 lg:col-span-2">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-sky-100 text-sky-700">
                <Briefcase className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900">Adult-Only (18+) Jobs &amp; Placement Funnel</h3>
                <p className="text-[11px] text-slate-500">Internal postings &amp; aggregate application progression</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl bg-amber-50 p-3">
                <dt className="text-[11px] font-semibold text-amber-800">Draft Posts</dt>
                <dd className="mt-1 text-lg font-black text-amber-900">{overview.jobs.draftPostings}</dd>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3">
                <dt className="text-[11px] font-semibold text-emerald-700">Published</dt>
                <dd className="mt-1 text-lg font-black text-emerald-900">{overview.jobs.publishedPostings}</dd>
              </div>
              <div className="rounded-xl bg-slate-100 p-3">
                <dt className="text-[11px] font-semibold text-slate-600">Closed</dt>
                <dd className="mt-1 text-lg font-black text-slate-800">{overview.jobs.closedPostings}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-[11px] font-semibold text-slate-500">Applications</dt>
                <dd className="mt-1 text-lg font-black text-slate-900">{overview.jobs.totalApplications}</dd>
              </div>
              <div className="rounded-xl bg-indigo-50 p-3">
                <dt className="text-[11px] font-semibold text-indigo-700">Shortlisted</dt>
                <dd className="mt-1 text-lg font-black text-indigo-900">{overview.jobs.shortlistedApplications}</dd>
              </div>
              <div className="rounded-xl bg-sky-50 p-3">
                <dt className="text-[11px] font-semibold text-sky-700">Offered</dt>
                <dd className="mt-1 text-lg font-black text-sky-900">{overview.jobs.offeredApplications}</dd>
              </div>
            </dl>
          </article>
        </div>
      ) : null}
    </section>
  );
}

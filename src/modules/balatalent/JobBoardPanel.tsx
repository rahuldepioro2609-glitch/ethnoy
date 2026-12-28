import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PlacementDrivesPanel } from './PlacementDrivesPanel';
import {
  AlertCircle,
  Bookmark,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Globe,
  Info,
  Lock,
  MapPin,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Undo2,
} from 'lucide-react';
import {
  JOB_TYPES,
  WORK_MODES,
  fetchJobPostingDetail,
  fetchJobPostings,
  fetchLearnerJobApplications,
  formatBalaTalentError,
  submitJobApplication,
  withdrawJobApplication,
  type BalaTalentCapabilities,
  type BalaTalentExternalConnectorStatus,
  type BalaTalentExternalJobListing,
  type BalaTalentJobApplication,
  type BalaTalentJobPosting,
  type BalaTalentJobPostingWithMyApplication,
  type BalaTalentLearnerJobApplication,
  type JobApplicationStatus,
  type JobType,
  type WorkMode,
} from './api';

export interface JobBoardPanelProps {
  capabilities: BalaTalentCapabilities | null;
  searchQuery?: string;
  onOpenProfileSettings: () => void;
}

type JobStatusFilter = 'all' | 'saved' | 'applied' | 'not_applied';

const SAVED_JOBS_KEY = 'balatalent:saved_jobs_v1';

const JOB_TYPE_LABELS: Record<JobType, string> = {
  full_time: 'Full-Time',
  internship: 'Internship',
  apprenticeship: 'Apprenticeship',
  contract: 'Contract',
};

const WORK_MODE_LABELS: Record<WorkMode, string> = {
  onsite: 'On-Site',
  remote: 'Remote',
  hybrid: 'Hybrid',
};

const APP_STATUS_BADGE: Record<JobApplicationStatus, string> = {
  submitted: 'bg-neutral-100 text-black border-neutral-300 dark:bg-neutral-900 dark:text-white dark:border-neutral-700',
  under_review: 'bg-neutral-100 text-black border-neutral-300 dark:bg-neutral-900 dark:text-white dark:border-neutral-700',
  shortlisted: 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white',
  offered: 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white',
  rejected: 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300',
  withdrawn: 'bg-slate-500/15 text-slate-700 border-slate-500/30 dark:text-slate-300',
};

function formatLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Open until closed';
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function canWithdrawApplication(status: JobApplicationStatus): boolean {
  return status === 'submitted' || status === 'under_review' || status === 'shortlisted';
}

export function JobBoardPanel({ capabilities, searchQuery = '', onOpenProfileSettings }: JobBoardPanelProps) {
  const recruitmentActive = Boolean(capabilities?.recruitmentActive);
  const recruitmentEligible = Boolean(capabilities?.recruitmentEligible);

  const [jobTypeFilter, setJobTypeFilter] = useState<JobType | ''>('');
  const [workModeFilter, setWorkModeFilter] = useState<WorkMode | ''>('');
  const [localSearch, setLocalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<JobStatusFilter>('all');
  const [savedJobIds, setSavedJobIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_JOBS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const [postings, setPostings] = useState<BalaTalentJobPostingWithMyApplication[]>([]);
  const [externalJobs, setExternalJobs] = useState<BalaTalentExternalJobListing[]>([]);
  const [externalCached, setExternalCached] = useState(false);
  const [externalError, setExternalError] = useState<string | null>(null);
  const [externalLocation, setExternalLocation] = useState('');
  const [searchingExternal, setSearchingExternal] = useState(false);
  const [externalConnectors, setExternalConnectors] = useState<BalaTalentExternalConnectorStatus | null>(null);
  const [applications, setApplications] = useState<BalaTalentLearnerJobApplication[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedPostingId, setSelectedPostingId] = useState<string | null>(null);
  const [detailPosting, setDetailPosting] = useState<BalaTalentJobPosting | null>(null);
  const [detailApplication, setDetailApplication] = useState<BalaTalentJobApplication | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [coverNote, setCoverNote] = useState('');
  const [portfolioRef, setPortfolioRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);

  const toggleSaveJob = useCallback((postingId: string) => {
    setSavedJobIds((prev) => {
      const next = prev.includes(postingId) ? prev.filter((id) => id !== postingId) : [postingId, ...prev];
      try {
        window.localStorage.setItem(SAVED_JOBS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const kpis = useMemo(() => {
    const activeApps = applications.filter((a) => a.status !== 'withdrawn').length;
    const shortlistedOrOffered = applications.filter(
      (a) => a.status === 'shortlisted' || a.status === 'offered',
    ).length;
    const savedCount = postings.filter((p) => savedJobIds.includes(p.id)).length;
    return {
      openRoles: postings.length + externalJobs.length,
      applied: activeApps,
      shortlistedOrOffered,
      savedCount,
    };
  }, [postings, externalJobs, applications, savedJobIds]);

  const statusCounts = useMemo(() => {
    const saved = postings.filter((p) => savedJobIds.includes(p.id)).length;
    const applied = postings.filter((p) => Boolean(p.myApplicationStatus && p.myApplicationStatus !== 'withdrawn')).length;
    const notApplied = postings.length - applied;
    return { all: postings.length, saved, applied, not_applied: notApplied };
  }, [postings, savedJobIds]);

  const effectiveQuery = (localSearch.trim() || searchQuery.trim()).toLowerCase();
  const filteredPostings = useMemo(() => {
    return postings.filter((p) => {
      if (statusFilter === 'saved' && !savedJobIds.includes(p.id)) return false;
      const isApplied = Boolean(p.myApplicationStatus && p.myApplicationStatus !== 'withdrawn');
      if (statusFilter === 'applied' && !isApplied) return false;
      if (statusFilter === 'not_applied' && isApplied) return false;
      if (!effectiveQuery) return true;
      const haystack = [
        p.title,
        p.organizationName,
        p.location ?? '',
        JOB_TYPE_LABELS[p.jobType],
        WORK_MODE_LABELS[p.workMode],
        ...p.requiredSkills,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(effectiveQuery);
    });
  }, [postings, statusFilter, savedJobIds, effectiveQuery]);

  const loadBoard = useCallback(
    async (liveOpts?: { q?: string; location?: string }) => {
      if (!recruitmentActive) return;
      const isLiveSearch = Boolean(liveOpts);
      if (isLiveSearch) {
        setSearchingExternal(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const [postingsRes, appsRes] = await Promise.all([
          fetchJobPostings({
            ...(jobTypeFilter ? { jobType: jobTypeFilter } : {}),
            ...(workModeFilter ? { workMode: workModeFilter } : {}),
            ...(liveOpts?.q ? { q: liveOpts.q } : {}),
            ...(liveOpts?.location ? { location: liveOpts.location } : {}),
          }),
          fetchLearnerJobApplications(),
        ]);
        setPostings(postingsRes.postings);
        setExternalJobs(postingsRes.externalJobs ?? []);
        setExternalCached(Boolean(postingsRes.externalCached));
        setExternalError(postingsRes.externalError ?? null);
        setExternalConnectors(postingsRes.externalConnectors);
        setApplications(appsRes.applications);
      } catch (err) {
        setError(formatBalaTalentError(err));
      } finally {
        setLoading(false);
        setSearchingExternal(false);
      }
    },
    [recruitmentActive, jobTypeFilter, workModeFilter],
  );

  useEffect(() => {
    if (recruitmentActive) {
      void loadBoard();
    }
  }, [recruitmentActive, loadBoard]);

  const openPostingDetail = useCallback(async (postingId: string) => {
    setSelectedPostingId(postingId);
    setLoadingDetail(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetchJobPostingDetail(postingId);
      setDetailPosting(res.posting);
      setDetailApplication(res.myApplication);
      setExternalConnectors(res.externalConnectors);
      setCoverNote('');
      setPortfolioRef('');
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailPosting) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const { application } = await submitJobApplication(detailPosting.id, {
        coverNote: coverNote.trim(),
        portfolioRef: portfolioRef.trim() ? portfolioRef.trim() : null,
      });
      setDetailApplication(application);
      setCoverNote('');
      setPortfolioRef('');
      setNotice(`Application submitted for "${detailPosting.title}" at ${detailPosting.organizationName}.`);
      await loadBoard();
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (applicationId: string, postingId: string) => {
    setWithdrawingId(applicationId);
    setError(null);
    setNotice(null);
    try {
      const { application } = await withdrawJobApplication(applicationId);
      setApplications((prev) =>
        prev.map((item) => (item.id === application.id ? { ...item, status: application.status } : item)),
      );
      if (detailPosting?.id === postingId) {
        setDetailApplication(application);
      }
      setPostings((prev) =>
        prev.map((p) => (p.id === postingId ? { ...p, myApplicationStatus: application.status } : p)),
      );
      setNotice('Your application was soft-withdrawn and recorded in the placement audit ledger.');
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setWithdrawingId(null);
    }
  };

  if (!recruitmentActive) {
    return (
      <section
        aria-labelledby="bt-jobs-locked-heading"
        className="rounded-2xl border border-amber-500/40 bg-white p-6 shadow-xs dark:bg-[#0A0A0A]"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <Lock className="h-5 w-5" />
          </span>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="bt-jobs-locked-heading" className="text-base font-black text-black dark:text-white">
                Adult-Only (18+) Job &amp; Placement Board Locked
              </h2>
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                ADR-002 Youth-Safety Gate
              </span>
            </div>

            {recruitmentEligible ? (
              <p className="text-sm leading-6 text-neutral-600 dark:text-neutral-400">
                Your account is verified as <strong className="text-black dark:text-white">18+ Adult Learner</strong>, but recruitment opt-in is currently{' '}
                <strong className="text-black dark:text-white">turned off</strong>. Enable{' '}
                <strong className="text-black dark:text-white">Opt in to Recruitment &amp; Employer Discovery (18+ only)</strong> in your Profile settings to browse
                internal placement postings and submit applications.
              </p>
            ) : (
              <p className="text-sm leading-6 text-neutral-600 dark:text-neutral-400">
                Under BalaTalent youth-safety policy, job browsing and employer applications are restricted to verified{' '}
                <strong className="text-black dark:text-white">18+ adult learners</strong> who explicitly opt in. Your profile remains{' '}
                <strong className="text-black dark:text-white">Private</strong>, while your Resume Builder stays fully unlocked.
              </p>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenProfileSettings}
                className="inline-flex items-center gap-2 rounded-lg bg-black dark:bg-white px-4 py-2 text-xs font-bold text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200"
              >
                <ShieldCheck className="h-4 w-4" />
                Open Profile &amp; Youth-Safety Settings
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* SkillMeet 4-Card Jobs KPI Strip (100% Real Data) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">Open Roles</p>
          <p className="mt-1 text-2xl font-black text-black dark:text-white">{kpis.openRoles}</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">Applied</p>
          <p className="mt-1 text-2xl font-black text-black dark:text-white">{kpis.applied}</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">Shortlisted / Offered</p>
          <p className="mt-1 text-2xl font-black text-black dark:text-white">{kpis.shortlistedOrOffered}</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">Saved Jobs</p>
          <p className="mt-1 text-2xl font-black text-black dark:text-white">{kpis.savedCount}</p>
        </div>
      </div>

      {/* ADR-004 External Connectors Policy Notice */}
      <div className="flex flex-wrap items-start gap-2.5 rounded-xl border border-neutral-300 dark:border-white/25 bg-neutral-100 dark:bg-white/10 px-4 py-3 text-xs text-black dark:text-neutral-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-black dark:text-white" />
        {externalConnectors?.enabled && (externalConnectors.activeConnectors?.length ?? 0) > 0 ? (
          <p className="leading-5">
            <strong>
              Internal Verified Placement Board + Live{' '}
              {(externalConnectors.activeConnectors ?? [])
                .map((c) => (c === 'jooble' ? 'Jooble' : 'Adzuna'))
                .join(' & ')}{' '}
              Jobs (18+ Only):
            </strong>{' '}
            Showing published institution/platform postings alongside live{' '}
            <code className="rounded bg-black/5 px-1 py-0.5 font-mono text-[11px] dark:bg-white/10">
              {(externalConnectors.activeConnectors ?? []).join(', ')} ({(externalConnectors.country ?? 'in').toUpperCase()})
            </code>{' '}
            listings (cached 30 min to conserve API quota). Other external connectors remain disabled by policy.
          </p>
        ) : (
          <p className="leading-5">
            <strong>Internal Verified Placement Board (18+ Only):</strong> Showing published institution and platform
            placement postings. External job-board connectors (
            <code className="rounded bg-black/5 px-1 py-0.5 font-mono text-[11px] dark:bg-white/10">
              {(externalConnectors?.connectors ?? ['jooble', 'adzuna', 'greenhouse', 'lever', 'ashby']).join(', ')}
            </code>
            ) are currently disabled by policy — no synthetic or scraped external listings are displayed.
          </p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-900 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-900 dark:text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <span>{notice}</span>
        </div>
      )}

      {/* Filter Bar + Quick Status Pills */}
      <section
        aria-label="Job board filters"
        className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1">
              <label htmlFor="bt-job-search-filter" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                Search Jobs
              </label>
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-600 dark:text-neutral-400" />
                <input
                  id="bt-job-search-filter"
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Role, organization, location, or skill…"
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-100 py-1.5 pl-8 pr-3 text-xs text-black placeholder:text-neutral-500 focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="bt-job-type-filter" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                Opportunity Type
              </label>
              <select
                id="bt-job-type-filter"
                value={jobTypeFilter}
                onChange={(e) => setJobTypeFilter(e.target.value as JobType | '')}
                className="mt-1 rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-1.5 text-xs font-medium text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
              >
                <option value="">All Types</option>
                {JOB_TYPES.map((jt) => (
                  <option key={jt} value={jt}>
                    {JOB_TYPE_LABELS[jt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="bt-work-mode-filter" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                Work Mode
              </label>
              <select
                id="bt-work-mode-filter"
                value={workModeFilter}
                onChange={(e) => setWorkModeFilter(e.target.value as WorkMode | '')}
                className="mt-1 rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-1.5 text-xs font-medium text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
              >
                <option value="">All Modes</option>
                {WORK_MODES.map((wm) => (
                  <option key={wm} value={wm}>
                    {WORK_MODE_LABELS[wm]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadBoard()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-bold text-black hover:border-black dark:hover:border-white disabled:opacity-50 dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Board
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          {(
            [
              ['all', 'All'],
              ['not_applied', 'Not Applied'],
              ['applied', 'Applied'],
              ['saved', 'Saved'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                statusFilter === id
                  ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                  : 'border-neutral-200 text-neutral-600 hover:text-black dark:border-neutral-800 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              {label} ({statusCounts[id]})
            </button>
          ))}
        </div>
      </section>

      {/* Postings Catalog + Detail / Apply */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section aria-labelledby="bt-open-postings-heading" className="space-y-3 lg:col-span-5">
          <h2 id="bt-open-postings-heading" className="text-sm font-black text-black dark:text-white">
            Published Opportunities ({filteredPostings.length})
          </h2>

          {loading && postings.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-center text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-400">
              Loading placement opportunities…
            </div>
          ) : filteredPostings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-6 text-center text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-400">
              No published postings match your current filters yet.
            </div>
          ) : (
            <ul className="space-y-3">
              {filteredPostings.map((posting) => {
                const isSelected = selectedPostingId === posting.id;
                const isSaved = savedJobIds.includes(posting.id);
                return (
                  <li key={posting.id}>
                    <div
                      className={`rounded-2xl border p-4 transition ${
                        isSelected
                          ? 'border-black bg-neutral-100 ring-1 ring-black/20 dark:border-white dark:bg-[#141414] dark:ring-white/30'
                          : 'border-neutral-200 bg-white hover:border-black/60 dark:hover:border-white/60 dark:border-neutral-800 dark:bg-[#0A0A0A]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void openPostingDetail(posting.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <h3 className="text-sm font-black text-black dark:text-white">{posting.title}</h3>
                          <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                            <Building2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{posting.organizationName}</span>
                          </p>
                        </button>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {posting.myApplicationStatus && (
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                APP_STATUS_BADGE[posting.myApplicationStatus]
                              }`}
                            >
                              {formatLabel(posting.myApplicationStatus)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleSaveJob(posting.id)}
                            aria-label={isSaved ? `Unsave ${posting.title}` : `Save ${posting.title}`}
                            title={isSaved ? 'Saved' : 'Save job'}
                            className={`grid h-7 w-7 place-items-center rounded-lg border transition ${
                              isSaved
                                ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                                : 'border-neutral-200 text-neutral-600 hover:text-black dark:border-neutral-800 dark:text-neutral-400 dark:hover:text-white'
                            }`}
                          >
                            <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => void openPostingDetail(posting.id)}
                        className="mt-2.5 block w-full text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                          <span className="rounded-md bg-neutral-100 px-2 py-0.5 font-semibold text-black dark:bg-[#141414] dark:text-neutral-200">
                            {JOB_TYPE_LABELS[posting.jobType]}
                          </span>
                          <span className="rounded-md bg-neutral-100 px-2 py-0.5 font-semibold text-black dark:bg-[#141414] dark:text-neutral-200">
                            {WORK_MODE_LABELS[posting.workMode]}
                          </span>
                          {posting.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {posting.location}
                            </span>
                          )}
                        </div>

                        {posting.stipendOrSalaryLabel && (
                          <p className="mt-2 text-xs font-bold text-black dark:text-white">
                            {posting.stipendOrSalaryLabel}
                          </p>
                        )}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="bt-posting-detail-heading"
          className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A] lg:col-span-7"
        >
          {loadingDetail ? (
            <p className="text-xs text-neutral-600 dark:text-neutral-400">Loading posting details…</p>
          ) : !detailPosting ? (
            <div className="grid min-h-[260px] place-items-center text-center">
              <div className="space-y-2">
                <Briefcase className="mx-auto h-8 w-8 text-neutral-500" />
                <h2 id="bt-posting-detail-heading" className="text-sm font-black text-black dark:text-white">
                  Select a Posting to View Details &amp; Apply
                </h2>
                <p className="max-w-sm text-xs text-neutral-600 dark:text-neutral-400">
                  Choose any published placement opportunity on the left to inspect required skills, compensation,
                  deadline, and submit your application.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="bt-posting-detail-heading" className="text-lg font-black text-black dark:text-white">
                    {detailPosting.title}
                  </h2>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-black dark:bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-black dark:text-white">
                      18+ Verified Only
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSaveJob(detailPosting.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        savedJobIds.includes(detailPosting.id)
                          ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                          : 'border-neutral-200 text-neutral-600 hover:text-black dark:border-neutral-800 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      <Bookmark className={`h-3 w-3 ${savedJobIds.includes(detailPosting.id) ? 'fill-current' : ''}`} />
                      {savedJobIds.includes(detailPosting.id) ? 'Saved' : 'Save'}
                    </button>
                  </div>
                </div>
                <p className="mt-1 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                  {detailPosting.organizationName} · {JOB_TYPE_LABELS[detailPosting.jobType]} ·{' '}
                  {WORK_MODE_LABELS[detailPosting.workMode]}
                  {detailPosting.location ? ` · ${detailPosting.location}` : ''}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-neutral-600 dark:text-neutral-400">
                  {detailPosting.stipendOrSalaryLabel && (
                    <span className="font-bold text-black dark:text-white">
                      {detailPosting.stipendOrSalaryLabel}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    Deadline: {formatDate(detailPosting.applicationDeadline)}
                  </span>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">Role Description</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-black dark:text-neutral-200">
                  {detailPosting.description}
                </p>
              </div>

              {detailPosting.requiredSkills.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">Required Skills</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {detailPosting.requiredSkills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full border border-neutral-200 bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-200"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-t border-neutral-200 pt-4 dark:border-neutral-800">
                {detailApplication ? (
                  <div className="space-y-2 rounded-xl border border-neutral-200 bg-neutral-100 p-4 dark:border-neutral-800 dark:bg-[#141414]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black text-black dark:text-white">Your Application Status</span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          APP_STATUS_BADGE[detailApplication.status]
                        }`}
                      >
                        {formatLabel(detailApplication.status)}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      Submitted on {formatDate(detailApplication.submittedAt)}
                    </p>
                    {detailApplication.reviewerNote && (
                      <p className="rounded-lg border border-indigo-500/30 bg-white px-3 py-2 text-xs text-black dark:bg-[#0A0A0A] dark:text-neutral-200">
                        <strong>Reviewer Note:</strong> {detailApplication.reviewerNote}
                      </p>
                    )}
                    {canWithdrawApplication(detailApplication.status) && (
                      <div className="pt-1">
                        <button
                          type="button"
                          disabled={withdrawingId === detailApplication.id}
                          onClick={() => void handleWithdraw(detailApplication.id, detailPosting.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-white px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-500/10 disabled:opacity-50 dark:bg-[#0A0A0A] dark:text-rose-400"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          {withdrawingId === detailApplication.id ? 'Withdrawing…' : 'Withdraw Application'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleApply(e)} className="space-y-3">
                    <h3 className="text-sm font-black text-black dark:text-white">Submit Application</h3>
                    <div>
                      <label htmlFor="bt-apply-cover-note" className="block text-xs font-bold text-black dark:text-neutral-200">
                        Cover Note (optional, max 3000 characters)
                      </label>
                      <textarea
                        id="bt-apply-cover-note"
                        rows={4}
                        maxLength={3000}
                        value={coverNote}
                        onChange={(e) => setCoverNote(e.target.value)}
                        placeholder="Highlight relevant projects, coursework, or coding experience for this role…"
                        className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-sm text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="bt-apply-portfolio" className="block text-xs font-bold text-black dark:text-neutral-200">
                        Portfolio / GitHub / Resume Reference (optional)
                      </label>
                      <input
                        id="bt-apply-portfolio"
                        type="text"
                        maxLength={240}
                        value={portfolioRef}
                        onChange={(e) => setPortfolioRef(e.target.value)}
                        placeholder="Link or reference ID to your public project portfolio"
                        className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-sm text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 rounded-lg bg-black dark:bg-white px-4 py-2 text-xs font-bold text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {submitting ? 'Submitting…' : 'Submit Application'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Live External Jobs (Jooble / Adzuna API, 18+ Gated & Cached 30m) */}
      {externalConnectors?.enabled && (
        <section
          aria-labelledby="bt-external-jobs-heading"
          className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Globe className="h-4 w-4 text-black dark:text-white" />
                <h2 id="bt-external-jobs-heading" className="text-sm font-black text-black dark:text-white">
                  Live Jobs via{' '}
                  {(externalConnectors.activeConnectors ?? ['adzuna'])
                    .map((c) => (c === 'jooble' ? 'Jooble' : 'Adzuna'))
                    .join(' & ')}{' '}
                  ({externalJobs.length})
                </h2>
                <span className="rounded-full border border-black/25 bg-black/5 px-2 py-0.5 text-[10px] font-bold uppercase text-black dark:border-white/30 dark:bg-white/10 dark:text-white">
                  {(externalConnectors.country ?? 'in').toUpperCase()} Live
                </span>
                {externalCached && (
                  <span className="rounded-full border border-neutral-200 bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600 dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-400">
                    Cached 30m
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                Click Search Live Jobs to query active job boards for a specific role or city (results are cached for 30 minutes).
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadBoard({
                  q: (localSearch.trim() || searchQuery.trim()) || undefined,
                  location: externalLocation.trim() || undefined,
                });
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                aria-label="City or location for live job search"
                value={externalLocation}
                onChange={(e) => setExternalLocation(e.target.value)}
                placeholder="City (e.g. Indore, Bengaluru)"
                className="w-48 rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-1.5 text-xs text-black placeholder:text-neutral-500 focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
              />
              <button
                type="submit"
                disabled={searchingExternal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-black dark:bg-white px-3.5 py-1.5 text-xs font-bold text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-50"
              >
                <Search className="h-3.5 w-3.5" />
                {searchingExternal ? 'Searching…' : 'Search Live Jobs'}
              </button>
            </form>
          </div>

          {externalError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <span>{externalError}</span>
            </div>
          )}

          {externalJobs.length === 0 && !externalError ? (
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              No live external listings returned for this query yet. Try entering a role in Search Jobs above and clicking Search Live Jobs.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {externalJobs.map((job) => {
                const sourceLabel = job.source === 'jooble' ? 'Jooble' : 'Adzuna';
                return (
                  <article
                    key={job.id}
                    className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-neutral-50 p-4 transition hover:border-black/60 dark:hover:border-white/60 dark:border-neutral-800 dark:bg-[#141414]"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-black text-black dark:text-white">{job.title}</h3>
                          <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                            <Building2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{job.organizationName}</span>
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full border border-black/25 dark:border-white/30 bg-black/5 dark:bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase text-black dark:text-white">
                          {sourceLabel}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                        <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-black dark:bg-[#0A0A0A] dark:text-neutral-200">
                          {job.jobTypeLabel}
                        </span>
                        {job.categoryLabel && (
                          <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-black dark:bg-[#0A0A0A] dark:text-neutral-200">
                            {job.categoryLabel}
                          </span>
                        )}
                        {job.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {job.location}
                          </span>
                        )}
                      </div>

                      {job.salaryLabel && (
                        <p className="text-xs font-bold text-black dark:text-white">{job.salaryLabel}</p>
                      )}

                      {job.description && (
                        <p className="line-clamp-3 text-xs leading-5 text-neutral-600 dark:text-neutral-400">
                          {job.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                      <span className="text-[11px] text-neutral-600 dark:text-neutral-400">
                        {job.createdAt ? `Posted ${formatDate(job.createdAt)}` : 'Live listing'}
                      </span>
                      <a
                        href={job.redirectUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-black dark:bg-white px-3 py-1.5 text-xs font-bold text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200"
                      >
                        Apply on {sourceLabel}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* My Applications Ledger */}
      <section
        aria-labelledby="bt-my-apps-heading"
        className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-3 dark:border-neutral-800">
          <h2 id="bt-my-apps-heading" className="text-sm font-black text-black dark:text-white">
            My Placement Applications ({applications.length})
          </h2>
        </div>

        {applications.length === 0 ? (
          <p className="mt-4 text-xs text-neutral-600 dark:text-neutral-400">
            You have not submitted any placement applications yet.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800">
            {applications.map((app) => (
              <li key={app.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-black dark:text-white">{app.postingTitle}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        APP_STATUS_BADGE[app.status]
                      }`}
                    >
                      {formatLabel(app.status)}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400">
                    {app.organizationName} · Posting: {formatLabel(app.postingStatus)} · Submitted{' '}
                    {formatDate(app.submittedAt)}
                  </p>
                  {app.portfolioRef && (
                    <p className="inline-flex items-center gap-1 text-[11px] text-neutral-600 dark:text-neutral-400">
                      <ExternalLink className="h-3 w-3" />
                      Portfolio Ref: {app.portfolioRef}
                    </p>
                  )}
                  {app.reviewerNote && (
                    <p className="text-xs text-indigo-700 dark:text-indigo-300">
                      <strong>Reviewer Note:</strong> {app.reviewerNote}
                    </p>
                  )}
                </div>

                {canWithdrawApplication(app.status) && (
                  <button
                    type="button"
                    disabled={withdrawingId === app.id}
                    onClick={() => void handleWithdraw(app.id, app.postingId)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-white px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-500/10 disabled:opacity-50 dark:bg-[#141414] dark:text-rose-400"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    {withdrawingId === app.id ? 'Withdrawing…' : 'Withdraw'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <PlacementDrivesPanel />
    </div>
  );
}

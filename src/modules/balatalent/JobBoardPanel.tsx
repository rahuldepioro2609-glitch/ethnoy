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
  submitted: 'bg-sky-500/15 text-sky-700 border-sky-500/30 dark:text-sky-300',
  under_review: 'bg-indigo-500/15 text-indigo-700 border-indigo-500/30 dark:text-indigo-300',
  shortlisted: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300',
  offered: 'bg-emerald-500/20 text-emerald-800 border-emerald-500/40 dark:text-emerald-200',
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
        className="rounded-2xl border border-amber-500/40 bg-white p-6 shadow-xs dark:bg-[#161B22]"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <Lock className="h-5 w-5" />
          </span>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="bt-jobs-locked-heading" className="text-base font-black text-[#1F2328] dark:text-white">
                Adult-Only (18+) Job &amp; Placement Board Locked
              </h2>
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                ADR-002 Youth-Safety Gate
              </span>
            </div>

            {recruitmentEligible ? (
              <p className="text-sm leading-6 text-[#656D76] dark:text-[#8B949E]">
                Your account is verified as <strong className="text-[#1F2328] dark:text-white">18+ Adult Learner</strong>, but recruitment opt-in is currently{' '}
                <strong className="text-[#1F2328] dark:text-white">turned off</strong>. Enable{' '}
                <strong className="text-[#1F2328] dark:text-white">Opt in to Recruitment &amp; Employer Discovery (18+ only)</strong> in your Profile settings to browse
                internal placement postings and submit applications.
              </p>
            ) : (
              <p className="text-sm leading-6 text-[#656D76] dark:text-[#8B949E]">
                Under BalaTalent youth-safety policy, job browsing and employer applications are restricted to verified{' '}
                <strong className="text-[#1F2328] dark:text-white">18+ adult learners</strong> who explicitly opt in. Your profile remains{' '}
                <strong className="text-[#1F2328] dark:text-white">Private</strong>, while your Resume Builder stays fully unlocked.
              </p>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenProfileSettings}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2EB4F0] px-4 py-2 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7]"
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
        <div className="rounded-2xl border border-[#D0D7DE] bg-white p-4 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">Open Roles</p>
          <p className="mt-1 text-2xl font-black text-[#1F2328] dark:text-white">{kpis.openRoles}</p>
        </div>
        <div className="rounded-2xl border border-[#D0D7DE] bg-white p-4 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">Applied</p>
          <p className="mt-1 text-2xl font-black text-[#0284C7] dark:text-[#2EB4F0]">{kpis.applied}</p>
        </div>
        <div className="rounded-2xl border border-[#D0D7DE] bg-white p-4 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">Shortlisted / Offered</p>
          <p className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-400">{kpis.shortlistedOrOffered}</p>
        </div>
        <div className="rounded-2xl border border-[#D0D7DE] bg-white p-4 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">Saved Jobs</p>
          <p className="mt-1 text-2xl font-black text-[#1F2328] dark:text-white">{kpis.savedCount}</p>
        </div>
      </div>

      {/* ADR-004 External Connectors Policy Notice */}
      <div className="flex flex-wrap items-start gap-2.5 rounded-xl border border-[#2EB4F0]/30 bg-[#2EB4F0]/10 px-4 py-3 text-xs text-[#1F2328] dark:text-[#E6EDF3]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7] dark:text-[#2EB4F0]" />
        {externalConnectors?.enabled && externalConnectors.reason === 'adzuna_live' ? (
          <p className="leading-5">
            <strong>Internal Verified Placement Board + Live Adzuna Jobs (18+ Only):</strong> Showing published
            institution/platform postings alongside live{' '}
            <code className="rounded bg-black/5 px-1 py-0.5 font-mono text-[11px] dark:bg-white/10">
              adzuna ({(externalConnectors.country ?? 'in').toUpperCase()})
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
        className="space-y-3 rounded-2xl border border-[#D0D7DE] bg-white p-4 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1">
              <label htmlFor="bt-job-search-filter" className="block text-[11px] font-bold text-[#656D76] dark:text-[#8B949E]">
                Search Jobs
              </label>
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#656D76] dark:text-[#8B949E]" />
                <input
                  id="bt-job-search-filter"
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Role, organization, location, or skill…"
                  className="w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] py-1.5 pl-8 pr-3 text-xs text-[#1F2328] placeholder:text-[#8B949E] focus:border-[#2EB4F0] focus:outline-none dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#F0F6FC]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="bt-job-type-filter" className="block text-[11px] font-bold text-[#656D76] dark:text-[#8B949E]">
                Opportunity Type
              </label>
              <select
                id="bt-job-type-filter"
                value={jobTypeFilter}
                onChange={(e) => setJobTypeFilter(e.target.value as JobType | '')}
                className="mt-1 rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-1.5 text-xs font-medium text-[#1F2328] focus:border-[#2EB4F0] focus:outline-none dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#F0F6FC]"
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
              <label htmlFor="bt-work-mode-filter" className="block text-[11px] font-bold text-[#656D76] dark:text-[#8B949E]">
                Work Mode
              </label>
              <select
                id="bt-work-mode-filter"
                value={workModeFilter}
                onChange={(e) => setWorkModeFilter(e.target.value as WorkMode | '')}
                className="mt-1 rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-1.5 text-xs font-medium text-[#1F2328] focus:border-[#2EB4F0] focus:outline-none dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#F0F6FC]"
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D7DE] bg-white px-3 py-1.5 text-xs font-bold text-[#1F2328] hover:border-[#2EB4F0] disabled:opacity-50 dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#F0F6FC]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Board
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#D0D7DE]/60 pt-3 dark:border-[#2D333B]/60">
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
                  ? 'border-[#2EB4F0] bg-[#2EB4F0]/15 text-[#0284C7] dark:text-[#2EB4F0]'
                  : 'border-[#D0D7DE] text-[#656D76] hover:text-[#1F2328] dark:border-[#2D333B] dark:text-[#8B949E] dark:hover:text-white'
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
          <h2 id="bt-open-postings-heading" className="text-sm font-black text-[#1F2328] dark:text-white">
            Published Opportunities ({filteredPostings.length})
          </h2>

          {loading && postings.length === 0 ? (
            <div className="rounded-2xl border border-[#D0D7DE] bg-white p-6 text-center text-xs text-[#656D76] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#8B949E]">
              Loading placement opportunities…
            </div>
          ) : filteredPostings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D0D7DE] bg-white p-6 text-center text-xs text-[#656D76] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#8B949E]">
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
                          ? 'border-[#2EB4F0] bg-[#2EB4F0]/10 ring-1 ring-[#2EB4F0]/40'
                          : 'border-[#D0D7DE] bg-white hover:border-[#2EB4F0]/60 dark:border-[#2D333B] dark:bg-[#161B22]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void openPostingDetail(posting.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <h3 className="text-sm font-black text-[#1F2328] dark:text-white">{posting.title}</h3>
                          <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-[#656D76] dark:text-[#8B949E]">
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
                                ? 'border-[#2EB4F0] bg-[#2EB4F0]/15 text-[#0284C7] dark:text-[#2EB4F0]'
                                : 'border-[#D0D7DE] text-[#656D76] hover:text-[#1F2328] dark:border-[#2D333B] dark:text-[#8B949E] dark:hover:text-white'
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
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                          <span className="rounded-md bg-[#F6F8FA] px-2 py-0.5 font-semibold text-[#1F2328] dark:bg-[#1C2128] dark:text-[#E6EDF3]">
                            {JOB_TYPE_LABELS[posting.jobType]}
                          </span>
                          <span className="rounded-md bg-[#F6F8FA] px-2 py-0.5 font-semibold text-[#1F2328] dark:bg-[#1C2128] dark:text-[#E6EDF3]">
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
                          <p className="mt-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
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
          className="rounded-2xl border border-[#D0D7DE] bg-white p-6 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22] lg:col-span-7"
        >
          {loadingDetail ? (
            <p className="text-xs text-[#656D76] dark:text-[#8B949E]">Loading posting details…</p>
          ) : !detailPosting ? (
            <div className="grid min-h-[260px] place-items-center text-center">
              <div className="space-y-2">
                <Briefcase className="mx-auto h-8 w-8 text-[#8B949E]" />
                <h2 id="bt-posting-detail-heading" className="text-sm font-black text-[#1F2328] dark:text-white">
                  Select a Posting to View Details &amp; Apply
                </h2>
                <p className="max-w-sm text-xs text-[#656D76] dark:text-[#8B949E]">
                  Choose any published placement opportunity on the left to inspect required skills, compensation,
                  deadline, and submit your application.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="border-b border-[#D0D7DE] pb-4 dark:border-[#2D333B]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="bt-posting-detail-heading" className="text-lg font-black text-[#1F2328] dark:text-white">
                    {detailPosting.title}
                  </h2>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#2EB4F0]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#0284C7] dark:text-[#2EB4F0]">
                      18+ Verified Only
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSaveJob(detailPosting.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        savedJobIds.includes(detailPosting.id)
                          ? 'border-[#2EB4F0] bg-[#2EB4F0]/15 text-[#0284C7] dark:text-[#2EB4F0]'
                          : 'border-[#D0D7DE] text-[#656D76] hover:text-[#1F2328] dark:border-[#2D333B] dark:text-[#8B949E] dark:hover:text-white'
                      }`}
                    >
                      <Bookmark className={`h-3 w-3 ${savedJobIds.includes(detailPosting.id) ? 'fill-current' : ''}`} />
                      {savedJobIds.includes(detailPosting.id) ? 'Saved' : 'Save'}
                    </button>
                  </div>
                </div>
                <p className="mt-1 text-xs font-semibold text-[#656D76] dark:text-[#8B949E]">
                  {detailPosting.organizationName} · {JOB_TYPE_LABELS[detailPosting.jobType]} ·{' '}
                  {WORK_MODE_LABELS[detailPosting.workMode]}
                  {detailPosting.location ? ` · ${detailPosting.location}` : ''}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#656D76] dark:text-[#8B949E]">
                  {detailPosting.stipendOrSalaryLabel && (
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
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
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">Role Description</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#1F2328] dark:text-[#E6EDF3]">
                  {detailPosting.description}
                </p>
              </div>

              {detailPosting.requiredSkills.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">Required Skills</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {detailPosting.requiredSkills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full border border-[#D0D7DE] bg-[#F6F8FA] px-2.5 py-0.5 text-xs font-semibold text-[#1F2328] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#E6EDF3]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-t border-[#D0D7DE] pt-4 dark:border-[#2D333B]">
                {detailApplication ? (
                  <div className="space-y-2 rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] p-4 dark:border-[#2D333B] dark:bg-[#1C2128]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black text-[#1F2328] dark:text-white">Your Application Status</span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          APP_STATUS_BADGE[detailApplication.status]
                        }`}
                      >
                        {formatLabel(detailApplication.status)}
                      </span>
                    </div>
                    <p className="text-xs text-[#656D76] dark:text-[#8B949E]">
                      Submitted on {formatDate(detailApplication.submittedAt)}
                    </p>
                    {detailApplication.reviewerNote && (
                      <p className="rounded-lg border border-indigo-500/30 bg-white px-3 py-2 text-xs text-[#1F2328] dark:bg-[#161B22] dark:text-[#E6EDF3]">
                        <strong>Reviewer Note:</strong> {detailApplication.reviewerNote}
                      </p>
                    )}
                    {canWithdrawApplication(detailApplication.status) && (
                      <div className="pt-1">
                        <button
                          type="button"
                          disabled={withdrawingId === detailApplication.id}
                          onClick={() => void handleWithdraw(detailApplication.id, detailPosting.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-white px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-500/10 disabled:opacity-50 dark:bg-[#161B22] dark:text-rose-400"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          {withdrawingId === detailApplication.id ? 'Withdrawing…' : 'Withdraw Application'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleApply(e)} className="space-y-3">
                    <h3 className="text-sm font-black text-[#1F2328] dark:text-white">Submit Application</h3>
                    <div>
                      <label htmlFor="bt-apply-cover-note" className="block text-xs font-bold text-[#1F2328] dark:text-[#E6EDF3]">
                        Cover Note (optional, max 3000 characters)
                      </label>
                      <textarea
                        id="bt-apply-cover-note"
                        rows={4}
                        maxLength={3000}
                        value={coverNote}
                        onChange={(e) => setCoverNote(e.target.value)}
                        placeholder="Highlight relevant projects, coursework, or coding experience for this role…"
                        className="mt-1 w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-2 text-sm text-[#1F2328] focus:border-[#2EB4F0] focus:outline-none dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#F0F6FC]"
                      />
                    </div>
                    <div>
                      <label htmlFor="bt-apply-portfolio" className="block text-xs font-bold text-[#1F2328] dark:text-[#E6EDF3]">
                        Portfolio / GitHub / Resume Reference (optional)
                      </label>
                      <input
                        id="bt-apply-portfolio"
                        type="text"
                        maxLength={240}
                        value={portfolioRef}
                        onChange={(e) => setPortfolioRef(e.target.value)}
                        placeholder="Link or reference ID to your public project portfolio"
                        className="mt-1 w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-2 text-sm text-[#1F2328] focus:border-[#2EB4F0] focus:outline-none dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#F0F6FC]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#2EB4F0] px-4 py-2 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7] disabled:opacity-50"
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

      {/* Live External Jobs (Adzuna API, 18+ Gated & Cached 30m) */}
      {externalConnectors?.enabled && (
        <section
          aria-labelledby="bt-adzuna-jobs-heading"
          className="space-y-4 rounded-2xl border border-[#D0D7DE] bg-white p-6 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D0D7DE] pb-3 dark:border-[#2D333B]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Globe className="h-4 w-4 text-[#0284C7] dark:text-[#2EB4F0]" />
                <h2 id="bt-adzuna-jobs-heading" className="text-sm font-black text-[#1F2328] dark:text-white">
                  Live Jobs via Adzuna ({externalJobs.length})
                </h2>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                  {(externalConnectors.country ?? 'in').toUpperCase()} Live
                </span>
                {externalCached && (
                  <span className="rounded-full border border-[#D0D7DE] bg-[#F6F8FA] px-2 py-0.5 text-[10px] font-semibold text-[#656D76] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#8B949E]">
                    Cached 30m
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[#656D76] dark:text-[#8B949E]">
                Click Search Live Jobs to query Adzuna for a specific role or city (results are cached for 30 minutes).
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
                aria-label="City or location for Adzuna search"
                value={externalLocation}
                onChange={(e) => setExternalLocation(e.target.value)}
                placeholder="City (e.g. Indore, Bengaluru)"
                className="w-48 rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-1.5 text-xs text-[#1F2328] placeholder:text-[#8B949E] focus:border-[#2EB4F0] focus:outline-none dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#F0F6FC]"
              />
              <button
                type="submit"
                disabled={searchingExternal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2EB4F0] px-3.5 py-1.5 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7] disabled:opacity-50"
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
            <p className="text-xs text-[#656D76] dark:text-[#8B949E]">
              No live Adzuna listings returned for this query yet. Try entering a role in Search Jobs above and clicking Search Live Jobs.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {externalJobs.map((job) => (
                <article
                  key={job.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#D0D7DE] bg-[#F6F8FA]/60 p-4 transition hover:border-[#2EB4F0]/60 dark:border-[#2D333B] dark:bg-[#1C2128]/70"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-black text-[#1F2328] dark:text-white">{job.title}</h3>
                        <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-[#656D76] dark:text-[#8B949E]">
                          <Building2 className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{job.organizationName}</span>
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-[#2EB4F0]/40 bg-[#2EB4F0]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#0284C7] dark:text-[#2EB4F0]">
                        Adzuna
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                      <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-[#1F2328] dark:bg-[#161B22] dark:text-[#E6EDF3]">
                        {job.jobTypeLabel}
                      </span>
                      {job.categoryLabel && (
                        <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-[#1F2328] dark:bg-[#161B22] dark:text-[#E6EDF3]">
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
                      <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{job.salaryLabel}</p>
                    )}

                    {job.description && (
                      <p className="line-clamp-3 text-xs leading-5 text-[#656D76] dark:text-[#8B949E]">
                        {job.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#D0D7DE]/70 pt-3 dark:border-[#2D333B]/70">
                    <span className="text-[11px] text-[#656D76] dark:text-[#8B949E]">
                      {job.createdAt ? `Posted ${formatDate(job.createdAt)}` : 'Live listing'}
                    </span>
                    <a
                      href={job.redirectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#2EB4F0] px-3 py-1.5 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7]"
                    >
                      Apply on Adzuna
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* My Applications Ledger */}
      <section
        aria-labelledby="bt-my-apps-heading"
        className="rounded-2xl border border-[#D0D7DE] bg-white p-6 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#D0D7DE] pb-3 dark:border-[#2D333B]">
          <h2 id="bt-my-apps-heading" className="text-sm font-black text-[#1F2328] dark:text-white">
            My Placement Applications ({applications.length})
          </h2>
        </div>

        {applications.length === 0 ? (
          <p className="mt-4 text-xs text-[#656D76] dark:text-[#8B949E]">
            You have not submitted any placement applications yet.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[#D0D7DE] dark:divide-[#2D333B]">
            {applications.map((app) => (
              <li key={app.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#1F2328] dark:text-white">{app.postingTitle}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        APP_STATUS_BADGE[app.status]
                      }`}
                    >
                      {formatLabel(app.status)}
                    </span>
                  </div>
                  <p className="text-xs text-[#656D76] dark:text-[#8B949E]">
                    {app.organizationName} · Posting: {formatLabel(app.postingStatus)} · Submitted{' '}
                    {formatDate(app.submittedAt)}
                  </p>
                  {app.portfolioRef && (
                    <p className="inline-flex items-center gap-1 text-[11px] text-[#656D76] dark:text-[#8B949E]">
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
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-white px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-500/10 disabled:opacity-50 dark:bg-[#1C2128] dark:text-rose-400"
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

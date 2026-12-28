import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PlacementDrivesPanel } from './PlacementDrivesPanel';
import {
  AlertCircle,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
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
  submitted: 'bg-sky-100 text-sky-900 border-sky-200',
  under_review: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  shortlisted: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  offered: 'bg-emerald-200 text-emerald-950 border-emerald-300',
  rejected: 'bg-rose-100 text-rose-900 border-rose-200',
  withdrawn: 'bg-slate-200 text-slate-700 border-slate-300',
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

  const [postings, setPostings] = useState<BalaTalentJobPostingWithMyApplication[]>([]);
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

  const effectiveQuery = (localSearch.trim() || searchQuery.trim()).toLowerCase();
  const filteredPostings = useMemo(() => {
    if (!effectiveQuery) return postings;
    return postings.filter((p) => {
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
  }, [postings, effectiveQuery]);

  const loadBoard = useCallback(async () => {
    if (!recruitmentActive) return;
    setLoading(true);
    setError(null);
    try {
      const [postingsRes, appsRes] = await Promise.all([
        fetchJobPostings({
          ...(jobTypeFilter ? { jobType: jobTypeFilter } : {}),
          ...(workModeFilter ? { workMode: workModeFilter } : {}),
        }),
        fetchLearnerJobApplications(),
      ]);
      setPostings(postingsRes.postings);
      setExternalConnectors(postingsRes.externalConnectors);
      setApplications(appsRes.applications);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setLoading(false);
    }
  }, [recruitmentActive, jobTypeFilter, workModeFilter]);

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
        className="rounded-2xl border border-amber-200 bg-white p-6 shadow-xs"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800">
            <Lock className="h-5 w-5" />
          </span>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="bt-jobs-locked-heading" className="text-base font-black text-eltnoy-navy-800">
                Adult-Only (18+) Job &amp; Placement Board Locked
              </h2>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                ADR-002 Youth-Safety Gate
              </span>
            </div>

            {recruitmentEligible ? (
              <p className="text-sm leading-6 text-slate-600">
                Your account is verified as <strong>18+ Adult Learner</strong>, but recruitment opt-in is currently{' '}
                <strong>turned off</strong>. Enable{' '}
                <strong>Opt in to Recruitment &amp; Employer Discovery (18+ only)</strong> in your Profile tab to browse
                internal placement postings and submit applications.
              </p>
            ) : (
              <p className="text-sm leading-6 text-slate-600">
                Under BalaTalent youth-safety policy, job browsing and employer applications are restricted to verified{' '}
                <strong>18+ adult learners</strong> who explicitly opt in. Your profile remains{' '}
                <strong>Private</strong>, while Learning Paths, Coding Practice, and AI Study Coaching stay fully unlocked.
              </p>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenProfileSettings}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-600"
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
    <div className="space-y-6">
      {/* ADR-004 External Connectors Policy Notice */}
      <div className="flex flex-wrap items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
        <p className="leading-5">
          <strong>Internal Verified Placement Board (18+ Only):</strong> Showing published institution and platform
          placement postings. External job-board connectors (
          <code>
            {(externalConnectors?.connectors ?? ['jooble', 'adzuna', 'greenhouse', 'lever', 'ashby']).join(', ')}
          </code>
          ) are currently disabled by policy — no synthetic or scraped external listings are displayed.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Filter Bar */}
      <section
        aria-label="Job board filters"
        className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="flex flex-1 flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <label htmlFor="bt-job-search-filter" className="block text-[11px] font-bold text-slate-600">
              Search Jobs
            </label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="bt-job-search-filter"
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Role, organization, location, or skill…"
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800"
              />
            </div>
          </div>

          <div>
            <label htmlFor="bt-job-type-filter" className="block text-[11px] font-bold text-slate-600">
              Opportunity Type
            </label>
            <select
              id="bt-job-type-filter"
              value={jobTypeFilter}
              onChange={(e) => setJobTypeFilter(e.target.value as JobType | '')}
              className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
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
            <label htmlFor="bt-work-mode-filter" className="block text-[11px] font-bold text-slate-600">
              Work Mode
            </label>
            <select
              id="bt-work-mode-filter"
              value={workModeFilter}
              onChange={(e) => setWorkModeFilter(e.target.value as WorkMode | '')}
              className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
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
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Board
        </button>
      </section>

      {/* Postings Catalog + Detail / Apply */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section aria-labelledby="bt-open-postings-heading" className="space-y-3 lg:col-span-5">
          <h2 id="bt-open-postings-heading" className="text-sm font-black text-eltnoy-navy-800">
            Published Opportunities ({filteredPostings.length})
          </h2>

          {loading && postings.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              Loading placement opportunities…
            </div>
          ) : filteredPostings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
              No published postings match your current filters yet.
            </div>
          ) : (
            <ul className="space-y-3">
              {filteredPostings.map((posting) => {
                const isSelected = selectedPostingId === posting.id;
                return (
                  <li key={posting.id}>
                    <button
                      type="button"
                      onClick={() => void openPostingDetail(posting.id)}
                      className={`w-full rounded-2xl border p-4 text-left transition ${
                        isSelected
                          ? 'border-brand-600 bg-brand-50/40 ring-2 ring-brand-200'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-black text-eltnoy-navy-800">{posting.title}</h3>
                          <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-slate-600">
                            <Building2 className="h-3.5 w-3.5 text-slate-400" />
                            {posting.organizationName}
                          </p>
                        </div>
                        {posting.myApplicationStatus && (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              APP_STATUS_BADGE[posting.myApplicationStatus]
                            }`}
                          >
                            {formatLabel(posting.myApplicationStatus)}
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold">
                          {JOB_TYPE_LABELS[posting.jobType]}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold">
                          {WORK_MODE_LABELS[posting.workMode]}
                        </span>
                        {posting.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-slate-400" />
                            {posting.location}
                          </span>
                        )}
                      </div>

                      {posting.stipendOrSalaryLabel && (
                        <p className="mt-2 text-xs font-bold text-emerald-700">{posting.stipendOrSalaryLabel}</p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="bt-posting-detail-heading"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7"
        >
          {loadingDetail ? (
            <p className="text-xs text-slate-500">Loading posting details…</p>
          ) : !detailPosting ? (
            <div className="grid min-h-[260px] place-items-center text-center">
              <div className="space-y-2">
                <Briefcase className="mx-auto h-8 w-8 text-slate-300" />
                <h2 id="bt-posting-detail-heading" className="text-sm font-black text-slate-700">
                  Select a Posting to View Details &amp; Apply
                </h2>
                <p className="max-w-sm text-xs text-slate-500">
                  Choose any published placement opportunity on the left to inspect required skills, compensation,
                  deadline, and submit your application.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="bt-posting-detail-heading" className="text-lg font-black text-eltnoy-navy-800">
                    {detailPosting.title}
                  </h2>
                  <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900">
                    18+ Verified Only
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold text-slate-600">
                  {detailPosting.organizationName} · {JOB_TYPE_LABELS[detailPosting.jobType]} ·{' '}
                  {WORK_MODE_LABELS[detailPosting.workMode]}
                  {detailPosting.location ? ` · ${detailPosting.location}` : ''}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  {detailPosting.stipendOrSalaryLabel && (
                    <span className="font-bold text-emerald-700">{detailPosting.stipendOrSalaryLabel}</span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    Deadline: {formatDate(detailPosting.applicationDeadline)}
                  </span>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Role Description</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                  {detailPosting.description}
                </p>
              </div>

              {detailPosting.requiredSkills.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Required Skills</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {detailPosting.requiredSkills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-t border-slate-100 pt-4">
                {detailApplication ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-800">Your Application Status</span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          APP_STATUS_BADGE[detailApplication.status]
                        }`}
                      >
                        {formatLabel(detailApplication.status)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Submitted on {formatDate(detailApplication.submittedAt)}
                    </p>
                    {detailApplication.reviewerNote && (
                      <p className="rounded-lg border border-indigo-100 bg-white px-3 py-2 text-xs text-slate-700">
                        <strong>Reviewer Note:</strong> {detailApplication.reviewerNote}
                      </p>
                    )}
                    {canWithdrawApplication(detailApplication.status) && (
                      <div className="pt-1">
                        <button
                          type="button"
                          disabled={withdrawingId === detailApplication.id}
                          onClick={() => void handleWithdraw(detailApplication.id, detailPosting.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          {withdrawingId === detailApplication.id ? 'Withdrawing…' : 'Withdraw Application'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleApply(e)} className="space-y-3">
                    <h3 className="text-sm font-black text-eltnoy-navy-800">Submit Application</h3>
                    <div>
                      <label htmlFor="bt-apply-cover-note" className="block text-xs font-bold text-slate-700">
                        Cover Note (optional, max 3000 characters)
                      </label>
                      <textarea
                        id="bt-apply-cover-note"
                        rows={4}
                        maxLength={3000}
                        value={coverNote}
                        onChange={(e) => setCoverNote(e.target.value)}
                        placeholder="Highlight relevant projects, coursework, or coding experience for this role…"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                      />
                    </div>
                    <div>
                      <label htmlFor="bt-apply-portfolio" className="block text-xs font-bold text-slate-700">
                        Portfolio / GitHub / Resume Reference (optional)
                      </label>
                      <input
                        id="bt-apply-portfolio"
                        type="text"
                        maxLength={240}
                        value={portfolioRef}
                        onChange={(e) => setPortfolioRef(e.target.value)}
                        placeholder="Link or reference ID to your public project portfolio"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50"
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

      {/* My Applications Ledger */}
      <section
        aria-labelledby="bt-my-apps-heading"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h2 id="bt-my-apps-heading" className="text-sm font-black text-eltnoy-navy-800">
            My Placement Applications ({applications.length})
          </h2>
        </div>

        {applications.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">
            You have not submitted any placement applications yet.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {applications.map((app) => (
              <li key={app.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{app.postingTitle}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        APP_STATUS_BADGE[app.status]
                      }`}
                    >
                      {formatLabel(app.status)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {app.organizationName} · Posting: {formatLabel(app.postingStatus)} · Submitted{' '}
                    {formatDate(app.submittedAt)}
                  </p>
                  {app.portfolioRef && (
                    <p className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <ExternalLink className="h-3 w-3" />
                      Portfolio Ref: {app.portfolioRef}
                    </p>
                  )}
                  {app.reviewerNote && (
                    <p className="text-xs text-indigo-900">
                      <strong>Reviewer Note:</strong> {app.reviewerNote}
                    </p>
                  )}
                </div>

                {canWithdrawApplication(app.status) && (
                  <button
                    type="button"
                    disabled={withdrawingId === app.id}
                    onClick={() => void handleWithdraw(app.id, app.postingId)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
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

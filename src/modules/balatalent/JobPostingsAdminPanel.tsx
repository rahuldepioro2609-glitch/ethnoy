import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  JOB_TYPES,
  REVIEWABLE_JOB_APPLICATION_STATUSES,
  WORK_MODES,
  type BalaTalentJobApplication,
  type BalaTalentJobPosting,
  type JobApplicationStatus,
  type JobPostingStatus,
  type JobType,
  type ReviewableJobApplicationStatus,
  type WorkMode,
} from './api';
import {
  createManagedJobPosting,
  fetchManagedJobPostings,
  fetchPostingApplications,
  formatAuthoringError,
  reviewPostingApplication,
  transitionManagedJobPostingStatus,
  updateManagedJobPosting,
  type AuthoringMode,
} from './authoringApi';

export interface JobPostingsAdminPanelProps {
  mode: AuthoringMode;
  onCountChange?: (count: number) => void;
}

const POSTING_STATUS_BADGE: Record<JobPostingStatus, string> = {
  draft: 'bg-amber-100 text-amber-900 border-amber-200',
  published: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  closed: 'bg-sky-100 text-sky-900 border-sky-200',
  archived: 'bg-slate-200 text-slate-700 border-slate-300',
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

export function JobPostingsAdminPanel({ mode, onCountChange }: JobPostingsAdminPanelProps) {
  const [postings, setPostings] = useState<BalaTalentJobPosting[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create form state
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [jobType, setJobType] = useState<JobType>('internship');
  const [workMode, setWorkMode] = useState<WorkMode>('hybrid');
  const [location, setLocation] = useState('');
  const [stipendOrSalaryLabel, setStipendOrSalaryLabel] = useState('');
  const [applicationDeadline, setApplicationDeadline] = useState('');
  const [requiredSkillsText, setRequiredSkillsText] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editOrganization, setEditOrganization] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editStipend, setEditStipend] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingAction, setSavingAction] = useState(false);

  // Applicant review drawer state
  const [reviewPostingId, setReviewPostingId] = useState<string | null>(null);
  const [applicationsByPosting, setApplicationsByPosting] = useState<
    Record<string, BalaTalentJobApplication[]>
  >({});
  const [loadingApps, setLoadingApps] = useState(false);
  const [reviewStatusByApp, setReviewStatusByApp] = useState<
    Record<string, ReviewableJobApplicationStatus>
  >({});
  const [reviewNoteByApp, setReviewNoteByApp] = useState<Record<string, string>>({});

  const loadPostings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchManagedJobPostings(mode);
      setPostings(res.postings);
      onCountChange?.(res.postings.length);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setLoading(false);
    }
  }, [mode, onCountChange]);

  useEffect(() => {
    void loadPostings();
  }, [loadPostings]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const requiredSkills = requiredSkillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const { posting } = await createManagedJobPosting(mode, {
        slug: slug.trim().toLowerCase(),
        title: title.trim(),
        organizationName: organizationName.trim(),
        jobType,
        workMode,
        location: location.trim(),
        description: description.trim(),
        requiredSkills,
        stipendOrSalaryLabel: stipendOrSalaryLabel.trim(),
        applicationDeadline: applicationDeadline.trim() ? applicationDeadline.trim() : null,
      });
      setPostings((prev) => {
        const next = [posting, ...prev];
        onCountChange?.(next.length);
        return next;
      });
      setSlug('');
      setTitle('');
      setOrganizationName('');
      setLocation('');
      setStipendOrSalaryLabel('');
      setApplicationDeadline('');
      setRequiredSkillsText('');
      setDescription('');
      setNotice(`Draft 18+ job posting "${posting.title}" created. Publish it when ready for adult learners.`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (postingId: string) => {
    setSavingAction(true);
    setError(null);
    setNotice(null);
    try {
      const { posting } = await updateManagedJobPosting(mode, postingId, {
        title: editTitle.trim(),
        organizationName: editOrganization.trim(),
        location: editLocation.trim(),
        stipendOrSalaryLabel: editStipend.trim(),
        applicationDeadline: editDeadline.trim() ? editDeadline.trim() : null,
        description: editDescription.trim(),
      });
      setPostings((prev) => prev.map((item) => (item.id === posting.id ? { ...item, ...posting } : item)));
      setEditingId(null);
      setNotice(`Updated job posting "${posting.title}".`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingAction(false);
    }
  };

  const handleTransitionStatus = async (postingId: string, nextStatus: JobPostingStatus) => {
    setSavingAction(true);
    setError(null);
    setNotice(null);
    try {
      const { posting } = await transitionManagedJobPostingStatus(mode, postingId, nextStatus);
      setPostings((prev) => prev.map((item) => (item.id === posting.id ? { ...item, ...posting } : item)));
      setNotice(`Job posting "${posting.title}" is now ${posting.status}.`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingAction(false);
    }
  };

  const handleToggleApplicants = async (postingId: string) => {
    if (reviewPostingId === postingId) {
      setReviewPostingId(null);
      return;
    }
    setReviewPostingId(postingId);
    setLoadingApps(true);
    setError(null);
    try {
      const { applications } = await fetchPostingApplications(mode, postingId);
      setApplicationsByPosting((prev) => ({ ...prev, [postingId]: applications }));
      const nextStatuses: Record<string, ReviewableJobApplicationStatus> = {};
      const nextNotes: Record<string, string> = {};
      for (const app of applications) {
        nextStatuses[app.id] =
          app.status === 'shortlisted' || app.status === 'rejected' || app.status === 'offered'
            ? app.status
            : 'under_review';
        nextNotes[app.id] = app.reviewerNote ?? '';
      }
      setReviewStatusByApp((prev) => ({ ...prev, ...nextStatuses }));
      setReviewNoteByApp((prev) => ({ ...prev, ...nextNotes }));
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setLoadingApps(false);
    }
  };

  const handleReviewApplication = async (postingId: string, applicationId: string) => {
    setSavingAction(true);
    setError(null);
    setNotice(null);
    try {
      const status = reviewStatusByApp[applicationId] ?? 'under_review';
      const reviewerNote = (reviewNoteByApp[applicationId] ?? '').trim();
      const { application } = await reviewPostingApplication(mode, postingId, applicationId, {
        status,
        reviewerNote,
      });
      setApplicationsByPosting((prev) => ({
        ...prev,
        [postingId]: (prev[postingId] ?? []).map((item) =>
          item.id === application.id ? application : item,
        ),
      }));
      setNotice(`Application marked as ${formatLabel(application.status)}.`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950">
        <p className="leading-5">
          <strong>Adult-Only (18+) Internal Placement Board:</strong> All postings authored here enforce{' '}
          <code>adult_only = true</code> and <code>source_kind = &apos;internal&apos;</code>. Only verified 18+
          learners who opted into recruitment can view or apply. External connectors remain disabled per ADR-004.
        </p>
        <button
          type="button"
          onClick={() => void loadPostings()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Postings
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <span>{notice}</span>
        </div>
      )}

      {/* Create Draft Job Posting Form */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
          <Plus className="h-4 w-4 text-indigo-700" />
          Create Draft 18+ Job / Placement Posting
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          New postings start in <strong>draft</strong> status. Publish when ready to accept verified adult applications.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-xs font-bold text-slate-700">
            Slug (lowercase, hyphens)
            <input
              type="text"
              required
              minLength={3}
              maxLength={80}
              placeholder="junior-fullstack-intern-2026"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Role Title
            <input
              type="text"
              required
              minLength={3}
              maxLength={160}
              placeholder="Junior Full-Stack Engineering Intern"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Organisation / Employer Name
            <input
              type="text"
              required
              minLength={2}
              maxLength={160}
              placeholder="Acme Systems Pvt. Ltd."
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Job Type
            <select
              value={jobType}
              onChange={(e) => setJobType(e.target.value as JobType)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            >
              {JOB_TYPES.map((jt) => (
                <option key={jt} value={jt}>
                  {formatLabel(jt)}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Work Mode
            <select
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value as WorkMode)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            >
              {WORK_MODES.map((wm) => (
                <option key={wm} value={wm}>
                  {formatLabel(wm)}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Location
            <input
              type="text"
              maxLength={160}
              placeholder="Indore, MP / Remote"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Stipend or Salary Label
            <input
              type="text"
              maxLength={120}
              placeholder="INR 20,000 / month"
              value={stipendOrSalaryLabel}
              onChange={(e) => setStipendOrSalaryLabel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Application Deadline (optional)
            <input
              type="date"
              value={applicationDeadline}
              onChange={(e) => setApplicationDeadline(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Required Skills (comma-separated)
            <input
              type="text"
              placeholder="TypeScript, React, PostgreSQL"
              value={requiredSkillsText}
              onChange={(e) => setRequiredSkillsText(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
        </div>

        <label className="mt-4 block text-xs font-bold text-slate-700">
          Role Description (min 20 characters)
          <textarea
            required
            minLength={20}
            maxLength={10000}
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe responsibilities, eligibility, selection rounds, and learning/placement outcomes."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
          />
        </label>

        <div className="mt-4">
          <button
            type="submit"
            disabled={creating}
            className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
          >
            {creating ? 'Creating Draft…' : 'Create Draft Posting'}
          </button>
        </div>
      </form>

      {/* Managed Postings List */}
      <div className="space-y-4">
        {postings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            <Briefcase className="mx-auto mb-2 h-6 w-6 text-slate-400" />
            No placement postings authored in this scope yet. Create your first draft posting above.
          </div>
        ) : (
          postings.map((posting) => {
            const isEditing = editingId === posting.id;
            const isReviewing = reviewPostingId === posting.id;
            const apps = applicationsByPosting[posting.id] ?? [];

            return (
              <article
                key={posting.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-black text-slate-900">{posting.title}</h3>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          POSTING_STATUS_BADGE[posting.status]
                        }`}
                      >
                        {posting.status}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                        <ShieldCheck className="h-3 w-3" />
                        18+ Adult Only
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      <code>{posting.slug}</code> · {posting.organizationName} · {formatLabel(posting.jobType)} ·{' '}
                      {formatLabel(posting.workMode)}
                      {posting.location ? ` · ${posting.location}` : ''} ·{' '}
                      <strong>{posting.applicationCount ?? 0}</strong> application
                      {(posting.applicationCount ?? 0) === 1 ? '' : 's'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          setEditingId(null);
                        } else {
                          setEditingId(posting.id);
                          setEditTitle(posting.title);
                          setEditOrganization(posting.organizationName);
                          setEditLocation(posting.location);
                          setEditStipend(posting.stipendOrSalaryLabel);
                          setEditDeadline(posting.applicationDeadline ?? '');
                          setEditDescription(posting.description);
                        }
                      }}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      {isEditing ? 'Cancel Edit' : 'Edit'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleApplicants(posting.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                    >
                      <Users className="h-3.5 w-3.5" />
                      {isReviewing ? 'Hide Applicants' : `Applicants (${posting.applicationCount ?? 0})`}
                    </button>

                    {(posting.status === 'draft' || posting.status === 'closed') && (
                      <button
                        type="button"
                        disabled={savingAction}
                        onClick={() => void handleTransitionStatus(posting.id, 'published')}
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
                      >
                        Publish
                      </button>
                    )}

                    {posting.status === 'published' && (
                      <button
                        type="button"
                        disabled={savingAction}
                        onClick={() => void handleTransitionStatus(posting.id, 'closed')}
                        className="rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100 disabled:opacity-60"
                      >
                        Close
                      </button>
                    )}

                    {posting.status === 'archived' && (
                      <button
                        type="button"
                        disabled={savingAction}
                        onClick={() => void handleTransitionStatus(posting.id, 'draft')}
                        className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                      >
                        Restore Draft
                      </button>
                    )}

                    {posting.status !== 'archived' && (
                      <button
                        type="button"
                        disabled={savingAction}
                        onClick={() => void handleTransitionStatus(posting.id, 'archived')}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                      >
                        Archive
                      </button>
                    )}
                  </div>
                </div>

                {isEditing && (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <label className="block text-xs font-bold text-slate-700">
                        Role Title
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-slate-700">
                        Organisation
                        <input
                          type="text"
                          value={editOrganization}
                          onChange={(e) => setEditOrganization(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-slate-700">
                        Location
                        <input
                          type="text"
                          value={editLocation}
                          onChange={(e) => setEditLocation(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-slate-700">
                        Stipend / Salary
                        <input
                          type="text"
                          value={editStipend}
                          onChange={(e) => setEditStipend(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-slate-700">
                        Deadline
                        <input
                          type="date"
                          value={editDeadline}
                          onChange={(e) => setEditDeadline(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                        />
                      </label>
                    </div>
                    <label className="block text-xs font-bold text-slate-700">
                      Description
                      <textarea
                        rows={3}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={() => void handleSaveEdit(posting.id)}
                      className="rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
                    >
                      Save Changes
                    </button>
                  </div>
                )}

                {isReviewing && (
                  <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/30 p-4 space-y-3">
                    <h4 className="text-xs font-black uppercase tracking-wide text-indigo-900">
                      Applications for {posting.title}
                    </h4>

                    {loadingApps ? (
                      <p className="text-xs text-slate-500">Loading applications…</p>
                    ) : apps.length === 0 ? (
                      <p className="text-xs text-slate-600">No applications received for this posting yet.</p>
                    ) : (
                      <ul className="space-y-3">
                        {apps.map((app) => {
                          const isWithdrawn = app.status === 'withdrawn';
                          return (
                            <li
                              key={app.id}
                              className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-slate-800">
                                  Applicant: <code>{app.userId}</code> · Verified {app.ageBandSnapshot}
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                    APP_STATUS_BADGE[app.status]
                                  }`}
                                >
                                  {formatLabel(app.status)}
                                </span>
                              </div>
                              {app.coverNote && (
                                <p className="whitespace-pre-wrap text-slate-700">{app.coverNote}</p>
                              )}
                              {app.portfolioRef && (
                                <p className="text-slate-500">
                                  Portfolio Ref: <code>{app.portfolioRef}</code>
                                </p>
                              )}

                              {!isWithdrawn && (
                                <div className="grid gap-2 border-t border-slate-100 pt-2 sm:grid-cols-12">
                                  <select
                                    aria-label={`Review status for ${app.userId}`}
                                    value={reviewStatusByApp[app.id] ?? 'under_review'}
                                    onChange={(e) =>
                                      setReviewStatusByApp((prev) => ({
                                        ...prev,
                                        [app.id]: e.target.value as ReviewableJobApplicationStatus,
                                      }))
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-3"
                                  >
                                    {REVIEWABLE_JOB_APPLICATION_STATUSES.map((st) => (
                                      <option key={st} value={st}>
                                        {formatLabel(st)}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    maxLength={1000}
                                    aria-label={`Reviewer note for ${app.userId}`}
                                    placeholder="Optional reviewer note visible to applicant"
                                    value={reviewNoteByApp[app.id] ?? ''}
                                    onChange={(e) =>
                                      setReviewNoteByApp((prev) => ({
                                        ...prev,
                                        [app.id]: e.target.value,
                                      }))
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-7"
                                  />
                                  <button
                                    type="button"
                                    disabled={savingAction}
                                    onClick={() => void handleReviewApplication(posting.id, app.id)}
                                    className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-50 sm:col-span-2"
                                  >
                                    Save Review
                                  </button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}

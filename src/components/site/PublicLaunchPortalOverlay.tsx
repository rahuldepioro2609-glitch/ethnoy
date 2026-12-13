import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  IndianRupee,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  resolveDepartmentLabel,
  resolveLaunchTitle,
  type LaunchKind,
  type LaunchPortalFormData,
} from '../../utils/launchPortal';

interface PublicLaunchItem {
  id: string;
  kind: LaunchKind;
  referenceCode: string;
  approvedAt: string;
  liveFormUrl: string;
  applicationsCount?: number;
  formQuotaLimit?: number;
  quotaReached?: boolean;
  data: LaunchPortalFormData;
}

interface PublicLaunchPortalOverlayProps {
  username: string;
  organisationName: string;
}

interface SubmittedReceipt {
  applicationCode: string;
  title: string;
  organisationName: string;
  applicantName: string;
  mobile: string;
  submittedAt: string;
}

export const PublicLaunchPortalOverlay: React.FC<PublicLaunchPortalOverlayProps> = ({
  username,
  organisationName,
}) => {
  const [items, setItems] = useState<PublicLaunchItem[]>([]);
  const [orgDisplayName, setOrgDisplayName] = useState<string>(organisationName);
  const [listOpen, setListOpen] = useState<boolean>(false);
  const [activeItem, setActiveItem] = useState<PublicLaunchItem | null>(null);

  // Dynamic application form state
  const [applicantName, setApplicantName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [selectedPost, setSelectedPost] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmittedReceipt | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch(`/api/public/sites/${encodeURIComponent(username)}/launch-portal`, { credentials: 'omit' })
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json() as Promise<{
          organisationName?: string;
          items?: PublicLaunchItem[];
        }>;
      })
      .then((payload) => {
        if (!mounted || !payload || !Array.isArray(payload.items)) return;
        setItems(payload.items);
        if (payload.organisationName) setOrgDisplayName(payload.organisationName);

        // Auto-open specific form when visited via ?launch=<referenceCode or id>
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const launchParam = (params.get('launch') || '').trim().toLowerCase();
          if (launchParam) {
            const matched = payload.items.find(
              (x) =>
                x.referenceCode.toLowerCase() === launchParam ||
                x.id.toLowerCase() === launchParam,
            );
            if (matched) {
              setActiveItem(matched);
              if (matched.kind === 'job' && matched.data.posts.length > 0) {
                setSelectedPost(matched.data.posts[0].postName || '');
              }
            }
          }
        }
      })
      .catch(() => {
        // Silent fallback on public site
      });
    return () => {
      mounted = false;
    };
  }, [username]);

  const enabledFields = useMemo(
    () => (activeItem ? activeItem.data.applicantFields.filter((f) => f.enabled) : []),
    [activeItem],
  );

  const openForm = (item: PublicLaunchItem) => {
    setActiveItem(item);
    setListOpen(false);
    setErrorMsg(null);
    setReceipt(null);
    setApplicantName('');
    setMobile('');
    setEmail('');
    setAnswers({});
    setSelectedPost(item.kind === 'job' && item.data.posts.length > 0 ? item.data.posts[0].postName || '' : '');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('launch', item.referenceCode);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const closeForm = () => {
    setActiveItem(null);
    setErrorMsg(null);
    setReceipt(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('launch')) {
        url.searchParams.delete('launch');
        window.history.replaceState({}, '', url.toString());
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    setErrorMsg(null);

    // Derive core fields from answers if user filled them inside dynamic fields
    const resolvedName =
      applicantName.trim() ||
      (answers.full_name || '').trim();
    const resolvedMobile =
      mobile.trim() ||
      (answers.mobile || '').trim();
    const resolvedEmail =
      email.trim() ||
      (answers.email || '').trim();

    if (resolvedName.length < 2) {
      setErrorMsg('Please enter candidate full name.');
      return;
    }
    if (resolvedMobile.length < 8) {
      setErrorMsg('Please enter a valid mobile number.');
      return;
    }

    for (const f of enabledFields) {
      if (f.id === 'full_name' || f.id === 'mobile' || f.id === 'email') continue;
      if (f.required && !(answers[f.id] || '').trim()) {
        setErrorMsg(`Please fill mandatory field: ${f.label}`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/public/sites/${encodeURIComponent(username)}/launch-portal/${encodeURIComponent(activeItem.id)}/apply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'omit',
          body: JSON.stringify({
            applicantName: resolvedName,
            mobile: resolvedMobile,
            email: resolvedEmail,
            selectedPost: activeItem.kind === 'job' ? selectedPost : '',
            answers,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not submit application.');
      }
      setReceipt(data.application as SubmittedReceipt);
      if (typeof data.applicationsCount === 'number' && typeof data.formQuotaLimit === 'number') {
        const nextCount = data.applicationsCount;
        const nextLimit = data.formQuotaLimit;
        const nextReached = nextCount >= nextLimit;
        setItems((prev) =>
          prev.map((it) =>
            it.id === activeItem.id
              ? { ...it, applicationsCount: nextCount, formQuotaLimit: nextLimit, quotaReached: nextReached }
              : it,
          ),
        );
        setActiveItem((prev) =>
          prev ? { ...prev, applicationsCount: nextCount, formQuotaLimit: nextLimit, quotaReached: nextReached } : prev,
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) return null;

  return (
    <>
      {/* Live Active Forms Strip pinned at top of website */}
      <div className="sticky top-0 z-40 border-b border-emerald-200 bg-gradient-to-r from-[#0b2545] via-[#133b72] to-[#0f766e] px-3 py-2 text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-200 ring-1 ring-emerald-300/40">
              <Sparkles className="h-3 w-3" />
              Live Forms ({items.length})
            </span>
            <span className="truncate">
              {items.length === 1
                ? `${resolveLaunchTitle(items[0].data)} — Online Registration Open`
                : 'Active Scholarship Examinations & Recruitment Applications Open'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {items.slice(0, 2).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openForm(item)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-black text-[#0b2545] shadow-xs transition hover:bg-emerald-50"
              >
                {item.kind === 'scholarship' ? (
                  <GraduationCap className="h-3.5 w-3.5 text-blue-600" />
                ) : (
                  <Briefcase className="h-3.5 w-3.5 text-indigo-600" />
                )}
                Apply: {resolveLaunchTitle(item.data).slice(0, 28)}
              </button>
            ))}
            {items.length > 2 && (
              <button
                type="button"
                onClick={() => setListOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/40 bg-white/10 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-white/20"
              >
                View All ({items.length})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* All Active Forms Directory Modal */}
      {listOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setListOpen(false)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-black text-[#0b2545]">{orgDisplayName}</h2>
                <p className="text-xs text-slate-500">Active Scholarship &amp; Recruitment Application Forms</p>
              </div>
              <button
                type="button"
                onClick={() => setListOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-black text-blue-800">
                        {item.kind === 'scholarship' ? 'Scholarship Exam' : resolveDepartmentLabel(item.data)}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-slate-500">
                        {item.referenceCode}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-black text-slate-900">
                      {resolveLaunchTitle(item.data)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      Last Date: {item.data.registrationEndDate || 'Open'} · Fee:{' '}
                      {item.data.feeType === 'free' || item.data.applicationFeeInr <= 0
                        ? 'FREE'
                        : `₹${item.data.applicationFeeInr}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openForm(item)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-700"
                  >
                    Apply Now
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full Dynamic Public Application Form Modal */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-5 backdrop-blur-xs"
          onClick={closeForm}
        >
          <div
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header — 100% Organisation Branded */}
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-[#0b2545] to-[#1d4ed8] px-5 py-4 text-white">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-sky-200">
                  {orgDisplayName} · {activeItem.referenceCode}
                </p>
                <h2 className="mt-0.5 text-lg font-black">{resolveLaunchTitle(activeItem.data)}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-blue-100">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5">
                    <CalendarDays className="h-3 w-3" />
                    Last Date: {activeItem.data.registrationEndDate || 'Open'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5">
                    <IndianRupee className="h-3 w-3" />
                    Fee:{' '}
                    {activeItem.data.feeType === 'free' || activeItem.data.applicationFeeInr <= 0
                      ? 'FREE (₹0)'
                      : `₹${activeItem.data.applicationFeeInr}`}
                  </span>
                  {typeof activeItem.formQuotaLimit === 'number' && (
                    <span className={`rounded-full px-2.5 py-0.5 ${activeItem.quotaReached ? 'bg-rose-500/90 text-white font-black' : 'bg-white/15 text-blue-100'}`}>
                      {activeItem.quotaReached
                        ? `Form Locked (${activeItem.applicationsCount ?? activeItem.formQuotaLimit}/${activeItem.formQuotaLimit} Full)`
                        : `Slots: ${activeItem.applicationsCount ?? 0} / ${activeItem.formQuotaLimit}`}
                    </span>
                  )}
                  {activeItem.kind === 'scholarship' && activeItem.data.scholarshipBenefit && (
                    <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-emerald-100">
                      Benefit: {activeItem.data.scholarshipBenefit}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={closeForm}
                className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {receipt ? (
              <div className="p-6 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                <h3 className="mt-3 text-lg font-black text-[#0b2545]">Application Submitted Successfully!</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Your application for <strong>{receipt.title}</strong> at <strong>{receipt.organisationName}</strong> has been recorded.
                </p>
                <div className="mx-auto mt-4 max-w-md rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-left text-xs text-emerald-950">
                  <p><strong>Registration / Application ID:</strong> <span className="font-mono font-black">{receipt.applicationCode}</span></p>
                  <p className="mt-1"><strong>Applicant Name:</strong> {receipt.applicantName}</p>
                  <p className="mt-1"><strong>Mobile:</strong> {receipt.mobile}</p>
                  <p className="mt-1"><strong>Submitted At:</strong> {new Date(receipt.submittedAt).toLocaleString('en-IN')}</p>
                </div>
                <div className="mt-5 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50"
                  >
                    Print Confirmation
                  </button>
                  <button
                    type="button"
                    onClick={closeForm}
                    className="rounded-xl bg-[#0b2545] px-5 py-2 text-xs font-black text-white hover:bg-[#163a6b]"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : activeItem.quotaReached ? (
              <div className="p-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                  <X className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-base font-black text-rose-900">Registration Limit Reached — Form Locked</h3>
                <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-600">
                  Maximum allowed applications ({activeItem.applicationsCount ?? activeItem.formQuotaLimit}/{activeItem.formQuotaLimit}) for <strong>{resolveLaunchTitle(activeItem.data)}</strong> have been filled. New submissions are locked until the organisation gets Super Admin permission to extend the form limit.
                </p>
                <button
                  type="button"
                  onClick={closeForm}
                  className="mt-5 rounded-xl bg-[#0b2545] px-5 py-2 text-xs font-black text-white hover:bg-[#163a6b]"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
                {/* Brief Notification Overview */}
                {(activeItem.data.shortDescription || activeItem.data.eligibilityCriteria) && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-slate-700">
                    {activeItem.data.shortDescription && (
                      <p className="leading-relaxed">{activeItem.data.shortDescription}</p>
                    )}
                    {activeItem.data.eligibilityCriteria && (
                      <p className="mt-2">
                        <strong className="text-slate-900">Eligibility:</strong> {activeItem.data.eligibilityCriteria}
                        {' '}· <strong>Age:</strong> {activeItem.data.minAge}–{activeItem.data.maxAge} yrs
                      </p>
                    )}
                  </div>
                )}

                {/* Exam / Selection Pattern Preview if configured */}
                {activeItem.data.testColumns.length > 0 && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-indigo-900">
                      <ClipboardList className="h-3.5 w-3.5" />
                      {activeItem.kind === 'scholarship' ? 'Examination Pattern' : 'Selection & Test Structure'}
                    </p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {activeItem.data.testColumns.map((col, i) => (
                        <div key={col.id} className="rounded-lg border border-indigo-100 bg-white px-3 py-2 text-[11px]">
                          <p className="font-extrabold text-slate-900">{i + 1}. {col.sectionName}</p>
                          <p className="text-slate-600">
                            {col.mode} · {col.questionsCount} Qs · {col.maxMarks} Marks · {col.durationMinutes} min
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Post Selection for Job Launches */}
                {activeItem.kind === 'job' && activeItem.data.posts.length > 0 && (
                  <div>
                    <label className="mb-1 block font-extrabold text-slate-800">
                      Applying for Post <span className="text-rose-600">*</span>
                    </label>
                    <select
                      required
                      value={selectedPost}
                      onChange={(e) => setSelectedPost(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      {activeItem.data.posts.map((p) => (
                        <option key={p.id} value={p.postName}>
                          {p.postName} ({p.vacancies} Vacancies · {p.salaryOrStipend || 'As per norms'})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Core Candidate Contact Fields */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-extrabold text-slate-800">
                      Candidate Full Name <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                      placeholder="Enter full name"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-extrabold text-slate-800">
                      Mobile Number (WhatsApp) <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-extrabold text-slate-800">Email Address</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                </div>

                {/* Dynamic Admin-Configured Fields */}
                <div className="grid gap-3 sm:grid-cols-2">
                  {enabledFields
                    .filter((f) => !['full_name', 'mobile', 'email'].includes(f.id))
                    .map((field) => {
                      const val = answers[field.id] || '';
                      const setVal = (next: string) => setAnswers((prev) => ({ ...prev, [field.id]: next }));
                      const opts = (field.options || '')
                        .split(',')
                        .map((o) => o.trim())
                        .filter(Boolean);
                      return (
                        <div key={field.id} className={field.type === 'textarea' ? 'sm:col-span-2' : ''}>
                          <label className="mb-1 block font-extrabold text-slate-800">
                            {field.label}{' '}
                            {field.required && <span className="text-rose-600">*</span>}
                          </label>
                          {field.type === 'textarea' ? (
                            <textarea
                              rows={2}
                              required={field.required}
                              value={val}
                              onChange={(e) => setVal(e.target.value)}
                              placeholder={field.placeholder || `Enter ${field.label}`}
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
                            />
                          ) : field.type === 'select' && opts.length > 0 ? (
                            <select
                              required={field.required}
                              value={val}
                              onChange={(e) => setVal(e.target.value)}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                            >
                              <option value="">Select {field.label}</option>
                              {opts.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : field.type === 'file' ? (
                            <input
                              type="text"
                              required={field.required}
                              value={val}
                              onChange={(e) => setVal(e.target.value)}
                              placeholder="Document Drive/Cloud link or Document Number / Ref"
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
                            />
                          ) : (
                            <input
                              type={field.type === 'phone' ? 'tel' : field.type}
                              required={field.required}
                              value={val}
                              onChange={(e) => setVal(e.target.value)}
                              placeholder={field.placeholder || `Enter ${field.label}`}
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
                            />
                          )}
                        </div>
                      );
                    })}
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                    {errorMsg}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                  <p className="text-[11px] text-slate-500">
                    Helpline: {activeItem.data.helplinePhone || activeItem.data.helplineEmail || orgDisplayName}
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Submitting Application…' : 'Submit Online Application'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};

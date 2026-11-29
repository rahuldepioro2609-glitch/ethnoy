// Institute Workspace → Applicants & Verification. Applications the Institute received, per examination:
// counts, tabs, search and filters run on the server (GET /api/center/applications/search, paged); the
// details panel reads one application and its review history; decisions use the existing review route.
// - Payment is never confirmed here: an application is "unpaid" or "fee waived" (payments, F-6, deferred).
// - Applicants cannot apply or upload documents through ELTNOY for Institute examinations yet; applications are
//   recorded by the Institute ("Record an application"), so only those details exist.
// - No bulk actions: the server reviews one application at a time.
import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Clock3, Eye, Plus, RefreshCw, Search, Users, XCircle } from 'lucide-react';
import { ApiError } from '../../api';
import {
  DEFAULT_SEARCH, PAYMENT_LABEL, indianDate, indianMobile, pageButtons, pageCount, searchPath,
  type PaymentFilter, type SearchState, type StatusFilter,
} from '../../utils/applicantsView';
import { examStatusLabel } from '../../utils/workspaceExams';
import { ApplicantDrawer, StatusBadge } from './applicants/ApplicantDrawer';
import { sendWorkspaceWrite, useWorkspaceResource } from './useWorkspaceResource';

/** Review status labels (also used by the Reports section). */
export const REVIEW_LABEL: Readonly<Record<string, string>> = Object.freeze({
  pending: 'Pending', verified: 'Verified', correction_requested: 'Returned for correction', flagged: 'Flagged', rejected: 'Rejected',
});

interface ApplicationRow {
  id: string; application_number: string; candidate_name: string; candidate_mobile: string; exam_id: string | null; exam_code: string | null;
  exam_title: string | null; stage: string; payment_status: string; review_status: string; created_at: string;
}
interface Counts { total: number; pending: number; verified: number; rejected: number; correction_requested: number; flagged: number }
interface SearchResponse { applications: ApplicationRow[]; total: number; page: number; pageSize: number; counts: Counts }
interface ExamOption { id: string; exam_code: string; title: string; lifecycle_status: string }

const inputClass = 'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100';
const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');
const emptyForm = { examId: '', candidateName: '', candidateEmail: '', candidateMobile: '', paymentStatus: 'unpaid' };

const TABS: ReadonlyArray<{ key: StatusFilter; label: string; count: (counts: Counts) => number; icon: React.ReactNode }> = [
  { key: 'all', label: 'All applications', count: (c) => c.total, icon: <Users className="h-4 w-4" /> },
  { key: 'pending', label: 'Pending verification', count: (c) => c.pending, icon: <Clock3 className="h-4 w-4" /> },
  { key: 'verified', label: 'Verified', count: (c) => c.verified, icon: <CheckCircle2 className="h-4 w-4" /> },
  { key: 'rejected', label: 'Rejected', count: (c) => c.rejected, icon: <XCircle className="h-4 w-4" /> },
];

const SummaryCard: React.FC<{ label: string; value: number | null; tone: string; icon: React.ReactNode }> = ({ label, value, tone, icon }) => (
  <div className="flex items-center gap-3 rounded-xl px-3 py-2">
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${tone}`} aria-hidden="true">{icon}</span>
    <div>
      <p className="text-xl font-black text-slate-900">{value === null ? '—' : value.toLocaleString('en-IN')}</p>
      <p className="text-xs font-semibold text-slate-500">{label}</p>
    </div>
  </div>
);

export const ApplicationsPanel: React.FC = () => {
  const [query, setQuery] = useState<SearchState>({ ...DEFAULT_SEARCH });
  const [searchText, setSearchText] = useState('');
  const page = useWorkspaceResource<SearchResponse>(searchPath(query));
  const exams = useWorkspaceResource<{ exams: ExamOption[] }>('/api/center/exams');
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Search waits until typing pauses, then goes to the server (page 1).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery((current) => (current.search === searchText.trim() ? current : { ...current, search: searchText.trim(), page: 1 }));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  // Keep the last good page on screen while the next one loads, so the table does not flash.
  const [lastData, setLastData] = useState<SearchResponse | null>(null);
  useEffect(() => { if (page.state.status === 'success') setLastData(page.state.data); }, [page.state]);
  const data = page.state.status === 'success' ? page.state.data : lastData;
  const loading = page.state.status === 'loading';

  const set = (patch: Partial<SearchState>) => setQuery((current) => ({ ...current, page: 1, ...patch }));
  const examList = exams.state.status === 'success' ? exams.state.data.exams : [];
  const selectedExam = examList.find((exam) => exam.id === query.examId) ?? null;
  const pages = data ? pageCount(data.total, data.pageSize) : 1;
  const firstRow = data && data.total > 0 ? (data.page - 1) * data.pageSize + 1 : 0;
  const lastRow = data ? Math.min(data.total, data.page * data.pageSize) : 0;
  const filtersActive = query.status !== 'all' || query.payment !== 'all' || query.search !== '';
  const counts = data?.counts ?? null;

  const statusOptions = useMemo(() => [
    { value: 'all', label: 'All statuses' }, { value: 'pending', label: 'Pending' }, { value: 'verified', label: 'Verified' },
    { value: 'correction_requested', label: 'Returned for correction' }, { value: 'flagged', label: 'Flagged' }, { value: 'rejected', label: 'Rejected' },
  ], []);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    setNotice(null);
    try {
      const created = await sendWorkspaceWrite<{ application: { application_number: string; candidate_name: string } }>('/api/center/applications', 'POST', {
        examId: form.examId || null, candidateName: form.candidateName.trim(), candidateEmail: form.candidateEmail.trim(),
        candidateMobile: form.candidateMobile.trim(), paymentStatus: form.paymentStatus,
      });
      setNotice(`Application ${created.application.application_number} recorded for ${created.application.candidate_name}.`);
      setForm({ ...emptyForm, examId: form.examId });
      setShowForm(false);
      page.reload();
    } catch (error) {
      setFormError(errorText(error));
    } finally {
      setSaving(false);
    }
  };
  const formValid = form.candidateName.trim().length >= 2;

  return (
    <section className="space-y-4" aria-labelledby="applicants-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-500">Institute Workspace › Applicants & Verification</p>
          <h2 id="applicants-heading" className="text-2xl font-black text-[#0B2E59]">Applicants & Verification</h2>
          <p className="text-sm text-slate-600">Manage applications and approve, return or reject candidates for your examinations.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => { page.reload(); exams.reload(); }} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50" aria-label="Refresh applications">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /><span className="hidden sm:inline">Refresh</span>
          </button>
          <button type="button" onClick={() => { setShowForm(!showForm); setFormError(null); }} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-600">
            <Plus className="h-4 w-4" aria-hidden="true" />{showForm ? 'Close form' : 'Record an application'}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={(event) => void add(event)} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
          <p className="text-xs text-slate-600 sm:col-span-2 lg:col-span-5">Record an application your institute received outside ELTNOY. Fees can be recorded as unpaid or waived only; ELTNOY does not confirm payments.</p>
          <label className="text-xs font-bold text-slate-700">Examination<select className={`${inputClass} mt-1`} value={form.examId} onChange={(event) => setForm({ ...form, examId: event.target.value })}><option value="">No examination</option>{examList.map((exam) => <option key={exam.id} value={exam.id}>{exam.title} ({exam.exam_code})</option>)}</select></label>
          <label className="text-xs font-bold text-slate-700">Candidate name<span className="text-rose-600">*</span><input className={`${inputClass} mt-1`} value={form.candidateName} onChange={(event) => setForm({ ...form, candidateName: event.target.value })} maxLength={120} required /></label>
          <label className="text-xs font-bold text-slate-700">Email<input type="email" className={`${inputClass} mt-1`} value={form.candidateEmail} onChange={(event) => setForm({ ...form, candidateEmail: event.target.value })} maxLength={254} /></label>
          <label className="text-xs font-bold text-slate-700">Mobile<input inputMode="tel" className={`${inputClass} mt-1`} value={form.candidateMobile} onChange={(event) => setForm({ ...form, candidateMobile: event.target.value })} maxLength={20} placeholder="10-digit mobile" /></label>
          <label className="text-xs font-bold text-slate-700">Fee<select className={`${inputClass} mt-1`} value={form.paymentStatus} onChange={(event) => setForm({ ...form, paymentStatus: event.target.value })}><option value="unpaid">Unpaid</option><option value="waived">Fee waived</option></select></label>
          {formError && <p role="alert" className="text-sm text-rose-800 sm:col-span-2 lg:col-span-5">{formError}</p>}
          <div className="sm:col-span-2 lg:col-span-5"><button type="submit" disabled={saving || !formValid} className="rounded-lg bg-[#0B2E59] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save application'}</button></div>
        </form>
      )}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <label htmlFor="applicants-exam" className="text-xs font-bold text-slate-700">Examination</label>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <select id="applicants-exam" className={`${inputClass} min-w-0 flex-1`} value={query.examId} onChange={(event) => { set({ examId: event.target.value }); setOpenId(null); }}>
              <option value="all">All examinations</option>
              {examList.map((exam) => <option key={exam.id} value={exam.id}>{exam.title} ({exam.exam_code})</option>)}
              <option value="none">Recorded without an examination</option>
            </select>
            {selectedExam && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">{examStatusLabel(selectedExam.lifecycle_status)}</span>}
          </div>
          {exams.state.status === 'error' && <p role="alert" className="mt-1 text-xs text-rose-800">Examinations could not be loaded: {exams.state.message}</p>}
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:grid-cols-4" aria-live="polite">
          <SummaryCard label="Total applications" value={counts?.total ?? null} tone="bg-blue-50 text-blue-700" icon={<Users className="h-5 w-5" />} />
          <SummaryCard label="Verified" value={counts?.verified ?? null} tone="bg-emerald-600 text-white" icon={<CheckCircle2 className="h-5 w-5" />} />
          <SummaryCard label="Pending" value={counts?.pending ?? null} tone="bg-amber-400 text-white" icon={<Clock3 className="h-5 w-5" />} />
          <SummaryCard label="Rejected" value={counts?.rejected ?? null} tone="bg-rose-600 text-white" icon={<XCircle className="h-5 w-5" />} />
        </div>
      </div>

      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div role="tablist" aria-label="Application status" className="flex gap-1 overflow-x-auto border-b border-slate-200 px-3">
          {TABS.map((tab) => {
            const active = query.status === tab.key;
            return (
              <button key={tab.key} type="button" role="tab" aria-selected={active} onClick={() => set({ status: tab.key })}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3 text-sm font-semibold ${active ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
                <span aria-hidden="true">{tab.icon}</span>{tab.label}{counts && <span className="text-slate-500">({tab.count(counts).toLocaleString('en-IN')})</span>}
              </button>
            );
          })}
          {counts && (counts.correction_requested > 0 || counts.flagged > 0) && (
            <span className="ml-auto hidden shrink-0 items-center gap-3 px-2 text-xs text-slate-500 md:flex">
              <span>Returned: {counts.correction_requested}</span><span>Flagged: {counts.flagged}</span>
            </span>
          )}
        </div>

        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
          <div>
            <label htmlFor="applicants-search" className="text-xs font-bold text-slate-700">Search</label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input id="applicants-search" type="search" className={`${inputClass} pl-9`} value={searchText} maxLength={100} onChange={(event) => setSearchText(event.target.value)} placeholder="Name, application no., mobile or email" />
            </div>
          </div>
          <label className="text-xs font-bold text-slate-700">Verification status
            <select className={`${inputClass} mt-1`} value={query.status} onChange={(event) => set({ status: event.target.value as StatusFilter })}>
              {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-700">Fee status
            <select className={`${inputClass} mt-1`} value={query.payment} onChange={(event) => set({ payment: event.target.value as PaymentFilter })}>
              <option value="all">All</option><option value="unpaid">Unpaid</option><option value="waived">Fee waived</option>
            </select>
          </label>
          <label className="text-xs font-bold text-slate-700">Rows per page
            <select className={`${inputClass} mt-1`} value={query.pageSize} onChange={(event) => set({ pageSize: Number(event.target.value) as SearchState['pageSize'] })}>
              <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option>
            </select>
          </label>
        </div>

        {page.state.status === 'error' && (
          <div role="alert" className="m-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            Applications could not be loaded: {page.state.message}
            <button type="button" onClick={page.reload} className="ml-2 font-bold underline">Try again</button>
          </div>
        )}
        {!data && loading && (
          <div className="space-y-2 p-4" role="status" aria-label="Loading applications">
            {Array.from({ length: 6 }, (_, index) => <div key={index} className="h-10 animate-pulse rounded-lg bg-slate-100" />)}
          </div>
        )}
        {data && data.applications.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-600">
            {filtersActive ? (
              <>No applications match these filters. <button type="button" className="font-bold text-emerald-800 underline" onClick={() => { setSearchText(''); setQuery((current) => ({ ...current, status: 'all', payment: 'all', search: '', page: 1 })); }}>Clear filters</button></>
            ) : (
              <>No applications yet{selectedExam ? ' for this examination' : ''}. Use “Record an application” to add one your institute received.</>
            )}
          </div>
        )}
        {data && data.applications.length > 0 && (
          <div className={`overflow-x-auto transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
            <table className="w-full min-w-[820px] text-left text-sm">
              <caption className="sr-only">Applications, page {data.page} of {pages}</caption>
              <thead className="bg-slate-50 text-xs font-bold text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3">#</th>
                  <th scope="col" className="px-3 py-3">Application no.</th>
                  <th scope="col" className="px-3 py-3">Applicant name</th>
                  {query.examId === 'all' && <th scope="col" className="px-3 py-3">Examination</th>}
                  <th scope="col" className="px-3 py-3">Mobile</th>
                  <th scope="col" className="px-3 py-3">Applied on</th>
                  <th scope="col" className="px-3 py-3">Verification</th>
                  <th scope="col" className="px-3 py-3">Fee</th>
                  <th scope="col" className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.applications.map((row, index) => (
                  <tr key={row.id} className={`hover:bg-slate-50 ${openId === row.id ? 'bg-emerald-50/60' : ''}`}>
                    <td className="px-4 py-3 text-slate-500">{firstRow + index}</td>
                    <td className="px-3 py-3 font-semibold text-slate-800">{row.application_number}</td>
                    <th scope="row" className="px-3 py-3 font-semibold text-slate-900">{row.candidate_name}</th>
                    {query.examId === 'all' && <td className="px-3 py-3 text-xs text-slate-600">{row.exam_code ?? '—'}</td>}
                    <td className="whitespace-nowrap px-3 py-3 text-slate-700">{indianMobile(row.candidate_mobile)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-slate-700">{indianDate(row.created_at)}</td>
                    <td className="px-3 py-3"><StatusBadge status={row.review_status} /></td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${row.payment_status === 'waived' ? 'bg-slate-50 text-slate-700 ring-slate-200' : 'bg-rose-50 text-rose-700 ring-rose-200'}`}>{PAYMENT_LABEL[row.payment_status] ?? row.payment_status}</span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button type="button" onClick={() => setOpenId(row.id)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-white" aria-label={`View ${row.application_number}`}>
                        <Eye className="h-4 w-4" aria-hidden="true" />View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.total > 0 && (
          <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
            <p className="text-sm text-slate-600">Showing {firstRow}–{lastRow} of {data.total.toLocaleString('en-IN')} applications</p>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Previous page" disabled={data.page <= 1 || loading} onClick={() => setQuery((current) => ({ ...current, page: current.page - 1 }))} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              {pageButtons(data.page, pages).map((item, index) => item === null
                ? <span key={`gap-${index}`} className="px-1 text-slate-400" aria-hidden="true">…</span>
                : (
                  <button key={item} type="button" aria-current={item === data.page ? 'page' : undefined} disabled={loading} onClick={() => setQuery((current) => ({ ...current, page: item }))}
                    className={`min-w-9 rounded-lg px-2.5 py-1.5 text-sm font-bold ${item === data.page ? 'bg-emerald-700 text-white' : 'text-slate-700 hover:bg-slate-100'}`}>{item}</button>
                ))}
              <button type="button" aria-label="Next page" disabled={data.page >= pages || loading} onClick={() => setQuery((current) => ({ ...current, page: current.page + 1 }))} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </nav>
        )}
      </div>

      <p className="text-xs text-slate-500">
        Applicants cannot apply, upload documents or pay through ELTNOY for Institute examinations yet. Fees show what your institute recorded (unpaid or waived); no payment is confirmed here. Applications are reviewed one at a time.
      </p>

      {openId && (
        <ApplicantDrawer
          applicationId={openId}
          onClose={() => setOpenId(null)}
          onDecided={(message) => { setNotice(message); page.reload(); }}
        />
      )}
    </section>
  );
};

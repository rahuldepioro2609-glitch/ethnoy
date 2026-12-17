// Question Bank → Tender to Question Paper: counts, filters and the tender list (GET /api/center/tenders),
// creating and editing draft tenders (POST / PATCH /api/center/tenders), and the detail panel.
// Institute-internal: questions are entered by the Institute account (no paper-setter accounts until
// Q117 / D-08 / C-18) and nothing is sent to ELTNOY until decision F-5.
import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardList, Eye, FileText, Plus, RefreshCw, Search, Users } from 'lucide-react';
import { ApiError, apiRequest } from '../../../api';
import { indianDate } from '../../../utils/applicantsView';
import { QUESTION_TYPE_LABEL } from '../../../utils/workspaceQuestions';
import {
  EMPTY_TENDER_FORM, TENDER_LANGUAGES, TENDER_STATUS_LABEL, TENDER_STATUS_TONE, formFromTender, tenderBody, tenderFormIssues,
  type TenderForm, type TenderStatus,
} from '../../../utils/tenderView';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from '../finance/parts';
import { sendWorkspaceWrite, useWorkspaceResource } from '../useWorkspaceResource';
import { TenderDrawer } from './TenderDrawer';

interface TenderRow { id: string; tender_code: string; exam_code: string; exam_title: string; subject: string; question_type: string; required_count: number; deadline: string; status: TenderStatus; submitted: number; approved: number; in_review: number; paper_versions: number; finalized: boolean }
interface Counts { total: number; draft: number; open: number; closed: number; cancelled: number; with_paper: number; finalized: number; questions: number }
interface ListResponse { tenders: TenderRow[]; total: number; page: number; pageSize: number; counts: Counts }
interface ExamOption { id: string; exam_code: string; title: string; lifecycle_status: string }

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');

const Stat: React.FC<{ label: string; value: number | undefined; icon: React.ReactNode; tone: string }> = ({ label, value, icon, tone }) => (
  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
    <span className={`grid h-8 w-8 place-items-center rounded-lg ${tone}`} aria-hidden="true">{icon}</span>
    <div><p className="text-lg font-black text-slate-900">{value === undefined ? '—' : value.toLocaleString('en-IN')}</p><p className="text-[11px] font-semibold text-slate-500">{label}</p></div>
  </div>
);

const TenderFormView: React.FC<{ exams: ExamOption[]; editing: { id: string; expectedUpdatedAt: string; form: TenderForm } | null; onDone: (message: string, id: string) => void; onCancel: () => void }> = ({ exams, editing, onDone, onCancel }) => {
  const [form, setForm] = useState<TenderForm>(editing?.form ?? { ...EMPTY_TENDER_FORM, examId: exams[0]?.id ?? '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const issues = tenderFormIssues(form, Boolean(editing));
  const set = (patch: Partial<TenderForm>) => setForm({ ...form, ...patch });
  const total = ['easyCount', 'mediumCount', 'hardCount'].reduce((sum, key) => sum + (Number(form[key as keyof TenderForm]) || 0), 0);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (editing) {
        await sendWorkspaceWrite(`/api/center/tenders/${encodeURIComponent(editing.id)}`, 'PATCH', tenderBody(form, { expectedUpdatedAt: editing.expectedUpdatedAt }));
        onDone('Tender saved.', editing.id);
      } else {
        const result = await sendWorkspaceWrite<{ tender: { id: string; tender_code: string } }>('/api/center/tenders', 'POST', tenderBody(form, null));
        onDone(`${result.tender.tender_code} created as a draft.`, result.tender.id);
      }
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };
  const label = 'text-xs font-bold text-slate-700';
  return (
    <section className="rounded-2xl border border-brand-200 bg-white p-4 shadow-sm sm:p-5" aria-label={editing ? 'Edit tender' : 'Create tender'}>
      <h3 className="text-base font-extrabold text-eltnoy-navy-800">{editing ? 'Edit draft tender' : 'Create tender'}</h3>
      <p className="text-xs text-slate-500">A tender specifies the questions your organisation needs for one examination. It can be edited only while it is a draft.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={`${label} sm:col-span-2`}>Examination<span className="text-rose-600">*</span>
          <select className={`${selectClass} mt-1`} value={form.examId} disabled={Boolean(editing)} onChange={(event) => set({ examId: event.target.value })}>
            {exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.title} ({exam.exam_code})</option>)}
          </select>
        </label>
        <label className={label}>Subject<span className="text-rose-600">*</span><input className={`${selectClass} mt-1`} maxLength={80} value={form.subject} onChange={(event) => set({ subject: event.target.value })} placeholder="e.g. General Science" /></label>
        <label className={label}>Question type<span className="text-rose-600">*</span>
          <select className={`${selectClass} mt-1`} value={form.questionType} onChange={(event) => set({ questionType: event.target.value as TenderForm['questionType'] })}>
            {Object.entries(QUESTION_TYPE_LABEL).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
          </select>
        </label>
        <fieldset className="sm:col-span-2">
          <legend className={label}>Questions required by difficulty<span className="text-rose-600">*</span> <span className="font-normal text-slate-500">(total {total})</span></legend>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {([['easyCount', 'Easy'], ['mediumCount', 'Medium'], ['hardCount', 'Hard']] as const).map(([key, text]) => (
              <label key={key} className="text-[11px] text-slate-600">{text}<input type="number" min={0} max={1000} className={`${selectClass} mt-0.5`} value={form[key]} onChange={(event) => set({ [key]: event.target.value })} /></label>
            ))}
          </div>
        </fieldset>
        <label className={label}>Marks per question<span className="text-rose-600">*</span><input type="number" min={0.25} max={100} step={0.25} className={`${selectClass} mt-1`} value={form.marksPerQuestion} onChange={(event) => set({ marksPerQuestion: event.target.value })} /></label>
        <label className={label}>Negative marks<input type="number" min={0} max={100} step={0.25} className={`${selectClass} mt-1`} value={form.negativeMarks} onChange={(event) => set({ negativeMarks: event.target.value })} /></label>
        <label className={label}>Submission deadline (IST)<span className="text-rose-600">*</span><input type="datetime-local" className={`${selectClass} mt-1`} value={form.deadline} onChange={(event) => set({ deadline: event.target.value })} /></label>
        <fieldset className="sm:col-span-2 lg:col-span-3">
          <legend className={label}>Languages<span className="text-rose-600">*</span></legend>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {TENDER_LANGUAGES.map((language) => (
              <label key={language} className="flex items-center gap-1 text-sm text-slate-700"><input type="checkbox" className="accent-brand-700" checked={form.languages.includes(language)} onChange={(event) => set({ languages: event.target.checked ? [...form.languages, language] : form.languages.filter((item) => item !== language) })} />{language}</label>
            ))}
          </div>
        </fieldset>
        <label className={`${label} sm:col-span-2`}>Syllabus / topics<textarea className={`${selectClass} mt-1`} rows={3} maxLength={2000} value={form.topics} onChange={(event) => set({ topics: event.target.value })} placeholder="e.g. Human physiology, Cell biology, Genetics" /></label>
        <label className={`${label} sm:col-span-2`}>Instructions for question setters<textarea className={`${selectClass} mt-1`} rows={3} maxLength={4000} value={form.instructions} onChange={(event) => set({ instructions: event.target.value })} /></label>
        <label className={`${label} sm:col-span-2 lg:col-span-4`}>Requirements for paper setters<textarea className={`${selectClass} mt-1`} rows={2} maxLength={1000} value={form.setterRequirements} onChange={(event) => set({ setterRequirements: event.target.value })} placeholder="e.g. M.Sc Nursing with 5 years of teaching" /></label>
      </div>
      {issues.length > 0 && <ul className="mt-3 list-disc space-y-0.5 rounded-lg bg-amber-50 p-3 pl-7 text-xs text-amber-900">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
      {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={busy || issues.length > 0} onClick={() => void save()} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : editing ? 'Save draft' : 'Create draft tender'}</button>
        <button type="button" disabled={busy} onClick={onCancel} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700">Cancel</button>
      </div>
    </section>
  );
};

export const TenderPanel: React.FC = () => {
  const exams = useWorkspaceResource<{ exams: ExamOption[] }>('/api/center/exams');
  const examList = exams.state.status === 'success' ? exams.state.data.exams : [];
  const [examId, setExamId] = useState('all');
  const [status, setStatus] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ ...(examId !== 'all' ? { examId } : {}), ...(status !== 'all' ? { status } : {}), ...(search ? { search } : {}), ...(page > 1 ? { page: String(page) } : {}) }).toString();
  const list = useWorkspaceResource<ListResponse>(`/api/center/tenders${params ? `?${params}` : ''}`);
  const [form, setForm] = useState<null | 'new' | { id: string; expectedUpdatedAt: string; form: TenderForm }>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => { if (search !== searchText.trim()) { setSearch(searchText.trim()); setPage(1); } }, 350);
    return () => window.clearTimeout(timer);
  }, [searchText, search]);
  const counts = list.state.status === 'success' ? list.state.data.counts : undefined;

  const startEdit = async (id: string) => {
    setEditError(null);
    try {
      const data = await apiRequest<{ tender: Record<string, unknown> }>(`/api/center/tenders/${encodeURIComponent(id)}`);
      if (data.tender.status !== 'draft') { setEditError('Only a draft tender can be edited.'); return; }
      setOpenId(null);
      setForm({ id, expectedUpdatedAt: String(data.tender.updated_at), form: formFromTender(data.tender) });
    } catch (error) {
      setEditError(errorText(error));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold text-eltnoy-navy-800">Tender to Question Paper</h3>
          <p className="text-sm text-slate-600">Create tenders, collect and review questions, and generate question papers for your examinations.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={list.reload} aria-label="Refresh tenders" className="rounded-lg border border-slate-300 bg-white p-2.5 text-slate-700 hover:bg-slate-50"><RefreshCw className={`h-4 w-4 ${list.state.status === 'loading' ? 'animate-spin' : ''}`} aria-hidden="true" /></button>
          <button type="button" disabled={examList.length === 0} onClick={() => { setForm('new'); setNotice(null); }} className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-50"><Plus className="h-4 w-4" aria-hidden="true" />Create tender</button>
        </div>
      </div>
      <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Paper setters cannot sign in to ELTNOY yet, so your institute enters their questions here. Sending a paper to ELTNOY for review waits for an ELTNOY decision (F-5); papers stay with your institute.
      </p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6" aria-live="polite">
        <Stat label="Total tenders" value={counts?.total} icon={<FileText className="h-4 w-4" />} tone="bg-blue-50 text-blue-700" />
        <Stat label="Open for questions" value={counts?.open} icon={<ClipboardList className="h-4 w-4" />} tone="bg-sky-50 text-sky-700" />
        <Stat label="Questions submitted" value={counts?.questions} icon={<Users className="h-4 w-4" />} tone="bg-violet-50 text-violet-700" />
        <Stat label="Paper generated" value={counts?.with_paper} icon={<CheckCircle2 className="h-4 w-4" />} tone="bg-emerald-50 text-emerald-700" />
        <Stat label="Paper finalized" value={counts?.finalized} icon={<CheckCircle2 className="h-4 w-4" />} tone="bg-brand-600 text-white" />
        <Stat label="Drafts" value={counts?.draft} icon={<FileText className="h-4 w-4" />} tone="bg-slate-100 text-slate-700" />
      </div>

      {form && examList.length > 0 && (
        <TenderFormView exams={examList} editing={form === 'new' ? null : form} onCancel={() => setForm(null)} onDone={(message, id) => { setNotice(message); setForm(null); list.reload(); setOpenId(id); }} />
      )}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
      {editError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{editError}</p>}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-3">
          <label className="text-xs font-bold text-slate-700">Examination
            <select className={`${selectClass} mt-1`} value={examId} onChange={(event) => { setExamId(event.target.value); setPage(1); }}>
              <option value="all">All examinations</option>{examList.map((exam) => <option key={exam.id} value={exam.id}>{exam.title} ({exam.exam_code})</option>)}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-700">Tender status
            <select className={`${selectClass} mt-1`} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="all">All statuses</option>{Object.entries(TENDER_STATUS_LABEL).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
            </select>
          </label>
          <div>
            <label htmlFor="tender-search" className="text-xs font-bold text-slate-700">Search</label>
            <div className="relative mt-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input id="tender-search" type="search" maxLength={100} className={`${selectClass} pl-9`} value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Tender ID or subject" /></div>
          </div>
        </div>
        {list.state.status === 'loading' && <div className="p-4"><Skeleton rows={5} label="Loading tenders" /></div>}
        {list.state.status === 'error' && <div className="p-4"><ErrorBox message={`Tenders could not be loaded: ${list.state.message}`} onRetry={list.reload} /></div>}
        {list.state.status === 'success' && (list.state.data.tenders.length === 0 ? <div className="p-4"><Empty>{counts?.total ? 'No tenders match these filters.' : 'No tenders yet. Use “Create tender” to specify the questions you need.'}</Empty></div> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold text-slate-600"><tr><th scope="col" className="px-4 py-2.5">Tender ID</th><th scope="col" className="px-3 py-2.5">Examination</th><th scope="col" className="px-3 py-2.5">Subject</th><th scope="col" className="px-3 py-2.5">Question type</th><th scope="col" className="px-3 py-2.5">Required</th><th scope="col" className="px-3 py-2.5">Approved / submitted</th><th scope="col" className="px-3 py-2.5">Deadline</th><th scope="col" className="px-3 py-2.5">Status</th><th scope="col" className="px-3 py-2.5 text-right">Actions</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {list.state.data.tenders.map((row) => (
                    <tr key={row.id} className={openId === row.id ? 'bg-emerald-50/60' : 'hover:bg-slate-50'}>
                      <th scope="row" className="px-4 py-2.5 font-mono text-xs font-bold text-slate-800">{row.tender_code}</th>
                      <td className="px-3 py-2.5 text-xs text-slate-600">{row.exam_code}</td>
                      <td className="px-3 py-2.5 font-semibold">{row.subject}</td>
                      <td className="px-3 py-2.5">{QUESTION_TYPE_LABEL[row.question_type as keyof typeof QUESTION_TYPE_LABEL] ?? row.question_type}</td>
                      <td className="px-3 py-2.5">{row.required_count}</td>
                      <td className="px-3 py-2.5">{row.approved} / {row.submitted}{row.in_review > 0 && <span className="ml-1 text-xs text-amber-700">({row.in_review} to review)</span>}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs">{indianDate(row.deadline)}</td>
                      <td className="px-3 py-2.5"><Badge tone={row.finalized ? 'green' : TENDER_STATUS_TONE[row.status]}>{row.finalized ? 'Paper finalized' : row.paper_versions > 0 && row.status !== 'cancelled' ? 'Paper generated' : TENDER_STATUS_LABEL[row.status]}</Badge></td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="flex justify-end gap-1">
                          {row.status === 'draft' && <button type="button" onClick={() => void startEdit(row.id)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-slate-700">Edit</button>}
                          <button type="button" onClick={() => setOpenId(row.id)} aria-label={`View ${row.tender_code}`} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-slate-700"><Eye className="h-3.5 w-3.5" aria-hidden="true" />View</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={list.state.data.page} pageSize={list.state.data.pageSize} total={list.state.data.total} noun="tenders" onPage={setPage} />
          </>
        ))}
      </div>
      <p className="text-xs text-slate-500">Deadlines are in India time (IST). Tender status, questions and papers are visible only to your institute.</p>
      {openId && <TenderDrawer tenderId={openId} onClose={() => setOpenId(null)} onChanged={list.reload} onEdit={(id) => void startEdit(id)} />}
    </div>
  );
};

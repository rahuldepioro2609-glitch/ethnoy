// Institute Workspace → Admit Cards. One examination at a time: applications with their admit cards, counts per
// workflow state, search and paging from GET /api/center/admit-cards/search; draft generation through the
// existing POST /api/center/admit-cards/generate (per-exam lock, only verified applications without a card,
// audited). D-02 / A-06: the Institute generates drafts; drafts enter ELTNOY's release queue automatically
// and only an ELTNOY Super Admin releases or revokes them, so there is no release, submit or regenerate control.
import React, { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, ClipboardList, CreditCard, Eye, Info, RefreshCw, Search, Send, Users, XCircle } from 'lucide-react';
import { ApiError } from '../../api';
import { indianDate } from '../../utils/applicantsView';
import {
  ADMIT_TABS, admitSearchPath, cardStatus, eligibility, examTimeLabel, releaseNote, type AdmitCounts, type AdmitRow, type AdmitTab,
} from '../../utils/admitCardView';
import { examStatusLabel } from '../../utils/workspaceExams';
import { AdmitCardDrawer } from './admitCards/AdmitCardDrawer';
import type { PreviewExam, PreviewTemplate } from './admitCards/AdmitCardPreview';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from './finance/parts';
import { sendWorkspaceWrite, useWorkspaceResource } from './useWorkspaceResource';

export const TICKET_STATUS_LABEL: Readonly<Record<string, string>> = Object.freeze({
  generated: 'Draft (awaiting ELTNOY release)', released: 'Released by ELTNOY', revoked: 'Revoked by ELTNOY',
});

interface ExamOption { id: string; exam_code: string; title: string; lifecycle_status: string }
interface SearchResponse {
  exam: PreviewExam & { id: string; lifecycle_status: string };
  template: PreviewTemplate | null;
  counts: AdmitCounts;
  rows: AdmitRow[];
  total: number; page: number; pageSize: number;
}

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');
const CLOSED = new Set(['cancelled', 'archived']);

const Stat: React.FC<{ label: string; value: number | undefined; tone: string; icon: React.ReactNode }> = ({ label, value, tone, icon }) => (
  <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${tone}`} aria-hidden="true">{icon}</span>
    <div><p className="text-xl font-black text-slate-900">{value === undefined ? '—' : value.toLocaleString('en-IN')}</p><p className="text-xs font-semibold text-slate-500">{label}</p></div>
  </div>
);

export const AdmitCardsPanel: React.FC = () => {
  const exams = useWorkspaceResource<{ exams: ExamOption[] }>('/api/center/exams');
  const examList = exams.state.status === 'success' ? exams.state.data.exams : [];
  const [examId, setExamId] = useState('');
  const [tab, setTab] = useState<AdmitTab>('all');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [openRow, setOpenRow] = useState<AdmitRow | null>(null);
  const [generating, setGenerating] = useState<{ centerCode: string; centerName: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => { if (!examId && examList.length > 0) setExamId(examList[0].id); }, [examId, examList]);
  useEffect(() => {
    const timer = window.setTimeout(() => { if (search !== searchText.trim()) { setSearch(searchText.trim()); setPage(1); } }, 350);
    return () => window.clearTimeout(timer);
  }, [searchText, search]);

  // No examination chosen yet: the hook still needs a path, so it reads the exam list (harmless) instead.
  const list = useWorkspaceResource<SearchResponse>(examId ? admitSearchPath({ examId, tab, search, page, pageSize }) : '/api/center/exams');
  const [last, setLast] = useState<SearchResponse | null>(null);
  useEffect(() => { if (list.state.status === 'success' && examId && 'counts' in (list.state.data as object)) setLast(list.state.data); }, [list.state, examId]);
  const data = last && last.exam.id === examId ? last : null;
  const loading = list.state.status === 'loading';
  const counts = data?.counts;
  const closed = data ? CLOSED.has(data.exam.lifecycle_status) : false;

  const chooseExam = (id: string) => { setExamId(id); setTab('all'); setPage(1); setOpenRow(null); setNotice(null); setError(null); };

  const generate = async () => {
    if (!generating || !data) return;
    setBusy(true);
    setError(null);
    try {
      const result = await sendWorkspaceWrite<{ generated: number }>('/api/center/admit-cards/generate', 'POST', {
        examId, centerCode: generating.centerCode.trim(), centerName: generating.centerName.trim(),
      });
      setNotice(result.generated === 0
        ? 'No new drafts: every verified application of this examination already has an admit card.'
        : `${result.generated} draft admit card${result.generated === 1 ? '' : 's'} generated for ${data.exam.exam_code}. They are in ELTNOY’s release queue.`);
      setGenerating(null);
      setTab('draft');
      setPage(1);
      list.reload();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };
  const generateValid = generating !== null && generating.centerCode.trim().length >= 2 && generating.centerName.trim().length >= 2;

  return (
    <section className="space-y-4" aria-labelledby="admit-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-500">Institute Workspace › Admit Cards</p>
          <h2 id="admit-heading" className="text-2xl font-black text-[#0B2E59]">Admit Cards</h2>
          <p className="text-sm text-slate-600">Prepare and manage admit cards for verified applicants across your examinations.</p>
        </div>
        <button type="button" onClick={() => { exams.reload(); list.reload(); }} aria-label="Refresh admit cards" className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /><span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.3fr)_auto_minmax(0,1fr)]">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <label htmlFor="admit-exam" className="text-xs font-bold text-slate-700">Select examination</label>
          <div className="mt-1 flex items-center gap-2">
            <select id="admit-exam" className={`${selectClass} min-w-0 flex-1`} value={examId} onChange={(event) => chooseExam(event.target.value)} disabled={examList.length === 0}>
              {examList.length === 0 && <option value="">{exams.state.status === 'loading' ? 'Loading examinations…' : 'No examinations yet'}</option>}
              {examList.map((exam) => <option key={exam.id} value={exam.id}>{exam.title} ({exam.exam_code})</option>)}
            </select>
            {data && <Badge tone={closed ? 'red' : ['approved', 'published', 'registration_open', 'closed'].includes(data.exam.lifecycle_status) ? 'green' : 'amber'}>{examStatusLabel(data.exam.lifecycle_status)}</Badge>}
          </div>
          {exams.state.status === 'error' && <p role="alert" className="mt-1 text-xs text-rose-800">{exams.state.message}</p>}
        </div>
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
          <CalendarDays className="h-4 w-4 text-[#0B2E59]" aria-hidden="true" />
          <span>Exam date: <strong>{data ? `${indianDate(`${data.exam.exam_date}T12:00:00+05:30`)}, ${examTimeLabel(data.exam.exam_time)}` : '—'}</strong></span>
        </div>
        <div className="flex items-start gap-2 rounded-2xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p><strong>Release is controlled by ELTNOY (D-02).</strong> {data ? releaseNote(data.exam.lifecycle_status) : 'Your institute generates drafts; ELTNOY releases them.'}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" aria-live="polite">
        <Stat label="Total applications" value={counts?.applications} tone="bg-blue-50 text-blue-700" icon={<Users className="h-5 w-5" />} />
        <Stat label="Verified / eligible" value={counts?.verified} tone="bg-emerald-600 text-white" icon={<CheckCircle2 className="h-5 w-5" />} />
        <Stat label="Draft admit cards" value={counts ? counts.drafts + counts.held : undefined} tone="bg-violet-50 text-violet-700" icon={<CreditCard className="h-5 w-5" />} />
        <Stat label="Released by ELTNOY" value={counts?.released} tone="bg-amber-400 text-white" icon={<Send className="h-5 w-5" />} />
        <Stat label="Not eligible / rejected" value={counts?.rejected} tone="bg-rose-600 text-white" icon={<XCircle className="h-5 w-5" />} />
      </div>

      {data && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
          <p className="text-sm text-emerald-950"><strong>{counts?.eligible ?? 0}</strong> verified application{counts?.eligible === 1 ? '' : 's'} without an admit card.{counts && counts.held > 0 ? ` ${counts.held} draft${counts.held === 1 ? ' is' : 's are'} held because the application is no longer verified.` : ''}</p>
          <button type="button" disabled={closed || !counts || counts.eligible === 0 || busy} onClick={() => { setGenerating({ centerCode: '', centerName: '' }); setError(null); setNotice(null); }} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-50">
            <ClipboardList className="h-4 w-4" aria-hidden="true" />Generate drafts{counts && counts.eligible > 0 ? ` for ${counts.eligible}` : ''}
          </button>
        </div>
      )}
      {generating && data && (
        <div role="alertdialog" aria-label="Confirm draft generation" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">Generate {counts?.eligible} draft admit card{counts?.eligible === 1 ? '' : 's'} for {data.exam.title}?</p>
          <p className="mt-1 text-xs">Each verified application without a card gets a roll number and a seat at this centre. Existing cards are not changed. Drafts are released only by ELTNOY.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <label className="text-xs font-bold">Centre code<input className={`${selectClass} mt-1`} maxLength={40} value={generating.centerCode} onChange={(event) => setGenerating({ ...generating, centerCode: event.target.value })} placeholder="e.g. IND-01" /></label>
            <label className="text-xs font-bold">Centre name<input className={`${selectClass} mt-1`} maxLength={150} value={generating.centerName} onChange={(event) => setGenerating({ ...generating, centerName: event.target.value })} placeholder="e.g. Indore Examination Centre" /></label>
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={!generateValid || busy} onClick={() => void generate()} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Generating…' : 'Confirm and generate'}</button>
            <button type="button" disabled={busy} onClick={() => setGenerating(null)} className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-bold">Cancel</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}

      {exams.state.status === 'success' && examList.length === 0 ? <Empty>No examinations yet. Create one in Exam Management first.</Empty> : (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div role="tablist" aria-label="Admit card workflow" className="flex gap-1 overflow-x-auto border-b border-slate-200 px-3">
            {ADMIT_TABS.filter((item) => !item.hideWhenEmpty || (counts && item.count(counts) > 0) || tab === item.key).map((item) => (
              <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} onClick={() => { setTab(item.key); setPage(1); }}
                className={`shrink-0 border-b-2 px-3 py-3 text-sm font-semibold ${tab === item.key ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
                {item.label}{counts && <span className="ml-1 text-slate-500">({item.count(counts).toLocaleString('en-IN')})</span>}
              </button>
            ))}
          </div>
          <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-[minmax(0,1fr)_160px]">
            <div>
              <label htmlFor="admit-search" className="text-xs font-bold text-slate-700">Search</label>
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input id="admit-search" type="search" maxLength={100} className={`${selectClass} pl-9`} value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Application no., name or roll number" />
              </div>
            </div>
            <label className="text-xs font-bold text-slate-700">Rows per page
              <select className={`${selectClass} mt-1`} value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select>
            </label>
          </div>
          {list.state.status === 'error' && <div className="p-4"><ErrorBox message={`Admit cards could not be loaded: ${list.state.message}`} onRetry={list.reload} /></div>}
          {!data && list.state.status !== 'error' && <div className="p-4"><Skeleton rows={6} label="Loading admit cards" /></div>}
          {data && data.rows.length === 0 && <div className="p-4"><Empty>{search ? 'No applications match this search.' : tab === 'all' ? 'No applications for this examination yet. Record them in Applicants & Verification.' : 'Nothing in this list.'}</Empty></div>}
          {data && data.rows.length > 0 && (
            <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
              <table className="w-full min-w-[900px] text-left text-sm">
                <caption className="sr-only">Applications and admit cards for {data.exam.exam_code}</caption>
                <thead className="bg-slate-50 text-xs font-bold text-slate-600">
                  <tr><th scope="col" className="px-4 py-3">#</th><th scope="col" className="px-3 py-3">Application no.</th><th scope="col" className="px-3 py-3">Applicant name</th><th scope="col" className="px-3 py-3">Verification</th><th scope="col" className="px-3 py-3">Eligibility</th><th scope="col" className="px-3 py-3">Admit card</th><th scope="col" className="px-3 py-3">Roll no.</th><th scope="col" className="px-3 py-3">Generated on</th><th scope="col" className="px-3 py-3 text-right">Actions</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.map((row, index) => {
                    const status = cardStatus(row);
                    const eligible = eligibility(row.review_status);
                    return (
                      <tr key={row.application_id} className={openRow?.application_id === row.application_id ? 'bg-emerald-50/60' : 'hover:bg-slate-50'}>
                        <td className="px-4 py-3 text-slate-500">{(data.page - 1) * data.pageSize + index + 1}</td>
                        <td className="px-3 py-3 font-semibold text-slate-800">{row.application_number}</td>
                        <th scope="row" className="px-3 py-3 font-semibold text-slate-900">{row.candidate_name}</th>
                        <td className="px-3 py-3"><Badge tone={row.review_status === 'verified' ? 'green' : row.review_status === 'rejected' ? 'red' : 'amber'}>{row.review_status === 'verified' ? 'Verified' : row.review_status === 'rejected' ? 'Rejected' : 'Under review'}</Badge></td>
                        <td className="px-3 py-3"><Badge tone={eligible.tone}>{eligible.label}</Badge></td>
                        <td className="px-3 py-3"><Badge tone={status.tone}>{status.label}</Badge></td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">{row.roll_number ?? '—'}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-700">{row.generated_at ? indianDate(row.generated_at) : '—'}</td>
                        <td className="px-3 py-3 text-right"><button type="button" onClick={() => setOpenRow(row)} aria-label={`View ${row.application_number}`} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-white"><Eye className="h-4 w-4" aria-hidden="true" />View</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} noun="applications" disabled={loading} onPage={setPage} />}
        </div>
      )}
      <p className="text-xs text-slate-500">Admit cards show only recorded details: no photograph, QR code, reporting time or centre address is stored yet. Drafts cannot be downloaded or printed as valid admit cards; candidates receive cards only after ELTNOY releases them.</p>

      {openRow && data && <AdmitCardDrawer row={openRow} exam={data.exam} template={data.template} onClose={() => setOpenRow(null)} />}
    </section>
  );
};

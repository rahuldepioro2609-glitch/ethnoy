// Questions tab: server-side search, filters and paging (GET /api/center/questions/search), bulk Institute moves
// (POST /api/center/questions/bulk), and the details panel. Selection is per page.
import React, { useEffect, useState } from 'react';
import { Eye, Filter, Search } from 'lucide-react';
import { ApiError } from '../../../api';
import { indianDate } from '../../../utils/applicantsView';
import {
  DEFAULT_QUESTION_FILTERS, QUESTION_STATUS_LABEL, QUESTION_STATUS_TONE, bulkMovesFor, canAddToSet, questionSearchPath, type QuestionFilters, type QuestionStatus,
} from '../../../utils/questionBankView';
import { DIFFICULTY_LABEL, QUESTION_TYPE_LABEL } from '../../../utils/workspaceQuestions';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from '../finance/parts';
import { sendWorkspaceWrite, useWorkspaceResource } from '../useWorkspaceResource';
import { AddToSet } from './AddToSet';
import { QuestionDrawer } from './QuestionDrawer';

interface Row { id: string; question_number: string; subject: string; topic: string; difficulty: string; question_type: string; preview: string; marks: string; moderation_status: QuestionStatus; tender_id: string | null; created_at: string }
export interface Counts { total: number; draft: number; in_review: number; approved: number; rejected: number; archived: number; papers: number; sets?: number }
export interface SearchResponse { questions: Row[]; total: number; page: number; pageSize: number; counts: Counts; subjects: string[] }

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');
const MOVE_LABEL = { submit: 'Submit for ELTNOY review', withdraw: 'Withdraw from review', archive: 'Archive' } as const;
const MOVE_DONE = { submit: 'submitted for ELTNOY review', withdraw: 'withdrawn from review', archive: 'archived' } as const;

export const QuestionsTab: React.FC<{ refreshKey: number; onCounts: (counts: Counts) => void; onChanged: () => void; onEdit: (question: Record<string, unknown>) => void }> = ({ refreshKey, onCounts, onChanged, onEdit }) => {
  const [filters, setFilters] = useState<QuestionFilters>({ ...DEFAULT_QUESTION_FILTERS });
  const [searchText, setSearchText] = useState('');
  const [more, setMore] = useState(false);
  const list = useWorkspaceResource<SearchResponse>(questionSearchPath(filters));
  const [selected, setSelected] = useState<Map<string, string>>(new Map());
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  useEffect(() => { list.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (list.state.status === 'success') onCounts(list.state.data.counts); }, [list.state]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const timer = window.setTimeout(() => { if (filters.search !== searchText.trim()) setFilters((current) => ({ ...current, search: searchText.trim(), page: 1 })); }, 350);
    return () => window.clearTimeout(timer);
  }, [searchText, filters.search]);
  const set = (patch: Partial<QuestionFilters>) => { setFilters((current) => ({ ...current, page: 1, ...patch })); setSelected(new Map()); };
  const data = list.state.status === 'success' ? list.state.data : null;
  const moves = bulkMovesFor([...selected.values()]);

  const bulk = async (action: 'submit' | 'withdraw' | 'archive') => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await sendWorkspaceWrite<{ moved: number }>('/api/center/questions/bulk', 'POST', { questionIds: [...selected.keys()], action });
      setMessage({ ok: true, text: `${result.moved} question${result.moved === 1 ? ' was' : 's were'} ${MOVE_DONE[action]}.` });
      setSelected(new Map());
      setConfirmArchive(false);
      list.reload();
      onChanged();
    } catch (error) {
      setMessage({ ok: false, text: errorText(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto]">
        <div>
          <label htmlFor="qb-search" className="text-xs font-bold text-slate-700">Search</label>
          <div className="relative mt-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input id="qb-search" type="search" maxLength={100} className={`${selectClass} pl-9`} value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Question text, QN- ID or keyword" /></div>
        </div>
        <label className="text-xs font-bold text-slate-700">Subject<select className={`${selectClass} mt-1`} value={filters.subject} onChange={(event) => set({ subject: event.target.value })}><option value="">All subjects</option>{(data?.subjects ?? []).map((subject) => <option key={subject}>{subject}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Question type<select className={`${selectClass} mt-1`} value={filters.type} onChange={(event) => set({ type: event.target.value })}><option value="all">All types</option>{Object.entries(QUESTION_TYPE_LABEL).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Difficulty<select className={`${selectClass} mt-1`} value={filters.difficulty} onChange={(event) => set({ difficulty: event.target.value })}><option value="all">All levels</option>{(['easy', 'medium', 'hard'] as const).map((key) => <option key={key} value={key}>{DIFFICULTY_LABEL[key]}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Status<select className={`${selectClass} mt-1`} value={filters.status} onChange={(event) => set({ status: event.target.value })}><option value="all">All statuses</option>{(Object.keys(QUESTION_STATUS_LABEL) as QuestionStatus[]).map((key) => <option key={key} value={key}>{QUESTION_STATUS_LABEL[key]}</option>)}</select></label>
        <div className="flex items-end"><button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700"><Filter className="h-4 w-4" aria-hidden="true" />More filters</button></div>
        {more && (
          <div className="grid gap-3 sm:col-span-2 sm:grid-cols-4 lg:col-span-6">
            <label className="text-xs font-bold text-slate-700">Topic<input className={`${selectClass} mt-1`} maxLength={120} value={filters.topic} onChange={(event) => set({ topic: event.target.value })} /></label>
            <label className="text-xs font-bold text-slate-700">Source<select className={`${selectClass} mt-1`} value={filters.source} onChange={(event) => set({ source: event.target.value })}><option value="all">All</option><option value="bank">Institute questions</option><option value="import">Imported or bulk added</option><option value="tender">Tender questions</option></select></label>
            <label className="text-xs font-bold text-slate-700">Created from<input type="date" className={`${selectClass} mt-1`} value={filters.from} onChange={(event) => set({ from: event.target.value })} /></label>
            <label className="text-xs font-bold text-slate-700">Created to<input type="date" className={`${selectClass} mt-1`} value={filters.to} min={filters.from || undefined} onChange={(event) => set({ to: event.target.value })} /></label>
          </div>
        )}
      </div>
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-emerald-50/60 px-4 py-2 text-sm">
          <span className="font-semibold">{selected.size} selected</span>
          {moves.length === 0 && !canAddToSet([...selected.values()]) && <span className="text-xs text-slate-600">No action fits every selected question’s status.</span>}
          {moves.map((move) => <button key={move} type="button" disabled={busy} onClick={() => (move === 'archive' ? setConfirmArchive(true) : void bulk(move))} className={`rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-50 ${move === 'archive' ? 'border border-rose-300 text-rose-700' : 'bg-emerald-700 text-white'}`}>{MOVE_LABEL[move]}</button>)}
          {canAddToSet([...selected.values()]) && <AddToSet questionIds={[...selected.keys()]} onDone={(text) => { setMessage({ ok: true, text }); setSelected(new Map()); onChanged(); }} onError={(text) => setMessage({ ok: false, text })} />}
          <button type="button" onClick={() => setSelected(new Map())} className="text-xs font-bold text-slate-600 underline">Clear</button>
          {confirmArchive && <span role="alertdialog" aria-label="Confirm archive" className="flex items-center gap-2 text-xs text-rose-900">Archive {selected.size}? This cannot be undone.<button type="button" disabled={busy} onClick={() => void bulk('archive')} className="rounded bg-rose-700 px-2 py-1 font-bold text-white">Confirm</button><button type="button" onClick={() => setConfirmArchive(false)} className="underline">Cancel</button></span>}
        </div>
      )}
      {message && <p role={message.ok ? 'status' : 'alert'} className={`mx-4 mt-3 rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}
      {list.state.status === 'loading' && !data && <div className="p-4"><Skeleton rows={6} label="Loading questions" /></div>}
      {list.state.status === 'error' && <div className="p-4"><ErrorBox message={`Questions could not be loaded: ${list.state.message}`} onRetry={list.reload} /></div>}
      {data && data.questions.length === 0 && <div className="p-4"><Empty>{data.counts.total === 0 ? 'No questions yet. Use “Add question” to write the first one.' : 'No questions match these filters.'}</Empty></div>}
      {data && data.questions.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <caption className="sr-only">Questions, page {data.page}</caption>
            <thead className="bg-slate-50 text-xs font-bold text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-2.5"><input type="checkbox" aria-label="Select all on this page" className="h-4 w-4 accent-emerald-700" checked={data.questions.every((row) => selected.has(row.id))} onChange={(event) => { const next = new Map(selected); data.questions.forEach((row) => (event.target.checked ? next.set(row.id, row.moderation_status) : next.delete(row.id))); setSelected(next); }} /></th>
                <th scope="col" className="px-2 py-2.5">#</th><th scope="col" className="px-3 py-2.5">Question ID</th><th scope="col" className="px-3 py-2.5">Subject</th><th scope="col" className="px-3 py-2.5">Question</th><th scope="col" className="px-3 py-2.5">Type</th><th scope="col" className="px-3 py-2.5">Difficulty</th><th scope="col" className="px-3 py-2.5">Marks</th><th scope="col" className="px-3 py-2.5">Status</th><th scope="col" className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.questions.map((row, index) => (
                <tr key={row.id} className={selected.has(row.id) ? 'bg-emerald-50/50' : 'hover:bg-slate-50'}>
                  <td className="px-4 py-2.5"><input type="checkbox" aria-label={`Select ${row.question_number}`} className="h-4 w-4 accent-emerald-700" checked={selected.has(row.id)} onChange={(event) => { const next = new Map(selected); if (event.target.checked) next.set(row.id, row.moderation_status); else next.delete(row.id); setSelected(next); }} /></td>
                  <td className="px-2 py-2.5 text-slate-500">{(data.page - 1) * data.pageSize + index + 1}</td>
                  <th scope="row" className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-bold text-slate-800">{row.question_number}{row.tender_id && <span className="ml-1 rounded bg-sky-50 px-1 text-[10px] font-semibold text-sky-800">tender</span>}</th>
                  <td className="px-3 py-2.5">{row.subject}</td>
                  <td className="max-w-[320px] px-3 py-2.5"><p className="truncate" title={row.preview}>{row.preview}</p><p className="text-[11px] text-slate-500">{row.topic || 'No topic'} · {indianDate(row.created_at)}</p></td>
                  <td className="px-3 py-2.5 text-xs">{QUESTION_TYPE_LABEL[row.question_type as keyof typeof QUESTION_TYPE_LABEL] ?? row.question_type}</td>
                  <td className="px-3 py-2.5"><Badge tone={row.difficulty === 'easy' ? 'green' : row.difficulty === 'hard' ? 'red' : 'amber'}>{DIFFICULTY_LABEL[row.difficulty]}</Badge></td>
                  <td className="px-3 py-2.5">{Number(row.marks)}</td>
                  <td className="px-3 py-2.5"><Badge tone={QUESTION_STATUS_TONE[row.moderation_status]}>{QUESTION_STATUS_LABEL[row.moderation_status]}</Badge></td>
                  <td className="px-3 py-2.5 text-right"><button type="button" onClick={() => setOpenId(row.id)} aria-label={`View ${row.question_number}`} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-slate-700"><Eye className="h-3.5 w-3.5" aria-hidden="true" />View</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} noun="questions" disabled={list.state.status === 'loading'} onPage={(page) => { setFilters((current) => ({ ...current, page })); setSelected(new Map()); }} />}
      {openId && <QuestionDrawer questionId={openId} onClose={() => setOpenId(null)} onChanged={() => { list.reload(); onChanged(); }} onEdit={(question) => { setOpenId(null); onEdit(question); }} />}
    </div>
  );
};

// One question set (GET /api/center/question-sets/:id): rename, its questions (remove), add more approved
// questions by searching the bank, archive or restore. Answers are never shown here. Questions archived after
// joining stay listed but are marked as not usable.
import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { ApiError, apiRequest } from '../../../api';
import { indianDateTime } from '../../../utils/applicantsView';
import { DEFAULT_QUESTION_FILTERS, QUESTION_SET_MAX, QUESTION_STATUS_LABEL, QUESTION_STATUS_TONE, questionSearchPath, type QuestionSetSummary, type QuestionStatus } from '../../../utils/questionBankView';
import { DIFFICULTY_LABEL, QUESTION_TYPE_LABEL } from '../../../utils/workspaceQuestions';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from '../finance/parts';
import { sendWorkspaceWrite } from '../useWorkspaceResource';

interface Item { id: string; question_number: string; subject: string; topic: string; difficulty: string; question_type: string; preview: string; marks: string; moderation_status: QuestionStatus }
interface Detail { set: QuestionSetSummary; questions: Item[] }
const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');

const Picker: React.FC<{ setId: string; members: Set<string>; onAdded: (message: string) => void }> = ({ setId, members, onAdded }) => {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState('all');
  const [page, setPage] = useState(1);
  const [state, setState] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; rows: Item[]; total: number }>({ status: 'loading' });
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { const timer = window.setTimeout(() => { if (query !== search.trim()) { setQuery(search.trim()); setPage(1); } }, 350); return () => window.clearTimeout(timer); }, [search, query]);
  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    apiRequest<{ questions: Item[]; total: number }>(questionSearchPath({ ...DEFAULT_QUESTION_FILTERS, status: 'approved', search: query, difficulty, page }))
      .then((data) => { if (live) setState({ status: 'ready', rows: data.questions, total: data.total }); })
      .catch((caught) => { if (live) setState({ status: 'error', message: errorText(caught) }); });
    return () => { live = false; };
  }, [query, difficulty, page]);

  const add = async () => {
    setBusy(true); setError(null);
    try {
      const result = await sendWorkspaceWrite<{ added: number; alreadyInSet: number }>(`/api/center/question-sets/${encodeURIComponent(setId)}/questions`, 'POST', { questionIds: [...chosen] });
      setChosen(new Set());
      onAdded(`${result.added} question${result.added === 1 ? '' : 's'} added${result.alreadyInSet ? ` (${result.alreadyInSet} already in the set)` : ''}.`);
    } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); }
  };

  return (
    <section className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3" aria-label="Add approved questions">
      <p className="text-sm font-bold text-slate-800">Add approved questions</p>
      <p className="text-xs text-slate-500">Only questions ELTNOY has approved can be added.</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px]">
        <label className="text-xs font-bold text-slate-700">Search<input type="search" maxLength={100} className={`${selectClass} mt-1`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Question text, QN- ID or keyword" /></label>
        <label className="text-xs font-bold text-slate-700">Difficulty<select className={`${selectClass} mt-1`} value={difficulty} onChange={(event) => { setDifficulty(event.target.value); setPage(1); }}><option value="all">All levels</option>{(['easy', 'medium', 'hard'] as const).map((key) => <option key={key} value={key}>{DIFFICULTY_LABEL[key]}</option>)}</select></label>
      </div>
      {state.status === 'loading' && <p role="status" className="mt-2 text-xs text-slate-500">Loading approved questions…</p>}
      {state.status === 'error' && <p role="alert" className="mt-2 text-xs text-rose-800">{state.message}</p>}
      {state.status === 'ready' && (state.rows.length === 0 ? <p className="mt-2 text-xs text-slate-600">No approved questions match.</p> : (
        <ul className="mt-2 divide-y divide-brand-100 rounded-lg border border-brand-100 bg-white">
          {state.rows.map((row) => {
            const inSet = members.has(row.id);
            return (
              <li key={row.id} className="flex items-start gap-2 px-3 py-2 text-sm">
                <input type="checkbox" aria-label={`Choose ${row.question_number}`} disabled={inSet} className="mt-1 h-4 w-4 accent-brand-700" checked={inSet || chosen.has(row.id)} onChange={(event) => { const next = new Set(chosen); if (event.target.checked) next.add(row.id); else next.delete(row.id); setChosen(next); }} />
                <div className="min-w-0"><p className="truncate font-semibold text-slate-900">{row.preview}</p><p className="text-xs text-slate-500"><span className="font-mono">{row.question_number}</span> · {row.subject} · {DIFFICULTY_LABEL[row.difficulty]} · {Number(row.marks)} marks{inSet ? ' · already in this set' : ''}</p></div>
              </li>
            );
          })}
        </ul>
      ))}
      {state.status === 'ready' && <div className="mt-2"><Pager page={page} pageSize={10} total={state.total} noun="approved questions" onPage={setPage} /></div>}
      {error && <p role="alert" className="mt-2 rounded-lg bg-rose-50 p-2 text-sm text-rose-900">{error}</p>}
      <button type="button" disabled={busy || chosen.size === 0} onClick={() => void add()} className="mt-2 rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Adding…' : `Add ${chosen.size} to the set`}</button>
    </section>
  );
};

export const QuestionSetDetail: React.FC<{ setId: string; onBack: () => void; onChanged: () => void }> = ({ setId, onBack, onChanged }) => {
  const [state, setState] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Detail }>({ status: 'loading' });
  const [edit, setEdit] = useState<{ name: string; description: string } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<null | 'remove' | 'archive'>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    try { setState({ status: 'ready', data: await apiRequest<Detail>(`/api/center/question-sets/${encodeURIComponent(setId)}`) }); } catch (error) { setState({ status: 'error', message: errorText(error) }); }
  }, [setId]);
  useEffect(() => { setState({ status: 'loading' }); void load(); }, [load]);

  const act = async (work: () => Promise<string>) => {
    setBusy(true); setMessage(null);
    try { const text = await work(); setMessage({ ok: true, text }); setConfirm(null); setSelected(new Set()); await load(); onChanged(); } catch (error) { setMessage({ ok: false, text: errorText(error) }); } finally { setBusy(false); }
  };
  if (state.status === 'loading') return <Skeleton rows={4} label="Loading the question set" />;
  if (state.status === 'error') return <ErrorBox message={state.message} onRetry={() => void load()} />;
  const { set, questions } = state.data;
  const active = set.status === 'active';
  const usable = questions.filter((q) => q.moderation_status === 'approved');
  const marks = usable.reduce((sum, q) => sum + Number(q.marks), 0);

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label={`Question set ${set.name}`}>
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm font-bold text-slate-600"><ArrowLeft className="h-4 w-4" aria-hidden="true" />All question sets</button>
      {edit ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs font-bold text-slate-700">Name<input className={`${selectClass} mt-1`} maxLength={120} value={edit.name} onChange={(event) => setEdit({ ...edit, name: event.target.value })} /></label>
          <label className="text-xs font-bold text-slate-700">Description<input className={`${selectClass} mt-1`} maxLength={500} value={edit.description} onChange={(event) => setEdit({ ...edit, description: event.target.value })} /></label>
          <div className="flex gap-2 sm:col-span-2">
            <button type="button" disabled={busy || edit.name.trim().length < 3} onClick={() => void act(async () => { await sendWorkspaceWrite(`/api/center/question-sets/${encodeURIComponent(set.id)}`, 'PATCH', { name: edit.name, description: edit.description, expectedVersion: set.version }); setEdit(null); return 'Question set saved.'; })} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">Save</button>
            <button type="button" onClick={() => setEdit(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Cancel</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-extrabold text-eltnoy-navy-800">{set.name}</h3><span className="font-mono text-xs text-slate-500">{set.set_code}</span><Badge tone={active ? 'green' : 'slate'}>{active ? 'Active' : 'Archived'}</Badge></div>
            {set.description && <p className="text-sm text-slate-600">{set.description}</p>}
            <p className="text-xs text-slate-500">Updated {indianDateTime(set.updated_at)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {active && <button type="button" onClick={() => setEdit({ name: set.name, description: set.description })} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Rename</button>}
            {active && <button type="button" disabled={questions.length >= QUESTION_SET_MAX} onClick={() => setAdding(!adding)} className="rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">{adding ? 'Close the question list' : 'Add questions'}</button>}
            {active
              ? <button type="button" onClick={() => setConfirm('archive')} className="rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-bold text-rose-700">Archive</button>
              : <button type="button" disabled={busy} onClick={() => void act(async () => { await sendWorkspaceWrite(`/api/center/question-sets/${encodeURIComponent(set.id)}/status`, 'POST', { status: 'active', expectedVersion: set.version }); return 'Question set restored.'; })} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Restore</button>}
          </div>
        </div>
      )}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[['Questions', `${questions.length} / ${QUESTION_SET_MAX}`], ['Usable (approved)', String(usable.length)], ['Total marks', String(marks)], ['Easy · medium · hard', `${usable.filter((q) => q.difficulty === 'easy').length} · ${usable.filter((q) => q.difficulty === 'medium').length} · ${usable.filter((q) => q.difficulty === 'hard').length}`]].map(([term, value]) => (
          <div key={term} className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">{term}</dt><dd className="text-base font-extrabold text-slate-900">{value}</dd></div>
        ))}
      </dl>
      {confirm === 'archive' && (
        <div role="alertdialog" aria-label="Confirm archive" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-bold">Archive this question set? Its questions stay in your bank. You can restore it later.</p>
          <div className="mt-2 flex gap-2"><button type="button" disabled={busy} onClick={() => void act(async () => { await sendWorkspaceWrite(`/api/center/question-sets/${encodeURIComponent(set.id)}/status`, 'POST', { status: 'archived', expectedVersion: set.version }); return 'Question set archived.'; })} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-bold text-white">Archive</button><button type="button" onClick={() => setConfirm(null)} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold">Cancel</button></div>
        </div>
      )}
      {!active && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">This set is archived. Restore it to add or remove questions.</p>}
      {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}
      {active && adding && <Picker setId={set.id} members={new Set(questions.map((q) => q.id))} onAdded={(text) => { setMessage({ ok: true, text }); void load(); onChanged(); }} />}

      {active && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50/60 px-3 py-2 text-sm">
          <span className="font-semibold">{selected.size} selected</span>
          {confirm === 'remove'
            ? <span role="alertdialog" aria-label="Confirm removal" className="flex items-center gap-2 text-xs">Remove {selected.size} from this set? They stay in your bank.<button type="button" disabled={busy} onClick={() => void act(async () => { const result = await sendWorkspaceWrite<{ removed: number }>(`/api/center/question-sets/${encodeURIComponent(set.id)}/questions/remove`, 'POST', { questionIds: [...selected] }); return `${result.removed} question${result.removed === 1 ? '' : 's'} removed from the set.`; })} className="rounded bg-rose-700 px-2 py-1 font-bold text-white">Remove</button><button type="button" onClick={() => setConfirm(null)} className="underline">Cancel</button></span>
            : <button type="button" onClick={() => setConfirm('remove')} className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700">Remove from set</button>}
          <button type="button" onClick={() => setSelected(new Set())} className="text-xs font-bold text-slate-600 underline">Clear</button>
        </div>
      )}
      {questions.length === 0 ? <Empty>{active ? 'No questions yet. Use “Add questions”, or select approved questions in the Questions tab and choose “Add to question set”.' : 'This set has no questions.'}</Empty> : (
        <div className="relative overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full text-left text-sm">
            <caption className="sr-only">Questions in this set</caption>
            <thead className="bg-slate-50 text-xs text-slate-500"><tr>{active && <th className="w-8 px-3 py-2"><span className="sr-only">Select</span></th>}<th className="px-3 py-2">#</th><th className="px-3 py-2">Question</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Difficulty</th><th className="px-3 py-2">Marks</th><th className="px-3 py-2">Status</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {questions.map((q, index) => (
                <tr key={q.id} className={q.moderation_status === 'approved' ? '' : 'bg-slate-50 text-slate-500'}>
                  {active && <td className="px-3 py-2"><input type="checkbox" aria-label={`Select ${q.question_number}`} className="h-4 w-4 accent-brand-700" checked={selected.has(q.id)} onChange={(event) => { const next = new Set(selected); if (event.target.checked) next.add(q.id); else next.delete(q.id); setSelected(next); setConfirm(null); }} /></td>}
                  <td className="px-3 py-2 text-xs text-slate-500">{index + 1}</td>
                  <td className="max-w-[420px] px-3 py-2"><p className="truncate font-semibold">{q.preview}</p><p className="text-xs text-slate-500"><span className="font-mono">{q.question_number}</span> · {q.subject}{q.topic ? ` / ${q.topic}` : ''}</p></td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{QUESTION_TYPE_LABEL[q.question_type as keyof typeof QUESTION_TYPE_LABEL] ?? q.question_type}</td>
                  <td className="px-3 py-2 text-xs">{DIFFICULTY_LABEL[q.difficulty]}</td>
                  <td className="px-3 py-2 text-xs">{Number(q.marks)}</td>
                  <td className="px-3 py-2"><Badge tone={QUESTION_STATUS_TONE[q.moderation_status]}>{q.moderation_status === 'approved' ? 'Usable' : `${QUESTION_STATUS_LABEL[q.moderation_status]} · not usable`}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

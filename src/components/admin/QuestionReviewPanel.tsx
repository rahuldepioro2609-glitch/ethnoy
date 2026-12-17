// Super Admin tab: ELTNOY review of Institute questions (Product Owner decision 2026-11-29). Reads the queue
// (GET /api/admin/institute-workspace/questions) and decides in batches (POST .../questions/decision): approve,
// reject or return for correction, with a reason for the last two. The server only changes questions still
// awaiting review, all or nothing, and records each decision.
import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../../api';
import { indianDateTime } from '../../utils/applicantsView';
import { DIFFICULTY_LABEL, QUESTION_TYPE_LABEL } from '../../utils/workspaceQuestions';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from '../workspace/finance/parts';
import { LiveMetricStrip } from './LiveMetricStrip';

interface QueueRow { id: string; question_number: string; institute_name: string; subject: string; topic: string; difficulty: string; question_type: string; question_text: string; options_json: Record<string, string>; correct_answer: string; explanation: string; marks: string; negative_marks: string; language: string; moderation_reason: string; tender_id: string | null; updated_at: string }
interface Queue { questions: QueueRow[]; total: number; page: number; pageSize: number; counts: { in_review: number; approved: number; rejected: number } }
type Decision = 'approve' | 'reject' | 'return';

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');

export const QuestionReviewPanel: React.FC = () => {
  const [status, setStatus] = useState<'in_review' | 'approved' | 'rejected'>('in_review');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [state, setState] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Queue }>({ status: 'loading' });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<{ decision: Decision; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ ...(status !== 'in_review' ? { status } : {}), ...(search ? { search } : {}), ...(page > 1 ? { page: String(page) } : {}) }).toString();
    try { setState({ status: 'ready', data: await apiRequest<Queue>(`/api/admin/institute-workspace/questions${params ? `?${params}` : ''}`) }); } catch (error) { setState({ status: 'error', message: errorText(error) }); }
  }, [status, search, page]);
  useEffect(() => { setState({ status: 'loading' }); void load(); }, [load]);
  useEffect(() => {
    const timer = window.setTimeout(() => { if (search !== searchText.trim()) { setSearch(searchText.trim()); setPage(1); } }, 350);
    return () => window.clearTimeout(timer);
  }, [searchText, search]);

  const decide = async () => {
    if (!pending) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await apiRequest<{ decided: number }>('/api/admin/institute-workspace/questions/decision', { method: 'POST', body: JSON.stringify({ questionIds: [...selected], decision: pending.decision, reason: pending.reason.trim() }) });
      setMessage({ ok: true, text: `${result.decided} question${result.decided === 1 ? '' : 's'} ${pending.decision === 'approve' ? 'approved' : pending.decision === 'reject' ? 'rejected' : 'returned for correction'}.` });
      setSelected(new Set());
      setPending(null);
      await load();
    } catch (error) {
      setMessage({ ok: false, text: errorText(error) });
    } finally {
      setBusy(false);
    }
  };
  const data = state.status === 'ready' ? state.data : null;
  const needsReason = pending && pending.decision !== 'approve';

  return (
    <section className="space-y-4" aria-labelledby="question-review-heading">
      <div>
        <h2 id="question-review-heading" className="text-xl font-black text-eltnoy-navy-800">Question review</h2>
        <p className="text-sm text-slate-600">Questions Organisations submitted for ELTNOY approval. Approved questions can enter their papers; rejected or returned ones go back to the Organisation with your reason. Questions and answers are confidential.</p>
      </div>
      {data && <LiveMetricStrip items={[
        { label: 'Matching questions', value: data.total },
        { label: 'Awaiting review', value: data.counts.in_review },
        { label: 'Approved', value: data.counts.approved },
        { label: 'Rejected', value: data.counts.rejected },
      ]} />}
      <div className="flex flex-wrap items-end gap-3">
        <div role="tablist" aria-label="Question status" className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {([['in_review', 'Awaiting review'], ['approved', 'Approved'], ['rejected', 'Rejected']] as const).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={status === key} onClick={() => { setStatus(key); setPage(1); setSelected(new Set()); setPending(null); }} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${status === key ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' : 'text-slate-600'}`}>
              {label}{data && <span className="ml-1 text-slate-500">({data.counts[key]})</span>}
            </button>
          ))}
        </div>
        <label className="min-w-[220px] flex-1 text-xs font-bold text-slate-700">Search<input type="search" maxLength={100} className={`${selectClass} mt-1`} value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Question, subject, topic or organisation" /></label>
      </div>
      {status === 'in_review' && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-sm">
          <span className="font-semibold">{selected.size} selected</span>
          <button type="button" disabled={busy} onClick={() => setPending({ decision: 'approve', reason: '' })} className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white">Approve</button>
          <button type="button" disabled={busy} onClick={() => setPending({ decision: 'return', reason: '' })} className="rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-bold text-sky-900">Return for correction</button>
          <button type="button" disabled={busy} onClick={() => setPending({ decision: 'reject', reason: '' })} className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700">Reject</button>
        </div>
      )}
      {pending && (
        <div role="alertdialog" aria-label="Confirm decision" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-bold">{pending.decision === 'approve' ? 'Approve' : pending.decision === 'reject' ? 'Reject' : 'Return for correction'} {selected.size} question{selected.size === 1 ? '' : 's'}?</p>
          {needsReason && <label className="mt-2 block text-xs font-bold">Reason shown to the Organisation (at least 5 characters)<textarea className={`${selectClass} mt-1`} rows={2} maxLength={500} value={pending.reason} onChange={(event) => setPending({ ...pending, reason: event.target.value })} /></label>}
          <div className="mt-2 flex gap-2"><button type="button" disabled={busy || Boolean(needsReason && pending.reason.trim().length < 5)} onClick={() => void decide()} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Confirm'}</button><button type="button" onClick={() => setPending(null)} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold">Cancel</button></div>
        </div>
      )}
      {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}
      {state.status === 'loading' && <Skeleton rows={4} label="Loading questions" />}
      {state.status === 'error' && <ErrorBox message={state.message} onRetry={() => void load()} />}
      {data && (data.questions.length === 0 ? <Empty>{status === 'in_review' ? 'No questions are waiting for review.' : 'Nothing in this list.'}</Empty> : (
        <ul className="space-y-3">
          {data.questions.map((row) => (
            <li key={row.id} className={`rounded-2xl border bg-white p-4 shadow-sm ${selected.has(row.id) ? 'border-brand-400' : 'border-slate-200'}`}>
              <div className="flex items-start gap-3">
                {status === 'in_review' && <input type="checkbox" aria-label={`Select ${row.question_number}`} className="mt-1 h-4 w-4 accent-brand-700" checked={selected.has(row.id)} onChange={(event) => { const next = new Set(selected); if (event.target.checked) next.add(row.id); else next.delete(row.id); setSelected(next); }} />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500"><span className="font-mono font-bold text-slate-800">{row.question_number}</span><span>{row.institute_name}</span><span>· {row.subject}{row.topic ? ` / ${row.topic}` : ''}</span><Badge tone="slate">{QUESTION_TYPE_LABEL[row.question_type as keyof typeof QUESTION_TYPE_LABEL] ?? row.question_type}</Badge><Badge tone={row.difficulty === 'easy' ? 'green' : row.difficulty === 'hard' ? 'red' : 'amber'}>{DIFFICULTY_LABEL[row.difficulty]}</Badge>{row.tender_id && <Badge tone="blue">Tender</Badge>}</div>
                  <p className="mt-1 whitespace-pre-line font-semibold text-slate-900">{row.question_text}</p>
                  {Object.keys(row.options_json ?? {}).length > 0 && <ul className="mt-1 grid gap-1 text-sm sm:grid-cols-2">{Object.entries(row.options_json).map(([key, value]) => <li key={key} className={row.correct_answer.split(',').includes(key) ? 'font-semibold text-brand-800' : 'text-slate-700'}><span className="font-bold">{key}.</span> {value}</li>)}</ul>}
                  <p className="mt-1 text-xs text-slate-600">Answer: <span className="font-mono font-bold">{row.correct_answer || '—'}</span> · {Number(row.marks)} marks{Number(row.negative_marks) ? `, −${Number(row.negative_marks)}` : ''}{row.language ? ` · ${row.language}` : ''} · submitted {indianDateTime(row.updated_at)}</p>
                  {row.explanation && <p className="mt-1 text-xs text-slate-600">Explanation: {row.explanation}</p>}
                  {row.moderation_reason && <p className="mt-1 text-xs text-rose-800">Reason: {row.moderation_reason}</p>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ))}
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} noun="questions" onPage={(next) => { setPage(next); setSelected(new Set()); }} />}
    </section>
  );
};

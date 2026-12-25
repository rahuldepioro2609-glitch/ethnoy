// One question in detail (GET /api/center/questions/:id): full text, options, answer (shown to the owning
// Institute only), review history with ELTNOY's reasons, and the papers that use it. Moves are the Institute's
// own (submit, withdraw, reopen, archive); approval is ELTNOY's.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ApiError, apiRequest } from '../../../api';
import { indianDateTime } from '../../../utils/applicantsView';
import { QUESTION_EVENT_LABEL, QUESTION_STATUS_LABEL, QUESTION_STATUS_TONE, type QuestionStatus } from '../../../utils/questionBankView';
import { DIFFICULTY_LABEL, QUESTION_TYPE_LABEL, questionActions } from '../../../utils/workspaceQuestions';
import { Badge, ErrorBox } from '../finance/parts';
import { sendWorkspaceWrite } from '../useWorkspaceResource';

interface Detail {
  question: Record<string, unknown> & { id: string; question_number: string; moderation_status: QuestionStatus; question_text: string; options_json: Record<string, string>; correct_answer: string; version: number; tender_code: string | null; moderation_reason: string };
  events: Array<{ id: string; action: string; actor_role: string; reason: string; created_at: string }>;
  papers: Array<{ id: string; kind: string; title: string; version: number; locked: boolean; created_at: string }>;
  sets?: Array<{ id: string; set_code: string; name: string; status: string }>;
}
const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');

export const QuestionDrawer: React.FC<{ questionId: string; onClose: () => void; onChanged: () => void; onEdit: (detail: Detail['question']) => void }> = ({ questionId, onClose, onChanged, onEdit }) => {
  const [state, setState] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Detail }>({ status: 'loading' });
  const [confirm, setConfirm] = useState<{ to: string; label: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const load = useCallback(async () => {
    try { setState({ status: 'ready', data: await apiRequest<Detail>(`/api/center/questions/${encodeURIComponent(questionId)}`) }); } catch (error) { setState({ status: 'error', message: errorText(error) }); }
  }, [questionId]);
  useEffect(() => { setState({ status: 'loading' }); void load(); }, [load]);
  useEffect(() => { closeRef.current?.focus(); }, [questionId]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const move = async (to: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await sendWorkspaceWrite(`/api/center/questions/${encodeURIComponent(questionId)}/moderate`, 'PATCH', { status: to });
      setMessage({ ok: true, text: 'Saved.' });
      setConfirm(null);
      await load();
      onChanged();
    } catch (error) {
      setMessage({ ok: false, text: errorText(error) });
    } finally {
      setBusy(false);
    }
  };

  const q = state.status === 'ready' ? state.data.question : null;
  const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => <div className="grid grid-cols-[130px_minmax(0,1fr)] gap-2 py-1 text-sm"><dt className="text-slate-500">{label}</dt><dd className="break-words font-semibold text-slate-900">{children}</dd></div>;
  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="question-drawer-title">
      <button type="button" aria-label="Close question details" className="absolute inset-0 cursor-default bg-slate-900/30" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <h2 id="question-drawer-title" className="text-lg font-extrabold text-eltnoy-navy-800">{q ? q.question_number : 'Question'}</h2>
          <div className="flex items-center gap-2">
            {q && <Badge tone={QUESTION_STATUS_TONE[q.moderation_status]}>{QUESTION_STATUS_LABEL[q.moderation_status]}</Badge>}
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
          </div>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {state.status === 'loading' && <p role="status" className="text-sm text-slate-500">Loading the question…</p>}
          {state.status === 'error' && <ErrorBox message={state.message} onRetry={() => void load()} />}
          {q && state.status === 'ready' && (
            <>
              {q.moderation_reason && ['rejected', 'draft'].includes(q.moderation_status) && <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"><span className="font-bold">ELTNOY’s reason:</span> {q.moderation_reason}</p>}
              <section>
                <p className="whitespace-pre-line text-base font-semibold text-slate-900">{q.question_text}</p>
                {Object.keys(q.options_json ?? {}).length > 0 && <ul className="mt-2 space-y-1 text-sm">{Object.entries(q.options_json).map(([key, value]) => <li key={key} className={`rounded-lg px-3 py-1.5 ${q.correct_answer.split(',').includes(key) ? 'bg-emerald-50 font-semibold text-emerald-900' : 'bg-slate-50'}`}><span className="font-bold">{key}.</span> {value}</li>)}</ul>}
                <p className="mt-2 text-sm"><span className="text-slate-500">Answer:</span> <span className="font-mono font-bold">{q.correct_answer || '—'}</span></p>
                {String(q.explanation ?? '') && <p className="mt-1 text-sm text-slate-700"><span className="text-slate-500">Explanation:</span> {String(q.explanation)}</p>}
              </section>
              <dl className="rounded-xl bg-slate-50 p-3">
                <Row label="Subject">{String(q.subject)}</Row>
                <Row label="Topic">{String(q.topic || '—')}</Row>
                <Row label="Type">{QUESTION_TYPE_LABEL[q.question_type as keyof typeof QUESTION_TYPE_LABEL] ?? String(q.question_type)}</Row>
                <Row label="Difficulty">{DIFFICULTY_LABEL[String(q.difficulty)]}</Row>
                <Row label="Marks">{Number(q.marks)}{Number(q.negative_marks) ? ` (−${Number(q.negative_marks)} for a wrong answer)` : ''}</Row>
                <Row label="Version">{q.version}</Row>
                {q.tender_code && <Row label="Tender">{q.tender_code}</Row>}
                <Row label="Created">{indianDateTime(q.created_at)}</Row>
              </dl>
              <div className="flex flex-wrap gap-2">
                {['draft', 'rejected'].includes(q.moderation_status) && <button type="button" onClick={() => onEdit(q)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">{q.moderation_status === 'rejected' ? 'Correct and resubmit' : 'Edit'}</button>}
                {questionActions(q.moderation_status).map((action) => (
                  <button key={action.to} type="button" disabled={busy} onClick={() => (action.confirm ? setConfirm({ to: action.to, label: action.label }) : void move(action.to))} className={`rounded-lg px-3 py-1.5 text-sm font-bold disabled:opacity-50 ${action.to === 'in_review' ? 'bg-brand-700 text-white' : action.to === 'archived' ? 'border border-rose-300 text-rose-700' : 'border border-slate-300 text-slate-700'}`}>{action.label}</button>
                ))}
              </div>
              {confirm && (
                <div role="alertdialog" aria-label="Confirm" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                  <p className="font-bold">{confirm.label}? This cannot be undone.</p>
                  <div className="mt-2 flex gap-2"><button type="button" disabled={busy} onClick={() => void move(confirm.to)} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-bold text-white">Confirm</button><button type="button" onClick={() => setConfirm(null)} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold">Cancel</button></div>
                </div>
              )}
              {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}
              <section aria-label="Review history">
                <h3 className="text-sm font-extrabold text-eltnoy-navy-800">Review history</h3>
                {state.data.events.length === 0 ? <p className="mt-1 text-xs text-slate-500">No history recorded (created before the history was kept).</p> : (
                  <ol className="mt-2 space-y-1.5">
                    {state.data.events.map((event) => (
                      <li key={event.id} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                        <div className="flex flex-wrap justify-between gap-2"><span className="font-semibold">{QUESTION_EVENT_LABEL[event.action] ?? event.action}</span><span className="text-xs text-slate-500">{event.actor_role === 'eltnoy' ? 'ELTNOY' : 'Your organisation'} · {indianDateTime(event.created_at)}</span></div>
                        {event.reason && <p className="mt-0.5 text-xs text-slate-600">{event.reason}</p>}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
              <section aria-label="Papers using this question">
                <h3 className="text-sm font-extrabold text-eltnoy-navy-800">Papers using this question</h3>
                {state.data.papers.length === 0 ? <p className="mt-1 text-xs text-slate-500">Not used in any paper.</p> : (
                  <ul className="mt-2 space-y-1 text-sm">{state.data.papers.map((paper) => <li key={paper.id} className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5"><span>{paper.title} (v{paper.version})</span><span className="text-xs text-slate-500">{paper.kind === 'section_paper' ? 'Section paper' : paper.kind === 'tender_paper' ? 'Tender paper' : 'Paper blueprint'}{paper.locked ? ' · locked' : ''}</span></li>)}</ul>
                )}
              </section>
              <section aria-label="Question sets holding this question">
                <h3 className="text-sm font-extrabold text-eltnoy-navy-800">Question sets</h3>
                {(state.data.sets ?? []).length === 0
                  ? <p className="mt-1 text-xs text-slate-500">{q.moderation_status === 'approved' ? 'Not in any question set. Select it in the Questions tab and choose “Add to question set”.' : 'Only questions approved by ELTNOY can be added to a question set.'}</p>
                  : <ul className="mt-2 space-y-1 text-sm">{(state.data.sets ?? []).map((item) => <li key={item.id} className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5"><span>{item.name}</span><span className="font-mono text-xs text-slate-500">{item.set_code}{item.status === 'archived' ? ' · archived' : ''}</span></li>)}</ul>}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};

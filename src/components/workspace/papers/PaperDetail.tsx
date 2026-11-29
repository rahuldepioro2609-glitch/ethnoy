// One section-based paper (GET /api/center/papers/:id): the plan, generated versions (immutable snapshots of
// approved questions), a preview by section without answers, the answer key on request (each reading is
// recorded), and finalizing one version. A final paper cannot change. Submitting papers to ELTNOY is not
// available yet (F-5).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import { ApiError, apiRequest } from '../../../api';
import { indianDateTime } from '../../../utils/applicantsView';
import { groupBySection, paperFormFrom, type BuildQuestion, type PaperSectionBody } from '../../../utils/paperBuilderView';
import { questionSetListPath, type QuestionSetSummary } from '../../../utils/questionBankView';
import { DIFFICULTY_LABEL, QUESTION_TYPE_LABEL } from '../../../utils/workspaceQuestions';
import { Badge, ErrorBox, Skeleton, selectClass } from '../finance/parts';
import { sendWorkspaceWrite } from '../useWorkspaceResource';
import { PaperPlanEditor } from './PaperPlanEditor';

export interface PaperRow { id: string; paper_code: string; exam_id: string | null; exam_code?: string | null; exam_title?: string | null; title: string; duration_minutes: number; instructions: string; sections_json: PaperSectionBody[]; status: 'draft' | 'final'; version: number; finalized_at: string | null; created_at: string; updated_at: string }
interface BuildRow { id: string; build_number: number; plan_version: number; seed: string; question_count: number; total_marks: string; duration_minutes: number; status: 'draft' | 'final'; finalized_at: string | null; created_at: string }
interface BuildView extends BuildRow { rules_json: { sectionTotals?: Array<{ name: string; questions: number; marks: number }>; instructions?: string; title?: string }; questions_json: BuildQuestion[] }
const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');

export const PaperDetail: React.FC<{ paperId: string; onBack: () => void; onChanged: () => void }> = ({ paperId, onBack, onChanged }) => {
  const [state, setState] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; paper: PaperRow; builds: BuildRow[] }>({ status: 'loading' });
  const [setNames, setSetNames] = useState<Map<string, string>>(new Map());
  const [editing, setEditing] = useState(false);
  const [seed, setSeed] = useState('');
  const [expected, setExpected] = useState('');
  const [view, setView] = useState<BuildView | null>(null);
  const [answers, setAnswers] = useState<Map<number, { correctAnswer: string; explanation: string }> | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const base = `/api/center/papers/${encodeURIComponent(paperId)}`;
  const load = useCallback(async () => {
    try { const data = await apiRequest<{ paper: PaperRow; builds: BuildRow[] }>(base); setState({ status: 'ready', ...data }); } catch (error) { setState({ status: 'error', message: errorText(error) }); }
  }, [base]);
  useEffect(() => { setState({ status: 'loading' }); void load(); }, [load]);
  useEffect(() => {
    apiRequest<{ sets: QuestionSetSummary[] }>(questionSetListPath({ status: 'all', pageSize: 50 })).then((data) => setSetNames(new Map(data.sets.map((set) => [set.id, set.name])))).catch(() => undefined);
  }, []);
  const groups = useMemo(() => (view ? groupBySection(view.questions_json) : []), [view]);

  const run = async (work: () => Promise<string | null>) => {
    setBusy(true); setMessage(null);
    try { const text = await work(); if (text) setMessage({ ok: true, text }); } catch (error) { setMessage({ ok: false, text: errorText(error) }); } finally { setBusy(false); }
  };
  const open = (build: BuildRow) => run(async () => { setAnswers(null); setView((await apiRequest<{ build: BuildView }>(`${base}/builds/${encodeURIComponent(build.id)}`)).build); return null; });

  if (state.status === 'loading') return <Skeleton rows={4} label="Loading the paper" />;
  if (state.status === 'error') return <ErrorBox message={state.message} onRetry={() => void load()} />;
  const { paper, builds } = state;
  const draft = paper.status === 'draft';
  if (editing) return <PaperPlanEditor initial={paperFormFrom(paper)} editing={{ id: paper.id, version: paper.version }} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); setMessage({ ok: true, text: 'Paper plan saved. Generate a new version to use it.' }); void load(); onChanged(); }} />;

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label={`Paper ${paper.title}`}>
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm font-bold text-slate-600"><ArrowLeft className="h-4 w-4" aria-hidden="true" />All papers</button>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-extrabold text-eltnoy-navy-800">{paper.title}</h3><span className="font-mono text-xs text-slate-500">{paper.paper_code}</span><Badge tone={draft ? 'amber' : 'green'}>{draft ? 'Draft' : 'Final'}</Badge></div>
          <p className="text-xs text-slate-500">{paper.duration_minutes} minutes{paper.exam_code ? ` · ${paper.exam_code} – ${paper.exam_title}` : ' · not linked to an examination'} · plan version {paper.version} · updated {indianDateTime(paper.updated_at)}</p>
        </div>
        {draft && <button type="button" onClick={() => setEditing(true)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Edit plan</button>}
      </div>
      {!draft && <p className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />This paper is final ({indianDateTime(paper.finalized_at ?? paper.updated_at)}). It cannot be changed. Submitting papers to ELTNOY is not available yet.</p>}

      <div className="relative overflow-x-auto rounded-xl border border-slate-200">
        <table className="min-w-full text-left text-sm">
          <caption className="sr-only">Sections in the plan</caption>
          <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">Section</th><th className="px-3 py-2">Question set</th><th className="px-3 py-2">Takes</th><th className="px-3 py-2">Marks each</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {paper.sections_json.map((section) => (
              <tr key={section.name}>
                <td className="px-3 py-2 font-semibold">{section.name}</td>
                <td className="px-3 py-2">{setNames.get(section.setId) ?? 'Question set'}</td>
                <td className="px-3 py-2 text-xs">{section.mode === 'all' ? 'All' : `${section.count} at random`}{section.difficulty === 'any' ? '' : ` · ${DIFFICULTY_LABEL[section.difficulty]}`}</td>
                <td className="px-3 py-2 text-xs">{section.marksEach === undefined ? 'Question’s own' : `${section.marksEach}${section.negativeEach ? ` (−${section.negativeEach})` : ''}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {draft && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
          <p className="text-sm font-bold text-slate-800">Generate a version</p>
          <p className="text-xs text-slate-500">Picks approved questions from the sets now. The same seed with the same sets gives the same paper. Every version is kept unchanged.</p>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <label className="text-xs font-bold text-slate-700">Seed (optional)<input className={`${selectClass} mt-1 w-40`} maxLength={40} value={seed} onChange={(event) => setSeed(event.target.value)} placeholder="random" /></label>
            <label className="text-xs font-bold text-slate-700">Expected total marks (optional)<input type="number" min={0.25} step={0.25} className={`${selectClass} mt-1 w-44`} value={expected} onChange={(event) => setExpected(event.target.value)} /></label>
            <button type="button" disabled={busy || (seed !== '' && !/^[A-Za-z0-9-]{1,40}$/.test(seed))} onClick={() => void run(async () => {
              const result = await sendWorkspaceWrite<{ build: { build_number: number; question_count: number; total_marks: number; seed: string } }>(`${base}/builds`, 'POST', { expectedVersion: paper.version, ...(seed ? { seed } : {}), ...(expected ? { expectedTotalMarks: Number(expected) } : {}) });
              await load(); onChanged();
              return `Version ${result.build.build_number} generated: ${result.build.question_count} questions, ${result.build.total_marks} marks (seed ${result.build.seed}).`;
            })} className="rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Working…' : 'Generate version'}</button>
          </div>
        </div>
      )}
      {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}

      <section aria-label="Versions">
        <h4 className="text-sm font-extrabold text-eltnoy-navy-800">Versions</h4>
        {builds.length === 0 ? <p className="mt-1 text-xs text-slate-500">No version generated yet.</p> : (
          <ul className="mt-2 space-y-2">
            {builds.map((build) => (
              <li key={build.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm ${build.status === 'final' ? 'border-emerald-300 bg-emerald-50/50' : 'border-slate-200'}`}>
                <div><p className="font-semibold">Version {build.build_number}{build.status === 'final' && <span className="ml-2"><Badge tone="green">Final</Badge></span>}</p><p className="text-[11px] text-slate-500">{build.question_count} questions · {Number(build.total_marks)} marks · seed {build.seed} · plan v{build.plan_version} · {indianDateTime(build.created_at)}</p></div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy} onClick={() => void open(build)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-700">Preview</button>
                  {draft && build.status === 'draft' && (confirm === build.id
                    ? <span role="alertdialog" aria-label="Confirm finalize" className="flex items-center gap-2 text-xs">Finalize version {build.build_number}? The paper can then no longer change.<button type="button" disabled={busy} onClick={() => void run(async () => { await sendWorkspaceWrite(`${base}/builds/${encodeURIComponent(build.id)}/finalize`, 'POST', {}); setConfirm(null); await load(); onChanged(); return `Version ${build.build_number} is final.`; })} className="rounded bg-eltnoy-navy-800 px-2 py-1 font-bold text-white">Finalize</button><button type="button" onClick={() => setConfirm(null)} className="underline">Cancel</button></span>
                    : <button type="button" onClick={() => setConfirm(build.id)} className="rounded-lg border border-brand-600 px-2.5 py-1 text-xs font-bold text-brand-800">Finalize</button>)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {view && (
        <section className="rounded-xl border border-slate-200 p-3" aria-label={`Preview of version ${view.build_number}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-extrabold text-eltnoy-navy-800">Version {view.build_number} · {view.question_count} questions · {Number(view.total_marks)} marks · {view.duration_minutes} min</h4>
            <div className="flex gap-2">
              {!answers && <button type="button" disabled={busy} onClick={() => void run(async () => { const data = await apiRequest<{ answerKey: Array<{ number: number; correctAnswer: string; explanation: string }> }>(`${base}/builds/${encodeURIComponent(view.id)}/answer-key`); setAnswers(new Map(data.answerKey.map((item) => [item.number, item]))); return null; })} className="rounded-lg border border-amber-400 px-2.5 py-1 text-xs font-bold text-amber-900">Show answer key</button>}
              <button type="button" onClick={() => { setView(null); setAnswers(null); }} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-700">Close preview</button>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">{answers ? 'Answer key shown. This reading has been recorded.' : 'Answers are hidden. Showing the answer key is recorded.'}</p>
          {view.rules_json.instructions && <p className="mt-2 whitespace-pre-line rounded-lg bg-slate-50 p-2 text-sm">{view.rules_json.instructions}</p>}
          {groups.map((group) => (
            <div key={group.name} className="mt-3">
              <p className="text-sm font-bold text-slate-800">{group.name} <span className="font-normal text-slate-500">· {group.questions.length} questions · {group.marks} marks</span></p>
              <ol className="mt-1 space-y-2">
                {group.questions.map((question) => {
                  const answer = answers?.get(question.number);
                  return (
                    <li key={question.number} className="rounded-lg border border-slate-100 p-2 text-sm">
                      <p className="whitespace-pre-line"><span className="font-bold">{question.number}.</span> {question.text}</p>
                      {Object.keys(question.options ?? {}).length > 0 && <ul className="mt-1 grid gap-1 sm:grid-cols-2">{Object.entries(question.options).map(([key, value]) => <li key={key} className={answer && answer.correctAnswer.split(',').includes(key) ? 'font-semibold text-brand-800' : ''}><span className="font-bold">{key}.</span> {value}</li>)}</ul>}
                      <p className="mt-1 text-[11px] text-slate-500">{QUESTION_TYPE_LABEL[question.type as keyof typeof QUESTION_TYPE_LABEL] ?? question.type} · {DIFFICULTY_LABEL[question.difficulty]} · {question.marks} marks{question.negativeMarks ? `, −${question.negativeMarks}` : ''}{answer ? ` · Answer: ${answer.correctAnswer || '—'}` : ''}</p>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </section>
      )}
    </section>
  );
};

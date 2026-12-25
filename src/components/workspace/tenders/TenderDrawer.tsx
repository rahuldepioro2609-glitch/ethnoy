// Tender detail panel: overview with the workflow, questions (enter, list, review in batches), paper versions
// (generate, preview, answer key, finalize) and history. Every action goes to the server, which checks the
// state, deadline, specification and concurrency; nothing is sent to ELTNOY (F-5).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Circle, Lock, X } from 'lucide-react';
import { ApiError, apiRequest } from '../../../api';
import { indianDateTime } from '../../../utils/applicantsView';
import { DIFFICULTY_LABEL, MODERATION_LABEL, QUESTION_TYPE_LABEL, isChoiceQuestion, questionShapeError } from '../../../utils/workspaceQuestions';
import {
  OPTION_KEYS, TENDER_STATUS_LABEL, TENDER_STATUS_TONE, defaultSections, expectedMarks, istDeadline, workflowSteps, type PaperSection, type TenderStatus,
} from '../../../utils/tenderView';
import { Badge, Empty, ErrorBox, Pager, selectClass } from '../finance/parts';
import { sendWorkspaceWrite, useWorkspaceResource } from '../useWorkspaceResource';

interface Tender { id: string; tender_code: string; exam_code: string; exam_title: string; exam_duration: number; subject: string; question_type: string; required_count: number; easy_count: number; medium_count: number; hard_count: number; marks_per_question: string; negative_marks: string; deadline: string; topics: string; instructions: string; languages: string[]; setter_requirements: string; status: TenderStatus; status_reason: string; created_at: string }
interface QuestionCounts { submitted: number; in_review: number; approved: number; rejected: number; approved_easy: number; approved_medium: number; approved_hard: number }
interface PaperRow { id: string; version: number; title: string; question_count: number; total_marks: string; duration_minutes: number; status: 'draft' | 'final'; finalized_at: string | null; created_at: string; rules_json: { seed?: string } }
interface EventRow { id: string; action: string; from_status: string; to_status: string; detail: string; created_at: string }
interface Detail { tender: Tender; questionCounts: QuestionCounts; papers: PaperRow[]; events: EventRow[] }
interface QuestionRow { id: string; topic: string; difficulty: string; question_text: string; options_json: Record<string, string>; correct_answer: string; language: string; moderation_status: string; moderation_reason: string; created_at: string }
interface PaperQuestion { number: number; section: string; text: string; options: Record<string, string>; marks: number; negativeMarks: number; difficulty: string; topic: string }

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');
const EVENT_LABEL: Readonly<Record<string, string>> = Object.freeze({ created: 'Tender created', edited: 'Draft edited', opened: 'Opened for questions', closed: 'Closed', cancelled: 'Cancelled', paper_generated: 'Paper version generated', paper_finalized: 'Paper version finalized', questions_reviewed: 'Questions reviewed' });

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid grid-cols-[150px_minmax(0,1fr)] gap-2 py-1 text-sm"><dt className="text-slate-500">{label}</dt><dd className="break-words font-semibold text-slate-900">{children}</dd></div>
);

// --- Questions tab ----------------------------------------------------------------------------------------
const QuestionsTab: React.FC<{ detail: Detail; onChanged: () => void }> = ({ detail, onChanged }) => {
  const t = detail.tender;
  const [status, setStatus] = useState('in_review');
  const [page, setPage] = useState(1);
  const list = useWorkspaceResource<{ questions: QuestionRow[]; total: number; page: number; pageSize: number }>(`/api/center/tenders/${encodeURIComponent(t.id)}/questions?status=${status}${page > 1 ? `&page=${page}` : ''}`);
  const choice = isChoiceQuestion(t.question_type);
  const difficulties = (['easy', 'medium', 'hard'] as const).filter((key) => t[`${key}_count`] > 0);
  const empty = { questionText: '', options: { A: '', B: '', C: '', D: '' } as Record<string, string>, correctAnswer: '', explanation: '', topic: '', difficulty: difficulties[0] ?? 'medium', language: t.languages[0] ?? 'English' };
  const [q, setQ] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const deadlinePassed = Date.parse(t.deadline) < Date.now();
  const canSubmit = t.status === 'open' && !deadlinePassed;
  const options = choice ? Object.fromEntries(Object.entries(q.options).filter(([, value]) => value.trim())) : {};
  const shape = questionShapeError(t.question_type, options, q.correctAnswer);

  const submit = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await sendWorkspaceWrite(`/api/center/tenders/${encodeURIComponent(t.id)}/questions`, 'POST', {
        questionText: q.questionText.trim(), options, correctAnswer: q.correctAnswer.trim(), explanation: q.explanation.trim(), topic: q.topic.trim(), difficulty: q.difficulty, language: q.language,
      });
      setMessage({ ok: true, text: 'Question submitted for review.' });
      setQ({ ...empty, difficulty: q.difficulty, language: q.language, topic: q.topic });
      list.reload();
      onChanged();
    } catch (error) {
      setMessage({ ok: false, text: errorText(error) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      {canSubmit ? (
        <section className="rounded-xl border border-slate-200 p-3" aria-label="Submit a question">
          <h4 className="text-sm font-extrabold text-eltnoy-navy-800">Submit a question</h4>
          <p className="text-[11px] text-slate-500">{QUESTION_TYPE_LABEL[t.question_type as keyof typeof QUESTION_TYPE_LABEL]} · {t.subject} · {Number(t.marks_per_question)} marks{Number(t.negative_marks) ? `, −${Number(t.negative_marks)}` : ''} (set by the tender) · deadline {istDeadline(t.deadline)}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <label className="text-xs font-bold text-slate-700">Difficulty<select className={`${selectClass} mt-1`} value={q.difficulty} onChange={(event) => setQ({ ...q, difficulty: event.target.value as typeof q.difficulty })}>{difficulties.map((key) => <option key={key} value={key}>{DIFFICULTY_LABEL[key]}</option>)}</select></label>
            <label className="text-xs font-bold text-slate-700">Language<select className={`${selectClass} mt-1`} value={q.language} onChange={(event) => setQ({ ...q, language: event.target.value })}>{t.languages.map((language) => <option key={language}>{language}</option>)}</select></label>
            <label className="text-xs font-bold text-slate-700">Topic<input className={`${selectClass} mt-1`} maxLength={120} value={q.topic} onChange={(event) => setQ({ ...q, topic: event.target.value })} /></label>
            <label className="text-xs font-bold text-slate-700 sm:col-span-3">Question<textarea className={`${selectClass} mt-1`} rows={3} maxLength={4000} value={q.questionText} onChange={(event) => setQ({ ...q, questionText: event.target.value })} /></label>
            {choice && OPTION_KEYS.slice(0, 6).map((key) => (
              <label key={key} className="text-xs font-bold text-slate-700">Option {key}{key <= 'B' && <span className="text-rose-600">*</span>}<input className={`${selectClass} mt-1`} maxLength={1000} value={q.options[key] ?? ''} onChange={(event) => setQ({ ...q, options: { ...q.options, [key]: event.target.value } })} /></label>
            ))}
            <label className="text-xs font-bold text-slate-700">Answer key{t.question_type !== 'descriptive' && <span className="text-rose-600">*</span>}
              {t.question_type === 'true_false' ? (
                <select className={`${selectClass} mt-1`} value={q.correctAnswer} onChange={(event) => setQ({ ...q, correctAnswer: event.target.value })}><option value="">Choose</option><option value="true">True</option><option value="false">False</option></select>
              ) : <input className={`${selectClass} mt-1`} maxLength={500} value={q.correctAnswer} onChange={(event) => setQ({ ...q, correctAnswer: choice ? event.target.value.toUpperCase().replace(/\s+/g, '') : event.target.value })} placeholder={t.question_type === 'multi_select' ? 'e.g. A,C' : t.question_type === 'mcq' ? 'e.g. B' : 'Model answer (optional)'} />}
            </label>
            <label className="text-xs font-bold text-slate-700 sm:col-span-2">Explanation (optional)<input className={`${selectClass} mt-1`} maxLength={2000} value={q.explanation} onChange={(event) => setQ({ ...q, explanation: event.target.value })} /></label>
          </div>
          {q.questionText.trim().length >= 3 && shape && <p className="mt-1 text-xs text-amber-800">{shape}</p>}
          <button type="button" disabled={busy || q.questionText.trim().length < 3 || Boolean(shape)} onClick={() => void submit()} className="mt-2 rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Submitting…' : 'Submit question'}</button>
        </section>
      ) : (
        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{t.status === 'draft' ? 'Open the tender to start collecting questions.' : t.status === 'open' && deadlinePassed ? 'The submission deadline has passed. Close the tender when review is done.' : `Questions cannot be submitted: the tender is ${TENDER_STATUS_LABEL[t.status].toLowerCase()}.`}</p>
      )}
      {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}

      <section aria-label="Submitted questions">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label className="text-xs font-bold text-slate-700">Show
            <select className={`${selectClass} mt-1`} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="in_review">Under ELTNOY review ({detail.questionCounts.in_review})</option><option value="approved">Approved ({detail.questionCounts.approved})</option><option value="rejected">Rejected ({detail.questionCounts.rejected})</option><option value="all">All ({detail.questionCounts.submitted})</option>
            </select>
          </label>
        </div>
        <p className="mt-2 rounded-lg bg-sky-50 p-2 text-xs text-sky-900">Submitted questions are reviewed by ELTNOY in its question review queue. Approved ones can enter this tender’s paper.</p>
        {list.state.status === 'error' && <div className="mt-2"><ErrorBox message={list.state.message} onRetry={list.reload} /></div>}
        {list.state.status === 'loading' && <p role="status" className="mt-2 text-sm text-slate-500">Loading questions…</p>}
        {list.state.status === 'success' && (list.state.data.questions.length === 0 ? <div className="mt-2"><Empty>No questions in this list.</Empty></div> : (
          <ul className="mt-2 space-y-2">
            {list.state.data.questions.map((row) => (
              <li key={row.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-pre-line font-semibold text-slate-900">{row.question_text}</p>
                    {Object.keys(row.options_json ?? {}).length > 0 && <ul className="mt-1 grid gap-0.5 text-xs text-slate-700 sm:grid-cols-2">{Object.entries(row.options_json).map(([key, value]) => <li key={key}><span className="font-bold">{key}.</span> {value}</li>)}</ul>}
                    <p className="mt-1 text-[11px] text-slate-500">Answer: <span className="font-mono font-bold text-slate-800">{row.correct_answer || '—'}</span> · {DIFFICULTY_LABEL[row.difficulty]} · {row.topic || 'No topic'} · {row.language} · {indianDateTime(row.created_at)}</p>
                    {row.moderation_reason && <p className="mt-1 text-[11px] text-rose-800">Rejected: {row.moderation_reason}</p>}
                  </div>
                  <Badge tone={row.moderation_status === 'approved' ? 'green' : row.moderation_status === 'rejected' ? 'red' : 'amber'}>{MODERATION_LABEL[row.moderation_status as keyof typeof MODERATION_LABEL] ?? row.moderation_status}</Badge>
                </div>
              </li>
            ))}
          </ul>
        ))}
        {list.state.status === 'success' && <Pager page={list.state.data.page} pageSize={list.state.data.pageSize} total={list.state.data.total} noun="questions" onPage={setPage} />}
      </section>
    </div>
  );
};

// --- Paper tab --------------------------------------------------------------------------------------------
const PaperTab: React.FC<{ detail: Detail; onChanged: () => void }> = ({ detail, onChanged }) => {
  const t = detail.tender;
  const finalized = detail.papers.some((paper) => paper.status === 'final');
  const [sections, setSections] = useState<PaperSection[]>(() => defaultSections(t));
  const [title, setTitle] = useState(`${t.exam_title}: ${t.subject}`);
  const [duration, setDuration] = useState(String(t.exam_duration || 60));
  const [seed, setSeed] = useState('');
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [view, setView] = useState<{ paper: PaperRow; questions: PaperQuestion[] | null; key: Array<{ number: number; correctAnswer: string; explanation: string }> | null; error: string | null } | null>(null);
  const [confirmFinal, setConfirmFinal] = useState<PaperRow | null>(null);
  const marks = expectedMarks(sections, Number(t.marks_per_question));
  const approved = { any: detail.questionCounts.approved, easy: detail.questionCounts.approved_easy, medium: detail.questionCounts.approved_medium, hard: detail.questionCounts.approved_hard };
  const valid = title.trim().length >= 3 && sections.length > 0 && sections.every((section) => section.name.trim() && section.count >= 1) && Number(duration) >= 10 && Number(duration) <= 600 && (!seed || /^[A-Za-z0-9-]{1,40}$/.test(seed));

  const generate = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await sendWorkspaceWrite<{ paper: { version: number; question_count: number; total_marks: number; seed: string } }>(`/api/center/tenders/${encodeURIComponent(t.id)}/papers`, 'POST', {
        title: title.trim(), durationMinutes: Number(duration), instructions: instructions.trim(), ...(seed ? { seed } : {}), sections: sections.map((section) => ({ ...section, name: section.name.trim(), topic: section.topic.trim() })), expectedTotalMarks: marks,
      });
      setMessage({ ok: true, text: `Version ${result.paper.version} generated: ${result.paper.question_count} questions, ${result.paper.total_marks} marks (seed ${result.paper.seed}).` });
      onChanged();
    } catch (error) {
      setMessage({ ok: false, text: errorText(error) });
    } finally {
      setBusy(false);
    }
  };
  const open = async (paper: PaperRow) => {
    setView({ paper, questions: null, key: null, error: null });
    try {
      const data = await apiRequest<{ paper: { questions_json: PaperQuestion[] } }>(`/api/center/tenders/${encodeURIComponent(t.id)}/papers/${encodeURIComponent(paper.id)}`);
      setView({ paper, questions: data.paper.questions_json, key: null, error: null });
    } catch (error) {
      setView({ paper, questions: null, key: null, error: errorText(error) });
    }
  };
  const showKey = async () => {
    if (!view) return;
    try {
      const data = await apiRequest<{ answerKey: Array<{ number: number; correctAnswer: string; explanation: string }> }>(`/api/center/tenders/${encodeURIComponent(t.id)}/papers/${encodeURIComponent(view.paper.id)}/answer-key`);
      setView({ ...view, key: data.answerKey });
    } catch (error) {
      setView({ ...view, error: errorText(error) });
    }
  };
  const finalize = async (paper: PaperRow) => {
    setBusy(true);
    setMessage(null);
    try {
      await sendWorkspaceWrite(`/api/center/tenders/${encodeURIComponent(t.id)}/papers/${encodeURIComponent(paper.id)}/finalize`, 'POST', {});
      setMessage({ ok: true, text: `Version ${paper.version} is final. No further versions can be generated for this tender.` });
      setConfirmFinal(null);
      setView((current) => (current && current.paper.id === paper.id ? { ...current, paper: { ...current.paper, status: 'final' } } : current));
      onChanged();
    } catch (error) {
      setMessage({ ok: false, text: errorText(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-600">Approved questions available: <strong>{approved.any}</strong> (easy {approved.easy}, medium {approved.medium}, hard {approved.hard}). Papers use approved questions only; each version is a fixed snapshot that later edits never change.</p>
      {!finalized && t.status !== 'cancelled' && (
        <section className="rounded-xl border border-slate-200 p-3" aria-label="Generate a paper version">
          <h4 className="text-sm font-extrabold text-eltnoy-navy-800">Generate a paper version</h4>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <label className="text-xs font-bold text-slate-700 sm:col-span-2">Paper title<input className={`${selectClass} mt-1`} maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
            <label className="text-xs font-bold text-slate-700">Duration (minutes)<input type="number" min={10} max={600} className={`${selectClass} mt-1`} value={duration} onChange={(event) => setDuration(event.target.value)} /></label>
          </div>
          <table className="mt-2 w-full text-left text-xs">
            <thead className="text-slate-600"><tr><th scope="col" className="py-1 pr-2">Section</th><th scope="col" className="py-1 pr-2">Questions</th><th scope="col" className="py-1 pr-2">Difficulty</th><th scope="col" className="py-1 pr-2">Topic (optional)</th><th /></tr></thead>
            <tbody>
              {sections.map((section, index) => (
                <tr key={index}>
                  <td className="py-1 pr-2"><input aria-label="Section name" className={selectClass} maxLength={80} value={section.name} onChange={(event) => setSections(sections.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)))} /></td>
                  <td className="py-1 pr-2"><input aria-label="Number of questions" type="number" min={1} max={500} className={selectClass} value={section.count} onChange={(event) => setSections(sections.map((item, i) => (i === index ? { ...item, count: Math.max(1, Math.round(Number(event.target.value) || 1)) } : item)))} /></td>
                  <td className="py-1 pr-2"><select aria-label="Difficulty" className={selectClass} value={section.difficulty} onChange={(event) => setSections(sections.map((item, i) => (i === index ? { ...item, difficulty: event.target.value as PaperSection['difficulty'] } : item)))}><option value="any">Any</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></td>
                  <td className="py-1 pr-2"><input aria-label="Topic" className={selectClass} maxLength={120} value={section.topic} onChange={(event) => setSections(sections.map((item, i) => (i === index ? { ...item, topic: event.target.value } : item)))} /></td>
                  <td className="py-1"><button type="button" aria-label="Remove section" disabled={sections.length === 1} onClick={() => setSections(sections.filter((_, i) => i !== index))} className="rounded p-1 text-rose-700 disabled:opacity-30"><X className="h-4 w-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <button type="button" disabled={sections.length >= 10} onClick={() => setSections([...sections, { name: `Section ${String.fromCharCode(65 + sections.length)}`, count: 1, difficulty: 'any', topic: '' }])} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700">Add section</button>
            <label className="text-xs font-bold text-slate-700">Seed (optional)<input className={`${selectClass} mt-1 w-40`} maxLength={40} value={seed} onChange={(event) => setSeed(event.target.value)} placeholder="random" /></label>
            <p className="text-xs text-slate-600">Total: <strong>{sections.reduce((sum, section) => sum + section.count, 0)}</strong> questions, <strong>{marks}</strong> marks</p>
          </div>
          <label className="mt-2 block text-xs font-bold text-slate-700">Instructions on the paper<textarea className={`${selectClass} mt-1`} rows={2} maxLength={4000} value={instructions} onChange={(event) => setInstructions(event.target.value)} /></label>
          <button type="button" disabled={busy || !valid} onClick={() => void generate()} className="mt-2 rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Generating…' : detail.papers.length ? 'Generate a new version' : 'Generate paper'}</button>
        </section>
      )}
      {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}
      <section aria-label="Paper versions">
        <h4 className="text-sm font-extrabold text-eltnoy-navy-800">Versions</h4>
        {detail.papers.length === 0 ? <Empty>No paper generated yet.</Empty> : (
          <ul className="mt-2 space-y-2">
            {detail.papers.map((paper) => (
              <li key={paper.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm">
                <div><p className="font-semibold">Version {paper.version}: {paper.title}</p><p className="text-[11px] text-slate-500">{paper.question_count} questions · {Number(paper.total_marks)} marks · {paper.duration_minutes} min · seed {paper.rules_json?.seed ?? '—'} · {indianDateTime(paper.created_at)}</p></div>
                <div className="flex items-center gap-2">
                  {paper.status === 'final' ? <Badge tone="green"><Lock className="mr-1 h-3 w-3" aria-hidden="true" />Final</Badge> : <Badge tone="slate">Draft</Badge>}
                  <button type="button" onClick={() => void open(paper)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-slate-700">Preview</button>
                  {paper.status === 'draft' && !finalized && t.status !== 'cancelled' && <button type="button" onClick={() => setConfirmFinal(paper)} className="rounded-lg bg-eltnoy-navy-800 px-2 py-1 text-xs font-bold text-white">Finalize</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {confirmFinal && (
        <div role="alertdialog" aria-label="Finalize paper version" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-bold">Finalize version {confirmFinal.version}?</p>
          <p className="mt-1 text-xs">It becomes the tender’s final paper inside your organisation and no further versions can be generated. This is not a publication: sending papers to ELTNOY waits for decision F-5.</p>
          <div className="mt-2 flex gap-2"><button type="button" disabled={busy} onClick={() => void finalize(confirmFinal)} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">Confirm finalize</button><button type="button" onClick={() => setConfirmFinal(null)} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold">Cancel</button></div>
        </div>
      )}
      {view && (
        <section className="rounded-xl border-2 border-eltnoy-navy-800 p-4" aria-label="Paper preview">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="text-[10px] font-bold uppercase text-brand-700">Question paper · version {view.paper.version} · {view.paper.status === 'final' ? 'final' : 'draft'}</p><h4 className="font-extrabold text-eltnoy-navy-800">{view.paper.title}</h4><p className="text-xs text-slate-500">{view.paper.question_count} questions · {Number(view.paper.total_marks)} marks · {view.paper.duration_minutes} minutes</p></div>
            <div className="flex gap-2">
              {!view.key && <button type="button" onClick={() => void showKey()} className="rounded-lg border border-rose-300 px-2 py-1 text-xs font-bold text-rose-800">Show answer key (recorded)</button>}
              <button type="button" onClick={() => setView(null)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-slate-700">Close preview</button>
            </div>
          </div>
          {view.error && <p role="alert" className="mt-2 text-sm text-rose-800">{view.error}</p>}
          {!view.questions && !view.error && <p role="status" className="mt-2 text-sm text-slate-500">Loading the paper…</p>}
          {view.questions && (
            <ol className="mt-3 space-y-3">
              {view.questions.map((question, index) => (
                <li key={question.number} className="text-sm">
                  {(index === 0 || view.questions![index - 1].section !== question.section) && <p className="mb-1 mt-2 border-b border-slate-200 text-xs font-bold uppercase text-slate-600">{question.section}</p>}
                  <p><span className="font-bold">{question.number}.</span> <span className="whitespace-pre-line">{question.text}</span> <span className="text-xs text-slate-500">[{question.marks}{question.negativeMarks ? `, −${question.negativeMarks}` : ''}]</span></p>
                  {Object.keys(question.options ?? {}).length > 0 && <ul className="ml-5 grid gap-0.5 text-xs sm:grid-cols-2">{Object.entries(question.options).map(([key, value]) => <li key={key}>({key}) {value}</li>)}</ul>}
                  {view.key && <p className="ml-5 mt-0.5 text-xs font-bold text-rose-800">Answer: {view.key.find((entry) => entry.number === question.number)?.correctAnswer || '—'}</p>}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
};

// --- Drawer -----------------------------------------------------------------------------------------------
export const TenderDrawer: React.FC<{ tenderId: string; onClose: () => void; onChanged: () => void; onEdit: (id: string) => void }> = ({ tenderId, onClose, onChanged, onEdit }) => {
  const [detail, setDetail] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Detail }>({ status: 'loading' });
  const [tab, setTab] = useState<'overview' | 'questions' | 'paper' | 'history'>('overview');
  const [pending, setPending] = useState<{ to: 'open' | 'closed' | 'cancelled'; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const load = useCallback(async () => {
    try {
      const data = await apiRequest<Detail>(`/api/center/tenders/${encodeURIComponent(tenderId)}`);
      setDetail({ status: 'ready', data });
    } catch (error) {
      setDetail({ status: 'error', message: errorText(error) });
    }
  }, [tenderId]);
  useEffect(() => { setDetail({ status: 'loading' }); void load(); }, [load]);
  useEffect(() => { closeRef.current?.focus(); }, [tenderId]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const refresh = () => { void load(); onChanged(); };

  const transition = async () => {
    if (!pending || detail.status !== 'ready') return;
    setBusy(true);
    setMessage(null);
    try {
      await sendWorkspaceWrite(`/api/center/tenders/${encodeURIComponent(tenderId)}/transition`, 'POST', { to: pending.to, reason: pending.reason.trim() });
      setMessage({ ok: true, text: `Tender ${pending.to === 'open' ? 'opened for questions' : pending.to}.` });
      setPending(null);
      refresh();
    } catch (error) {
      setMessage({ ok: false, text: errorText(error) });
    } finally {
      setBusy(false);
    }
  };

  const data = detail.status === 'ready' ? detail.data : null;
  const t = data?.tender;
  const finalized = data?.papers.some((paper) => paper.status === 'final') ?? false;
  const steps = t && data ? workflowSteps({ status: t.status, required_count: t.required_count, approved: data.questionCounts.approved, paper_versions: data.papers.length, finalized }) : [];
  const actions: Array<{ to: 'open' | 'closed' | 'cancelled'; label: string }> = !t ? [] : t.status === 'draft' ? [{ to: 'open', label: 'Open for questions' }, { to: 'cancelled', label: 'Cancel tender' }] : t.status === 'open' ? [{ to: 'closed', label: 'Close submissions' }, { to: 'cancelled', label: 'Cancel tender' }] : t.status === 'closed' ? [{ to: 'cancelled', label: 'Cancel tender' }] : [];

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="tender-drawer-title">
      <button type="button" aria-label="Close tender details" className="absolute inset-0 cursor-default bg-slate-900/30" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="tender-drawer-title" className="text-lg font-extrabold text-eltnoy-navy-800">{t ? t.tender_code : 'Tender details'}</h2>
            {t && <p className="text-xs text-slate-500">{t.exam_title} ({t.exam_code}) · {t.subject}</p>}
          </div>
          <div className="flex items-center gap-2">
            {t && <Badge tone={finalized ? 'green' : TENDER_STATUS_TONE[t.status]}>{finalized ? 'Paper finalized' : TENDER_STATUS_LABEL[t.status]}</Badge>}
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
          </div>
        </header>
        {detail.status === 'loading' && <p role="status" className="p-5 text-sm text-slate-500">Loading the tender…</p>}
        {detail.status === 'error' && <div className="p-5"><ErrorBox message={detail.message} onRetry={() => void load()} /></div>}
        {t && data && (
          <>
            <div role="tablist" aria-label="Tender sections" className="flex gap-1 overflow-x-auto border-b border-slate-200 px-3">
              {([['overview', 'Overview'], ['questions', `Questions (${data.questionCounts.submitted})`], ['paper', `Paper (${data.papers.length})`], ['history', 'History']] as const).map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setTab(key); setMessage(null); }} className={`shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold ${tab === key ? 'border-brand-600 text-brand-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{label}</button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {message && <p role={message.ok ? 'status' : 'alert'} className={`mb-3 rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}
              {tab === 'overview' && (
                <div className="space-y-4">
                  <section aria-label="Tender to question paper workflow" className="rounded-xl border border-slate-200 p-3">
                    <h3 className="text-sm font-extrabold text-eltnoy-navy-800">Tender → question paper</h3>
                    <ol className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {steps.map((step) => (
                        <li key={step.key} className="flex flex-col items-center text-center">
                          {step.state === 'done' ? <CheckCircle2 className="h-6 w-6 text-brand-600" aria-hidden="true" /> : step.state === 'blocked' ? <Lock className="h-6 w-6 text-slate-300" aria-hidden="true" /> : <Circle className={`h-6 w-6 ${step.state === 'current' ? 'text-amber-500' : 'text-slate-300'}`} aria-hidden="true" />}
                          <span className={`mt-1 text-[11px] font-semibold ${step.state === 'blocked' ? 'text-slate-400' : 'text-slate-700'}`}>{step.label}</span>
                          <span className="sr-only">{step.state === 'done' ? 'done' : step.state === 'blocked' ? 'not available yet' : step.state === 'current' ? 'next' : 'to do'}</span>
                        </li>
                      ))}
                    </ol>
                  </section>
                  <div className="grid gap-4 lg:grid-cols-2">
                    <dl>
                      <Row label="Question type">{QUESTION_TYPE_LABEL[t.question_type as keyof typeof QUESTION_TYPE_LABEL]}</Row>
                      <Row label="Questions required">{t.required_count} (easy {t.easy_count}, medium {t.medium_count}, hard {t.hard_count})</Row>
                      <Row label="Marks">{Number(t.marks_per_question)} each{Number(t.negative_marks) ? `, −${Number(t.negative_marks)} for a wrong answer` : ''} · total {Number(t.marks_per_question) * t.required_count}</Row>
                      <Row label="Deadline">{istDeadline(t.deadline)}</Row>
                      <Row label="Languages">{t.languages.join(', ')}</Row>
                      <Row label="Created">{indianDateTime(t.created_at)}</Row>
                      {t.status_reason && <Row label="Reason">{t.status_reason}</Row>}
                    </dl>
                    <dl className="rounded-xl bg-slate-50 p-3">
                      <Row label="Submitted">{data.questionCounts.submitted}</Row>
                      <Row label="In review">{data.questionCounts.in_review}</Row>
                      <Row label="Approved">{data.questionCounts.approved} of {t.required_count} required</Row>
                      <Row label="Rejected">{data.questionCounts.rejected}</Row>
                      <Row label="Paper versions">{data.papers.length}{finalized ? ' (one final)' : ''}</Row>
                    </dl>
                  </div>
                  {t.topics && <div><h4 className="text-xs font-bold uppercase text-slate-500">Syllabus / topics</h4><p className="whitespace-pre-line text-sm">{t.topics}</p></div>}
                  {t.instructions && <div><h4 className="text-xs font-bold uppercase text-slate-500">Instructions for setters</h4><p className="whitespace-pre-line text-sm">{t.instructions}</p></div>}
                  {t.setter_requirements && <div><h4 className="text-xs font-bold uppercase text-slate-500">Setter requirements</h4><p className="whitespace-pre-line text-sm">{t.setter_requirements}</p></div>}
                  <div className="flex flex-wrap gap-2">
                    {t.status === 'draft' && <button type="button" onClick={() => onEdit(t.id)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700">Edit draft</button>}
                    {actions.map((action) => <button key={action.to} type="button" onClick={() => { setPending({ to: action.to, reason: '' }); setMessage(null); }} className={`rounded-lg px-3 py-2 text-sm font-bold ${action.to === 'cancelled' ? 'border border-rose-300 text-rose-700' : 'bg-brand-700 text-white'}`}>{action.label}</button>)}
                  </div>
                  {pending && (
                    <div role="alertdialog" aria-label="Confirm tender change" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                      <p className="font-bold">{pending.to === 'open' ? 'Open this tender for questions?' : pending.to === 'closed' ? 'Close submissions? No more questions can be added.' : 'Cancel this tender? This cannot be undone.'}</p>
                      {pending.to === 'cancelled' && <label className="mt-2 block text-xs font-bold">Reason (at least 5 characters)<textarea className={`${selectClass} mt-1`} rows={2} maxLength={500} value={pending.reason} onChange={(event) => setPending({ ...pending, reason: event.target.value })} /></label>}
                      <div className="mt-2 flex gap-2"><button type="button" disabled={busy || (pending.to === 'cancelled' && pending.reason.trim().length < 5)} onClick={() => void transition()} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Confirm'}</button><button type="button" onClick={() => setPending(null)} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold">Back</button></div>
                    </div>
                  )}
                </div>
              )}
              {tab === 'questions' && <QuestionsTab detail={data} onChanged={refresh} />}
              {tab === 'paper' && <PaperTab detail={data} onChanged={refresh} />}
              {tab === 'history' && (data.events.length === 0 ? <Empty>No history yet.</Empty> : (
                <ol className="space-y-2">
                  {data.events.map((event) => (
                    <li key={event.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{EVENT_LABEL[event.action] ?? event.action}{event.to_status && event.action === 'questions_reviewed' ? `: ${event.to_status}` : ''}</span><span className="text-xs text-slate-500">{indianDateTime(event.created_at)}</span></div>
                      {event.detail && <p className="mt-1 text-xs text-slate-600">{event.detail}</p>}
                    </li>
                  ))}
                </ol>
              ))}
            </div>
          </>
        )}
      </aside>
    </div>
  );
};

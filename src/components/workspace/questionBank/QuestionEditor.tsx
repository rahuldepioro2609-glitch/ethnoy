// Add or edit one question (POST /api/center/questions, PATCH /api/center/questions/:id). Editing is allowed for
// drafts and rejected questions; a corrected rejected question returns to draft. Approval is ELTNOY's.
import React, { useState } from 'react';
import { ApiError } from '../../../api';
import { EDITOR_OPTION_KEYS, EMPTY_EDITOR, editorBody, editorIssues, type QuestionEditorForm } from '../../../utils/questionBankView';
import { DIFFICULTY_LABEL, QUESTION_TYPE_LABEL, isChoiceQuestion, type QuestionType } from '../../../utils/workspaceQuestions';
import { selectClass } from '../finance/parts';
import { sendWorkspaceWrite } from '../useWorkspaceResource';

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');

export const QuestionEditor: React.FC<{
  editing: { id: string; version: number; form: QuestionEditorForm; tenderCode: string | null; wasRejected: boolean } | null;
  onDone: (message: string) => void;
  onCancel: () => void;
}> = ({ editing, onDone, onCancel }) => {
  const [form, setForm] = useState<QuestionEditorForm>(editing?.form ?? { ...EMPTY_EDITOR, options: { ...EMPTY_EDITOR.options } });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<QuestionEditorForm>) => setForm({ ...form, ...patch });
  const issues = editorIssues(form);
  const tender = Boolean(editing?.tenderCode);
  const label = 'text-xs font-bold text-slate-700';

  const save = async (submit: boolean) => {
    setBusy(true);
    setError(null);
    try {
      if (editing) {
        const saved = await sendWorkspaceWrite<{ question: { id: string } }>(`/api/center/questions/${encodeURIComponent(editing.id)}`, 'PATCH', { ...editorBody(form), expectedVersion: editing.version });
        if (submit) await sendWorkspaceWrite(`/api/center/questions/${encodeURIComponent(saved.question.id)}/moderate`, 'PATCH', { status: 'in_review' });
        onDone(submit ? 'Question saved and submitted for ELTNOY review.' : 'Question saved as a draft.');
      } else {
        await sendWorkspaceWrite('/api/center/questions', 'POST', { ...editorBody(form), submitForReview: submit });
        onDone(submit ? 'Question added and submitted for ELTNOY review.' : 'Question added as a draft.');
      }
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-brand-200 bg-white p-4 shadow-sm sm:p-5" aria-label={editing ? 'Edit question' : 'Add question'}>
      <h3 className="text-base font-extrabold text-eltnoy-navy-800">{editing ? 'Edit question' : 'Add a question'}</h3>
      <p className="text-xs text-slate-500">
        {editing?.wasRejected ? 'Correct the question and submit it again. ' : ''}
        {tender ? `This question belongs to tender ${editing?.tenderCode}: its subject, type and marks follow the tender. ` : ''}
        ELTNOY reviews and approves questions; your institute prepares and submits them.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={label}>Subject<span className="text-rose-600">*</span><input className={`${selectClass} mt-1`} maxLength={80} disabled={tender} value={form.subject} onChange={(event) => set({ subject: event.target.value })} placeholder="e.g. Biology" /></label>
        <label className={label}>Topic<input className={`${selectClass} mt-1`} maxLength={120} value={form.topic} onChange={(event) => set({ topic: event.target.value })} placeholder="e.g. Cell biology" /></label>
        <label className={label}>Question type
          <select className={`${selectClass} mt-1`} disabled={tender} value={form.questionType} onChange={(event) => set({ questionType: event.target.value as QuestionType, correctAnswer: '' })}>
            {Object.entries(QUESTION_TYPE_LABEL).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
          </select>
        </label>
        <label className={label}>Difficulty
          <select className={`${selectClass} mt-1`} value={form.difficulty} onChange={(event) => set({ difficulty: event.target.value as QuestionEditorForm['difficulty'] })}>
            {(['easy', 'medium', 'hard'] as const).map((key) => <option key={key} value={key}>{DIFFICULTY_LABEL[key]}</option>)}
          </select>
        </label>
        <label className={`${label} sm:col-span-2 lg:col-span-4`}>Question<span className="text-rose-600">*</span><textarea className={`${selectClass} mt-1`} rows={3} maxLength={4000} value={form.questionText} onChange={(event) => set({ questionText: event.target.value })} /></label>
        {isChoiceQuestion(form.questionType) && EDITOR_OPTION_KEYS.map((key) => (
          <label key={key} className={label}>Option {key}{key <= 'B' && <span className="text-rose-600">*</span>}<input className={`${selectClass} mt-1`} maxLength={1000} value={form.options[key] ?? ''} onChange={(event) => set({ options: { ...form.options, [key]: event.target.value } })} /></label>
        ))}
        <label className={label}>{form.questionType === 'descriptive' ? 'Model answer / evaluation guidance' : 'Correct answer'}{form.questionType !== 'descriptive' && <span className="text-rose-600">*</span>}
          {form.questionType === 'true_false'
            ? <select className={`${selectClass} mt-1`} value={form.correctAnswer} onChange={(event) => set({ correctAnswer: event.target.value })}><option value="">Choose</option><option value="true">True</option><option value="false">False</option></select>
            : <input className={`${selectClass} mt-1`} maxLength={500} value={form.correctAnswer} onChange={(event) => set({ correctAnswer: isChoiceQuestion(form.questionType) ? event.target.value.toUpperCase().replace(/\s+/g, '') : event.target.value })} placeholder={form.questionType === 'mcq' ? 'e.g. B' : form.questionType === 'multi_select' ? 'e.g. A,C' : 'Optional'} />}
        </label>
        <label className={label}>Marks<span className="text-rose-600">*</span><input type="number" min={0.25} max={100} step={0.25} disabled={tender} className={`${selectClass} mt-1`} value={form.marks} onChange={(event) => set({ marks: event.target.value })} /></label>
        <label className={label}>Negative marks<input type="number" min={0} max={100} step={0.25} disabled={tender} className={`${selectClass} mt-1`} value={form.negativeMarks} onChange={(event) => set({ negativeMarks: event.target.value })} /></label>
        <label className={label}>Tags<input className={`${selectClass} mt-1`} maxLength={200} value={form.tags} onChange={(event) => set({ tags: event.target.value })} placeholder="comma separated" /></label>
        <label className={`${label} sm:col-span-2 lg:col-span-4`}>Explanation (optional)<textarea className={`${selectClass} mt-1`} rows={2} maxLength={2000} value={form.explanation} onChange={(event) => set({ explanation: event.target.value })} /></label>
      </div>
      {issues.length > 0 && <ul className="mt-3 list-disc space-y-0.5 rounded-lg bg-amber-50 p-3 pl-7 text-xs text-amber-900">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
      {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy || issues.length > 0} onClick={() => void save(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-800 disabled:opacity-50">{busy ? 'Saving…' : 'Save as draft'}</button>
        <button type="button" disabled={busy || issues.length > 0} onClick={() => void save(true)} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Save and submit for ELTNOY review</button>
        <button type="button" disabled={busy} onClick={onCancel} className="rounded-lg px-4 py-2 text-sm font-bold text-slate-600">Cancel</button>
      </div>
    </section>
  );
};

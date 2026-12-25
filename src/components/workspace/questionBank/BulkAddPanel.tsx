// Bulk add: several questions of one subject and type in one go. The rows are sent in the import format to the
// same import route (source "bulk_add"), so they get exactly the import checks, all-or-nothing saving and an
// Import history entry. Blank cards are ignored.
import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { bulkRowsToCsv, type ImportIssue } from '../../../utils/questionImport';
import {
  BULK_MAX_ROWS, BULK_OPTION_KEYS, EMPTY_BULK_COMMON, IMPORT_COLUMN_LABEL, bulkImportRows, emptyBulkRow, issuesByCard, type BulkCommon, type BulkRow,
} from '../../../utils/questionBankView';
import { DIFFICULTY_LABEL, QUESTION_TYPE_LABEL, isChoiceQuestion, type QuestionType } from '../../../utils/workspaceQuestions';
import { selectClass } from '../finance/parts';
import { sendImport, type ImportCheckReply, type ImportSaveReply } from './importApi';

export const BulkAddPanel: React.FC<{ onDone: (message: string) => void; onCancel: () => void }> = ({ onDone, onCancel }) => {
  const [common, setCommon] = useState<BulkCommon>({ ...EMPTY_BULK_COMMON });
  const [rows, setRows] = useState<BulkRow[]>(() => [emptyBulkRow(), emptyBulkRow(), emptyBulkRow()]);
  const [checked, setChecked] = useState<{ ready: number; problems: Map<number, ImportIssue[]>; general: string | null } | null>(null);
  const [submit, setSubmit] = useState(false);
  const [busy, setBusy] = useState<'check' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const choice = isChoiceQuestion(common.questionType);
  const label = 'text-xs font-bold text-slate-700';

  const changed = () => { setChecked(null); setError(null); };
  const setC = (patch: Partial<BulkCommon>) => { setCommon({ ...common, ...patch }); changed(); };
  const setRow = (index: number, patch: Partial<BulkRow>) => { setRows(rows.map((row, i) => (i === index ? { ...row, ...patch } : row))); changed(); };

  const send = async (mode: 'check' | 'save') => {
    const built = bulkImportRows(common, rows);
    if (built.rows.length === 0) { setError('Write at least one question.'); return; }
    setBusy(mode); setError(null);
    const body = new Blob([bulkRowsToCsv(built.rows)], { type: 'text/csv' });
    if (mode === 'check') {
      const reply = await sendImport<ImportCheckReply>({ mode, source: 'bulk_add' }, body);
      if (reply.ok) setChecked({ ready: reply.data.valid, problems: issuesByCard(reply.data.issues, built.cards), general: null });
      else setError(reply.error);
    } else {
      const reply = await sendImport<ImportSaveReply>({ mode, source: 'bulk_add', submit }, body);
      if (reply.ok) {
        const n = reply.data.imported;
        onDone(`${n} question${n === 1 ? '' : 's'} added ${reply.data.status === 'in_review' ? 'and submitted for ELTNOY review' : 'as drafts'}.`);
      } else if (reply.issues) setChecked({ ready: 0, problems: issuesByCard(reply.issues, built.cards), general: reply.error });
      else setError(reply.error);
    }
    setBusy(null);
  };

  const problemCount = checked ? [...checked.problems.values()].reduce((sum, list) => sum + list.length, 0) : 0;
  const filled = bulkImportRows(common, rows).rows.length;
  return (
    <section className="space-y-4 rounded-2xl border border-brand-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Bulk add questions">
      <div>
        <h3 className="text-base font-extrabold text-eltnoy-navy-800">Bulk add questions</h3>
        <p className="text-xs text-slate-500">Up to {BULK_MAX_ROWS} questions of one subject and type. Check them first; then all are added, or none if any has a problem. Empty cards are ignored.</p>
      </div>
      <fieldset className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-3 lg:grid-cols-6">
        <legend className="sr-only">Applies to every question below</legend>
        <label className={`${label} sm:col-span-1 lg:col-span-1`}>Subject<span className="text-rose-600">*</span><input className={`${selectClass} mt-1`} maxLength={80} value={common.subject} onChange={(event) => setC({ subject: event.target.value })} placeholder="e.g. Biology" /></label>
        <label className={label}>Topic<input className={`${selectClass} mt-1`} maxLength={120} value={common.topic} onChange={(event) => setC({ topic: event.target.value })} /></label>
        <label className={label}>Question type
          <select className={`${selectClass} mt-1`} value={common.questionType} onChange={(event) => { setCommon({ ...common, questionType: event.target.value as QuestionType }); setRows(rows.map((row) => ({ ...row, correctAnswer: '' }))); changed(); }}>
            {Object.entries(QUESTION_TYPE_LABEL).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
          </select>
        </label>
        <label className={label}>Difficulty
          <select className={`${selectClass} mt-1`} value={common.difficulty} onChange={(event) => setC({ difficulty: event.target.value as BulkCommon['difficulty'] })}>
            {(['easy', 'medium', 'hard'] as const).map((key) => <option key={key} value={key}>{DIFFICULTY_LABEL[key]}</option>)}
          </select>
        </label>
        <label className={label}>Marks each<input type="number" min={0.25} max={100} step={0.25} className={`${selectClass} mt-1`} value={common.marks} onChange={(event) => setC({ marks: event.target.value })} /></label>
        <label className={label}>Negative marks<input type="number" min={0} max={100} step={0.25} className={`${selectClass} mt-1`} value={common.negativeMarks} onChange={(event) => setC({ negativeMarks: event.target.value })} /></label>
      </fieldset>

      <ol className="space-y-3">
        {rows.map((row, index) => {
          const problems = checked?.problems.get(index) ?? [];
          return (
            <li key={index} className={`rounded-xl border p-3 ${problems.length ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200'}`} aria-label={`Question ${index + 1}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-800">Question {index + 1}</p>
                {rows.length > 1 && <button type="button" onClick={() => { setRows(rows.filter((_, i) => i !== index)); changed(); }} aria-label={`Remove question ${index + 1}`} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><Trash2 className="h-4 w-4" /></button>}
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <label className={`${label} sm:col-span-2 lg:col-span-4`}>Question<textarea className={`${selectClass} mt-1`} rows={2} maxLength={4000} value={row.questionText} onChange={(event) => setRow(index, { questionText: event.target.value })} /></label>
                {choice && BULK_OPTION_KEYS.map((key) => (
                  <label key={key} className={label}>Option {key}<input className={`${selectClass} mt-1`} maxLength={1000} value={row.options[key] ?? ''} onChange={(event) => setRow(index, { options: { ...row.options, [key]: event.target.value } })} /></label>
                ))}
                <label className={label}>{common.questionType === 'descriptive' ? 'Model answer (optional)' : 'Correct answer'}
                  {common.questionType === 'true_false'
                    ? <select className={`${selectClass} mt-1`} value={row.correctAnswer} onChange={(event) => setRow(index, { correctAnswer: event.target.value })}><option value="">Choose</option><option value="true">True</option><option value="false">False</option></select>
                    : <input className={`${selectClass} mt-1`} maxLength={500} value={row.correctAnswer} onChange={(event) => setRow(index, { correctAnswer: choice ? event.target.value.toUpperCase().replace(/\s+/g, '') : event.target.value })} placeholder={common.questionType === 'mcq' ? 'e.g. B' : common.questionType === 'multi_select' ? 'e.g. A,C' : ''} />}
                </label>
                <label className={`${label} sm:col-span-1 lg:col-span-3`}>Explanation (optional)<input className={`${selectClass} mt-1`} maxLength={2000} value={row.explanation} onChange={(event) => setRow(index, { explanation: event.target.value })} /></label>
              </div>
              {problems.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-rose-800">{problems.map((problem, i) => <li key={i}>{problem.column ? `${IMPORT_COLUMN_LABEL[problem.column] ?? problem.column}: ` : ''}{problem.message.replace(/row (\d+)/, (_, n: string) => `question ${checkedCard(n)}`)}</li>)}</ul>}
            </li>
          );
        })}
      </ol>
      <button type="button" disabled={rows.length >= BULK_MAX_ROWS} onClick={() => { setRows([...rows, emptyBulkRow()]); changed(); }} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-400 px-3 py-1.5 text-sm font-bold text-slate-700 disabled:opacity-50"><Plus className="h-4 w-4" aria-hidden="true" />Add another question{rows.length >= BULK_MAX_ROWS ? ` (limit ${BULK_MAX_ROWS})` : ''}</button>

      {checked?.general && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{checked.general} The attempt is listed in Import history.</p>}
      {checked && problemCount > 0 && !checked.general && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{problemCount} problem{problemCount === 1 ? '' : 's'} found. Correct the marked questions and check again.</p>}
      {checked && problemCount === 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3" role="status">
          <p className="text-sm font-semibold text-brand-900">{checked.ready} question{checked.ready === 1 ? '' : 's'} ready.</p>
          <label className="mt-2 flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-700" checked={submit} onChange={(event) => setSubmit(event.target.checked)} />Submit them for ELTNOY review now (otherwise they are saved as drafts)</label>
        </div>
      )}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Cancel</button>
        <button type="button" disabled={busy !== null || filled === 0} onClick={() => void send('check')} className="rounded-lg border border-eltnoy-navy-800 px-3 py-1.5 text-sm font-bold text-eltnoy-navy-800 disabled:opacity-50">{busy === 'check' ? 'Checking…' : `Check ${filled} question${filled === 1 ? '' : 's'}`}</button>
        <button type="button" disabled={busy !== null || !checked || problemCount > 0 || checked.ready === 0} onClick={() => void send('save')} className="rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">{busy === 'save' ? 'Adding…' : `Add ${checked?.ready ?? filled} question${(checked?.ready ?? filled) === 1 ? '' : 's'}`}</button>
      </div>
    </section>
  );

  function checkedCard(row: string): number {
    const cards = bulkImportRows(common, rows).cards;
    const card = cards[Number(row) - 2];
    return card === undefined ? Number(row) - 1 : card + 1;
  }
};

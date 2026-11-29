// Import questions from an Excel (.xlsx) or CSV file made from the template. Two steps: check the file (nothing
// is saved), then import every row or none. Problems come back by row and column and can be downloaded as a
// report. Imported questions start as drafts or go straight to ELTNOY review; approval is ELTNOY's.
import React, { useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { IMPORT_COLUMN_HELP, IMPORT_MAX_ROWS, errorReportCsv, templateCsv, type ImportIssue } from '../../../utils/questionImport';
import { IMPORT_COLUMN_LABEL, IMPORT_MAX_BYTES, importSourceFor } from '../../../utils/questionBankView';
import { DIFFICULTY_LABEL, QUESTION_TYPE_LABEL } from '../../../utils/workspaceQuestions';
import { downloadTemplate, saveFile, sendImport, type ImportCheckReply, type ImportSaveReply } from './importApi';

export const IssueTable: React.FC<{ issues: readonly ImportIssue[]; total: number; rowLabel?: (row: number) => string }> = ({ issues, total, rowLabel = (row) => `Row ${row}` }) => (
  <div className="relative overflow-x-auto rounded-lg border border-rose-200">
    <table className="min-w-full text-left text-xs">
      <thead className="bg-rose-50 text-rose-900"><tr><th className="px-3 py-2">Where</th><th className="px-3 py-2">Column</th><th className="px-3 py-2">Problem</th></tr></thead>
      <tbody className="divide-y divide-rose-100">
        {issues.slice(0, 50).map((issue, index) => <tr key={`${issue.row}-${issue.column}-${index}`}><td className="whitespace-nowrap px-3 py-1.5 font-semibold">{rowLabel(issue.row)}</td><td className="whitespace-nowrap px-3 py-1.5">{IMPORT_COLUMN_LABEL[issue.column] ?? issue.column}</td><td className="px-3 py-1.5">{issue.message}</td></tr>)}
      </tbody>
    </table>
    {total > 50 && <p className="bg-rose-50 px-3 py-1.5 text-[11px] text-rose-900">Showing the first 50 of {total.toLocaleString('en-IN')} problems. Download the report for {total > issues.length ? `the first ${issues.length.toLocaleString('en-IN')}` : 'all of them'}.</p>}
  </div>
);

export const ImportPanel: React.FC<{ onDone: (message: string) => void; onCancel: () => void }> = ({ onDone, onCancel }) => {
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<ImportCheckReply | null>(null);
  const [refused, setRefused] = useState<{ error: string; issues: ImportIssue[]; total: number } | null>(null);
  const [submit, setSubmit] = useState(false);
  const [busy, setBusy] = useState<'check' | 'save' | 'template' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const source = file ? importSourceFor(file.name) : null;

  const choose = (next: File | null) => {
    setCheck(null); setRefused(null); setError(null);
    if (next && !importSourceFor(next.name)) { setFile(null); setError('Choose an Excel (.xlsx) or CSV (.csv) file.'); return; }
    if (next && next.size > IMPORT_MAX_BYTES) { setFile(null); setError('The file is larger than 5 MB. Split it into smaller files.'); return; }
    setFile(next);
  };

  const run = async (mode: 'check' | 'save') => {
    if (!file || !source) return;
    setBusy(mode); setError(null); setRefused(null);
    if (mode === 'check') {
      const reply = await sendImport<ImportCheckReply>({ mode, source, fileName: file.name }, file);
      if (reply.ok) setCheck(reply.data); else { setCheck(null); setError(reply.error); }
    } else {
      const reply = await sendImport<ImportSaveReply>({ mode, source, fileName: file.name, submit }, file);
      if (reply.ok) {
        const n = reply.data.imported;
        onDone(`${n} question${n === 1 ? '' : 's'} imported ${reply.data.status === 'in_review' ? 'and submitted for ELTNOY review' : 'as drafts'}.`);
      } else if (reply.issues) {
        setCheck(null);
        setRefused({ error: `${reply.error} The attempt is listed in Import history.`, issues: reply.issues, total: reply.issueCount ?? reply.issues.length });
      } else setError(reply.error);
    }
    setBusy(null);
  };

  const issues = refused?.issues ?? check?.issues ?? [];
  const issueTotal = refused?.total ?? check?.issueCount ?? 0;
  const label = 'text-xs font-bold text-slate-700';
  return (
    <section className="space-y-4 rounded-2xl border border-brand-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Import questions">
      <div>
        <h3 className="text-base font-extrabold text-eltnoy-navy-800">Import questions from Excel or CSV</h3>
        <p className="text-xs text-slate-500">Up to {IMPORT_MAX_ROWS} questions per file (5 MB). The file is checked first; then every row is imported, or none if any row has a problem. Questions already in your bank are not imported twice.</p>
      </div>

      <div className="rounded-xl bg-slate-50 p-3">
        <p className="text-sm font-bold text-slate-800">1. Get the template</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={busy !== null} onClick={async () => { setBusy('template'); const problem = await downloadTemplate(); setBusy(null); if (problem) setError(problem); }} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 disabled:opacity-50"><Download className="h-4 w-4" aria-hidden="true" />{busy === 'template' ? 'Preparing…' : 'Excel template (.xlsx)'}</button>
          <button type="button" onClick={() => saveFile(templateCsv(), 'eltnoy-question-import-template.csv')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"><Download className="h-4 w-4" aria-hidden="true" />CSV template</button>
        </div>
        <details className="mt-2 text-xs text-slate-600">
          <summary className="cursor-pointer font-semibold text-slate-700">What goes in each column</summary>
          <dl className="mt-2 grid gap-x-3 gap-y-1 sm:grid-cols-[150px_minmax(0,1fr)]">
            {IMPORT_COLUMN_HELP.map(([column, text]) => <React.Fragment key={column}><dt className="font-mono font-semibold text-slate-800">{column}</dt><dd>{text}</dd></React.Fragment>)}
          </dl>
          <p className="mt-2">Excel files are read from the sheet named “Questions”. CSV files must be saved as UTF-8.</p>
        </details>
      </div>

      <div className="rounded-xl bg-slate-50 p-3">
        <p className="text-sm font-bold text-slate-800">2. Choose your file and check it</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input id="qb-import-file" type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(event) => { choose(event.target.files?.[0] ?? null); event.target.value = ''; }} />
          <label htmlFor="qb-import-file" className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"><FileSpreadsheet className="h-4 w-4" aria-hidden="true" />Choose file</label>
          <span className="min-w-0 truncate text-xs text-slate-600">{file ? `${file.name} (${Math.max(1, Math.round(file.size / 1024)).toLocaleString('en-IN')} KB)` : 'No file chosen'}</span>
          <button type="button" disabled={!file || busy !== null} onClick={() => void run('check')} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{busy === 'check' ? 'Checking…' : 'Check file'}</button>
        </div>
      </div>

      {check && (
        <div className="space-y-3" aria-live="polite">
          <p className="text-sm text-slate-800"><span className="font-bold">{check.total.toLocaleString('en-IN')}</span> question{check.total === 1 ? '' : 's'} found · <span className="font-bold text-brand-800">{check.valid.toLocaleString('en-IN')} ready</span>{check.issueCount > 0 && <> · <span className="font-bold text-rose-700">{check.issueCount.toLocaleString('en-IN')} problem{check.issueCount === 1 ? '' : 's'}</span></>}</p>
          {check.preview.length > 0 && (
            <ul className="space-y-1 text-xs text-slate-700">
              {check.preview.map((row) => <li key={row.row} className="truncate rounded-lg bg-slate-50 px-3 py-1.5"><span className="font-semibold">Row {row.row}</span> · {row.subject} · {QUESTION_TYPE_LABEL[row.questionType as keyof typeof QUESTION_TYPE_LABEL] ?? row.questionType} · {DIFFICULTY_LABEL[row.difficulty]} — {row.text}</li>)}
              {check.valid > check.preview.length && <li className="px-3 text-slate-500">and {(check.valid - check.preview.length).toLocaleString('en-IN')} more</li>}
            </ul>
          )}
        </div>
      )}
      {refused && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{refused.error}</p>}
      {issues.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-rose-800">Correct these rows in your file, then check it again. Nothing has been imported.</p>
          <IssueTable issues={issues} total={issueTotal} />
          <button type="button" onClick={() => saveFile(errorReportCsv(issues), 'question-import-problems.csv')} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-800"><Download className="h-4 w-4" aria-hidden="true" />Download problem report (CSV)</button>
        </div>
      )}

      {check && check.issueCount === 0 && check.valid > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
          <p className="text-sm font-bold text-slate-800">3. Import</p>
          <label className="mt-2 flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-700" checked={submit} onChange={(event) => setSubmit(event.target.checked)} />Submit all {check.valid.toLocaleString('en-IN')} for ELTNOY review now (otherwise they are saved as drafts you can edit first)</label>
          <button type="button" disabled={busy !== null} onClick={() => void run('save')} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50"><Upload className="h-4 w-4" aria-hidden="true" />{busy === 'save' ? 'Importing…' : `Import ${check.valid.toLocaleString('en-IN')} question${check.valid === 1 ? '' : 's'}`}</button>
        </div>
      )}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      <div className="flex justify-end"><button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Close</button></div>
    </section>
  );
};

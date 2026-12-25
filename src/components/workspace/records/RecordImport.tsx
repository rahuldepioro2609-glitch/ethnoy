// Upload & Validate: bulk records for one list (POST /api/center/record-lists/:id/import). Template per record type,
// check first (nothing is saved), problems by row with a downloadable report, then import. If some rows have
// problems, only an explicit confirmation imports the valid rows; the skipped rows stay listed in the report.
import React, { useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { IMPORT_MAX_BYTES, importSourceFor } from '../../../utils/questionBankView';
import { RECORD_TYPE_LABEL, recordImportHelp, recordIssueReportCsv, recordTemplateCsv, type RecordImportIssue } from '../../../utils/recordTypes';
import { isEditableList, type RecordListRow } from '../../../utils/recordsView';
import { saveFile } from '../questionBank/importApi';

interface CheckReply { total: number; valid: number; invalidRows: number; issueCount: number; issues: RecordImportIssue[]; preview: Array<{ row: number; name: string; outcome: string }> }
type Reply<T> = { ok: true; data: T } | { ok: false; error: string; issues?: RecordImportIssue[]; issueCount?: number };
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function send<T>(listId: string, params: Record<string, string>, file: File): Promise<Reply<T>> {
  try {
    const source = importSourceFor(file.name)!;
    const query = new URLSearchParams({ ...params, source, fileName: file.name.replace(/[\\/<>:"|?*\u0000-\u001f]/g, '_').slice(0, 120) });
    const response = await fetch(`/api/center/record-lists/${encodeURIComponent(listId)}/import?${query.toString()}`, { method: 'POST', credentials: 'same-origin', body: file, headers: { 'Content-Type': source === 'xlsx' ? XLSX : 'text/csv' } });
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (response.ok) return { ok: true, data: data as T };
    return { ok: false, error: typeof data.error === 'string' ? data.error : `Request failed (${response.status}).`, issues: Array.isArray(data.issues) ? data.issues as RecordImportIssue[] : undefined, issueCount: typeof data.issueCount === 'number' ? data.issueCount : undefined };
  } catch {
    return { ok: false, error: 'The server could not be reached. Check your connection and try again.' };
  }
}

export const RecordImport: React.FC<{ list: RecordListRow | null; onDone: (message: string) => void }> = ({ list, onDone }) => {
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<CheckReply | null>(null);
  const [confirmPartial, setConfirmPartial] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!list) return <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Choose a record list in “Scheme / record” above (or create one) to upload records into it.</p>;
  const editable = isEditableList(list.status);
  const choose = (next: File | null) => {
    setCheck(null); setError(null); setConfirmPartial(false);
    if (next && !importSourceFor(next.name)) { setFile(null); setError('Choose an Excel (.xlsx) or CSV (.csv) file.'); return; }
    if (next && next.size > IMPORT_MAX_BYTES) { setFile(null); setError('The file is larger than 5 MB. Split it into smaller files.'); return; }
    setFile(next);
  };
  const runCheck = async () => {
    if (!file) return;
    setBusy('check'); setError(null); setConfirmPartial(false);
    const reply = await send<CheckReply>(list.id, { mode: 'check' }, file);
    if (reply.ok) setCheck(reply.data); else { setCheck(null); setError(reply.error); }
    setBusy(null);
  };
  const runSave = async (validOnly: boolean) => {
    if (!file) return;
    setBusy('save'); setError(null);
    const reply = await send<{ imported: number; skipped: number }>(list.id, { mode: 'save', validOnly: validOnly ? '1' : '0' }, file);
    setBusy(null);
    if (reply.ok) { setFile(null); setCheck(null); setConfirmPartial(false); onDone(`${reply.data.imported} record${reply.data.imported === 1 ? '' : 's'} imported${reply.data.skipped ? `, ${reply.data.skipped} skipped (see the problem report)` : ''}.`); }
    else setError(reply.error);
  };
  const template = async () => {
    setBusy('template'); setError(null);
    try {
      const response = await fetch(`/api/center/records/import-template?type=${encodeURIComponent(list.record_type)}`, { credentials: 'same-origin' });
      if (!response.ok) throw new Error();
      saveFile(await response.blob(), `eltnoy-${list.record_type.replace(/_/g, '-')}-template.xlsx`);
    } catch { setError('The template could not be downloaded.'); }
    setBusy(null);
  };
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Upload and validate">
      <div>
        <h3 className="text-base font-extrabold text-eltnoy-navy-800">Bulk upload into “{list.title}”</h3>
        <p className="text-xs text-slate-500">{RECORD_TYPE_LABEL[list.record_type]} · {list.session_label}. The file is checked first; nothing is saved until you import. Records with the same Student ID, Application ID or roll number as one already in the list are refused.</p>
      </div>
      {!editable && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">This list is with ELTNOY or published, so records cannot be added. Records can be uploaded while a list is a draft or returned for correction.</p>}
      <div className="rounded-xl bg-slate-50 p-3">
        <p className="text-sm font-bold text-slate-800">1. Template for {RECORD_TYPE_LABEL[list.record_type].toLowerCase()}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={busy !== null} onClick={() => void template()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 disabled:opacity-50"><Download className="h-4 w-4" aria-hidden="true" />Excel template</button>
          <button type="button" onClick={() => saveFile(recordTemplateCsv(list.record_type), `eltnoy-${list.record_type.replace(/_/g, '-')}-template.csv`)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"><Download className="h-4 w-4" aria-hidden="true" />CSV template</button>
        </div>
        <details className="mt-2 text-xs text-slate-600"><summary className="cursor-pointer font-semibold text-slate-700">What goes in each column</summary>
          <dl className="mt-2 grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-[160px_minmax(0,1fr)]">{recordImportHelp(list.record_type).map(([column, text]) => <React.Fragment key={column}><dt className="font-mono font-semibold text-slate-800">{column}</dt><dd>{text}</dd></React.Fragment>)}</dl>
          <p className="mt-2">Excel files are read from the sheet named “Records”. CSV files must be saved as UTF-8. Up to 2,000 records per file.</p>
        </details>
      </div>
      {editable && (
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-sm font-bold text-slate-800">2. Choose the file and check it</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input id="records-import-file" type="file" accept=".xlsx,.csv" className="sr-only" onChange={(event) => { choose(event.target.files?.[0] ?? null); event.target.value = ''; }} />
            <label htmlFor="records-import-file" className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"><FileSpreadsheet className="h-4 w-4" aria-hidden="true" />Choose file</label>
            <span className="min-w-0 truncate text-xs text-slate-600">{file ? file.name : 'No file chosen'}</span>
            <button type="button" disabled={!file || busy !== null} onClick={() => void runCheck()} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{busy === 'check' ? 'Checking…' : 'Check file'}</button>
          </div>
        </div>
      )}
      {check && (
        <div className="space-y-3" aria-live="polite">
          <p className="text-sm text-slate-800"><span className="font-bold">{check.total}</span> record{check.total === 1 ? '' : 's'} found · <span className="font-bold text-brand-800">{check.valid} valid</span>{check.invalidRows > 0 && <> · <span className="font-bold text-rose-700">{check.invalidRows} with problems</span></>}</p>
          {check.issues.length > 0 && (
            <>
              <div className="relative overflow-x-auto rounded-lg border border-rose-200">
                <table className="min-w-full text-left text-xs"><thead className="bg-rose-50 text-rose-900"><tr><th className="px-3 py-2">Row</th><th className="px-3 py-2">Column</th><th className="px-3 py-2">Problem</th></tr></thead>
                  <tbody className="divide-y divide-rose-100">{check.issues.slice(0, 50).map((issue, index) => <tr key={`${issue.row}-${index}`}><td className="px-3 py-1.5 font-semibold">{issue.row}</td><td className="px-3 py-1.5 font-mono">{issue.column || '—'}</td><td className="px-3 py-1.5">{issue.message}</td></tr>)}</tbody></table>
                {check.issueCount > 50 && <p className="bg-rose-50 px-3 py-1.5 text-[11px] text-rose-900">Showing 50 of {check.issueCount} problems; the report has {Math.min(check.issueCount, check.issues.length)}.</p>}
              </div>
              <button type="button" onClick={() => saveFile(recordIssueReportCsv(check.issues), 'records-import-problems.csv')} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-800"><Download className="h-4 w-4" aria-hidden="true" />Download problem report (CSV)</button>
            </>
          )}
          {check.valid > 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
              <p className="text-sm font-bold text-slate-800">3. Import</p>
              {check.invalidRows === 0
                ? <button type="button" disabled={busy !== null} onClick={() => void runSave(false)} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50"><Upload className="h-4 w-4" aria-hidden="true" />{busy === 'save' ? 'Importing…' : `Import ${check.valid} record${check.valid === 1 ? '' : 's'}`}</button>
                : (
                  <div className="mt-2 space-y-2 text-sm">
                    <p className="text-slate-700">Best: correct the {check.invalidRows} row{check.invalidRows === 1 ? '' : 's'} in your file and check it again. Or import only the valid rows now; the others are <span className="font-semibold">not imported</span> and stay in the problem report.</p>
                    <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-700" checked={confirmPartial} onChange={(event) => setConfirmPartial(event.target.checked)} />I understand {check.invalidRows} row{check.invalidRows === 1 ? '' : 's'} will be skipped.</label>
                    <button type="button" disabled={busy !== null || !confirmPartial} onClick={() => void runSave(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50"><Upload className="h-4 w-4" aria-hidden="true" />{busy === 'save' ? 'Importing…' : `Import the ${check.valid} valid record${check.valid === 1 ? '' : 's'} only`}</button>
                  </div>
                )}
            </div>
          )}
        </div>
      )}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
    </section>
  );
};

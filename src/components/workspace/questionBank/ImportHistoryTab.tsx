// Import history (GET /api/center/questions/imports): every saved import and bulk add, including refused
// attempts, with where the imported questions stand now. Refused attempts keep their problem list (row, column
// and problem only) for a downloadable report.
import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiRequest } from '../../../api';
import { indianDateTime } from '../../../utils/applicantsView';
import { errorReportCsv, type ImportIssue } from '../../../utils/questionImport';
import { IMPORT_SOURCE_LABEL, type ImportSource } from '../../../utils/questionBankView';
import { Badge, Empty, ErrorBox, Pager, Skeleton } from '../finance/parts';
import { useWorkspaceResource } from '../useWorkspaceResource';
import { saveFile } from './importApi';

interface ImportRow { id: string; source: ImportSource; file_name: string; status: 'imported' | 'failed'; total_rows: number; imported_rows: number; error_count: number; submitted: boolean; created_at: string; draft: number; in_review: number; approved: number; rejected: number; archived: number }

export const ImportHistoryTab: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [page, setPage] = useState(1);
  const list = useWorkspaceResource<{ imports: ImportRow[]; total: number; page: number; pageSize: number }>(`/api/center/questions/imports${page > 1 ? `?page=${page}` : ''}`);
  const [message, setMessage] = useState<string | null>(null);
  const [first, setFirst] = useState(true);
  useEffect(() => { if (first) { setFirst(false); return; } list.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const report = async (row: ImportRow) => {
    setMessage(null);
    try {
      const detail = await apiRequest<{ import: { errors_json: ImportIssue[] } }>(`/api/center/questions/imports/${encodeURIComponent(row.id)}`);
      saveFile(errorReportCsv(detail.import.errors_json), `question-import-problems-${row.created_at.slice(0, 10)}.csv`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The report could not be downloaded.');
    }
  };

  if (list.state.status === 'loading') return <Skeleton rows={4} label="Loading import history" />;
  if (list.state.status === 'error') return <ErrorBox message={list.state.message} onRetry={list.reload} />;
  const data = list.state.data;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label="Import history">
      <p className="border-b border-slate-100 p-4 text-xs text-slate-500">Every import and bulk add, including refused attempts. A refused attempt imported nothing; its problem report lists rows and columns only (the first 200 problems).</p>
      {message && <p role="alert" className="m-4 rounded-lg bg-rose-50 p-2 text-sm text-rose-900">{message}</p>}
      {data.imports.length === 0 ? <div className="p-4"><Empty>No imports yet. Use Bulk add or Import Excel / CSV to add many questions at once.</Empty></div> : (
        <div className="relative overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-4 py-2">When</th><th className="px-4 py-2">Source</th><th className="px-4 py-2">Result</th><th className="px-4 py-2">Questions now</th><th className="px-4 py-2"><span className="sr-only">Report</span></th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.imports.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-600">{indianDateTime(row.created_at)}</td>
                  <td className="px-4 py-2"><p className="font-semibold text-slate-800">{IMPORT_SOURCE_LABEL[row.source] ?? row.source}</p>{row.file_name && <p className="max-w-[220px] truncate text-xs text-slate-500" title={row.file_name}>{row.file_name}</p>}</td>
                  <td className="px-4 py-2">{row.status === 'imported'
                    ? <><Badge tone="green">Imported</Badge><p className="mt-0.5 text-xs text-slate-600">{row.imported_rows} question{row.imported_rows === 1 ? '' : 's'}{row.submitted ? ', submitted for review' : ', as drafts'}</p></>
                    : <><Badge tone="red">Refused</Badge><p className="mt-0.5 text-xs text-slate-600">{row.error_count} problem{row.error_count === 1 ? '' : 's'} in {row.total_rows} row{row.total_rows === 1 ? '' : 's'}; nothing imported</p></>}
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-600">{row.status === 'imported' ? [['draft', 'Draft'], ['in_review', 'In review'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['archived', 'Archived']].filter(([key]) => row[key as keyof ImportRow]).map(([key, text]) => `${row[key as keyof ImportRow]} ${text.toLowerCase()}`).join(' · ') || '—' : '—'}</td>
                  <td className="px-4 py-2 text-right">{row.status === 'failed' && <button type="button" onClick={() => void report(row)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-slate-700"><Download className="h-3.5 w-3.5" aria-hidden="true" />Problem report</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="p-3"><Pager page={data.page} pageSize={data.pageSize} total={data.total} noun="imports" onPage={setPage} /></div>
    </section>
  );
};

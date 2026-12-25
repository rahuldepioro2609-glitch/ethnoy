// Results & Records table (GET /api/center/records): server search and filters, paging, selection for removal,
// row actions (view, edit, remove) and a details panel. Records change only while their list is a draft or returned.
import React, { useEffect, useState } from 'react';
import { Eye, Pencil, Search, X } from 'lucide-react';
import { ApiError } from '../../../api';
import { OUTCOME_LABEL, RECORD_FIELD_LABEL, RECORD_TYPE_LABEL, outcomeTone, type Outcome } from '../../../utils/recordTypes';
import { LIST_STATUS_LABEL, LIST_STATUS_TONE, formatAmount, headlineValue, isEditableList, recordSearchPath, typeFields, type RecordFilters, type RecordRow } from '../../../utils/recordsView';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from '../finance/parts';
import { sendWorkspaceWrite, useWorkspaceResource } from '../useWorkspaceResource';

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');

const Details: React.FC<{ row: RecordRow; onClose: () => void; onEdit?: () => void }> = ({ row, onClose, onEdit }) => {
  useEffect(() => { const key = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, [onClose]);
  const type = row.record_type!;
  const value = (field: string): string => {
    const map: Record<string, unknown> = { rollNumber: row.roll_number, marks: row.marks, maxMarks: row.max_marks, score: row.score, grade: row.grade, selectionPriority: row.selection_priority, selectionCategory: row.selection_category, amount: row.amount, awardTitle: row.award_title, position: row.position, certificateNumber: row.certificate_number, organization: row.organization, resultDate: row.result_date };
    const v = map[field];
    if (v === null || v === undefined || v === '') return '—';
    return field === 'amount' ? formatAmount(String(v)) : field === 'resultDate' ? new Date(`${v}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC' }) : ['marks', 'maxMarks', 'score'].includes(field) ? String(Number(v)) : String(v);
  };
  const Row: React.FC<{ term: string; children: React.ReactNode }> = ({ term, children }) => <div className="grid grid-cols-[150px_minmax(0,1fr)] gap-2 py-1 text-sm"><dt className="text-slate-500">{term}</dt><dd className="break-words font-semibold text-slate-900">{children}</dd></div>;
  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="record-details-title">
      <button type="button" aria-label="Close record details" className="absolute inset-0 cursor-default bg-slate-900/30" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <h2 id="record-details-title" className="text-lg font-extrabold text-eltnoy-navy-800">{row.record_code}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </header>
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          <div className="flex flex-wrap gap-2"><Badge tone={outcomeTone(row.outcome)}>{OUTCOME_LABEL[row.outcome as Outcome] ?? row.outcome}</Badge>{row.list_status && <Badge tone={LIST_STATUS_TONE[row.list_status]}>{LIST_STATUS_LABEL[row.list_status]}</Badge>}</div>
          <dl className="rounded-xl bg-slate-50 p-3">
            <Row term="Candidate">{row.candidate_name}</Row>
            <Row term="Record type">{RECORD_TYPE_LABEL[type]}</Row>
            <Row term="Scheme / list">{row.list_title} · {row.session_label}</Row>
            <Row term="Student ID">{row.student_id || '—'}</Row>
            <Row term="Application ID">{row.application_id || '—'}</Row>
            <Row term="Department">{row.department || '—'}</Row>
            <Row term="Category">{row.category || '—'}</Row>
            {typeFields(type).map((field) => <Row key={field} term={RECORD_FIELD_LABEL[field]}>{value(field)}</Row>)}
            {row.percentage !== null && <Row term="Percentage">{Number(row.percentage)}%</Row>}
            <Row term="Remarks">{row.remarks || '—'}</Row>
          </dl>
          {onEdit && <button type="button" onClick={onEdit} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Edit record</button>}
        </div>
      </aside>
    </div>
  );
};

export const RecordsTable: React.FC<{ filters: RecordFilters; onFilters: (patch: Partial<RecordFilters>) => void; refreshKey: number; onEdit: (row: RecordRow) => void; onChanged: (message: string) => void; options: { categories: string[]; departments: string[] } }> = ({ filters, onFilters, refreshKey, onEdit, onChanged, options }) => {
  const list = useWorkspaceResource<{ records: RecordRow[]; total: number; page: number; pageSize: number }>(recordSearchPath(filters));
  const [searchText, setSearchText] = useState(filters.search);
  const [selected, setSelected] = useState<Map<string, string>>(new Map());
  const [open, setOpen] = useState<RecordRow | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { list.reload(); setSelected(new Map()); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const timer = window.setTimeout(() => { if (filters.search !== searchText.trim()) onFilters({ search: searchText.trim(), page: 1 }); }, 350); return () => window.clearTimeout(timer); }, [searchText, filters.search, onFilters]);
  const data = list.state.status === 'success' ? list.state.data : null;
  const lists = new Set(selected.values());

  const remove = async () => {
    const listId = [...lists][0];
    setBusy(true); setMessage(null);
    try {
      const result = await sendWorkspaceWrite<{ removed: number }>(`/api/center/record-lists/${encodeURIComponent(listId)}/records/remove`, 'POST', { recordIds: [...selected.keys()] });
      setSelected(new Map()); setConfirm(false); list.reload();
      onChanged(`${result.removed} record${result.removed === 1 ? '' : 's'} removed.`);
    } catch (error) { setMessage({ ok: false, text: errorText(error) }); } finally { setBusy(false); }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="grid grid-cols-1 gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
        <div>
          <label htmlFor="records-search" className="text-xs font-bold text-slate-700">Search</label>
          <div className="relative mt-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input id="records-search" type="search" maxLength={100} className={`${selectClass} pl-9`} value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Name, Student ID, Application ID or REC- ID" /></div>
        </div>
        <label className="text-xs font-bold text-slate-700">Category<select className={`${selectClass} mt-1`} value={filters.category} onChange={(event) => onFilters({ category: event.target.value, page: 1 })}><option value="">All categories</option>{options.categories.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Result / status<select className={`${selectClass} mt-1`} value={filters.outcome} onChange={(event) => onFilters({ outcome: event.target.value, page: 1 })}><option value="all">All outcomes</option><option value="positive">Selected / eligible / passed</option><option value="negative">Not selected / not eligible / failed</option><option value="pending">Pending verification</option>{Object.entries(OUTCOME_LABEL).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Department<select className={`${selectClass} mt-1`} value={filters.department} onChange={(event) => onFilters({ department: event.target.value, page: 1 })}><option value="">All departments</option>{options.departments.map((item) => <option key={item}>{item}</option>)}</select></label>
      </div>
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-emerald-50/60 px-4 py-2 text-sm">
          <span className="font-semibold">{selected.size} selected</span>
          {lists.size > 1 ? <span className="text-xs text-slate-600">Select records of one list at a time to remove them.</span> : confirm
            ? <span role="alertdialog" aria-label="Confirm removal" className="flex items-center gap-2 text-xs">Remove {selected.size} record{selected.size === 1 ? '' : 's'}?<button type="button" disabled={busy} onClick={() => void remove()} className="rounded bg-rose-700 px-2 py-1 font-bold text-white">Remove</button><button type="button" onClick={() => setConfirm(false)} className="underline">Cancel</button></span>
            : <button type="button" onClick={() => setConfirm(true)} className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700">Remove</button>}
          <button type="button" onClick={() => { setSelected(new Map()); setConfirm(false); }} className="text-xs font-bold text-slate-600 underline">Clear</button>
        </div>
      )}
      {message && <p role="alert" className="mx-4 mt-3 rounded-lg bg-rose-50 p-2 text-sm text-rose-900">{message.text}</p>}
      {list.state.status === 'loading' && !data && <div className="p-4"><Skeleton rows={6} label="Loading records" /></div>}
      {list.state.status === 'error' && <div className="p-4"><ErrorBox message={`Records could not be loaded: ${list.state.message}`} onRetry={list.reload} /></div>}
      {data && data.records.length === 0 && <div className="p-4"><Empty>{filters.search || filters.listId || filters.category || filters.outcome !== 'all' || filters.department ? 'No records match these filters.' : 'No records yet. Create a list, then add records one by one or upload a file.'}</Empty></div>}
      {data && data.records.length > 0 && (
        <div className="relative overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <caption className="sr-only">Records</caption>
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="w-8 px-3 py-2"><span className="sr-only">Select</span></th><th className="px-3 py-2">#</th><th className="px-3 py-2">Record / ID</th><th className="px-3 py-2">Candidate</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Marks / value</th><th className="px-3 py-2">Result</th><th className="px-3 py-2">List status</th><th className="px-3 py-2 text-right">Actions</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.records.map((row, index) => {
                const editable = row.list_status ? isEditableList(row.list_status) : false;
                return (
                  <tr key={row.id}>
                    <td className="px-3 py-2">{editable && <input type="checkbox" aria-label={`Select ${row.record_code}`} className="h-4 w-4 accent-brand-700" checked={selected.has(row.id)} onChange={(event) => { const next = new Map(selected); if (event.target.checked) next.set(row.id, row.list_id); else next.delete(row.id); setSelected(next); setConfirm(false); }} />}</td>
                    <td className="px-3 py-2 text-xs text-slate-500">{(data.page - 1) * data.pageSize + index + 1}</td>
                    <td className="whitespace-nowrap px-3 py-2"><p className="font-mono text-xs font-bold text-slate-800">{row.application_id || row.student_id || row.record_code}</p><p className="text-[11px] text-slate-500">{RECORD_TYPE_LABEL[row.record_type!]} · {row.session_label}</p></td>
                    <td className="max-w-[220px] px-3 py-2"><p className="truncate font-semibold">{row.candidate_name}</p><p className="truncate text-[11px] text-slate-500">{row.list_title}</p></td>
                    <td className="px-3 py-2 text-xs">{row.category || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">{headlineValue(row.record_type!, row)}</td>
                    <td className="px-3 py-2"><Badge tone={outcomeTone(row.outcome)}>{OUTCOME_LABEL[row.outcome as Outcome] ?? row.outcome}</Badge></td>
                    <td className="px-3 py-2">{row.list_status && <Badge tone={LIST_STATUS_TONE[row.list_status]}>{LIST_STATUS_LABEL[row.list_status]}</Badge>}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      <button type="button" aria-label={`View ${row.record_code}`} onClick={() => setOpen(row)} className="rounded p-1 text-slate-600 hover:bg-slate-100"><Eye className="h-4 w-4" /></button>
                      {editable && <button type="button" aria-label={`Edit ${row.record_code}`} onClick={() => onEdit(row)} className="rounded p-1 text-slate-600 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <Pager page={data.page} pageSize={data.pageSize} total={data.total} noun="records" onPage={(page) => onFilters({ page })} />
          <label className="text-xs text-slate-600">Rows per page <select className={`${selectClass} ml-1 inline-block w-auto py-1`} value={filters.pageSize} onChange={(event) => onFilters({ pageSize: Number(event.target.value), page: 1 })}>{[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
        </div>
      )}
      {open && <Details row={open} onClose={() => setOpen(null)} onEdit={open.list_status && isEditableList(open.list_status) ? () => { const row = open; setOpen(null); onEdit(row); } : undefined} />}
    </div>
  );
};

// Results & Records tabs that work on lists: Merit Lists (order by a chosen criterion; ties stay unresolved, ML-1 /
// ML-2), Review & Approval (submit to ELTNOY, withdraw, see returns), Published Records (view, print, export) and
// History & Reports. Approval and publication are ELTNOY's (D-02); nothing here can approve or publish.
import React, { useCallback, useEffect, useState } from 'react';
import { Download, Printer, Send, Undo2 } from 'lucide-react';
import { ApiError, apiRequest } from '../../../api';
import { indianDateTime } from '../../../utils/applicantsView';
import { MERIT_CRITERION_LABEL, OUTCOME_LABEL, RECORD_TYPE_LABEL, meritCriteriaFor, outcomeTone, positionLabel, type MeritCriterion, type Outcome } from '../../../utils/recordTypes';
import { EVENT_LABEL, LIST_STATUS_LABEL, LIST_STATUS_TONE, formatAmount, headlineValue, isEditableList, type RecordListRow, type RecordRow } from '../../../utils/recordsView';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from '../finance/parts';
import { sendWorkspaceWrite, useWorkspaceResource } from '../useWorkspaceResource';
import { saveFile } from '../questionBank/importApi';

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');
interface MeritSummary { id: string; version: number; criterion: MeritCriterion; category_filter: string; list_version: number; ranked_count: number; tie_groups: number; unranked_count: number; created_at: string }
interface MeritEntryRow { id: string; name: string; value: number; from: number; to: number; tie: boolean; studentId: string; applicationId: string; category: string }
interface ListDetail { list: RecordListRow; merits: MeritSummary[]; events: Array<{ id: string; action: string; actor_role: string; from_status: string; to_status: string; record_count: number; detail: string; created_at: string }> }

const useListDetail = (listId: string | null, refreshKey: number) => {
  const [state, setState] = useState<{ status: 'idle' | 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: ListDetail }>({ status: 'idle' });
  const load = useCallback(async () => {
    if (!listId) { setState({ status: 'idle' }); return; }
    setState({ status: 'loading' });
    try { setState({ status: 'ready', data: await apiRequest<ListDetail>(`/api/center/record-lists/${encodeURIComponent(listId)}`) }); } catch (error) { setState({ status: 'error', message: errorText(error) }); }
  }, [listId]);
  useEffect(() => { void load(); }, [load, refreshKey]);
  return { state, load };
};
const NoList: React.FC<{ what: string }> = ({ what }) => <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Choose a record list in “Scheme / record” above to {what}.</p>;

export const MeritTab: React.FC<{ listId: string | null; refreshKey: number; onChanged: (message: string) => void }> = ({ listId, refreshKey, onChanged }) => {
  const detail = useListDetail(listId, refreshKey);
  const [criterion, setCriterion] = useState<MeritCriterion | ''>('');
  const [category, setCategory] = useState('');
  const [view, setView] = useState<{ merit: MeritSummary & { entries_json: MeritEntryRow[]; unranked_json: string[] } } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { setView(null); setCriterion(''); setMessage(null); }, [listId]);
  if (!listId) return <NoList what="build its merit order" />;
  const st = detail.state;
  if (st.status === 'error') return <ErrorBox message={st.message} onRetry={() => void detail.load()} />;
  if (st.status !== 'ready') return <Skeleton rows={3} label="Loading the list" />;
  const { list, merits } = st.data;
  const criteria = meritCriteriaFor(list.record_type);
  const editable = isEditableList(list.status);
  const open = async (id: string) => { try { setView(await apiRequest(`/api/center/record-lists/${encodeURIComponent(list.id)}/merit/${encodeURIComponent(id)}`)); } catch (error) { setMessage({ ok: false, text: errorText(error) }); } };
  const generate = async () => {
    if (!criterion) return;
    setBusy(true); setMessage(null);
    try {
      const result = await sendWorkspaceWrite<{ merit: MeritSummary }>(`/api/center/record-lists/${encodeURIComponent(list.id)}/merit`, 'POST', { criterion, category, expectedVersion: list.version });
      await detail.load(); await open(result.merit.id);
      onChanged(`Merit order version ${result.merit.version} generated: ${result.merit.ranked_count} ranked${result.merit.tie_groups ? `, ${result.merit.tie_groups} tie group${result.merit.tie_groups === 1 ? '' : 's'} left unresolved` : ''}.`);
    } catch (error) { setMessage({ ok: false, text: errorText(error) }); } finally { setBusy(false); }
  };
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Merit lists">
      <div>
        <h3 className="text-base font-extrabold text-eltnoy-navy-800">Merit order for “{list.title}”</h3>
        <p className="text-xs text-slate-500">Order the records by one value they hold. Equal values stay a tie group (for example “2–3 (tie)”): tie-break and rank numbering rules are not decided yet, so none is applied. Records without the value are listed as not ranked.</p>
      </div>
      {criteria.length === 0 ? <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{RECORD_TYPE_LABEL[list.record_type]} records hold no marks, score or priority, so they are not ranked.</p> : editable ? (
        <div className="flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3">
          <label className="text-xs font-bold text-slate-700">Order by<select className={`${selectClass} mt-1`} value={criterion} onChange={(event) => setCriterion(event.target.value as MeritCriterion)}><option value="">Choose a criterion</option>{criteria.map((item) => <option key={item} value={item}>{MERIT_CRITERION_LABEL[item]}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-700">Category (optional)<input className={`${selectClass} mt-1 w-40`} maxLength={40} value={category} onChange={(event) => setCategory(event.target.value)} placeholder="All categories" /></label>
          <button type="button" disabled={busy || !criterion} onClick={() => void generate()} className="rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Working…' : 'Generate merit order'}</button>
        </div>
      ) : <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">The list is {LIST_STATUS_LABEL[list.status].toLowerCase()}; merit orders can be generated while it is a draft or returned.</p>}
      {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}
      {merits.length > 0 && (
        <ul className="space-y-1.5" aria-label="Merit order versions">
          {merits.map((merit) => (
            <li key={merit.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <span><span className="font-semibold">Version {merit.version}</span> · {MERIT_CRITERION_LABEL[merit.criterion]}{merit.category_filter ? ` · ${merit.category_filter}` : ''} · {merit.ranked_count} ranked{merit.tie_groups ? `, ${merit.tie_groups} tie group${merit.tie_groups === 1 ? '' : 's'}` : ''}{merit.unranked_count ? `, ${merit.unranked_count} not ranked` : ''}
                {merit.list_version !== list.version && <span className="ml-1 text-xs text-amber-800">(records changed since)</span>}
                {list.submitted_merit_id === merit.id && <span className="ml-1"><Badge tone="blue">Submitted</Badge></span>}</span>
              <button type="button" onClick={() => void open(merit.id)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-700">View</button>
            </li>
          ))}
        </ul>
      )}
      {view && (
        <div className="relative overflow-x-auto rounded-xl border border-slate-200" aria-label={`Merit order version ${view.merit.version}`}>
          <table className="min-w-full text-left text-sm">
            <caption className="px-3 py-2 text-left text-xs font-bold text-slate-600">Version {view.merit.version} · {MERIT_CRITERION_LABEL[view.merit.criterion]}</caption>
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">Position</th><th className="px-3 py-2">Candidate</th><th className="px-3 py-2">ID</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Value</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{view.merit.entries_json.map((entry) => <tr key={entry.id} className={entry.tie ? 'bg-amber-50/60' : ''}><td className="whitespace-nowrap px-3 py-1.5 font-bold">{positionLabel(entry)}</td><td className="px-3 py-1.5">{entry.name}</td><td className="px-3 py-1.5 font-mono text-xs">{entry.applicationId || entry.studentId || '—'}</td><td className="px-3 py-1.5 text-xs">{entry.category || '—'}</td><td className="px-3 py-1.5">{entry.value}</td></tr>)}</tbody>
          </table>
          {view.merit.unranked_json.length > 0 && <p className="px-3 py-2 text-xs text-slate-600">{view.merit.unranked_json.length} record{view.merit.unranked_json.length === 1 ? '' : 's'} have no value for this criterion and are not ranked.</p>}
        </div>
      )}
    </section>
  );
};

export const ReviewTab: React.FC<{ listId: string | null; refreshKey: number; onChanged: (message: string) => void }> = ({ listId, refreshKey, onChanged }) => {
  const detail = useListDetail(listId, refreshKey);
  const [meritId, setMeritId] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setMeritId(''); setConfirm(false); setError(null); }, [listId]);
  if (!listId) return <NoList what="submit it for ELTNOY review" />;
  const st = detail.state;
  if (st.status === 'error') return <ErrorBox message={st.message} onRetry={() => void detail.load()} />;
  if (st.status !== 'ready') return <Skeleton rows={3} label="Loading the list" />;
  const { list, merits, events } = st.data;
  const fresh = merits.filter((merit) => merit.list_version === list.version);
  const act = async (status: 'submitted' | 'draft') => {
    setBusy(true); setError(null);
    try {
      await sendWorkspaceWrite(`/api/center/record-lists/${encodeURIComponent(list.id)}/status`, 'POST', { status, expectedVersion: list.version, ...(status === 'submitted' && meritId ? { meritId } : {}) });
      setConfirm(false); await detail.load();
      onChanged(status === 'submitted' ? 'List submitted for ELTNOY review.' : 'List withdrawn from review; it is a draft again.');
    } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); }
  };
  const steps: Array<[string, boolean]> = [['Records added', list.record_count > 0], ['Submitted to ELTNOY', ['submitted', 'approved', 'published'].includes(list.status)], ['Approved by ELTNOY', ['approved', 'published'].includes(list.status)], ['Published by ELTNOY', list.status === 'published']];
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Review and approval">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="text-base font-extrabold text-eltnoy-navy-800">{list.title}</h3><p className="text-xs text-slate-500">{RECORD_TYPE_LABEL[list.record_type]} · {list.session_label} · {list.record_count} record{list.record_count === 1 ? '' : 's'} · {list.list_code}</p></div>
        <Badge tone={LIST_STATUS_TONE[list.status]}>{LIST_STATUS_LABEL[list.status]}</Badge>
      </div>
      <ol className="flex flex-wrap gap-2 text-xs">{steps.map(([text, done], index) => <li key={text} className={`rounded-full px-3 py-1 font-semibold ${done ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-600'}`}>{index + 1}. {text}{done ? ' ✓' : ''}</li>)}</ol>
      {list.status === 'returned' && list.return_reason && <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"><span className="font-bold">ELTNOY’s reason for returning it:</span> {list.return_reason.replace(/[.\s]+$/, '')}. Correct the records and submit again.</p>}
      {isEditableList(list.status) && (
        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-sm">
          <p className="font-bold text-slate-800">Submit to ELTNOY for review</p>
          <p className="text-xs text-slate-600">ELTNOY reviews the records, then approves and publishes the list or returns it with a reason. Records cannot change while it is with ELTNOY.</p>
          {fresh.length > 0 && <label className="block text-xs font-bold text-slate-700">Include a merit order (optional)<select className={`${selectClass} mt-1 max-w-md`} value={meritId} onChange={(event) => setMeritId(event.target.value)}><option value="">No merit order</option>{fresh.map((merit) => <option key={merit.id} value={merit.id}>Version {merit.version} · {MERIT_CRITERION_LABEL[merit.criterion]}{merit.category_filter ? ` · ${merit.category_filter}` : ''}</option>)}</select></label>}
          {merits.length > fresh.length && <p className="text-[11px] text-amber-800">Older merit orders were made before the last change to the records and cannot be submitted; generate a new one in Merit Lists.</p>}
          {confirm
            ? <div role="alertdialog" aria-label="Confirm submission" className="flex flex-wrap items-center gap-2 text-xs">Submit {list.record_count} record{list.record_count === 1 ? '' : 's'}{meritId ? ' with the merit order' : ''}?<button type="button" disabled={busy} onClick={() => void act('submitted')} className="rounded bg-eltnoy-navy-800 px-2 py-1 font-bold text-white">Submit</button><button type="button" onClick={() => setConfirm(false)} className="underline">Cancel</button></div>
            : <button type="button" disabled={list.record_count === 0} onClick={() => setConfirm(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" aria-hidden="true" />Submit for ELTNOY review</button>}
        </div>
      )}
      {list.status === 'submitted' && <button type="button" disabled={busy} onClick={() => void act('draft')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700"><Undo2 className="h-4 w-4" aria-hidden="true" />Withdraw from review</button>}
      {list.status === 'approved' && <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">ELTNOY has approved this list. Publication is done by ELTNOY.</p>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      <section aria-label="List history"><h4 className="text-sm font-extrabold text-eltnoy-navy-800">History</h4>
        {events.length === 0 ? <p className="mt-1 text-xs text-slate-500">Nothing recorded yet.</p> : <ol className="mt-2 space-y-1.5">{events.map((event) => <li key={event.id} className="rounded-lg border border-slate-200 px-3 py-2 text-sm"><div className="flex flex-wrap justify-between gap-2"><span className="font-semibold">{EVENT_LABEL[event.action] ?? event.action}{event.record_count ? ` · ${event.record_count}` : ''}</span><span className="text-xs text-slate-500">{event.actor_role === 'eltnoy' ? 'ELTNOY' : 'Your organisation'} · {indianDateTime(event.created_at)}</span></div>{event.detail && <p className="mt-0.5 text-xs text-slate-600">{event.detail}</p>}</li>)}</ol>}
      </section>
    </section>
  );
};

export const PublishedTab: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [page, setPage] = useState(1);
  const lists = useWorkspaceResource<{ lists: RecordListRow[]; total: number; page: number; pageSize: number }>(`/api/center/record-lists?status=published${page > 1 ? `&page=${page}` : ''}`);
  const [open, setOpen] = useState<{ list: RecordListRow; records: RecordRow[] } | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { lists.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const view = async (list: RecordListRow) => { setError(null); try { setOpen(await apiRequest(`/api/center/record-lists/${encodeURIComponent(list.id)}/records`)); } catch (caught) { setError(errorText(caught)); } };
  const exportCsv = async (list: RecordListRow) => {
    setError(null);
    try { const response = await fetch(`/api/center/record-lists/${encodeURIComponent(list.id)}/export`, { credentials: 'same-origin' }); if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? 'The export failed.'); saveFile(await response.blob(), `${list.list_code}.csv`); } catch (caught) { setError(errorText(caught)); }
  };
  if (open) {
    const term = search.trim().toLowerCase();
    const rows = term ? open.records.filter((row) => [row.candidate_name, row.student_id, row.application_id, row.roll_number].some((value) => value.toLowerCase().includes(term))) : open.records;
    return (
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm print:border-0 print:shadow-none" aria-label="Published list">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <button type="button" onClick={() => setOpen(null)} className="text-sm font-bold text-slate-600">← Published records</button>
          <div className="flex gap-2"><button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700"><Printer className="h-4 w-4" aria-hidden="true" />Print</button><button type="button" onClick={() => void exportCsv(open.list)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700"><Download className="h-4 w-4" aria-hidden="true" />Export CSV</button></div>
        </div>
        <div><h3 className="text-lg font-extrabold text-eltnoy-navy-800">{open.list.title}</h3><p className="text-xs text-slate-500">{RECORD_TYPE_LABEL[open.list.record_type]} · {open.list.session_label} · published by ELTNOY {open.list.published_at ? indianDateTime(open.list.published_at) : ''} · {open.records.length} records · {open.list.list_code}</p></div>
        <input type="search" className={`${selectClass} max-w-sm print:hidden`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search this list" aria-label="Search this list" />
        <div className="relative overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">#</th><th className="px-3 py-2">Candidate</th><th className="px-3 py-2">ID</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Value</th><th className="px-3 py-2">Result</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{rows.map((row, index) => <tr key={row.id}><td className="px-3 py-1.5 text-xs">{index + 1}</td><td className="px-3 py-1.5 font-semibold">{row.candidate_name}</td><td className="px-3 py-1.5 font-mono text-xs">{row.application_id || row.student_id || row.roll_number || row.record_code}</td><td className="px-3 py-1.5 text-xs">{row.category || '—'}</td><td className="px-3 py-1.5 text-xs">{headlineValue(open.list.record_type, row)}</td><td className="px-3 py-1.5"><Badge tone={outcomeTone(row.outcome)}>{OUTCOME_LABEL[row.outcome as Outcome] ?? row.outcome}</Badge></td></tr>)}</tbody></table></div>
        <p className="text-[11px] text-slate-500 print:hidden">Visible to your organisation and ELTNOY only. Records are not shown on any public page.</p>
      </section>
    );
  }
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Published records">
      <p className="text-xs text-slate-500">Lists ELTNOY has approved and published. Only published lists appear here; they are visible to your institute and ELTNOY, not on any public page.</p>
      {error && <p role="alert" className="mt-2 rounded-lg bg-rose-50 p-2 text-sm text-rose-900">{error}</p>}
      <div className="mt-3">
        {lists.state.status === 'loading' && <Skeleton rows={3} label="Loading published records" />}
        {lists.state.status === 'error' && <ErrorBox message={lists.state.message} onRetry={lists.reload} />}
        {lists.state.status === 'success' && (lists.state.data.lists.length === 0 ? <Empty>No published lists yet.</Empty> : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">{lists.state.data.lists.map((list) => <li key={list.id} className="rounded-xl border border-slate-200 p-3"><p className="font-extrabold text-slate-900">{list.title}</p><p className="text-xs text-slate-500">{RECORD_TYPE_LABEL[list.record_type]} · {list.session_label} · {list.record_count} records · published {list.published_at ? indianDateTime(list.published_at) : ''}</p><div className="mt-2 flex gap-2"><button type="button" onClick={() => void view(list)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-700">View</button><button type="button" onClick={() => void exportCsv(list)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-700">Export CSV</button></div></li>)}</ul>
        ))}
        {lists.state.status === 'success' && lists.state.data.total > lists.state.data.pageSize && <div className="mt-3"><Pager page={lists.state.data.page} pageSize={lists.state.data.pageSize} total={lists.state.data.total} noun="lists" onPage={setPage} /></div>}
      </div>
    </section>
  );
};

interface Reports { byType: Array<{ record_type: keyof typeof RECORD_TYPE_LABEL; total: number; positive: number; negative: number; pending: number; amount: string }>; bySession: Array<{ session_label: string; total: number; positive: number }>; byDepartment: Array<{ department: string; total: number; positive: number }>; merit: { snapshots: number; lists: number }; lists: Record<string, number> }
export const HistoryReportsTab: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [page, setPage] = useState(1);
  const history = useWorkspaceResource<{ events: Array<{ id: string; action: string; actor_role: string; record_count: number; detail: string; created_at: string; list_title: string; record_type: keyof typeof RECORD_TYPE_LABEL }>; total: number; page: number; pageSize: number }>(`/api/center/records/history${page > 1 ? `?page=${page}` : ''}`);
  const reports = useWorkspaceResource<Reports>('/api/center/records/reports');
  useEffect(() => { history.reload(); reports.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const table = (head: string[], rows: React.ReactNode[][]) => (
    <div className="relative overflow-x-auto rounded-xl border border-slate-200"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{head.map((cell) => <th key={cell} className="px-3 py-2">{cell}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row, index) => <tr key={index}>{row.map((cell, i) => <td key={i} className="px-3 py-1.5">{cell}</td>)}</tr>)}</tbody></table></div>
  );
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Reports">
        <h3 className="text-base font-extrabold text-eltnoy-navy-800">Reports</h3>
        {reports.state.status === 'loading' && <Skeleton rows={3} label="Loading reports" />}
        {reports.state.status === 'error' && <ErrorBox message={reports.state.message} onRetry={reports.reload} />}
        {reports.state.status === 'success' && (() => {
          const r = reports.state.data;
          if (r.byType.length === 0) return <Empty>No records yet, so there is nothing to report.</Empty>;
          return (
            <>
              <p className="text-sm text-slate-700">Lists: {r.lists.draft ?? 0} draft, {r.lists.returned ?? 0} returned, <span className="font-semibold">{r.lists.submitted ?? 0} awaiting ELTNOY review</span>, {r.lists.approved ?? 0} approved, {r.lists.published ?? 0} published · Merit orders: {r.merit.snapshots} in {r.merit.lists} list{r.merit.lists === 1 ? '' : 's'}</p>
              <h4 className="text-sm font-bold text-slate-800">By record type</h4>
              {table(['Type', 'Records', 'Selected / eligible', 'Not selected', 'Pending', 'Amount (selected)'], r.byType.map((row) => [RECORD_TYPE_LABEL[row.record_type], row.total, row.positive, row.negative, row.pending, Number(row.amount) ? formatAmount(row.amount) : '—']))}
              <h4 className="text-sm font-bold text-slate-800">By session</h4>
              {table(['Session', 'Records', 'Selected / eligible'], r.bySession.map((row) => [row.session_label, row.total, row.positive]))}
              <h4 className="text-sm font-bold text-slate-800">By department</h4>
              {table(['Department', 'Records', 'Selected / eligible'], r.byDepartment.map((row) => [row.department, row.total, row.positive]))}
            </>
          );
        })()}
      </section>
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="History">
        <h3 className="text-base font-extrabold text-eltnoy-navy-800">History</h3>
        <p className="text-xs text-slate-500">Drafts, imports, merit orders, submissions, ELTNOY decisions, publications and exports. Every action is also in ELTNOY’s audit trail.</p>
        {history.state.status === 'loading' && <Skeleton rows={4} label="Loading history" />}
        {history.state.status === 'error' && <ErrorBox message={history.state.message} onRetry={history.reload} />}
        {history.state.status === 'success' && (history.state.data.events.length === 0 ? <Empty>Nothing recorded yet.</Empty> : (
          <>
            <ol className="space-y-1.5">{history.state.data.events.map((event) => <li key={event.id} className="rounded-lg border border-slate-200 px-3 py-2 text-sm"><div className="flex flex-wrap justify-between gap-2"><span className="font-semibold">{EVENT_LABEL[event.action] ?? event.action}{event.record_count ? ` · ${event.record_count}` : ''}</span><span className="text-xs text-slate-500">{event.actor_role === 'eltnoy' ? 'ELTNOY' : 'Your organisation'} · {indianDateTime(event.created_at)}</span></div><p className="text-xs text-slate-600">{event.list_title} · {RECORD_TYPE_LABEL[event.record_type]}{event.detail ? ` · ${event.detail}` : ''}</p></li>)}</ol>
            <Pager page={history.state.data.page} pageSize={history.state.data.pageSize} total={history.state.data.total} noun="entries" onPage={setPage} />
          </>
        ))}
      </section>
    </div>
  );
};

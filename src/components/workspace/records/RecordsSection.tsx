// Institute Workspace → Results & Merit List, upgraded to a universal Results & Records module: scholarship,
// selection, competition, admission, examination, academic, award, scheme-beneficiary, placement and other official
// records. Real counts only. D-02: the Institute prepares and submits record lists; ELTNOY approves, returns or
// publishes them. The earlier examination results keep their own flow below ("Earlier examination results").
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, Clock3, FilePlus2, FileText, Hourglass, Megaphone, ShieldCheck, Upload, UserCheck, Users, XCircle } from 'lucide-react';
import { apiRequest } from '../../../api';
import { RECORD_TYPES, RECORD_TYPE_LABEL, type RecordType } from '../../../utils/recordTypes';
import { DEFAULT_RECORD_FILTERS, LIST_STATUS_LABEL, LIST_STATUS_TONE, isEditableList, type RecordFilters, type RecordListRow, type RecordRow } from '../../../utils/recordsView';
import { Badge, selectClass } from '../finance/parts';
import { ResultsPanel } from '../ResultsPanel';
import { useWorkspaceResource } from '../useWorkspaceResource';
import { RecordImport } from './RecordImport';
import { HistoryReportsTab, MeritTab, PublishedTab, ReviewTab } from './RecordListTabs';
import { ListFormPanel, RecordEntryForm } from './RecordForms';
import { RecordsTable } from './RecordsTable';

type Tab = 'records' | 'upload' | 'merit' | 'review' | 'published' | 'history';
interface Summary { summary: { total: number; draft: number; submitted: number; approved: number; published: number; positive: number; negative: number; pending: number }; lists: Record<string, number>; options: { sessions: string[]; departments: string[]; categories: string[] } }

const Card: React.FC<{ label: string; value: number | undefined; tone: string; icon: React.ReactNode }> = ({ label, value, tone, icon }) => (
  <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone}`} aria-hidden="true">{icon}</span>
    <div className="min-w-0"><p className="text-xl font-black text-slate-900">{value === undefined ? '—' : value.toLocaleString('en-IN')}</p><p className="text-xs font-semibold text-slate-500">{label}</p></div>
  </div>
);

export const RecordsSection: React.FC = () => {
  const [tab, setTab] = useState<Tab>('records');
  const [recordType, setRecordType] = useState<RecordType | 'all'>('all');
  const [listId, setListId] = useState('');
  const [filters, setFilters] = useState<RecordFilters>({ ...DEFAULT_RECORD_FILTERS });
  const [panel, setPanel] = useState<null | 'new-list' | 'edit-list' | 'add-record' | { edit: RecordRow }>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const summary = useWorkspaceResource<Summary>(`/api/center/records/summary${recordType !== 'all' ? `?recordType=${recordType}` : ''}`);
  const lists = useWorkspaceResource<{ lists: RecordListRow[] }>(`/api/center/record-lists?pageSize=50${recordType !== 'all' ? `&recordType=${recordType}` : ''}`);
  const [selected, setSelected] = useState<RecordListRow | null>(null);
  const changed = useCallback((message?: string) => { setRefreshKey((value) => value + 1); summary.reload(); lists.reload(); if (message) setNotice(message); }, [summary, lists]);
  const onFilters = useCallback((patch: Partial<RecordFilters>) => setFilters((current) => ({ ...current, ...patch })), []);

  useEffect(() => { setFilters((current) => ({ ...current, recordType, listId, page: 1 })); }, [recordType, listId]);
  useEffect(() => {
    if (!listId) { setSelected(null); return; }
    let live = true;
    apiRequest<{ list: RecordListRow }>(`/api/center/record-lists/${encodeURIComponent(listId)}`).then((data) => { if (live) setSelected(data.list); }).catch(() => { if (live) setSelected(null); });
    return () => { live = false; };
  }, [listId, refreshKey]);
  const listOptions = lists.state.status === 'success' ? lists.state.data.lists : [];
  const options = summary.state.status === 'success' ? summary.state.data.options : { sessions: [], departments: [], categories: [] };
  const s = summary.state.status === 'success' ? summary.state.data.summary : undefined;
  const sessions = useMemo(() => [...new Set(listOptions.map((list) => list.session_label))], [listOptions]);

  const steps: Array<[string, string, boolean]> = [
    ['Upload records', 'Add records one by one or in bulk (Excel / CSV)', (selected?.record_count ?? s?.total ?? 0) > 0],
    ['Validate & save', 'Each row is checked; problems are listed by row', (selected?.record_count ?? s?.total ?? 0) > 0],
    ['Submit for ELTNOY review', 'Send the list to ELTNOY for approval', selected ? ['submitted', 'approved', 'published'].includes(selected.status) : (s?.submitted ?? 0) + (s?.approved ?? 0) + (s?.published ?? 0) > 0],
    ['ELTNOY approval', 'ELTNOY verifies and approves, or returns it', selected ? ['approved', 'published'].includes(selected.status) : (s?.approved ?? 0) + (s?.published ?? 0) > 0],
    ['Publish & merit list', 'ELTNOY publishes the list and its merit order', selected ? selected.status === 'published' : (s?.published ?? 0) > 0],
  ];
  const needList = (what: Tab) => { setTab(what); };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-slate-600">Upload and manage results and official records: scholarships, selections, competitions, admissions, examinations, awards, scheme beneficiaries, placements and more. ELTNOY reviews and publishes them.</p>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
        <label className="text-xs font-bold text-slate-700">Record type<select className={`${selectClass} mt-1`} value={recordType} onChange={(event) => { setRecordType(event.target.value as RecordType | 'all'); setListId(''); }}><option value="all">All record types</option>{RECORD_TYPES.map((type) => <option key={type} value={type}>{RECORD_TYPE_LABEL[type]}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Scheme / record<select className={`${selectClass} mt-1`} value={listId} onChange={(event) => setListId(event.target.value)}><option value="">All lists</option>{listOptions.map((list) => <option key={list.id} value={list.id}>{list.title} · {list.session_label}{recordType === 'all' ? ` · ${RECORD_TYPE_LABEL[list.record_type]}` : ''}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Academic session<select className={`${selectClass} mt-1`} value={filters.session} onChange={(event) => onFilters({ session: event.target.value, page: 1 })}><option value="">All sessions</option>{(options.sessions.length ? options.sessions : sessions).map((item) => <option key={item}>{item}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Status<select className={`${selectClass} mt-1`} value={filters.listStatus} onChange={(event) => onFilters({ listStatus: event.target.value, page: 1 })}><option value="all">All statuses</option>{(Object.keys(LIST_STATUS_LABEL) as Array<keyof typeof LIST_STATUS_LABEL>).map((key) => <option key={key} value={key}>{LIST_STATUS_LABEL[key]}</option>)}</select></label>
        <div className="flex items-end"><button type="button" onClick={() => { setPanel('new-list'); setNotice(null); }} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white"><FilePlus2 className="h-4 w-4" aria-hidden="true" />Create new list</button></div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-live="polite">
        <Card label="Total records" value={s?.total} tone="bg-blue-50 text-blue-700" icon={<Users className="h-5 w-5" />} />
        <Card label="Draft records" value={s?.draft} tone="bg-slate-100 text-slate-700" icon={<FileText className="h-5 w-5" />} />
        <Card label="Submitted for review" value={s?.submitted} tone="bg-amber-400 text-white" icon={<Hourglass className="h-5 w-5" />} />
        <Card label="Approved records" value={s?.approved} tone="bg-blue-600 text-white" icon={<ShieldCheck className="h-5 w-5" />} />
        <Card label="Published records" value={s?.published} tone="bg-emerald-50 text-emerald-700" icon={<Megaphone className="h-5 w-5" />} />
        <Card label="Selected / eligible" value={s?.positive} tone="bg-brand-600 text-white" icon={<UserCheck className="h-5 w-5" />} />
        <Card label="Not selected" value={s?.negative} tone="bg-rose-600 text-white" icon={<XCircle className="h-5 w-5" />} />
        <Card label="Pending verification" value={s?.pending} tone="bg-amber-50 text-amber-700" icon={<Clock3 className="h-5 w-5" />} />
      </div>
      {summary.state.status === 'error' && <p role="alert" className="rounded-lg bg-rose-50 p-2 text-sm text-rose-900">Figures could not be loaded: {summary.state.message}</p>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          {panel === 'new-list' && <ListFormPanel editing={null} initialType={recordType === 'all' ? undefined : recordType} onCancel={() => setPanel(null)} onSaved={(list) => { setPanel(null); setRecordType(list.record_type); setListId(list.id); changed(`List “${list.title}” created. Add records one by one or upload a file.`); }} />}
          {panel === 'edit-list' && selected && <ListFormPanel editing={selected} onCancel={() => setPanel(null)} onSaved={() => { setPanel(null); changed('List details saved.'); }} />}
          {panel === 'add-record' && selected && <RecordEntryForm list={selected} editing={null} onCancel={() => setPanel(null)} onSaved={(message, keepOpen) => { if (!keepOpen) setPanel(null); changed(message); }} />}
          {panel && typeof panel === 'object' && 'edit' in panel && selected && selected.id === panel.edit.list_id && <RecordEntryForm key={panel.edit.id} list={selected} editing={panel.edit} onCancel={() => setPanel(null)} onSaved={(message) => { setPanel(null); changed(message); }} />}
          {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}

          <div role="tablist" aria-label="Results and records sections" className="flex gap-1 overflow-x-auto border-b border-slate-200">
            {([['records', 'Results & Records'], ['upload', 'Upload & Validate'], ['merit', 'Merit Lists'], ['review', 'Review & Approval'], ['published', 'Published Records'], ['history', 'History & Reports']] as const).map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => needList(key)} className={`shrink-0 border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === key ? 'border-brand-600 text-brand-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{label}</button>
            ))}
          </div>

          {tab === 'records' && (
            <>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!selected || !isEditableList(selected.status)} onClick={() => { setPanel('add-record'); setNotice(null); }} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-800 disabled:opacity-50">+ Add single record</button>
                <button type="button" disabled={!selected} onClick={() => setTab('upload')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-800 disabled:opacity-50"><Upload className="h-4 w-4" aria-hidden="true" />Bulk upload (Excel / CSV)</button>
                {selected && isEditableList(selected.status) && <button type="button" onClick={() => setTab('review')} className="rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-bold text-white">Submit for ELTNOY review</button>}
                {!selected && <span className="self-center text-xs text-slate-500">Choose a list in “Scheme / record” to add records, upload or submit.</span>}
              </div>
              <RecordsTable filters={filters} onFilters={onFilters} refreshKey={refreshKey} options={options} onChanged={(message) => changed(message)} onEdit={(row) => { if (row.list_id !== listId) setListId(row.list_id); setPanel({ edit: row }); setNotice(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
            </>
          )}
          {tab === 'upload' && <RecordImport key={selected?.id ?? 'none'} list={selected} onDone={(message) => changed(message)} />}
          {tab === 'merit' && <MeritTab listId={listId || null} refreshKey={refreshKey} onChanged={(message) => changed(message)} />}
          {tab === 'review' && <ReviewTab listId={listId || null} refreshKey={refreshKey} onChanged={(message) => changed(message)} />}
          {tab === 'published' && <PublishedTab refreshKey={refreshKey} />}
          {tab === 'history' && <HistoryReportsTab refreshKey={refreshKey} />}

          <details className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <summary className="cursor-pointer text-sm font-bold text-slate-700">Earlier examination results (entered by roll number for an examination)</summary>
            <p className="mt-1 text-xs text-slate-500">Kept as they were, with their own ELTNOY review. New examination results can also be recorded above as the “Examination result” record type.</p>
            <div className="mt-3"><ResultsPanel /></div>
          </details>
        </div>

        <aside className="space-y-4" aria-label="Results guide">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-base font-extrabold text-eltnoy-navy-800">Result upload workflow</h3>
            <ol className="mt-3 space-y-3">{steps.map(([title, text, done], index) => <li key={title} className="flex gap-3"><span className="mt-0.5" aria-hidden="true">{done ? <CheckCircle2 className="h-5 w-5 text-brand-600" /> : <Circle className="h-5 w-5 text-slate-300" />}</span><div><p className="text-sm font-bold text-slate-900">{index + 1}. {title}</p><p className="text-xs text-slate-500">{text}</p></div><span className="sr-only">{done ? 'done' : 'to do'}</span></li>)}</ol>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="List information">
            <h3 className="text-base font-extrabold text-eltnoy-navy-800">Scheme / record information</h3>
            {!selected ? <p className="mt-2 text-xs text-slate-500">Choose a list in “Scheme / record” to see its details.</p> : (
              <dl className="mt-2 space-y-1 text-sm">
                {([['Record', selected.title], ['Type', RECORD_TYPE_LABEL[selected.record_type]], ['Session', selected.session_label], ['Records', String(selected.record_count)], ['Department', selected.department || '—'], ['Eligibility', selected.eligibility_criteria || '—'], ['List ID', selected.list_code]] as const).map(([term, value]) => <div key={term} className="grid grid-cols-[100px_minmax(0,1fr)] gap-2"><dt className="text-slate-500">{term}</dt><dd className="break-words font-semibold text-slate-900">{value}</dd></div>)}
                <div className="grid grid-cols-[100px_minmax(0,1fr)] gap-2"><dt className="text-slate-500">Status</dt><dd><Badge tone={LIST_STATUS_TONE[selected.status]}>{LIST_STATUS_LABEL[selected.status]}</Badge></dd></div>
              </dl>
            )}
            {/* The tabs above reach merit lists, uploads, published records and history; only editing lives here. */}
            {selected && isEditableList(selected.status) && <button type="button" onClick={() => setPanel('edit-list')} className="mt-3 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs font-bold text-slate-800">Edit list details</button>}
          </section>
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">ELTNOY approves and publishes every list. Published records are visible to your institute and ELTNOY; they are not shown on a public page.</p>
        </aside>
      </div>
    </div>
  );
};

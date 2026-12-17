// Super Admin tab: ELTNOY review of Institute results and record lists (D-02). Reads the queue
// (GET /api/admin/institute-workspace/record-lists), opens a list with its records and submitted merit order, and
// decides on the exact version shown (POST …/:id/decision): approve, return with a reason, or publish an approved list.
import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../../api';
import { indianDateTime } from '../../utils/applicantsView';
import { MERIT_CRITERION_LABEL, OUTCOME_LABEL, RECORD_TYPE_LABEL, outcomeTone, positionLabel, type MeritCriterion, type Outcome } from '../../utils/recordTypes';
import { EVENT_LABEL, LIST_STATUS_LABEL, LIST_STATUS_TONE, headlineValue, type RecordListRow, type RecordRow } from '../../utils/recordsView';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from '../workspace/finance/parts';
import { LiveMetricStrip } from './LiveMetricStrip';

type QueueStatus = 'submitted' | 'approved' | 'returned' | 'published';
interface Queue { lists: RecordListRow[]; total: number; page: number; pageSize: number; counts: Record<QueueStatus, number> }
interface Detail { list: RecordListRow; records: RecordRow[]; merit: null | { version: number; criterion: MeritCriterion; category_filter: string; entries_json: Array<{ id: string; name: string; value: number; from: number; to: number; tie: boolean }>; unranked_json: string[] }; events: Array<{ id: string; action: string; actor_role: string; detail: string; created_at: string }> }
const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');

export const RecordReviewPanel: React.FC = () => {
  const [status, setStatus] = useState<QueueStatus>('submitted');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [queue, setQueue] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Queue }>({ status: 'loading' });
  const [open, setOpen] = useState<Detail | null>(null);
  const [pending, setPending] = useState<{ decision: 'approve' | 'return' | 'publish'; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    const params = new URLSearchParams({ ...(status !== 'submitted' ? { status } : {}), ...(search ? { search } : {}), ...(page > 1 ? { page: String(page) } : {}) }).toString();
    try { setQueue({ status: 'ready', data: await apiRequest<Queue>(`/api/admin/institute-workspace/record-lists${params ? `?${params}` : ''}`) }); } catch (error) { setQueue({ status: 'error', message: errorText(error) }); }
  }, [status, search, page]);
  useEffect(() => { setQueue({ status: 'loading' }); void load(); }, [load]);
  useEffect(() => { const timer = window.setTimeout(() => { if (search !== searchText.trim()) { setSearch(searchText.trim()); setPage(1); } }, 350); return () => window.clearTimeout(timer); }, [searchText, search]);
  const view = async (id: string) => { setMessage(null); setPending(null); try { setOpen(await apiRequest<Detail>(`/api/admin/institute-workspace/record-lists/${encodeURIComponent(id)}`)); } catch (error) { setMessage({ ok: false, text: errorText(error) }); } };
  const decide = async () => {
    if (!open || !pending) return;
    setBusy(true); setMessage(null);
    try {
      await apiRequest(`/api/admin/institute-workspace/record-lists/${encodeURIComponent(open.list.id)}/decision`, { method: 'POST', body: JSON.stringify({ decision: pending.decision, expectedVersion: open.list.version, reason: pending.reason.trim() }) });
      const text = pending.decision === 'approve' ? 'List approved. Publish it when ready.' : pending.decision === 'publish' ? 'List published.' : 'List returned to the organisation with your reason.';
      setPending(null); await view(open.list.id); await load();
      setMessage({ ok: true, text });
    } catch (error) { setMessage({ ok: false, text: errorText(error) }); } finally { setBusy(false); }
  };

  if (open) {
    const { list, records, merit, events } = open;
    const can = { approve: list.status === 'submitted', publish: list.status === 'approved', return: list.status === 'submitted' || list.status === 'approved' };
    return (
      <section className="space-y-4" aria-label={`Record list ${list.title}`}>
        <button type="button" onClick={() => { setOpen(null); setPending(null); }} className="text-sm font-bold text-slate-600">← Record review</button>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><h2 className="text-xl font-black text-eltnoy-navy-800">{list.title}</h2><p className="text-sm text-slate-600">{list.institute_name} · {RECORD_TYPE_LABEL[list.record_type]} · {list.session_label}{list.department ? ` · ${list.department}` : ''} · {records.length} records · version {list.version}</p>{list.eligibility_criteria && <p className="text-xs text-slate-500">Eligibility: {list.eligibility_criteria}</p>}</div>
          <Badge tone={LIST_STATUS_TONE[list.status]}>{LIST_STATUS_LABEL[list.status]}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          {can.approve && <button type="button" onClick={() => setPending({ decision: 'approve', reason: '' })} className="rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-bold text-white">Approve</button>}
          {can.publish && <button type="button" onClick={() => setPending({ decision: 'publish', reason: '' })} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-sm font-bold text-white">Publish</button>}
          {can.return && <button type="button" onClick={() => setPending({ decision: 'return', reason: '' })} className="rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-bold text-rose-700">Return for correction</button>}
        </div>
        {pending && (
          <div role="alertdialog" aria-label="Confirm decision" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <p className="font-bold">{pending.decision === 'approve' ? `Approve these ${records.length} records as shown (version ${list.version})?` : pending.decision === 'publish' ? 'Publish this approved list?' : 'Return this list to the organisation?'}</p>
            {pending.decision === 'return' && <label className="mt-2 block text-xs font-bold">Reason shown to the institute (at least 5 characters)<textarea className={`${selectClass} mt-1`} rows={2} maxLength={500} value={pending.reason} onChange={(event) => setPending({ ...pending, reason: event.target.value })} /></label>}
            <div className="mt-2 flex gap-2"><button type="button" disabled={busy || (pending.decision === 'return' && pending.reason.trim().length < 5)} onClick={() => void decide()} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Confirm'}</button><button type="button" onClick={() => setPending(null)} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold">Cancel</button></div>
          </div>
        )}
        {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}
        {merit && (
          <section className="rounded-xl border border-slate-200 p-3" aria-label="Submitted merit order">
            <h3 className="text-sm font-extrabold text-eltnoy-navy-800">Submitted merit order (version {merit.version}, {MERIT_CRITERION_LABEL[merit.criterion]}{merit.category_filter ? `, ${merit.category_filter}` : ''})</h3>
            <p className="text-xs text-slate-500">Ties are shown as position ranges; no tie-break rule is applied.</p>
            <ol className="mt-2 space-y-0.5 text-sm">{merit.entries_json.slice(0, 100).map((entry) => <li key={entry.id}><span className="inline-block w-24 font-bold">{positionLabel(entry)}</span>{entry.name} · {entry.value}</li>)}</ol>
            {merit.entries_json.length > 100 && <p className="text-xs text-slate-500">and {merit.entries_json.length - 100} more</p>}
          </section>
        )}
        <div className="relative overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full text-left text-sm"><caption className="sr-only">Records</caption>
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">#</th><th className="px-3 py-2">Candidate</th><th className="px-3 py-2">IDs</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Value</th><th className="px-3 py-2">Result</th><th className="px-3 py-2">Remarks</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{records.map((row, index) => <tr key={row.id}><td className="px-3 py-1.5 text-xs">{index + 1}</td><td className="px-3 py-1.5 font-semibold">{row.candidate_name}</td><td className="px-3 py-1.5 font-mono text-xs">{[row.student_id, row.application_id, row.roll_number].filter(Boolean).join(' · ') || '—'}</td><td className="px-3 py-1.5 text-xs">{row.category || '—'}</td><td className="px-3 py-1.5 text-xs">{headlineValue(list.record_type, row)}</td><td className="px-3 py-1.5"><Badge tone={outcomeTone(row.outcome)}>{OUTCOME_LABEL[row.outcome as Outcome] ?? row.outcome}</Badge></td><td className="px-3 py-1.5 text-xs">{row.remarks || '—'}</td></tr>)}</tbody>
          </table>
        </div>
        <section aria-label="List history"><h3 className="text-sm font-extrabold text-eltnoy-navy-800">History</h3><ol className="mt-1 space-y-1 text-xs">{events.map((event) => <li key={event.id}>{indianDateTime(event.created_at)} · {event.actor_role === 'eltnoy' ? 'ELTNOY' : 'Organisation'} · {EVENT_LABEL[event.action] ?? event.action}{event.detail ? ` · ${event.detail}` : ''}</li>)}</ol></section>
      </section>
    );
  }
  const data = queue.status === 'ready' ? queue.data : null;
  return (
    <section className="space-y-4" aria-labelledby="record-review-heading">
      <div><h2 id="record-review-heading" className="text-xl font-black text-eltnoy-navy-800">Results &amp; records review</h2><p className="text-sm text-slate-600">Record lists Organisations submitted: scholarships, selections, competitions, examinations and other official records. Approve the version you reviewed, return it with a reason, or publish an approved list. Records hold personal data; handle them confidentially.</p></div>
      {data && <LiveMetricStrip items={[
        { label: 'Matching lists', value: data.total },
        { label: 'Awaiting review', value: data.counts.submitted },
        { label: 'Approved, to publish', value: data.counts.approved },
        { label: 'Published', value: data.counts.published },
      ]} />}
      <div className="flex flex-wrap items-end gap-3">
        <div role="tablist" aria-label="List status" className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {([['submitted', 'Awaiting review'], ['approved', 'Approved, to publish'], ['returned', 'Returned'], ['published', 'Published']] as const).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={status === key} onClick={() => { setStatus(key); setPage(1); }} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${status === key ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' : 'text-slate-600'}`}>{label}{data && <span className="ml-1 text-slate-500">({data.counts[key]})</span>}</button>
          ))}
        </div>
        <label className="min-w-[220px] flex-1 text-xs font-bold text-slate-700">Search<input type="search" maxLength={100} className={`${selectClass} mt-1`} value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="List name or organisation" /></label>
      </div>
      {message && <p role="alert" className="rounded-lg bg-rose-50 p-2 text-sm text-rose-900">{message.text}</p>}
      {queue.status === 'loading' && <Skeleton rows={4} label="Loading record lists" />}
      {queue.status === 'error' && <ErrorBox message={queue.message} onRetry={() => void load()} />}
      {data && (data.lists.length === 0 ? <Empty>{status === 'submitted' ? 'No record lists are waiting for review.' : 'Nothing in this list.'}</Empty> : (
        <ul className="space-y-2">{data.lists.map((list) => <li key={list.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"><div className="min-w-0"><p className="font-bold text-slate-900">{list.title}</p><p className="text-xs text-slate-500">{list.institute_name} · {RECORD_TYPE_LABEL[list.record_type]} · {list.session_label} · {list.record_count} records{list.submitted_at ? ` · submitted ${indianDateTime(list.submitted_at)}` : ''}</p></div><button type="button" onClick={() => void view(list.id)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700">Open</button></li>)}</ul>
      ))}
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} noun="lists" onPage={setPage} />}
    </section>
  );
};

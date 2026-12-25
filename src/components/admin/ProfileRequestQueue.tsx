// Super Admin: Institute Profile Update Requests — queue, filters, side-by-side review and decisions. The server decides
// everything (Super Admin only, compare-and-set, stale-request refusal); this screen shows its answers.
import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../api';
import { PROFILE_GROUPS, REQUEST_STATUSES, REQUEST_STATUS_LABEL, fieldByKey, type RequestStatus } from '../../utils/instituteProfile';
import { MEDIA_LABEL, dateText, dateTimeText, extensionFor, formatBytes } from '../../utils/settingsView';
import { Badge } from '../workspace/finance/parts';
import { openStoredFile } from '../workspace/settings/settingsApi';
import { REQUEST_TONE } from '../workspace/profile/MyInstituteSection';

interface QueueRow { id: string; requestNumber: string; instituteName: string; instituteLoginId: string; title: string; fields: string[]; status: string; submittedAt: string | null }
interface Detail {
  request: { id: string; requestNumber: string; title: string; fields: string[]; currentValues: Record<string, string>; requestedValues: Record<string, string>; reason: string; status: string; submittedAt: string | null; reviewedAt: string | null; reviewedBy: string | null; rejectionReason: string | null; clarificationMessage: string | null; clarificationResponse: string | null; instituteName?: string; instituteLoginId?: string };
  events: Array<{ id: string; action: string; side: string; message: string; at: string | null }>;
  documents: Array<{ id: string; mediaType: string; sizeBytes: number }>;
  institute: { verificationStatus: string; registrationStatus: string; liveValues: Record<string, string> };
  staleFields: string[];
  previous: Array<{ id: string; requestNumber: string | null; title: string; status: string; submittedAt: string | null }>;
}
const input = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const errorText = (error: unknown) => (error instanceof Error ? error.message : 'The request could not be completed.');
const show = (key: string, value: string | undefined) => (value ? (fieldByKey(key)?.inputType === 'date' ? dateText(value) : value) : '—');
type Action = 'approve' | 'reject' | 'clarify';
const CONFIRM: Record<Action, [string, string]> = {
  approve: ['Approve Changes', 'Are you sure you want to approve these organisation profile changes? The approved organisation profile will be updated.'],
  reject: ['Reject Request', 'The organisation profile will not change. The reason is shown to the organisation.'],
  clarify: ['Request Clarification', 'The request goes back to the organisation, who can answer and resubmit.'],
};

export const ProfileRequestQueue: React.FC = () => {
  const [filters, setFilters] = useState({ status: '', search: '', type: '', from: '', to: '' });
  const [data, setData] = useState<{ counts: Record<string, number>; requests: QueueRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<{ action: Action; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()])).toString();
    try { setData(await apiRequest(`/api/admin/profile-requests${query ? `?${query}` : ''}`)); } catch (e) { setError(errorText(e)); }
  }, [filters]);
  useEffect(() => { void load(); }, [load]);
  const open = async (id: string) => { try { setDetail(await apiRequest<Detail>(`/api/admin/profile-requests/${encodeURIComponent(id)}`)); setPending(null); } catch (e) { setNotice({ ok: false, text: errorText(e) }); } };
  const decide = async (action: Action | 'review', text = '') => {
    if (!detail) return;
    setBusy(true); setNotice(null);
    try {
      const payload = action === 'reject' ? { reason: text.trim() } : action === 'clarify' ? { message: text.trim() } : {};
      await apiRequest(`/api/admin/profile-requests/${encodeURIComponent(detail.request.id)}/${action}`, { method: 'POST', body: JSON.stringify(payload) });
      setNotice({ ok: true, text: action === 'approve' ? 'Approved. The institute profile is updated and the institute is notified.' : action === 'reject' ? 'Rejected. The institute profile is unchanged and the institute is notified.' : action === 'clarify' ? 'Clarification requested from the institute.' : 'Marked under review.' });
      setPending(null); await open(detail.request.id); await load();
    } catch (e) { setNotice({ ok: false, text: errorText(e) }); } finally { setBusy(false); }
  };
  const status = detail?.request.status as RequestStatus | undefined;
  // Open requests compare with the live approved profile; decided ones show the values as they were when submitted.
  const decidedView = Boolean(status && !['pending', 'under_review', 'clarification_required'].includes(status));

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="profile-requests-heading">
      <div><h2 id="profile-requests-heading" className="text-lg font-extrabold text-eltnoy-navy-800">Organisation Profile Update Requests</h2><p className="text-sm text-slate-600">The approved organisation profile changes only when you approve. Each decision is recorded and the organisation is notified.</p></div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">{([['Total', data?.counts.total], ['Pending', data?.counts.pending], ['Under review', data?.counts.under_review], ['Approved', data?.counts.approved], ['Rejected', data?.counts.rejected]] as const).map(([label, value]) => <li key={label} className="rounded-xl border border-brand-100 bg-brand-50/40 p-3"><p className="text-xl font-black text-eltnoy-navy-800">{value ?? '—'}</p><p className="text-xs font-semibold text-slate-600">{label}</p></li>)}</ul>
      <form className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5" onSubmit={(e) => { e.preventDefault(); void load(); }} aria-label="Filter requests">
        <label className="text-xs font-bold text-slate-700">Search<input className={input} value={filters.search} maxLength={80} placeholder="Organisation, ID or request no." onChange={(e) => setFilters({ ...filters, search: e.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Status<select className={input} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All</option>{REQUEST_STATUSES.map((s) => <option key={s} value={s}>{REQUEST_STATUS_LABEL[s]}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Request type<select className={input} value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}><option value="">All</option>{PROFILE_GROUPS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Submitted from<input type="date" className={input} value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Submitted to<input type="date" className={input} value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} /></label>
      </form>
      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-lg p-3 text-sm ${notice.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{notice.text}</p>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error} <button type="button" className="font-bold underline" onClick={() => void load()}>Try again</button></p>}
      {!data && !error && <p role="status" className="text-sm text-slate-500">Loading requests…</p>}
      {data && (data.requests.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-600">No profile update requests match these filters.</p> : (
        <div className="relative overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Request ID</th><th className="p-3">Organisation</th><th className="p-3">Update type</th><th className="p-3">Submitted</th><th className="p-3">Status</th><th className="p-3">Action</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{data.requests.map((r) => (
            <tr key={r.id} className={detail?.request.id === r.id ? 'bg-brand-50/50' : ''}>
              <td className="p-3 font-mono text-xs">{r.requestNumber}</td><td className="p-3">{r.instituteName}<span className="block font-mono text-xs text-slate-500">{r.instituteLoginId}</span></td>
              <td className="p-3">{r.title}<span className="block text-xs text-slate-500">{r.fields.map((f) => fieldByKey(f)?.label ?? f).join(', ')}</span></td>
              <td className="p-3 text-xs">{dateTimeText(r.submittedAt)}</td><td className="p-3"><Badge tone={REQUEST_TONE[r.status] ?? 'slate'}>{REQUEST_STATUS_LABEL[r.status as RequestStatus] ?? r.status}</Badge></td>
              <td className="p-3"><button type="button" onClick={() => void open(r.id)} className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white">Review Request</button></td>
            </tr>
          ))}</tbody></table></div>
      ))}

      {detail && (
        <div className="space-y-3 rounded-2xl border border-brand-200 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="font-mono text-xs text-slate-500">{detail.request.requestNumber} · submitted {dateTimeText(detail.request.submittedAt)} by the institute account</p><h3 className="text-base font-extrabold text-eltnoy-navy-800">{detail.request.instituteName} ({detail.request.instituteLoginId}) — {detail.request.title}</h3>
              <p className="text-xs text-slate-600">Verification: {detail.institute.verificationStatus} · Registration: {detail.institute.registrationStatus}</p></div>
            <button type="button" onClick={() => setDetail(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold">Close</button>
          </div>
          {detail.staleFields.length > 0 && ['pending', 'under_review'].includes(detail.request.status) && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">The approved profile changed after submission ({detail.staleFields.map((f) => fieldByKey(f)?.label ?? f).join(', ')}). Approval is refused; ask for a clarification or reject.</p>}
          <div className="relative overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-2">Field</th><th className="p-2">{decidedView ? 'Approved value when submitted' : 'Current approved value'}</th><th className="p-2">Requested value</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{detail.request.fields.map((k) => (
              <tr key={k} className="bg-brand-50/30"><td className="p-2 font-semibold">{fieldByKey(k)?.label ?? k}</td><td className="p-2 text-slate-700">{show(k, decidedView ? detail.request.currentValues[k] : detail.institute.liveValues[k])}</td><td className="p-2 font-bold text-brand-800"><mark className="rounded bg-brand-100 px-1 text-brand-900">{show(k, detail.request.requestedValues[k]) === '—' ? '(remove)' : show(k, detail.request.requestedValues[k])}</mark></td></tr>
            ))}</tbody></table></div>
          <p className="text-sm text-slate-700"><span className="font-semibold">Reason:</span> {detail.request.reason}</p>
          {detail.request.clarificationMessage && <p className="text-sm text-slate-700"><span className="font-semibold">Clarification asked:</span> {detail.request.clarificationMessage}{detail.request.clarificationResponse ? <><br /><span className="font-semibold">Organisation answered:</span> {detail.request.clarificationResponse}</> : null}</p>}
          {detail.request.rejectionReason && <p className="text-sm text-rose-800"><span className="font-semibold">Rejected:</span> {detail.request.rejectionReason}</p>}
          <div className="text-sm"><p className="font-semibold text-slate-800">Supporting documents</p>{detail.documents.length ? <ul className="mt-1 flex flex-wrap gap-2 text-xs">{detail.documents.map((d, i) => <li key={d.id}><button type="button" onClick={() => void openStoredFile(`/api/admin/profile-requests/documents/${encodeURIComponent(d.id)}/content`, d.mediaType, `supporting-document.${extensionFor(d.mediaType)}`, 'view').catch((e: unknown) => setNotice({ ok: false, text: errorText(e) }))} className="rounded-lg border border-slate-300 px-2 py-1 font-semibold">Document {i + 1} ({MEDIA_LABEL[d.mediaType] ?? 'file'}, {formatBytes(d.sizeBytes)})</button></li>)}</ul> : <p className="text-xs text-slate-500">None attached.</p>}</div>
          <details className="text-xs"><summary className="cursor-pointer font-bold text-slate-700">Timeline ({detail.events.length}) and previous requests ({detail.previous.length})</summary>
            <ol className="mt-2 space-y-1">{detail.events.map((e) => <li key={e.id}>{dateTimeText(e.at)} · {e.side === 'eltnoy' ? 'ELTNOY' : 'Organisation'} · {e.action.replace(/_/g, ' ')}{e.message ? ` — ${e.message}` : ''}</li>)}</ol>
            <ul className="mt-2 space-y-1">{detail.previous.map((p) => <li key={p.id}>{p.requestNumber ?? 'Earlier request'} · {p.title} · {REQUEST_STATUS_LABEL[p.status as RequestStatus] ?? p.status} · {dateText(p.submittedAt)}</li>)}</ul>
          </details>
          <div className="flex flex-wrap gap-2">
            {status === 'pending' && <button type="button" disabled={busy} onClick={() => void decide('review')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold">Mark under review</button>}
            {(status === 'pending' || status === 'under_review') && <button type="button" disabled={busy || detail.staleFields.length > 0} onClick={() => setPending({ action: 'approve', text: '' })} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Approve Changes</button>}
            {(status === 'pending' || status === 'under_review') && <button type="button" disabled={busy} onClick={() => setPending({ action: 'clarify', text: '' })} className="rounded-lg border border-brand-300 px-3 py-2 text-xs font-bold text-brand-800">Request Clarification</button>}
            {(status === 'pending' || status === 'under_review' || status === 'clarification_required') && <button type="button" disabled={busy} onClick={() => setPending({ action: 'reject', text: '' })} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">Reject Request</button>}
          </div>
        </div>
      )}

      {pending && (
        <div role="dialog" aria-modal="true" aria-labelledby="decision-title" className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4">
          <form className="w-full max-w-md space-y-3 rounded-2xl bg-white p-5 shadow-2xl" onSubmit={(e) => { e.preventDefault(); void decide(pending.action, pending.text); }}>
            <h3 id="decision-title" className="text-lg font-extrabold text-eltnoy-navy-800">{CONFIRM[pending.action][0]}</h3>
            <p className="text-sm text-slate-600">{CONFIRM[pending.action][1]}</p>
            {pending.action !== 'approve' && <label className="block text-xs font-bold text-slate-700">{pending.action === 'reject' ? 'Rejection reason (required, 10+ characters)' : 'What should the organisation clarify? (10+ characters)'}<textarea autoFocus className={input} rows={3} maxLength={1000} value={pending.text} onChange={(e) => setPending({ ...pending, text: e.target.value })} /></label>}
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setPending(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold">Cancel</button><button type="submit" disabled={busy || (pending.action !== 'approve' && pending.text.trim().length < 10)} className={`rounded-lg px-4 py-2 text-sm font-bold text-white disabled:opacity-50 ${pending.action === 'reject' ? 'bg-rose-700' : pending.action === 'approve' ? 'bg-emerald-700' : 'bg-brand-700'}`}>{CONFIRM[pending.action][0]}</button></div>
          </form>
        </div>
      )}
    </section>
  );
};

// Super Admin: institute websites — activation and username-change approvals, suspension and restore, preview link.
import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../api';
import { WEBSITE_STATUSES, WEBSITE_STATUS_LABEL, sitePath, type WebsiteStatus } from '../../utils/instituteWebsite';
import { dateTimeText } from '../../utils/settingsView';
import { Badge } from '../workspace/finance/parts';
import { LiveMetricStrip } from './LiveMetricStrip';

interface Row { instituteId: string; instituteName: string; instituteLoginId: string; username: string | null; requestedUsername: string | null; status: WebsiteStatus; updatedAt: string | null }
const TONE: Record<WebsiteStatus, 'green' | 'amber' | 'red' | 'slate'> = { draft: 'slate', pending_approval: 'amber', active: 'green', rejected: 'red', suspended: 'red' };
const input = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const errorText = (error: unknown) => (error instanceof Error ? error.message : 'The request could not be completed.');

export const WebsiteQueue: React.FC = () => {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<{ counts: Record<string, number>; websites: Row[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<{ row: Row; action: 'approve' | 'reject' | 'suspend' | 'restore'; reason: string } | null>(null);
  const load = useCallback(async () => {
    setError(null);
    const q = new URLSearchParams({ ...(status ? { status } : {}), ...(search.trim() ? { search: search.trim() } : {}) }).toString();
    try { setData(await apiRequest(`/api/admin/websites${q ? `?${q}` : ''}`)); } catch (e) { setError(errorText(e)); }
  }, [status, search]);
  useEffect(() => { void load(); }, [load]);
  const decide = async () => {
    if (!pending) return;
    try {
      await apiRequest(`/api/admin/websites/${encodeURIComponent(pending.row.instituteId)}/${pending.action}`, { method: 'POST', body: JSON.stringify(pending.action === 'approve' ? {} : { reason: pending.reason.trim() }) });
      setNotice({ ok: true, text: `${pending.row.instituteName}: ${pending.action === 'approve' ? 'approved' : pending.action === 'reject' ? 'not approved' : pending.action === 'suspend' ? 'suspended' : 'restored'}. The institute is notified.` });
      setPending(null); await load();
    } catch (e) { setNotice({ ok: false, text: errorText(e) }); }
  };
  const count = (key: string) => data?.counts[key] ?? 0;
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="websites-heading">
      <div><h2 id="websites-heading" className="text-lg font-extrabold text-eltnoy-navy-800">Institute websites</h2><p className="text-sm text-slate-600">A website goes live, or changes its username, only after your approval. Live sites are served at /i/&lt;username&gt; with the shared ELTNOY template.</p></div>
      {data && <LiveMetricStrip items={[
        { label: 'Total websites', value: WEBSITE_STATUSES.reduce((total, key) => total + count(key), 0) },
        { label: 'Pending approval', value: count('pending_approval') + count('username_change') },
        { label: 'Active', value: count('active') },
        { label: 'Suspended', value: count('suspended') },
      ]} />}
      <div className="flex flex-wrap gap-2">
        <label className="text-xs font-bold text-slate-700">Status<select className={input} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{WEBSITE_STATUSES.map((s) => <option key={s} value={s}>{WEBSITE_STATUS_LABEL[s]} ({data?.counts[s] ?? 0})</option>)}<option value="username_change">Username change requested ({data?.counts.username_change ?? 0})</option></select></label>
        <label className="text-xs font-bold text-slate-700">Search<input className={input} value={search} maxLength={80} placeholder="Institute, ID or username" onChange={(e) => setSearch(e.target.value)} /></label>
      </div>
      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-lg p-3 text-sm ${notice.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{notice.text}</p>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      {data && (data.websites.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-600">No institute websites match.</p> : (
        <div className="relative overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Institute</th><th className="p-3">Username</th><th className="p-3">Status</th><th className="p-3">Updated</th><th className="p-3">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{data.websites.map((w) => (
            <tr key={w.instituteId}>
              <td className="p-3">{w.instituteName}<span className="block font-mono text-xs text-slate-500">{w.instituteLoginId}</span></td>
              <td className="p-3 font-mono text-xs">{w.username ?? '—'}{w.requestedUsername && <span className="block font-sans font-bold text-amber-800">requests: {w.requestedUsername}</span>}</td>
              <td className="p-3"><Badge tone={TONE[w.status]}>{WEBSITE_STATUS_LABEL[w.status]}</Badge></td>
              <td className="p-3 text-xs">{dateTimeText(w.updatedAt)}</td>
              <td className="p-3"><div className="flex flex-wrap gap-1.5 text-xs font-bold">
                {w.status === 'active' && w.username && <a href={sitePath(w.username)} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-slate-300 px-2 py-1">Preview</a>}
                {(w.status === 'pending_approval' || (w.status === 'active' && w.requestedUsername)) && <>
                  <button type="button" onClick={() => setPending({ row: w, action: 'approve', reason: '' })} className="rounded-lg bg-emerald-700 px-2 py-1 text-white">Approve</button>
                  <button type="button" onClick={() => setPending({ row: w, action: 'reject', reason: '' })} className="rounded-lg border border-rose-300 px-2 py-1 text-rose-700">Reject</button>
                </>}
                {w.status === 'active' && <button type="button" onClick={() => setPending({ row: w, action: 'suspend', reason: '' })} className="rounded-lg border border-rose-300 px-2 py-1 text-rose-700">Suspend</button>}
                {w.status === 'suspended' && <button type="button" onClick={() => setPending({ row: w, action: 'restore', reason: '' })} className="rounded-lg border border-slate-300 px-2 py-1">Restore</button>}
              </div></td>
            </tr>
          ))}</tbody></table></div>
      ))}
      {pending && (
        <form className="space-y-2 rounded-xl border border-brand-200 bg-brand-50/40 p-4" onSubmit={(e) => { e.preventDefault(); void decide(); }} aria-label="Confirm website decision">
          <p className="text-sm font-bold text-eltnoy-navy-800">{pending.action === 'approve' ? `Approve ${pending.row.requestedUsername ?? pending.row.username} for ${pending.row.instituteName}? The website goes live at /i/${pending.row.requestedUsername ?? pending.row.username}.` : `${pending.action[0].toUpperCase()}${pending.action.slice(1)} the website of ${pending.row.instituteName}`}</p>
          {pending.action !== 'approve' && <label className="block text-xs font-bold text-slate-700">Reason (10–500 characters, shown to the institute)<textarea className={input} rows={2} value={pending.reason} onChange={(e) => setPending({ ...pending, reason: e.target.value })} /></label>}
          <div className="flex gap-2"><button type="submit" disabled={pending.action !== 'approve' && pending.reason.trim().length < 10} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Confirm</button><button type="button" onClick={() => setPending(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold">Cancel</button></div>
        </form>
      )}
    </section>
  );
};

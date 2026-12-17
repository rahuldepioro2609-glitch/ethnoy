// Super Admin: one Institute's Settings & Support records — document statuses, verification certificates and
// compliance records. Shown inside the Institutional verification tab (no second admin system). The server decides
// every action (Super Admin only) and refuses a certificate unless the institute is institutionally verified.
import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../api';
import { COMPLIANCE_CATEGORIES, COMPLIANCE_STATUSES, COMPLIANCE_STATUS_LABEL, DOCUMENT_STATUS_LABEL, OVERALL_COMPLIANCE_LABEL } from '../../utils/instituteSettings';
import { COMPLIANCE_TONE, DOCUMENT_TONE, VERIFICATION_LABEL, dateText, dateTimeText } from '../../utils/settingsView';
import { Badge } from '../workspace/finance/parts';
import type { SettingsOverview } from '../workspace/settings/settingsApi';

type AdminOverview = SettingsOverview & { complianceHistory: Array<{ id: string; category: string; status: string; validTill: string | null; reason: string; decidedAt: string | null }> };
const input = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const errorText = (error: unknown) => (error instanceof Error ? error.message : 'The request could not be completed.');

export const InstituteSettingsAdminPanel: React.FC<{ institutionId: string; onClose: () => void }> = ({ institutionId, onClose }) => {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [validTill, setValidTill] = useState('');
  const [revoke, setRevoke] = useState<{ id: string; reason: string } | null>(null);
  const [record, setRecord] = useState({ category: COMPLIANCE_CATEGORIES[0].key as string, status: 'compliant', validTill: '', reason: '' });

  const load = useCallback(async () => {
    setError(null);
    try { setData(await apiRequest<AdminOverview>(`/api/admin/institute-settings/${encodeURIComponent(institutionId)}`)); } catch (e) { setError(errorText(e)); }
  }, [institutionId]);
  useEffect(() => { void load(); }, [load]);

  const act = async (work: () => Promise<unknown>, success: string) => {
    setBusy(true); setNotice(null);
    try { await work(); setNotice({ ok: true, text: success }); await load(); return true; } catch (e) { setNotice({ ok: false, text: errorText(e) }); return false; } finally { setBusy(false); }
  };
  if (error) return <section className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900" role="alert">{error} <button type="button" className="font-bold underline" onClick={() => void load()}>Try again</button></section>;
  if (!data) return <p className="text-sm text-slate-600" role="status">Loading organisation settings…</p>;
  const current = data.certificates.find((c) => c.status === 'valid');
  const canIssue = data.verification.status === 'verified' && !current;

  return (
    <section className="space-y-4 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm" aria-label={`Settings and compliance for ${data.institute.name}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h3 className="text-lg font-extrabold text-eltnoy-navy-800">{data.institute.name}</h3><p className="text-xs text-slate-500">{data.institute.loginId} · {VERIFICATION_LABEL[data.verification.status] ?? data.verification.status}</p></div>
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700">Close</button>
      </div>
      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-lg p-3 text-sm ${notice.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{notice.text}</p>}

      <div>
        <h4 className="text-sm font-extrabold text-slate-800">Documents</h4>
        <p className="text-xs text-slate-500">Verify or reject each document in the Organisation documents tab.</p>
        <ul className="mt-2 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
          {[...data.documents, ...data.identityAssets].map((doc) => <li key={doc.category} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5"><span>{doc.category}</span><Badge tone={DOCUMENT_TONE[doc.status]}>{DOCUMENT_STATUS_LABEL[doc.status]}</Badge></li>)}
        </ul>
      </div>

      <div>
        <h4 className="text-sm font-extrabold text-slate-800">Verification certificates</h4>
        {data.certificates.length === 0 ? <p className="text-xs text-slate-500">None issued.</p> : (
          <ul className="mt-2 space-y-1 text-sm">
            {data.certificates.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5">
                <span className="font-mono text-xs">{c.code}</span>
                <span className="text-xs text-slate-600">Issued {dateText(c.issuedAt)} · valid till {dateText(c.validTill)}{c.revokedAt ? ` · revoked ${dateText(c.revokedAt)}` : ''}</span>
                <Badge tone={c.status === 'valid' ? 'green' : 'red'}>{c.status === 'valid' ? 'Valid' : c.status === 'revoked' ? 'Revoked' : 'Expired'}</Badge>
                {c.status === 'valid' && <button type="button" disabled={busy} onClick={() => setRevoke({ id: c.id, reason: '' })} className="text-xs font-bold text-rose-700">Revoke</button>}
              </li>
            ))}
          </ul>
        )}
        {revoke && (
          <form className="mt-2 space-y-2 rounded-lg border border-rose-200 bg-rose-50 p-3" onSubmit={(event) => { event.preventDefault(); void act(() => apiRequest(`/api/admin/institute-certificates/${encodeURIComponent(revoke.id)}/revoke`, { method: 'POST', body: JSON.stringify({ reason: revoke.reason.trim() }) }), 'Certificate revoked. The public check now shows it as revoked.').then((ok) => { if (ok) setRevoke(null); }); }}>
            <label className="block text-xs font-bold text-slate-700">Reason for revoking (10–500 characters)<textarea className={input} rows={2} value={revoke.reason} onChange={(event) => setRevoke({ ...revoke, reason: event.target.value })} /></label>
            <div className="flex gap-2"><button type="submit" disabled={busy || revoke.reason.trim().length < 10} className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">Revoke certificate</button><button type="button" onClick={() => setRevoke(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold">Cancel</button></div>
          </form>
        )}
        {canIssue ? (
          <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void act(() => apiRequest(`/api/admin/institute-settings/${encodeURIComponent(institutionId)}/certificates`, { method: 'POST', body: JSON.stringify({ validTill }) }), 'Verification certificate issued.').then((ok) => { if (ok) setValidTill(''); }); }}>
            <label className="text-xs font-bold text-slate-700">Valid till<input type="date" className={input} min={data.today} value={validTill} onChange={(event) => setValidTill(event.target.value)} /></label>
            <button type="submit" disabled={busy || !validTill} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Issue certificate</button>
          </form>
        ) : !current && <p className="mt-2 text-xs text-slate-500">A certificate can be issued only after the institute is institutionally verified (and not suspended).</p>}
      </div>

      <div>
        <h4 className="text-sm font-extrabold text-slate-800">Compliance &amp; approvals <Badge tone={data.compliance.overall === 'compliant' ? 'green' : data.compliance.overall === 'action_required' ? 'red' : 'slate'}>{OVERALL_COMPLIANCE_LABEL[data.compliance.overall]}</Badge></h4>
        <ul className="mt-2 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
          {data.compliance.items.map((item) => <li key={item.category} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5"><span>{COMPLIANCE_CATEGORIES.find((c) => c.key === item.category)?.label}</span><Badge tone={COMPLIANCE_TONE[item.status] ?? 'slate'}>{COMPLIANCE_STATUS_LABEL[item.status] ?? item.status}</Badge></li>)}
        </ul>
        <form className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-slate-200 p-3 md:grid-cols-4" aria-label="Record compliance" onSubmit={(event) => { event.preventDefault(); void act(() => apiRequest(`/api/admin/institute-settings/${encodeURIComponent(institutionId)}/compliance`, { method: 'POST', body: JSON.stringify({ category: record.category, status: record.status, reason: record.reason.trim(), ...(record.validTill ? { validTill: record.validTill } : {}) }) }), 'Compliance record saved. Earlier records are kept.').then((ok) => { if (ok) setRecord({ ...record, reason: '', validTill: '' }); }); }}>
          <label className="text-xs font-bold text-slate-700">Category<select className={input} value={record.category} onChange={(event) => setRecord({ ...record, category: event.target.value })}>{COMPLIANCE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-700">Status<select className={input} value={record.status} onChange={(event) => setRecord({ ...record, status: event.target.value, validTill: ['compliant', 'approved'].includes(event.target.value) ? record.validTill : '' })}>{COMPLIANCE_STATUSES.map((s) => <option key={s} value={s}>{COMPLIANCE_STATUS_LABEL[s]}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-700">Valid till (optional)<input type="date" className={input} min={data.today} disabled={!['compliant', 'approved'].includes(record.status)} value={record.validTill} onChange={(event) => setRecord({ ...record, validTill: event.target.value })} /></label>
          <label className="text-xs font-bold text-slate-700 md:col-span-4">Reason / evidence (10–500 characters, shown to the institute)<textarea className={input} rows={2} value={record.reason} onChange={(event) => setRecord({ ...record, reason: event.target.value })} /></label>
          <div className="md:col-span-4"><button type="submit" disabled={busy || record.reason.trim().length < 10} className="rounded-lg bg-blue-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Save compliance record</button></div>
        </form>
        {data.complianceHistory.length > 0 && (
          <details className="mt-2 text-xs"><summary className="cursor-pointer font-bold text-slate-700">History ({data.complianceHistory.length})</summary>
            <ol className="mt-2 space-y-1">{data.complianceHistory.map((h) => <li key={h.id} className="rounded bg-slate-50 p-2">{dateTimeText(h.decidedAt)} · {COMPLIANCE_CATEGORIES.find((c) => c.key === h.category)?.label} · {COMPLIANCE_STATUS_LABEL[h.status]}{h.validTill ? ` (till ${dateText(h.validTill)})` : ''} · {h.reason}</li>)}</ol>
          </details>
        )}
      </div>
    </section>
  );
};

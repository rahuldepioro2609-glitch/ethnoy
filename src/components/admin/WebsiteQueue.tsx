// Super Admin: institute websites — activation and username-change approvals, custom domain mapping,
// ₹20,000 white-label branding removal verification, suspension and restore, preview link.
import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../api';
import {
  SECTION_KEYS, SITE_TEMPLATE_META, WEBSITE_STATUSES, WEBSITE_STATUS_LABEL, siteUrl, subdomainUrl,
  type SiteTemplate, type WebsiteStatus,
} from '../../utils/instituteWebsite';
import { type DisclosedSurfaceHostnames } from '../../utils/surfaceNavigation';
import { dateTimeText } from '../../utils/settingsView';
import { Badge } from '../workspace/finance/parts';
import { InstituteSite, type SiteData, type SiteExam, type SiteListing } from '../site/InstituteSite';
import { LiveMetricStrip } from './LiveMetricStrip';

interface Row {
  instituteId: string;
  instituteName: string;
  instituteLoginId: string;
  username: string | null;
  requestedUsername: string | null;
  status: WebsiteStatus;
  siteTemplate?: SiteTemplate;
  customDomain?: string | null;
  customDomainStatus?: string;
  customDomainUtr?: string | null;
  brandingRemoved?: boolean;
  brandingRemovalStatus?: string;
  brandingRemovalUtr?: string | null;
  updatedAt: string | null;
}

interface AdminSiteDetail {
  website: {
    username: string | null; requestedUsername: string | null; status: WebsiteStatus;
    title: string; tagline: string; about: string; siteTemplate?: SiteTemplate;
    customDomain?: string | null; customDomainStatus?: string; brandingRemoved?: boolean;
    socialLinks: Record<string, string>; importantLinks: Array<{ label: string; url: string }>;
    showSections: Record<string, boolean>;
  };
  media: Array<{ id: string; kind: string }>;
  notices: Array<{ id: string; title: string; body: string; linkUrl: string; published: boolean; publishedAt: string | null }>;
  facts: SiteData['institute'];
  examinations?: SiteExam[];
  listings?: SiteListing[];
}

function toAdminPreviewData(detail: AdminSiteDetail): SiteData {
  const w = detail.website;
  const media = (kind: string) => detail.media.filter((m) => m.kind === kind);
  return {
    site: {
      username: w.username ?? w.requestedUsername ?? 'preview', title: w.title, tagline: w.tagline, about: w.about,
      siteTemplate: w.siteTemplate ?? 'institute',
      customDomain: w.customDomainStatus === 'active' ? (w.customDomain ?? null) : null,
      brandingRemoved: Boolean(w.brandingRemoved),
      brandingCompany: { name: 'ELTNOY Pvt Ltd', email: 'support@eltnoy.com' },
      socialLinks: w.socialLinks ?? {}, importantLinks: w.importantLinks ?? [],
      showSections: Object.fromEntries(SECTION_KEYS.map((k) => [k, w.showSections?.[k] !== false])),
    },
    institute: detail.facts,
    media: { logo: media('logo')[0]?.id ?? null, banner: media('banner')[0]?.id ?? null, gallery: media('gallery').map((m) => m.id), videos: media('video').map((m) => m.id) },
    notices: detail.notices.filter((n) => n.published).map((n) => ({ id: n.id, title: n.title, body: n.body, linkUrl: n.linkUrl, publishedAt: n.publishedAt })),
    examinations: detail.examinations ?? [], listings: detail.listings ?? [],
  };
}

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
  const [busyAddon, setBusyAddon] = useState<string | null>(null);
  const [publicHost, setPublicHost] = useState('eltnoy.com');
  const [previewState, setPreviewState] = useState<{ row: Row; loading: boolean; error: string | null; detail: AdminSiteDetail | null } | null>(null);
  useEffect(() => {
    apiRequest<{ hostnames: DisclosedSurfaceHostnames }>('/api/surface-hostnames')
      .then(({ hostnames }) => { if (hostnames.marketing) setPublicHost(hostnames.marketing); })
      .catch(() => undefined);
  }, []);
  const openAdminPreview = async (row: Row) => {
    setPreviewState({ row, loading: true, error: null, detail: null });
    try {
      const detail = await apiRequest<AdminSiteDetail>(`/api/admin/websites/${encodeURIComponent(row.instituteId)}`);
      setPreviewState({ row, loading: false, error: null, detail });
    } catch (e) {
      setPreviewState({ row, loading: false, error: errorText(e), detail: null });
    }
  };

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

  const decideCustomDomain = async (row: Row, decision: 'active' | 'rejected') => {
    setBusyAddon(`domain:${row.instituteId}`);
    setNotice(null);
    try {
      await apiRequest(`/api/admin/websites/${encodeURIComponent(row.instituteId)}/custom-domain`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setNotice({ ok: true, text: `${row.instituteName}: custom domain ${row.customDomain ?? ''} ${decision === 'active' ? 'activated' : 'rejected'}.` });
      await load();
    } catch (e) { setNotice({ ok: false, text: errorText(e) }); } finally { setBusyAddon(null); }
  };

  const decideBrandingRemoval = async (row: Row, decision: 'approved' | 'rejected') => {
    setBusyAddon(`brand:${row.instituteId}`);
    setNotice(null);
    try {
      await apiRequest(`/api/admin/websites/${encodeURIComponent(row.instituteId)}/branding-removal`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setNotice({ ok: true, text: `${row.instituteName}: ₹20,000 white-label branding removal ${decision}.` });
      await load();
    } catch (e) { setNotice({ ok: false, text: errorText(e) }); } finally { setBusyAddon(null); }
  };

  const count = (key: string) => data?.counts[key] ?? 0;
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="websites-heading">
      <div>
        <h2 id="websites-heading" className="text-lg font-extrabold text-eltnoy-navy-800">Institute websites</h2>
        <p className="text-sm text-slate-600">Approve website activation, username changes, custom domain requests, and ₹20,000 white-label ELTNOY branding removal requests.</p>
      </div>
      {data && <LiveMetricStrip items={[
        { label: 'Total websites', value: WEBSITE_STATUSES.reduce((total, key) => total + count(key), 0) },
        { label: 'Pending approval', value: count('pending_approval') + count('username_change') },
        { label: 'Active', value: count('active') },
        { label: 'Suspended', value: count('suspended') },
      ]} />}
      <div className="flex flex-wrap gap-2">
        <label className="text-xs font-bold text-slate-700">Status<select className={input} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{WEBSITE_STATUSES.map((s) => <option key={s} value={s}>{WEBSITE_STATUS_LABEL[s]} ({data?.counts[s] ?? 0})</option>)}<option value="username_change">Username change requested ({data?.counts.username_change ?? 0})</option></select></label>
        <label className="text-xs font-bold text-slate-700">Search<input className={input} value={search} maxLength={80} placeholder="Institute, ID, username or domain" onChange={(e) => setSearch(e.target.value)} /></label>
      </div>
      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-lg p-3 text-sm ${notice.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{notice.text}</p>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      {data && (data.websites.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-600">No institute websites match.</p> : (
        <div className="relative overflow-x-auto"><table className="w-full min-w-[880px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Institute</th><th className="p-3">Subdomain &amp; Template</th><th className="p-3">Custom Domain / White-Label</th><th className="p-3">Status</th><th className="p-3">Updated</th><th className="p-3">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{data.websites.map((w) => {
            const tpl = (w.siteTemplate && w.siteTemplate in SITE_TEMPLATE_META ? w.siteTemplate : 'institute') as SiteTemplate;
            return (
              <tr key={w.instituteId} className="align-top">
                <td className="p-3">{w.instituteName}<span className="block font-mono text-xs text-slate-500">{w.instituteLoginId}</span></td>
                <td className="p-3 text-xs">
                  <span className="font-mono font-bold text-brand-800">{w.username ? subdomainUrl(w.username) : '—'}</span>
                  {w.requestedUsername && <span className="block font-sans font-bold text-amber-800">requests: {w.requestedUsername}</span>}
                  <span className="mt-1 inline-block rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">{SITE_TEMPLATE_META[tpl].label}</span>
                </td>
                <td className="p-3 text-xs space-y-1.5">
                  {w.customDomain ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                      <div className="font-mono font-bold text-slate-800">{w.customDomain}</div>
                      <div className="text-[11px] text-slate-500">Domain: <strong className="capitalize">{w.customDomainStatus}</strong>{w.customDomainUtr ? ` · UTR ${w.customDomainUtr}` : ''}</div>
                      {w.customDomainStatus === 'requested' && (
                        <div className="mt-1 flex gap-1.5">
                          <button type="button" disabled={busyAddon === `domain:${w.instituteId}`} onClick={() => void decideCustomDomain(w, 'active')} className="rounded bg-emerald-700 px-2 py-0.5 text-[11px] font-bold text-white">Approve Domain</button>
                          <button type="button" disabled={busyAddon === `domain:${w.instituteId}`} onClick={() => void decideCustomDomain(w, 'rejected')} className="rounded border border-rose-300 px-2 py-0.5 text-[11px] font-bold text-rose-700">Reject</button>
                        </div>
                      )}
                    </div>
                  ) : <div className="text-[11px] text-slate-400">No custom domain</div>}
                  {w.brandingRemoved ? (
                    <span className="inline-block rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-700">White-Label Active (₹20,000 Paid)</span>
                  ) : w.brandingRemovalStatus === 'pending_verification' ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2">
                      <div className="font-bold text-amber-900">₹20,000 Branding Removal Requested</div>
                      {w.brandingRemovalUtr && <div className="font-mono text-[11px] text-amber-800">UTR: {w.brandingRemovalUtr}</div>}
                      <div className="mt-1 flex gap-1.5">
                        <button type="button" disabled={busyAddon === `brand:${w.instituteId}`} onClick={() => void decideBrandingRemoval(w, 'approved')} className="rounded bg-emerald-700 px-2 py-0.5 text-[11px] font-bold text-white">Approve White-Label</button>
                        <button type="button" disabled={busyAddon === `brand:${w.instituteId}`} onClick={() => void decideBrandingRemoval(w, 'rejected')} className="rounded border border-rose-300 px-2 py-0.5 text-[11px] font-bold text-rose-700">Reject</button>
                      </div>
                    </div>
                  ) : <div className="text-[11px] text-slate-500">ELTNOY Pvt Ltd branding active</div>}
                </td>
                <td className="p-3"><Badge tone={TONE[w.status]}>{WEBSITE_STATUS_LABEL[w.status]}</Badge></td>
                <td className="p-3 text-xs">{dateTimeText(w.updatedAt)}</td>
                <td className="p-3"><div className="flex flex-wrap gap-1.5 text-xs font-bold">
                  <button type="button" onClick={() => void openAdminPreview(w)} className="rounded-lg border border-brand-300 bg-brand-50 px-2 py-1 text-brand-800 hover:bg-brand-100">Preview</button>
                  {w.status === 'active' && w.username && <a href={siteUrl(w.username, publicHost)} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-slate-300 px-2 py-1 text-slate-700">Open Live</a>}
                  {(w.status === 'pending_approval' || (w.status === 'active' && w.requestedUsername)) && <>
                    <button type="button" onClick={() => setPending({ row: w, action: 'approve', reason: '' })} className="rounded-lg bg-emerald-700 px-2 py-1 text-white">Approve</button>
                    <button type="button" onClick={() => setPending({ row: w, action: 'reject', reason: '' })} className="rounded-lg border border-rose-300 px-2 py-1 text-rose-700">Reject</button>
                  </>}
                  {w.status === 'active' && <button type="button" onClick={() => setPending({ row: w, action: 'suspend', reason: '' })} className="rounded-lg border border-rose-300 px-2 py-1 text-rose-700">Suspend</button>}
                  {w.status === 'suspended' && <button type="button" onClick={() => setPending({ row: w, action: 'restore', reason: '' })} className="rounded-lg border border-slate-300 px-2 py-1">Restore</button>}
                </div></td>
              </tr>
            );
          })}</tbody></table></div>
      ))}
      {pending && (
        <form className="space-y-2 rounded-xl border border-brand-200 bg-brand-50/40 p-4" onSubmit={(e) => { e.preventDefault(); void decide(); }} aria-label="Confirm website decision">
          <p className="text-sm font-bold text-eltnoy-navy-800">{pending.action === 'approve' ? `Approve ${pending.row.requestedUsername ?? pending.row.username} for ${pending.row.instituteName}? The website goes live at https://${publicHost}/i/${pending.row.requestedUsername ?? pending.row.username}.` : `${pending.action[0].toUpperCase()}${pending.action.slice(1)} the website of ${pending.row.instituteName}`}</p>
          {pending.action !== 'approve' && <label className="block text-xs font-bold text-slate-700">Reason (10–500 characters, shown to the institute)<textarea className={input} rows={2} value={pending.reason} onChange={(e) => setPending({ ...pending, reason: e.target.value })} /></label>}
          <div className="flex gap-2"><button type="submit" disabled={pending.action !== 'approve' && pending.reason.trim().length < 10} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Confirm</button><button type="button" onClick={() => setPending(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold">Cancel</button></div>
        </form>
      )}
      {previewState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" role="dialog" aria-modal="true" aria-label={`Preview ${previewState.row.instituteName}`}>
          <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3">
              <div>
                <h3 className="text-sm font-extrabold text-eltnoy-navy-800">Admin Preview — {previewState.row.instituteName}</h3>
                <p className="text-xs text-slate-500">{previewState.row.username ? siteUrl(previewState.row.username, publicHost) : 'Not published yet'}</p>
              </div>
              <div className="flex items-center gap-2">
                {previewState.row.status === 'active' && previewState.row.username && (
                  <a href={siteUrl(previewState.row.username, publicHost)} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white">Open Live Website</a>
                )}
                <button type="button" onClick={() => setPreviewState(null)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700">Close</button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto bg-slate-100 p-3">
              {previewState.loading && <div className="rounded-xl bg-white p-10 text-center text-sm text-slate-600">Loading institute website preview…</div>}
              {previewState.error && <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-900">{previewState.error}</div>}
              {previewState.detail && (
                <div className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-sm">
                  <InstituteSite preview data={toAdminPreviewData(previewState.detail)} candidatePortal={`https://${publicHost}/login/candidate`} mediaUrl={(id) => `/api/admin/websites/${encodeURIComponent(previewState.row.instituteId)}/media/${encodeURIComponent(id)}/content`} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

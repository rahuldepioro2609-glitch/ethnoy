// Institute Workspace → My Website. Manages the Institute's public website (eltnoy.com/i/<username>), rendered by the
// shared template. Every action calls the real API; the website goes live only after ELTNOY approval.
import React, { useEffect, useRef, useState } from 'react';
import { Bell, Calendar, CheckCircle2, Copy, ExternalLink, Eye, FileText, Globe, Image as ImageIcon, IndianRupee, Layout, Link2, Lock, Megaphone, Monitor, Palette, Plus, RefreshCw, RotateCcw, Search, Send, Settings as SettingsIcon, ShieldCheck, Smartphone, Sparkles, ToggleRight, Trash2, Upload, XCircle } from 'lucide-react';
import { apiRequest } from '../../../api';
import {
  BRANDING_REMOVAL_FEE_PAISE, CUSTOM_DOMAIN_FEE_PAISE, SECTION_KEYS, SECTION_LABEL, SITE_TEMPLATES, SITE_TEMPLATE_META, SOCIAL_KEYS, WEBSITE_STATUS_LABEL, checkUsername, sitePath, siteUrl, subdomainUrl, type SiteTemplate, type WebsiteStatus,
} from '../../../utils/instituteWebsite';
import {
  DEFAULT_PORTAL_CONTROLS, DEFAULT_WEBSITE_THEME, WEBSITE_THEME_PRESETS, defaultBuilderContent, evaluateFormLimitStatus, resolvePortalControls, resolveWebsiteTheme,
  type BuilderContentPayload, type BuilderPortalControls, type BuilderPortalFeesConfig, type BuilderPortalFormLimitRule, type BuilderPortalFormLimits, type BuilderPortalFormToggles, type BuilderThemeConfig, type OrgTypeCode, type ProgramApplicationCounts, type ProgramLimitFormKey, type TemplateFamily,
} from '../../../utils/websiteBuilder';
import { urlForSurface, type DisclosedSurfaceHostnames } from '../../../utils/surfaceNavigation';
import { dateText, dateTimeText } from '../../../utils/settingsView';
import { Badge, ErrorBox, Panel, Skeleton } from '../finance/parts';
import { useWorkspaceResource } from '../useWorkspaceResource';
import { uploadFile } from '../settings/settingsApi';
import { InstituteSite, type SiteData, type SiteExam, type SiteListing } from '../../site/InstituteSite';
import { VisualBuilderEditor } from './VisualBuilderEditor';

interface Website {
  username: string | null; requestedUsername: string | null; status: WebsiteStatus; statusReason: string;
  title: string; tagline: string; about: string; siteTemplate?: SiteTemplate;
  customDomain?: string | null; customDomainStatus?: string; customDomainFeePaise?: number; customDomainUtr?: string | null;
  brandingRemoved?: boolean; brandingRemovalStatus?: string; brandingRemovalFeePaise?: number;
  brandingRemovalUtr?: string | null; brandingRemovalPayerName?: string | null; brandingRemovalPaymentDate?: string | null; brandingRemovalNote?: string;
  socialLinks: Record<string, string>; importantLinks: Array<{ label: string; url: string }>; showSections: Record<string, boolean>;
  version: number; activatedAt: string | null; updatedAt: string | null;
}
const formatRupees = (paise: number) => `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
interface Payload {
  website: Website; media: Array<{ id: string; kind: string; mediaType?: string; sizeBytes: number; uploadedAt: string | null }>;
  notices: Array<{ id: string; title: string; body: string; linkUrl: string; published: boolean; publishedAt: string | null; updatedAt: string | null }>;
  events: Array<{ id: string; action: string; side: string; username: string | null; message: string; at: string | null }>;
  facts: SiteData['institute']; uploads: { enabled: boolean; maxBytes: number; maxVideoBytes: number; maxVideos: number }; examinations: SiteExam[]; listings: SiteListing[];
  programApplicationCounts?: ProgramApplicationCounts;
}
interface BuilderState {
  instituteCode: string | null;
  organizationTypeCode: OrgTypeCode;
  templateFamily: TemplateFamily;
  publishStatus: string;
  completion: { percent: number; missingItems: string[]; readyForSubmission: boolean };
  draft: BuilderContentPayload;
  programApplicationCounts?: ProgramApplicationCounts;
}
type Tab = 'setup' | 'notices' | 'controls' | 'builder' | 'content' | 'appearance' | 'preview' | 'settings';
const STATUS_TONE: Record<WebsiteStatus, 'green' | 'amber' | 'red' | 'slate'> = { draft: 'slate', pending_approval: 'amber', active: 'green', rejected: 'red', suspended: 'red' };
const EVENT_LABEL: Record<string, string> = { username_requested: 'Username requested', activation_requested: 'Sent for ELTNOY approval', approved: 'Approved by ELTNOY', rejected: 'Not approved by ELTNOY', suspended: 'Suspended by ELTNOY', restored: 'Restored by ELTNOY', unpublished: 'Taken offline by the organisation' };
const input = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const errorText = (error: unknown) => (error instanceof Error ? error.message : 'The request could not be completed.');

export const MyWebsiteSection: React.FC<{ onOpenPublishRequest?: () => void }> = ({ onOpenPublishRequest }) => {
  const resource = useWorkspaceResource<Payload>('/api/center/website');
  const builderRes = useWorkspaceResource<BuilderState>('/api/center/website-builder');
  const [tab, setTab] = useState<Tab>('setup');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [host, setHost] = useState('eltnoy.com');
  const [candidatePortal, setCandidatePortal] = useState(() => (
    typeof window !== 'undefined' ? `${window.location.origin}/login/candidate` : '/login/candidate'
  ));
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const fallback = `${window.location.origin}/login/candidate`;
    apiRequest<{ hostnames: DisclosedSurfaceHostnames }>('/api/surface-hostnames')
      .then(({ hostnames }) => {
        if (hostnames.marketing) setHost(hostnames.marketing);
        setCandidatePortal(urlForSurface(fallback, 'exam', hostnames) ?? fallback);
      })
      .catch(() => {
        setCandidatePortal(fallback);
      });
  }, []);
  const data = resource.state.status === 'success' ? resource.state.data : null;
  const builder = builderRes.state.status === 'success' ? builderRes.state.data : null;
  const reloadAll = () => { resource.reload(); builderRes.reload(); };
  const done = (text: string) => { setNotice({ ok: true, text }); reloadAll(); };
  const fail = (error: unknown) => setNotice({ ok: false, text: errorText(error) });
  const publishedNoticeCount = data?.notices.filter((n) => n.published).length ?? 0;
  const tabs: Array<[Tab, string, React.ReactNode]> = [
    ['setup', 'Website Setup', <Globe key="s" className="h-4 w-4" />],
    ['notices', `Upload Notification${data ? ` (${publishedNoticeCount})` : ''}`, <Bell key="n" className="h-4 w-4" />],
    ['controls', 'Forms, Limits & Fees', <ToggleRight key="f" className="h-4 w-4" />],
    ['builder', 'Visual Website Editor', <Sparkles key="b" className="h-4 w-4" />],
    ['content', 'Website Info & Links', <Layout key="c" className="h-4 w-4" />],
    ['appearance', 'Theme & Photos', <Palette key="a" className="h-4 w-4" />],
    ['preview', 'Live Preview', <Eye key="p" className="h-4 w-4" />],
    ['settings', 'Settings & White-Label', <SettingsIcon key="t" className="h-4 w-4" />],
  ];
  const liveCounts = data?.programApplicationCounts ?? builder?.programApplicationCounts ?? { scholarship: 0, job: 0, freeEducation: 0 };
  const livePublicHref = data?.website.status === 'active'
    ? (data.website.customDomainStatus === 'active' && data.website.customDomain
      ? `https://${data.website.customDomain.replace(/^https?:\/\//i, '')}`
      : (data.website.username ? siteUrl(data.website.username, host) : null))
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">Manage your live website information, upload notifications, open/close forms, add custom forms, fees, theme colors, and photos anytime — updates publish live immediately. Logo, Organisation Name &amp; Registration Number are locked to ELTNOY Super Admin.</p>
          {builder?.instituteCode && (
            <p className="mt-1 text-xs font-semibold text-brand-800">
              Organisation ID: <span className="font-mono font-black">{builder.instituteCode}</span> · Completion: <strong>{builder.completion.percent}%</strong>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenPublishRequest && (
            <button type="button" onClick={onOpenPublishRequest} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-brand-600">
              <Send className="h-3.5 w-3.5" /> Website Publish Request
            </button>
          )}
          <button type="button" onClick={() => { setNotice(null); reloadAll(); }} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700"><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Refresh</button>
        </div>
      </div>
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/70 via-white to-brand-50/60 p-3.5 shadow-2xs">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONE[data.website.status]}>{WEBSITE_STATUS_LABEL[data.website.status]}</Badge>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">Self-Service · Instant Live Sync</span>
              {livePublicHref && (
                <a href={livePublicHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-extrabold text-brand-800 underline decoration-brand-300 hover:text-brand-600">
                  <Globe className="h-3.5 w-3.5" /> {livePublicHref.replace(/^https?:\/\//i, '')}
                </a>
              )}
            </div>
            <p className="text-xs text-slate-600">
              Live Applications Received — Scholarship: <strong className="text-slate-900">{liveCounts.scholarship}</strong> · Jobs: <strong className="text-slate-900">{liveCounts.job}</strong> · Free Education: <strong className="text-slate-900">{liveCounts.freeEducation}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => { setTab('notices'); setNotice(null); }} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-brand-600">
              <Bell className="h-3.5 w-3.5" /> + Upload Notification
            </button>
            <button type="button" onClick={() => { setTab('controls'); setNotice(null); }} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-600">
              <FileText className="h-3.5 w-3.5" /> Manage Forms &amp; Fees
            </button>
            <button type="button" onClick={() => setTab('builder')} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-brand-300 hover:text-brand-800">Edit Sections</button>
            <button type="button" onClick={() => setTab('appearance')} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-brand-300 hover:text-brand-800">Theme &amp; Photos</button>
          </div>
        </div>
      )}
      <div role="tablist" aria-label="Website sections" className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map(([key, label, icon]) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setTab(key); setNotice(null); }} className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold ${tab === key ? 'border-brand-600 text-brand-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{icon}{label}</button>)}
      </div>
      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-xl border p-3 text-sm ${notice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>{notice.text}</p>}
      {resource.state.status === 'loading' && <Skeleton rows={6} label="Loading website" />}
      {resource.state.status === 'error' && <ErrorBox message={`Website could not be loaded: ${resource.state.message}`} onRetry={reloadAll} />}
      {data && tab === 'setup' && <SetupTab data={data} host={host} done={done} fail={fail} />}
      {data && tab === 'notices' && <NotificationsTab data={data} host={host} done={done} fail={fail} />}
      {data && tab === 'builder' && (
        <VisualBuilderEditor
          builder={builder}
          media={data.media}
          fallbackName={data.facts?.name ?? data.website.title}
          done={done}
          fail={fail}
          uploadsEnabled={data.uploads.enabled}
          onMediaUploaded={() => reloadAll()}
          onOpenPublishRequest={onOpenPublishRequest}
        />
      )}
      {data && tab === 'controls' && <FormsAndFeesTab data={data} builder={builder} done={done} fail={fail} />}
      {data && tab === 'content' && <ContentTab data={data} done={done} fail={fail} onOpenNotices={() => { setTab('notices'); setNotice(null); }} />}
      {data && tab === 'appearance' && <AppearanceTab data={data} builder={builder} done={done} fail={fail} />}
      {data && tab === 'preview' && <PreviewTab data={data} builder={builder} host={host} candidatePortal={candidatePortal} />}
      {data && tab === 'settings' && <SettingsTab data={data} done={done} fail={fail} />}
    </div>
  );
};

type TabProps = { data: Payload; done: (text: string) => void; fail: (error: unknown) => void };

const SetupTab: React.FC<TabProps & { host: string }> = ({ data, host, done, fail }) => {
  const site = data.website;
  const [value, setValue] = useState(site.requestedUsername ?? site.username ?? '');
  const [check, setCheck] = useState<{ state: 'idle' | 'checking' | 'ok' | 'bad'; text: string }>({ state: 'idle', text: '' });
  const [busy, setBusy] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<SiteTemplate>(site.siteTemplate ?? 'institute');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [customDomain, setCustomDomain] = useState(site.customDomain ?? '');
  const [customDomainUtr, setCustomDomainUtr] = useState('');
  const [submittingDomain, setSubmittingDomain] = useState(false);
  useEffect(() => {
    const local = checkUsername(value);
    if (!value.trim()) { setCheck({ state: 'idle', text: '' }); return; }
    if (!local.ok) { setCheck({ state: 'bad', text: local.reason }); return; }
    if (local.username === site.username || local.username === site.requestedUsername) { setCheck({ state: 'ok', text: local.username === site.username ? 'This is your current username.' : 'Already requested.' }); return; }
    setCheck({ state: 'checking', text: 'Checking…' });
    const timer = window.setTimeout(() => {
      apiRequest<{ available: boolean; reason?: string }>(`/api/center/website/username-check?username=${encodeURIComponent(local.username)}`)
        .then((r) => setCheck(r.available ? { state: 'ok', text: 'Username available' } : { state: 'bad', text: r.reason ?? 'Not available.' }))
        .catch(() => setCheck({ state: 'bad', text: 'Could not check the username.' }));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [value, site.username, site.requestedUsername]);
  const normalised = checkUsername(value);
  const shown = normalised.ok ? normalised.username : site.username;
  const act = async (work: () => Promise<unknown>, text: string) => { setBusy(true); try { await work(); done(text); } catch (e) { fail(e); } finally { setBusy(false); } };
  const canSave = check.state === 'ok' && normalised.ok && normalised.username !== site.username && normalised.username !== site.requestedUsername && site.status !== 'pending_approval' && site.status !== 'suspended';

  const saveTemplate = async (tpl: SiteTemplate) => {
    setSelectedTemplate(tpl);
    setSavingTemplate(true);
    try {
      await apiRequest('/api/center/website/content', {
        method: 'PUT',
        body: JSON.stringify({ title: site.title, tagline: site.tagline, about: site.about, socialLinks: site.socialLinks, importantLinks: site.importantLinks, showSections: site.showSections, siteTemplate: tpl, version: site.version }),
      });
      done(`Website design template switched to ${SITE_TEMPLATE_META[tpl].label}.`);
    } catch (e) { fail(e); } finally { setSavingTemplate(false); }
  };

  const requestCustomDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingDomain(true);
    try {
      await apiRequest('/api/center/website/custom-domain', {
        method: 'POST',
        body: JSON.stringify({ customDomain: customDomain.trim().toLowerCase(), utrNumber: customDomainUtr.trim() }),
      });
      setCustomDomainUtr('');
      done('Custom domain mapping request submitted to ELTNOY.');
    } catch (err) { fail(err); } finally { setSubmittingDomain(false); }
  };

  return (
    <div className="space-y-4">
      <Panel title="Organization Website Design Template" description="Dedicated website designs for School, NGO, Hospital, and Organisation so you do not need any separate website.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SITE_TEMPLATES.map((tpl) => {
            const meta = SITE_TEMPLATE_META[tpl];
            const active = selectedTemplate === tpl;
            return (
              <button key={tpl} type="button" disabled={savingTemplate} onClick={() => void saveTemplate(tpl)} className={`rounded-xl border-2 p-3 text-left transition ${active ? 'border-brand-600 bg-brand-50/70' : 'border-slate-200 bg-white hover:border-brand-300'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-eltnoy-navy-800">{meta.label}</span>
                  {active && <CheckCircle2 className="h-4 w-4 text-brand-700 shrink-0" />}
                </div>
                <p className="mt-1 text-xs text-slate-600">{meta.summary}</p>
              </button>
            );
          })}
        </div>
      </Panel>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Panel title="Starter Subdomain & URL Setup" description="Start on www.<name>.eltnoy.com and upgrade to your own domain anytime.">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm"><span className="font-semibold text-slate-700">Status:</span><Badge tone={STATUS_TONE[site.status]}>{WEBSITE_STATUS_LABEL[site.status]}</Badge>{site.activatedAt && <span className="text-xs text-slate-500">Live since {dateText(site.activatedAt)}</span>}</div>
          {site.statusReason && (site.status === 'rejected' || site.status === 'suspended') && <p className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-900"><span className="font-bold">ELTNOY: </span>{site.statusReason}</p>}
          <label className="block text-xs font-bold text-slate-700">Website username *
            <input className={input} value={value} maxLength={40} autoComplete="off" spellCheck={false} onChange={(event) => setValue(event.target.value)} aria-describedby="username-check" />
          </label>
          <p id="username-check" aria-live="polite" className={`mt-1 flex items-center gap-1 text-xs font-semibold ${check.state === 'ok' ? 'text-emerald-700' : check.state === 'bad' ? 'text-rose-700' : 'text-slate-500'}`}>{check.state === 'ok' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}{check.state === 'bad' && <XCircle className="h-3.5 w-3.5" aria-hidden="true" />}{check.text}</p>
          {shown && (
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50/70 p-3">
                <div className="min-w-0"><p className="text-[11px] font-bold uppercase text-brand-700">Starter Subdomain</p><p className="break-all text-sm font-extrabold text-brand-900">{subdomainUrl(shown)}</p></div>
                <button type="button" aria-label="Copy subdomain" onClick={() => void navigator.clipboard?.writeText(`https://${subdomainUrl(shown)}`).then(() => done('Subdomain copied.')).catch(() => undefined)} className="rounded-lg border border-brand-200 bg-white p-2 text-brand-700"><Copy className="h-4 w-4" aria-hidden="true" /></button>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <div className="min-w-0"><p className="text-[11px] font-semibold text-slate-500">Direct Portal URL</p><p className="break-all text-xs font-bold text-slate-800">{siteUrl(shown, host)}</p></div>
                <button type="button" aria-label="Copy website address" onClick={() => void navigator.clipboard?.writeText(siteUrl(shown, host)).then(() => done('Address copied.')).catch(() => undefined)} className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700"><Copy className="h-3.5 w-3.5" aria-hidden="true" /></button>
              </div>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={!canSave || busy} onClick={() => void act(() => apiRequest('/api/center/website/username', { method: 'POST', body: JSON.stringify({ username: value }) }), site.status === 'active' ? 'Username change sent to ELTNOY. Your current address stays live until it is approved.' : 'Username saved.')} className="rounded-lg border border-brand-700 px-4 py-2 text-sm font-bold text-brand-800 disabled:opacity-50">{site.status === 'active' ? 'Request username change' : 'Save username'}</button>
            {(site.status === 'draft' || site.status === 'rejected') && <button type="button" disabled={busy || !(site.requestedUsername || site.username)} onClick={() => void act(() => apiRequest('/api/center/website/activate', { method: 'POST', body: '{}' }), 'Website sent to ELTNOY for approval. You will be notified of the decision.')} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />Save &amp; Activate Website</button>}
          </div>
          {site.status === 'pending_approval' && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Waiting for ELTNOY approval of <span className="font-bold">{site.requestedUsername ?? site.username}</span>.</p>}
          {site.status === 'active' && site.requestedUsername && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Username change to <span className="font-bold">{site.requestedUsername}</span> is waiting for ELTNOY approval.</p>}
        </Panel>
        <div className="space-y-4">
          <Panel title="Attach Own Custom Domain (Extra Charge)" description={`Connect your own domain for ${formatRupees(site.customDomainFeePaise || CUSTOM_DOMAIN_FEE_PAISE)}.`}>
            {site.customDomain && (
              <div className="mb-3 rounded-xl border border-brand-100 bg-brand-50/50 p-2.5 text-xs">
                <div className="font-bold text-brand-900 font-mono">{site.customDomain}</div>
                <div className="text-slate-600 capitalize">Status: <strong>{(site.customDomainStatus ?? 'none').replace(/_/g, ' ')}</strong>{site.customDomainUtr ? ` · UTR ${site.customDomainUtr}` : ''}</div>
              </div>
            )}
            <form onSubmit={requestCustomDomain} className="space-y-2 text-xs">
              <label className="block font-bold text-slate-700">Custom Domain *<input className={input} required value={customDomain} onChange={(e) => setCustomDomain(e.target.value)} placeholder="www.yourschool.com" /></label>
              <label className="block font-bold text-slate-700">Payment UTR ({formatRupees(site.customDomainFeePaise || CUSTOM_DOMAIN_FEE_PAISE)}) *<input className={input} required minLength={6} value={customDomainUtr} onChange={(e) => setCustomDomainUtr(e.target.value)} placeholder="Enter UPI / Bank UTR" /></label>
              <button type="submit" disabled={submittingDomain} className="rounded-lg bg-brand-700 px-3 py-2 font-bold text-white disabled:opacity-50">{submittingDomain ? 'Submitting…' : 'Request Custom Domain'}</button>
            </form>
          </Panel>
          <Panel title="History">
            {data.events.length ? <ol className="space-y-2 text-sm">{data.events.map((e) => <li key={e.id}><span className="font-semibold text-slate-800">{EVENT_LABEL[e.action] ?? e.action}</span>{e.username && <span className="text-slate-500"> · {e.username}</span>}<span className="block text-xs text-slate-500">{dateTimeText(e.at)}{e.message ? ` — ${e.message}` : ''}</span></li>)}</ol> : <p className="text-sm text-slate-500">No website activity yet.</p>}
          </Panel>
        </div>
      </div>
    </div>
  );
};

const ContentTab: React.FC<TabProps & { onOpenNotices?: () => void }> = ({ data, done, fail, onOpenNotices }) => {
  const site = data.website;
  const [form, setForm] = useState({ title: site.title, tagline: site.tagline, about: site.about, socialLinks: { ...site.socialLinks } as Record<string, string>, importantLinks: [...site.importantLinks] });
  const [saving, setSaving] = useState(false);
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true);
    try {
      await apiRequest('/api/center/website/content', { method: 'PUT', body: JSON.stringify({ ...form, socialLinks: Object.fromEntries(SOCIAL_KEYS.map((k) => [k, (form.socialLinks[k] ?? '').trim()])), showSections: site.showSections, version: site.version }) });
      done('Website content saved.');
    } catch (e) { fail(e); } finally { setSaving(false); }
  };
  const publishedCount = data.notices.filter((n) => n.published).length;
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Panel title="Website information" description="Edit tagline, about text, social links, and important links anytime — changes go live immediately. Organisation Name, Logo & Registration Number are locked to Super Admin.">
        <form onSubmit={(event) => void save(event)} className="space-y-3" aria-label="Website information">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-700">
              <span className="inline-flex items-center gap-1"><Lock className="h-3.5 w-3.5 text-amber-700" /> Organisation / Website Name (Locked)</span>
              <input className={`${input} cursor-not-allowed bg-slate-100 text-slate-600`} value={form.title || data.facts?.name || ''} readOnly disabled />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              <span className="inline-flex items-center gap-1"><Lock className="h-3.5 w-3.5 text-amber-700" /> Registration Number (Locked)</span>
              <input className={`${input} cursor-not-allowed bg-slate-100 font-mono text-slate-600`} value={data.facts?.registrationNumber || 'Verified by ELTNOY Super Admin'} readOnly disabled />
            </label>
            <p className="text-[11px] font-medium text-amber-900 sm:col-span-2">Logo, Organisation Name, and Registration Number are protected identity fields. Contact ELTNOY Super Admin if you ever need to change them.</p>
          </div>
          <label className="block text-xs font-bold text-slate-700">Tagline<input className={input} maxLength={200} value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} /></label>
          <label className="block text-xs font-bold text-slate-700">About the organisation<textarea className={input} rows={5} maxLength={5000} value={form.about} onChange={(e) => setForm({ ...form, about: e.target.value })} /></label>
          <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-2"><legend className="text-xs font-bold text-slate-700">Social media (https:// links)</legend>
            {SOCIAL_KEYS.map((key) => <label key={key} className="text-xs font-semibold capitalize text-slate-600">{key === 'x' ? 'X' : key}<input className={input} type="url" value={form.socialLinks[key] ?? ''} placeholder="https://" onChange={(e) => setForm({ ...form, socialLinks: { ...form.socialLinks, [key]: e.target.value } })} /></label>)}
          </fieldset>
          <fieldset className="space-y-2"><legend className="text-xs font-bold text-slate-700">Important links (up to 10)</legend>
            {form.importantLinks.map((link, index) => (
              <div key={index} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
                <input aria-label={`Link ${index + 1} label`} className={input} value={link.label} maxLength={80} placeholder="Label" onChange={(e) => setForm({ ...form, importantLinks: form.importantLinks.map((l, i) => (i === index ? { ...l, label: e.target.value } : l)) })} />
                <input aria-label={`Link ${index + 1} address`} className={input} type="url" value={link.url} placeholder="https://" onChange={(e) => setForm({ ...form, importantLinks: form.importantLinks.map((l, i) => (i === index ? { ...l, url: e.target.value } : l)) })} />
                <button type="button" aria-label={`Remove link ${index + 1}`} onClick={() => setForm({ ...form, importantLinks: form.importantLinks.filter((_, i) => i !== index) })} className="mt-1 rounded-lg border border-slate-300 px-2 text-slate-600"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            ))}
            {form.importantLinks.length < 10 && <button type="button" onClick={() => setForm({ ...form, importantLinks: [...form.importantLinks, { label: '', url: '' }] })} className="inline-flex items-center gap-1 text-xs font-bold text-brand-700"><Plus className="h-3.5 w-3.5" aria-hidden="true" />Add link</button>}
          </fieldset>
          <button type="submit" disabled={saving} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save website information'}</button>
        </form>
      </Panel>
      <Panel title="Website Notifications & Circulars" description="Use the dedicated Upload Notification workspace for quick templates, circular image uploads, and live preview.">
        <div className="space-y-3">
          <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-700 text-white">
                  <Bell className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-brand-950">{publishedCount} Live Notification{publishedCount === 1 ? '' : 's'}</p>
                  <p className="text-xs text-slate-600">{data.notices.length - publishedCount} draft · Instant sync to your website</p>
                </div>
              </div>
              {onOpenNotices && (
                <button type="button" onClick={onOpenNotices} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-brand-600">
                  <Plus className="h-3.5 w-3.5" /> Upload Notification
                </button>
              )}
            </div>
          </div>
          {data.notices.slice(0, 5).length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {data.notices.slice(0, 5).map((n) => (
                <li key={n.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900">{n.title}</p>
                    <p className="text-[11px] text-slate-500">{n.published ? `Live · ${dateText(n.publishedAt)}` : 'Draft'}</p>
                  </div>
                  <Badge tone={n.published ? 'green' : 'slate'}>{n.published ? 'Live' : 'Draft'}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">No notifications uploaded yet.</p>
          )}
        </div>
      </Panel>
    </div>
  );
};

const NOTICE_CATEGORIES = [
  { id: 'general', label: 'General Notice', prefix: '', badge: 'NOTICE', tone: 'bg-slate-700' },
  { id: 'scholarship', label: 'Scholarship', prefix: 'Scholarship Notice: ', badge: 'SCHOLARSHIP', tone: 'bg-emerald-700' },
  { id: 'job', label: 'Job / Bharti', prefix: 'Job Vacancy: ', badge: 'RECRUITMENT', tone: 'bg-sky-700' },
  { id: 'admit_card', label: 'Admit Card', prefix: 'Admit Card Released: ', badge: 'ADMIT CARD', tone: 'bg-amber-600' },
  { id: 'result', label: 'Result', prefix: 'Result Declared: ', badge: 'RESULT', tone: 'bg-purple-700' },
  { id: 'event', label: 'Event / Camp', prefix: 'Event Update: ', badge: 'EVENT', tone: 'bg-rose-600' },
] as const;

const NOTICE_QUICK_TEMPLATES = [
  {
    label: 'Scholarship Exam',
    category: 'scholarship' as const,
    title: 'Scholarship Examination 2027 – Online Application Open',
    body: 'Eligible students can apply online before the last date. Check eligibility, syllabus, and exam date on the portal.',
  },
  {
    label: 'Job / Bharti Vacancy',
    category: 'job' as const,
    title: 'Job Recruitment – Coordinator & Staff Vacancy Notification',
    body: 'Applications are invited for eligible candidates. Review post details, qualification criteria, and apply online.',
  },
  {
    label: 'Admit Card Out',
    category: 'admit_card' as const,
    title: 'Admit Card Released – Download Hall Ticket Now',
    body: 'Registered candidates can download their Admit Card using their Registration Number and Mobile / DOB from Student Login.',
  },
  {
    label: 'Result Declared',
    category: 'result' as const,
    title: 'Examination Result & Merit List Declared',
    body: 'Candidates can check their scorecard and merit status online. Shortlisted students will receive further instructions.',
  },
];

const NotificationsTab: React.FC<TabProps & { host: string }> = ({ data, host, done, fail }) => {
  const empty = { id: '', title: '', body: '', linkUrl: '', publish: true };
  const [form, setForm] = useState(empty);
  const [category, setCategory] = useState<(typeof NOTICE_CATEGORIES)[number]['id']>('general');
  const [saving, setSaving] = useState(false);
  const [uploadingCircular, setUploadingCircular] = useState(false);
  const [uploadedPreviewId, setUploadedPreviewId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const selectedCat = NOTICE_CATEGORIES.find((c) => c.id === category) ?? NOTICE_CATEGORIES[0];
  const publicSlug = data.website.username || data.website.requestedUsername || '';

  const applyTemplate = (tpl: (typeof NOTICE_QUICK_TEMPLATES)[number]) => {
    setCategory(tpl.category);
    setForm((prev) => ({
      ...prev,
      title: tpl.title,
      body: tpl.body,
      publish: true,
    }));
  };

  const handleCircularUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      fail(new Error('Please choose a PNG or JPG image for the notice/circular. For PDFs, upload to Google Drive and paste the https:// link below.'));
      return;
    }
    if (file.size > data.uploads.maxBytes) {
      fail(new Error('The image is larger than 5 MB. Please upload a smaller circular image.'));
      return;
    }
    setUploadingCircular(true);
    try {
      const response = await fetch('/api/center/website/media?kind=gallery', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: file,
      });
      const body = (await response.json().catch(() => ({}))) as { id?: string; media?: { id?: string }; error?: string };
      if (!response.ok) {
        throw new Error(body.error || `Upload failed (${response.status}).`);
      }
      const mediaId = body.media?.id || body.id;
      if (mediaId) {
        setUploadedPreviewId(mediaId);
        if (publicSlug) {
          const cleanHost = (host || 'eltnoy.com').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
          const publicMediaUrl = `https://${cleanHost}/api/public/sites/${encodeURIComponent(publicSlug)}/media/${encodeURIComponent(mediaId)}`;
          setForm((prev) => ({ ...prev, linkUrl: publicMediaUrl }));
        }
      }
      done('Circular image uploaded and attached to your notification!');
    } catch (e) {
      fail(e);
    } finally {
      setUploadingCircular(false);
    }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanTitle = form.title.trim();
    if (cleanTitle.length < 4) {
      fail(new Error('Notification title must be at least 4 characters.'));
      return;
    }
    const cleanLink = form.linkUrl.trim();
    if (cleanLink && !/^https:\/\//i.test(cleanLink)) {
      fail(new Error('Attachment / link URL must start with https:// (or leave it blank).'));
      return;
    }
    setSaving(true);
    try {
      const payload = JSON.stringify({
        title: cleanTitle,
        body: form.body.trim(),
        linkUrl: cleanLink,
        publish: form.publish,
      });
      if (form.id) {
        await apiRequest(`/api/center/website/notices/${encodeURIComponent(form.id)}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest('/api/center/website/notices', { method: 'POST', body: payload });
      }
      setForm(empty);
      setUploadedPreviewId(null);
      setCategory('general');
      done(form.publish ? 'Notification published live on your website!' : 'Notification saved as a draft.');
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  };

  const publishedCount = data.notices.filter((n) => n.published).length;
  const draftCount = data.notices.length - publishedCount;
  const filteredNotices = data.notices.filter((n) => {
    if (statusFilter === 'published' && !n.published) return false;
    if (statusFilter === 'draft' && n.published) return false;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return n.title.toLowerCase().includes(q) || (n.body || '').toLowerCase().includes(q);
  });

  const todayLabel = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      {/* Left: Easy 1-Screen Notification Uploader */}
      <Panel
        title={form.id ? 'Edit Website Notification' : 'Upload New Notification / Circular'}
        description="Publish announcements, scholarship alerts, job/bharti notices, admit cards, or circular images directly to your live website Notification Box."
      >
        {/* 1-Click Quick Templates */}
        <div className="mb-4">
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">Quick 1-Click Templates</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {NOTICE_QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50/70 px-3 py-1 text-xs font-bold text-brand-800 transition hover:bg-brand-100"
              >
                <Sparkles className="h-3 w-3 text-brand-600" /> {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={(event) => void save(event)} className="space-y-3.5" aria-label={form.id ? 'Edit notification' : 'Upload notification'}>
          {/* Category Pills */}
          <div>
            <p className="text-xs font-bold text-slate-700">1. Notification Type</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {NOTICE_CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                      active
                        ? 'border-brand-700 bg-brand-700 text-white shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title */}
          <label className="block text-xs font-bold text-slate-700">
            <span className="flex items-center justify-between">
              <span>2. Notification Headline *</span>
              <span className="font-mono text-[11px] font-normal text-slate-500">{form.title.length}/160</span>
            </span>
            <input
              className={input}
              required
              minLength={4}
              maxLength={160}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Scholarship Exam 2027 Last Date Extended till 30 Jan"
            />
          </label>

          {/* Details */}
          <label className="block text-xs font-bold text-slate-700">
            3. Full Details / Instructions (optional)
            <textarea
              className={input}
              rows={3}
              maxLength={3000}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              placeholder="Write exam dates, eligibility, venue, or step-by-step instructions for students & applicants…"
            />
          </label>

          {/* Circular Image Upload + PDF/Link Paste */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-slate-800">4. Attach Circular Image or PDF / Form Link (optional)</p>
                <p className="text-[11px] text-slate-500">Upload a JPG/PNG notice image directly OR paste any https:// PDF / Google Drive link.</p>
              </div>
              {data.uploads.enabled && publicSlug && (
                <button
                  type="button"
                  disabled={uploadingCircular}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-brand-300 bg-white px-3 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-50 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" /> {uploadingCircular ? 'Uploading…' : 'Upload Notice Image'}
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                className="sr-only"
                tabIndex={-1}
                accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void handleCircularUpload(file);
                }}
              />
            </div>

            {data.uploads.enabled && publicSlug && (
              <div
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); void handleCircularUpload(e.dataTransfer.files[0]); }}
                className={`rounded-xl border border-dashed p-3 text-center transition ${dragging ? 'border-brand-600 bg-brand-50' : 'border-slate-300 bg-white'}`}
              >
                <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600">
                  <ImageIcon className="h-4 w-4 text-brand-600" /> Drag &amp; drop a circular/poster image (PNG/JPG, max 5 MB)
                </p>
              </div>
            )}

            {uploadedPreviewId && (
              <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-2">
                <img
                  src={`/api/center/website/media/${encodeURIComponent(uploadedPreviewId)}/content`}
                  alt="Uploaded circular preview"
                  className="h-12 w-12 rounded-lg border border-white object-cover"
                />
                <div className="min-w-0 flex-1 text-xs">
                  <p className="font-bold text-emerald-900">Circular image attached</p>
                  <p className="truncate text-[11px] text-emerald-700">Visitors can click this notification to view the full circular.</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setUploadedPreviewId(null); setForm((prev) => ({ ...prev, linkUrl: '' })); }}
                  className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700"
                >
                  Clear
                </button>
              </div>
            )}

            <label className="block text-xs font-bold text-slate-700">
              Document / PDF / Webpage Link (https://)
              <input
                className={input}
                type="url"
                maxLength={300}
                value={form.linkUrl}
                onChange={(e) => setForm({ ...form, linkUrl: e.target.value })}
                placeholder="https://drive.google.com/... or leave blank"
              />
            </label>
          </div>

          {/* Publish Toggle */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5">
            <div>
              <p className="text-xs font-extrabold text-slate-900">Publish Live on Website Immediately</p>
              <p className="text-[11px] text-slate-600">Appears instantly in your website&apos;s Notification Box &amp; Latest Updates marquee.</p>
            </div>
            <input
              type="checkbox"
              checked={form.publish}
              onChange={(e) => setForm({ ...form, publish: e.target.checked })}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>

          {/* Live Preview Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Live Website Preview</p>
            <div className="mt-2 flex items-start justify-between gap-3 rounded-xl border border-emerald-100 bg-[#F8FBF9] p-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase text-white ${selectedCat.tone}`}>
                    {selectedCat.badge}
                  </span>
                  <span className="text-[10px] font-bold text-slate-500">{todayLabel}</span>
                  {form.linkUrl.trim() && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">
                      <Link2 className="h-2.5 w-2.5" /> Attachment
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm font-extrabold text-slate-900">
                  {form.title.trim() || 'Your notification headline will appear here…'}
                </p>
                {form.body.trim() && (
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{form.body.trim()}</p>
                )}
              </div>
              <span className="shrink-0 rounded-full bg-brand-700 px-3 py-1 text-[11px] font-extrabold text-white">
                View
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-brand-600 disabled:opacity-50"
            >
              <Megaphone className="h-4 w-4" />
              {saving ? 'Publishing…' : form.id ? 'Update Notification' : form.publish ? 'Publish Notification Live' : 'Save as Draft'}
            </button>
            {form.id && (
              <button
                type="button"
                onClick={() => { setForm(empty); setUploadedPreviewId(null); setCategory('general'); }}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </Panel>

      {/* Right: Manage Existing Notifications */}
      <Panel
        title={`Uploaded Notifications (${data.notices.length})`}
        description="Search, edit, hide/publish, or remove notices anytime."
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search notifications…"
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
              {([
                ['all', `All (${data.notices.length})`],
                ['published', `Live (${publishedCount})`],
                ['draft', `Draft (${draftCount})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-md px-2.5 py-1 transition ${statusFilter === key ? 'bg-white text-brand-800 shadow-2xs' : 'text-slate-600'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredNotices.length > 0 ? (
            <ul className="space-y-2.5">
              {filteredNotices.map((n) => (
                <li key={n.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 transition hover:border-brand-200 hover:bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={n.published ? 'green' : 'slate'}>{n.published ? 'Live' : 'Draft'}</Badge>
                        <span className="text-[11px] text-slate-500">
                          {n.published ? `Published ${dateText(n.publishedAt)}` : `Updated ${dateText(n.updatedAt)}`}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-extrabold text-slate-900">{n.title}</p>
                      {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{n.body}</p>}
                      {n.linkUrl && (
                        <a
                          href={n.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" /> Open Attachment / Link
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setForm({ id: n.id, title: n.title, body: n.body, linkUrl: n.linkUrl, publish: n.published });
                        setUploadedPreviewId(null);
                      }}
                      className="rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-brand-800 hover:bg-brand-100"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void apiRequest(`/api/center/website/notices/${encodeURIComponent(n.id)}`, { method: 'PUT', body: JSON.stringify({ title: n.title, body: n.body, linkUrl: n.linkUrl, publish: !n.published }) }).then(() => done(n.published ? 'Notification hidden (moved to draft).' : 'Notification published live!')).catch(fail)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-50"
                    >
                      {n.published ? 'Unpublish' : 'Publish Live'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void apiRequest(`/api/center/website/notices/${encodeURIComponent(n.id)}/remove`, { method: 'POST', body: '{}' }).then(() => done('Notification removed.')).catch(fail)}
                      className="ml-auto rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-700 hover:bg-rose-100"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <Bell className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm font-bold text-slate-700">No notifications found</p>
              <p className="mt-0.5 text-xs text-slate-500">Use the form on the left or pick a 1-click template to publish your first notice.</p>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
};

const AppearanceTab: React.FC<TabProps & { builder: BuilderState | null }> = ({ data, builder, done, fail }) => {
  const refs = useRef<Record<string, HTMLInputElement | null>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [theme, setTheme] = useState<BuilderThemeConfig>(() => resolveWebsiteTheme(builder?.draft?.theme));
  const [savingTheme, setSavingTheme] = useState(false);

  useEffect(() => {
    setTheme(resolveWebsiteTheme(builder?.draft?.theme));
  }, [builder]);

  const saveTheme = async (nextTheme: BuilderThemeConfig = theme) => {
    setSavingTheme(true);
    try {
      const orgCode: OrgTypeCode = builder?.organizationTypeCode ?? (data.website.siteTemplate === 'ngo' ? 'ET-002' : data.website.siteTemplate === 'hospital' ? 'ET-003' : 'ET-001');
      const templateFamily: TemplateFamily = builder?.templateFamily ?? 'premium_modern';
      const baseDraft = builder?.draft ?? defaultBuilderContent(orgCode, data.facts?.name ?? data.website.title ?? 'Organization');
      const cleanedTheme = resolveWebsiteTheme(nextTheme);
      await apiRequest('/api/center/website-builder/draft', {
        method: 'PUT',
        body: JSON.stringify({
          organizationTypeCode: orgCode,
          templateFamily,
          ...baseDraft,
          theme: cleanedTheme,
        }),
      });
      setTheme(cleanedTheme);
      done('Website theme colors & mission photo updated immediately.');
    } catch (e) {
      fail(e);
    } finally {
      setSavingTheme(false);
    }
  };

  const upload = async (kind: 'logo' | 'banner' | 'gallery' | 'video', file: File | undefined) => {
    if (!file) return;
    const isVideo = kind === 'video';
    const supported = isVideo ? ['video/mp4', 'video/webm'].includes(file.type) : ['image/png', 'image/jpeg'].includes(file.type);
    if (!supported) { fail(new Error(isVideo ? 'Choose an MP4 or WebM video.' : 'Choose a PNG or JPG image.')); return; }
    const maxBytes = isVideo ? data.uploads.maxVideoBytes : data.uploads.maxBytes;
    if (file.size > maxBytes) { fail(new Error(isVideo ? 'The video is larger than 50 MB.' : 'The image is larger than 5 MB.')); return; }
    if (kind === 'gallery' && current(kind).length >= 12) { fail(new Error('The photo gallery can contain at most 12 images.')); return; }
    if (isVideo && current(kind).length >= data.uploads.maxVideos) { fail(new Error(`An organisation can have at most ${data.uploads.maxVideos} videos.`)); return; }
    setBusy(kind);
    try {
      await uploadFile(`/api/center/website/media?kind=${kind}`, 'POST', file);
      done(isVideo ? 'Video uploaded.' : kind === 'gallery' ? 'Image added to the gallery.' : `${kind === 'logo' ? 'Logo' : 'Banner'} updated.`);
    } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const remove = (id: string) => void apiRequest(`/api/center/website/media/${encodeURIComponent(id)}/remove`, { method: 'POST', body: '{}' }).then(() => done('Media removed.')).catch(fail);
  const current = (kind: string) => data.media.filter((m) => m.kind === kind);
  const selectablePhotos = data.media.filter((m) => m.kind !== 'video' && m.kind !== 'logo');

  const picker = (kind: 'logo' | 'banner' | 'gallery' | 'video', video = false) => (
    <div
      onDragOver={(event) => { event.preventDefault(); setDragging(kind); }}
      onDragLeave={() => setDragging(null)}
      onDrop={(event) => { event.preventDefault(); setDragging(null); void upload(kind, event.dataTransfer.files[0]); }}
      className={`mt-3 rounded-xl border border-dashed p-4 text-center transition ${dragging === kind ? 'border-brand-600 bg-brand-50' : 'border-slate-300 bg-slate-50'}`}
    >
      <Upload className="mx-auto h-5 w-5 text-brand-700" aria-hidden="true" />
      <p className="mt-1 text-xs font-semibold text-slate-700">Drag &amp; drop or choose a file</p>
      <button type="button" disabled={busy !== null || (kind === 'gallery' && current(kind).length >= 12) || (kind === 'video' && current(kind).length >= data.uploads.maxVideos)} onClick={() => refs.current[kind]?.click()} className="mt-2 rounded-lg border border-brand-300 bg-white px-3 py-1.5 text-xs font-bold text-brand-800 disabled:opacity-50">
        {busy === kind ? 'Uploading…' : 'Choose file'}
      </button>
      <input ref={(element) => { refs.current[kind] = element; }} type="file" className="sr-only" tabIndex={-1} aria-label={`Choose ${kind} ${video ? 'video' : 'image'}`} accept={video ? 'video/mp4,video/webm,.mp4,.webm' : 'image/png,image/jpeg,.png,.jpg,.jpeg'} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void upload(kind, file); }} />
      <p className="mt-1 text-[11px] text-slate-500">{video ? 'MP4 or WebM · max 50 MB · 4 videos' : 'PNG or JPG · max 5 MB'}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <Panel
        title="Website Theme Colors"
        description="Default theme matches ELTNOY Purple (#351078) & Green (#15945B). Pick a preset or custom colors anytime — live website updates immediately."
      >
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {WEBSITE_THEME_PRESETS.map((preset) => {
            const active =
              theme.primaryColor.toLowerCase() === preset.primaryColor.toLowerCase() &&
              theme.accentColor.toLowerCase() === preset.accentColor.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setTheme((prev) => ({ ...prev, primaryColor: preset.primaryColor, secondaryColor: preset.secondaryColor, accentColor: preset.accentColor }))}
                className={`rounded-xl border-2 p-2.5 text-left transition ${active ? 'border-brand-600 bg-brand-50/70 shadow-xs' : 'border-slate-200 bg-white hover:border-slate-300'}`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="h-5 w-5 rounded-full border border-black/10" style={{ backgroundColor: preset.primaryColor }} />
                  <span className="h-5 w-5 rounded-full border border-black/10" style={{ backgroundColor: preset.secondaryColor }} />
                  <span className="h-5 w-5 rounded-full border border-black/10" style={{ backgroundColor: preset.accentColor }} />
                </div>
                <p className="mt-2 text-xs font-extrabold text-slate-900">{preset.name}</p>
                <p className="text-[11px] text-slate-500">{preset.description}</p>
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {([
            ['primaryColor', 'Primary Color (Header & Headings)'],
            ['secondaryColor', 'Secondary Color (Gradients & Hover)'],
            ['accentColor', 'Accent / CTA Color (Donate & Badges)'],
          ] as const).map(([key, label]) => (
            <label key={key} className="block rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs font-bold text-slate-700">
              <span>{label}</span>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="color"
                  value={theme[key]}
                  onChange={(e) => setTheme((prev) => ({ ...prev, [key]: e.target.value.toUpperCase() }))}
                  className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5"
                />
                <input
                  type="text"
                  value={theme[key]}
                  maxLength={7}
                  onChange={(e) => setTheme((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-800"
                  placeholder="#351078"
                />
              </div>
            </label>
          ))}
        </div>

        {/* Live Mini Theme Preview */}
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-white" style={{ background: `linear-gradient(90deg, ${theme.primaryColor}, ${theme.secondaryColor})` }}>
            <div className="flex items-center gap-2 text-xs font-extrabold">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: theme.accentColor }} />
              Live Theme Preview — {data.website.title || data.facts?.name || 'Your Website'}
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full px-3 py-1 text-[11px] font-extrabold text-white shadow-xs" style={{ backgroundColor: theme.accentColor }}>Donate Now</span>
              <span className="rounded-full border border-white/30 bg-white/10 px-3 py-1 text-[11px] font-bold text-white">Login</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F7F8FC] px-4 py-3 text-xs">
            <span className="font-semibold text-slate-600">Buttons, top utility strip, donation widgets, and section accents adapt automatically.</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={savingTheme}
                onClick={() => void saveTheme({ ...DEFAULT_WEBSITE_THEME, missionImageId: theme.missionImageId })}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset ELTNOY Default
              </button>
              <button
                type="button"
                disabled={savingTheme}
                onClick={() => void saveTheme(theme)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-brand-600 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> {savingTheme ? 'Saving…' : 'Save Theme Colors'}
              </button>
            </div>
          </div>
        </div>
      </Panel>

      {!data.uploads.enabled && <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Image uploads are switched off on this server until ELTNOY enables private file storage. Your website uses a monogram and ELTNOY gradient in place of uploaded branding.</p>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {(['logo', 'banner', 'gallery'] as const).map((kind) => {
          const isLogoLocked = kind === 'logo';
          return (
            <Panel
              key={kind}
              title={isLogoLocked ? 'Organization Logo (Locked)' : kind === 'banner' ? 'Hero Banner Photo' : 'Gallery Photos (up to 12)'}
              description={isLogoLocked ? 'Protected identity asset — only ELTNOY Super Admin can update or remove your logo.' : 'PNG or JPG, up to 5 MB. Changes show on your live site.'}
            >
              <ul className="grid grid-cols-2 gap-2">{current(kind).map((m) => (
                <li key={m.id} className="relative"><img src={`/api/center/website/media/${encodeURIComponent(m.id)}/content`} alt={`${kind} image`} className={`w-full rounded-lg border border-slate-200 object-cover ${kind === 'logo' ? 'aspect-square object-contain' : 'aspect-video'}`} />
                  {!isLogoLocked && <button type="button" aria-label={`Remove ${kind} image`} onClick={() => remove(m.id)} className="absolute right-1 top-1 rounded-md bg-white/90 p-1 text-rose-700 shadow"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>}</li>
              ))}</ul>
              {!current(kind).length && <p className="text-sm text-slate-500">No image yet.</p>}
              {isLogoLocked ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <span>Logo upload &amp; removal are locked for client login. Contact ELTNOY Super Admin to change your logo.</span>
                </div>
              ) : (data.uploads.enabled && picker(kind))}
            </Panel>
          );
        })}
      </div>

      <Panel title="Mission & About Section Photo" description="Pick any uploaded banner or gallery photograph to feature inside the Mission / About section of your website.">
        {selectablePhotos.length === 0 ? (
          <p className="text-xs text-slate-500">Upload a Hero Banner or Gallery photo above first, then pick it here for your Mission &amp; About section.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2.5">
              {selectablePhotos.map((m) => {
                const active = theme.missionImageId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => void saveTheme({ ...theme, missionImageId: active ? '' : m.id })}
                    className={`relative h-20 w-32 overflow-hidden rounded-xl border-2 transition ${active ? 'border-brand-600 ring-2 ring-brand-500/30' : 'border-slate-200 hover:border-brand-300'}`}
                  >
                    <img src={`/api/center/website/media/${encodeURIComponent(m.id)}/content`} alt={m.kind} className="h-full w-full object-cover" />
                    {active && (
                      <span className="absolute right-1 top-1 rounded-full bg-brand-700 p-0.5 text-white shadow">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {theme.missionImageId && (
              <button type="button" onClick={() => void saveTheme({ ...theme, missionImageId: '' })} className="text-xs font-bold text-rose-700 hover:underline">
                Reset to default mission photo
              </button>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
};



function previewData(data: Payload, builder: BuilderState | null): SiteData {
  const site = data.website;
  const media = (kind: string) => data.media.filter((m) => m.kind === kind);
  return {
    site: {
      username: site.username ?? site.requestedUsername ?? 'preview', title: site.title, tagline: site.tagline, about: site.about,
      siteTemplate: site.siteTemplate ?? 'institute',
      organizationTypeCode: builder?.organizationTypeCode ?? 'ET-001',
      templateFamily: builder?.templateFamily ?? 'premium_modern',
      instituteCode: builder?.instituteCode ?? null,
      builderContent: builder?.draft ?? null,
      customDomain: site.customDomainStatus === 'active' ? site.customDomain : null,
      brandingRemoved: Boolean(site.brandingRemoved),
      brandingCompany: { name: 'ELTNOY Technology', email: 'support@eltnoy.com' },
      socialLinks: site.socialLinks, importantLinks: site.importantLinks, showSections: Object.fromEntries(SECTION_KEYS.map((k) => [k, site.showSections[k] !== false])),
    },
    institute: data.facts, media: { logo: media('logo')[0]?.id ?? null, banner: media('banner')[0]?.id ?? null, gallery: media('gallery').map((m) => m.id), videos: media('video').map((m) => m.id) },
    notices: data.notices.filter((n) => n.published).map((n) => ({ id: n.id, title: n.title, body: n.body, linkUrl: n.linkUrl, publishedAt: n.publishedAt })),
    examinations: data.examinations, listings: data.listings,
    programApplicationCounts: data.programApplicationCounts ?? builder?.programApplicationCounts,
  };
}

const PreviewTab: React.FC<{ data: Payload; builder: BuilderState | null; host: string; candidatePortal: string }> = ({ data, builder, host, candidatePortal }) => {
  const site = data.website;
  const live = site.status === 'active' && site.username;
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-100 bg-white p-3 text-sm">
        <span className="flex items-center gap-2"><Link2 className="h-4 w-4 text-brand-600" aria-hidden="true" />{live ? `${subdomainUrl(site.username!)} (${siteUrl(site.username!, host)})` : 'Not live yet — preview only'}</span>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold">
            <button type="button" onClick={() => setViewport('desktop')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${viewport === 'desktop' ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'}`}><Monitor className="h-3.5 w-3.5" /> Desktop</button>
            <button type="button" onClick={() => setViewport('mobile')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${viewport === 'mobile' ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'}`}><Smartphone className="h-3.5 w-3.5" /> Mobile</button>
          </div>
          {live && <a href={siteUrl(site.username!, host)} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white">Open live website</a>}
        </div>
      </div>
      <div className={`mx-auto overflow-hidden rounded-2xl border border-brand-200 shadow-sm transition-all ${viewport === 'mobile' ? 'max-w-[400px]' : 'w-full'}`}>
        <InstituteSite preview data={previewData(data, builder)} candidatePortal={candidatePortal} mediaUrl={(id) => `/api/center/website/media/${encodeURIComponent(id)}/content`} />
      </div>
    </div>
  );
};

const SettingsTab: React.FC<TabProps> = ({ data, done, fail }) => {
  const site = data.website;
  const [show, setShow] = useState<Record<string, boolean>>(Object.fromEntries(SECTION_KEYS.map((k) => [k, site.showSections[k] !== false])));
  const [utrNumber, setUtrNumber] = useState('');
  const [payerName, setPayerName] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [submittingBranding, setSubmittingBranding] = useState(false);
  const save = () => void apiRequest('/api/center/website/content', { method: 'PUT', body: JSON.stringify({ title: site.title, tagline: site.tagline, about: site.about, socialLinks: site.socialLinks, importantLinks: site.importantLinks, showSections: show, siteTemplate: site.siteTemplate ?? 'institute', version: site.version }) }).then(() => done('Section visibility saved.')).catch(fail);
  const submitBrandingRemoval = async (e: React.FormEvent) => {
    e.preventDefault(); setSubmittingBranding(true);
    try {
      await apiRequest('/api/center/website/branding-removal', { method: 'POST', body: JSON.stringify({ utrNumber: utrNumber.trim(), payerName: payerName.trim(), paymentDate }) });
      setUtrNumber(''); setPayerName('');
      done('₹20,000 white-label branding removal request submitted.');
    } catch (err) { fail(err); } finally { setSubmittingBranding(false); }
  };
  return (
    <div className="space-y-4">
      <Panel title="ELTNOY Technology Header & Footer Branding (₹20,000 White-Label)" description={`ELTNOY Technology logo & email appear in header and footer by default. Pay ${formatRupees(site.brandingRemovalFeePaise || BRANDING_REMOVAL_FEE_PAISE)} to remove ELTNOY branding.`}>
        {site.brandingRemoved ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-900"><ShieldCheck className="h-5 w-5 text-emerald-600" />White-Label Active — ELTNOY Technology header &amp; footer branding removed.</div>
        ) : site.brandingRemovalStatus === 'pending_verification' ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><strong>₹20,000 White-Label Pending Verification</strong> · UTR {site.brandingRemovalUtr} ({site.brandingRemovalPayerName})</div>
        ) : (
          <form onSubmit={submitBrandingRemoval} className="space-y-3 rounded-xl border border-brand-100 bg-brand-50/40 p-3.5 text-xs">
            <div className="flex items-center gap-1.5 font-extrabold text-brand-900"><Sparkles className="h-4 w-4 text-brand-700" />Remove ELTNOY Technology Branding — {formatRupees(site.brandingRemovalFeePaise || BRANDING_REMOVAL_FEE_PAISE)}</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <label className="block font-bold text-slate-700">UTR / Transaction ID *<input className={input} required minLength={6} value={utrNumber} onChange={(e) => setUtrNumber(e.target.value)} placeholder="₹20,000 payment UTR" /></label>
              <label className="block font-bold text-slate-700">Payer Name *<input className={input} required minLength={2} value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="Payer name" /></label>
              <label className="block font-bold text-slate-700">Payment Date *<input className={input} type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} /></label>
            </div>
            <button type="submit" disabled={submittingBranding} className="rounded-lg bg-brand-700 px-4 py-2 font-bold text-white disabled:opacity-50">{submittingBranding ? 'Submitting…' : 'Submit ₹20,000 White-Label Request'}</button>
          </form>
        )}
      </Panel>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title="Website sections" description="Choose which sections appear on your website.">
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">{SECTION_KEYS.filter((key) => key !== 'videos').map((key) => <li key={key}><label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"><input type="checkbox" checked={show[key]} onChange={(e) => setShow({ ...show, [key]: e.target.checked })} />{SECTION_LABEL[key]}</label></li>)}</ul>
          <button type="button" onClick={save} className="mt-3 rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white">Save visibility</button>
        </Panel>
        <Panel title="Website visibility" description="Take the website offline at any time. Publishing again needs ELTNOY approval.">
          <p className="mb-3 text-sm"><Badge tone={STATUS_TONE[site.status]}>{WEBSITE_STATUS_LABEL[site.status]}</Badge></p>
          {(site.status === 'active' || site.status === 'pending_approval') ? <button type="button" onClick={() => { if (window.confirm('Take your website offline? Publishing it again needs ELTNOY approval.')) void apiRequest('/api/center/website/unpublish', { method: 'POST', body: '{}' }).then(() => done('Website taken offline.')).catch(fail); }} className="rounded-lg border border-rose-300 px-4 py-2 text-sm font-bold text-rose-700">Take website offline</button>
            : <p className="text-sm text-slate-500">{site.status === 'suspended' ? 'Your website is suspended by ELTNOY. Contact support.' : 'Your website is not published. Use Website Setup to send it for activation.'}</p>}
        </Panel>
      </div>
    </div>
  );
};

const FORM_TOGGLE_ITEMS: Array<{ key: keyof BuilderPortalFormToggles; label: string; desc: string }> = [
  { key: 'scholarship', label: 'Scholarship Examination Form', desc: 'Online scholarship registration & fee payment portal.' },
  { key: 'freeEducation', label: 'Free Education Programme', desc: 'Free education application form for students.' },
  { key: 'membership', label: 'Become a Member Form', desc: 'Online membership registration form (verification & member login stay accessible).' },
  { key: 'volunteer', label: 'Volunteer Registration Form', desc: 'New volunteer sign-up form (existing volunteer login stays accessible).' },
  { key: 'job', label: 'Job & Recruitment Form', desc: 'Coordinator, educator & staff career applications.' },
  { key: 'internship', label: 'Internship Application Form', desc: 'Student internship registration form.' },
  { key: 'partnership', label: 'Partnership & Organisational Collaboration', desc: 'NGO partnership and school/college MoU forms.' },
  { key: 'donation', label: 'Online Donation Portal', desc: 'Public donation / UPI contribution page.' },
];

const FEE_CONFIG_ITEMS: Array<{ key: keyof BuilderPortalFeesConfig; label: string; defaultHint: string }> = [
  { key: 'scholarshipFeeInr', label: 'Scholarship Form Fee (₹)', defaultHint: 'Default: ₹400' },
  { key: 'membershipFeeInr', label: 'Membership Registration Fee (₹)', defaultHint: 'Overrides paid membership category fee' },
  { key: 'volunteerFeeInr', label: 'Volunteer Registration Fee (₹)', defaultHint: 'Default: ₹500' },
  { key: 'partnershipFeeInr', label: 'Partnership Form Fee (₹)', defaultHint: 'Default: ₹5,000' },
  { key: 'collaborationFeeInr', label: 'Organisational Collaboration Fee (₹)', defaultHint: 'Default: ₹1,000' },
  { key: 'jobFeeInr', label: 'Job / Recruitment Form Fee (₹)', defaultHint: 'Default: ₹0 (Free)' },
];

const FORM_LIMIT_ITEMS: Array<{ key: ProgramLimitFormKey; label: string; desc: string }> = [
  { key: 'scholarship', label: 'Scholarship Form Limit', desc: 'Auto-close scholarship registrations once the seat cap or last date is reached.' },
  { key: 'job', label: 'Job / Recruitment Form Limit', desc: 'Cap total job/recruitment applications and enforce deadline + 1-per-applicant lock.' },
  { key: 'freeEducation', label: 'Free Education Form Limit', desc: 'Control total seats and last date for the Free Education programme.' },
];

const CUSTOM_FORM_TYPES = [
  { id: 'Scholarship / Exam Form', label: 'Scholarship / Exam Form', hint: 'Opens built-in Scholarship application portal if URL is blank.' },
  { id: 'Job / Recruitment Form', label: 'Job / Recruitment Form', hint: 'Opens built-in Job / Recruitment application form if URL is blank.' },
  { id: 'Free Education Form', label: 'Free Education Form', hint: 'Opens built-in Free Education form if URL is blank.' },
  { id: 'Event / General Form', label: 'Event / General Form', hint: 'Great for camps, workshops, or external Google Form links.' },
] as const;

const FormsAndFeesTab: React.FC<TabProps & { builder: BuilderState | null }> = ({ data, builder, done, fail }) => {
  const [controls, setControls] = useState<Required<BuilderPortalControls>>(() => resolvePortalControls(builder?.draft));
  const [feeInputs, setFeeInputs] = useState<Record<string, string>>(() => {
    const resolved = resolvePortalControls(builder?.draft);
    return Object.fromEntries(
      FEE_CONFIG_ITEMS.map(({ key }) => [key, typeof resolved.fees[key] === 'number' ? String(resolved.fees[key]) : '']),
    );
  });
  const [limitInputs, setLimitInputs] = useState<Record<ProgramLimitFormKey, { maxApplications: string; deadline: string; onePerApplicant: boolean }>>(() => {
    const resolved = resolvePortalControls(builder?.draft);
    return {
      scholarship: {
        maxApplications: typeof resolved.limits.scholarship?.maxApplications === 'number' ? String(resolved.limits.scholarship.maxApplications) : '',
        deadline: resolved.limits.scholarship?.deadline ?? '',
        onePerApplicant: resolved.limits.scholarship?.onePerApplicant === true,
      },
      job: {
        maxApplications: typeof resolved.limits.job?.maxApplications === 'number' ? String(resolved.limits.job.maxApplications) : '',
        deadline: resolved.limits.job?.deadline ?? '',
        onePerApplicant: resolved.limits.job?.onePerApplicant === true,
      },
      freeEducation: {
        maxApplications: typeof resolved.limits.freeEducation?.maxApplications === 'number' ? String(resolved.limits.freeEducation.maxApplications) : '',
        deadline: resolved.limits.freeEducation?.deadline ?? '',
        onePerApplicant: resolved.limits.freeEducation?.onePerApplicant === true,
      },
    };
  });
  const [customForm, setCustomForm] = useState({
    name: '',
    category: CUSTOM_FORM_TYPES[0].id as string,
    deadline: '',
    noDeadline: false,
    url: '',
  });
  const [saving, setSaving] = useState(false);
  const [savingCustomForm, setSavingCustomForm] = useState(false);
  const counts: ProgramApplicationCounts = data.programApplicationCounts ?? builder?.programApplicationCounts ?? { scholarship: 0, job: 0, freeEducation: 0 };

  const customFormRows = builder?.draft?.formTables?.table1Rows ?? [];
  const openFormsCount = FORM_TOGGLE_ITEMS.filter(({ key }) => controls.forms[key] !== false).length;

  useEffect(() => {
    const resolved = resolvePortalControls(builder?.draft);
    setControls(resolved);
    setFeeInputs(Object.fromEntries(
      FEE_CONFIG_ITEMS.map(({ key }) => [key, typeof resolved.fees[key] === 'number' ? String(resolved.fees[key]) : '']),
    ));
    setLimitInputs({
      scholarship: {
        maxApplications: typeof resolved.limits.scholarship?.maxApplications === 'number' ? String(resolved.limits.scholarship.maxApplications) : '',
        deadline: resolved.limits.scholarship?.deadline ?? '',
        onePerApplicant: resolved.limits.scholarship?.onePerApplicant === true,
      },
      job: {
        maxApplications: typeof resolved.limits.job?.maxApplications === 'number' ? String(resolved.limits.job.maxApplications) : '',
        deadline: resolved.limits.job?.deadline ?? '',
        onePerApplicant: resolved.limits.job?.onePerApplicant === true,
      },
      freeEducation: {
        maxApplications: typeof resolved.limits.freeEducation?.maxApplications === 'number' ? String(resolved.limits.freeEducation.maxApplications) : '',
        deadline: resolved.limits.freeEducation?.deadline ?? '',
        onePerApplicant: resolved.limits.freeEducation?.onePerApplicant === true,
      },
    });
  }, [builder]);

  const applyPreset = (preset: 'all_open' | 'scholarship_job' | 'all_closed') => {
    if (preset === 'all_open' || preset === 'all_closed') {
      const val = preset === 'all_open';
      setControls((prev) => ({
        ...prev,
        forms: {
          scholarship: val,
          freeEducation: val,
          membership: val,
          volunteer: val,
          job: val,
          internship: val,
          partnership: val,
          donation: val,
        },
      }));
    } else {
      setControls((prev) => ({
        ...prev,
        forms: {
          scholarship: true,
          job: true,
          freeEducation: false,
          membership: false,
          volunteer: false,
          internship: false,
          partnership: false,
          donation: true,
        },
      }));
    }
  };

  const saveDraftPatch = async (patch: Partial<BuilderContentPayload>, successMessage: string) => {
    const orgCode: OrgTypeCode = builder?.organizationTypeCode ?? (data.website.siteTemplate === 'ngo' ? 'ET-002' : data.website.siteTemplate === 'hospital' ? 'ET-003' : 'ET-001');
    const templateFamily: TemplateFamily = builder?.templateFamily ?? 'premium_modern';
    const baseDraft = builder?.draft ?? defaultBuilderContent(orgCode, data.facts?.name ?? data.website.title ?? 'Organization');
    await apiRequest('/api/center/website-builder/draft', {
      method: 'PUT',
      body: JSON.stringify({
        organizationTypeCode: orgCode,
        templateFamily,
        ...baseDraft,
        ...patch,
      }),
    });
    done(successMessage);
  };

  const handleAddCustomForm = async () => {
    const cleanName = customForm.name.trim();
    if (cleanName.length < 3) {
      fail(new Error('Please enter a form title (at least 3 characters).'));
      return;
    }
    const cleanUrl = customForm.url.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      fail(new Error('External form link must start with https:// (or leave blank to use your built-in apply form).'));
      return;
    }
    setSavingCustomForm(true);
    try {
      const orgCode: OrgTypeCode = builder?.organizationTypeCode ?? (data.website.siteTemplate === 'ngo' ? 'ET-002' : data.website.siteTemplate === 'hospital' ? 'ET-003' : 'ET-001');
      const baseDraft = builder?.draft ?? defaultBuilderContent(orgCode, data.facts?.name ?? data.website.title ?? 'Organization');
      const existingTables = baseDraft.formTables ?? {
        table1Title: 'Active Online Application Forms',
        table1Rows: [],
        table2Title: 'Additional Forms & Downloads',
        table2Rows: [],
      };
      const formattedDeadline = customForm.noDeadline
        ? 'Open'
        : (customForm.deadline
          ? new Date(`${customForm.deadline}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          : 'Open');
      const nextRow = {
        id: `form-${Date.now()}`,
        name: cleanName,
        category: customForm.category,
        deadline: formattedDeadline,
        url: cleanUrl,
      };
      await saveDraftPatch(
        {
          formTables: {
            ...existingTables,
            table1Rows: [nextRow, ...(existingTables.table1Rows ?? [])],
          },
        },
        `Form "${cleanName}" added to your live website!`,
      );
      setCustomForm({
        name: '',
        category: CUSTOM_FORM_TYPES[0].id,
        deadline: '',
        noDeadline: false,
        url: '',
      });
    } catch (e) {
      fail(e);
    } finally {
      setSavingCustomForm(false);
    }
  };

  const handleRemoveCustomForm = async (rowId: string) => {
    setSavingCustomForm(true);
    try {
      const orgCode: OrgTypeCode = builder?.organizationTypeCode ?? (data.website.siteTemplate === 'ngo' ? 'ET-002' : data.website.siteTemplate === 'hospital' ? 'ET-003' : 'ET-001');
      const baseDraft = builder?.draft ?? defaultBuilderContent(orgCode, data.facts?.name ?? data.website.title ?? 'Organization');
      const existingTables = baseDraft.formTables;
      if (!existingTables) return;
      await saveDraftPatch(
        {
          formTables: {
            ...existingTables,
            table1Rows: (existingTables.table1Rows ?? []).filter((r) => r.id !== rowId),
          },
        },
        'Custom form removed from your website.',
      );
    } catch (e) {
      fail(e);
    } finally {
      setSavingCustomForm(false);
    }
  };

  const saveControls = async (nextControls: Required<BuilderPortalControls>) => {
    setSaving(true);
    try {
      await saveDraftPatch(
        { portalControls: nextControls },
        'Forms & Fees settings updated and published live immediately!',
      );
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fees: BuilderPortalFeesConfig = {};
    for (const { key } of FEE_CONFIG_ITEMS) {
      const raw = (feeInputs[key] ?? '').trim();
      if (raw !== '') {
        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_000_000) {
          fail(new Error(`Please enter a valid non-negative rupee amount for ${key}.`));
          return;
        }
        fees[key] = Math.round(parsed);
      }
    }
    const limits: BuilderPortalFormLimits = {};
    for (const { key, label } of FORM_LIMIT_ITEMS) {
      const row = limitInputs[key];
      const maxRaw = row.maxApplications.trim();
      let maxApplications: number | null = null;
      if (maxRaw !== '') {
        const parsed = Number(maxRaw);
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 1_000_000) {
          fail(new Error(`Enter a valid positive seat cap (1 to 1,000,000) for ${label}.`));
          return;
        }
        maxApplications = Math.floor(parsed);
      }
      const deadlineRaw = row.deadline.trim();
      if (deadlineRaw && !/^\d{4}-\d{2}-\d{2}$/.test(deadlineRaw)) {
        fail(new Error(`Enter a valid YYYY-MM-DD deadline for ${label}.`));
        return;
      }
      const rule: BuilderPortalFormLimitRule = {
        maxApplications,
        deadline: deadlineRaw || null,
        onePerApplicant: row.onePerApplicant,
      };
      limits[key] = rule;
    }
    void saveControls({
      forms: controls.forms,
      fees,
      limits,
      closedNotice: controls.closedNotice.trim() || DEFAULT_PORTAL_CONTROLS.closedNotice,
    });
  };

  return (
    <div className="space-y-4">
      {/* Quick Add Custom Form to Website */}
      <Panel
        title="Quick Add Form to Live Website"
        description="Publish a new Scholarship, Job/Bharti, Free Education, or Event form listing directly to your website in seconds."
      >
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="space-y-3 rounded-xl border border-emerald-200/80 bg-emerald-50/30 p-4">
            <div>
              <p className="text-xs font-bold text-slate-700">1. Choose Form Type</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {CUSTOM_FORM_TYPES.map((ft) => {
                  const active = customForm.category === ft.id;
                  return (
                    <button
                      key={ft.id}
                      type="button"
                      onClick={() => setCustomForm((prev) => ({ ...prev, category: ft.id }))}
                      className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                        active
                          ? 'border-emerald-700 bg-emerald-700 text-white shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
                      }`}
                    >
                      {ft.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {CUSTOM_FORM_TYPES.find((f) => f.id === customForm.category)?.hint}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                2. Form Title *
                <input
                  className={input}
                  maxLength={140}
                  value={customForm.name}
                  onChange={(e) => setCustomForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. National Scholarship Exam 2027 Form"
                />
              </label>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  3. Last Date to Apply
                  <input
                    type="date"
                    disabled={customForm.noDeadline}
                    className={`${input} disabled:bg-slate-100 disabled:text-slate-400`}
                    value={customForm.deadline}
                    onChange={(e) => setCustomForm((prev) => ({ ...prev, deadline: e.target.value }))}
                  />
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    checked={customForm.noDeadline}
                    onChange={(e) => setCustomForm((prev) => ({ ...prev, noDeadline: e.target.checked, deadline: e.target.checked ? '' : prev.deadline }))}
                    className="h-3.5 w-3.5 accent-emerald-600"
                  />
                  Open / No Deadline
                </label>
              </div>

              <label className="block text-xs font-bold text-slate-700">
                4. External Form URL (optional)
                <input
                  type="url"
                  className={input}
                  maxLength={300}
                  value={customForm.url}
                  onChange={(e) => setCustomForm((prev) => ({ ...prev, url: e.target.value }))}
                  placeholder="Leave blank for built-in online form"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={savingCustomForm}
              onClick={() => void handleAddCustomForm()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-600 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> {savingCustomForm ? 'Adding Form…' : '+ Add Form to Live Website'}
            </button>
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-slate-900">Active Custom Forms ({customFormRows.length})</p>
              <Badge tone={customFormRows.length > 0 ? 'green' : 'slate'}>
                {customFormRows.length > 0 ? 'Shown on Website' : 'None Added'}
              </Badge>
            </div>
            {customFormRows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center">
                <FileText className="mx-auto h-5 w-5 text-slate-400" />
                <p className="mt-1.5 text-xs font-bold text-slate-700">No custom forms listed yet</p>
                <p className="mt-0.5 text-[11px] text-slate-500">Add a Scholarship, Job, or Event form on the left to display it in your website&apos;s Active Forms list.</p>
              </div>
            ) : (
              <ul className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                {customFormRows.map((row) => (
                  <li key={row.id} className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-900">{row.name}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-800">{row.category || 'Form'}</span>
                        <span className="inline-flex items-center gap-0.5"><Calendar className="h-3 w-3" /> {row.deadline || 'Open'}</span>
                      </p>
                      {row.url && (
                        <a href={row.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:underline">
                          <ExternalLink className="h-3 w-3" /> External Link
                        </a>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={savingCustomForm}
                      onClick={() => void handleRemoveCustomForm(row.id)}
                      className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Panel>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Panel
          title="Public Form Open / Close Controls"
          description="Turn any website form Open or Closed anytime. Closed forms immediately show your custom notice on the live website — no Super Admin needed."
        >
          {/* Summary & 1-Click Presets */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge tone={openFormsCount > 0 ? 'green' : 'red'}>{openFormsCount} / {FORM_TOGGLE_ITEMS.length} Built-in Forms Open</Badge>
              <Badge tone="slate">{customFormRows.length} Custom Website Forms</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500">Quick Presets:</span>
              <button
                type="button"
                onClick={() => applyPreset('all_open')}
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800 hover:bg-emerald-100"
              >
                Open All Forms
              </button>
              <button
                type="button"
                onClick={() => applyPreset('scholarship_job')}
                className="rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-extrabold text-brand-800 hover:bg-brand-100"
              >
                Scholarship + Job Only
              </button>
              <button
                type="button"
                onClick={() => applyPreset('all_closed')}
                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-extrabold text-rose-800 hover:bg-rose-100"
              >
                Close All Forms
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {FORM_TOGGLE_ITEMS.map(({ key, label, desc }) => {
              const isOpen = controls.forms[key] !== false;
              return (
                <label
                  key={key}
                  className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 transition ${isOpen ? 'border-emerald-200 bg-emerald-50/40' : 'border-rose-200 bg-rose-50/50'}`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-slate-900">{label}</p>
                    <p className="mt-0.5 text-xs text-slate-600">{desc}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase ${isOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                      {isOpen ? 'Open' : 'Closed'}
                    </span>
                    <input
                      type="checkbox"
                      checked={isOpen}
                      onChange={(e) => setControls((prev) => ({ ...prev, forms: { ...prev.forms, [key]: e.target.checked } }))}
                      className="h-4 w-4 accent-emerald-600"
                    />
                  </div>
                </label>
              );
            })}
          </div>
          <label className="mt-4 block text-xs font-bold text-slate-700">
            Custom Closed-Form Notice (shown to visitors when a form is closed)
            <textarea
              className={input}
              rows={2}
              maxLength={400}
              value={controls.closedNotice}
              onChange={(e) => setControls((prev) => ({ ...prev, closedNotice: e.target.value }))}
              placeholder={DEFAULT_PORTAL_CONTROLS.closedNotice}
            />
          </label>
        </Panel>

        <Panel
          title="Scholarship, Job & Free Education Application Limits"
          description="Set a maximum seat cap, auto-close last date (IST), and 1-application-per-applicant lock. Once full or expired, the public form closes automatically and blocks extra submissions server-side."
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {FORM_LIMIT_ITEMS.map(({ key, label, desc }) => {
              const row = limitInputs[key];
              const parsedMax = row.maxApplications.trim() ? Math.floor(Number(row.maxApplications.trim())) : null;
              const previewEval = evaluateFormLimitStatus(
                {
                  maxApplications: parsedMax && parsedMax > 0 ? parsedMax : null,
                  deadline: row.deadline.trim() || null,
                  onePerApplicant: row.onePerApplicant,
                },
                counts[key] ?? 0,
              );
              const pct = previewEval.maxApplications ? Math.min(100, Math.round((previewEval.usedCount / previewEval.maxApplications) * 100)) : 0;
              const isManuallyClosed = controls.forms[key] === false;
              const tone = isManuallyClosed || !previewEval.open ? 'red' : (previewEval.remaining !== null && previewEval.remaining <= 5 ? 'amber' : 'green');
              const statusText = isManuallyClosed ? 'Manually Closed' : (!previewEval.open ? (previewEval.badgeLabel || 'Auto-Closed') : (previewEval.badgeLabel || 'Open · Unlimited'));
              return (
                <div key={key} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-extrabold text-slate-900">{label}</h4>
                      <Badge tone={tone}>{statusText}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{desc}</p>

                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-600">Received (Active)</span>
                        <span className="font-black text-slate-900">
                          {previewEval.usedCount.toLocaleString('en-IN')}
                          {previewEval.maxApplications ? ` / ${previewEval.maxApplications.toLocaleString('en-IN')}` : ' (No cap)'}
                        </span>
                      </div>
                      {previewEval.maxApplications !== null && (
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-rose-600' : pct >= 85 ? 'bg-amber-500' : 'bg-emerald-600'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="mt-3 space-y-2.5">
                      <label className="block text-xs font-bold text-slate-700">
                        Max Applications (blank = unlimited)
                        <input
                          type="number"
                          min={1}
                          max={1000000}
                          step={1}
                          className={input}
                          value={row.maxApplications}
                          onChange={(e) => setLimitInputs((prev) => ({ ...prev, [key]: { ...prev[key], maxApplications: e.target.value } }))}
                          placeholder="e.g. 500"
                        />
                      </label>
                      <label className="block text-xs font-bold text-slate-700">
                        Auto-Close Last Date (IST, inclusive)
                        <input
                          type="date"
                          className={input}
                          value={row.deadline}
                          onChange={(e) => setLimitInputs((prev) => ({ ...prev, [key]: { ...prev[key], deadline: e.target.value } }))}
                        />
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={row.onePerApplicant}
                          onChange={(e) => setLimitInputs((prev) => ({ ...prev, [key]: { ...prev[key], onePerApplicant: e.target.checked } }))}
                          className="h-4 w-4 accent-emerald-600"
                        />
                        <span>1 application per applicant (Mobile/Email lock)</span>
                      </label>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel
          title="Form Fee Settings (Increase, Decrease, or Set ₹0 Free)"
          description="Leave any box blank to keep the default fee, enter 0 to make a form Free, or enter any new ₹ amount to increase/decrease fees live."
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FEE_CONFIG_ITEMS.map(({ key, label, defaultHint }) => (
              <label key={key} className="block rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs font-bold text-slate-700">
                <span className="flex items-center gap-1"><IndianRupee className="h-3.5 w-3.5 text-brand-700" /> {label}</span>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  step={1}
                  className={input}
                  value={feeInputs[key] ?? ''}
                  onChange={(e) => setFeeInputs((prev) => ({ ...prev, [key]: e.target.value }))}
                  placeholder={defaultHint}
                />
                <span className="mt-1 block text-[11px] font-normal text-slate-500">{defaultHint}</span>
              </label>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setFeeInputs(Object.fromEntries(FEE_CONFIG_ITEMS.map(({ key }) => [key, ''])))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Default Fees
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" /> {saving ? 'Publishing…' : 'Save & Publish Forms, Limits & Fees Live'}
            </button>
          </div>
        </Panel>
      </form>
    </div>
  );
};

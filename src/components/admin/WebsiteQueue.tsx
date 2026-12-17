// Super Admin: Institute Website Management — 8 KPI stats, organization type & publish status filters,
// Desktop/Mobile in-app preview, Publish/Approve with version snapshots, Request Changes with reason,
// Suspend/Reactivate, custom domain mapping, and ₹20,000 white-label ELTNOY branding removal.
import React, { useCallback, useEffect, useState } from 'react';
import { FileText, Globe, LayoutTemplate, Megaphone, Monitor, Pencil, Smartphone } from 'lucide-react';
import { apiRequest } from '../../api';
import {
  SECTION_KEYS, siteUrl, subdomainUrl,
  type SiteTemplate, type WebsiteStatus,
} from '../../utils/instituteWebsite';
import {
  ORGANIZATION_TYPES, ORG_TYPE_BY_CODE, PUBLISH_STATUSES, PUBLISH_STATUS_META, TEMPLATE_BY_KEY,
  type OrgTypeCode, type PublishStatus, type TemplateFamily,
} from '../../utils/websiteBuilder';
import { type DisclosedSurfaceHostnames } from '../../utils/surfaceNavigation';
import { dateText, dateTimeText } from '../../utils/settingsView';
import { DOC_UTILITY_PLANS, type ResolvedDocUtilityPack } from '../../utils/docUtility';
import { SOCIAL_MANAGER_PLANS, type ResolvedSocialSubscription } from '../../utils/ngoSocialManager';
import { Badge } from '../workspace/finance/parts';
import { InstituteSite, type SiteData, type SiteExam, type SiteListing } from '../site/InstituteSite';
import { VisualBuilderEditor, type BuilderEditorState, type MediaAssetItem } from '../workspace/website/VisualBuilderEditor';
import { LiveMetricStrip } from './LiveMetricStrip';
import { CategoryTemplateManager } from './CategoryTemplateManager';

interface QueueRow {
  instituteId: string;
  instituteCode: string | null;
  instituteName: string;
  instituteLoginId: string;
  organizationTypeCode: string;
  username: string | null;
  requestedUsername: string | null;
  primaryDomain: string | null;
  customDomain: string | null;
  customDomainStatus: string;
  customDomainUtr: string | null;
  brandingRemoved: boolean;
  brandingRemovalStatus: string;
  brandingRemovalUtr: string | null;
  templateFamily: string;
  siteTemplate: SiteTemplate;
  status: WebsiteStatus;
  publishStatus: PublishStatus;
  completionPercent: number;
  liveVersion: number;
  photoCount: number;
  domainValidUntil: string | null;
  latestRequestDate: string | null;
  latestRequestNote: string;
  latestReviewNote: string;
  updatedAt: string | null;
  activatedAt: string | null;
}

interface QueueStats {
  totalWebsites: number;
  draftWebsites: number;
  pendingApproval: number;
  underReview: number;
  changesRequested: number;
  publishedWebsites: number;
  suspendedWebsites: number;
  expiringSoon: number;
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
  builderContent?: SiteData['site']['builderContent'];
  examinations?: SiteExam[];
  listings?: SiteListing[];
}

function toAdminPreviewData(detail: AdminSiteDetail, row: QueueRow): SiteData {
  const w = detail.website;
  const media = (kind: string) => detail.media.filter((m) => m.kind === kind);
  return {
    site: {
      username: w.username ?? w.requestedUsername ?? 'preview', title: w.title, tagline: w.tagline, about: w.about,
      siteTemplate: w.siteTemplate ?? row.siteTemplate ?? 'institute',
      organizationTypeCode: row.organizationTypeCode,
      templateFamily: row.templateFamily,
      instituteCode: row.instituteCode,
      builderContent: detail.builderContent ?? null,
      customDomain: w.customDomainStatus === 'active' ? (w.customDomain ?? null) : null,
      brandingRemoved: Boolean(w.brandingRemoved),
      brandingCompany: { name: 'ELTNOY Technology', email: 'support@eltnoy.com' },
      socialLinks: w.socialLinks ?? {}, importantLinks: w.importantLinks ?? [],
      showSections: Object.fromEntries(SECTION_KEYS.map((k) => [k, w.showSections?.[k] !== false])),
    },
    institute: detail.facts,
    media: { logo: media('logo')[0]?.id ?? null, banner: media('banner')[0]?.id ?? null, gallery: media('gallery').map((m) => m.id), videos: media('video').map((m) => m.id) },
    notices: detail.notices.filter((n) => n.published).map((n) => ({ id: n.id, title: n.title, body: n.body, linkUrl: n.linkUrl, publishedAt: n.publishedAt })),
    examinations: detail.examinations ?? [], listings: detail.listings ?? [],
  };
}

type BuilderAction = 'under_review' | 'changes_requested' | 'published' | 'suspended' | 'reactivated';
const input = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const errorText = (error: unknown) => (error instanceof Error ? error.message : 'The request could not be completed.');

interface AdminDocUtilityItem {
  instituteId: string;
  instituteName: string;
  email: string;
  pack: ResolvedDocUtilityPack;
}

interface AdminSocialPackItem {
  instituteId: string;
  instituteName: string;
  email: string;
  subscription: ResolvedSocialSubscription;
  postCount: number;
}

export const WebsiteQueue: React.FC = () => {
  const [activeView, setActiveView] = useState<'category-templates' | 'queue' | 'doc-utility' | 'social-pack'>('category-templates');
  const [docUtilityItems, setDocUtilityItems] = useState<AdminDocUtilityItem[]>([]);
  const [docUtilityLoading, setDocUtilityLoading] = useState(false);
  const [docUtilityNotes, setDocUtilityNotes] = useState<Record<string, string>>({});
  const [socialPackItems, setSocialPackItems] = useState<AdminSocialPackItem[]>([]);
  const [socialPackLoading, setSocialPackLoading] = useState(false);
  const [socialPackNotes, setSocialPackNotes] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');
  const [orgType, setOrgType] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<{ stats: QueueStats; websites: QueueRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<{ row: QueueRow; action: BuilderAction; reason: string } | null>(null);
  const [busyAddon, setBusyAddon] = useState<string | null>(null);
  const [publicHost, setPublicHost] = useState('eltnoy.com');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [previewState, setPreviewState] = useState<{ row: QueueRow; loading: boolean; error: string | null; detail: AdminSiteDetail | null } | null>(null);
  const [editorState, setEditorState] = useState<{
    row: QueueRow;
    loading: boolean;
    error: string | null;
    builder: BuilderEditorState | null;
    media: MediaAssetItem[];
    uploadsEnabled: boolean;
  } | null>(null);
  const [editorNotice, setEditorNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    apiRequest<{ hostnames: DisclosedSurfaceHostnames }>('/api/surface-hostnames')
      .then(({ hostnames }) => { if (hostnames.marketing) setPublicHost(hostnames.marketing); })
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setError(null);
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (orgType) params.set('orgType', orgType);
    if (search.trim()) params.set('search', search.trim());
    const q = params.toString();
    try {
      setData(await apiRequest(`/api/admin/website-builder/queue${q ? `?${q}` : ''}`));
    } catch (e) {
      setError(errorText(e));
    }
  }, [status, orgType, search]);

  const loadDocUtility = useCallback(async () => {
    setDocUtilityLoading(true);
    try {
      const res = await apiRequest<{ items: AdminDocUtilityItem[] }>('/api/admin/doc-utility/requests');
      setDocUtilityItems(res.items ?? []);
    } catch (e) {
      setNotice({ ok: false, text: errorText(e) });
    } finally {
      setDocUtilityLoading(false);
    }
  }, []);

  const decideDocUtility = async (item: AdminDocUtilityItem, action: 'approve' | 'reject' | 'revoke') => {
    setBusyAddon(`docutil:${item.instituteId}`);
    setNotice(null);
    try {
      const targetPlanId = item.pack.pendingPurchase?.planId ?? item.pack.planId;
      const planSpec = DOC_UTILITY_PLANS[targetPlanId];
      await apiRequest(`/api/admin/doc-utility/${encodeURIComponent(item.instituteId)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ action, note: docUtilityNotes[item.instituteId]?.trim() || undefined }),
      });
      const approvedMsg = planSpec.kind === 'credits'
        ? `+${planSpec.credits} credits added`
        : `${planSpec.shortLabel} activated (${planSpec.validityDays} days)`;
      setNotice({ ok: true, text: `${item.instituteName}: Document Utility ${action === 'approve' ? approvedMsg : action === 'reject' ? 'rejected' : 'revoked'}.` });
      await loadDocUtility();
    } catch (e) {
      setNotice({ ok: false, text: errorText(e) });
    } finally {
      setBusyAddon(null);
    }
  };

  const loadSocialPack = useCallback(async () => {
    setSocialPackLoading(true);
    try {
      const res = await apiRequest<{ items: AdminSocialPackItem[] }>('/api/admin/ngo-social-manager/requests');
      setSocialPackItems(res.items ?? []);
    } catch (e) {
      setNotice({ ok: false, text: errorText(e) });
    } finally {
      setSocialPackLoading(false);
    }
  }, []);

  const decideSocialPack = async (item: AdminSocialPackItem, action: 'approve' | 'reject' | 'revoke') => {
    setBusyAddon(`socialpack:${item.instituteId}`);
    setNotice(null);
    try {
      const planMeta = SOCIAL_MANAGER_PLANS[item.subscription.planId] ?? SOCIAL_MANAGER_PLANS.annual;
      await apiRequest(`/api/admin/ngo-social-manager/${encodeURIComponent(item.instituteId)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ action, note: socialPackNotes[item.instituteId]?.trim() || undefined }),
      });
      setNotice({
        ok: true,
        text: `${item.instituteName}: NGO Social Media Manager ${action === 'approve' ? `activated (${planMeta.durationDays} days)` : action === 'reject' ? 'rejected' : 'revoked'}.`,
      });
      await loadSocialPack();
    } catch (e) {
      setNotice({ ok: false, text: errorText(e) });
    } finally {
      setBusyAddon(null);
    }
  };

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (activeView === 'doc-utility') void loadDocUtility(); }, [activeView, loadDocUtility]);
  useEffect(() => { if (activeView === 'social-pack') void loadSocialPack(); }, [activeView, loadSocialPack]);

  const openAdminPreview = async (row: QueueRow) => {
    setPreviewViewport('desktop');
    setPreviewState({ row, loading: true, error: null, detail: null });
    try {
      const detail = await apiRequest<AdminSiteDetail>(`/api/admin/websites/${encodeURIComponent(row.instituteId)}`);
      setPreviewState({ row, loading: false, error: null, detail });
    } catch (e) {
      setPreviewState({ row, loading: false, error: errorText(e), detail: null });
    }
  };

  const openAdminEditor = async (row: QueueRow) => {
    setEditorNotice(null);
    setEditorState({ row, loading: true, error: null, builder: null, media: [], uploadsEnabled: false });
    try {
      const snap = await apiRequest<BuilderEditorState & { media?: MediaAssetItem[]; uploads?: { enabled: boolean } }>(
        `/api/admin/website-builder/${encodeURIComponent(row.instituteId)}`,
      );
      setEditorState({
        row,
        loading: false,
        error: null,
        builder: snap,
        media: snap.media ?? [],
        uploadsEnabled: Boolean(snap.uploads?.enabled),
      });
    } catch (e) {
      setEditorState({ row, loading: false, error: errorText(e), builder: null, media: [], uploadsEnabled: false });
    }
  };

  const runDecision = async () => {
    if (!pending) return;
    setNotice(null);
    try {
      await apiRequest(`/api/admin/website-builder/${encodeURIComponent(pending.row.instituteId)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ action: pending.action, ...(pending.reason.trim() ? { reason: pending.reason.trim() } : {}) }),
      });
      setNotice({ ok: true, text: `${pending.row.instituteName}: website updated (${pending.action.replace(/_/g, ' ')}). Organisation notified.` });
      setPending(null);
      await load();
    } catch (e) {
      setNotice({ ok: false, text: errorText(e) });
    }
  };

  const quickMarkUnderReview = async (row: QueueRow) => {
    setBusyAddon(`review:${row.instituteId}`);
    setNotice(null);
    try {
      await apiRequest(`/api/admin/website-builder/${encodeURIComponent(row.instituteId)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ action: 'under_review' }),
      });
      setNotice({ ok: true, text: `${row.instituteName} marked as Under Review.` });
      await load();
    } catch (e) { setNotice({ ok: false, text: errorText(e) }); } finally { setBusyAddon(null); }
  };

  const decideCustomDomain = async (row: QueueRow, decision: 'active' | 'rejected') => {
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

  const decideBrandingRemoval = async (row: QueueRow, decision: 'approved' | 'rejected') => {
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

  const s = data?.stats;
  const candidatePortalUrl = `${typeof window !== 'undefined' ? window.location.protocol : 'https:'}//${publicHost}/login/candidate`;

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="websites-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="websites-heading" className="text-lg font-extrabold text-eltnoy-navy-800">Organisation Website Management</h2>
          <p className="text-sm text-slate-600">Configure category-wise website templates across all 8 organization types, review &amp; publish Organisation websites, manage custom domains, and verify ₹20,000 white-label requests.</p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setActiveView('category-templates')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 transition ${activeView === 'category-templates' ? 'bg-brand-700 text-white shadow-sm' : 'text-slate-700 hover:bg-white'}`}
          >
            <LayoutTemplate className="h-3.5 w-3.5" /> Category-Wise Setup &amp; Templates
          </button>
          <button
            type="button"
            onClick={() => setActiveView('queue')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 transition ${activeView === 'queue' ? 'bg-brand-700 text-white shadow-sm' : 'text-slate-700 hover:bg-white'}`}
          >
            <Globe className="h-3.5 w-3.5" /> Organisation Websites Queue {s ? `(${s.totalWebsites})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('doc-utility')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 transition ${activeView === 'doc-utility' ? 'bg-brand-700 text-white shadow-sm' : 'text-slate-700 hover:bg-white'}`}
          >
            <FileText className="h-3.5 w-3.5" /> Document Utility (Credits)
          </button>
          <button
            type="button"
            onClick={() => setActiveView('social-pack')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 transition ${activeView === 'social-pack' ? 'bg-brand-700 text-white shadow-sm' : 'text-slate-700 hover:bg-white'}`}
          >
            <Megaphone className="h-3.5 w-3.5" /> NGO Social Pack
          </button>
        </div>
      </div>

      {s && (
        <div className="space-y-2">
          <LiveMetricStrip items={[
            { label: 'Total Websites', value: s.totalWebsites },
            { label: 'Draft / Incomplete', value: s.draftWebsites },
            { label: 'Pending Approval', value: s.pendingApproval },
            { label: 'Under Review', value: s.underReview },
          ]} />
          <LiveMetricStrip items={[
            { label: 'Changes Requested', value: s.changesRequested },
            { label: 'Published Live', value: s.publishedWebsites },
            { label: 'Suspended', value: s.suspendedWebsites },
            { label: 'Domains Expiring (≤30d)', value: s.expiringSoon },
          ]} />
        </div>
      )}

      {activeView === 'category-templates' && (
        <CategoryTemplateManager
          websites={data?.websites ?? []}
          publicHost={publicHost}
          onRefreshQueue={load}
          onFilterQueueByCategory={(code) => {
            setOrgType(code);
            setActiveView('queue');
          }}
          onOpenAdminEditor={(instituteId, fallbackMeta) => {
            const existing = data?.websites.find((w) => w.instituteId === instituteId);
            if (existing) {
              void openAdminEditor(existing);
              return;
            }
            if (fallbackMeta) {
              void openAdminEditor({
                instituteId,
                instituteCode: fallbackMeta.instituteCode ?? null,
                instituteName: fallbackMeta.instituteName,
                instituteLoginId: fallbackMeta.username?.toUpperCase() ?? instituteId,
                organizationTypeCode: fallbackMeta.organizationTypeCode ?? 'ET-001',
                username: fallbackMeta.username ?? null,
                requestedUsername: null,
                primaryDomain: fallbackMeta.username ? subdomainUrl(fallbackMeta.username) : null,
                customDomain: null,
                customDomainStatus: 'none',
                customDomainUtr: null,
                brandingRemoved: false,
                brandingRemovalStatus: 'none',
                brandingRemovalUtr: null,
                templateFamily: 'premium_modern',
                siteTemplate: 'institute',
                status: 'active',
                publishStatus: 'published',
                completionPercent: 100,
                liveVersion: 1,
                photoCount: 0,
                domainValidUntil: null,
                latestRequestDate: null,
                latestRequestNote: '',
                latestReviewNote: '',
                updatedAt: null,
                activatedAt: null,
              });
            }
          }}
          onOpenAdminPreview={(instituteId) => {
            const row = data?.websites.find((w) => w.instituteId === instituteId);
            if (row) void openAdminPreview(row);
          }}
        />
      )}

      {activeView === 'queue' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setOrgType('')}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition ${orgType === '' ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'}`}
            >
              All 8 Categories
            </button>
            {ORGANIZATION_TYPES.map((org) => (
              <button
                key={org.code}
                type="button"
                onClick={() => setOrgType(org.code)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition ${orgType === org.code ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                {org.name} ({org.code})
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="text-xs font-bold text-slate-700">
              Publish Status
              <select className={input} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All Statuses</option>
                {PUBLISH_STATUSES.map((st) => <option key={st} value={st}>{PUBLISH_STATUS_META[st].label}</option>)}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-700">
              Organization Type
              <select className={input} value={orgType} onChange={(e) => setOrgType(e.target.value)}>
                <option value="">All 8 Types</option>
                {ORGANIZATION_TYPES.map((org) => <option key={org.code} value={org.code}>{org.name} ({org.code})</option>)}
              </select>
            </label>
            <label className="min-w-[220px] flex-1 text-xs font-bold text-slate-700">
              Search
              <input className={input} value={search} maxLength={80} placeholder="Organisation ID (EL-001-...), name, username or domain" onChange={(e) => setSearch(e.target.value)} />
            </label>
          </div>
        </div>
      )}

      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-lg p-3 text-sm ${notice.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{notice.text}</p>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}

      {activeView === 'doc-utility' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-eltnoy-navy-800">Document Utility Pack (Credits + 18% GST · Yearly Unlimited)</h3>
              <p className="text-xs text-slate-600">5 free files on trial · Credit packs (300/600/900 @ ₹1/credit + 18% GST, 1.5 credits/file) or 1-Year Unlimited (₹2,000 + 18% GST = ₹2,360).</p>
            </div>
            <button type="button" onClick={() => void loadDocUtility()} disabled={docUtilityLoading} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
              {docUtilityLoading ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
          {docUtilityLoading && docUtilityItems.length === 0 ? (
            <p className="rounded-lg border border-slate-200 p-6 text-center text-sm text-slate-600">Loading Document Utility requests…</p>
          ) : docUtilityItems.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">No organisations have activated trial or requested Document Utility credits yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-3">Organisation</th>
                    <th className="p-3">Plan &amp; Status</th>
                    <th className="p-3">UPI Payment Proof (incl. 18% GST)</th>
                    <th className="p-3">Credits, Trial &amp; Usage</th>
                    <th className="p-3">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {docUtilityItems.map((item) => {
                    const pendingOrder = item.pack.pendingPurchase;
                    const targetPlanId = pendingOrder?.planId ?? item.pack.planId;
                    const planSpec = DOC_UTILITY_PLANS[targetPlanId];
                    const hasPending = Boolean(pendingOrder) || item.pack.status === 'pending_verification';
                    const proofUtr = pendingOrder?.utrNumber ?? item.pack.utrNumber;
                    const proofPayer = pendingOrder?.payerName ?? item.pack.payerName;
                    const proofDate = pendingOrder?.paymentDate ?? item.pack.paymentDate;
                    return (
                      <tr key={item.instituteId} className="align-top">
                        <td className="p-3">
                          <p className="font-bold text-slate-900">{item.instituteName || item.instituteId}</p>
                          <p className="text-xs text-slate-500">{item.email || '—'}</p>
                        </td>
                        <td className="p-3 space-y-1">
                          <Badge tone={hasPending ? 'amber' : item.pack.isActive ? 'green' : item.pack.status === 'rejected' || item.pack.status === 'expired' ? 'red' : 'slate'}>
                            {hasPending ? 'pending purchase' : item.pack.status.replace(/_/g, ' ')}
                          </Badge>
                          <p className="text-xs font-semibold text-slate-800">{planSpec.shortLabel}</p>
                          {item.pack.decisionNote && <p className="text-[11px] text-slate-500">Note: {item.pack.decisionNote}</p>}
                        </td>
                        <td className="p-3 text-xs">
                          <p className="font-mono font-bold text-slate-800">UTR: {proofUtr || '—'}</p>
                          <p className="text-slate-600">Payer: {proofPayer || '—'}</p>
                          <p className="text-slate-500">Date: {proofDate || '—'}</p>
                          {proofUtr && (
                            <p className="mt-0.5 font-semibold text-emerald-700">
                              ₹{planSpec.subtotalInr} + ₹{planSpec.gstInr} (18% GST) = ₹{planSpec.totalInr}
                            </p>
                          )}
                        </td>
                        <td className="p-3 text-xs space-y-0.5">
                          <p className="font-semibold text-slate-800">{item.pack.creditsBalance} credits · Free trial: {item.pack.freeFilesRemaining}/{item.pack.freeFilesTotal}</p>
                          <p className="text-slate-600">
                            {item.pack.isUnlimitedActive && item.pack.unlimitedExpiresAt
                              ? `Yearly Unlimited till ${dateText(item.pack.unlimitedExpiresAt)} (${item.pack.daysRemaining}d left)`
                              : 'Pay-per-credit (1.5 credits/file)'}
                          </p>
                          <p className="text-slate-500">{item.pack.totalConversions} conversions</p>
                        </td>
                        <td className="p-3 space-y-1.5">
                          <input
                            type="text"
                            placeholder="Optional note (for reject/revoke)"
                            value={docUtilityNotes[item.instituteId] ?? ''}
                            onChange={(e) => setDocUtilityNotes((prev) => ({ ...prev, [item.instituteId]: e.target.value }))}
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                          />
                          <div className="flex flex-wrap gap-1.5">
                            {hasPending && (
                              <button type="button" disabled={busyAddon === `docutil:${item.instituteId}`} onClick={() => void decideDocUtility(item, 'approve')} className="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50">
                                {planSpec.kind === 'credits' ? `Approve (+${planSpec.credits} Credits)` : 'Approve (1 Yr Unlimited)'}
                              </button>
                            )}
                            {hasPending && (
                              <button type="button" disabled={busyAddon === `docutil:${item.instituteId}`} onClick={() => void decideDocUtility(item, 'reject')} className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                                Reject
                              </button>
                            )}
                            {item.pack.isActive && (
                              <button type="button" disabled={busyAddon === `docutil:${item.instituteId}`} onClick={() => void decideDocUtility(item, 'revoke')} className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                                Revoke
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeView === 'social-pack' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-eltnoy-navy-800">NGO Social Media Manager (Paid Add-On) Activations</h3>
              <p className="text-xs text-slate-600">Verify UPI payments for Monthly Starter (₹299 / 30d) or Annual Pro Pack (₹1,999 / 365d) to unlock the in-dashboard Social Studio.</p>
            </div>
            <button type="button" onClick={() => void loadSocialPack()} disabled={socialPackLoading} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
              {socialPackLoading ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
          {socialPackLoading && socialPackItems.length === 0 ? (
            <p className="rounded-lg border border-slate-200 p-6 text-center text-sm text-slate-600">Loading NGO Social Pack requests…</p>
          ) : socialPackItems.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">No NGOs have requested or activated the Paid Social Media Manager yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[840px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-3">NGO / Organisation</th>
                    <th className="p-3">Plan &amp; Status</th>
                    <th className="p-3">UPI Payment Proof</th>
                    <th className="p-3">Validity &amp; Posts</th>
                    <th className="p-3">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {socialPackItems.map((item) => {
                    const planMeta = SOCIAL_MANAGER_PLANS[item.subscription.planId] ?? SOCIAL_MANAGER_PLANS.annual;
                    return (
                      <tr key={item.instituteId} className="align-top">
                        <td className="p-3">
                          <p className="font-bold text-slate-900">{item.instituteName || item.instituteId}</p>
                          <p className="text-xs text-slate-500">{item.email || '—'}</p>
                        </td>
                        <td className="p-3 space-y-1">
                          <Badge tone={item.subscription.isActive ? 'green' : item.subscription.status === 'pending_verification' ? 'amber' : item.subscription.status === 'rejected' || item.subscription.status === 'expired' || item.subscription.status === 'revoked' ? 'red' : 'slate'}>
                            {item.subscription.status.replace(/_/g, ' ')}
                          </Badge>
                          <p className="text-xs font-semibold text-slate-800">{planMeta.label} · ₹{planMeta.feeInr}</p>
                          {item.subscription.decisionNote && <p className="text-[11px] text-slate-500">Note: {item.subscription.decisionNote}</p>}
                        </td>
                        <td className="p-3 text-xs">
                          <p className="font-mono font-bold text-slate-800">UTR: {item.subscription.utrNumber || '—'}</p>
                          <p className="text-slate-600">Payer: {item.subscription.payerName || '—'}</p>
                          <p className="text-slate-500">Date: {item.subscription.paymentDate || '—'}</p>
                        </td>
                        <td className="p-3 text-xs">
                          <p className="font-semibold text-slate-800">{item.subscription.expiresAt ? `Valid till ${dateText(item.subscription.expiresAt)}` : 'Not activated'}</p>
                          <p className="text-slate-500">{item.subscription.isActive ? `${item.subscription.daysRemaining} days left` : 'Inactive'} · {item.postCount} post{item.postCount === 1 ? '' : 's'}</p>
                        </td>
                        <td className="p-3 space-y-1.5">
                          <input
                            type="text"
                            placeholder="Optional note (for reject/revoke)"
                            value={socialPackNotes[item.instituteId] ?? ''}
                            onChange={(e) => setSocialPackNotes((prev) => ({ ...prev, [item.instituteId]: e.target.value }))}
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                          />
                          <div className="flex flex-wrap gap-1.5">
                            {!item.subscription.isActive && (
                              <button type="button" disabled={busyAddon === `socialpack:${item.instituteId}`} onClick={() => void decideSocialPack(item, 'approve')} className="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50">
                                Approve ({planMeta.durationDays}d)
                              </button>
                            )}
                            {item.subscription.status === 'pending_verification' && (
                              <button type="button" disabled={busyAddon === `socialpack:${item.instituteId}`} onClick={() => void decideSocialPack(item, 'reject')} className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                                Reject
                              </button>
                            )}
                            {item.subscription.isActive && (
                              <button type="button" disabled={busyAddon === `socialpack:${item.instituteId}`} onClick={() => void decideSocialPack(item, 'revoke')} className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                                Revoke
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeView === 'queue' && data && (data.websites.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">No organisation websites match your filters.</p>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[1060px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Organisation &amp; ID</th>
                <th className="p-3">Org Type &amp; Design</th>
                <th className="p-3">Domain &amp; Validity</th>
                <th className="p-3">Completion &amp; Photos</th>
                <th className="p-3">Custom Domain / White-Label</th>
                <th className="p-3">Status</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.websites.map((w) => {
                const orgMeta = ORG_TYPE_BY_CODE[w.organizationTypeCode as OrgTypeCode] ?? ORG_TYPE_BY_CODE['ET-001'];
                const tplMeta = TEMPLATE_BY_KEY[w.templateFamily as TemplateFamily] ?? TEMPLATE_BY_KEY.premium_modern;
                const stMeta = PUBLISH_STATUS_META[w.publishStatus] ?? PUBLISH_STATUS_META.draft;
                const displaySlug = w.username ?? w.requestedUsername;
                return (
                  <tr key={w.instituteId} className="align-top">
                    <td className="p-3">
                      <p className="font-bold text-slate-900">{w.instituteName}</p>
                      <p className="font-mono text-xs font-bold text-brand-700">{w.instituteCode ?? w.instituteLoginId}</p>
                      {w.latestRequestDate && <p className="mt-0.5 text-[11px] text-slate-500">Req: {dateTimeText(w.latestRequestDate)}</p>}
                    </td>
                    <td className="p-3 text-xs">
                      <span className={`inline-block rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${orgMeta.badgeClass}`}>
                        {orgMeta.name} · {orgMeta.code}
                      </span>
                      <p className="mt-1 font-semibold text-slate-800">
                        {w.organizationTypeCode === 'ET-002' || w.siteTemplate === 'ngo'
                          ? 'NGO Template'
                          : w.organizationTypeCode === 'ET-003' || w.siteTemplate === 'hospital'
                            ? 'Hospital Template'
                            : 'Education Template'} · {tplMeta.name}
                      </p>
                      <p className="text-[11px] text-slate-500">{w.liveVersion > 0 ? `Live v${w.liveVersion}` : 'Unpublished'}</p>
                    </td>
                    <td className="p-3 text-xs">
                      <p className="font-mono font-bold text-brand-800">{displaySlug ? subdomainUrl(displaySlug) : 'No username'}</p>
                      {w.requestedUsername && w.username && w.requestedUsername !== w.username && (
                        <p className="font-semibold text-amber-800">Change req: {w.requestedUsername}</p>
                      )}
                      {w.domainValidUntil && (
                        <p className="mt-0.5 text-[11px] text-slate-500">Valid till {dateText(w.domainValidUntil)}</p>
                      )}
                    </td>
                    <td className="p-3 text-xs">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full ${w.completionPercent >= 80 ? 'bg-emerald-600' : 'bg-brand-600'}`} style={{ width: `${w.completionPercent}%` }} />
                        </div>
                        <span className="font-bold text-slate-800">{w.completionPercent}%</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">{w.photoCount} media file{w.photoCount === 1 ? '' : 's'}</p>
                    </td>
                    <td className="p-3 text-xs space-y-1.5">
                      {w.customDomain ? (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                          <div className="font-mono font-bold text-slate-800">{w.customDomain}</div>
                          <div className="text-[11px] text-slate-500">Domain: <strong className="capitalize">{w.customDomainStatus}</strong>{w.customDomainUtr ? ` · UTR ${w.customDomainUtr}` : ''}</div>
                          {w.customDomainStatus === 'requested' && (
                            <div className="mt-1 flex gap-1.5">
                              <button type="button" disabled={busyAddon === `domain:${w.instituteId}`} onClick={() => void decideCustomDomain(w, 'active')} className="rounded bg-emerald-700 px-2 py-0.5 text-[11px] font-bold text-white">Approve</button>
                              <button type="button" disabled={busyAddon === `domain:${w.instituteId}`} onClick={() => void decideCustomDomain(w, 'rejected')} className="rounded border border-rose-300 px-2 py-0.5 text-[11px] font-bold text-rose-700">Reject</button>
                            </div>
                          )}
                        </div>
                      ) : <div className="text-[11px] text-slate-400">No custom domain</div>}
                      {w.brandingRemoved ? (
                        <span className="inline-block rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">White-Label Active (₹20k)</span>
                      ) : w.brandingRemovalStatus === 'pending_verification' ? (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-2">
                          <div className="font-bold text-amber-900">₹20,000 White-Label Req</div>
                          {w.brandingRemovalUtr && <div className="font-mono text-[11px] text-amber-800">UTR: {w.brandingRemovalUtr}</div>}
                          <div className="mt-1 flex gap-1.5">
                            <button type="button" disabled={busyAddon === `brand:${w.instituteId}`} onClick={() => void decideBrandingRemoval(w, 'approved')} className="rounded bg-emerald-700 px-2 py-0.5 text-[11px] font-bold text-white">Approve</button>
                            <button type="button" disabled={busyAddon === `brand:${w.instituteId}`} onClick={() => void decideBrandingRemoval(w, 'rejected')} className="rounded border border-rose-300 px-2 py-0.5 text-[11px] font-bold text-rose-700">Reject</button>
                          </div>
                        </div>
                      ) : <div className="text-[11px] text-slate-500">ELTNOY branding</div>}
                    </td>
                    <td className="p-3">
                      <Badge tone={stMeta.tone}>{stMeta.label}</Badge>
                      {w.latestRequestNote && <p className="mt-1 max-w-[160px] truncate text-[11px] text-slate-500" title={w.latestRequestNote}>Note: {w.latestRequestNote}</p>}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                        <button type="button" onClick={() => void openAdminEditor(w)} className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-2.5 py-1 text-white hover:bg-brand-600"><Pencil className="h-3 w-3" /> Edit Website</button>
                        <button type="button" onClick={() => void openAdminPreview(w)} className="rounded-lg border border-brand-300 bg-brand-50 px-2 py-1 text-brand-800 hover:bg-brand-100">Preview</button>
                        {w.status === 'active' && w.username && (
                          <a href={siteUrl(w.username, publicHost)} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-slate-300 px-2 py-1 text-slate-700 hover:bg-slate-50">Open Live</a>
                        )}
                        {w.publishStatus === 'pending_approval' && (
                          <button type="button" disabled={busyAddon === `review:${w.instituteId}`} onClick={() => void quickMarkUnderReview(w)} className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-amber-900">Under Review</button>
                        )}
                        {w.publishStatus !== 'suspended' && displaySlug && (
                          <button type="button" onClick={() => setPending({ row: w, action: 'published', reason: '' })} className="rounded-lg bg-emerald-700 px-2 py-1 text-white hover:bg-emerald-600">
                            {w.status === 'active' ? 'Publish Update' : 'Approve & Publish'}
                          </button>
                        )}
                        {['pending_approval', 'under_review', 'draft', 'ready_for_submission'].includes(w.publishStatus) && (
                          <button type="button" onClick={() => setPending({ row: w, action: 'changes_requested', reason: '' })} className="rounded-lg border border-amber-300 px-2 py-1 text-amber-800">Request Changes</button>
                        )}
                        {w.status === 'active' && (
                          <button type="button" onClick={() => setPending({ row: w, action: 'suspended', reason: '' })} className="rounded-lg border border-rose-300 px-2 py-1 text-rose-700">Suspend</button>
                        )}
                        {(w.status === 'suspended' || w.publishStatus === 'suspended') && (
                          <button type="button" onClick={() => setPending({ row: w, action: 'reactivated', reason: '' })} className="rounded-lg border border-emerald-300 px-2 py-1 text-emerald-800">Reactivate</button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}

      {pending && (
        <form className="space-y-2 rounded-xl border border-brand-200 bg-brand-50/40 p-4" onSubmit={(e) => { e.preventDefault(); void runDecision(); }} aria-label="Confirm website decision">
          <p className="text-sm font-bold text-eltnoy-navy-800">
            {pending.action === 'published'
              ? `Publish website for ${pending.row.instituteName} (${pending.row.requestedUsername ?? pending.row.username})? This snapshots a new version and activates 1-year domain validity.`
              : pending.action === 'changes_requested'
                ? `Request changes from ${pending.row.instituteName}`
                : pending.action === 'suspended'
                  ? `Suspend website of ${pending.row.instituteName}`
                  : `Reactivate website of ${pending.row.instituteName}?`}
          </p>
          {['changes_requested', 'suspended'].includes(pending.action) && (
            <label className="block text-xs font-bold text-slate-700">
              Reason / Feedback (min 5 characters, shown to the institute)
              <textarea className={input} rows={2} value={pending.reason} onChange={(e) => setPending({ ...pending, reason: e.target.value })} />
            </label>
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={['changes_requested', 'suspended'].includes(pending.action) && pending.reason.trim().length < 5} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Confirm</button>
            <button type="button" onClick={() => setPending(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold">Cancel</button>
          </div>
        </form>
      )}

      {previewState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" role="dialog" aria-modal="true" aria-label={`Preview ${previewState.row.instituteName}`}>
          <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3">
              <div>
                <h3 className="text-sm font-extrabold text-eltnoy-navy-800">
                  Admin Preview — {previewState.row.instituteName} {previewState.row.instituteCode ? `(${previewState.row.instituteCode})` : ''}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewState.row.username ? siteUrl(previewState.row.username, publicHost) : 'Not published yet'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-bold">
                  <button type="button" onClick={() => setPreviewViewport('desktop')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${previewViewport === 'desktop' ? 'bg-brand-50 text-brand-800' : 'text-slate-600'}`}><Monitor className="h-3.5 w-3.5" /> Desktop</button>
                  <button type="button" onClick={() => setPreviewViewport('mobile')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${previewViewport === 'mobile' ? 'bg-brand-50 text-brand-800' : 'text-slate-600'}`}><Smartphone className="h-3.5 w-3.5" /> Mobile</button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const targetRow = previewState.row;
                    setPreviewState(null);
                    void openAdminEditor(targetRow);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit Website
                </button>
                {previewState.row.status === 'active' && previewState.row.username && (
                  <a href={siteUrl(previewState.row.username, publicHost)} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-brand-300 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800">Open Live Website</a>
                )}
                <button type="button" onClick={() => setPreviewState(null)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700">Close</button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto bg-slate-100 p-3">
              {previewState.loading && <div className="rounded-xl bg-white p-10 text-center text-sm text-slate-600">Loading organisation website preview…</div>}
              {previewState.error && <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-900">{previewState.error}</div>}
              {previewState.detail && (
                <div className={`mx-auto overflow-hidden rounded-xl border border-brand-200 bg-white shadow-sm transition-all ${previewViewport === 'mobile' ? 'max-w-[400px]' : 'w-full'}`}>
                  <InstituteSite
                    preview
                    data={toAdminPreviewData(previewState.detail, previewState.row)}
                    candidatePortal={candidatePortalUrl}
                    mediaUrl={(id) => `/api/admin/websites/${encodeURIComponent(previewState.row.instituteId)}/media/${encodeURIComponent(id)}/content`}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {editorState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" aria-label={`Edit website for ${editorState.row.instituteName}`}>
          <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-eltnoy-navy-800">
                  Super Admin Website Editor — {editorState.row.instituteName} {editorState.row.instituteCode ? `(${editorState.row.instituteCode})` : ''}
                </h3>
                <p className="text-xs text-slate-500">
                  Edit any section, theme, or Team Members (photo, name, designation &amp; bio) directly.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const targetRow = editorState.row;
                    setEditorState(null);
                    void openAdminPreview(targetRow);
                  }}
                  className="rounded-lg border border-brand-300 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-100"
                >
                  Preview Site
                </button>
                <button
                  type="button"
                  onClick={() => setEditorState(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {editorNotice && (
                <p role={editorNotice.ok ? 'status' : 'alert'} className={`rounded-xl border p-3 text-sm font-semibold ${editorNotice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>
                  {editorNotice.text}
                </p>
              )}
              {editorState.loading && <div className="rounded-xl bg-white p-10 text-center text-sm text-slate-600">Loading full website editor…</div>}
              {editorState.error && <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-900">{editorState.error}</div>}
              {editorState.builder && (
                <VisualBuilderEditor
                  mode="super_admin"
                  instituteId={editorState.row.instituteId}
                  builder={editorState.builder}
                  media={editorState.media}
                  fallbackName={editorState.row.instituteName}
                  uploadsEnabled={editorState.uploadsEnabled}
                  mediaUrl={(id) => `/api/admin/websites/${encodeURIComponent(editorState.row.instituteId)}/media/${encodeURIComponent(id)}/content`}
                  uploadMediaEndpoint={`/api/admin/websites/${encodeURIComponent(editorState.row.instituteId)}/media`}
                  onMediaUploaded={(created) => {
                    setEditorState((prev) => (prev ? { ...prev, media: [created, ...prev.media] } : prev));
                  }}
                  onSaved={() => { void load(); }}
                  done={(text) => {
                    setEditorNotice({ ok: true, text });
                    setNotice({ ok: true, text: `${editorState.row.instituteName}: ${text}` });
                    void load();
                  }}
                  fail={(err) => setEditorNotice({ ok: false, text: errorText(err) })}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

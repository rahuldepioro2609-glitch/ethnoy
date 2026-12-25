// Institute Dashboard → Website Publish Request (right below My Website).
// Displays Institute ID, Organization Type, reserved domain, selected design, completion %,
// uploaded photos summary, missing content checklist, publish request submission, and version history.
import React, { useEffect, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, Clock, Copy, ExternalLink, Globe, History, Image as ImageIcon,
  RefreshCw, RotateCcw, Send, ShieldCheck, Sparkles,
} from 'lucide-react';
import { apiRequest } from '../../../api';
import { siteUrl, subdomainUrl } from '../../../utils/instituteWebsite';
import {
  ORG_TYPE_BY_CODE, PUBLISH_STATUS_META, TEMPLATE_BY_KEY,
  type OrgTypeCode, type PublishStatus, type TemplateFamily,
} from '../../../utils/websiteBuilder';
import { dateText, dateTimeText } from '../../../utils/settingsView';
import { Badge, ErrorBox, Panel, Skeleton } from '../finance/parts';
import { useWorkspaceResource } from '../useWorkspaceResource';
import type { DisclosedSurfaceHostnames } from '../../../utils/surfaceNavigation';

export interface BuilderSnapshotPayload {
  instituteCode: string | null;
  organizationTypeCode: OrgTypeCode;
  templateFamily: TemplateFamily;
  publishStatus: PublishStatus;
  liveVersion: number;
  website: {
    username: string | null;
    requestedUsername: string | null;
    status: string;
    statusReason: string;
    title: string;
    customDomain?: string | null;
    customDomainStatus?: string;
    brandingRemoved?: boolean;
  } | null;
  domain: {
    username: string;
    primaryDomain: string;
    customDomain: string | null;
    domainStatus: string;
    validFrom: string | null;
    validUntil: string | null;
    renewalFeePaise: number;
  } | null;
  draft: {
    instituteName: string;
    tagline: string;
    about: string;
    mission: string;
    vision: string;
    contactEmail: string;
    contactPhone: string;
    address: string;
  };
  completion: {
    percent: number;
    missingItems: string[];
    readyForSubmission: boolean;
  };
  media: Array<{ id: string; kind: string; mediaType: string; sizeBytes: number; uploadedAt: string | null }>;
  publishRequests: Array<{
    id: string;
    status: string;
    completionPercent: number;
    note: string;
    reviewNote: string;
    requestedAt: string | null;
    reviewedAt: string | null;
  }>;
  versions: Array<{
    versionNumber: number;
    templateFamily: string;
    summary: string;
    publishedAt: string | null;
  }>;
}

interface WebsitePublishRequestSectionProps {
  onOpenMyWebsite?: () => void;
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Request could not be completed.');

export const WebsitePublishRequestSection: React.FC<WebsitePublishRequestSectionProps> = ({ onOpenMyWebsite }) => {
  const resource = useWorkspaceResource<BuilderSnapshotPayload>('/api/center/website-builder');
  const [host, setHost] = useState('eltnoy.com');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [rollingBack, setRollingBack] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    apiRequest<{ hostnames: DisclosedSurfaceHostnames }>('/api/surface-hostnames')
      .then(({ hostnames }) => { if (hostnames.marketing) setHost(hostnames.marketing); })
      .catch(() => undefined);
  }, []);

  const data = resource.state.status === 'success' ? resource.state.data : null;

  const submitPublishRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await apiRequest('/api/center/website-builder/publish-request', {
        method: 'POST',
        body: JSON.stringify({ note: note.trim() }),
      });
      setNote('');
      setNotice({ ok: true, text: 'Website publish request submitted! ELTNOY Super Admin has been notified.' });
      resource.reload();
    } catch (e) {
      setNotice({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const rollbackVersion = async (versionNumber: number) => {
    if (!window.confirm(`Restore draft content to published version v${versionNumber}? Your currently live website will stay unchanged until republished.`)) return;
    setRollingBack(versionNumber);
    setNotice(null);
    try {
      await apiRequest(`/api/center/website-builder/rollback/${versionNumber}`, { method: 'POST', body: '{}' });
      setNotice({ ok: true, text: `Draft restored to version v${versionNumber}. Open My Website to review or submit for publishing.` });
      resource.reload();
    } catch (e) {
      setNotice({ ok: false, text: errorText(e) });
    } finally {
      setRollingBack(null);
    }
  };

  if (resource.state.status === 'loading') return <Skeleton rows={6} label="Loading website publish status" />;
  if (resource.state.status === 'error') return <ErrorBox message={`Could not load website publish status: ${resource.state.message}`} onRetry={resource.reload} />;
  if (!data) return null;

  const orgMeta = ORG_TYPE_BY_CODE[data.organizationTypeCode] ?? ORG_TYPE_BY_CODE['ET-001'];
  const tplMeta = TEMPLATE_BY_KEY[data.templateFamily] ?? TEMPLATE_BY_KEY.premium_modern;
  const statusMeta = PUBLISH_STATUS_META[data.publishStatus] ?? PUBLISH_STATUS_META.draft;
  const username = data.website?.username ?? data.website?.requestedUsername ?? data.domain?.username ?? null;
  const isLive = data.website?.status === 'active' || data.publishStatus === 'published';
  const hasOpenRequest = data.publishStatus === 'pending_approval' || data.publishStatus === 'under_review';
  const hasLogo = data.media.some((m) => m.kind === 'logo');
  const hasBanner = data.media.some((m) => m.kind === 'banner');
  const galleryPhotos = data.media.filter((m) => m.kind === 'gallery');
  const videos = data.media.filter((m) => m.kind === 'video');
  const canSubmit = data.completion.readyForSubmission && Boolean(username) && !hasOpenRequest && data.publishStatus !== 'suspended';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">
            Review your organization website readiness, track Super Admin approval, and submit your website to go live on ELTNOY.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenMyWebsite && (
            <button type="button" onClick={onOpenMyWebsite} className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-800 hover:bg-brand-100">
              <Sparkles className="h-3.5 w-3.5" /> Edit Website Content
            </button>
          )}
          {isLive && username && (
            <a href={siteUrl(username, host)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-600">
              <ExternalLink className="h-3.5 w-3.5" /> Open Live Website
            </a>
          )}
          <button type="button" onClick={() => { setNotice(null); resource.reload(); }} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {notice && (
        <p role={notice.ok ? 'status' : 'alert'} className={`rounded-xl border p-3.5 text-sm font-medium ${notice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>
          {notice.text}
        </p>
      )}

      {(data.publishStatus === 'changes_requested' || data.publishStatus === 'suspended') && data.website?.statusReason && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="font-extrabold">{data.publishStatus === 'suspended' ? 'Website Suspended by ELTNOY' : 'Changes Requested by Super Admin'}</p>
            <p className="mt-1">{data.website.statusReason}</p>
          </div>
        </div>
      )}

      {/* Top Overview Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Organisation ID</p>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <p className="truncate font-mono text-sm font-black text-eltnoy-navy-800">{data.instituteCode ?? 'Pending Allocation'}</p>
            {data.instituteCode && (
              <button type="button" aria-label="Copy Organisation ID" onClick={() => void navigator.clipboard?.writeText(data.instituteCode!).then(() => setNotice({ ok: true, text: 'Organisation ID copied.' }))} className="rounded-md border border-slate-200 p-1 text-slate-500 hover:bg-slate-50">
                <Copy className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">{orgMeta.name} ({orgMeta.code})</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Assigned Domain</p>
          <p className="mt-1.5 truncate font-mono text-sm font-black text-brand-800">{username ? subdomainUrl(username) : 'Not reserved yet'}</p>
          <p className="mt-1 truncate text-xs text-slate-500">{username ? siteUrl(username, host) : 'Reserve username in My Website'}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Selected Template</p>
          <p className="mt-1.5 text-sm font-black text-eltnoy-navy-800">{tplMeta.shortTag} – {tplMeta.name}</p>
          <p className="mt-1 text-xs text-slate-500">Live Version: {data.liveVersion > 0 ? `v${data.liveVersion}` : 'Not published yet'}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Publishing Status</p>
          <div className="mt-2"><Badge tone={statusMeta.tone}>{statusMeta.label}</Badge></div>
          <p className="mt-1.5 text-xs text-slate-500">
            {data.domain?.validUntil ? `Domain valid until ${dateText(data.domain.validUntil)}` : '1-year domain validity on approval (₹900/yr renewal)'}
          </p>
        </div>
      </div>

      {/* Main 2-column Publish Readiness + Request Submission */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <Panel title="Website Completion & Readiness Checklist" description="Complete all required content and upload organization photos before submitting.">
          <div className="mb-4">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-700">Completion Progress</span>
              <span className={data.completion.percent >= 80 ? 'text-emerald-700' : 'text-brand-700'}>{data.completion.percent}%</span>
            </div>
            <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-300 ${data.completion.percent >= 80 ? 'bg-emerald-600' : 'bg-brand-600'}`}
                style={{ width: `${data.completion.percent}%` }}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                <ImageIcon className="h-4 w-4 text-brand-700" /> Uploaded Media Summary
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
                <li className="flex justify-between"><span>Organization Logo</span><strong className={hasLogo ? 'text-emerald-700' : 'text-amber-700'}>{hasLogo ? 'Uploaded' : 'Missing'}</strong></li>
                <li className="flex justify-between"><span>Hero Banner</span><strong className={hasBanner ? 'text-emerald-700' : 'text-amber-700'}>{hasBanner ? 'Uploaded' : 'Missing'}</strong></li>
                <li className="flex justify-between"><span>Gallery Photos</span><strong>{galleryPhotos.length} / 12</strong></li>
                <li className="flex justify-between"><span>Campus Videos</span><strong>{videos.length} / 4</strong></li>
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                <ShieldCheck className="h-4 w-4 text-brand-700" /> Missing / Recommended Items
              </h3>
              {data.completion.missingItems.length === 0 ? (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> All checklist items completed!
                </p>
              ) : (
                <ul className="mt-2 space-y-1 text-xs text-amber-900">
                  {data.completion.missingItems.map((item) => (
                    <li key={item} className="flex items-start gap-1.5">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {galleryPhotos.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold text-slate-700">Uploaded Organization Photographs</p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {galleryPhotos.slice(0, 6).map((m) => (
                  <img key={m.id} src={`/api/center/website/media/${encodeURIComponent(m.id)}/content`} alt="Organization" className="aspect-video w-full rounded-lg border border-slate-200 object-cover" />
                ))}
              </div>
            </div>
          )}
        </Panel>

        <Panel title="Submit Website Publish Request" description="Your website updates safely in draft. Live publishing requires Super Admin approval.">
          {hasOpenRequest ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <div className="flex items-center gap-2 font-extrabold">
                <Clock className="h-4 w-4 text-amber-700" />
                {data.publishStatus === 'under_review' ? 'Currently Under Super Admin Review' : 'Pending Super Admin Approval'}
              </div>
              <p className="mt-1.5 text-xs leading-5 text-amber-900">
                Your publish request is in the Super Admin queue. You will receive an instant notification once your website is published or if any changes are requested.
              </p>
            </div>
          ) : (
            <form onSubmit={(e) => void submitPublishRequest(e)} className="space-y-3">
              <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-3 text-xs text-brand-950">
                <p className="font-bold flex items-center gap-1.5"><Globe className="h-3.5 w-3.5 text-brand-700" /> Single-Website Protection Active</p>
                <p className="mt-1 text-slate-600">
                  Publishing updates your primary website ({username ? subdomainUrl(username) : 'unassigned'}) and creates a versioned backup snapshot. No duplicate website is ever created.
                </p>
              </div>
              <label className="block text-xs font-bold text-slate-700">
                Note for Super Admin (Optional)
                <textarea
                  rows={3}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Mention any special updates, photos added, or custom domain details..."
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </label>
              <button
                type="submit"
                disabled={!canSubmit || busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {busy ? 'Submitting Request…' : isLive ? 'Request to Publish Updated Website' : 'Request to Publish Website'}
              </button>
              {!canSubmit && !hasOpenRequest && (
                <p className="text-xs text-amber-800">
                  {data.publishStatus === 'suspended'
                    ? 'Your website is suspended. Contact ELTNOY Support.'
                    : 'Reserve a username and complete your Organization Name & About section (at least 20 characters) in My Website first.'}
                </p>
              )}
            </form>
          )}
        </Panel>
      </div>

      {/* Request History & Version Rollback */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel title="Publish Request History">
          {data.publishRequests.length === 0 ? (
            <p className="text-sm text-slate-500">No publish requests submitted yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {data.publishRequests.map((req) => {
                const st = PUBLISH_STATUS_META[req.status as PublishStatus] ?? { label: req.status, tone: 'slate' as const };
                return (
                  <li key={req.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      <span className="text-slate-500">{dateTimeText(req.requestedAt)} · {req.completionPercent}% complete</span>
                    </div>
                    {req.note && <p className="mt-1.5 text-slate-700"><span className="font-semibold">Your note:</span> {req.note}</p>}
                    {req.reviewNote && <p className="mt-1 text-brand-900"><span className="font-semibold">Super Admin:</span> {req.reviewNote}</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Published Version History & Rollback" description="Restore any previous published snapshot back into your editable draft.">
          {data.versions.length === 0 ? (
            <p className="text-sm text-slate-500">Version snapshots are created automatically each time Super Admin publishes your website.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {data.versions.map((ver) => {
                const tm = TEMPLATE_BY_KEY[ver.templateFamily as TemplateFamily];
                return (
                  <li key={ver.versionNumber} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="font-bold text-slate-900 flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5 text-brand-700" />
                        Version v{ver.versionNumber} {ver.versionNumber === data.liveVersion && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">LIVE</span>}
                      </p>
                      <p className="mt-0.5 text-slate-500">{tm ? `${tm.shortTag} (${tm.name})` : ver.templateFamily} · {dateTimeText(ver.publishedAt)}</p>
                      {ver.summary && <p className="mt-0.5 text-slate-600">{ver.summary}</p>}
                    </div>
                    <button
                      type="button"
                      disabled={rollingBack !== null}
                      onClick={() => void rollbackVersion(ver.versionNumber)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> {rollingBack === ver.versionNumber ? 'Restoring…' : 'Restore to Draft'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
};

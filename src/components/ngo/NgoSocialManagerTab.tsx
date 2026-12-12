// Phase 4: Paid Social Media Manager inside NGO Dashboard
// Multi-platform Post Composer, 6 NGO Caption Templates, 1080x1080 Branded PNG Poster Studio,
// Content Queue, Engagement Analytics, Connected Channels & Paid Add-On Gate.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  Hash,
  Image as ImageIcon,
  Lock,
  Megaphone,
  Palette,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../../api';
import {
  NGO_SOCIAL_TEMPLATES,
  SOCIAL_MANAGER_PLANS,
  SOCIAL_PLATFORMS,
  defaultSocialChannels,
  wrapPosterLines,
  type ResolvedSocialSubscription,
  type SocialChannelsConfig,
  type SocialPlanId,
  type SocialPlatformId,
  type SocialPostRecord,
  type SocialPostStatus,
} from '../../utils/ngoSocialManager';

interface SocialSummary {
  totalPosts: number;
  scheduledCount: number;
  publishedCount: number;
  draftCount: number;
  activeChannels: number;
  totalReach: number;
  totalEngagement: number;
}

interface SocialWorkspaceResponse {
  ngoName: string;
  username: string | null;
  subscription: ResolvedSocialSubscription;
  channels: SocialChannelsConfig;
  posts: SocialPostRecord[];
  summary: SocialSummary;
}

type StudioSubTab = 'composer' | 'queue' | 'channels' | 'billing';

function renderBrandedPoster(
  canvas: HTMLCanvasElement,
  input: {
    ngoName: string;
    badge: string;
    headline: string;
    subtext: string;
    ctaUrl: string;
    brandColorHex: string;
  },
): string {
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const W = 1080;
  const H = 1080;
  canvas.width = W;
  canvas.height = H;

  const accent = /^#[0-9a-fA-F]{6}$/.test(input.brandColorHex) ? input.brandColorHex : '#0F4C81';
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, accent);
  grad.addColorStop(1, '#0B192C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.arc(950, 140, 240, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(120, 960, 280, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 3;
  ctx.strokeRect(56, 56, W - 112, H - 112);

  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(88, 102, 460, 56);
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 22px system-ui, -apple-system, sans-serif';
  ctx.fillText((input.badge || 'OFFICIAL NGO UPDATE').toUpperCase().slice(0, 34), 114, 138);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 32px system-ui, -apple-system, sans-serif';
  ctx.fillText((input.ngoName || 'NGO Organization').slice(0, 48), 88, 232);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(88, 254, 130, 7);

  const headlineLines = wrapPosterLines(input.headline || 'Together We Create Real Impact', 21, 4);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 66px system-ui, -apple-system, sans-serif';
  headlineLines.forEach((line, idx) => {
    ctx.fillText(line, 88, 376 + idx * 84);
  });

  const subY = 392 + Math.max(1, headlineLines.length) * 84 + 28;
  const subLines = wrapPosterLines(
    input.subtext || 'Verified grassroots work & 100% transparent utilization.',
    42,
    3,
  );
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 30px system-ui, -apple-system, sans-serif';
  subLines.forEach((line, idx) => {
    ctx.fillText(line, 88, subY + idx * 44);
  });

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(88, 864, W - 176, 114);
  ctx.fillStyle = '#93C5FD';
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('OFFICIAL PORTAL & VERIFIED IMPACT', 122, 912);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px system-ui, -apple-system, sans-serif';
  const cleanUrl = (input.ctaUrl || 'Official Portal').replace(/^https?:\/\//i, '').slice(0, 56);
  ctx.fillText(cleanUrl, 122, 954);
  return canvas.toDataURL('image/png');
}

export const NgoSocialManagerTab: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [workspace, setWorkspace] = useState<SocialWorkspaceResponse | null>(null);
  const [subTab, setSubTab] = useState<StudioSubTab>('composer');

  const [planId, setPlanId] = useState<SocialPlanId>('annual');
  const [utrNumber, setUtrNumber] = useState('');
  const [payerName, setPayerName] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [campaignTag, setCampaignTag] = useState('Fundraising');
  const [posterBadge, setPosterBadge] = useState('OFFICIAL NGO UPDATE');
  const [posterHeadline, setPosterHeadline] = useState('Your Support Creates Lasting Change');
  const [posterSubtext, setPosterSubtext] = useState('Verified field outcomes & instant 80G tax-exemption receipts.');
  const [posterDataUrl, setPosterDataUrl] = useState('');
  const [selectedPlatforms, setSelectedPlatforms] = useState<SocialPlatformId[]>(['instagram', 'facebook', 'whatsapp']);
  const [postStatus, setPostStatus] = useState<SocialPostStatus>('scheduled');
  const [scheduledFor, setScheduledFor] = useState(() => {
    const dt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    return dt.toISOString().slice(0, 16);
  });

  const [channelsForm, setChannelsForm] = useState<SocialChannelsConfig>(defaultSocialChannels());

  const [queueFilter, setQueueFilter] = useState<'all' | SocialPostStatus>('all');
  const [editingMetricsId, setEditingMetricsId] = useState<string | null>(null);
  const [metricsDraft, setMetricsDraft] = useState({ reach: 0, likes: 0, shares: 0, clicks: 0, livePostUrl: '' });

  const posterCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<SocialWorkspaceResponse>('/api/ngo/admin/social-manager');
      setWorkspace(res);
      setChannelsForm(res.channels);
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      if (!hashtags && res.channels.defaultHashtags) setHashtags(res.channels.defaultHashtags);
      if (!ctaUrl && (res.channels.defaultCtaUrl || res.username)) {
        setCtaUrl(res.channels.defaultCtaUrl || (res.username && origin ? `${origin}/i/${res.username}` : ''));
      }
      if (!payerName && res.ngoName) setPayerName(res.ngoName);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load Social Media Manager.');
    } finally {
      setLoading(false);
    }
  }, [ctaUrl, hashtags, payerName]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!posterCanvasRef.current || !workspace?.subscription.isActive) return;
    const url = renderBrandedPoster(posterCanvasRef.current, {
      ngoName: workspace.ngoName,
      badge: posterBadge,
      headline: posterHeadline || title,
      subtext: posterSubtext,
      ctaUrl: ctaUrl || workspace.channels.defaultCtaUrl || (workspace.username ? `/i/${workspace.username}` : 'Official Portal'),
      brandColorHex: channelsForm.brandColorHex,
    });
    setPosterDataUrl(url);
  }, [workspace, posterBadge, posterHeadline, posterSubtext, title, ctaUrl, channelsForm.brandColorHex, subTab]);

  const strictCharLimit = useMemo(() => {
    if (selectedPlatforms.length === 0) return 2200;
    return Math.min(
      ...selectedPlatforms.map((id) => SOCIAL_PLATFORMS.find((p) => p.id === id)?.maxChars ?? 2200),
    );
  }, [selectedPlatforms]);

  const totalCaptionLength = caption.trim().length + (hashtags.trim() ? hashtags.trim().length + 2 : 0);

  const togglePlatform = (id: SocialPlatformId) => {
    setSelectedPlatforms((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((p) => p !== id) : prev) : [...prev, id],
    );
  };

  const applyTemplate = (templateId: string) => {
    const tpl = NGO_SOCIAL_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl || !workspace) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const built = tpl.build({
      ngoName: workspace.ngoName,
      ctaUrl: ctaUrl || workspace.channels.defaultCtaUrl || (workspace.username && origin ? `${origin}/i/${workspace.username}` : ''),
      defaultHashtags: channelsForm.defaultHashtags,
    });
    setTitle(built.title);
    setCaption(built.caption);
    setHashtags(built.hashtags);
    setPosterHeadline(built.posterHeadline);
    setPosterSubtext(built.posterSubtext);
    setPosterBadge(built.posterBadge);
    setCampaignTag(tpl.campaignTag);
    setSelectedPlatforms([...tpl.recommendedPlatforms]);
    setNotice({ ok: true, text: `Applied "${tpl.label}" template & updated 1080x1080 poster.` });
  };

  const copyPostText = async (postCaption: string, postHashtags: string, postCta: string) => {
    const text = [postCaption.trim(), postCta.trim() ? `Link: ${postCta.trim()}` : '', postHashtags.trim()]
      .filter(Boolean)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setNotice({ ok: true, text: 'Caption, link & hashtags copied to clipboard!' });
    } catch {
      setNotice({ ok: false, text: 'Could not copy automatically. Please copy manually.' });
    }
  };

  const submitActivation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiRequest<{ subscription: ResolvedSocialSubscription }>('/api/ngo/admin/social-manager/activate-request', {
        method: 'POST',
        body: JSON.stringify({ planId, utrNumber, payerName, paymentDate }),
      });
      setWorkspace((prev) => (prev ? { ...prev, subscription: res.subscription } : prev));
      setNotice({
        ok: true,
        text: 'Activation request submitted! Once Super Admin verifies your UPI UTR, your Social Media Manager unlocks automatically.',
      });
      setUtrNumber('');
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Activation request failed.' });
    } finally {
      setBusy(false);
    }
  };

  const saveChannels = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiRequest<{ channels: SocialChannelsConfig; summary: SocialSummary }>('/api/ngo/admin/social-manager/channels', {
        method: 'PUT',
        body: JSON.stringify(channelsForm),
      });
      setWorkspace((prev) => (prev ? { ...prev, channels: res.channels, summary: res.summary } : prev));
      setNotice({ ok: true, text: 'Connected social channels & brand kit saved.' });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not save channels.' });
    } finally {
      setBusy(false);
    }
  };

  const createPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiRequest<{ post: SocialPostRecord; summary: SocialSummary }>('/api/ngo/admin/social-manager/posts', {
        method: 'POST',
        body: JSON.stringify({
          title,
          caption,
          hashtags,
          ctaUrl,
          campaignTag,
          posterHeadline,
          posterSubtext,
          posterBadge,
          platforms: selectedPlatforms,
          status: postStatus,
          scheduledFor: postStatus === 'scheduled' ? scheduledFor : null,
        }),
      });
      setWorkspace((prev) =>
        prev ? { ...prev, posts: [res.post, ...prev.posts], summary: res.summary } : prev,
      );
      setNotice({ ok: true, text: `Post ${res.post.postCode} saved to your Content Queue.` });
      setTitle('');
      setCaption('');
      setSubTab('queue');
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not create post.' });
    } finally {
      setBusy(false);
    }
  };

  const updatePost = async (postId: string, payload: Record<string, unknown>, successText: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiRequest<{ removed: boolean; post: SocialPostRecord | null; summary: SocialSummary }>(
        `/api/ngo/admin/social-manager/posts/${encodeURIComponent(postId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      setWorkspace((prev) => {
        if (!prev) return prev;
        const nextPosts = res.removed
          ? prev.posts.filter((p) => p.id !== postId)
          : prev.posts.map((p) => (p.id === postId && res.post ? res.post : p));
        return { ...prev, posts: nextPosts, summary: res.summary };
      });
      setEditingMetricsId(null);
      setNotice({ ok: true, text: successText });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusy(false);
    }
  };

  if (loading && !workspace) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        Loading NGO Social Media Manager…
      </div>
    );
  }

  if (error || !workspace) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
        {error || 'Unable to load Social Media Manager.'}
      </div>
    );
  }

  const sub = workspace.subscription;
  const filteredPosts = workspace.posts.filter((p) => (queueFilter === 'all' ? true : p.status === queueFilter));

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-950 via-brand-900 to-slate-900 p-5 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
              <Sparkles className="h-3.5 w-3.5" /> Paid NGO Add-On · All-in-One Social Studio
            </div>
            <h3 className="mt-2 text-xl font-extrabold">NGO Social Media Manager</h3>
            <p className="mt-1 max-w-2xl text-xs text-slate-200">
              Plan campaigns, generate Hinglish/English donation captions, export 1080×1080 branded posters, and track reach across Instagram, Facebook, WhatsApp, X, LinkedIn &amp; YouTube — directly inside your NGO dashboard.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                sub.isActive
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                  : sub.status === 'pending_verification'
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                    : 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
              }`}
            >
              {sub.isActive
                ? `ACTIVE · ${sub.daysRemaining}d left`
                : sub.status === 'pending_verification'
                  ? 'PENDING VERIFICATION'
                  : 'LOCKED · PAID ADD-ON'}
            </span>
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
        </div>
      </div>

      {notice && (
        <div
          role={notice.ok ? 'status' : 'alert'}
          className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
            notice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {notice.text}
        </div>
      )}

      {!sub.isActive ? (
        <div className="grid gap-5 lg:grid-cols-5">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-3">
            <div className="flex items-center gap-2 text-brand-800">
              <Lock className="h-5 w-5" />
              <h4 className="text-base font-extrabold">Unlock Your Dedicated NGO Social Media Manager</h4>
            </div>
            <p className="text-xs text-slate-600">
              No need to pay separately for external design tools, schedulers, or agencies. Everything your NGO team needs to grow donors and volunteers lives right here:
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { title: '6 NGO Caption Templates', desc: 'Instant 80G Donation Appeals, Impact Milestones, Scholarship Alerts, Live Meet invites & Hinglish posts.' },
                { title: '1080×1080 Branded Poster Studio', desc: 'Auto-branded square posters with your NGO name, headline, accent color & portal URL — 1-click PNG download.' },
                { title: '6-Platform Content Calendar', desc: 'Draft, schedule, copy & publish across Instagram, Facebook, WhatsApp Channel, X, LinkedIn & YouTube.' },
                { title: 'Reach & Engagement Tracker', desc: 'Track post reach, likes, shares & donation clicks so CSR sponsors see your grassroots visibility.' },
              ].map((feat) => (
                <div key={feat.title} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-extrabold text-slate-900">{feat.title}</p>
                  <p className="mt-1 text-[11px] text-slate-600">{feat.desc}</p>
                </div>
              ))}
            </div>

            {sub.status === 'pending_verification' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <p className="font-extrabold">Payment Verification Pending</p>
                <p className="mt-1">
                  Plan: <strong>{SOCIAL_MANAGER_PLANS[sub.planId].label}</strong> (₹{SOCIAL_MANAGER_PLANS[sub.planId].feeInr}) · UTR:{' '}
                  <span className="font-mono font-bold">{sub.utrNumber}</span>. ELTNOY Super Admin will approve and unlock your workspace shortly.
                </p>
              </div>
            )}
            {sub.status === 'rejected' && sub.decisionNote && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
                <p className="font-extrabold">Previous Request Rejected</p>
                <p className="mt-1">Note: {sub.decisionNote}</p>
              </div>
            )}
          </div>

          <form onSubmit={(e) => void submitActivation(e)} className="space-y-3 rounded-2xl border border-brand-200 bg-brand-50/40 p-5 lg:col-span-2">
            <h4 className="text-sm font-extrabold text-brand-900">Activate Paid Social Media Pack</h4>
            <div className="grid gap-2">
              {(['annual', 'monthly'] as const).map((pid) => {
                const p = SOCIAL_MANAGER_PLANS[pid];
                const active = planId === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setPlanId(pid)}
                    className={`rounded-xl border p-3 text-left transition ${
                      active ? 'border-brand-700 bg-white ring-2 ring-brand-200' : 'border-slate-200 bg-white/70 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900">{p.label}</span>
                      <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-extrabold text-brand-800">{p.badge}</span>
                    </div>
                    <p className="mt-1 text-lg font-black text-brand-800">₹{p.feeInr.toLocaleString('en-IN')}</p>
                    <p className="text-[11px] text-slate-600">{p.subtitle}</p>
                  </button>
                );
              })}
            </div>

            <label className="block text-xs font-bold text-slate-700">
              UPI / Bank UTR Reference *
              <input
                required
                minLength={6}
                maxLength={64}
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value)}
                placeholder="e.g. 434512890123"
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Payer / Organisation Name *
              <input
                required
                minLength={2}
                maxLength={120}
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Payment Date
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-brand-600 disabled:opacity-50"
            >
              {busy ? 'Submitting…' : `Submit ₹${SOCIAL_MANAGER_PLANS[planId].feeInr} Activation Proof`}
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Total Posts', value: workspace.summary.totalPosts },
              { label: 'Scheduled', value: workspace.summary.scheduledCount },
              { label: 'Published', value: workspace.summary.publishedCount },
              { label: 'Connected Channels', value: `${workspace.summary.activeChannels}/6` },
              { label: 'Total Reach', value: workspace.summary.totalReach.toLocaleString('en-IN') },
              { label: 'Engagements', value: workspace.summary.totalEngagement.toLocaleString('en-IN') },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{kpi.label}</p>
                <p className="mt-1 text-xl font-black text-slate-900">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1.5 text-xs font-extrabold">
            {(
              [
                { id: 'composer', label: 'Post Composer & Poster Studio', icon: Megaphone },
                { id: 'queue', label: `Content Queue & Analytics (${workspace.posts.length})`, icon: CalendarClock },
                { id: 'channels', label: `Channels & Brand Kit (${workspace.summary.activeChannels}/6)`, icon: Palette },
                { id: 'billing', label: 'Plan & Validity', icon: CheckCircle2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 transition ${
                    subTab === tab.id ? 'bg-brand-700 text-white shadow-sm' : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {tab.label}
                </button>
              );
            })}
          </div>

          {subTab === 'composer' && (
            <div className="grid gap-5 lg:grid-cols-12">
              <form onSubmit={(e) => void createPost(e)} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide text-brand-700">1-Click NGO Caption Templates</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {NGO_SOCIAL_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyTemplate(tpl.id)}
                        className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-bold text-brand-800 hover:bg-brand-100"
                      >
                        + {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold text-slate-700">Target Platforms *</p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {SOCIAL_PLATFORMS.map((pl) => {
                      const active = selectedPlatforms.includes(pl.id);
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => togglePlatform(pl.id)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-extrabold transition ${
                            active ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {pl.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Post Title / Campaign Name *
                    <input
                      required
                      minLength={3}
                      maxLength={140}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Winter Blanket Drive Appeal"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Campaign Tag
                    <input
                      maxLength={64}
                      value={campaignTag}
                      onChange={(e) => setCampaignTag(e.target.value)}
                      placeholder="Fundraising, Volunteers, Scholarship..."
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </label>
                </div>

                <label className="block text-xs font-bold text-slate-700">
                  <span className="flex items-center justify-between">
                    <span>Post Caption *</span>
                    <span className={`text-[11px] font-bold ${totalCaptionLength > strictCharLimit ? 'text-rose-600' : 'text-slate-500'}`}>
                      {totalCaptionLength} / {strictCharLimit} chars (strictest selected platform)
                    </span>
                  </span>
                  <textarea
                    required
                    rows={5}
                    maxLength={4000}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Write your NGO story, appeal, or announcement..."
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-slate-700">
                    <span className="inline-flex items-center gap-1"><Hash className="h-3.5 w-3.5" /> Hashtags</span>
                    <input
                      maxLength={400}
                      value={hashtags}
                      onChange={(e) => setHashtags(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    <span className="inline-flex items-center gap-1"><Globe className="h-3.5 w-3.5" /> Call-to-Action Link</span>
                    <input
                      maxLength={300}
                      value={ctaUrl}
                      onChange={(e) => setCtaUrl(e.target.value)}
                      placeholder="Donation or application page URL"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Status
                    <select
                      value={postStatus}
                      onChange={(e) => setPostStatus(e.target.value as SocialPostStatus)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="draft">Save as Draft</option>
                      <option value="published">Mark Published Now</option>
                    </select>
                  </label>
                  {postStatus === 'scheduled' && (
                    <label className="block text-xs font-bold text-slate-700">
                      Schedule Date &amp; Time
                      <input
                        type="datetime-local"
                        value={scheduledFor}
                        onChange={(e) => setScheduledFor(e.target.value)}
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </label>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-brand-600 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" /> {busy ? 'Saving…' : 'Save to Content Queue'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyPostText(caption, hashtags, ctaUrl)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="h-4 w-4" /> Copy Caption
                  </button>
                </div>
              </form>

              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-slate-900">
                    <ImageIcon className="h-4 w-4 text-brand-700" />
                    <h4 className="text-sm font-extrabold">1080×1080 Branded Poster Studio</h4>
                  </div>
                  {posterDataUrl && (
                    <a
                      href={posterDataUrl}
                      download="ngo-social-poster.png"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-600"
                    >
                      <Download className="h-3.5 w-3.5" /> Download PNG
                    </a>
                  )}
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900 shadow-sm">
                  <canvas ref={posterCanvasRef} className="block aspect-square w-full" />
                </div>

                <div className="space-y-2 pt-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Poster Top Badge
                    <input
                      maxLength={60}
                      value={posterBadge}
                      onChange={(e) => setPosterBadge(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Poster Headline
                    <input
                      maxLength={120}
                      value={posterHeadline}
                      onChange={(e) => setPosterHeadline(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Poster Subtext
                    <input
                      maxLength={220}
                      value={posterSubtext}
                      onChange={(e) => setPosterSubtext(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {subTab === 'queue' && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'scheduled', 'published', 'draft', 'archived'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setQueueFilter(st)}
                      className={`rounded-full border px-3 py-1 text-xs font-bold capitalize ${
                        queueFilter === st ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {filteredPosts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                  No posts in this view yet. Create your first campaign post in the Composer tab.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredPosts.map((post) => (
                    <div key={post.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-brand-700">{post.postCode}</span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold uppercase text-slate-700">{post.status}</span>
                            {post.campaignTag && (
                              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">{post.campaignTag}</span>
                            )}
                            {post.platforms.map((pl) => (
                              <span key={pl} className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                                {pl}
                              </span>
                            ))}
                          </div>
                          <h5 className="mt-1.5 text-sm font-extrabold text-slate-900">{post.title}</h5>
                        </div>
                        <div className="text-right text-[11px] text-slate-500">
                          {post.scheduledFor && <p>Scheduled: {post.scheduledFor.replace('T', ' ')}</p>}
                          {post.publishedAt && <p className="font-semibold text-emerald-700">Published: {post.publishedAt.slice(0, 10)}</p>}
                        </div>
                      </div>

                      <p className="mt-2 whitespace-pre-line text-xs text-slate-700">{post.caption}</p>
                      {post.hashtags && <p className="mt-1 text-xs font-semibold text-brand-700">{post.hashtags}</p>}

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1 font-bold"><BarChart3 className="h-3.5 w-3.5 text-brand-700" /> Reach: {post.metrics.reach}</span>
                          <span>Likes: {post.metrics.likes}</span>
                          <span>Shares: {post.metrics.shares}</span>
                          <span>Clicks: {post.metrics.clicks}</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => void copyPostText(post.caption, post.hashtags, post.ctaUrl)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <Copy className="h-3 w-3" /> Copy
                          </button>
                          {post.status !== 'published' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void updatePost(post.id, { status: 'published' }, `${post.postCode} marked as published.`)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-600"
                            >
                              <Share2 className="h-3 w-3" /> Mark Published
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMetricsId(editingMetricsId === post.id ? null : post.id);
                              setMetricsDraft({
                                reach: post.metrics.reach,
                                likes: post.metrics.likes,
                                shares: post.metrics.shares,
                                clicks: post.metrics.clicks,
                                livePostUrl: post.livePostUrl,
                              });
                            }}
                            className="rounded-lg border border-brand-300 bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-800"
                          >
                            Log Analytics
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void updatePost(post.id, { remove: true }, `${post.postCode} removed.`)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        </div>
                      </div>

                      {editingMetricsId === post.id && (
                        <div className="mt-3 grid gap-2 rounded-xl border border-brand-200 bg-brand-50/40 p-3 sm:grid-cols-5">
                          {(
                            [
                              { key: 'reach', label: 'Reach' },
                              { key: 'likes', label: 'Likes' },
                              { key: 'shares', label: 'Shares' },
                              { key: 'clicks', label: 'Donation Clicks' },
                            ] as const
                          ).map((field) => (
                            <label key={field.key} className="text-[11px] font-bold text-slate-700">
                              {field.label}
                              <input
                                type="number"
                                min={0}
                                value={metricsDraft[field.key]}
                                onChange={(e) => setMetricsDraft((prev) => ({ ...prev, [field.key]: Number(e.target.value) || 0 }))}
                                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                              />
                            </label>
                          ))}
                          <div className="flex items-end">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void updatePost(
                                  post.id,
                                  {
                                    metrics: {
                                      reach: metricsDraft.reach,
                                      likes: metricsDraft.likes,
                                      shares: metricsDraft.shares,
                                      clicks: metricsDraft.clicks,
                                    },
                                    livePostUrl: metricsDraft.livePostUrl,
                                  },
                                  `Analytics updated for ${post.postCode}.`,
                                )
                              }
                              className="w-full rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-extrabold text-white"
                            >
                              Save Metrics
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {subTab === 'channels' && (
            <form onSubmit={(e) => void saveChannels(e)} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">Connected Social Media Handles &amp; Brand Kit</h4>
                <p className="text-xs text-slate-600">Save all 6 NGO social handles and default brand styling used in your 1080×1080 posters and caption templates.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {SOCIAL_PLATFORMS.map((pl) => (
                  <label key={pl.id} className="block text-xs font-bold text-slate-700">
                    {pl.label}
                    <input
                      maxLength={260}
                      value={channelsForm[pl.id]}
                      onChange={(e) => setChannelsForm((prev) => ({ ...prev, [pl.id]: e.target.value }))}
                      placeholder={pl.placeholderHandle}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </label>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                  Default NGO Hashtags
                  <input
                    maxLength={400}
                    value={channelsForm.defaultHashtags}
                    onChange={(e) => setChannelsForm((prev) => ({ ...prev, defaultHashtags: e.target.value }))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Poster Brand Color
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={channelsForm.brandColorHex}
                      onChange={(e) => setChannelsForm((prev) => ({ ...prev, brandColorHex: e.target.value.toUpperCase() }))}
                      className="h-9 w-12 cursor-pointer rounded border border-slate-300"
                    />
                    <input
                      maxLength={16}
                      value={channelsForm.brandColorHex}
                      onChange={(e) => setChannelsForm((prev) => ({ ...prev, brandColorHex: e.target.value.toUpperCase() }))}
                      className="block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </label>
              </div>
              <label className="block text-xs font-bold text-slate-700">
                Default Donation / Portal CTA Link
                <input
                  maxLength={300}
                  value={channelsForm.defaultCtaUrl}
                  onChange={(e) => setChannelsForm((prev) => ({ ...prev, defaultCtaUrl: e.target.value }))}
                  placeholder="Your official NGO website or donation page URL"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-brand-600 disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Save Channels & Brand Kit'}
              </button>
            </form>
          )}

          {subTab === 'billing' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h4 className="text-sm font-extrabold text-slate-900">Active Social Media Manager Subscription</h4>
              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <p className="text-emerald-700 font-bold">Current Plan</p>
                  <p className="mt-1 text-base font-black text-emerald-950">{SOCIAL_MANAGER_PLANS[sub.planId].label}</p>
                  <p className="text-emerald-800">₹{SOCIAL_MANAGER_PLANS[sub.planId].feeInr.toLocaleString('en-IN')}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-slate-500 font-bold">Validity</p>
                  <p className="mt-1 text-base font-black text-slate-900">{sub.daysRemaining} Days Remaining</p>
                  <p className="text-slate-600">Expires: {sub.expiresAt ? sub.expiresAt.slice(0, 10) : '—'}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-slate-500 font-bold">Last Verified UTR</p>
                  <p className="mt-1 font-mono text-sm font-black text-slate-900">{sub.utrNumber || '—'}</p>
                  <p className="text-slate-600">Activated: {sub.activatedAt ? sub.activatedAt.slice(0, 10) : '—'}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Edit3,
  Image as ImageIcon,
  IndianRupee,
  Megaphone,
  MousePointerClick,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../api';

interface PromoAd {
  id: string;
  badge: string;
  tag: 'NEW LAUNCH' | 'MONETIZATION AD';
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetSectionId: string;
  externalUrl: string | null;
  imageUrl: string | null;
  gradient: string;
  accentCls: string;
  sponsorName: string | null;
  monthlyRateInr: number;
  displayOrder: number;
  isActive: boolean;
  clicksCount: number;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface RevenueOrder {
  id: string;
  instituteUserId: string;
  instituteCode: string;
  instituteName: string;
  module: string;
  itemTitle: string;
  billingCycle: string;
  amountInr: number;
  utrNumber: string;
  metadata: Record<string, unknown>;
  status: 'pending_verification' | 'approved' | 'completed' | 'rejected';
  adminNotes: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface RevenueAdsOverview {
  summary: {
    approvedRevenueInr: number;
    pendingRevenueInr: number;
    pendingCount: number;
    totalOrders: number;
    activeAdsCount: number;
    totalAdsCount: number;
    activeAdMonthlyRevenueInr: number;
    totalAdClicks: number;
    byModule: Record<string, { count: number; approvedInr: number; pendingInr: number }>;
  };
  ads: PromoAd[];
  orders: RevenueOrder[];
}

const GRADIENT_PRESETS: { label: string; value: string; accent: string }[] = [
  { label: 'Royal Violet', value: 'from-violet-600 via-indigo-600 to-blue-700', accent: 'bg-amber-300 text-slate-950' },
  { label: 'Emerald Teal', value: 'from-emerald-600 via-teal-600 to-cyan-700', accent: 'bg-white text-emerald-950' },
  { label: 'Rose Fuchsia', value: 'from-rose-600 via-fuchsia-600 to-purple-700', accent: 'bg-amber-300 text-slate-950' },
  { label: 'Sunset Amber', value: 'from-amber-500 via-orange-600 to-rose-600', accent: 'bg-white text-slate-950' },
  { label: 'Midnight Navy', value: 'from-slate-800 via-indigo-900 to-purple-900', accent: 'bg-amber-300 text-slate-950' },
];

const TARGET_SECTIONS: { id: string; label: string }[] = [
  { id: 'institute-marketing-services', label: 'Social Marketing & Promotion' },
  { id: 'institute-doc-utility', label: 'Utility Tool Suite (Credits & PDF)' },
  { id: 'institute-csr-funding', label: 'CSR Funding Application Portal (9-Step)' },
  { id: 'institute-eltnoy-services', label: 'Online Survey / CSR & ELTNOY Services' },
  { id: 'institute-exam-management', label: 'Offline / Online Exam Tender' },
  { id: 'institute-ngo-portal', label: 'Live Training for NGO' },
  { id: 'institute-staff', label: 'NGO Staff ERP' },
  { id: 'institute-training', label: 'Training & Workshops' },
  { id: 'institute-ai-mentor', label: 'AI Mentor (Paid Reports)' },
  { id: 'institute-cloud-storage', label: 'Cloud Storage Vault' },
  { id: 'institute-finance-reports', label: 'Finance & Auto P&L' },
  { id: 'institute-overview', label: 'NGO Dashboard Overview' },
];

const MODULE_LABELS: Record<string, string> = {
  ai_mentor: 'AI Mentor',
  paid_reports: 'Paid Reports',
  cloud_storage: 'Cloud Storage',
  marketing_services: 'Marketing Ads',
  services_store: 'Services Store',
  utility_tools: 'Utility Tools',
};

function formatInr(amount: number): string {
  return `₹${Math.round(amount || 0).toLocaleString('en-IN')}`;
}

const EMPTY_AD_FORM = {
  id: '' as string,
  badge: 'New Launch',
  tag: 'NEW LAUNCH' as 'NEW LAUNCH' | 'MONETIZATION AD',
  title: '',
  subtitle: '',
  ctaLabel: 'Explore Now',
  targetSectionId: 'institute-eltnoy-services',
  externalUrl: '',
  imageUrl: '',
  gradient: GRADIENT_PRESETS[0].value,
  accentCls: GRADIENT_PRESETS[0].accent,
  sponsorName: '',
  monthlyRateInr: '0',
  displayOrder: '10',
  isActive: true,
};

interface GlobalMarqueeConfig {
  message: string;
  badgeLabel: string;
  isActive: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export const SuperAdminRevenueAdsPanel: React.FC = () => {
  const [data, setData] = useState<RevenueAdsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'orders' | 'ads' | 'marquee'>('orders');

  // Orders filter & inline notes
  const [orderSearch, setOrderSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [orderNotes, setOrderNotes] = useState<Record<string, string>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // Ad create / edit form
  const [adForm, setAdForm] = useState(EMPTY_AD_FORM);
  const [savingAd, setSavingAd] = useState(false);
  const [togglingAdId, setTogglingAdId] = useState<string | null>(null);

  // Global Marquee Strip (controlled by Super Admin for ALL organisations)
  const [marqueeForm, setMarqueeForm] = useState<GlobalMarqueeConfig>({
    message: '★ Happy New Year 2027 to All Our Partners! ★',
    badgeLabel: 'News & Updates',
    isActive: true,
  });
  const [savingMarquee, setSavingMarquee] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [payload, marqueePayload] = await Promise.all([
        apiRequest<RevenueAdsOverview>('/api/admin/revenue-ads/overview'),
        apiRequest<{ marquee: GlobalMarqueeConfig }>('/api/admin/global-marquee').catch(() => null),
      ]);
      setData(payload);
      if (marqueePayload?.marquee) {
        setMarqueeForm({
          message: marqueePayload.marquee.message || '★ Happy New Year 2027 to All Our Partners! ★',
          badgeLabel: marqueePayload.marquee.badgeLabel || 'News & Updates',
          isActive: Boolean(marqueePayload.marquee.isActive),
          updatedBy: marqueePayload.marquee.updatedBy ?? null,
          updatedAt: marqueePayload.marquee.updatedAt ?? null,
        });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load Revenue & Ads overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSaveMarquee = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMessage = marqueeForm.message.trim();
    if (!cleanMessage) {
      setError('Marquee message cannot be empty.');
      return;
    }
    setSavingMarquee(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ marquee: GlobalMarqueeConfig }>('/api/admin/global-marquee', {
        method: 'PUT',
        body: JSON.stringify({
          message: cleanMessage,
          badgeLabel: marqueeForm.badgeLabel.trim() || 'News & Updates',
          isActive: marqueeForm.isActive,
        }),
      });
      if (res?.marquee) {
        setMarqueeForm(res.marquee);
      }
      setNotice('Global Marquee Strip updated live for all organisations.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update global marquee.');
    } finally {
      setSavingMarquee(false);
    }
  };

  useEffect(() => {
    void load();
  }, [load]);

  const summary = data?.summary ?? {
    approvedRevenueInr: 0,
    pendingRevenueInr: 0,
    pendingCount: 0,
    totalOrders: 0,
    activeAdsCount: 0,
    totalAdsCount: 0,
    activeAdMonthlyRevenueInr: 0,
    totalAdClicks: 0,
    byModule: {},
  };

  const filteredOrders = useMemo(() => {
    const rows = data?.orders ?? [];
    const q = orderSearch.trim().toLowerCase();
    return rows.filter((o) => {
      if (moduleFilter !== 'all' && o.module !== moduleFilter) return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return [
        o.instituteName,
        o.instituteCode,
        o.itemTitle,
        o.utrNumber,
        o.module,
        o.adminNotes ?? '',
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [data?.orders, moduleFilter, statusFilter, orderSearch]);

  const handleUpdateOrderStatus = async (
    order: RevenueOrder,
    nextStatus: RevenueOrder['status'],
  ) => {
    setBusyOrderId(order.id);
    setError(null);
    setNotice(null);
    try {
      const notes = (orderNotes[order.id] ?? order.adminNotes ?? '').trim();
      await apiRequest(`/api/admin/revenue-ads/orders/${encodeURIComponent(order.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          ...(notes ? { adminNotes: notes } : {}),
        }),
      });
      setNotice(`Order "${order.itemTitle}" marked as ${nextStatus.replace('_', ' ')}.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update order status.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a JPG, PNG, or WebP image for the 1:1 ad card.');
      return;
    }
    if (file.size > 1.8 * 1024 * 1024) {
      setError('Image must be under 1.8 MB. Please compress or resize to 1:1 square (e.g. 800×800).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAdForm((prev) => ({ ...prev, imageUrl: reader.result as string }));
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleEditAd = (ad: PromoAd) => {
    setAdForm({
      id: ad.id,
      badge: ad.badge || 'New Launch',
      tag: ad.tag,
      title: ad.title,
      subtitle: ad.subtitle,
      ctaLabel: ad.ctaLabel || 'Explore Now',
      targetSectionId: ad.targetSectionId || 'institute-eltnoy-services',
      externalUrl: ad.externalUrl ?? '',
      imageUrl: ad.imageUrl ?? '',
      gradient: ad.gradient || GRADIENT_PRESETS[0].value,
      accentCls: ad.accentCls || GRADIENT_PRESETS[0].accent,
      sponsorName: ad.sponsorName ?? '',
      monthlyRateInr: String(ad.monthlyRateInr ?? 0),
      displayOrder: String(ad.displayOrder ?? 10),
      isActive: ad.isActive,
    });
    setActiveTab('ads');
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adForm.title.trim() || !adForm.subtitle.trim()) {
      setError('Title and subtitle are required for a 1:1 promo ad.');
      return;
    }
    setSavingAd(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        badge: adForm.badge.trim() || (adForm.tag === 'MONETIZATION AD' ? 'Sponsored · 1:1 Ad' : 'New Launch'),
        tag: adForm.tag,
        title: adForm.title.trim(),
        subtitle: adForm.subtitle.trim(),
        ctaLabel: adForm.ctaLabel.trim() || 'Explore Now',
        targetSectionId: adForm.targetSectionId,
        externalUrl: adForm.externalUrl.trim() || null,
        imageUrl: adForm.imageUrl.trim() || null,
        gradient: adForm.gradient,
        accentCls: adForm.accentCls,
        sponsorName: adForm.sponsorName.trim() || null,
        monthlyRateInr: Math.max(0, Math.round(Number(adForm.monthlyRateInr) || 0)),
        displayOrder: Math.max(0, Math.round(Number(adForm.displayOrder) || 10)),
        isActive: adForm.isActive,
      };
      if (adForm.id) {
        await apiRequest(`/api/admin/revenue-ads/ads/${encodeURIComponent(adForm.id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setNotice(`1:1 Ad "${payload.title}" updated and synced live to NGO dashboards.`);
      } else {
        await apiRequest('/api/admin/revenue-ads/ads', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice(`New 1:1 Ad "${payload.title}" published live to NGO dashboards.`);
      }
      setAdForm(EMPTY_AD_FORM);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save 1:1 promo ad.');
    } finally {
      setSavingAd(false);
    }
  };

  const handleToggleAdActive = async (ad: PromoAd) => {
    setTogglingAdId(ad.id);
    setError(null);
    try {
      await apiRequest(`/api/admin/revenue-ads/ads/${encodeURIComponent(ad.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !ad.isActive }),
      });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not toggle ad status.');
    } finally {
      setTogglingAdId(null);
    }
  };

  return (
    <section className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#1E1B4B] via-[#4C1D95] to-[#0F766E] p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" /> ELTNOY Technology · Revenue &amp; Ad Control Desk
            </span>
            <h2 className="mt-2.5 text-2xl font-black tracking-tight sm:text-3xl">
              NGO Revenue Orders &amp; 1:1 Sidebar Ad Manager
            </h2>
            <p className="mt-1 text-xs text-purple-100 sm:text-sm">
              Verify UPI UTR orders across Cloud Storage, Marketing Ads, AI Mentor &amp; Services Store, and control live 1:1 promotional/monetization ads on every NGO sidebar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-extrabold text-white backdrop-blur-xs transition hover:bg-white/25 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh Live Data
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}><X className="h-4 w-4" /></button>
        </div>
      )}

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)}><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Approved Revenue</p>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-black text-emerald-700">
            {formatInr(summary.approvedRevenueInr)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{summary.totalOrders} total NGO orders</p>
        </article>

        <article className="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Pending UTR Queue</p>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-100 text-amber-700">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-black text-amber-700">
            {formatInr(summary.pendingRevenueInr)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{summary.pendingCount} awaiting verification</p>
        </article>

        <article className="rounded-2xl border border-purple-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Active 1:1 Ads</p>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-purple-100 text-purple-700">
              <Megaphone className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-black text-purple-800">
            {summary.activeAdsCount} <span className="text-sm font-semibold text-slate-400">/ {summary.totalAdsCount}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Monthly Ad Value: <strong>{formatInr(summary.activeAdMonthlyRevenueInr)}/mo</strong>
          </p>
        </article>

        <article className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Total Ad Clicks</p>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-100 text-indigo-700">
              <MousePointerClick className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-black text-indigo-900">
            {summary.totalAdClicks.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-slate-500">Live sidebar impressions &amp; CTA taps</p>
        </article>
      </div>

      {/* Mode Switch Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
            activeTab === 'orders'
              ? 'bg-[#1E1B4B] text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-700 hover:border-purple-300'
          }`}
        >
          <IndianRupee className="h-4 w-4" />
          Revenue Orders Queue
          {summary.pendingCount > 0 && (
            <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
              {summary.pendingCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ads')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
            activeTab === 'ads'
              ? 'bg-[#1E1B4B] text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-700 hover:border-purple-300'
          }`}
        >
          <Megaphone className="h-4 w-4" />
          1:1 Sidebar Promo &amp; Monetization Ads ({summary.totalAdsCount})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('marquee')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
            activeTab === 'marquee'
              ? 'bg-[#1E1B4B] text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-700 hover:border-purple-300'
          }`}
        >
          <Sparkles className="h-4 w-4 text-amber-400" />
          Global Marquee Strip (All Orgs)
        </button>
      </div>

      {/* TAB 1: REVENUE ORDERS QUEUE */}
      {activeTab === 'orders' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="text-base font-black text-[#1E1B4B]">NGO UPI UTR Verification Queue</h3>
              <p className="text-xs text-slate-500">
                Approve, mark completed, or reject paid orders submitted from NGO dashboards.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search NGO, item, UTR…"
                  className="rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-purple-600 focus:bg-white focus:outline-hidden"
                />
              </label>
              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="all">All Modules</option>
                {Object.entries(MODULE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="all">All Statuses</option>
                <option value="pending_verification">Pending Verification</option>
                <option value="approved">Approved</option>
                <option value="completed">Completed</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              {loading
                ? 'Loading NGO revenue orders…'
                : 'No revenue orders match your filter yet. Orders appear here automatically whenever an NGO submits a UPI UTR in Cloud Storage, Marketing Ads, AI Mentor, or Services Store.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredOrders.map((order) => {
                const statusBadge =
                  order.status === 'completed'
                    ? 'bg-emerald-100 text-emerald-800'
                    : order.status === 'approved'
                      ? 'bg-blue-100 text-blue-800'
                      : order.status === 'rejected'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800';
                const noteVal = orderNotes[order.id] ?? order.adminNotes ?? '';
                const isBusy = busyOrderId === order.id;
                return (
                  <div key={order.id} className="p-4 hover:bg-slate-50/70">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-purple-800">
                            {MODULE_LABELS[order.module] ?? order.module}
                          </span>
                          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${statusBadge}`}>
                            {order.status.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {order.createdAt
                              ? new Date(order.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                              : '—'}
                          </span>
                        </div>
                        <p className="text-sm font-black text-slate-900">{order.itemTitle}</p>
                        <p className="text-xs text-slate-600">
                          <strong>{order.instituteName || 'NGO Organisation'}</strong>
                          {order.instituteCode ? ` (${order.instituteCode})` : ''}
                          {order.billingCycle ? ` · ${order.billingCycle}` : ''}
                        </p>
                        <p className="text-xs text-slate-600">
                          UTR / Ref:{' '}
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-slate-900">
                            {order.utrNumber}
                          </span>
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-mono text-lg font-black text-[#1E1B4B]">
                          {formatInr(order.amountInr)}
                        </p>
                        <p className="text-[11px] text-slate-500">ELTNOY Direct Revenue</p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={noteVal}
                        onChange={(e) =>
                          setOrderNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        placeholder="Add Super Admin verification note / vendor tracking ID…"
                        className="min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-purple-500 focus:outline-hidden"
                      />
                      <button
                        type="button"
                        disabled={isBusy || order.status === 'approved'}
                        onClick={() => void handleUpdateOrderStatus(order, 'approved')}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve UTR
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || order.status === 'completed'}
                        onClick={() => void handleUpdateOrderStatus(order, 'completed')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" /> Mark Completed
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || order.status === 'rejected'}
                        onClick={() => void handleUpdateOrderStatus(order, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 1:1 SIDEBAR PROMO & MONETIZATION ADS */}
      {activeTab === 'ads' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Create / Edit Form + Live 1:1 Square Preview */}
          <form
            onSubmit={handleSaveAd}
            className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black text-[#1E1B4B] flex items-center gap-2">
                {adForm.id ? <Edit3 className="h-4 w-4 text-purple-600" /> : <Plus className="h-4 w-4 text-purple-600" />}
                {adForm.id ? 'Edit 1:1 Sidebar Promo Ad' : 'Create New 1:1 Sidebar Promo / Monetization Ad'}
              </h3>
              {adForm.id && (
                <button
                  type="button"
                  onClick={() => setAdForm(EMPTY_AD_FORM)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Ad Slot Type</label>
                <select
                  value={adForm.tag}
                  onChange={(e) => {
                    const nextTag = e.target.value as 'NEW LAUNCH' | 'MONETIZATION AD';
                    setAdForm((p) => ({
                      ...p,
                      tag: nextTag,
                      badge: nextTag === 'MONETIZATION AD' ? 'Sponsored · 1:1 Ad' : 'New Launch',
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                >
                  <option value="NEW LAUNCH">NEW LAUNCH (ELTNOY Feature)</option>
                  <option value="MONETIZATION AD">MONETIZATION AD (Sponsored / Paid)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Top Pill Badge</label>
                <input
                  type="text"
                  value={adForm.badge}
                  onChange={(e) => setAdForm((p) => ({ ...p, badge: e.target.value }))}
                  placeholder="e.g. New Launch #1 or Sponsored · 1:1"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Headline Title *</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={adForm.title}
                  onChange={(e) => setAdForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. AI Mentor CSR Reports"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">CTA Button Label</label>
                <input
                  type="text"
                  maxLength={40}
                  value={adForm.ctaLabel}
                  onChange={(e) => setAdForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                  placeholder="e.g. Explore Now / Book Slot"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Short Description (2–3 lines) *</label>
              <textarea
                rows={2}
                required
                maxLength={220}
                value={adForm.subtitle}
                onChange={(e) => setAdForm((p) => ({ ...p, subtitle: e.target.value }))}
                placeholder="Concise offer or feature copy shown inside the 1:1 square box..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Target NGO Dashboard Section</label>
                <select
                  value={adForm.targetSectionId}
                  onChange={(e) => setAdForm((p) => ({ ...p, targetSectionId: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  {TARGET_SECTIONS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">External URL (Optional, overrides section)</label>
                <input
                  type="url"
                  value={adForm.externalUrl}
                  onChange={(e) => setAdForm((p) => ({ ...p, externalUrl: e.target.value }))}
                  placeholder="https://sponsor-website.com"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Sponsor Name (Optional)</label>
                <input
                  type="text"
                  value={adForm.sponsorName}
                  onChange={(e) => setAdForm((p) => ({ ...p, sponsorName: e.target.value }))}
                  placeholder="e.g. CSR Partner"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Monthly Ad Rate (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={adForm.monthlyRateInr}
                  onChange={(e) => setAdForm((p) => ({ ...p, monthlyRateInr: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Display Order</label>
                <input
                  type="number"
                  min={0}
                  value={adForm.displayOrder}
                  onChange={(e) => setAdForm((p) => ({ ...p, displayOrder: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            {/* Gradient Theme Picker */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Background Gradient Preset</label>
              <div className="flex flex-wrap gap-2">
                {GRADIENT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setAdForm((p) => ({ ...p, gradient: preset.value, accentCls: preset.accent }))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                      adForm.gradient === preset.value
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <span className={`h-3 w-3 rounded-full bg-gradient-to-br ${preset.value}`} />
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional 1:1 Image Upload */}
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <ImageIcon className="h-4 w-4 text-purple-600" />
                  Optional 1:1 Square Banner Image (JPG / PNG / WebP, max 1.8 MB)
                </label>
                {adForm.imageUrl && (
                  <button
                    type="button"
                    onClick={() => setAdForm((p) => ({ ...p, imageUrl: '' }))}
                    className="text-[11px] font-bold text-rose-600 hover:underline"
                  >
                    Remove Image
                  </button>
                )}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100">
                <Upload className="h-3.5 w-3.5 text-purple-600" />
                Choose 1:1 Creative
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adForm.isActive}
                  onChange={(e) => setAdForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-purple-600"
                />
                Publish immediately on all NGO dashboards
              </label>
              <button
                type="submit"
                disabled={savingAd}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 px-5 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110 disabled:opacity-60"
              >
                {savingAd ? 'Saving…' : adForm.id ? 'Update 1:1 Ad' : 'Publish 1:1 Ad'}
              </button>
            </div>
          </form>

          {/* Right Column: Live 1:1 Preview + Existing Ads List */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-3">
                Live 1:1 NGO Sidebar Preview
              </h4>
              <div className="mx-auto max-w-[230px]">
                <div
                  className={`relative aspect-square w-full overflow-hidden rounded-2xl border border-white/20 bg-gradient-to-br ${adForm.gradient} p-3.5 text-white shadow-md flex flex-col justify-between`}
                >
                  {adForm.imageUrl && (
                    <>
                      <img
                        src={adForm.imageUrl}
                        alt="1:1 Ad Preview"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/55" />
                    </>
                  )}
                  <div className="relative z-10">
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white">
                      {adForm.tag === 'NEW LAUNCH' ? (
                        <Rocket className="h-2.5 w-2.5 text-amber-300" />
                      ) : (
                        <Megaphone className="h-2.5 w-2.5 text-amber-300" />
                      )}
                      {adForm.badge || 'New Launch'}
                    </span>
                  </div>
                  <div className="relative z-10 my-auto py-1">
                    <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/85">
                      <Sparkles className="h-3 w-3 text-amber-300" />
                      <span>
                        {adForm.sponsorName.trim()
                          ? `By ${adForm.sponsorName.trim()}`
                          : adForm.tag === 'NEW LAUNCH'
                            ? 'ELTNOY Feature'
                            : 'Monetization Slot'}
                      </span>
                    </div>
                    <h5 className="mt-1 text-sm font-black leading-tight text-white">
                      {adForm.title.trim() || 'Your 1:1 Ad Headline'}
                    </h5>
                    <p className="mt-1 line-clamp-3 text-[11px] leading-snug text-white/90">
                      {adForm.subtitle.trim() || 'Short promotional description appears here on every NGO sidebar.'}
                    </p>
                  </div>
                  <div className="relative z-10">
                    <span
                      className={`flex w-full items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-black shadow-sm ${adForm.accentCls}`}
                    >
                      <span>{adForm.ctaLabel.trim() || 'Explore Now'}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Active & Paused Ads List */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h4 className="text-sm font-black text-[#1E1B4B] mb-3">
                Configured 1:1 Ads ({data?.ads.length ?? 0})
              </h4>
              {!data?.ads.length ? (
                <p className="text-xs text-slate-500">
                  No custom DB ads created yet. NGO dashboards currently show built-in default promo slides until you publish one here.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
                  {data.ads.map((ad) => (
                    <div
                      key={ad.id}
                      className="rounded-xl border border-slate-200 p-3 text-xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${
                                ad.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {ad.isActive ? 'LIVE' : 'PAUSED'}
                            </span>
                            <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[9px] font-bold text-purple-700">
                              {ad.tag}
                            </span>
                            <span className="text-[10px] text-slate-500">Order #{ad.displayOrder}</span>
                          </div>
                          <p className="mt-1 font-bold text-slate-900 truncate">{ad.title}</p>
                          <p className="text-[11px] text-slate-500 line-clamp-1">{ad.subtitle}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono font-bold text-purple-800">
                            {ad.monthlyRateInr > 0 ? `${formatInr(ad.monthlyRateInr)}/mo` : 'House Promo'}
                          </p>
                          <p className="text-[10px] text-slate-500">{ad.clicksCount} clicks</p>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => handleEditAd(ad)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3 w-3" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={togglingAdId === ad.id}
                          onClick={() => void handleToggleAdActive(ad)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50 ${
                            ad.isActive ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'
                          }`}
                        >
                          {ad.isActive ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                          {ad.isActive ? 'Pause' : 'Activate'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL MARQUEE STRIP (SUPER ADMIN CONTROL FOR ALL ORGANISATIONS) */}
      {activeTab === 'marquee' && (
        <div className="space-y-5">
          {/* Live Golden Marquee Preview */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-[#1E1B4B]">Live Top Marquee Preview (All Organisation Dashboards)</h3>
                <p className="text-xs text-slate-500">
                  This scrolling announcement strip appears at the very top of every organisation dashboard across ELTNOY.
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-black uppercase ${
                  marqueeForm.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {marqueeForm.isActive ? 'LIVE ON ALL ORGS' : 'HIDDEN / PAUSED'}
              </span>
            </div>

            <div
              className="overflow-hidden rounded-xl border-y-2 border-[#facc15] px-3 py-2 text-white shadow-md"
              style={{ background: 'linear-gradient(90deg, #15083f 0%, #2b1070 50%, #15083f 100%)' }}
            >
              <div className="flex items-center gap-3">
                <div className="shrink-0 flex items-center gap-1.5 pr-3 border-r border-[#facc15]/40">
                  <Sparkles className="h-4 w-4 text-[#facc15]" />
                  <span className="text-xs font-black tracking-wide text-[#facc15] uppercase">
                    {marqueeForm.badgeLabel.trim() || 'News & Updates'}
                  </span>
                </div>
                <div className="min-w-0 flex-1 overflow-hidden rounded-full border-2 border-[#facc15] bg-white px-4 py-1 shadow-[0_0_12px_rgba(250,204,21,0.55)]">
                  <div className="global-marquee-track text-sm font-black tracking-wide text-[#0b2a8f]">
                    <span className="pr-16">{marqueeForm.message || '★ Happy New Year 2027 to All Our Partners! ★'}</span>
                    <span className="pr-16" aria-hidden="true">{marqueeForm.message || '★ Happy New Year 2027 to All Our Partners! ★'}</span>
                  </div>
                </div>
                <div className="hidden sm:flex shrink-0 items-center gap-2 pl-3 border-l border-[#facc15]/40">
                  <span className="text-[11px] font-black text-[#facc15]">ORG:</span>
                  <span className="text-[11px] font-bold text-white/95">Active Organisation Name</span>
                </div>
              </div>
            </div>
          </div>

          {/* Super Admin Marquee Editor Form */}
          <form
            onSubmit={handleSaveMarquee}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Left Label</label>
                <input
                  type="text"
                  maxLength={40}
                  value={marqueeForm.badgeLabel}
                  onChange={(e) => setMarqueeForm((p) => ({ ...p, badgeLabel: e.target.value }))}
                  placeholder="News & Updates"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Scrolling Announcement Message *</label>
                <input
                  type="text"
                  required
                  maxLength={280}
                  value={marqueeForm.message}
                  onChange={(e) => setMarqueeForm((p) => ({ ...p, message: e.target.value }))}
                  placeholder="★ Happy New Year 2027 to All Our Partners! ★"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={marqueeForm.isActive}
                  onChange={(e) => setMarqueeForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-purple-600"
                />
                Show scrolling marquee strip on all organisation dashboards
              </label>
              <button
                type="submit"
                disabled={savingMarquee}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#15083f] to-[#4c1d95] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#facc15]" />
                {savingMarquee ? 'Saving…' : 'Save & Broadcast to All Organisations'}
              </button>
            </div>

            {marqueeForm.updatedAt && (
              <p className="text-[11px] text-slate-500">
                Last updated {new Date(marqueeForm.updatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                {marqueeForm.updatedBy ? ` by ${marqueeForm.updatedBy}` : ''}.
              </p>
            )}
          </form>
        </div>
      )}
    </section>
  );
};

export default SuperAdminRevenueAdsPanel;

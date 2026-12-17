import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Gift,
  Globe,
  History,
  IndianRupee,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Ticket,
  X,
  XCircle,
} from 'lucide-react';
import { FormFeeCouponsPanel } from './FormFeeCouponsPanel';
import { SubscriptionCouponsPanel } from './SubscriptionCouponsPanel';
import { SuperAdminPaymentConfigPanel } from './SuperAdminPaymentConfigPanel';
import {
  formatInrFromPaise,
  type ServicePricingItem,
  type SubscriptionPackage,
  type SubscriptionPaymentRecord,
  type SubscriptionSettings,
} from '../../utils/subscription';

interface AdminOverview {
  kpis: {
    totalPayments: number;
    pendingVerification: number;
    verifiedPayments: number;
    rejectedPayments: number;
    resubmissionRequired: number;
    totalCollectionPaise: number;
    pendingCollectionPaise: number;
    activeSubscriptions: number;
    expiredSubscriptions: number;
  };
  packages: SubscriptionPackage[];
  settings: SubscriptionSettings;
  servicePricing: ServicePricingItem[];
}

interface HomepageListingRow {
  instituteId: string;
  instituteName: string;
  instituteCode: string;
  packageName: string;
  subscriptionStatus: string;
  subscriptionExpiresAt: string | null;
  websiteSlug: string | null;
  websiteStatus: string | null;
  isEligible: boolean;
  isApproved: boolean;
  isVisible: boolean;
  displayOrder: number;
  taglineOverride: string | null;
  domainRenewal: {
    domainLabel: string | null;
    firstYearFreeUntil: string | null;
    nextRenewalDueAt: string | null;
    annualFeePaise: number;
    status: string;
    notes: string | null;
  } | null;
}

interface AuditLogRow {
  id: string;
  paymentId: string | null;
  instituteName: string | null;
  action: string;
  actorRole: string;
  actorName: string | null;
  details: Record<string, unknown>;
  createdAt: string | null;
}

type AdminSubTab = 'queue' | 'sub-coupons' | 'coupons' | 'settings' | 'services' | 'homepage' | 'audit';

const fmtDate = (value: string | null | undefined): string => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const SubscriptionPaymentsQueue: React.FC = () => {
  const [subTab, setSubTab] = useState<AdminSubTab>('queue');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [payments, setPayments] = useState<SubscriptionPaymentRecord[]>([]);
  const [listings, setListings] = useState<HomepageListingRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [packageFilter, setPackageFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Action modals
  const [receiptModal, setReceiptModal] = useState<SubscriptionPaymentRecord | null>(null);
  const [actionModal, setActionModal] = useState<{
    mode: 'verify' | 'reject' | 'resubmit';
    payment: SubscriptionPaymentRecord;
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionNote, setActionNote] = useState('');
  const [confirmMismatch, setConfirmMismatch] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(false);

  // Settings form state
  const [upiId, setUpiId] = useState('');
  const [upiPayeeName, setUpiPayeeName] = useState('');
  const [gstRatePercent, setGstRatePercent] = useState('18');
  const [domainFeeInr, setDomainFeeInr] = useState('900');
  const [savingSettings, setSavingSettings] = useState(false);

  // Editable packages & services local state
  const [pkgDrafts, setPkgDrafts] = useState<Record<string, {
    name: string;
    validityYears: string;
    baseFeeInr: string;
    badgeText: string;
    benefitHighlight: string;
    futureServiceDiscountPercent: string;
    isHighlighted: boolean;
    isActive: boolean;
  }>>({});

  const [svcDrafts, setSvcDrafts] = useState<Record<string, {
    serviceName: string;
    pricingMode: 'percentage_plus_gst' | 'flat_inr' | 'free';
    percentagePercent: string;
    flatAmountInr: string;
    gstApplicable: boolean;
    displayLabel: string;
    isActive: boolean;
  }>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (packageFilter !== 'all') qs.set('packageCode', packageFilter);
      if (searchQuery.trim()) qs.set('search', searchQuery.trim());

      const [ovRes, payRes] = await Promise.all([
        fetch('/api/admin/subscriptions/overview', { credentials: 'include' }),
        fetch(`/api/admin/subscriptions/payments?${qs.toString()}`, { credentials: 'include' }),
      ]);
      const ovBody = await ovRes.json().catch(() => ({}));
      const payBody = await payRes.json().catch(() => ({}));
      if (!ovRes.ok) throw new Error(ovBody.error || 'Could not load subscription overview.');
      if (!payRes.ok) throw new Error(payBody.error || 'Could not load payments.');

      const ov = ovBody as AdminOverview;
      setOverview(ov);
      setPayments((payBody.payments ?? []) as SubscriptionPaymentRecord[]);

      setUpiId(ov.settings.upiId);
      setUpiPayeeName(ov.settings.upiPayeeName);
      setGstRatePercent(String(Number((ov.settings.gstRateBps / 100).toFixed(2))));
      setDomainFeeInr(String(Number((ov.settings.domainRenewalFeePaise / 100).toFixed(2))));

      const nextPkgDrafts: typeof pkgDrafts = {};
      for (const p of ov.packages) {
        nextPkgDrafts[p.id] = {
          name: p.name,
          validityYears: String(p.validityYears),
          baseFeeInr: String(p.baseFeePaise / 100),
          badgeText: p.badgeText ?? '',
          benefitHighlight: p.benefitHighlight ?? '',
          futureServiceDiscountPercent: String(p.futureServiceDiscountPercent),
          isHighlighted: p.isHighlighted,
          isActive: p.isActive,
        };
      }
      setPkgDrafts(nextPkgDrafts);

      const nextSvcDrafts: typeof svcDrafts = {};
      for (const s of ov.servicePricing) {
        nextSvcDrafts[s.id] = {
          serviceName: s.serviceName,
          pricingMode: s.pricingMode,
          percentagePercent: s.percentageBps !== null ? String(s.percentageBps / 100) : '',
          flatAmountInr: s.flatAmountPaise !== null ? String(s.flatAmountPaise / 100) : '',
          gstApplicable: s.gstApplicable,
          displayLabel: s.displayLabel,
          isActive: s.isActive,
        };
      }
      setSvcDrafts(nextSvcDrafts);
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to load data.' });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, packageFilter, searchQuery]);

  const loadSecondary = useCallback(async (tab: AdminSubTab) => {
    try {
      if (tab === 'homepage') {
        const res = await fetch('/api/admin/subscriptions/homepage-listings', { credentials: 'include' });
        const body = await res.json().catch(() => ({}));
        if (res.ok) setListings((body.listings ?? []) as HomepageListingRow[]);
      } else if (tab === 'audit') {
        const res = await fetch('/api/admin/subscriptions/audit-logs', { credentials: 'include' });
        const body = await res.json().catch(() => ({}));
        if (res.ok) setAuditLogs((body.logs ?? []) as AuditLogRow[]);
      }
    } catch {
      // handled silently
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (subTab === 'homepage' || subTab === 'audit') {
      void loadSecondary(subTab);
    }
  }, [subTab, loadSecondary]);

  const executePaymentAction = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actionModal) return;
    setSubmittingAction(true);
    setBanner(null);
    try {
      const endpoint =
        actionModal.mode === 'verify'
          ? `/api/admin/subscriptions/payments/${encodeURIComponent(actionModal.payment.id)}/verify`
          : actionModal.mode === 'reject'
            ? `/api/admin/subscriptions/payments/${encodeURIComponent(actionModal.payment.id)}/reject`
            : `/api/admin/subscriptions/payments/${encodeURIComponent(actionModal.payment.id)}/request-resubmission`;

      const payload =
        actionModal.mode === 'verify'
          ? { adminNote: actionNote.trim(), confirmAmountMismatch: confirmMismatch }
          : { reason: actionReason.trim(), adminNote: actionNote.trim() };

      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Action failed.');

      setBanner({
        tone: 'success',
        text:
          actionModal.mode === 'verify'
            ? `Payment ${actionModal.payment.paymentReference} verified and subscription activated.`
            : actionModal.mode === 'reject'
              ? `Payment ${actionModal.payment.paymentReference} rejected.`
              : `Resubmission requested for ${actionModal.payment.paymentReference}.`,
      });
      setActionModal(null);
      setActionReason('');
      setActionNote('');
      setConfirmMismatch(false);
      await loadAll();
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setSubmittingAction(false);
    }
  };

  const saveSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingSettings(true);
    setBanner(null);
    try {
      const response = await fetch('/api/admin/subscriptions/settings', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          upiId: upiId.trim(),
          upiPayeeName: upiPayeeName.trim(),
          gstRatePercent: Number(gstRatePercent),
          domainRenewalFeeInr: Number(domainFeeInr),
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Could not update settings.');
      setBanner({ tone: 'success', text: 'Subscription UPI & GST settings updated.' });
      await loadAll();
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Could not update settings.' });
    } finally {
      setSavingSettings(false);
    }
  };

  const savePackage = async (pkgId: string) => {
    const draft = pkgDrafts[pkgId];
    if (!draft) return;
    setBanner(null);
    try {
      const response = await fetch(`/api/admin/subscriptions/packages/${encodeURIComponent(pkgId)}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: draft.name.trim(),
          validityYears: Number(draft.validityYears),
          baseFeeInr: Number(draft.baseFeeInr),
          badgeText: draft.badgeText.trim() || null,
          benefitHighlight: draft.benefitHighlight.trim() || null,
          futureServiceDiscountPercent: Number(draft.futureServiceDiscountPercent),
          isHighlighted: draft.isHighlighted,
          isActive: draft.isActive,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Could not save package.');
      setBanner({ tone: 'success', text: `Package "${draft.name}" updated.` });
      await loadAll();
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Could not save package.' });
    }
  };

  const saveService = async (serviceId: string) => {
    const draft = svcDrafts[serviceId];
    if (!draft) return;
    setBanner(null);
    try {
      const response = await fetch(`/api/admin/subscriptions/service-pricing/${encodeURIComponent(serviceId)}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceName: draft.serviceName.trim(),
          pricingMode: draft.pricingMode,
          percentagePercent: draft.pricingMode === 'percentage_plus_gst' ? Number(draft.percentagePercent) : null,
          flatAmountInr: draft.pricingMode === 'flat_inr' ? Number(draft.flatAmountInr) : null,
          gstApplicable: draft.gstApplicable,
          displayLabel: draft.displayLabel.trim(),
          isActive: draft.isActive,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Could not save service pricing.');
      setBanner({ tone: 'success', text: `Service charge "${draft.serviceName}" updated.` });
      await loadAll();
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Could not save service pricing.' });
    }
  };

  const toggleHomepageVisibility = async (row: HomepageListingRow, field: 'isApproved' | 'isVisible') => {
    setBanner(null);
    try {
      const response = await fetch(`/api/admin/subscriptions/homepage-listings/${encodeURIComponent(row.instituteId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: !row[field] }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Could not update homepage listing.');
      setBanner({ tone: 'success', text: `Updated homepage showcase for ${row.instituteName}.` });
      await loadSecondary('homepage');
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const markDomainRenewed = async (row: HomepageListingRow) => {
    setBanner(null);
    try {
      const nextYear = new Date();
      nextYear.setUTCFullYear(nextYear.getUTCFullYear() + 1);
      const response = await fetch(`/api/admin/subscriptions/domain-renewals/${encodeURIComponent(row.instituteId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'renewed',
          nextRenewalDueAt: nextYear.toISOString().slice(0, 10),
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Could not update domain renewal.');
      setBanner({ tone: 'success', text: `Domain renewal marked renewed for ${row.instituteName}.` });
      await loadSecondary('homepage');
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const kpis = overview?.kpis;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#1E1038]">Subscription &amp; Payment Verification</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Manually verify organisation UPI payment proofs, configure packages/GST/UPI, and manage verified homepage listings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-purple-200 text-purple-700 text-xs font-semibold hover:bg-purple-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* 6 KPI Cards */}
      {kpis && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white rounded-xl border border-purple-100 p-4">
            <div className="text-[11px] font-semibold text-slate-500">Total Payments</div>
            <div className="text-xl font-extrabold text-[#1E1038] mt-1">{kpis.totalPayments}</div>
          </div>
          <div className="bg-amber-50/70 rounded-xl border border-amber-200 p-4">
            <div className="text-[11px] font-semibold text-amber-800 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Pending
            </div>
            <div className="text-xl font-extrabold text-amber-900 mt-1">{kpis.pendingVerification}</div>
          </div>
          <div className="bg-emerald-50/70 rounded-xl border border-emerald-200 p-4">
            <div className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Verified
            </div>
            <div className="text-xl font-extrabold text-emerald-900 mt-1">{kpis.verifiedPayments}</div>
          </div>
          <div className="bg-rose-50/70 rounded-xl border border-rose-200 p-4">
            <div className="text-[11px] font-semibold text-rose-800 flex items-center gap-1">
              <XCircle className="w-3.5 h-3.5" /> Rejected
            </div>
            <div className="text-xl font-extrabold text-rose-900 mt-1">{kpis.rejectedPayments + kpis.resubmissionRequired}</div>
          </div>
          <div className="bg-purple-50/80 rounded-xl border border-purple-200 p-4">
            <div className="text-[11px] font-semibold text-purple-800 flex items-center gap-1">
              <IndianRupee className="w-3.5 h-3.5" /> Total Collection
            </div>
            <div className="text-lg font-extrabold text-purple-900 mt-1">{formatInrFromPaise(kpis.totalCollectionPaise)}</div>
          </div>
          <div className="bg-white rounded-xl border border-purple-100 p-4">
            <div className="text-[11px] font-semibold text-slate-500">Pending Collection</div>
            <div className="text-lg font-extrabold text-[#1E1038] mt-1">{formatInrFromPaise(kpis.pendingCollectionPaise)}</div>
          </div>
        </div>
      )}

      {banner && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 border ${
            banner.tone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.tone === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="p-0.5 hover:opacity-70">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2 border-b border-purple-100 pb-2">
        {([
          { id: 'queue', label: 'Payment Verification Queue', icon: ShieldCheck },
          { id: 'sub-coupons', label: 'Subscription Coupons (₹0)', icon: Gift },
          { id: 'coupons', label: 'Form Fee Coupons (Cash/Paytm)', icon: Ticket },
          { id: 'settings', label: 'Packages, GST & UPI', icon: Settings },
          { id: 'services', label: 'Service Charges', icon: CreditCard },
          { id: 'homepage', label: 'Homepage & Domains', icon: Globe },
          { id: 'audit', label: 'Payment Audit Log', icon: History },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                active ? 'bg-purple-600 text-white shadow-xs' : 'bg-white text-slate-600 border border-purple-100 hover:bg-purple-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Verification Queue */}
      {subTab === 'queue' && (
        <div className="bg-white rounded-2xl border border-purple-100 p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search organisation, code, UTR, reference..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-purple-200 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-purple-200 text-xs bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="pending_verification">Pending Verification</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
              <option value="resubmission_required">Resubmission Required</option>
            </select>
            <select
              value={packageFilter}
              onChange={(e) => setPackageFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-purple-200 text-xs bg-white"
            >
              <option value="all">All Packages</option>
              {(overview?.packages ?? []).map((p) => (
                <option key={p.id} value={p.code}>{p.name}</option>
              ))}
            </select>
          </div>

          {payments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-purple-200 p-8 text-center text-xs text-slate-500">
              No subscription payments match the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-purple-100 text-slate-500">
                    <th className="py-2.5 pr-3">Organisation</th>
                    <th className="py-2.5 px-3">Plan / Type</th>
                    <th className="py-2.5 px-3">UTR / Date / Payer</th>
                    <th className="py-2.5 px-3">Submitted vs Expected</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-50">
                  {payments.map((p) => {
                    const mismatch = p.submittedAmountPaise !== p.expectedTotalPaise;
                    const badge =
                      p.status === 'verified'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : p.status === 'pending_verification'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200';
                    return (
                      <tr key={p.id} className="hover:bg-purple-50/30 align-top">
                        <td className="py-3 pr-3">
                          <div className="font-bold text-[#1E1038]">{p.instituteName || p.instituteId}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{p.instituteCode} · {p.paymentReference}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#1E1038]">{p.packageName}</div>
                          <div className="text-[11px] text-slate-500 capitalize">{p.paymentType} · {p.validityYears} yrs</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-mono font-bold text-[#1E1038]">{p.utrNumber}</div>
                          <div className="text-[11px] text-slate-500">{fmtDate(p.paymentDate)} · {p.payerName}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className={`font-bold ${mismatch ? 'text-rose-700' : 'text-[#1E1038]'}`}>
                            {formatInrFromPaise(p.submittedAmountPaise)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Expected {formatInrFromPaise(p.expectedTotalPaise)}
                            {mismatch && <span className="ml-1 text-rose-600 font-bold">(Mismatch)</span>}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold border ${badge}`}>
                            {p.status.replace(/_/g, ' ')}
                          </span>
                          {p.verifiedAt && (
                            <div className="text-[11px] text-slate-500 mt-1">
                              {fmtDate(p.verifiedAt)}{p.verifiedByName ? ` by ${p.verifiedByName}` : ''}
                            </div>
                          )}
                          {p.rejectionReason && (
                            <div className="text-[11px] text-rose-700 mt-1 max-w-[200px]">{p.rejectionReason}</div>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap space-x-1.5">
                          {p.receipt && (
                            <button
                              type="button"
                              onClick={() => setReceiptModal(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-purple-200 text-purple-700 hover:bg-purple-50 font-semibold"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Receipt
                            </button>
                          )}
                          {p.status === 'pending_verification' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setActionModal({ mode: 'verify', payment: p });
                                  setActionNote('');
                                  setConfirmMismatch(false);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActionModal({ mode: 'resubmit', payment: p });
                                  setActionReason('');
                                  setActionNote('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-semibold"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Resubmit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActionModal({ mode: 'reject', payment: p });
                                  setActionReason('');
                                  setActionNote('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            </>
                          )}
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

      {/* TAB 1A: Institute Subscription Payment Coupons (₹0 Fee + ₹0 GST) */}
      {subTab === 'sub-coupons' && <SubscriptionCouponsPanel packages={overview?.packages ?? []} />}

      {/* TAB 1B: Single-Use Form Fee Coupons (Separate from Subscriptions) */}
      {subTab === 'coupons' && <FormFeeCouponsPanel />}

      {/* TAB 2: Packages, GST & UPI Settings */}
      {subTab === 'settings' && overview && (
        <div className="space-y-5">
          <SuperAdminPaymentConfigPanel />
          <form onSubmit={saveSettings} className="bg-white rounded-2xl border border-purple-100 p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[#1E1038]">Official UPI, GST &amp; Domain Renewal Settings</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Official UPI ID</label>
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">UPI Payee Name</label>
                <input
                  type="text"
                  required
                  value={upiPayeeName}
                  onChange={(e) => setUpiPayeeName(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">GST Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="50"
                  required
                  value={gstRatePercent}
                  onChange={(e) => setGstRatePercent(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Domain Renewal Fee (₹/yr)</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  required
                  value={domainFeeInr}
                  onChange={(e) => setDomainFeeInr(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold"
            >
              <Save className="w-3.5 h-3.5" />
              {savingSettings ? 'Saving...' : 'Save Settings'}
            </button>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {overview.packages.map((pkg) => {
              const draft = pkgDrafts[pkg.id];
              if (!draft) return null;
              return (
                <div key={pkg.id} className="bg-white rounded-2xl border border-purple-100 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-purple-700">{pkg.code}</span>
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                      <input
                        type="checkbox"
                        checked={draft.isActive}
                        onChange={(e) => setPkgDrafts((prev) => ({ ...prev, [pkg.id]: { ...draft, isActive: e.target.checked } }))}
                      />
                      Active
                    </label>
                  </div>
                  <div className="space-y-2 text-xs">
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setPkgDrafts((prev) => ({ ...prev, [pkg.id]: { ...draft, name: e.target.value } }))}
                      placeholder="Package name"
                      className="w-full rounded-lg border border-purple-200 px-2.5 py-1.5 font-semibold"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-500">Fee (₹)</label>
                        <input
                          type="number"
                          value={draft.baseFeeInr}
                          onChange={(e) => setPkgDrafts((prev) => ({ ...prev, [pkg.id]: { ...draft, baseFeeInr: e.target.value } }))}
                          className="w-full rounded-lg border border-purple-200 px-2.5 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500">Validity (Yrs)</label>
                        <input
                          type="number"
                          value={draft.validityYears}
                          onChange={(e) => setPkgDrafts((prev) => ({ ...prev, [pkg.id]: { ...draft, validityYears: e.target.value } }))}
                          className="w-full rounded-lg border border-purple-200 px-2.5 py-1.5"
                        />
                      </div>
                    </div>
                    <input
                      type="text"
                      value={draft.badgeText}
                      onChange={(e) => setPkgDrafts((prev) => ({ ...prev, [pkg.id]: { ...draft, badgeText: e.target.value } }))}
                      placeholder="Top badge (optional)"
                      className="w-full rounded-lg border border-purple-200 px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={draft.benefitHighlight}
                      onChange={(e) => setPkgDrafts((prev) => ({ ...prev, [pkg.id]: { ...draft, benefitHighlight: e.target.value } }))}
                      placeholder="Benefit highlight (optional)"
                      className="w-full rounded-lg border border-purple-200 px-2.5 py-1.5"
                    />
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] text-slate-500">Future Service Discount %</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={draft.futureServiceDiscountPercent}
                        onChange={(e) => setPkgDrafts((prev) => ({ ...prev, [pkg.id]: { ...draft, futureServiceDiscountPercent: e.target.value } }))}
                        className="w-20 rounded-lg border border-purple-200 px-2 py-1 text-right"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void savePackage(pkg.id)}
                    className="w-full py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold"
                  >
                    Save Package
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Service Charges */}
      {subTab === 'services' && overview && (
        <div className="bg-white rounded-2xl border border-purple-100 p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[#1E1038]">Configurable Service Charges</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {overview.servicePricing.map((svc) => {
              const draft = svcDrafts[svc.id];
              if (!draft) return null;
              return (
                <div key={svc.id} className="rounded-xl border border-purple-100 p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={draft.serviceName}
                      onChange={(e) => setSvcDrafts((prev) => ({ ...prev, [svc.id]: { ...draft, serviceName: e.target.value } }))}
                      className="font-bold text-[#1E1038] border border-purple-200 rounded-lg px-2.5 py-1 flex-1"
                    />
                    <select
                      value={draft.pricingMode}
                      onChange={(e) =>
                        setSvcDrafts((prev) => ({
                          ...prev,
                          [svc.id]: { ...draft, pricingMode: e.target.value as 'percentage_plus_gst' | 'flat_inr' | 'free' },
                        }))
                      }
                      className="rounded-lg border border-purple-200 px-2 py-1 bg-white"
                    >
                      <option value="percentage_plus_gst">% + GST</option>
                      <option value="flat_inr">Flat ₹</option>
                      <option value="free">Free</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {draft.pricingMode === 'percentage_plus_gst' && (
                      <input
                        type="number"
                        step="0.1"
                        value={draft.percentagePercent}
                        onChange={(e) => setSvcDrafts((prev) => ({ ...prev, [svc.id]: { ...draft, percentagePercent: e.target.value } }))}
                        placeholder="Percent %"
                        className="rounded-lg border border-purple-200 px-2.5 py-1.5"
                      />
                    )}
                    {draft.pricingMode === 'flat_inr' && (
                      <input
                        type="number"
                        step="1"
                        value={draft.flatAmountInr}
                        onChange={(e) => setSvcDrafts((prev) => ({ ...prev, [svc.id]: { ...draft, flatAmountInr: e.target.value } }))}
                        placeholder="Amount ₹"
                        className="rounded-lg border border-purple-200 px-2.5 py-1.5"
                      />
                    )}
                    <input
                      type="text"
                      value={draft.displayLabel}
                      onChange={(e) => setSvcDrafts((prev) => ({ ...prev, [svc.id]: { ...draft, displayLabel: e.target.value } }))}
                      placeholder="Display label"
                      className="rounded-lg border border-purple-200 px-2.5 py-1.5 col-span-1"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void saveService(svc.id)}
                    className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold"
                  >
                    Save Service Charge
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: Homepage Showcase & Domain Renewals */}
      {subTab === 'homepage' && (
        <div className="bg-white rounded-2xl border border-purple-100 p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-[#1E1038]">Verified Organisations — Homepage Listing &amp; Domain Renewals</h3>
          {listings.length === 0 ? (
            <div className="text-xs text-slate-500 p-6 text-center border border-dashed border-purple-200 rounded-xl">
              No organisation subscriptions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-purple-100 text-slate-500">
                    <th className="py-2 pr-3">Organisation</th>
                    <th className="py-2 px-3">Subscription</th>
                    <th className="py-2 px-3">Public Website</th>
                    <th className="py-2 px-3">Domain Renewal</th>
                    <th className="py-2 pl-3 text-right">Homepage Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-50">
                  {listings.map((row) => (
                    <tr key={row.instituteId}>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-[#1E1038]">{row.instituteName}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{row.instituteCode}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold">{row.packageName}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.subscriptionStatus} · exp {fmtDate(row.subscriptionExpiresAt)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        {row.websiteSlug ? (
                          <span className="font-mono text-purple-700">/i/{row.websiteSlug} ({row.websiteStatus})</span>
                        ) : (
                          <span className="text-slate-400">Not configured</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {row.domainRenewal ? (
                          <div>
                            <div className="font-semibold">{formatInrFromPaise(row.domainRenewal.annualFeePaise)} · {row.domainRenewal.status.replace(/_/g, ' ')}</div>
                            <div className="text-[11px] text-slate-500">Due {fmtDate(row.domainRenewal.nextRenewalDueAt)}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 pl-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void toggleHomepageVisibility(row, 'isVisible')}
                          className={`px-2.5 py-1 rounded-lg font-semibold border ${
                            row.isVisible
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}
                        >
                          {row.isVisible ? 'Visible on Home' : 'Hidden'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void markDomainRenewed(row)}
                          className="px-2.5 py-1 rounded-lg border border-purple-200 text-purple-700 hover:bg-purple-50 font-semibold"
                        >
                          Mark Domain Renewed
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: Audit Logs */}
      {subTab === 'audit' && (
        <div className="bg-white rounded-2xl border border-purple-100 p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[#1E1038]">Recent Subscription &amp; Payment Audit Events</h3>
          {auditLogs.length === 0 ? (
            <div className="text-xs text-slate-500 p-6 text-center border border-dashed border-purple-200 rounded-xl">
              No payment audit events recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-purple-50 text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-purple-800">{log.action}</span>
                    {log.instituteName && <span className="ml-2 text-slate-700 font-semibold">{log.instituteName}</span>}
                    <span className="ml-2 text-slate-500">by {log.actorName || log.actorRole}</span>
                  </div>
                  <span className="text-slate-400">{fmtDate(log.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Receipt Viewer Modal */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-purple-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#1E1038]">
                  Receipt — {receiptModal.instituteName} ({receiptModal.paymentReference})
                </h3>
                <p className="text-xs text-slate-500">
                  UTR: {receiptModal.utrNumber} · Paid {formatInrFromPaise(receiptModal.submittedAmountPaise)}
                </p>
              </div>
              <button type="button" onClick={() => setReceiptModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 flex items-center justify-center max-h-[75vh] overflow-auto">
              {receiptModal.receipt?.mediaType === 'application/pdf' ? (
                <iframe
                  title="Admin receipt PDF"
                  src={`/api/admin/subscriptions/payments/${encodeURIComponent(receiptModal.id)}/receipt`}
                  className="w-full h-[65vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={`/api/admin/subscriptions/payments/${encodeURIComponent(receiptModal.id)}/receipt`}
                  alt="Organisation UPI payment screenshot"
                  className="max-h-[68vh] rounded-lg border border-slate-200 object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Verify / Reject / Resubmit Decision Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={executePaymentAction}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#1E1038]">
                  {actionModal.mode === 'verify'
                    ? 'Verify Payment & Activate Subscription'
                    : actionModal.mode === 'reject'
                      ? 'Reject Payment Proof'
                      : 'Request Payment Proof Resubmission'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {actionModal.payment.instituteName} · {actionModal.payment.paymentReference}
                </p>
              </div>
              <button type="button" onClick={() => setActionModal(null)} className="p-1 hover:bg-slate-100 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-purple-50 border border-purple-100 p-3 text-xs space-y-1">
              <div><strong>Plan:</strong> {actionModal.payment.packageName} ({actionModal.payment.validityYears} yrs)</div>
              <div><strong>UTR:</strong> <span className="font-mono">{actionModal.payment.utrNumber}</span></div>
              <div>
                <strong>Paid:</strong> {formatInrFromPaise(actionModal.payment.submittedAmountPaise)}
                {' · '}
                <strong>Expected:</strong> {formatInrFromPaise(actionModal.payment.expectedTotalPaise)}
              </div>
            </div>

            {actionModal.mode === 'verify' &&
              actionModal.payment.submittedAmountPaise !== actionModal.payment.expectedTotalPaise && (
                <label className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                  <input
                    type="checkbox"
                    required
                    checked={confirmMismatch}
                    onChange={(e) => setConfirmMismatch(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I confirm the submitted amount differs from the calculated package + GST total and still approve this payment.
                  </span>
                </label>
              )}

            {actionModal.mode !== 'verify' && (
              <div>
                <label className="block text-xs font-bold text-[#1E1038] mb-1">
                  Reason shown to Organisation <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Explain why this payment proof is rejected or needs resubmission..."
                  className="w-full rounded-xl border border-purple-200 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#1E1038] mb-1">Internal Admin Note (optional)</label>
              <input
                type="text"
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder="Bank statement match note..."
                className="w-full rounded-xl border border-purple-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingAction}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white ${
                  actionModal.mode === 'verify'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : actionModal.mode === 'reject'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-amber-500 hover:bg-amber-600'
                }`}
              >
                {submittingAction ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

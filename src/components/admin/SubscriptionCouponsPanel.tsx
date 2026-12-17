/**
 * Super Admin: Institute Subscription Payment Coupons Panel.
 * Allows Super Admin to generate single-use coupon codes for institute subscriptions.
 * When an institute applies a valid coupon during payment (or registration), both the
 * Registration Fee and GST become ₹0 and the subscription activates automatically.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Copy,
  Gift,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { SubscriptionPackage } from '../../utils/subscription';

interface SubscriptionCoupon {
  id: string;
  code: string;
  paymentChannel: 'cash' | 'paytm_offline' | 'upi_offline' | 'bank_transfer' | 'other';
  packageCode: string | null;
  issuedToName: string | null;
  issuedToEmail: string | null;
  note: string | null;
  status: 'active' | 'redeemed' | 'revoked';
  expiresAt: string | null;
  redeemedAt: string | null;
  redeemedByInstituteId: string | null;
  redeemedByInstituteName: string | null;
  redeemedByInstituteCode: string | null;
  createdAt: string | null;
}

const CHANNEL_LABEL: Record<SubscriptionCoupon['paymentChannel'], string> = {
  cash: 'Cash',
  paytm_offline: 'Paytm (Offline)',
  upi_offline: 'UPI (Offline)',
  bank_transfer: 'Bank Transfer',
  other: 'Complimentary / Promo',
};

const fmtDate = (value: string | null | undefined): string => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

interface Props {
  packages: SubscriptionPackage[];
}

export const SubscriptionCouponsPanel: React.FC<Props> = ({ packages }) => {
  const [coupons, setCoupons] = useState<SubscriptionCoupon[]>([]);
  const [counts, setCounts] = useState({ active: 0, redeemed: 0, revoked: 0 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'redeemed' | 'revoked'>('all');
  const [search, setSearch] = useState('');
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Create form state
  const [packageCode, setPackageCode] = useState('');
  const [paymentChannel, setPaymentChannel] = useState<SubscriptionCoupon['paymentChannel']>('other');
  const [customCode, setCustomCode] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [issuedToName, setIssuedToName] = useState('');
  const [issuedToEmail, setIssuedToEmail] = useState('');
  const [expiresInDays, setExpiresInDays] = useState('30');
  const [note, setNote] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      const res = await fetch(`/api/admin/subscriptions/coupons?${qs.toString()}`, { credentials: 'include' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not load subscription coupons.');
      setCoupons((body.coupons ?? []) as SubscriptionCoupon[]);
      setCounts(body.counts ?? { active: 0, redeemed: 0, revoked: 0 });
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to load subscription coupons.' });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setBanner(null);
    try {
      const payload: Record<string, unknown> = {
        paymentChannel,
        packageCode: packageCode.trim(),
        issuedToName: issuedToName.trim(),
        issuedToEmail: issuedToEmail.trim(),
        note: note.trim(),
        quantity: customCode.trim() ? 1 : Math.max(1, Math.min(50, Number(quantity) || 1)),
      };
      if (customCode.trim()) payload.customCode = customCode.trim().toUpperCase();
      if (expiresInDays.trim()) payload.expiresInDays = Number(expiresInDays);

      const res = await fetch('/api/admin/subscriptions/coupons', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not create subscription coupon.');
      const createdList = (body.coupons ?? []) as SubscriptionCoupon[];
      setBanner({
        tone: 'success',
        text:
          createdList.length === 1
            ? `Subscription coupon ${createdList[0].code} created. Applying it sets fee + GST to ₹0 and activates the subscription immediately.`
            : `${createdList.length} single-use subscription coupons created.`,
      });
      setCustomCode('');
      setIssuedToName('');
      setIssuedToEmail('');
      setNote('');
      await load();
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Could not create subscription coupon.' });
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (coupon: SubscriptionCoupon) => {
    if (!window.confirm(`Revoke unused subscription coupon ${coupon.code}? It will no longer work.`)) return;
    setBanner(null);
    try {
      const res = await fetch(`/api/admin/subscriptions/coupons/${encodeURIComponent(coupon.id)}/revoke`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not revoke coupon.');
      setBanner({ tone: 'success', text: `Subscription coupon ${coupon.code} revoked.` });
      await load();
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Could not revoke coupon.' });
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const packageLabel = (code: string | null) => {
    if (!code) return 'Any Subscription Package';
    const found = packages.find((p) => p.code.toLowerCase() === code.toLowerCase());
    return found ? found.name : code.replace(/_/g, ' ');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-purple-100 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-[#1E1038] flex items-center gap-2">
              <Gift className="w-4 h-4 text-purple-600" />
              Organisation Subscription Payment Coupons (₹0 Fee + ₹0 GST)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Create single-use coupon codes for organisation subscription payments. When an organisation applies a valid coupon during payment or registration, both the <strong>Registration Fee and GST become ₹0</strong> and the subscription activates immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-purple-200 text-purple-700 text-xs font-semibold hover:bg-purple-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="text-[11px] font-semibold text-emerald-800">Active (Unused)</div>
            <div className="text-lg font-extrabold text-emerald-900">{counts.active}</div>
          </div>
          <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-3">
            <div className="text-[11px] font-semibold text-purple-800">Redeemed (Activated)</div>
            <div className="text-lg font-extrabold text-purple-900">{counts.redeemed}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-semibold text-slate-600">Revoked</div>
            <div className="text-lg font-extrabold text-slate-800">{counts.revoked}</div>
          </div>
        </div>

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

        <form onSubmit={handleCreate} className="rounded-xl bg-purple-50/50 border border-purple-100 p-4 space-y-3">
          <div className="text-xs font-extrabold text-[#1E1038]">Generate Subscription Payment Coupon(s)</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Valid For Package</label>
              <select
                value={packageCode}
                onChange={(e) => setPackageCode(e.target.value)}
                className="w-full rounded-lg border border-purple-200 bg-white px-2.5 py-2"
              >
                <option value="">Any Subscription Package</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.code}>
                    {p.name} ({p.validityYears} yrs)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Payment / Issue Reason</label>
              <select
                value={paymentChannel}
                onChange={(e) => setPaymentChannel(e.target.value as SubscriptionCoupon['paymentChannel'])}
                className="w-full rounded-lg border border-purple-200 bg-white px-2.5 py-2"
              >
                <option value="other">Complimentary / Promo Waiver</option>
                <option value="cash">Cash Received Offline</option>
                <option value="paytm_offline">Paytm (Offline)</option>
                <option value="upi_offline">UPI (Offline)</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Custom Coupon Code (optional)</label>
              <input
                type="text"
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value)}
                placeholder="e.g. ELT-FREE-2026"
                maxLength={32}
                className="w-full rounded-lg border border-purple-200 bg-white px-2.5 py-2 font-mono uppercase"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Qty (1–50)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  disabled={Boolean(customCode.trim())}
                  value={customCode.trim() ? '1' : quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-lg border border-purple-200 bg-white px-2.5 py-2 disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Valid Days</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(e.target.value)}
                  placeholder="30"
                  className="w-full rounded-lg border border-purple-200 bg-white px-2.5 py-2"
                />
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Organisation Name (optional)</label>
              <input
                type="text"
                value={issuedToName}
                onChange={(e) => setIssuedToName(e.target.value)}
                placeholder="Target organisation name"
                maxLength={120}
                className="w-full rounded-lg border border-purple-200 bg-white px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Organisation Email (optional)</label>
              <input
                type="email"
                value={issuedToEmail}
                onChange={(e) => setIssuedToEmail(e.target.value)}
                placeholder="institute@example.com"
                maxLength={254}
                className="w-full rounded-lg border border-purple-200 bg-white px-2.5 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Note / Reference (optional)</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., Partner waiver / offline payment ref"
                maxLength={300}
                className="w-full rounded-lg border border-purple-200 bg-white px-2.5 py-2"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            {creating ? 'Creating...' : 'Create Subscription Coupon'}
          </button>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-purple-100 p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search coupon code, organisation name, email..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-purple-200 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="px-3 py-2 rounded-xl border border-purple-200 text-xs bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active (Unused)</option>
            <option value="redeemed">Redeemed (Used)</option>
            <option value="revoked">Revoked</option>
          </select>
        </div>

        {coupons.length === 0 ? (
          <div className="rounded-xl border border-dashed border-purple-200 p-8 text-center text-xs text-slate-500">
            No subscription coupons found. Create one above to allow ₹0 (GST ₹0) instant subscription activation.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-purple-100 text-slate-500">
                  <th className="py-2 pr-3">Coupon Code</th>
                  <th className="py-2 px-3">Package / Channel</th>
                  <th className="py-2 px-3">Issued To / Note</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3">Redeemed By</th>
                  <th className="py-2 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-50">
                {coupons.map((c) => {
                  const badge =
                    c.status === 'active'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : c.status === 'redeemed'
                        ? 'bg-purple-50 text-purple-800 border-purple-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200';
                  return (
                    <tr key={c.id} className="hover:bg-purple-50/30 align-top">
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#1E1038]">{c.code}</span>
                          <button
                            type="button"
                            onClick={() => void copyCode(c.code)}
                            title="Copy coupon code"
                            className="p-1 rounded border border-purple-200 text-purple-700 hover:bg-purple-50"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          {copiedCode === c.code && <span className="text-[10px] font-bold text-emerald-600">Copied</span>}
                        </div>
                        <div className="text-[11px] text-slate-400">Created {fmtDate(c.createdAt)}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#1E1038]">{packageLabel(c.packageCode)}</div>
                        <div className="text-[11px] text-slate-500">{CHANNEL_LABEL[c.paymentChannel]} · ₹0 + ₹0 GST</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800">{c.issuedToName || '—'}</div>
                        {c.issuedToEmail && <div className="text-[11px] text-slate-500">{c.issuedToEmail}</div>}
                        {c.note && <div className="text-[11px] text-slate-500 max-w-[200px]">{c.note}</div>}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold border capitalize ${badge}`}>
                          {c.status}
                        </span>
                        {c.expiresAt && (
                          <div className="text-[11px] text-slate-400 mt-0.5">Exp {fmtDate(c.expiresAt)}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {c.status === 'redeemed' ? (
                          <div>
                            <div className="font-semibold text-purple-800">
                              {c.redeemedByInstituteName || c.redeemedByInstituteId || 'Activated'}
                            </div>
                            {c.redeemedByInstituteCode && (
                              <div className="text-[11px] font-mono text-slate-500">{c.redeemedByInstituteCode}</div>
                            )}
                            <div className="text-[11px] text-slate-500">{fmtDate(c.redeemedAt)}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">Not used</span>
                        )}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        {c.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => void handleRevoke(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 font-semibold"
                          >
                            <Ban className="w-3 h-3" />
                            Revoke
                          </button>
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
    </div>
  );
};

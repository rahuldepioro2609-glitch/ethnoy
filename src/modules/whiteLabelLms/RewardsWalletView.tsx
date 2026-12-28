import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Gift, Share2, Ticket } from 'lucide-react';

interface RewardsResponse {
  enabled: boolean;
  referralCode: string | null;
  termsText: string | null;
  rules: {
    referralCreditInr: number;
    couponThresholdCredits: number;
    couponValueInr: number;
  };
  wallet: {
    availableCredits: number;
    pendingCredits: number;
    redeemedCredits: number;
  };
  transactions: Array<{
    id: string;
    txn_type: string;
    credits_delta: number;
    note: string;
    created_at: string;
  }>;
  coupons: Array<{
    id: string;
    code: string;
    discount_value_inr: number;
    credits_cost: number;
    status: string;
    expires_at: string | null;
  }>;
  referrals: Array<{
    id: string;
    status: string;
    credit_amount_inr: number;
    created_at: string;
  }>;
}

export const RewardsWalletView: React.FC<{ instituteName: string }> = ({ instituteName }) => {
  const [data, setData] = useState<RewardsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/student/portal/rewards', { credentials: 'include' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Unable to load rewards wallet.');
      setData(body as RewardsResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load rewards wallet.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCopy = async () => {
    if (!data?.referralCode) return;
    const shareUrl = `${window.location.origin}/portal?ref=${encodeURIComponent(data.referralCode)}`;
    await navigator.clipboard.writeText(shareUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleRedeem = async () => {
    setRedeeming(true);
    setActionMessage(null);
    setError(null);
    try {
      const res = await fetch('/api/student/portal/rewards/redeem-coupon', {
        method: 'POST',
        credentials: 'include',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Coupon redemption failed.');
      setActionMessage(`Coupon unlocked: ${body.coupon?.code}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Coupon redemption failed.');
    } finally {
      setRedeeming(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading Share & Earn Rewards wallet...
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
        <p className="text-sm font-medium text-rose-700">{error}</p>
        <button type="button" onClick={() => void load()} className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white">
          Retry
        </button>
      </div>
    );
  }

  const threshold = data?.rules.couponThresholdCredits ?? 1000;
  const available = data?.wallet.availableCredits ?? 0;
  const pct = Math.min(100, Math.round((available / Math.max(1, threshold)) * 100));
  const canRedeem = Boolean(data?.enabled && available >= threshold);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-700 p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-sm font-bold text-amber-200">
              <Gift className="h-5 w-5" /> Share & Earn Rewards
            </div>
            <h2 className="mt-1 text-2xl font-extrabold">{instituteName} Promotional Credits</h2>
            <p className="mt-1 text-xs text-purple-100">
              ₹{data?.rules.referralCreditInr ?? 10} credit per eligible verified referral · {threshold} credits unlock a ₹{data?.rules.couponValueInr ?? 500} coupon. Non-cash promotional credits only.
            </p>
          </div>
          {data?.referralCode && (
            <div className="flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 ring-1 ring-white/25">
              <code className="text-sm font-bold tracking-wider text-white">{data.referralCode}</code>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-300 px-3 py-1.5 text-xs font-bold text-[#071B50]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy Link'}
              </button>
            </div>
          )}
        </div>

        <div className="mt-5">
          <div className="mb-1 flex justify-between text-xs font-semibold">
            <span>{available} / {threshold} credits</span>
            <span>{pct}%</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-amber-300 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!canRedeem || redeeming}
            onClick={() => void handleRedeem()}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-purple-700 transition hover:bg-purple-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Ticket className="h-4 w-4" />
            {redeeming ? 'Unlocking Coupon...' : `Unlock ₹${data?.rules.couponValueInr ?? 500} Coupon`}
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white ring-1 ring-white/25 hover:bg-white/25"
          >
            <Share2 className="h-4 w-4" /> Share Referral Link
          </button>
        </div>

        {actionMessage && (
          <div className="mt-3 rounded-lg bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-100">
            {actionMessage}
          </div>
        )}
        {error && (
          <div className="mt-3 rounded-lg bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-100">
            {error}
          </div>
        )}
      </div>

      {/* Wallet KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Available Credits</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">{data?.wallet.availableCredits ?? 0}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Pending Credits</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-600">{data?.wallet.pendingCredits ?? 0}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Redeemed Credits</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-600">{data?.wallet.redeemedCredits ?? 0}</div>
        </div>
      </div>

      {/* Coupons */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-900">Your Coupons</h3>
        {(data?.coupons.length ?? 0) === 0 ? (
          <p className="mt-3 text-xs text-slate-500">No coupons unlocked yet. Earn eligible verified referrals to unlock a coupon.</p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data!.coupons.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <code className="text-xs font-bold text-slate-900">{c.code}</code>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">{c.status}</span>
                </div>
                <div className="mt-1 text-sm font-extrabold text-slate-900">₹{c.discount_value_inr} Off</div>
                <div className="text-[11px] text-slate-500">Cost: {c.credits_cost} credits</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Referral History & Ledger */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-bold text-slate-900">Referral History</h3>
          {(data?.referrals.length ?? 0) === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No eligible referrals recorded yet.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {data!.referrals.map((r) => (
                <li key={r.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                  <span className="capitalize font-semibold text-slate-700">{r.status.replace('_', ' ')}</span>
                  <span className="font-bold text-slate-900">₹{r.credit_amount_inr}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-bold text-slate-900">Credit Ledger</h3>
          {(data?.transactions.length ?? 0) === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No reward transactions yet.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {data!.transactions.map((t) => (
                <li key={t.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                  <span className="truncate text-slate-700">{t.note || t.txn_type}</span>
                  <span className={`font-bold ${t.credits_delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {t.credits_delta >= 0 ? `+${t.credits_delta}` : t.credits_delta}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

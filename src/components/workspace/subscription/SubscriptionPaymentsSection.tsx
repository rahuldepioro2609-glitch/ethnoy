import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Gift,
  Globe,
  Info,
  Percent,
  RefreshCw,
  ShieldCheck,
  Send,
  Sparkles,
  Star,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  INCLUDED_INSTITUTE_FEATURES,
  buildUpiUri,
  calculateSubscriptionTotals,
  formatInrFromPaise,
  subscriptionStatusMeta,
  type DomainRenewalSummary,
  type InstituteSubscriptionSummary,
  type ServicePricingItem,
  type SubscriptionPackage,
  type SubscriptionPaymentRecord,
  type SubscriptionSettings,
  type SubscriptionStatus,
} from '../../../utils/subscription';
import { generateQrSvgMarkup } from '../../../utils/qrCode';

interface CouponActivationRecord {
  id: string;
  code: string;
  paymentChannel: string;
  packageCode: string | null;
  note: string | null;
  redeemedAt: string | null;
}

interface SubscriptionOverviewPayload {
  packages: SubscriptionPackage[];
  settings: SubscriptionSettings;
  servicePricing: ServicePricingItem[];
  includedFeatures: string[];
  subscription: InstituteSubscriptionSummary | null;
  effectiveStatus: SubscriptionStatus;
  isActive: boolean;
  isNgo?: boolean;
  domainRenewal: DomainRenewalSummary | null;
  payments: SubscriptionPaymentRecord[];
  couponActivations?: CouponActivationRecord[];
  website: { slug: string | null; status: string } | null;
  uploads: { enabled: boolean; maxBytes: number; acceptedTypes: string[] };
}

interface InvoicePayload {
  invoice: {
    invoiceNumber: string;
    paymentReference: string;
    issuedAt: string;
    status: string;
    seller: { name: string; upiId: string };
    buyer: {
      name: string;
      centerCode: string;
      email: string;
      registrationNumber: string;
      address: string;
    };
    lineItem: {
      description: string;
      baseFeePaise: number;
      gstRateBps: number;
      gstAmountPaise: number;
      expectedTotalPaise: number;
      submittedAmountPaise: number;
    };
    paymentDetails: {
      method: string;
      utrNumber: string;
      paymentDate: string;
      payerName: string;
      verifiedAt: string | null;
    };
  };
}

interface Props {
  instituteName?: string;
  fromCreateExam?: boolean;
  onContinueToCreateExam?: () => void;
  onStatusLoaded?: (status: { isActive: boolean; effectiveStatus: SubscriptionStatus }) => void;
}

const formatDateShort = (value: string | null | undefined): string => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const todayIso = (): string => new Date().toISOString().slice(0, 10);

export const SubscriptionPaymentsSection: React.FC<Props> = ({
  instituteName,
  fromCreateExam = false,
  onContinueToCreateExam,
  onStatusLoaded,
}) => {
  const [data, setData] = useState<SubscriptionOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Payment proof form
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [utrNumber, setUtrNumber] = useState('');
  const [amountPaidInr, setAmountPaidInr] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayIso);
  const [payerName, setPayerName] = useState(instituteName ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [submitError, setSubmitError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Subscription coupon state (sets Fee = ₹0, GST = ₹0, Total = ₹0 and activates immediately)
  const [couponInput, setCouponInput] = useState('');
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    packageCode: string | null;
    message: string;
  } | null>(null);
  const [activatingCoupon, setActivatingCoupon] = useState(false);

  // Receipt & Invoice modals
  const [previewReceiptPayment, setPreviewReceiptPayment] = useState<SubscriptionPaymentRecord | null>(null);
  const [invoiceData, setInvoiceData] = useState<InvoicePayload['invoice'] | null>(null);
  const [invoiceLoading, setInvoiceLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/center/subscription/overview', { credentials: 'include' });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || 'Could not load subscription details.');
      }
      const payload = body as SubscriptionOverviewPayload;
      setData(payload);
      onStatusLoaded?.({ isActive: payload.isActive, effectiveStatus: payload.effectiveStatus });
      setSelectedPackageId((prev) => {
        if (prev && payload.packages.some((p) => p.id === prev)) return prev;
        const highlighted = payload.packages.find((p) => p.isHighlighted);
        return highlighted?.id ?? payload.packages[0]?.id ?? '';
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load subscription details.');
    } finally {
      setLoading(false);
    }
  }, [onStatusLoaded]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const selectedPackage = useMemo(
    () => data?.packages.find((p) => p.id === selectedPackageId) ?? data?.packages[0] ?? null,
    [data, selectedPackageId],
  );

  const isRenewal = Boolean(
    data?.subscription && (data.effectiveStatus === 'active' || data.effectiveStatus === 'expired'),
  );

  const totals = useMemo(() => {
    if (!selectedPackage || !data) return null;
    const applicableSetupPaise = isRenewal ? 0 : (selectedPackage.setupFeePaise ?? 0);
    return calculateSubscriptionTotals(selectedPackage.baseFeePaise, data.settings.gstRateBps, applicableSetupPaise);
  }, [selectedPackage, data, isRenewal]);

  // Keep Amount Paid pre-filled with the selected package's expected total whenever the user switches plans
  useEffect(() => {
    if (appliedCoupon) {
      setAmountPaidInr('0');
      // If the coupon is restricted to a different package, clear it when user switches plans
      if (
        appliedCoupon.packageCode &&
        selectedPackage &&
        appliedCoupon.packageCode.toLowerCase() !== selectedPackage.code.toLowerCase()
      ) {
        setAppliedCoupon(null);
        setCouponError(`Coupon ${appliedCoupon.code} is valid only for the ${appliedCoupon.packageCode.replace(/_/g, ' ')} package.`);
      }
    } else if (totals) {
      setAmountPaidInr(String(totals.totalPayableInr));
    }
  }, [totals?.totalPayablePaise, appliedCoupon, selectedPackage]);

  const handleApplyCoupon = async () => {
    if (!selectedPackage) return;
    const code = couponInput.trim().toUpperCase();
    if (code.length < 4) {
      setCouponError('Enter a valid coupon code.');
      return;
    }
    setCouponChecking(true);
    setCouponError('');
    setSubmitError('');
    try {
      const res = await fetch('/api/public/subscription-coupons/validate', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, packageId: selectedPackage.id, packageCode: selectedPackage.code }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.valid) {
        throw new Error(body.error || 'Invalid or expired coupon code.');
      }
      setAppliedCoupon({
        code: String(body.coupon.code),
        packageCode: body.coupon.packageCode ? String(body.coupon.packageCode) : null,
        message: String(body.coupon.message || 'Coupon applied! Registration fee and GST are now ₹0.'),
      });
      setCouponInput(String(body.coupon.code));
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Could not validate coupon code.');
    } finally {
      setCouponChecking(false);
    }
  };

  const handleActivateWithCoupon = async () => {
    if (!selectedPackage || !appliedCoupon) return;
    setActivatingCoupon(true);
    setSubmitError('');
    setSubmitSuccess('');
    try {
      const res = await fetch('/api/center/subscription/redeem-coupon', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId: selectedPackage.id,
          couponCode: appliedCoupon.code,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Could not activate subscription with coupon.');
      }
      setSubmitSuccess(body.message || `Subscription activated immediately via coupon ${appliedCoupon.code}!`);
      setAppliedCoupon(null);
      setCouponInput('');
      await loadOverview();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not activate subscription.');
    } finally {
      setActivatingCoupon(false);
    }
  };

  const upiUri = useMemo(() => {
    if (!data || !selectedPackage || !totals) return '';
    return buildUpiUri({
      upiId: data.settings.upiId,
      payeeName: data.settings.upiPayeeName,
      amountPaise: totals.totalPayablePaise,
      note: `ELTNOY ${selectedPackage.name}`,
    });
  }, [data, selectedPackage, totals]);

  const qrSvg = useMemo(() => {
    if (!upiUri) return '';
    try {
      return generateQrSvgMarkup(upiUri, 3);
    } catch {
      return '';
    }
  }, [upiUri]);

  const handleCopyUpi = async () => {
    if (!data?.settings.upiId) return;
    try {
      await navigator.clipboard.writeText(data.settings.upiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleFilePick = (file: File | null) => {
    setSubmitError('');
    if (!file) {
      setReceiptFile(null);
      return;
    }
    const maxBytes = data?.uploads.maxBytes ?? 2 * 1024 * 1024;
    if (file.size > maxBytes) {
      setSubmitError(`Receipt file exceeds ${(maxBytes / (1024 * 1024)).toFixed(1)} MB limit.`);
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
    if (file.type && !allowed.includes(file.type)) {
      setSubmitError('Only JPG, PNG, or PDF receipts are allowed.');
      return;
    }
    setReceiptFile(file);
  };

  const handleSubmitProof = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!data || !selectedPackage) return;
    setSubmitError('');
    setSubmitSuccess('');

    if (data.uploads.enabled && !receiptFile) {
      setSubmitError('Please upload your UPI payment receipt / screenshot (JPG, PNG, or PDF).');
      return;
    }
    if (utrNumber.trim().length < 6) {
      setSubmitError('Enter a valid UTR / UPI Transaction ID (at least 6 characters).');
      return;
    }
    const parsedAmount = Number(amountPaidInr);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setSubmitError('Enter a valid amount paid in ₹.');
      return;
    }
    if (!paymentDate) {
      setSubmitError('Select the payment date.');
      return;
    }
    if (payerName.trim().length < 2) {
      setSubmitError('Enter the payer name as shown on your UPI transaction.');
      return;
    }

    setSubmitting(true);
    try {
      let response: Response;
      if (receiptFile && data.uploads.enabled) {
        const params = new URLSearchParams({
          packageId: selectedPackage.id,
          utrNumber: utrNumber.trim(),
          amountPaidInr: String(parsedAmount),
          paymentDate,
          payerName: payerName.trim(),
          filename: receiptFile.name,
        });
        response = await fetch(`/api/center/subscription/payments?${params.toString()}`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: receiptFile,
        });
      } else {
        response = await fetch('/api/center/subscription/payments', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            packageId: selectedPackage.id,
            utrNumber: utrNumber.trim(),
            amountPaidInr: parsedAmount,
            paymentDate,
            payerName: payerName.trim(),
          }),
        });
      }
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || 'Could not submit payment proof.');
      }
      setSubmitSuccess(
        body.message
          || `Payment proof submitted (${body.payment?.paymentReference ?? ''}). Awaiting Super Admin verification.`,
      );
      setUtrNumber('');
      setReceiptFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadOverview();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not submit payment proof.');
    } finally {
      setSubmitting(false);
    }
  };

  const openInvoice = async (paymentId: string) => {
    setInvoiceLoading(true);
    try {
      const response = await fetch(`/api/center/subscription/payments/${encodeURIComponent(paymentId)}/invoice`, {
        credentials: 'include',
      });
      const body = (await response.json().catch(() => ({}))) as Partial<InvoicePayload> & { error?: string };
      if (!response.ok || !body.invoice) {
        throw new Error(body.error || 'Could not load invoice.');
      }
      setInvoiceData(body.invoice);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not load invoice.');
    } finally {
      setInvoiceLoading(false);
    }
  };

  const printInvoice = () => {
    if (!invoiceData) return;
    const win = window.open('', '_blank', 'width=820,height=900');
    if (!win) return;
    const escapeHtml = (value: string) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const gstPct = Number((invoiceData.lineItem.gstRateBps / 100).toFixed(2));
    win.document.write(`<!doctype html>
<html><head><title>${escapeHtml(invoiceData.invoiceNumber)}</title>
<style>
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1e1038; padding: 32px; position: relative; }
  .wm { position: fixed; inset: 0; pointer-events: none; z-index: 9999; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='260' height='180' viewBox='0 0 260 180'%3E%3Cg transform='translate(130 90) rotate(-32)' fill='%236527CC' fill-opacity='0.09'%3E%3Ccircle cx='-58' cy='-2' r='11' fill='none' stroke='%236527CC' stroke-opacity='0.14' stroke-width='2'/%3E%3Ctext x='-62' y='2' font-family='Arial,sans-serif' font-size='11' font-weight='bold'%3EE%3C/text%3E%3Ctext x='-40' y='3' font-family='Arial,sans-serif' font-size='15' font-weight='bold'%3EELTNOY Technology%3C/text%3E%3C/g%3E%3C/svg%3E"); background-repeat: repeat; }
  .box { max-width: 720px; margin: 0 auto; border: 1px solid #e5ddf7; border-radius: 14px; padding: 28px; position: relative; background: rgba(255,255,255,0.92); }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #ede9fe; padding-bottom: 16px; margin-bottom: 20px; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .logo { width: 40px; height: 40px; border-radius: 10px; background: #6527CC; color: #fff; font-weight: 800; font-size: 20px; display: flex; align-items: center; justify-content: center; }
  h1 { margin: 0; font-size: 20px; color: #4c1d95; }
  .muted { color: #64748b; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; margin: 20px 0; }
  th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #ede9fe; font-size: 14px; }
  th { background: #f8f6ff; color: #4c1d95; }
  .right { text-align: right; }
  .total { font-weight: 700; font-size: 16px; color: #4c1d95; background: #f5f3ff; }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: #ede9fe; color: #5b21b6; }
</style></head><body>
<div class="wm"></div>
<div class="box">
  <div class="head">
    <div class="brand">
      <div class="logo">E</div>
      <div><h1>ELTNOY Technology</h1><div class="muted">support@eltnoy.com · Subscription Payment Receipt / Tax Invoice</div></div>
    </div>
    <div class="right"><div class="badge">${escapeHtml(invoiceData.status.replace(/_/g, ' ').toUpperCase())}</div><div class="muted" style="margin-top:6px;">Invoice: ${escapeHtml(invoiceData.invoiceNumber)}<br/>Ref: ${escapeHtml(invoiceData.paymentReference)}</div></div>
  </div>
  <div style="display:flex;justify-content:space-between;gap:24px;font-size:13px;">
    <div><strong>Billed To:</strong><br/>${escapeHtml(invoiceData.buyer.name)}<br/>Code: ${escapeHtml(invoiceData.buyer.centerCode)}<br/>${escapeHtml(invoiceData.buyer.email)}<br/>${escapeHtml(invoiceData.buyer.address)}</div>
    <div class="right"><strong>Payment Details:</strong><br/>Method: UPI (${escapeHtml(invoiceData.seller.upiId)})<br/>UTR: ${escapeHtml(invoiceData.paymentDetails.utrNumber)}<br/>Date: ${escapeHtml(invoiceData.paymentDetails.paymentDate)}<br/>Payer: ${escapeHtml(invoiceData.paymentDetails.payerName)}</div>
  </div>
  <table>
    <thead><tr><th>Description</th><th class="right">Amount</th></tr></thead>
    <tbody>
      <tr><td>${escapeHtml(invoiceData.lineItem.description)}</td><td class="right">${formatInrFromPaise(invoiceData.lineItem.baseFeePaise)}</td></tr>
      <tr><td>GST (${gstPct}%)</td><td class="right">${formatInrFromPaise(invoiceData.lineItem.gstAmountPaise)}</td></tr>
      <tr class="total"><td>Total Payable</td><td class="right">${formatInrFromPaise(invoiceData.lineItem.expectedTotalPaise)}</td></tr>
      <tr><td>Amount Paid (Submitted)</td><td class="right">${formatInrFromPaise(invoiceData.lineItem.submittedAmountPaise)}</td></tr>
    </tbody>
  </table>
  <p class="muted">ELTNOY Technology · support@eltnoy.com · Computer-generated watermarked receipt.</p>
</div>
<script>window.onload = function(){ window.print(); };</script>
</body></html>`);
    win.document.close();
  };

  if (loading && !data) {
    return (
      <div className="bg-white rounded-2xl border border-purple-100 p-10 text-center text-slate-500">
        Loading Subscription &amp; Payments...
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-rose-700 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="px-4 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold hover:bg-purple-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const statusMeta = subscriptionStatusMeta(data.effectiveStatus);
  const statusPillClass =
    statusMeta.tone === 'success'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : statusMeta.tone === 'warning'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : statusMeta.tone === 'danger'
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-slate-100 text-slate-700 border-slate-200';

  const latestPayment = data.payments[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Header matching UI reference */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0 mt-0.5">
            <CreditCard className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-[#1E1038] tracking-tight">Subscription &amp; Payments</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Choose your organisation registration validity, submit UPI payment and track verification.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-purple-100 shadow-xs">
            <span className="text-xs font-semibold text-slate-600">Payment Status:</span>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusPillClass}`}>
              {statusMeta.label}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="p-2.5 rounded-xl bg-white border border-purple-100 text-purple-700 hover:bg-purple-50 transition-colors"
            title="Refresh subscription status"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Create Examination Gate Banner */}
      {fromCreateExam && (
        data.isActive ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-emerald-900">
                  Your subscription is active ({data.subscription?.packageName}) — ready to create an examination
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Valid until {formatDateShort(data.subscription?.expiresAt)}. Your examination wizard draft is preserved.
                </p>
              </div>
            </div>
            {onContinueToCreateExam && (
              <button
                type="button"
                onClick={onContinueToCreateExam}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors"
              >
                Continue to Create Examination
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-sm text-amber-900">
              <p className="font-bold">Active subscription required to create examinations</p>
              <p className="text-xs text-amber-800 mt-0.5">{statusMeta.description}</p>
            </div>
          </div>
        )
      )}

      {/* Current Active / Pending / Rejected Subscription Summary Card */}
      {data.subscription && (
        <div className="bg-white rounded-2xl border border-purple-100 p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                data.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-purple-100 text-purple-700'
              }`}>
                {data.isActive ? <ShieldCheck className="w-6 h-6" /> : <Clock className="w-6 h-6" />}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-[#1E1038]">{data.subscription.packageName}</span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusPillClass}`}>
                    {statusMeta.label}
                  </span>
                  {data.subscription.futureServiceDiscountPercent > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800">
                      {data.subscription.futureServiceDiscountPercent}% off future ELTNOY services
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-1">{statusMeta.description}</p>
                {latestPayment?.rejectionReason && (data.effectiveStatus === 'rejected' || data.effectiveStatus === 'resubmission_required') && (
                  <p className="text-xs font-semibold text-rose-700 mt-1">
                    Admin Remark: {latestPayment.rejectionReason}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-5 text-xs">
              <div>
                <div className="text-slate-400 font-medium">Start Date</div>
                <div className="font-bold text-[#1E1038] mt-0.5">{formatDateShort(data.subscription.startsAt)}</div>
              </div>
              <div>
                <div className="text-slate-400 font-medium">Expiry Date</div>
                <div className="font-bold text-[#1E1038] mt-0.5">{formatDateShort(data.subscription.expiresAt)}</div>
              </div>
              {data.subscription.daysRemaining !== null && (
                <div>
                  <div className="text-slate-400 font-medium">Validity Left</div>
                  <div className="font-bold text-purple-700 mt-0.5">
                    {data.subscription.daysRemaining} day{data.subscription.daysRemaining === 1 ? '' : 's'}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Package Cards matching UI reference */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
        {data.packages.map((pkg) => {
          const isSelected = selectedPackage?.id === pkg.id;
          return (
            <button
              key={pkg.id}
              type="button"
              onClick={() => setSelectedPackageId(pkg.id)}
              className={`relative text-left rounded-2xl p-5 transition-all bg-white border-2 ${
                isSelected
                  ? 'border-purple-600 shadow-md shadow-purple-100/80 ring-2 ring-purple-100'
                  : 'border-purple-100 hover:border-purple-300 shadow-xs'
              }`}
            >
              {pkg.badgeText && (
                <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-purple-600 text-white text-[11px] font-bold shadow-sm whitespace-nowrap">
                  <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                  {pkg.badgeText}
                </span>
              )}
              <div className="flex items-center gap-3.5">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                  isSelected ? 'bg-purple-100 text-purple-700' : 'bg-purple-50 text-purple-600'
                }`}>
                  <Calendar className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-base font-extrabold text-[#1E1038]">{pkg.name}</div>
                  <div className="text-xl font-extrabold text-purple-700 mt-0.5">
                    {formatInrFromPaise(pkg.baseFeePaise)} <span className="text-sm font-bold text-purple-600">+ GST</span>
                  </div>
                  {(pkg.setupFeePaise ?? 0) > 0 && !isRenewal && (
                    <div className="text-xs font-bold text-amber-700 mt-0.5">
                      + {formatInrFromPaise(pkg.setupFeePaise ?? 0)} One-Time Setup
                    </div>
                  )}
                </div>
              </div>
              {data.isNgo && (
                <div className="mt-2.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold text-center">
                  Domain: Self-Purchased by NGO
                </div>
              )}
              {pkg.benefitHighlight && (
                <div className="mt-3.5 px-3 py-1.5 rounded-xl bg-purple-50 border border-purple-100 text-purple-800 text-xs font-semibold flex items-center justify-center gap-1.5">
                  <Gift className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                  <span>{pkg.benefitHighlight}</span>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Middle 2-Column Section: Pay via UPI + Submit Payment Proof */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Pay via UPI */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-purple-100 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-7 h-7 rounded-full bg-purple-600 text-white flex items-center justify-center text-sm font-extrabold">
                ₹
              </div>
              <h2 className="text-base font-extrabold text-[#1E1038]">Pay via UPI</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              {/* UPI ID + Scannable QR */}
              <div>
                <div className="text-xs font-semibold text-slate-500 mb-1.5">UPI ID</div>
                <div className="flex items-center gap-1.5 mb-3">
                  <span className="px-2.5 py-1.5 rounded-lg bg-purple-50 border border-purple-100 font-mono text-xs font-bold text-[#1E1038] truncate">
                    {data.settings.upiId}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyUpi()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-purple-200 text-purple-700 hover:bg-purple-50 text-xs font-semibold shrink-0"
                  >
                    {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedUpi ? 'Copied' : 'Copy UPI'}
                  </button>
                </div>

                {qrSvg && (
                  <div className="inline-flex flex-col items-center">
                    <div
                      className="w-40 h-40 p-2 rounded-xl border border-purple-100 bg-white shadow-xs [&>svg]:w-full [&>svg]:h-full"
                      dangerouslySetInnerHTML={{ __html: qrSvg }}
                    />
                    <span className="text-xs font-bold text-purple-700 mt-2">Scan to pay</span>
                  </div>
                )}
              </div>

              {/* Selected Plan Breakdown */}
              <div className="sm:border-l sm:border-purple-100 sm:pl-4 space-y-3">
                <div>
                  <div className="text-xs font-medium text-slate-500">Selected Plan</div>
                  <div className="text-base font-extrabold text-[#1E1038] mt-1">
                    {selectedPackage?.name ?? '—'}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Validity: {selectedPackage?.validityMonths === 1 ? '1 month' : selectedPackage?.validityYears && selectedPackage.validityYears >= 99 ? 'One-Time Setup (Lifetime)' : `${selectedPackage?.validityYears ?? 0} year${selectedPackage?.validityYears === 1 ? '' : 's'}`}
                  </div>
                </div>

                {totals && (
                  <div className="space-y-2 pt-2 border-t border-purple-100 text-sm">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Registration Fee</span>
                      {appliedCoupon ? (
                        <span className="flex items-center gap-1.5">
                          <span className="line-through text-slate-400 text-xs">{formatInrFromPaise(totals.baseFeePaise)}</span>
                          <span className="font-extrabold text-emerald-700">₹0</span>
                        </span>
                      ) : (
                        <span className="font-semibold text-[#1E1038]">{formatInrFromPaise(totals.baseFeePaise)}</span>
                      )}
                    </div>
                    {totals.setupFeePaise > 0 && (
                      <div className="flex items-center justify-between text-slate-600">
                        <span>One-Time Setup Fee</span>
                        {appliedCoupon ? (
                          <span className="flex items-center gap-1.5">
                            <span className="line-through text-slate-400 text-xs">{formatInrFromPaise(totals.setupFeePaise)}</span>
                            <span className="font-extrabold text-emerald-700">₹0</span>
                          </span>
                        ) : (
                          <span className="font-semibold text-[#1E1038]">{formatInrFromPaise(totals.setupFeePaise)}</span>
                        )}
                      </div>
                    )}
                    <div className="flex items-center justify-between text-slate-600">
                      <span>GST ({appliedCoupon ? '0' : totals.gstRatePercent}%)</span>
                      {appliedCoupon ? (
                        <span className="flex items-center gap-1.5">
                          <span className="line-through text-slate-400 text-xs">{formatInrFromPaise(totals.gstAmountPaise)}</span>
                          <span className="font-extrabold text-emerald-700">₹0</span>
                        </span>
                      ) : (
                        <span className="font-semibold text-[#1E1038]">{formatInrFromPaise(totals.gstAmountPaise)}</span>
                      )}
                    </div>
                    <div className="pt-2 border-t border-purple-100 flex items-center justify-between">
                      <span className="font-extrabold text-[#1E1038]">Total Payable</span>
                      {appliedCoupon ? (
                        <span className="px-3 py-1 rounded-xl bg-emerald-100 text-emerald-800 text-lg font-extrabold">
                          ₹0
                        </span>
                      ) : (
                        <span className="px-3 py-1 rounded-xl bg-purple-100 text-purple-800 text-lg font-extrabold">
                          {formatInrFromPaise(totals.totalPayablePaise)}
                        </span>
                      )}
                    </div>
                    {appliedCoupon && (
                      <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800">
                        Coupon {appliedCoupon.code} applied · Fee &amp; GST waived (₹0)
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Coupon Code + Submit Payment Proof */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-purple-100 p-5 shadow-xs space-y-4">
          {/* Super Admin Coupon Box */}
          <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E1038]">
                <Gift className="w-4 h-4 text-purple-600" />
                <span>Have a Super Admin Coupon Code?</span>
              </div>
              {appliedCoupon && (
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponError('');
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  Remove coupon
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={couponInput}
                disabled={Boolean(appliedCoupon) || couponChecking}
                onChange={(e) => {
                  setCouponInput(e.target.value.toUpperCase());
                  setCouponError('');
                }}
                placeholder="Enter coupon code (e.g. SUB-XXXX-XXXX)"
                className="flex-1 min-w-[180px] rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-slate-50"
              />
              {!appliedCoupon && (
                <button
                  type="button"
                  disabled={couponChecking || !couponInput.trim()}
                  onClick={() => void handleApplyCoupon()}
                  className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {couponChecking ? 'Checking...' : 'Apply Coupon'}
                </button>
              )}
            </div>
            {couponError && (
              <div className="text-xs font-semibold text-rose-700 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{couponError}</span>
              </div>
            )}
            {appliedCoupon && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-2.5">
                <div className="flex items-start gap-2 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{appliedCoupon.message}</span>
                </div>
                <button
                  type="button"
                  disabled={activatingCoupon}
                  onClick={() => void handleActivateWithCoupon()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-extrabold shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {activatingCoupon
                    ? 'Activating subscription...'
                    : `Activate ${selectedPackage?.name ?? 'Subscription'} Now (₹0 · GST ₹0)`}
                </button>
              </div>
            )}
          </div>

          {submitSuccess && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{submitSuccess}</span>
            </div>
          )}
          {submitError && appliedCoupon && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {!appliedCoupon && (
            <>
              <div className="flex items-center gap-2.5 pt-1">
                <UploadCloud className="w-5 h-5 text-purple-600" />
                <h2 className="text-base font-extrabold text-[#1E1038]">Or submit UPI payment proof</h2>
              </div>

              <form onSubmit={handleSubmitProof} className="space-y-4">
            {/* Upload Dropzone */}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                className="hidden"
                onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`w-full rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
                  receiptFile
                    ? 'border-emerald-300 bg-emerald-50/50'
                    : 'border-purple-200 bg-purple-50/30 hover:bg-purple-50/70'
                }`}
              >
                <UploadCloud className={`w-6 h-6 mx-auto mb-1 ${receiptFile ? 'text-emerald-600' : 'text-purple-600'}`} />
                {receiptFile ? (
                  <div className="text-xs font-bold text-emerald-800">
                    {receiptFile.name} ({(receiptFile.size / 1024).toFixed(0)} KB) — click to change
                  </div>
                ) : (
                  <>
                    <div className="text-sm font-bold text-[#1E1038]">Upload Receipt / Payment Screenshot</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      (JPG, PNG, PDF – Max {(data.uploads.maxBytes / (1024 * 1024)).toFixed(0)}MB)
                      {!data.uploads.enabled && ' · File storage disabled on this server; UTR details still accepted'}
                    </div>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#1E1038] mb-1">
                  UTR / Transaction ID <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  placeholder="Enter UTR / Transaction ID"
                  className="w-full rounded-xl border border-purple-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1E1038] mb-1">
                  Amount Paid (₹) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={amountPaidInr}
                  onChange={(e) => setAmountPaidInr(e.target.value)}
                  placeholder="Enter Amount"
                  className="w-full rounded-xl border border-purple-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1E1038] mb-1">
                  Payment Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  max={todayIso()}
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1E1038] mb-1">
                  Payer Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  placeholder="Enter Payer Name"
                  className="w-full rounded-xl border border-purple-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            {submitError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}
            {submitSuccess && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{submitSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-700 hover:to-violet-700 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition-all"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Submitting payment proof...' : 'Submit for verification'}
            </button>
          </form>
            </>
          )}
        </div>
      </div>

      {/* Info Notice Bar */}
      <div className="rounded-xl bg-purple-50 border border-purple-200/80 px-4 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-purple-900">
        <Info className="w-4 h-4 text-purple-600 shrink-0" />
        <span>Subscription activates after ELTNOY admin verifies the payment.</span>
      </div>

      {/* Bottom 2-Column Section: Included Features + Service Charges */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-purple-100 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Star className="w-5 h-5 text-purple-600 fill-purple-600" />
              <h2 className="text-base font-extrabold text-[#1E1038]">Included Organisation Features</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-slate-700">
              {(data.includedFeatures.length ? data.includedFeatures : INCLUDED_INSTITUTE_FEATURES).map((feat) => (
                <div key={feat} className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0" />
                  <span className="text-xs sm:text-sm font-medium">{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-purple-50 border border-purple-100 text-xs font-semibold text-purple-900 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <Globe className="w-4 h-4 text-purple-600 shrink-0" />
              {data.isNgo
                ? 'Custom Domain: Self-purchased by NGO (domain NGO khud kharid kar dega)'
                : `ELTNOY-provided domain renewal: ${formatInrFromPaise(data.settings.domainRenewalFeePaise)} after the first year.`}
            </span>
            {!data.isNgo && data.domainRenewal && (
              <span className="px-2 py-0.5 rounded-full bg-white border border-purple-200 text-purple-700 text-[11px] font-bold">
                Next due: {formatDateShort(data.domainRenewal.nextRenewalDueAt)}
              </span>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-purple-100 p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-6 h-6 rounded-full bg-purple-600 text-white flex items-center justify-center">
              <Percent className="w-3.5 h-3.5" />
            </div>
            <h2 className="text-base font-extrabold text-[#1E1038]">Service Charges (on Form Filling)</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
            {data.servicePricing.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0" />
                  {item.serviceName}
                </span>
                <span className="font-bold text-[#1E1038] whitespace-nowrap">: {item.displayLabel}</span>
              </div>
            ))}
          </div>
          {data.subscription?.futureServiceDiscountPercent ? (
            <div className="mt-4 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Your active 15-Year plan includes {data.subscription.futureServiceDiscountPercent}% off future ELTNOY services.</span>
            </div>
          ) : null}
        </div>
      </div>

      {/* Payment & Invoice History */}
      <div className="bg-white rounded-2xl border border-purple-100 p-5 shadow-xs">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-extrabold text-[#1E1038]">Payment &amp; Verification History</h2>
            <p className="text-xs text-slate-500 mt-0.5">Track every submitted UPI payment proof, remark, and tax invoice.</p>
          </div>
          <span className="text-xs font-semibold text-slate-500">{data.payments.length} record{data.payments.length === 1 ? '' : 's'}</span>
        </div>

        {data.payments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-purple-200 p-6 text-center text-xs text-slate-500">
            No subscription payment proofs submitted yet. Choose a package above and submit your UPI payment details.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-purple-100 text-slate-500 text-xs">
                  <th className="py-2.5 pr-3 font-semibold">Reference</th>
                  <th className="py-2.5 px-3 font-semibold">Package</th>
                  <th className="py-2.5 px-3 font-semibold">UTR / Date</th>
                  <th className="py-2.5 px-3 font-semibold">Paid / Expected</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 pl-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-50">
                {data.payments.map((payment) => {
                  const badge =
                    payment.status === 'verified'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : payment.status === 'pending_verification'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200';
                  return (
                    <tr key={payment.id} className="hover:bg-purple-50/30">
                      <td className="py-3 pr-3 font-mono text-xs font-bold text-[#1E1038]">
                        {payment.paymentReference}
                        <div className="text-[11px] font-sans font-normal text-slate-500">{payment.invoiceNumber}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#1E1038]">{payment.packageName}</div>
                        <div className="text-[11px] text-slate-500 capitalize">{payment.paymentType}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono text-xs font-semibold text-[#1E1038]">{payment.utrNumber}</div>
                        <div className="text-[11px] text-slate-500">{formatDateShort(payment.paymentDate)}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#1E1038]">{formatInrFromPaise(payment.submittedAmountPaise)}</div>
                        <div className="text-[11px] text-slate-500">Expected {formatInrFromPaise(payment.expectedTotalPaise)}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge}`}>
                          {payment.status.replace(/_/g, ' ')}
                        </span>
                        {payment.rejectionReason && (
                          <div className="text-[11px] text-rose-700 mt-1 max-w-xs">{payment.rejectionReason}</div>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap space-x-2">
                        {payment.receipt && (
                          <button
                            type="button"
                            onClick={() => setPreviewReceiptPayment(payment)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-purple-200 text-purple-700 hover:bg-purple-50 text-xs font-semibold"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Receipt
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={invoiceLoading}
                          onClick={() => void openInvoice(payment.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Invoice
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Receipt Preview Modal */}
      {previewReceiptPayment && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-purple-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#1E1038]">Payment Receipt — {previewReceiptPayment.paymentReference}</h3>
                <p className="text-xs text-slate-500">UTR: {previewReceiptPayment.utrNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceiptPayment(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 flex items-center justify-center max-h-[75vh] overflow-auto">
              {previewReceiptPayment.receipt?.mediaType === 'application/pdf' ? (
                <iframe
                  title="Payment receipt PDF"
                  src={`/api/center/subscription/payments/${encodeURIComponent(previewReceiptPayment.id)}/receipt`}
                  className="w-full h-[65vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={`/api/center/subscription/payments/${encodeURIComponent(previewReceiptPayment.id)}/receipt`}
                  alt="Uploaded UPI receipt"
                  className="max-h-[68vh] rounded-lg border border-slate-200 shadow-sm object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Invoice Modal */}
      {invoiceData && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-purple-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#1E1038]">Invoice {invoiceData.invoiceNumber}</h3>
                <p className="text-xs text-slate-500">{invoiceData.paymentReference}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={printInvoice}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceData(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="font-bold text-[#1E1038]">{invoiceData.buyer.name}</div>
                  <div className="text-slate-500">Code: {invoiceData.buyer.centerCode}</div>
                  <div className="text-slate-500">{invoiceData.buyer.email}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-[#1E1038]">UPI: {invoiceData.seller.upiId}</div>
                  <div className="text-slate-500">UTR: {invoiceData.paymentDetails.utrNumber}</div>
                  <div className="text-slate-500">Date: {invoiceData.paymentDetails.paymentDate}</div>
                </div>
              </div>
              <div className="rounded-xl border border-purple-100 overflow-hidden">
                <div className="px-4 py-2.5 bg-purple-50 text-xs font-bold text-purple-900 flex justify-between">
                  <span>{invoiceData.lineItem.description}</span>
                  <span>{formatInrFromPaise(invoiceData.lineItem.baseFeePaise)}</span>
                </div>
                <div className="px-4 py-2 text-xs text-slate-600 flex justify-between border-t border-purple-100">
                  <span>GST ({Number((invoiceData.lineItem.gstRateBps / 100).toFixed(2))}%)</span>
                  <span>{formatInrFromPaise(invoiceData.lineItem.gstAmountPaise)}</span>
                </div>
                <div className="px-4 py-2.5 text-sm font-extrabold text-[#1E1038] flex justify-between border-t border-purple-100 bg-slate-50">
                  <span>Total Payable</span>
                  <span>{formatInrFromPaise(invoiceData.lineItem.expectedTotalPaise)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

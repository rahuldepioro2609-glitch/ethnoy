import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  GraduationCap,
  Headphones,
  Heart,
  Landmark,
  Mail,
  MapPin,
  Phone,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Sprout,
  Stethoscope,
  Upload,
  User,
  Users,
  Utensils,
  Wallet,
  Wrench,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { buildUpiUri, formatInrFromPaise, isValidUtr } from '../../utils/subscription';

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim',
  'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const DONATION_CAUSES: Array<{
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  cls: string;
  iconCls: string;
}> = [
  { label: 'Education Support', icon: BookOpen, cls: 'border-sky-200 bg-sky-50/70', iconCls: 'text-[#1D4ED8]' },
  { label: 'Scholarship Program', icon: GraduationCap, cls: 'border-amber-200 bg-amber-50/70', iconCls: 'text-[#EA580C]' },
  { label: 'Health & Medical Camps', icon: Stethoscope, cls: 'border-emerald-200 bg-emerald-50/70', iconCls: 'text-[#087A35]' },
  { label: 'Food Support', icon: Utensils, cls: 'border-purple-200 bg-purple-50/70', iconCls: 'text-purple-700' },
  { label: 'Women Empowerment', icon: Users, cls: 'border-pink-200 bg-pink-50/70', iconCls: 'text-pink-600' },
  { label: 'Child Welfare', icon: Heart, cls: 'border-rose-200 bg-rose-50/70', iconCls: 'text-rose-600' },
  { label: 'Rural Development', icon: Sprout, cls: 'border-lime-200 bg-lime-50/70', iconCls: 'text-[#16A34A]' },
  { label: 'Emergency Relief', icon: ShieldCheck, cls: 'border-orange-200 bg-orange-50/70', iconCls: 'text-rose-600' },
  { label: 'Skill Development', icon: Wrench, cls: 'border-blue-200 bg-blue-50/70', iconCls: 'text-[#1D4ED8]' },
  { label: 'Community Outreach', icon: Users, cls: 'border-indigo-200 bg-indigo-50/70', iconCls: 'text-indigo-700' },
];

const PRESET_AMOUNTS = [500, 1000, 2500, 5000];

const PAYMENT_METHODS = [
  { id: 'UPI', label: 'UPI', icon: Smartphone },
  { id: 'Debit/Credit Card', label: 'Debit/Credit Card', icon: CreditCard },
  { id: 'Net Banking', label: 'Net Banking', icon: Landmark },
  { id: 'QR Code', label: 'QR Code', icon: QrCode },
  { id: 'Bank Transfer', label: 'Bank Transfer', icon: Wallet },
] as const;

interface DonationReceiptData {
  referenceNumber: string;
  utrNumber: string;
  donorName: string;
  donorPan?: string;
  donorPanMasked?: string;
  donorAddress?: string;
  donorType?: string;
  want80G?: boolean;
  purpose: string;
  amountPaise: number;
  status?: string;
  createdAt?: string | null;
  verifiedAt?: string | null;
  instituteName: string;
  orgRegistrationNumber?: string;
  orgEmail?: string;
  orgPhone?: string;
  orgAddress?: string;
  orgManagerName?: string;
  orgLogoUrl?: string;
}

interface RecentDonorEntry {
  referenceNumber: string;
  donorName: string;
  donorType: string;
  purpose: string;
  amountPaise: number;
  status: string;
  createdAt: string | null;
}

interface RecentDonorsResponse {
  stats: {
    totalDonations: number;
    totalAmountPaise: number;
    verifiedDonations: number;
    verifiedAmountPaise: number;
  };
  donors: RecentDonorEntry[];
}

function amountToIndianWords(amountPaise: number): string {
  const rupees = Math.round(amountPaise / 100);
  if (!Number.isFinite(rupees) || rupees <= 0) return 'Zero Rupees Only';
  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const twoDigits = (n: number): string => {
    if (n < 20) return ones[n] || '';
    const t = Math.floor(n / 10);
    const o = n % 10;
    return `${tens[t]}${o ? ` ${ones[o]}` : ''}`.trim();
  };
  const parts: string[] = [];
  let n = rupees;
  const crore = Math.floor(n / 10_000_000);
  if (crore > 0) {
    parts.push(`${twoDigits(crore)} Crore`);
    n %= 10_000_000;
  }
  const lakh = Math.floor(n / 100_000);
  if (lakh > 0) {
    parts.push(`${twoDigits(lakh)} Lakh`);
    n %= 100_000;
  }
  const thousand = Math.floor(n / 1_000);
  if (thousand > 0) {
    parts.push(`${twoDigits(thousand)} Thousand`);
    n %= 1_000;
  }
  const hundred = Math.floor(n / 100);
  if (hundred > 0) {
    parts.push(`${ones[hundred]} Hundred`);
    n %= 100;
  }
  if (n > 0) {
    parts.push(twoDigits(n));
  }
  return `Rupees ${parts.join(' ')} Only`;
}

function formatReceiptDate(iso?: string | null): string {
  const dt = iso ? new Date(iso) : new Date();
  if (Number.isNaN(dt.getTime())) return new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function loadDonationRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export const NgoDonationForm: React.FC<{
  siteSlug?: string;
  orgName: string;
  logoSrc: string;
  upiId?: string;
  upiPayeeName?: string;
  initialDonateAmount?: string;
  campaignId?: string;
  campaignTitle?: string;
  razorpayConfig?: { enabled: boolean; keyId: string | null };
  onContactClick: () => void;
}> = ({
  siteSlug,
  orgName,
  logoSrc,
  upiId = '8816876007@jio',
  upiPayeeName = 'ELTNOY',
  initialDonateAmount = '1000',
  campaignId,
  campaignTitle,
  razorpayConfig,
  onContactClick,
}) => {
  const initialAmt = initialDonateAmount && Number(initialDonateAmount) >= 10 ? initialDonateAmount : '1000';

  const makeInitialState = () => ({
    donorType: 'Individual' as 'Individual' | 'Organization / CSR' | 'Anonymous Donation',
    fullName: '',
    mobile: '',
    email: '',
    emailOtp: '',
    dob: '',
    panNumber: '',
    aadhaarNumber: '',
    address: '',
    state: '',
    district: '',
    cityBlock: '',
    pinCode: '',
    amountInr: initialAmt,
    isOtherAmount: !PRESET_AMOUNTS.includes(Number(initialAmt)),
    frequency: 'One-Time' as 'One-Time' | 'Monthly',
    causes: ['Education Support'] as string[],
    message: '',
    inMemory: false,
    paymentMethod: 'UPI' as (typeof PAYMENT_METHODS)[number]['id'],
    receiptName: '',
    receiptDelivery: 'Email' as 'Email' | 'SMS/WhatsApp' | 'Both',
    want80G: true,
    confirmInfo: true,
    panFile: '',
    addressProofFile: '',
    utrNumber: '',
  });

  const [form, setForm] = useState(makeInitialState);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedVerifyLink, setCopiedVerifyLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [razorpayBusy, setRazorpayBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<DonationReceiptData | null>(null);

  // 80G Receipt Verification Lookup
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Live Verified Donors Wall
  const [donorsWall, setDonorsWall] = useState<RecentDonorsResponse | null>(null);

  useEffect(() => {
    if (initialDonateAmount && Number(initialDonateAmount) >= 10) {
      setForm((prev) => ({
        ...prev,
        amountInr: initialDonateAmount,
        isOtherAmount: !PRESET_AMOUNTS.includes(Number(initialDonateAmount)),
      }));
    }
  }, [initialDonateAmount]);

  const loadRecentDonors = async (slug: string) => {
    try {
      const res = await fetch(`/api/ngo/${encodeURIComponent(slug)}/donations/recent`);
      if (!res.ok) return;
      const data = (await res.json()) as RecentDonorsResponse;
      if (data && data.stats) setDonorsWall(data);
    } catch {
      // non-fatal
    }
  };

  const lookupReceiptByCode = async (codeToLookup: string) => {
    if (!siteSlug) return;
    const cleaned = codeToLookup.trim().toUpperCase();
    if (cleaned.length < 6) {
      setVerifyError('Enter a valid Receipt Code (e.g. DON-2026-XXXXXX) or UPI UTR.');
      return;
    }
    setVerifyBusy(true);
    setVerifyError(null);
    try {
      const res = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/donations/verify?code=${encodeURIComponent(cleaned)}`);
      const body = (await res.json().catch(() => ({}))) as { receipt?: DonationReceiptData; error?: string };
      if (!res.ok || !body.receipt) {
        throw new Error(body.error || 'No donation receipt found for this code or UTR.');
      }
      setReceipt(body.receipt);
      setVerifyInput(cleaned);
    } catch (caught) {
      setVerifyError(caught instanceof Error ? caught.message : 'Receipt verification failed.');
    } finally {
      setVerifyBusy(false);
    }
  };

  useEffect(() => {
    if (!siteSlug) return;
    void loadRecentDonors(siteSlug);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const verifyCode = params.get('verifyReceipt');
      if (verifyCode && verifyCode.trim().length >= 6) {
        setVerifyInput(verifyCode.trim().toUpperCase());
        void lookupReceiptByCode(verifyCode);
      }
    }
  }, [siteSlug]);

  const activeUpiId = upiId || '8816876007@jio';
  const activePayee = upiPayeeName || 'ELTNOY';
  const parsedAmount = Number(form.amountInr);
  const amountPaise = Number.isFinite(parsedAmount) && parsedAmount >= 10 && parsedAmount <= 500000
    ? Math.round(parsedAmount * 100)
    : 0;

  const upiUri = useMemo(() => {
    if (!activeUpiId || amountPaise <= 0) return '';
    return buildUpiUri({
      upiId: activeUpiId,
      payeeName: activePayee,
      amountPaise,
      note: `Donate ${(siteSlug || orgName).slice(0, 20)}`,
    });
  }, [activeUpiId, activePayee, amountPaise, siteSlug, orgName]);

  const qrSvg = useMemo(() => (upiUri ? generateQrSvgMarkup(upiUri) : ''), [upiUri]);

  const receiptVerifyUrl = useMemo(() => {
    if (!receipt || typeof window === 'undefined') return '';
    const url = new URL(window.location.href);
    url.searchParams.set('verifyReceipt', receipt.referenceNumber);
    return url.toString();
  }, [receipt]);

  const receiptQrSvg = useMemo(
    () => (receiptVerifyUrl ? generateQrSvgMarkup(receiptVerifyUrl) : ''),
    [receiptVerifyUrl],
  );

  const toggleCause = (cause: string) => {
    setForm((prev) => ({
      ...prev,
      causes: prev.causes.includes(cause)
        ? prev.causes.filter((c) => c !== cause)
        : [...prev.causes, cause],
    }));
  };

  const handleCopyUpi = () => {
    void navigator.clipboard?.writeText(activeUpiId);
    setCopiedUpi(true);
    window.setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handleCopyVerifyLink = () => {
    if (!receiptVerifyUrl) return;
    void navigator.clipboard?.writeText(receiptVerifyUrl);
    setCopiedVerifyLink(true);
    window.setTimeout(() => setCopiedVerifyLink(false), 2000);
  };

  const handlePrintReceipt = () => {
    if (!receipt) return;
    const printWin = window.open('', '_blank', 'width=860,height=920');
    if (!printWin) {
      window.print();
      return;
    }
    const panDisplay = receipt.donorPan || receipt.donorPanMasked || 'Not Provided';
    const statusLabel = receipt.status === 'verified' ? 'VERIFIED & CREDITED' : 'RECORDED (PENDING VERIFICATION)';
    const escapedOrg = (receipt.instituteName || orgName).replace(/</g, '&lt;');
    const escapedDonor = receipt.donorName.replace(/</g, '&lt;');
    const escapedPurpose = receipt.purpose.replace(/</g, '&lt;');
    const escapedAddress = (receipt.donorAddress || '').replace(/</g, '&lt;');
    printWin.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>80G Donation Receipt - ${receipt.referenceNumber}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 28px; background: #fff; }
    .card { max-width: 760px; margin: 0 auto; border: 2px solid #0B2545; border-radius: 16px; overflow: hidden; }
    .hdr { background: #0B2545; color: #fff; padding: 20px 24px; display: flex; justify-content: space-between; align-items: center; }
    .hdr h1 { margin: 0; font-size: 20px; }
    .hdr p { margin: 4px 0 0; font-size: 12px; color: #cbd5e1; }
    .badge { background: #16a34a; color: #fff; padding: 6px 12px; border-radius: 999px; font-size: 11px; font-weight: 800; letter-spacing: .04em; }
    .body { padding: 24px; }
    .meta { display: flex; justify-content: space-between; font-size: 12px; border-bottom: 1px dashed #cbd5e1; padding-bottom: 12px; margin-bottom: 16px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 20px; font-size: 13px; }
    .lbl { font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; }
    .val { font-weight: 700; color: #0f172a; margin-top: 2px; }
    .amt { margin: 18px 0; padding: 14px 18px; border: 1.5px solid #16a34a; background: #f0fdf4; border-radius: 12px; display: flex; justify-content: space-between; align-items: center; }
    .amt .num { font-size: 22px; font-weight: 900; color: #065f2a; }
    .amt .words { font-size: 12px; font-weight: 700; color: #14532d; }
    .ftr { margin-top: 20px; padding-top: 16px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; gap: 16px; }
    .qr svg { width: 92px; height: 92px; }
    .note { font-size: 11px; color: #475569; line-height: 1.5; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="hdr">
      <div>
        <h1>${escapedOrg}</h1>
        <p>${receipt.orgRegistrationNumber ? `Reg. No: ${receipt.orgRegistrationNumber} · ` : ''}12A &amp; 80G Tax Exemption Donation Receipt</p>
      </div>
      <span class="badge">${statusLabel}</span>
    </div>
    <div class="body">
      <div class="meta">
        <div><strong>Receipt No:</strong> ${receipt.referenceNumber}</div>
        <div><strong>Date:</strong> ${formatReceiptDate(receipt.createdAt)}</div>
        <div><strong>UTR / Ref:</strong> ${receipt.utrNumber}</div>
      </div>
      <div class="grid">
        <div><div class="lbl">Received With Thanks From</div><div class="val">${escapedDonor}</div></div>
        <div><div class="lbl">Donor Category</div><div class="val">${receipt.donorType || 'Individual'}</div></div>
        <div><div class="lbl">Donor PAN (for Section 80G)</div><div class="val">${panDisplay}</div></div>
        <div><div class="lbl">Purpose / Cause</div><div class="val">${escapedPurpose}</div></div>
        ${escapedAddress ? `<div style="grid-column: span 2;"><div class="lbl">Donor Address</div><div class="val">${escapedAddress}</div></div>` : ''}
      </div>
      <div class="amt">
        <div>
          <div class="lbl">Donation Amount Received</div>
          <div class="words">${amountToIndianWords(receipt.amountPaise)}</div>
        </div>
        <div class="num">${formatInrFromPaise(receipt.amountPaise)}</div>
      </div>
      <div class="ftr">
        <div class="note">
          <strong>Section 80G Declaration:</strong> Donations to this organization are eligible for deduction under Section 80G of the Income Tax Act, 1961 (subject to payment verification). Scan the QR code to verify authenticity online.<br/>
          ${receipt.orgManagerName ? `<strong>Authorized Signatory:</strong> ${receipt.orgManagerName}` : ''}
        </div>
        <div class="qr">${receiptQrSvg}</div>
      </div>
    </div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    printWin.document.close();
  };

  const handleSendOtp = async () => {
    const email = form.email.trim();
    if (!email || !email.includes('@')) {
      setError('Please enter a valid email address before requesting OTP.');
      return;
    }
    setOtpBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ message?: string }>('/api/ngo/volunteer/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          email,
          fullName: form.fullName.trim() || 'Donor',
          instituteUsername: siteSlug || 'growindia',
        }),
      });
      setOtpSent(true);
      setOtpVerified(false);
      setNotice(res.message || `6-digit OTP sent to ${email}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send OTP right now.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    const email = form.email.trim();
    const otpCode = form.emailOtp.trim();
    if (!email || !/^\d{6}$/.test(otpCode)) {
      setError('Please enter your email and the 6-digit OTP.');
      return;
    }
    setOtpBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ verified: boolean; message?: string }>('/api/ngo/volunteer/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email, otpCode }),
      });
      if (res.verified) {
        setOtpVerified(true);
        setNotice(res.message || 'Email OTP verified successfully.');
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'OTP verification failed.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleReset = () => {
    setForm(makeInitialState());
    setOtpSent(false);
    setOtpVerified(false);
    setError(null);
    setNotice(null);
    setReceipt(null);
  };

  const handleRazorpayCheckout = async () => {
    setError(null);
    setNotice(null);
    if (!siteSlug) {
      setError('Online Razorpay donations are enabled on the live published organization website.');
      return;
    }
    if (!razorpayConfig?.enabled) {
      setError('Razorpay online checkout is not enabled for this organization. Please use UPI QR below.');
      return;
    }
    const donorName = (form.receiptName.trim() || form.fullName.trim()).slice(0, 160);
    if (donorName.length < 2) {
      setError('Please enter your Full Name before paying via Razorpay.');
      return;
    }
    if (amountPaise < 1000) {
      setError('Please select or enter a valid donation amount between ₹10 and ₹5,00,000.');
      return;
    }
    if (form.causes.length === 0) {
      setError('Please select at least one Donation Purpose / Cause.');
      return;
    }
    if (!form.confirmInfo) {
      setError('Please confirm that the provided information is correct for receipt generation.');
      return;
    }

    const fullAddress = [form.address, form.cityBlock, form.district, form.state, form.pinCode]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ')
      .slice(0, 320);
    const purposeText = `${form.causes.join(', ')} (${form.frequency} · ${form.donorType})`.slice(0, 120);

    setRazorpayBusy(true);
    try {
      const loaded = await loadDonationRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout SDK. Please check your connection or use UPI QR below.');
      }
      const orderRes = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/donations/razorpay/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donorName,
          mobile: form.mobile.trim(),
          email: form.email.trim(),
          amountInr: parsedAmount,
          purpose: purposeText,
          donorPan: form.panNumber.trim().toUpperCase(),
          donorAddress: fullAddress,
          donorType: form.donorType,
          want80G: form.want80G,
          campaignId: campaignId || '',
        }),
      });
      const orderBody = (await orderRes.json().catch(() => ({}))) as {
        keyId?: string;
        orderId?: string;
        amountPaise?: number;
        currency?: string;
        donationCode?: string;
        instituteName?: string;
        error?: string;
      };
      if (!orderRes.ok || !orderBody.orderId || !orderBody.keyId) {
        throw new Error(orderBody.error || 'Could not initialize Razorpay donation order.');
      }
      const rzp = new window.Razorpay({
        key: orderBody.keyId,
        amount: orderBody.amountPaise,
        currency: orderBody.currency || 'INR',
        name: orderBody.instituteName || orgName,
        description: `${purposeText} (${orderBody.donationCode || 'Donation'})`,
        order_id: orderBody.orderId,
        prefill: {
          name: donorName,
          email: form.email.trim(),
          contact: form.mobile.trim(),
        },
        theme: { color: '#087A35' },
        handler: async (rzpResponse: {
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
        }) => {
          try {
            const verifyRes = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/donations/razorpay/verify`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: rzpResponse.razorpay_order_id || orderBody.orderId,
                paymentId: rzpResponse.razorpay_payment_id || '',
                signature: rzpResponse.razorpay_signature || '',
              }),
            });
            const verifyBody = (await verifyRes.json().catch(() => ({}))) as {
              donation?: DonationReceiptData;
              error?: string;
              message?: string;
            };
            if (!verifyRes.ok || !verifyBody.donation) {
              throw new Error(verifyBody.error || 'Razorpay payment verification failed.');
            }
            setReceipt(verifyBody.donation);
            setNotice(verifyBody.message || 'Donation verified successfully!');
            void loadRecentDonors(siteSlug);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : 'Payment verification failed.');
          } finally {
            setRazorpayBusy(false);
          }
        },
        modal: {
          ondismiss: () => setRazorpayBusy(false),
        },
      });
      rzp.open();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not open Razorpay checkout.');
      setRazorpayBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!siteSlug) {
      setError('Donations are enabled on the live published organization website.');
      return;
    }
    if (amountPaise < 1000) {
      setError('Please select or enter a valid donation amount between ₹10 and ₹5,00,000.');
      return;
    }
    if (form.causes.length === 0) {
      setError('Please select at least one Donation Purpose / Cause.');
      return;
    }
    if (!otpVerified) {
      setError('Please verify your Email OTP before submitting your donation.');
      return;
    }
    const cleanedUtr = form.utrNumber.trim();
    if (!isValidUtr(cleanedUtr)) {
      setError('Please pay via the ELTNOY UPI QR below and enter your valid 6–40 character UPI UTR / Transaction ID.');
      return;
    }
    if (!form.confirmInfo) {
      setError('Please confirm that the provided information is correct for receipt generation.');
      return;
    }

    const fullAddress = [form.address, form.cityBlock, form.district, form.state, form.pinCode]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ')
      .slice(0, 320);

    setBusy(true);
    try {
      const purposeText = `${form.causes.join(', ')} (${form.frequency} · ${form.donorType})`.slice(0, 120);
      const res = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/donate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donorName: (form.receiptName.trim() || form.fullName.trim()).slice(0, 160),
          mobile: form.mobile.trim(),
          email: form.email.trim(),
          amountInr: parsedAmount,
          purpose: purposeText,
          utrNumber: cleanedUtr.toUpperCase(),
          donorPan: form.panNumber.trim().toUpperCase(),
          donorAddress: fullAddress,
          donorType: form.donorType,
          want80G: form.want80G,
          campaignId: campaignId || '',
        }),
      });
      const body = (await res.json()) as {
        donation?: DonationReceiptData;
        error?: string;
      };
      if (!res.ok || !body.donation) {
        throw new Error(body.error || 'Could not record donation. Please verify your details.');
      }
      setReceipt(body.donation);
      void loadRecentDonors(siteSlug);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Donation submission failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="overflow-hidden rounded-3xl border-2 border-sky-100 bg-white shadow-xl">
        {/* Top Header */}
        <div className="border-b border-slate-100 bg-gradient-to-r from-sky-50/70 via-white to-purple-50/60 px-5 py-5 sm:px-8">
          <div className="grid items-center gap-4 md:grid-cols-12">
            <div className="flex items-center gap-3 md:col-span-4">
              <img
                src={logoSrc}
                alt={orgName}
                onError={(e) => {
                  const img = e.currentTarget as HTMLImageElement;
                  if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg';
                }}
                className="h-14 w-14 shrink-0 object-contain"
              />
              <div>
                <p className="text-xl font-black leading-none text-[#0B2545]">{orgName.split(' ').slice(0, 2).join(' ') || 'Grow India'}</p>
                <p className="mt-1 text-[11px] font-bold leading-tight text-slate-700">{orgName}</p>
              </div>
            </div>

            <div className="text-center md:col-span-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#16A34A] to-[#087A35] px-4 py-1 text-xs font-black text-white shadow-sm">
                <Heart className="h-3.5 w-3.5" /> Donate Now
              </span>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight text-[#0B2545] sm:text-3xl">Donation Form</h1>
              <p className="mt-1 text-[11px] font-semibold text-slate-600">
                Instant digital 80G tax-exemption receipt with QR authenticity verification.
              </p>
            </div>

            <div className="flex justify-center md:col-span-3 md:justify-end">
              <div className="flex items-center gap-2.5 rounded-2xl border border-purple-200 bg-purple-50/80 px-3.5 py-2.5 shadow-2xs">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-purple-700 text-xs font-black text-white shadow-xs">
                  80G
                </span>
                <div className="text-left leading-tight">
                  <p className="text-xs font-black text-[#0B2545]">80G Receipt Available</p>
                  <p className="mt-0.5 text-[10px] font-semibold text-slate-600">QR-verified tax exemption PDF</p>
                </div>
              </div>
            </div>
          </div>

          {campaignTitle && (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-purple-200 bg-purple-50/90 px-4 py-2.5 text-xs font-extrabold text-[#3B0764]">
              <span className="flex items-center gap-2">
                <Heart className="h-4 w-4 shrink-0 text-[#7B1FA2]" />
                Supporting Live Campaign: <span className="text-[#5B1677]">{campaignTitle}</span>
              </span>
              <span className="rounded-full bg-purple-200/80 px-2.5 py-0.5 text-[10px] font-black uppercase text-[#3B0764]">Auto-Tracked</span>
            </div>
          )}

          {/* Verify & Download Existing 80G Receipt Bar */}
          {siteSlug && (
            <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-indigo-200/80 bg-white/90 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#0B2545]">
                <Award className="h-4 w-4 shrink-0 text-purple-700" />
                <span>Already donated? Verify &amp; Download your 80G Receipt:</span>
              </div>
              <div className="flex flex-1 items-center gap-2 sm:max-w-md">
                <input
                  value={verifyInput}
                  onChange={(e) => {
                    setVerifyInput(e.target.value.toUpperCase());
                    setVerifyError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void lookupReceiptByCode(verifyInput);
                    }
                  }}
                  placeholder="Enter Receipt Code (DON-...) or UPI UTR"
                  className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-xs font-bold focus:border-purple-600 focus:outline-hidden"
                />
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => void lookupReceiptByCode(verifyInput)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B2545] px-3.5 py-1.5 text-xs font-black text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  <Search className="h-3.5 w-3.5" /> {verifyBusy ? 'Checking…' : 'Verify'}
                </button>
              </div>
            </div>
          )}
          {verifyError && (
            <p className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700">
              {verifyError}
            </p>
          )}
        </div>

        {receipt ? (
          <div className="p-5 sm:p-8">
            {/* Printable Official 80G Tax Exemption Receipt Card */}
            <div className="overflow-hidden rounded-2xl border-2 border-[#0B2545] bg-white shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-[#0B2545] via-[#133868] to-[#1D4ED8] px-6 py-4 text-white">
                <div className="flex items-center gap-3">
                  <img
                    src={receipt.orgLogoUrl || logoSrc}
                    alt={receipt.instituteName}
                    className="h-12 w-12 rounded-xl bg-white p-1 object-contain"
                  />
                  <div>
                    <p className="text-lg font-black leading-tight">{receipt.instituteName}</p>
                    <p className="text-[11px] font-semibold text-sky-200">
                      Official Donation &amp; Section 80G Tax Exemption Receipt
                      {receipt.orgRegistrationNumber ? ` · Reg. No: ${receipt.orgRegistrationNumber}` : ''}
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-black ${
                    receipt.status === 'verified'
                      ? 'bg-emerald-500 text-white'
                      : 'bg-amber-400 text-[#0B2545]'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {receipt.status === 'verified' ? 'Verified & Credited' : 'Recorded · Pending Verification'}
                </span>
              </div>

              <div className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-slate-300 pb-3 text-xs font-bold text-slate-700">
                  <span>Receipt No: <strong className="font-mono text-[#1D4ED8]">{receipt.referenceNumber}</strong></span>
                  <span>Date: <strong className="text-[#0B2545]">{formatReceiptDate(receipt.createdAt)}</strong></span>
                  <span>UPI UTR: <strong className="font-mono text-[#0B2545]">{receipt.utrNumber}</strong></span>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Received With Thanks From</p>
                    <p className="mt-0.5 text-sm font-black text-[#0B2545]">{receipt.donorName}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Donor Category</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-800">{receipt.donorType || 'Individual'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Donor PAN (Section 80G)</p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-slate-800">
                      {receipt.donorPan || receipt.donorPanMasked || 'Not Provided'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Donation Purpose / Cause</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-800">{receipt.purpose}</p>
                  </div>
                  {receipt.donorAddress && (
                    <div className="sm:col-span-2">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Donor Address</p>
                      <p className="mt-0.5 text-xs font-semibold text-slate-700">{receipt.donorAddress}</p>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 px-5 py-4">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">Amount Received</p>
                    <p className="mt-0.5 text-xs font-bold text-emerald-950">{amountToIndianWords(receipt.amountPaise)}</p>
                  </div>
                  <p className="text-2xl font-black text-[#065F2A]">{formatInrFromPaise(receipt.amountPaise)}</p>
                </div>

                <div className="mt-5 flex flex-col items-center justify-between gap-4 border-t border-slate-200 pt-4 sm:flex-row">
                  <div className="space-y-1 text-xs text-slate-600">
                    <div className="flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black text-purple-800">12A Registered</span>
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-800">80G Tax Exempt</span>
                      <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-black text-sky-800">QR Verifiable</span>
                    </div>
                    <p className="leading-relaxed">
                      Scan the QR code to verify this receipt live on the organization portal.
                      {receipt.orgManagerName ? ` Authorized Signatory: ${receipt.orgManagerName}.` : ''}
                    </p>
                  </div>
                  {receiptQrSvg && (
                    <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 text-center">
                      <div className="[&>svg]:h-24 [&>svg]:w-24" dangerouslySetInnerHTML={{ __html: receiptQrSvg }} />
                      <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-slate-500">Scan to Verify</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handlePrintReceipt}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-6 py-2.5 text-xs font-black text-white shadow-md hover:brightness-110"
              >
                <Printer className="h-4 w-4" /> Print / Download 80G PDF
              </button>
              <button
                type="button"
                onClick={handleCopyVerifyLink}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border-2 border-purple-600 bg-white px-5 py-2 text-xs font-black text-purple-700 hover:bg-purple-50"
              >
                {copiedVerifyLink ? <Check className="h-4 w-4 text-emerald-600" /> : <Share2 className="h-4 w-4" />}
                {copiedVerifyLink ? 'Verification Link Copied!' : 'Copy Verification Link'}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-6 py-2.5 text-xs font-black text-white shadow-md"
              >
                <Heart className="h-4 w-4" /> Make Another Donation
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5 p-5 sm:p-7">
            {notice && (
              <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
                {notice}
              </div>
            )}
            {error && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
                {error}
              </div>
            )}

            {/* 1. Donor Type */}
            <section className="rounded-2xl border border-sky-200 bg-white p-4 shadow-2xs">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="inline-flex w-fit items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[11px] font-black text-[#0B2545]">1</span>
                  <span>Donor Type</span>
                </div>
                <div className="grid flex-1 gap-2.5 sm:grid-cols-3">
                  {([
                    { value: 'Individual' as const, icon: User },
                    { value: 'Organization / CSR' as const, icon: Building2 },
                    { value: 'Anonymous Donation' as const, icon: ShieldCheck },
                  ]).map((opt) => {
                    const OIcon = opt.icon;
                    const active = form.donorType === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                          active ? 'border-[#087A35] bg-emerald-50 text-[#065F2A] shadow-2xs' : 'border-slate-200 bg-slate-50/40 text-[#0B2545] hover:border-sky-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="donor-type"
                          checked={active}
                          onChange={() => setForm((f) => ({ ...f, donorType: opt.value }))}
                          className="h-4 w-4 accent-[#087A35]"
                        />
                        <OIcon className="h-4 w-4 text-[#087A35]" />
                        <span>{opt.value}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 2. Donor Details */}
            <section className="rounded-2xl border border-sky-200 bg-white p-4 shadow-2xs sm:p-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[11px] font-black text-[#0B2545]">2</span>
                <span>Donor Details</span>
              </div>

              <div className="mt-4 grid gap-3.5 sm:grid-cols-12">
                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                  Full Name <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                    <input
                      required
                      value={form.fullName}
                      onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value, receiptName: f.receiptName || e.target.value }))}
                      placeholder="Enter your full name"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                  Mobile Number <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <Phone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                    <input
                      required
                      type="tel"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      value={form.mobile}
                      onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                      placeholder="Enter 10-digit mobile number"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                  Email Address <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(e) => { setForm((f) => ({ ...f, email: e.target.value })); setOtpVerified(false); }}
                      placeholder="Enter your email address"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                    />
                  </div>
                </label>

                {/* Email OTP + Send OTP + Verify */}
                <div className="text-xs font-extrabold text-[#0B2545] sm:col-span-5">
                  <label htmlFor="donate-otp">Email OTP <span className="text-rose-600">*</span></label>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      id="donate-otp"
                      value={form.emailOtp}
                      onChange={(e) => setForm((f) => ({ ...f, emailOtp: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                      placeholder="Enter OTP"
                      className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                    />
                    <button
                      type="button"
                      disabled={otpBusy}
                      onClick={() => void handleSendOtp()}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F59E0B] px-3 py-2 text-xs font-black text-white shadow-2xs hover:brightness-105 disabled:opacity-60"
                    >
                      <Send className="h-3.5 w-3.5" /> {otpSent ? 'Resend' : 'Send OTP'}
                    </button>
                    <button
                      type="button"
                      disabled={otpBusy || otpVerified}
                      onClick={() => void handleVerifyOtp()}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-xs font-black text-white shadow-2xs disabled:opacity-75 ${otpVerified ? 'bg-[#087A35]' : 'bg-gradient-to-r from-[#581C87] to-[#7E22CE] hover:brightness-110'}`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> {otpVerified ? 'Verified' : 'Verify'}
                    </button>
                  </div>
                </div>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-3">
                  Date of Birth <span className="font-normal text-slate-400">(optional)</span>
                  <div className="relative mt-1">
                    <Calendar className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                    <input
                      type="date"
                      value={form.dob}
                      onChange={(e) => setForm((f) => ({ ...f, dob: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                  PAN Number <span className="text-rose-600">*</span> <span className="font-normal text-slate-400">(for 80G receipt)</span>
                  <input
                    required
                    maxLength={10}
                    value={form.panNumber}
                    onChange={(e) => setForm((f) => ({ ...f, panNumber: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) }))}
                    placeholder="Enter PAN (e.g., ABCDE1234F)"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal uppercase focus:border-[#1D4ED8] focus:outline-hidden"
                  />
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                  Aadhaar Number <span className="font-normal text-slate-400">(optional)</span>
                  <input
                    maxLength={12}
                    value={form.aadhaarNumber}
                    onChange={(e) => setForm((f) => ({ ...f, aadhaarNumber: e.target.value.replace(/\D/g, '').slice(0, 12) }))}
                    placeholder="Enter 12-digit Aadhaar number"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  />
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-8">
                  Address <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                    <input
                      required
                      value={form.address}
                      onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                      placeholder="Enter complete address (House No., Street, Area, etc.)"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-3">
                  State <span className="text-rose-600">*</span>
                  <select
                    required
                    value={form.state}
                    onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  >
                    <option value="">Select State</option>
                    {INDIAN_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-3">
                  District <span className="text-rose-600">*</span>
                  <input
                    required
                    value={form.district}
                    onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
                    placeholder="Enter District"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  />
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-3">
                  City / Block / Tehsil <span className="text-rose-600">*</span>
                  <input
                    required
                    value={form.cityBlock}
                    onChange={(e) => setForm((f) => ({ ...f, cityBlock: e.target.value }))}
                    placeholder="Enter City / Block / Tehsil"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  />
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-3">
                  PIN Code <span className="text-rose-600">*</span>
                  <input
                    required
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={form.pinCode}
                    onChange={(e) => setForm((f) => ({ ...f, pinCode: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                    placeholder="Enter 6-digit PIN code"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  />
                </label>
              </div>
            </section>

            {/* 3. Donation Details */}
            <section className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-2xs sm:p-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-4 py-1.5 text-xs font-black text-white shadow-xs">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[11px] font-black text-[#087A35]">3</span>
                <span>Donation Details</span>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-12">
                <div className="md:col-span-5">
                  <p className="text-xs font-extrabold text-[#0B2545]">Donation Amount <span className="text-rose-600">*</span></p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {PRESET_AMOUNTS.map((amt) => {
                      const selected = !form.isOtherAmount && Number(form.amountInr) === amt;
                      return (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, amountInr: String(amt), isOtherAmount: false }))}
                          className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-black transition ${
                            selected
                              ? 'border-[#087A35] bg-[#087A35] text-white shadow-xs'
                              : 'border-slate-300 bg-white text-[#0B2545] hover:border-[#087A35]'
                          }`}
                        >
                          ₹{amt}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, isOtherAmount: true }))}
                      className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-black transition ${
                        form.isOtherAmount
                          ? 'border-[#087A35] bg-[#087A35] text-white shadow-xs'
                          : 'border-slate-300 bg-white text-[#0B2545] hover:border-[#087A35]'
                      }`}
                    >
                      Other
                    </button>
                  </div>
                </div>

                <label className="text-xs font-extrabold text-[#0B2545] md:col-span-4">
                  Custom Amount (₹) <span className="text-rose-600">*</span>
                  <input
                    required
                    type="number"
                    min={10}
                    max={500000}
                    value={form.amountInr}
                    onChange={(e) => setForm((f) => ({
                      ...f,
                      amountInr: e.target.value,
                      isOtherAmount: !PRESET_AMOUNTS.includes(Number(e.target.value)),
                    }))}
                    placeholder="₹ Enter amount"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold focus:border-[#087A35] focus:outline-hidden"
                  />
                </label>

                <div className="md:col-span-3">
                  <p className="text-xs font-extrabold text-[#0B2545]">Donation Frequency</p>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {(['One-Time', 'Monthly'] as const).map((freq) => (
                      <label
                        key={freq}
                        className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-extrabold ${
                          form.frequency === freq ? 'border-[#087A35] bg-emerald-50 text-[#065F2A]' : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name="donation-freq"
                          checked={form.frequency === freq}
                          onChange={() => setForm((f) => ({ ...f, frequency: freq }))}
                          className="h-3.5 w-3.5 accent-[#087A35]"
                        />
                        <span>{freq}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Donation Purpose / Cause (10 Cards) */}
              <div className="mt-4">
                <p className="text-xs font-extrabold text-[#0B2545]">Donation Purpose / Cause <span className="text-rose-600">*</span></p>
                <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                  {DONATION_CAUSES.map((cause) => {
                    const CIcon = cause.icon;
                    const checked = form.causes.includes(cause.label);
                    return (
                      <label
                        key={cause.label}
                        className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition ${
                          checked ? 'border-[#087A35] ring-1 ring-[#087A35]/40 shadow-2xs ' + cause.cls : 'border-slate-200 bg-slate-50/40 text-[#0B2545] hover:border-emerald-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCause(cause.label)}
                          className="h-4 w-4 shrink-0 accent-[#087A35]"
                        />
                        <CIcon className={`h-4 w-4 shrink-0 ${cause.iconCls}`} />
                        <span className="leading-tight text-[#0B2545]">{cause.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 grid items-center gap-4 md:grid-cols-12">
                <label className="text-xs font-extrabold text-[#0B2545] md:col-span-8">
                  Message / Dedication <span className="font-normal text-slate-400">(optional)</span>
                  <input
                    value={form.message}
                    onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                    placeholder='Share a short message or dedication (e.g., "In support of education for underprivileged children")'
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-[#087A35] focus:outline-hidden"
                  />
                </label>

                <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-xs font-extrabold text-[#0B2545] md:col-span-4">
                  <input
                    type="checkbox"
                    checked={form.inMemory}
                    onChange={(e) => setForm((f) => ({ ...f, inMemory: e.target.checked }))}
                    className="h-4 w-4 accent-purple-700"
                  />
                  <Heart className="h-4 w-4 text-purple-600" />
                  <span>Donate in Memory / Honor of Someone</span>
                </label>
              </div>
            </section>

            {/* 4. Payment & Receipt Details + Inline ELTNOY UPI QR */}
            <section className="rounded-2xl border border-orange-200 bg-white p-4 shadow-2xs sm:p-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#EA580C] to-[#F59E0B] px-4 py-1.5 text-xs font-black text-white shadow-xs">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[11px] font-black text-[#EA580C]">4</span>
                <span>Payment &amp; Receipt Details</span>
              </div>

              <div className="mt-4">
                <p className="text-xs font-extrabold text-[#0B2545]">Preferred Payment Method</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {PAYMENT_METHODS.map((pm) => {
                    const PIcon = pm.icon;
                    const active = form.paymentMethod === pm.id;
                    return (
                      <label
                        key={pm.id}
                        className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-extrabold transition ${
                          active ? 'border-[#087A35] bg-emerald-50 text-[#065F2A]' : 'border-slate-200 bg-white text-[#0B2545] hover:border-orange-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="pay-method"
                          checked={active}
                          onChange={() => setForm((f) => ({ ...f, paymentMethod: pm.id }))}
                          className="h-3.5 w-3.5 accent-[#087A35]"
                        />
                        <PIcon className="h-4 w-4 text-[#1D4ED8]" />
                        <span>{pm.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Instant Razorpay Online Checkout (Grow India Only) */}
              {razorpayConfig?.enabled && (
                <div className="mt-4 flex flex-col items-start justify-between gap-4 rounded-2xl border-2 border-[#087A35] bg-gradient-to-r from-emerald-50 via-white to-sky-50 p-4 shadow-xs sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-[#087A35] px-3 py-0.5 text-[10px] font-black uppercase tracking-wide text-white">
                      <ShieldCheck className="h-3.5 w-3.5" /> Instant Razorpay Checkout · Auto-Verified 80G
                    </div>
                    <p className="text-sm font-black text-[#0B2545]">
                      Pay {amountPaise > 0 ? formatInrFromPaise(amountPaise) : 'Online'} via UPI, Debit/Credit Card, Net Banking or Wallet
                    </p>
                    <p className="text-xs font-semibold text-slate-600">
                      No manual UTR entry needed — your 80G tax-exemption receipt is verified and generated immediately.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={razorpayBusy || amountPaise < 1000}
                    onClick={() => void handleRazorpayCheckout()}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35] px-6 py-3 text-sm font-black text-white shadow-md transition hover:-translate-y-0.5 hover:brightness-110 disabled:opacity-60"
                  >
                    <CreditCard className="h-4 w-4" />
                    <span>{razorpayBusy ? 'Opening Razorpay…' : `Pay ${amountPaise > 0 ? formatInrFromPaise(amountPaise) : ''} with Razorpay`}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Inline ELTNOY UPI QR + UTR */}
              <div className="mt-4 grid items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 md:grid-cols-12">
                <div className="flex flex-col items-center rounded-xl border border-emerald-200 bg-white p-3 text-center md:col-span-5">
                  <div className="flex items-center gap-2">
                    <img src="/assets/eltnoy-logo.png" alt="ELTNOY" className="h-5 w-auto object-contain" />
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-black text-[#087A35]">
                      {amountPaise > 0 ? formatInrFromPaise(amountPaise) : 'Enter Amount'}
                    </span>
                  </div>
                  {qrSvg && (
                    <div className="mt-2 rounded-lg border border-slate-200 bg-white p-1.5 [&>svg]:h-36 [&>svg]:w-36" dangerouslySetInnerHTML={{ __html: qrSvg }} />
                  )}
                  <div className="mt-2 flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                    <span className="truncate font-mono text-xs font-black text-[#0B2545]">{activeUpiId}</span>
                    <button type="button" onClick={handleCopyUpi} className="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold text-[#1D4ED8]">
                      {copiedUpi ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} {copiedUpi ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  {upiUri && (
                    <a href={upiUri} className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B2545] px-3 py-1.5 text-xs font-black text-white">
                      <ExternalLink className="h-3.5 w-3.5" /> Pay via UPI App
                    </a>
                  )}
                </div>

                <div className="space-y-3 md:col-span-7">
                  <label className="block text-xs font-extrabold text-[#0B2545]">
                    UPI UTR / Transaction Reference Number <span className="text-rose-600">*</span>
                    <input
                      required
                      value={form.utrNumber}
                      onChange={(e) => setForm((f) => ({ ...f, utrNumber: e.target.value.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase().slice(0, 40) }))}
                      placeholder="Enter 12-digit UPI UTR after paying (e.g. 432198765432)"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-bold tracking-wider focus:border-[#087A35] focus:outline-hidden"
                    />
                  </label>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs font-extrabold text-[#0B2545]">
                      Name to be printed on 80G receipt <span className="text-rose-600">*</span>
                      <input
                        required
                        value={form.receiptName}
                        onChange={(e) => setForm((f) => ({ ...f, receiptName: e.target.value }))}
                        placeholder="Enter name as per PAN (for 80G receipt)"
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-normal focus:border-[#087A35] focus:outline-hidden"
                      />
                    </label>

                    <div>
                      <p className="text-xs font-extrabold text-[#0B2545]">Receipt Delivery</p>
                      <div className="mt-1 grid grid-cols-3 gap-1.5">
                        {(['Email', 'SMS/WhatsApp', 'Both'] as const).map((del) => (
                          <label
                            key={del}
                            className={`flex cursor-pointer items-center justify-center gap-1 rounded-lg border px-1.5 py-2 text-[10px] font-extrabold ${
                              form.receiptDelivery === del ? 'border-[#087A35] bg-emerald-100 text-[#065F2A]' : 'border-slate-200 bg-white text-slate-700'
                            }`}
                          >
                            <input
                              type="radio"
                              name="receipt-del"
                              checked={form.receiptDelivery === del}
                              onChange={() => setForm((f) => ({ ...f, receiptDelivery: del }))}
                              className="h-3 w-3 accent-[#087A35]"
                            />
                            <span className="truncate">{del}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3.5 grid gap-2 rounded-xl bg-emerald-50/70 px-3.5 py-2.5 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#0B2545]">
                  <input type="checkbox" checked={form.want80G} onChange={(e) => setForm((f) => ({ ...f, want80G: e.target.checked }))} className="h-4 w-4 accent-[#087A35]" />
                  <span>I want to receive 80G tax exemption receipt</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#0B2545]">
                  <input type="checkbox" checked={form.confirmInfo} onChange={(e) => setForm((f) => ({ ...f, confirmInfo: e.target.checked }))} className="h-4 w-4 accent-[#087A35]" />
                  <span>I confirm the information provided is correct for receipt generation</span>
                </label>
              </div>
            </section>

            {/* 5. Document / Identification (Optional) + 6. Important Note */}
            <div className="grid gap-4 md:grid-cols-12">
              <section className="rounded-2xl border border-purple-200 bg-white p-4 shadow-2xs md:col-span-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-4 py-1.5 text-xs font-black text-white shadow-xs">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[11px] font-black text-[#581C87]">5</span>
                  <span>Document / Identification (Optional)</span>
                </div>
                <div className="mt-3.5 grid grid-cols-2 gap-3">
                  {([
                    { key: 'panFile' as const, label: 'Upload PAN Card' },
                    { key: 'addressProofFile' as const, label: 'Upload Address Proof' },
                  ]).map((doc) => (
                    <label key={doc.key} className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-purple-300 bg-purple-50/30 p-3 text-center hover:border-purple-500">
                      <FileText className="h-5 w-5 text-[#581C87]" />
                      <span className="mt-1.5 text-xs font-black text-[#0B2545]">{doc.label}</span>
                      <span className="text-[10px] text-slate-500">(optional)</span>
                      <span className="mt-2 inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1 text-[11px] font-extrabold text-[#581C87] shadow-2xs">
                        <Upload className="h-3 w-3" /> Choose File
                      </span>
                      {form[doc.key] && <p className="mt-1 max-w-full truncate text-[10px] font-bold text-[#087A35]">✓ {form[doc.key]}</p>}
                      <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => setForm((f) => ({ ...f, [doc.key]: e.target.files?.[0]?.name ?? '' }))} />
                    </label>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-sky-200 bg-sky-50/40 p-4 shadow-2xs md:col-span-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[11px] font-black text-[#0B2545]">6</span>
                  <span>Important Note</span>
                </div>
                <ul className="mt-3.5 space-y-2 text-xs font-semibold text-slate-700">
                  <li className="flex items-start gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#1D4ED8]" />80G receipt is generated instantly with QR verification and confirmed upon UTR audit.</li>
                  <li className="flex items-start gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#1D4ED8]" />Please ensure PAN, Name and Email/Mobile are entered correctly.</li>
                  <li className="flex items-start gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#1D4ED8]" />You can re-verify and print your 80G PDF anytime using your Receipt Code or UTR above.</li>
                  <li className="flex items-start gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#1D4ED8]" />Fields marked <span className="text-rose-600">*</span> are mandatory.</li>
                </ul>
              </section>
            </div>

            {/* Bottom Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center gap-3">
                {razorpayConfig?.enabled && (
                  <button
                    type="button"
                    disabled={razorpayBusy || amountPaise < 1000}
                    onClick={() => void handleRazorpayCheckout()}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-7 py-3 text-sm font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-110 disabled:opacity-60"
                  >
                    <CreditCard className="h-4 w-4" />
                    <span>{razorpayBusy ? 'Opening Razorpay…' : 'Pay Instantly via Razorpay'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-7 py-3 text-sm font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-60"
                >
                  <Heart className="h-4 w-4" />
                  <span>{busy ? 'Submitting Donation…' : razorpayConfig?.enabled ? 'Submit Manual UPI Donation' : 'Proceed to Donate'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border-2 border-[#581C87] bg-white px-5 py-2.5 text-sm font-black text-[#581C87] transition hover:bg-purple-50"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Reset Form</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onContactClick}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-extrabold text-[#1D4ED8] hover:underline"
              >
                <Headphones className="h-4 w-4 text-[#0B2545]" />
                <span>Need help? Contact Donation Support</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Live Verified Donors & Transparency Wall */}
      {donorsWall && donorsWall.donors.length > 0 && (
        <section className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-md sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-0.5 text-[11px] font-black text-[#065F2A]">
                <ShieldCheck className="h-3.5 w-3.5" /> Live Transparency Ledger
              </span>
              <h2 className="mt-1 text-lg font-black text-[#0B2545]">Recent Verified Supporters</h2>
            </div>
            <div className="flex flex-wrap gap-3 text-right">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2">
                <p className="text-[10px] font-bold uppercase text-emerald-800">Total Recorded</p>
                <p className="text-sm font-black text-[#065F2A]">{formatInrFromPaise(donorsWall.stats.totalAmountPaise)}</p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2">
                <p className="text-[10px] font-bold uppercase text-sky-800">Supporters</p>
                <p className="text-sm font-black text-[#0B2545]">{donorsWall.stats.totalDonations}</p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {donorsWall.donors.slice(0, 8).map((donor) => (
              <div
                key={donor.referenceNumber}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-black text-[#0B2545]">{donor.donorName}</p>
                    <p className="mt-0.5 truncate text-[10px] font-semibold text-slate-500">{donor.purpose}</p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-emerald-100 px-2 py-0.5 text-xs font-black text-[#065F2A]">
                    {formatInrFromPaise(donor.amountPaise)}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[10px] font-bold text-slate-500">
                  <span>{formatReceiptDate(donor.createdAt)}</span>
                  <span className={donor.status === 'verified' ? 'text-emerald-700' : 'text-amber-700'}>
                    {donor.status === 'verified' ? '✓ Verified' : 'Recorded'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

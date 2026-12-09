import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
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
  MessageCircle,
  Phone,
  QrCode,
  RefreshCw,
  Send,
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

export const NgoDonationForm: React.FC<{
  siteSlug?: string;
  orgName: string;
  logoSrc: string;
  upiId?: string;
  upiPayeeName?: string;
  initialDonateAmount?: string;
  onContactClick: () => void;
}> = ({
  siteSlug,
  orgName,
  logoSrc,
  upiId = '8816876007@jio',
  upiPayeeName = 'ELTNOY',
  initialDonateAmount = '1000',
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    referenceNumber: string;
    utrNumber: string;
    donorName: string;
    purpose: string;
    amountPaise: number;
    instituteName: string;
  } | null>(null);

  useEffect(() => {
    if (initialDonateAmount && Number(initialDonateAmount) >= 10) {
      setForm((prev) => ({
        ...prev,
        amountInr: initialDonateAmount,
        isOtherAmount: !PRESET_AMOUNTS.includes(Number(initialDonateAmount)),
      }));
    }
  }, [initialDonateAmount]);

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
        }),
      });
      const body = (await res.json()) as {
        donation?: {
          referenceNumber: string;
          utrNumber: string;
          donorName: string;
          purpose: string;
          amountPaise: number;
          instituteName: string;
        };
        error?: string;
      };
      if (!res.ok || !body.donation) {
        throw new Error(body.error || 'Could not record donation. Please verify your details.');
      }
      setReceipt(body.donation);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Donation submission failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-5xl overflow-hidden rounded-3xl border-2 border-sky-100 bg-white shadow-xl">
      {/* Top Header matching Donation Form Image */}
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
              <p className="text-xl font-black leading-none text-[#0B2545]">Grow India</p>
              <p className="mt-1 text-[11px] font-bold leading-tight text-slate-700">Education and Social Welfare Foundation</p>
            </div>
          </div>

          <div className="text-center md:col-span-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#16A34A] to-[#087A35] px-4 py-1 text-xs font-black text-white shadow-sm">
              <Heart className="h-3.5 w-3.5" /> Donate Now
            </span>
            <h1 className="mt-1.5 text-2xl font-black tracking-tight text-[#0B2545] sm:text-3xl">Donation Form</h1>
            <p className="mt-1 text-[11px] font-semibold text-slate-600">
              After successful donation, 80G receipt will be sent to your registered email/mobile.
            </p>
          </div>

          <div className="flex justify-center md:col-span-3 md:justify-end">
            <div className="flex items-center gap-2.5 rounded-2xl border border-purple-200 bg-purple-50/80 px-3.5 py-2.5 shadow-2xs">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-purple-700 text-xs font-black text-white shadow-xs">
                80G
              </span>
              <div className="text-left leading-tight">
                <p className="text-xs font-black text-[#0B2545]">80G Receipt Available</p>
                <p className="mt-0.5 text-[10px] font-semibold text-slate-600">Auto-generated after payment confirmation</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {receipt ? (
        <div className="p-8 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-[#087A35]">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h2 className="mt-4 text-2xl font-black text-[#0B2545]">Thank You for Your Generous Donation!</h2>
          <p className="mt-2 text-sm font-semibold text-slate-600">
            Donation Ref: <strong className="font-mono text-[#1D4ED8]">{receipt.referenceNumber}</strong> · Amount:{' '}
            <strong className="text-[#087A35]">{formatInrFromPaise(receipt.amountPaise)}</strong> · UTR:{' '}
            <strong className="font-mono text-[#0B2545]">{receipt.utrNumber}</strong>
          </p>
          <p className="mx-auto mt-3 max-w-lg rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs font-semibold text-emerald-950">
            Your donation has been recorded for <strong>{receipt.instituteName}</strong> ({receipt.purpose}). Your 80G tax exemption receipt will be issued after payment confirmation.
          </p>
          <button
            type="button"
            onClick={handleReset}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-6 py-2.5 text-sm font-black text-white shadow-md"
          >
            Make Another Donation
          </button>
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
                <li className="flex items-start gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#1D4ED8]" />80G receipt will be generated after successful payment and verification.</li>
                <li className="flex items-start gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#1D4ED8]" />Please ensure PAN, Name and Email/Mobile are entered correctly.</li>
                <li className="flex items-start gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#1D4ED8]" />Receipt will be shared digitally.</li>
                <li className="flex items-start gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#1D4ED8]" />Fields marked <span className="text-rose-600">*</span> are mandatory.</li>
              </ul>
            </section>
          </div>

          {/* Bottom Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-7 py-3 text-sm font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-60"
              >
                <Heart className="h-4 w-4" />
                <span>{busy ? 'Submitting Donation…' : 'Proceed to Donate'}</span>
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
  );
};

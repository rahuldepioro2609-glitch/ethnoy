import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  GraduationCap,
  Heart,
  HeartHandshake,
  Image as ImageIcon,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  Send,
  ShieldCheck,
  Sprout,
  Stethoscope,
  Target,
  Upload,
  User,
  Users,
  Utensils,
  Wallet,
  Wrench,
} from 'lucide-react';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { openNgoRazorpayCheckout, type NgoRazorpayConfig } from '../../utils/razorpayCheckout';
import { buildUpiUri, isValidUtr } from '../../utils/subscription';
import { validateUploadFile } from '../../utils/ngoUploadValidation';
import { useNgoLang } from '../../utils/ngoI18n';

const PARTNERSHIP_FORM_FEE_INR = 5000;
const PARTNERSHIP_FORM_FEE_PAISE = PARTNERSHIP_FORM_FEE_INR * 100;

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim',
  'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const ORGANIZATION_TYPES = [
  'NGO / Social Organization',
  'School / Educational Organisation',
  'College / University',
  'Company / Corporate',
  'CSR Foundation / Trust',
  'Hospital / Healthcare Clinic',
  'Training / Skill Partner',
  'Government / Civic Body',
  'Other',
];

const PARTNERSHIP_WORK_AREAS: Array<{
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconCls: string;
}> = [
  { label: 'Education & Learning', icon: GraduationCap, iconCls: 'text-[#1D4ED8]' },
  { label: 'Health & Medical Camps', icon: Stethoscope, iconCls: 'text-rose-600' },
  { label: 'Women Empowerment', icon: Heart, iconCls: 'text-purple-700' },
  { label: 'Environment & Cleanliness', icon: Sprout, iconCls: 'text-[#087A35]' },
  { label: 'Disaster & Emergency Relief', icon: ShieldCheck, iconCls: 'text-rose-600' },
  { label: 'Scout Program (Youth Service)', icon: Award, iconCls: 'text-[#EA580C]' },
  { label: 'Skill Development & Training', icon: Wrench, iconCls: 'text-[#1D4ED8]' },
  { label: 'Community Outreach', icon: Users, iconCls: 'text-purple-700' },
  { label: 'Food & Nutrition Support', icon: Utensils, iconCls: 'text-[#EA580C]' },
];

export const NgoPartnershipForm: React.FC<{
  siteSlug: string;
  orgName: string;
  logoSrc: string;
  upiId?: string;
  upiPayeeName?: string;
  customFeeInr?: number;
  razorpayConfig?: NgoRazorpayConfig;
  onBack: () => void;
}> = ({
  siteSlug,
  orgName,
  logoSrc,
  upiId = '',
  upiPayeeName = 'Organization',
  customFeeInr,
  razorpayConfig,
  onBack,
}) => {
  const effectiveFeeInr = typeof customFeeInr === 'number' && Number.isFinite(customFeeInr) && customFeeInr >= 0
    ? Math.round(customFeeInr)
    : PARTNERSHIP_FORM_FEE_INR;
  const effectiveFeePaise = effectiveFeeInr * 100;
  const [form, setForm] = useState({
    orgName: '',
    orgType: '',
    regNumber: '',
    regDate: '',
    panNumber: '',
    contactName: '',
    designation: '',
    mobile: '',
    email: '',
    alternateNumber: '',
    whatsappNumber: '',
    address: '',
    state: '',
    district: '',
    blockTehsil: '',
    pinCode: '',
    workAreas: [] as string[],
    proposal: '',
    regCertFile: '',
    panFile: '',
    authLetterFile: '',
    orgLogoFile: '',
    declared: false,
  });

  const lang = useNgoLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [applicationRef, setApplicationRef] = useState<string | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [razorpayBusy, setRazorpayBusy] = useState(false);
  const [razorpayPaymentRef, setRazorpayPaymentRef] = useState<{ referenceNumber: string; orderId?: string; utrNumber: string; status: string } | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [paymentReceipt, setPaymentReceipt] = useState<{
    referenceNumber: string;
    utrNumber: string;
    status: string;
  } | null>(null);

  const activeUpiId = upiId || '';
  const activePayee = upiPayeeName || orgName || 'Organization';

  const paymentUpiUri = useMemo(() => {
    return buildUpiUri({
      upiId: activeUpiId,
      payeeName: activePayee,
      amountPaise: effectiveFeePaise,
      note: `Partner Fee ${(form.orgName.trim() || siteSlug)}`.slice(0, 35),
    });
  }, [form.orgName, siteSlug, activeUpiId, activePayee, effectiveFeePaise]);

  const paymentQrSvg = useMemo(
    () => (paymentUpiUri ? generateQrSvgMarkup(paymentUpiUri) : ''),
    [paymentUpiUri],
  );

  const toggleArea = (area: string) => {
    setForm((prev) => ({
      ...prev,
      workAreas: prev.workAreas.includes(area)
        ? prev.workAreas.filter((a) => a !== area)
        : [...prev.workAreas, area],
    }));
  };

  const handleCopyUpi = () => {
    void navigator.clipboard?.writeText(activeUpiId);
    setCopiedUpi(true);
    window.setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.workAreas.length === 0) {
      setError('Please select at least one partnership work area.');
      return;
    }
    if (form.proposal.trim().length < 50) {
      setError('Please describe your proposed partnership in at least 50 characters.');
      return;
    }
    const cleanedUtr = utrInput.trim();
    if (effectiveFeeInr > 0) {
      if (razorpayConfig?.enabled) {
        if (!razorpayPaymentRef || !cleanedUtr) {
          setError(`Please complete the ₹${effectiveFeeInr.toLocaleString('en-IN')} payment via Razorpay above before submitting.`);
          return;
        }
      } else if (!isValidUtr(cleanedUtr)) {
        setError(`Please pay ₹${effectiveFeeInr.toLocaleString('en-IN')} via UPI and enter your valid 6–40 character UPI UTR / Transaction Reference Number.`);
        return;
      }
    }
    if (!form.declared) {
      setError('Please accept the declaration before submitting.');
      return;
    }
    setBusy(true);
    try {
      const refCode = `GI-PART-${Date.now().toString().slice(-6)}`;
      const summary = [
        `Partnership Application (Ref: ${refCode} | Form Fee: Rs. ${effectiveFeeInr} | ${razorpayPaymentRef ? 'Payment ID' : 'UTR'}: ${cleanedUtr})`,
        `Organization: ${form.orgName.trim()} (${form.orgType})`,
        `Reg No: ${form.regNumber.trim()} | Reg Date: ${form.regDate} | PAN: ${form.panNumber.trim() || 'N/A'}`,
        `Contact: ${form.contactName.trim()} (${form.designation.trim()}) | Mobile: ${form.mobile.trim()} | Alt: ${form.alternateNumber.trim() || 'N/A'} | WhatsApp: ${form.whatsappNumber.trim() || 'N/A'}`,
        `Address: ${form.address.trim()}, ${form.blockTehsil.trim()}, ${form.district.trim()}, ${form.state} - ${form.pinCode.trim()}`,
        `Work Areas: ${form.workAreas.join(', ')}`,
        `Documents: RegCert=${form.regCertFile || 'Pending'}, PAN=${form.panFile || 'N/A'}, AuthLetter=${form.authLetterFile || 'Pending'}, Logo=${form.orgLogoFile || 'Pending'}`,
        `Proposal: ${form.proposal.trim()}`,
      ].join('\n').slice(0, 1990);

      const res = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: `${form.contactName.trim()} (${form.orgName.trim()})`.slice(0, 160),
          email: form.email.trim(),
          mobile: form.mobile.trim(),
          subject: `Partnership Application — ${form.orgName.trim()}`.slice(0, 160),
          message: summary,
          ...(razorpayPaymentRef?.orderId && razorpayPaymentRef?.utrNumber
            ? {
                razorpayOrderId: razorpayPaymentRef.orderId,
                razorpayPaymentId: razorpayPaymentRef.utrNumber,
                expectedFeePaise: effectiveFeePaise,
              }
            : {}),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || 'Could not submit partnership application. Please try again.');
      }

      if (effectiveFeeInr <= 0) {
        setApplicationRef(refCode);
        setPaymentReceipt({ referenceNumber: refCode, utrNumber: 'FREE', status: 'verified' });
      } else if (razorpayPaymentRef && razorpayPaymentRef.utrNumber === cleanedUtr) {
        setApplicationRef(refCode);
        setPaymentReceipt(razorpayPaymentRef);
      } else {
        const payRes = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/donate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            donorName: `${form.orgName.trim()} (${form.contactName.trim()})`.slice(0, 160),
            mobile: form.mobile.trim(),
            email: form.email.trim(),
            amountInr: effectiveFeeInr,
            purpose: `Partnership Application Fee (${refCode})`.slice(0, 120),
            utrNumber: cleanedUtr,
          }),
        });
        const payBody = await payRes.json().catch(() => null);
        if (!payRes.ok) {
          throw new Error(payBody?.error || 'Partnership saved, but payment UTR could not be recorded. Please verify your UTR.');
        }

        setApplicationRef(refCode);
        setPaymentReceipt({
          referenceNumber: payBody?.donation?.referenceNumber || refCode,
          utrNumber: payBody?.donation?.utrNumber || cleanedUtr,
          status: payBody?.donation?.status || 'pending_verification',
        });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Submission failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-extrabold text-[#0B2545] shadow-2xs transition hover:border-[#087A35] hover:text-[#087A35]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Become a Partner</span>
        </button>
      </div>

      <section className="mx-auto max-w-4xl overflow-hidden rounded-3xl border-2 border-sky-100 bg-white shadow-xl">
        {/* Top Header Banner matching Reference Image */}
        <div className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-r from-white via-sky-50/40 to-emerald-50/50 px-5 py-6 sm:px-8">
          <div className="grid items-center gap-4 md:grid-cols-12">
            <div className="flex flex-col items-start md:col-span-8">
              <div className="flex items-center gap-3">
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
                  <p className="text-2xl font-black leading-none tracking-tight text-[#0B2545]">Grow India</p>
                  <p className="mt-1 text-xs font-extrabold text-slate-700">Education and Social Welfare Foundation</p>
                </div>
              </div>

              <div className="mt-4 inline-flex items-center gap-3 rounded-full border-r-8 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0B2545] px-6 py-2.5 text-lg font-black text-white shadow-md sm:text-2xl">
                <HeartHandshake className="h-6 w-6 shrink-0 text-white" />
                <span>
                  Apply for <span className="text-[#FACC15]">Partnership</span>
                </span>
              </div>

              <p className="mt-2.5 text-xs font-extrabold text-[#0B2545] sm:text-sm">
                Collaborate for Education, Health, Skill Development and Community Welfare
              </p>
            </div>

            <div className="hidden overflow-hidden rounded-2xl border-2 border-white shadow-md md:col-span-4 md:block">
              <img
                src="/assets/gallery-plantation.jpg"
                alt="Grow India Partnership"
                className="h-32 w-full object-cover"
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>
        </div>

        {applicationRef && paymentReceipt ? (
          /* CONFIRMATION SCREEN AFTER INLINE PAYMENT + APPLICATION */
          <div className="p-8 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-[#087A35]">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="mt-4 text-2xl font-black text-[#0B2545]">Partnership Application &amp; Payment Submitted!</h2>
            <p className="mt-2 text-sm font-medium text-slate-600">
              Application Ref: <strong className="font-mono text-[#1D4ED8]">{applicationRef}</strong> · Payment Ref:{' '}
              <strong className="font-mono text-[#087A35]">{paymentReceipt.referenceNumber}</strong> · {paymentReceipt.utrNumber.startsWith('pay_') ? 'Payment ID' : 'UTR'}:{' '}
              <strong className="font-mono text-[#0B2545]">{paymentReceipt.utrNumber}</strong>
            </p>
            <div className="mx-auto mt-4 flex max-w-lg items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-left text-xs font-semibold text-emerald-950">
              <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-[#087A35]" />
              <span>
                {paymentReceipt.status === 'verified'
                  ? <>Your ₹{effectiveFeeInr.toLocaleString('en-IN')} payment has been verified via Razorpay. <strong>{form.orgName}</strong> has been recorded for partnership review.</>
                  : <>Your ₹{effectiveFeeInr.toLocaleString('en-IN')} payment has been recorded for verification. Once approved, <strong>{form.orgName}</strong> appears in the institute&apos;s final Partnership List.</>}
              </span>
            </div>
            <button
              type="button"
              onClick={onBack}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-6 py-2.5 text-sm font-black text-white shadow-md"
            >
              <ArrowLeft className="h-4 w-4" /> Return to Become a Partner
            </button>
          </div>
        ) : (
          /* STEP 1: CLEAN APPLY FOR PARTNERSHIP FORM (NO PRICE ON FORM OR SUBMIT BUTTON) */
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6 p-5 sm:p-7">
            {error && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
                {error}
              </div>
            )}

            {/* 1. Organization / Institution Details */}
            <section className="relative rounded-2xl border border-sky-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <Building2 className="h-4 w-4" />
                <span>1. Organization / Organisation Details</span>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-12">
                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                  Organization / Organisation Name <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <Building2 className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#1D4ED8]" />
                    <input
                      required
                      value={form.orgName}
                      onChange={(e) => setForm((f) => ({ ...f, orgName: e.target.value }))}
                      placeholder="Enter organization / organisation name"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                  Type of Organization <span className="text-rose-600">*</span>
                  <select
                    required
                    value={form.orgType}
                    onChange={(e) => setForm((f) => ({ ...f, orgType: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  >
                    <option value="">Select Type (NGO / School / College / Company / CSR / Other)</option>
                    {ORGANIZATION_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-5">
                  Registration Number <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <FileText className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#1D4ED8]" />
                    <input
                      required
                      value={form.regNumber}
                      onChange={(e) => setForm((f) => ({ ...f, regNumber: e.target.value }))}
                      placeholder="Enter registration number"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                  Registration Date <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <Calendar className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#1D4ED8]" />
                    <input
                      required
                      type="date"
                      value={form.regDate}
                      onChange={(e) => setForm((f) => ({ ...f, regDate: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-3">
                  PAN (If Available)
                  <input
                    maxLength={10}
                    value={form.panNumber}
                    onChange={(e) => setForm((f) => ({ ...f, panNumber: e.target.value.toUpperCase() }))}
                    placeholder="Enter PAN number"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal uppercase focus:border-[#1D4ED8] focus:outline-hidden"
                  />
                </label>
              </div>
            </section>

            {/* 2. Contact Person Details */}
            <section className="relative rounded-2xl border border-emerald-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <User className="h-4 w-4" />
                <span>2. Contact Person Details</span>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-3">
                <label className="text-xs font-extrabold text-[#0B2545]">
                  Contact Person Name <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#087A35]" />
                    <input
                      required
                      value={form.contactName}
                      onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))}
                      placeholder="Enter full name"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#087A35] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545]">
                  Designation <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <Briefcase className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#087A35]" />
                    <input
                      required
                      value={form.designation}
                      onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
                      placeholder="Enter designation"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#087A35] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545]">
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
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#087A35] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545]">
                  Email Address <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="Enter email address"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#087A35] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545]">
                  Alternate Number
                  <div className="relative mt-1">
                    <Phone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                    <input
                      type="tel"
                      maxLength={10}
                      value={form.alternateNumber}
                      onChange={(e) => setForm((f) => ({ ...f, alternateNumber: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                      placeholder="Enter alternate number"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#087A35] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545]">
                  WhatsApp Number
                  <div className="relative mt-1">
                    <MessageCircle className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#087A35]" />
                    <input
                      type="tel"
                      maxLength={10}
                      value={form.whatsappNumber}
                      onChange={(e) => setForm((f) => ({ ...f, whatsappNumber: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                      placeholder="Enter WhatsApp number"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#087A35] focus:outline-hidden"
                    />
                  </div>
                </label>
              </div>
            </section>

            {/* 3. Organization Address */}
            <section className="relative rounded-2xl border border-sky-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <MapPin className="h-4 w-4" />
                <span>3. Organization Address</span>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-12">
                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-12">
                  Address (Head Office / Registered Office) <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                    <input
                      required
                      value={form.address}
                      onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                      placeholder="Enter complete address"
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
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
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
                  Block / Tehsil
                  <input
                    value={form.blockTehsil}
                    onChange={(e) => setForm((f) => ({ ...f, blockTehsil: e.target.value }))}
                    placeholder="Enter Block / Tehsil"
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
                    placeholder="Enter PIN Code"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  />
                </label>
              </div>
            </section>

            {/* 4. Partnership Interest & Work Areas */}
            <section className="relative rounded-2xl border border-emerald-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <Target className="h-4 w-4" />
                <span>4. Partnership Interest &amp; Work Areas</span>
              </div>

              <p className="text-xs font-extrabold text-[#0B2545]">
                Select the areas for which you want to partner with Grow India <span className="text-rose-600">*</span>{' '}
                <span className="font-semibold text-slate-500">(You can select multiple options)</span>
              </p>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {PARTNERSHIP_WORK_AREAS.map((area) => {
                  const AIcon = area.icon;
                  const checked = form.workAreas.includes(area.label);
                  return (
                    <label
                      key={area.label}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition ${
                        checked
                          ? 'border-[#087A35] bg-emerald-50/90 text-[#065F2A] shadow-2xs'
                          : 'border-slate-200 bg-slate-50/40 text-[#0B2545] hover:border-emerald-300 hover:bg-emerald-50/30'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleArea(area.label)}
                        className="h-4 w-4 shrink-0 accent-[#087A35]"
                      />
                      <AIcon className={`h-4 w-4 shrink-0 ${area.iconCls}`} />
                      <span className="leading-tight">{area.label}</span>
                    </label>
                  );
                })}
              </div>

              <div className="mt-4">
                <label className="block text-xs font-extrabold text-[#0B2545]">
                  Briefly Describe Your Proposed Partnership / Collaboration <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <textarea
                      required
                      rows={3}
                      maxLength={500}
                      value={form.proposal}
                      onChange={(e) => setForm((f) => ({ ...f, proposal: e.target.value }))}
                      placeholder="Write your proposal, goals and expected outcomes (min. 50 characters)"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-normal focus:border-[#087A35] focus:outline-hidden"
                    />
                    <span className="absolute bottom-2 right-3 text-[11px] font-bold text-slate-400">
                      {form.proposal.length} / 500
                    </span>
                  </div>
                </label>
              </div>
            </section>

            {/* 5. Document Upload */}
            <section className="relative rounded-2xl border border-sky-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <Upload className="h-4 w-4" />
                <span>5. Document Upload (PDF / JPG / PNG – Max 5 MB Each)</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {([
                  { key: 'regCertFile' as const, label: 'Registration Certificate', req: true, icon: FileText, accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp', imageOnly: false },
                  { key: 'panFile' as const, label: 'PAN Card (If Any)', req: false, icon: CreditCard, accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp', imageOnly: false },
                  { key: 'authLetterFile' as const, label: 'Authorization Letter / MoU / Resolution', req: true, icon: BookOpen, accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp', imageOnly: false },
                  { key: 'orgLogoFile' as const, label: 'Organization Logo', req: true, icon: ImageIcon, accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp', imageOnly: true },
                ]).map((doc) => {
                  const DIcon = doc.icon;
                  return (
                    <label
                      key={doc.key}
                      className="flex cursor-pointer flex-col items-center justify-between rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/30 p-3.5 text-center transition hover:border-purple-500 hover:bg-purple-50/30"
                    >
                      <DIcon className="h-7 w-7 text-[#1E3A8A]" />
                      <p className="mt-2 text-xs font-black leading-snug text-[#0B2545]">
                        {doc.label} {doc.req && <span className="text-rose-600">*</span>}
                      </p>
                      <span className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-4 py-1 text-[11px] font-extrabold text-white shadow-2xs">
                        <Upload className="h-3 w-3" />
                        <span>Upload File</span>
                      </span>
                      {form[doc.key] && (
                        <p className="mt-1.5 max-w-full truncate text-[10px] font-bold text-[#087A35]">✓ {form[doc.key]}</p>
                      )}
                      <input
                        type="file"
                        accept={doc.accept}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) {
                            setForm((f) => ({ ...f, [doc.key]: '' }));
                            return;
                          }
                          const check = validateUploadFile(file, {
                            lang,
                            allowedMimeTypes: doc.imageOnly ? ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'] : undefined,
                            allowedExtensions: doc.imageOnly ? ['.jpg', '.jpeg', '.png', '.webp'] : undefined,
                          });
                          if (!check.valid) {
                            setUploadError(check.error || 'Invalid file selected.');
                            setForm((f) => ({ ...f, [doc.key]: '' }));
                            e.target.value = '';
                            return;
                          }
                          setUploadError(null);
                          setForm((f) => ({ ...f, [doc.key]: file.name }));
                        }}
                      />
                    </label>
                  );
                })}
              </div>
              {uploadError && (
                <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700">
                  {uploadError}
                </p>
              )}
            </section>

            {/* 6. Partnership Form Fee Payment */}
            <section className="relative rounded-2xl border-2 border-emerald-200 bg-emerald-50/30 px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                {razorpayConfig?.enabled ? <CreditCard className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
                <span>6. Partnership Form Fee Payment (₹{effectiveFeeInr.toLocaleString('en-IN')}{razorpayConfig?.enabled ? ' · Online Payment' : ' · UPI'})</span>
              </div>

              {razorpayConfig?.enabled && effectiveFeeInr > 0 ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border-2 border-[#087A35] bg-white p-4 shadow-2xs">
                  <div className="space-y-1 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087A35] px-2.5 py-0.5 text-[10px] font-black uppercase text-white">
                      <ShieldCheck className="h-3.5 w-3.5" /> Secure Razorpay Checkout
                    </span>
                    <p className="text-sm font-black text-[#0B2545]">
                      {razorpayPaymentRef
                        ? `✓ Payment Verified — ₹${effectiveFeeInr.toLocaleString('en-IN')} Paid`
                        : `Pay ₹${effectiveFeeInr.toLocaleString('en-IN')} Partnership Form Fee via Razorpay`}
                    </p>
                    <p className="text-xs font-semibold text-slate-600">
                      {razorpayPaymentRef
                        ? <>Payment ID: <strong className="font-mono text-[#087A35]">{razorpayPaymentRef.utrNumber}</strong> — You can now submit your partnership application below.</>
                        : 'Pay via UPI, Debit/Credit Card, Net Banking or Wallet. Payment verifies instantly.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={razorpayBusy || Boolean(razorpayPaymentRef)}
                    onClick={async () => {
                      if (form.orgName.trim().length < 2 || form.contactName.trim().length < 2) {
                        setError('Please enter Organization Name and Contact Person Name before paying via Razorpay.');
                        return;
                      }
                      setError(null);
                      setRazorpayBusy(true);
                      try {
                        const result = await openNgoRazorpayCheckout({
                          siteSlug,
                          orgName,
                          amountInr: effectiveFeeInr,
                          purpose: `Partnership Application Fee (${form.orgName.trim().slice(0, 50)})`,
                          donorName: `${form.orgName.trim()} (${form.contactName.trim()})`,
                          email: form.email.trim(),
                          mobile: form.mobile.trim(),
                        });
                        setUtrInput(result.paymentId);
                        setRazorpayPaymentRef({
                          referenceNumber: result.referenceNumber,
                          orderId: result.orderId,
                          utrNumber: result.paymentId,
                          status: 'verified',
                        });
                      } catch (caught) {
                        setError(caught instanceof Error ? caught.message : 'Razorpay checkout failed.');
                      } finally {
                        setRazorpayBusy(false);
                      }
                    }}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110 disabled:opacity-60"
                  >
                    <CreditCard className="h-4 w-4" />
                    {razorpayBusy ? 'Opening Razorpay…' : razorpayPaymentRef ? 'Paid ✓' : `Pay ₹${effectiveFeeInr.toLocaleString('en-IN')} with Razorpay`}
                  </button>
                </div>
              ) : (
                <div className="grid items-center gap-5 md:grid-cols-12">
                  <div className="flex flex-col items-center rounded-2xl border border-emerald-200 bg-white p-4 text-center shadow-2xs md:col-span-5">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-black text-[#087A35]">₹{effectiveFeeInr.toLocaleString('en-IN')} Form Fee</span>
                    {paymentQrSvg && (
                      <div
                        className="mt-2.5 rounded-xl border border-slate-200 bg-white p-2 [&>svg]:h-40 [&>svg]:w-40"
                        dangerouslySetInnerHTML={{ __html: paymentQrSvg }}
                      />
                    )}
                    <div className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Official UPI ID</p>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-xs font-black text-[#0B2545]">{activeUpiId}</span>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-100 px-2 py-1 text-[10px] font-extrabold text-[#1D4ED8] hover:bg-sky-200"
                        >
                          {copiedUpi ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copiedUpi ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <p className="mt-1 text-[10px] font-semibold text-slate-500">Payee: <strong>{activePayee}</strong> · GPay / PhonePe / Paytm</p>
                    </div>
                    {paymentUpiUri && (
                      <a
                        href={paymentUpiUri}
                        className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B2545] px-3 py-2 text-xs font-black text-white shadow-2xs hover:brightness-110"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Open UPI App to Pay ₹{effectiveFeeInr.toLocaleString('en-IN')}
                      </a>
                    )}
                  </div>

                  <div className="space-y-3.5 md:col-span-7">
                    <div className="rounded-xl border border-emerald-200 bg-white p-3.5 text-xs font-semibold text-emerald-950">
                      <p className="font-black text-[#087A35]">Payment Instructions</p>
                      <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11px] leading-5 text-slate-700">
                        <li>Scan the QR code or pay <strong>₹{effectiveFeeInr.toLocaleString('en-IN')}</strong> to UPI ID <strong className="font-mono text-[#0B2545]">{activeUpiId}</strong>.</li>
                        <li>Enter your 12-digit <strong>UPI UTR / Transaction Reference Number</strong> below before submitting.</li>
                      </ol>
                    </div>
                    <label className="block text-xs font-extrabold text-[#0B2545]">
                      UPI UTR / Transaction Reference Number <span className="text-rose-600">*</span>
                      <input
                        required
                        value={utrInput}
                        onChange={(e) => setUtrInput(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40))}
                        placeholder="Enter 12-digit UPI UTR after paying"
                        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-bold tracking-wider focus:border-[#087A35] focus:outline-hidden"
                      />
                    </label>
                  </div>
                </div>
              )}
            </section>

            {/* 7. Declaration */}
            <section className="relative rounded-2xl border border-emerald-200 bg-white px-4 pb-4 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <ShieldCheck className="h-4 w-4" />
                <span>7. Declaration</span>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 text-xs font-semibold leading-5 text-slate-700">
                <input
                  type="checkbox"
                  checked={form.declared}
                  onChange={(e) => setForm((f) => ({ ...f, declared: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#087A35]"
                />
                <span>
                  I hereby declare that the information provided by me is true and correct to the best of my knowledge.
                  I am authorized to apply for partnership on behalf of the organization mentioned above.{' '}
                  <span className="text-rose-600">*</span>
                </span>
              </label>
            </section>

            {/* Clean Single Green Submit Button (No Price Text) */}
            <div className="flex justify-center pt-1">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full max-w-xl items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-8 py-3.5 text-base font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-60"
              >
                <Send className="h-5 w-5" />
                <span>{busy ? 'Submitting Partnership Application…' : 'Submit Partnership Application'}</span>
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};

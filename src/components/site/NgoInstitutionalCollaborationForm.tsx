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
  ExternalLink,
  FileText,
  GraduationCap,
  Heart,
  HeartHandshake,
  Image as ImageIcon,
  Laptop,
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

const COLLABORATION_FORM_FEE_INR = 1000;
const COLLABORATION_FORM_FEE_PAISE = COLLABORATION_FORM_FEE_INR * 100;

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim',
  'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const INSTITUTION_TYPES = [
  'School',
  'College',
  'University',
  'Training Organisation / ITI',
  'Skill Center',
  'Hospital / Health Organisation',
  'NGO / Trust / Society',
  'Other Organisation',
];

const AFFILIATIONS = [
  'CBSE',
  'ICSE / ISC',
  'State Board',
  'UGC / University',
  'AICTE / NCVT / NSDC',
  'NABH / State Health Dept.',
  'Section 8 / Trust / Society Act',
  'Other',
];

const INSTITUTION_CATEGORIES = ['Government', 'Private', 'Government Aided', 'Autonomous', 'Charitable / Trust'];

const INSTITUTION_SIZES = ['< 250 Students', '250 – 1,000 Students', '1,000 – 3,000 Students', '3,000+ Students'];

const COLLABORATION_NATURES = [
  'MoU (Memorandum of Understanding)',
  'Joint Educational / Skill Program',
  'CSR / Organisational Initiative',
  'Health / Social Awareness Drive',
  'Scholarship & Assessment Partnership',
  'Other',
];

const INSTITUTION_PILLS: Array<{
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  cls: string;
  iconCls: string;
}> = [
  { label: 'Schools', icon: Building2, cls: 'border-sky-200 bg-sky-50/80', iconCls: 'text-[#1D4ED8]' },
  { label: 'Colleges', icon: GraduationCap, cls: 'border-amber-200 bg-amber-50/80', iconCls: 'text-[#1E3A8A]' },
  { label: 'Universities', icon: Award, cls: 'border-purple-200 bg-purple-50/80', iconCls: 'text-[#6B21A8]' },
  { label: 'Training Organisations', icon: Wrench, cls: 'border-emerald-200 bg-emerald-50/80', iconCls: 'text-[#087A35]' },
  { label: 'Skill Centers', icon: BookOpen, cls: 'border-blue-200 bg-blue-50/80', iconCls: 'text-[#0284C7]' },
  { label: 'Hospitals & Health Organisations', icon: Stethoscope, cls: 'border-rose-200 bg-rose-50/80', iconCls: 'text-rose-600' },
  { label: 'NGOs / Trusts', icon: Users, cls: 'border-lime-200 bg-lime-50/80', iconCls: 'text-[#087A35]' },
  { label: 'Other Organisations', icon: HeartHandshake, cls: 'border-orange-200 bg-orange-50/80', iconCls: 'text-[#EA580C]' },
];

const COLLABORATION_AREAS: Array<{
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconCls: string;
}> = [
  { label: 'Educational Programs & Support', icon: GraduationCap, iconCls: 'text-[#1D4ED8]' },
  { label: 'Health & Medical Awareness', icon: Stethoscope, iconCls: 'text-rose-600' },
  { label: 'Women & Girls Empowerment', icon: Heart, iconCls: 'text-purple-700' },
  { label: 'Environment & Cleanliness', icon: Sprout, iconCls: 'text-[#087A35]' },
  { label: 'Community Outreach & Welfare', icon: Users, iconCls: 'text-purple-700' },
  { label: 'Scout Program / Youth Leadership', icon: Award, iconCls: 'text-[#EA580C]' },
  { label: 'Skill Development & Vocational Training', icon: Wrench, iconCls: 'text-[#1D4ED8]' },
  { label: 'Digital Learning & E-Resources', icon: Laptop, iconCls: 'text-[#0284C7]' },
  { label: 'Food & Nutrition Support', icon: Utensils, iconCls: 'text-[#EA580C]' },
];

export const NgoInstitutionalCollaborationForm: React.FC<{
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
  upiId = '8816876007@jio',
  upiPayeeName = 'ELTNOY',
  customFeeInr,
  razorpayConfig,
  onBack,
}) => {
  const effectiveFeeInr = typeof customFeeInr === 'number' && Number.isFinite(customFeeInr) && customFeeInr >= 0
    ? Math.round(customFeeInr)
    : COLLABORATION_FORM_FEE_INR;
  const effectiveFeePaise = effectiveFeeInr * 100;
  const [form, setForm] = useState({
    institutionName: '',
    institutionType: '',
    udiseRegNo: '',
    affiliation: '',
    establishmentYear: '',
    category: '',
    size: '',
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
    interestAreas: [] as string[],
    natureOfCollaboration: '',
    programTitle: '',
    description: '',
    regCertFile: '',
    affiliationFile: '',
    signatoryIdFile: '',
    proposalFile: '',
    logoFile: '',
    declared: false,
  });

  const [utrInput, setUtrInput] = useState('');
  const [razorpayBusy, setRazorpayBusy] = useState(false);
  const [razorpayPaymentRef, setRazorpayPaymentRef] = useState<{ referenceNumber: string; utrNumber: string; orderId?: string; status: string } | null>(null);
  const lang = useNgoLang();
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [applicationRef, setApplicationRef] = useState<string | null>(null);
  const [paymentReceipt, setPaymentReceipt] = useState<{
    referenceNumber: string;
    utrNumber: string;
    status: string;
  } | null>(null);

  const activeUpiId = upiId || '8816876007@jio';
  const activePayee = upiPayeeName || 'ELTNOY';

  const paymentUpiUri = useMemo(() => {
    return buildUpiUri({
      upiId: activeUpiId,
      payeeName: activePayee,
      amountPaise: effectiveFeePaise,
      note: `Inst Collab ${(form.institutionName.trim() || siteSlug)}`.slice(0, 35),
    });
  }, [form.institutionName, siteSlug, activeUpiId, activePayee, effectiveFeePaise]);

  const paymentQrSvg = useMemo(
    () => (paymentUpiUri ? generateQrSvgMarkup(paymentUpiUri) : ''),
    [paymentUpiUri],
  );

  const toggleArea = (area: string) => {
    setForm((prev) => ({
      ...prev,
      interestAreas: prev.interestAreas.includes(area)
        ? prev.interestAreas.filter((a) => a !== area)
        : [...prev.interestAreas, area],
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
    if (form.interestAreas.length === 0) {
      setError('Please select at least one Collaboration Interest Area.');
      return;
    }
    if (form.description.trim().length < 100) {
      setError('Please describe the proposed collaboration in at least 100 characters.');
      return;
    }
    const cleanedUtr = utrInput.trim();
    if (effectiveFeeInr > 0) {
      if (razorpayConfig?.enabled) {
        if (!razorpayPaymentRef || !cleanedUtr) {
          setError(`Please complete the ₹${effectiveFeeInr.toLocaleString('en-IN')} payment via Razorpay below before submitting.`);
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
      const refCode = `GI-COLLAB-${Date.now().toString().slice(-6)}`;
      const summary = [
        `Organisational Collaboration Application (Ref: ${refCode} | Form Fee: Rs. ${effectiveFeeInr} | ${razorpayPaymentRef ? 'Payment ID' : 'UTR'}: ${cleanedUtr})`,
        `Organisation: ${form.institutionName.trim()} (${form.institutionType} | ${form.category} | Est: ${form.establishmentYear})`,
        `UDISE/AISHE/Reg: ${form.udiseRegNo.trim()} | Affiliation: ${form.affiliation} | Size: ${form.size}`,
        `Contact: ${form.contactName.trim()} (${form.designation.trim()}) | Mobile: ${form.mobile.trim()} | Alt: ${form.alternateNumber.trim() || 'N/A'} | WhatsApp: ${form.whatsappNumber.trim() || 'N/A'}`,
        `Address: ${form.address.trim()}, ${form.blockTehsil.trim()}, ${form.district.trim()}, ${form.state} - ${form.pinCode.trim()}`,
        `Interest Areas: ${form.interestAreas.join(', ')}`,
        `Collaboration: ${form.natureOfCollaboration} — ${form.programTitle.trim()}`,
        `Documents: RegCert=${form.regCertFile || 'Pending'}, Affiliation=${form.affiliationFile || 'Pending'}, SignatoryID=${form.signatoryIdFile || 'Pending'}, Proposal=${form.proposalFile || 'Pending'}, Logo=${form.logoFile || 'Pending'}`,
        `Description: ${form.description.trim()}`,
      ].join('\n').slice(0, 1990);

      const res = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: `${form.contactName.trim()} (${form.institutionName.trim()})`.slice(0, 160),
          email: form.email.trim(),
          mobile: form.mobile.trim(),
          subject: `Organisational Collaboration — ${form.institutionName.trim()}`.slice(0, 160),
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
        throw new Error(body?.error || 'Could not submit collaboration application. Please try again.');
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
            donorName: `${form.institutionName.trim()} (${form.contactName.trim()})`.slice(0, 160),
            mobile: form.mobile.trim(),
            email: form.email.trim(),
            amountInr: effectiveFeeInr,
            purpose: `Organisational Collaboration Fee (${refCode})`.slice(0, 120),
            utrNumber: cleanedUtr,
          }),
        });
        const payBody = await payRes.json().catch(() => null);
        if (!payRes.ok) {
          throw new Error(payBody?.error || 'Application saved, but payment UTR could not be recorded.');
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
        {/* Top Header matching Institutional Collaboration Form design */}
        <div className="border-b border-slate-100 bg-gradient-to-b from-white via-sky-50/35 to-white px-5 pt-6 pb-5 text-center sm:px-8">
          <div className="flex flex-wrap items-center justify-center gap-4">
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
              <div className="text-left">
                <p className="text-2xl font-black leading-none tracking-tight text-[#0B2545]">Grow India</p>
                <p className="mt-1 text-xs font-extrabold text-slate-700">Education and Social Welfare Foundation</p>
              </div>
            </div>

            <div className="hidden h-11 w-px bg-slate-300 sm:block" />

            <div className="flex items-center gap-2.5 text-left">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#6B21A8] to-[#9333EA] text-white shadow-md">
                <HeartHandshake className="h-6 w-6" />
              </span>
              <div className="leading-tight">
                <p className="text-xl font-black text-[#0B2545] sm:text-2xl">Organisational</p>
                <p className="text-xl font-black text-[#0B2545] sm:text-2xl">Collaboration Form</p>
              </div>
            </div>
          </div>

          <div className="mt-4 inline-flex w-full max-w-2xl items-center justify-center rounded-full bg-gradient-to-r from-[#581C87] via-[#7E22CE] to-[#6B21A8] px-6 py-2 text-base font-black text-white shadow-md sm:text-xl">
            Application for Organisational Collaboration
          </div>

          <div className="mt-2.5 flex items-center justify-center gap-3">
            <span className="hidden h-0.5 w-12 rounded-full bg-[#087A35] sm:block" />
            <p className="text-xs font-extrabold text-[#0B2545] sm:text-sm">
              Partner for Education, Skill Development, Social Welfare and Community Impact
            </p>
            <span className="hidden h-0.5 w-12 rounded-full bg-[#087A35] sm:block" />
          </div>

          {/* 8 Institution Type Badges */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {INSTITUTION_PILLS.map((pill) => {
              const PIcon = pill.icon;
              return (
                <div
                  key={pill.label}
                  className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center shadow-2xs ${pill.cls}`}
                >
                  <PIcon className={`h-5 w-5 ${pill.iconCls}`} />
                  <span className="mt-1.5 text-[10px] font-black leading-tight text-[#0B2545]">{pill.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {applicationRef && paymentReceipt ? (
          <div className="p-8 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-[#087A35]">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="mt-4 text-2xl font-black text-[#0B2545]">Organisational Collaboration Submitted!</h2>
            <p className="mt-2 text-sm font-medium text-slate-600">
              Application Ref: <strong className="font-mono text-[#6B21A8]">{applicationRef}</strong> · Payment Ref:{' '}
              <strong className="font-mono text-[#087A35]">{paymentReceipt.referenceNumber}</strong> · {paymentReceipt.status === 'verified' ? 'Payment ID' : 'UTR'}:{' '}
              <strong className="font-mono text-[#0B2545]">{paymentReceipt.utrNumber}</strong>
            </p>
            <div className="mx-auto mt-4 flex max-w-lg items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-left text-xs font-semibold text-emerald-950">
              <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-[#087A35]" />
              <span>
                {paymentReceipt.status === 'verified'
                  ? <>Your ₹{effectiveFeeInr.toLocaleString('en-IN')} collaboration fee has been verified via Razorpay. <strong>{form.institutionName}</strong> has been recorded for collaboration review.</>
                  : <>Your ₹{effectiveFeeInr.toLocaleString('en-IN')} collaboration fee has been recorded for verification. Once approved, <strong>{form.institutionName}</strong> appears in the institute&apos;s final Partner &amp; Collaboration List.</>}
              </span>
            </div>
            <button
              type="button"
              onClick={onBack}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-6 py-2.5 text-sm font-black text-white shadow-md"
            >
              <ArrowLeft className="h-4 w-4" /> Return to Become a Partner
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6 p-5 sm:p-7">
            {error && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
                {error}
              </div>
            )}

            {/* 1. Institution Details */}
            <section className="relative rounded-2xl border border-sky-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <Building2 className="h-4 w-4" />
                <span>1. Organisation Details</span>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-12">
                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                  Organisation Name <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <Building2 className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#1D4ED8]" />
                    <input
                      required
                      value={form.institutionName}
                      onChange={(e) => setForm((f) => ({ ...f, institutionName: e.target.value }))}
                      placeholder="Enter school / college / organisation name"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                  Type of Organisation <span className="text-rose-600">*</span>
                  <select
                    required
                    value={form.institutionType}
                    onChange={(e) => setForm((f) => ({ ...f, institutionType: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  >
                    <option value="">Select Type (School / College / University / ITI / Other)</option>
                    {INSTITUTION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                  UDISE / AISHE / Registration No. <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <FileText className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#1D4ED8]" />
                    <input
                      required
                      value={form.udiseRegNo}
                      onChange={(e) => setForm((f) => ({ ...f, udiseRegNo: e.target.value }))}
                      placeholder="Enter UDISE / AISHE / Registration number"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                  Affiliation / Recognized By <span className="text-rose-600">*</span>
                  <select
                    required
                    value={form.affiliation}
                    onChange={(e) => setForm((f) => ({ ...f, affiliation: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  >
                    <option value="">Select (CBSE / ICSE / State Board / University / Other)</option>
                    {AFFILIATIONS.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-3">
                  Establishment Year <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <Calendar className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                    <input
                      required
                      pattern="[0-9]{4}"
                      maxLength={4}
                      value={form.establishmentYear}
                      onChange={(e) => setForm((f) => ({ ...f, establishmentYear: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                      placeholder="YYYY"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                    />
                  </div>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-5">
                  Organisation Category <span className="text-rose-600">*</span>
                  <select
                    required
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  >
                    <option value="">Select Category (Government / Private / Aided)</option>
                    {INSTITUTION_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                  Organisation Size (Approx. Students) <span className="text-rose-600">*</span>
                  <select
                    required
                    value={form.size}
                    onChange={(e) => setForm((f) => ({ ...f, size: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  >
                    <option value="">Select Range (e.g., &lt; 250 / 250–1000 / 1000+)</option>
                    {INSTITUTION_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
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
                      placeholder="Enter alternate number (optional)"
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
                      placeholder="Enter WhatsApp number (optional)"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#087A35] focus:outline-hidden"
                    />
                  </div>
                </label>
              </div>
            </section>

            {/* 3. Institution Address */}
            <section className="relative rounded-2xl border border-sky-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <MapPin className="h-4 w-4" />
                <span>3. Organisation Address</span>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-12">
                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-12">
                  Address (Head Office / Campus) <span className="text-rose-600">*</span>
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
                  Block / Tehsil <span className="text-rose-600">*</span>
                  <input
                    required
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

            {/* 4. Collaboration Interest Areas */}
            <section className="relative rounded-2xl border border-emerald-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <Target className="h-4 w-4" />
                <span>4. Collaboration Interest Areas (Select One or More) *</span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {COLLABORATION_AREAS.map((area) => {
                  const AIcon = area.icon;
                  const checked = form.interestAreas.includes(area.label);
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
            </section>

            {/* 5. Proposed Collaboration */}
            <section className="relative rounded-2xl border border-sky-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <FileText className="h-4 w-4" />
                <span>5. Proposed Collaboration</span>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-12">
                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                  Nature of Collaboration <span className="text-rose-600">*</span>
                  <select
                    required
                    value={form.natureOfCollaboration}
                    onChange={(e) => setForm((f) => ({ ...f, natureOfCollaboration: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  >
                    <option value="">Select Nature (MoU / Joint Program / CSR / Other)</option>
                    {COLLABORATION_NATURES.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                  Proposed Program / Activity Title <span className="text-rose-600">*</span>
                  <input
                    required
                    value={form.programTitle}
                    onChange={(e) => setForm((f) => ({ ...f, programTitle: e.target.value }))}
                    placeholder="Enter program title (e.g., Scholarship Drive, Health Camp)"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                  />
                </label>

                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-12">
                  Brief Description of Collaboration <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <textarea
                      required
                      rows={3}
                      maxLength={1000}
                      value={form.description}
                      onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                      placeholder="Describe the proposed collaboration, objectives, target beneficiaries and expected outcomes (min. 100 characters)"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-normal focus:border-[#1D4ED8] focus:outline-hidden"
                    />
                    <span className="absolute bottom-2 right-3 text-[11px] font-bold text-slate-400">
                      {form.description.length} / 1000
                    </span>
                  </div>
                </label>
              </div>
            </section>

            {/* 6. Document Upload */}
            <section className="relative rounded-2xl border border-purple-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <Upload className="h-4 w-4" />
                <span>6. Document Upload (PDF / JPG / PNG – Max 5 MB Each)</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {([
                  { key: 'regCertFile' as const, label: 'Organisation Registration Certificate', icon: FileText, accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp', imageOnly: false },
                  { key: 'affiliationFile' as const, label: 'Affiliation / Recognition Certificate', icon: Award, accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp', imageOnly: false },
                  { key: 'signatoryIdFile' as const, label: 'Authorized Signatory ID Proof', icon: ShieldCheck, accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp', imageOnly: false },
                  { key: 'proposalFile' as const, label: 'Collaboration Proposal / Concept Note', icon: BookOpen, accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp', imageOnly: false },
                  { key: 'logoFile' as const, label: 'Organisation Logo (High Resolution)', icon: ImageIcon, accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp', imageOnly: true },
                ]).map((doc) => {
                  const DIcon = doc.icon;
                  return (
                    <label
                      key={doc.key}
                      className="flex cursor-pointer flex-col items-center justify-between rounded-2xl border-2 border-dashed border-purple-300 bg-purple-50/30 p-3 text-center transition hover:border-purple-500 hover:bg-purple-50/60"
                    >
                      <DIcon className="h-6 w-6 text-[#581C87]" />
                      <p className="mt-2 text-[11px] font-black leading-snug text-[#0B2545]">
                        {doc.label} <span className="text-rose-600">*</span>
                      </p>
                      <span className="mt-2 inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-3 py-1 text-[10px] font-extrabold text-white shadow-2xs">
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

            {/* 7. Institutional Collaboration Form Fee Payment */}
            <section className="relative rounded-2xl border-2 border-emerald-200 bg-emerald-50/30 px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                {razorpayConfig?.enabled ? <Wallet className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
                <span>7. Collaboration Form Fee Payment (₹{effectiveFeeInr.toLocaleString('en-IN')}{razorpayConfig?.enabled ? ' · Online Payment' : ' · UPI'})</span>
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
                        : `Pay ₹${effectiveFeeInr.toLocaleString('en-IN')} Collaboration Form Fee via Razorpay`}
                    </p>
                    <p className="text-xs font-semibold text-slate-600">
                      {razorpayPaymentRef
                        ? <>Payment ID: <strong className="font-mono text-[#087A35]">{razorpayPaymentRef.utrNumber}</strong> — You can now submit your collaboration application below.</>
                        : 'Pay via UPI, Debit/Credit Card, Net Banking or Wallet. Payment verifies instantly.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={razorpayBusy || Boolean(razorpayPaymentRef)}
                    onClick={async () => {
                      if (form.institutionName.trim().length < 2 || form.contactName.trim().length < 2) {
                        setError('Please enter Organisation Name and Contact Person Name before paying via Razorpay.');
                        return;
                      }
                      setError(null);
                      setRazorpayBusy(true);
                      try {
                        const result = await openNgoRazorpayCheckout({
                          siteSlug,
                          orgName,
                          amountInr: effectiveFeeInr,
                          purpose: `Organisational Collaboration Fee (${form.institutionName.trim().slice(0, 50)})`,
                          donorName: `${form.institutionName.trim()} (${form.contactName.trim()})`,
                          email: form.email.trim(),
                          mobile: form.mobile.trim(),
                        });
                        setUtrInput(result.paymentId);
                        setRazorpayPaymentRef({
                          referenceNumber: result.referenceNumber,
                          utrNumber: result.paymentId,
                          orderId: result.orderId,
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
                    {razorpayBusy ? 'Opening Razorpay…' : razorpayPaymentRef ? 'Paid ✓' : `Pay ₹${effectiveFeeInr.toLocaleString('en-IN')} with Razorpay`}
                  </button>
                </div>
              ) : (
                <div className="grid items-center gap-5 md:grid-cols-12">
                  <div className="flex flex-col items-center rounded-2xl border border-emerald-200 bg-white p-4 text-center shadow-2xs md:col-span-5">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-black text-[#087A35]">
                      ₹{effectiveFeeInr.toLocaleString('en-IN')} Form Fee
                    </span>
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

            {/* Declaration */}
            <section className="relative rounded-2xl border border-emerald-200 bg-white px-4 pb-4 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <ShieldCheck className="h-4 w-4" />
                <span>Declaration</span>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 text-xs font-semibold leading-5 text-slate-700">
                <input
                  type="checkbox"
                  checked={form.declared}
                  onChange={(e) => setForm((f) => ({ ...f, declared: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#087A35]"
                />
                <span>
                  I hereby declare that the information provided is true and correct. I am authorized to submit this
                  Organisational Collaboration Application on behalf of the organisation. <span className="text-rose-600">*</span>
                </span>
              </label>
            </section>

            {/* Submit Button */}
            <div className="flex justify-center pt-1">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full max-w-xl cursor-pointer items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-8 py-3.5 text-base font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-60"
              >
                <Send className="h-5 w-5" />
                <span>{busy ? 'Submitting Collaboration Application…' : 'Submit Collaboration Application'}</span>
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};

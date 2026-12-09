import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  FileText,
  GraduationCap,
  Heart,
  HeartHandshake,
  Image as ImageIcon,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  ShieldCheck,
  Sprout,
  Stethoscope,
  Target,
  Upload,
  User,
  Users,
  Utensils,
  Wrench,
} from 'lucide-react';

const PARTNERSHIP_FORM_FEE_INR = 5000;

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim',
  'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const ORGANIZATION_TYPES = [
  'NGO / Social Organization',
  'School / Educational Institution',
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
  onBack: () => void;
}> = ({ siteSlug, orgName, logoSrc, onBack }) => {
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

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const toggleArea = (area: string) => {
    setForm((prev) => ({
      ...prev,
      workAreas: prev.workAreas.includes(area)
        ? prev.workAreas.filter((a) => a !== area)
        : [...prev.workAreas, area],
    }));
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
    if (!form.declared) {
      setError('Please accept the declaration before submitting.');
      return;
    }
    setBusy(true);
    try {
      const summary = [
        `Partnership Application (Form Fee: Rs. ${PARTNERSHIP_FORM_FEE_INR} · ELTNOY Payment)`,
        `Organization: ${form.orgName.trim()} (${form.orgType})`,
        `Reg No: ${form.regNumber.trim()} | Reg Date: ${form.regDate} | PAN: ${form.panNumber.trim() || 'N/A'}`,
        `Contact: ${form.contactName.trim()} (${form.designation.trim()}) | Mobile: ${form.mobile.trim()} | Alt: ${form.alternateNumber.trim() || 'N/A'} | WhatsApp: ${form.whatsappNumber.trim() || 'N/A'}`,
        `Address: ${form.address.trim()}, ${form.blockTehsil.trim()}, ${form.district.trim()}, ${form.state} - ${form.pinCode.trim()}`,
        `Work Areas: ${form.workAreas.join(', ')}`,
        `Documents: RegCert=${form.regCertFile || 'Pending'}, PAN=${form.panFile || 'N/A'}, AuthLetter=${form.authLetterFile || 'Pending'}, Logo=${form.orgLogoFile || 'Pending'}`,
        `Proposal: ${form.proposal.trim()}`,
      ].join('\n');

      const res = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: `${form.contactName.trim()} (${form.orgName.trim()})`,
          senderEmail: form.email.trim(),
          senderPhone: form.mobile.trim(),
          subject: `Partnership Application — ${form.orgName.trim()} (₹${PARTNERSHIP_FORM_FEE_INR})`,
          message: summary,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || 'Could not submit partnership application. Please try again.');
      }
      const refCode = `GI-PART-${Date.now().toString().slice(-6)}`;
      setSubmittedRef(refCode);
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
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1 text-xs font-black text-[#087A35]">
          <CreditCard className="h-3.5 w-3.5" />
          <span>Form Fee: ₹{PARTNERSHIP_FORM_FEE_INR.toLocaleString('en-IN')} · ELTNOY Payment</span>
        </span>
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

        {submittedRef ? (
          <div className="p-8 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-[#087A35]">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="mt-4 text-2xl font-black text-[#0B2545]">Partnership Application Submitted!</h2>
            <p className="mt-2 text-sm font-medium text-slate-600">
              Reference ID: <strong className="font-mono text-[#087A35]">{submittedRef}</strong> · Form Fee:{' '}
              <strong className="text-[#0B2545]">₹{PARTNERSHIP_FORM_FEE_INR.toLocaleString('en-IN')} (ELTNOY Payment)</strong>
            </p>
            <p className="mx-auto mt-2 max-w-lg text-xs leading-5 text-slate-500">
              Our partnership desk has received your organization&apos;s proposal for <strong>{form.orgName}</strong> and will connect with{' '}
              <strong>{form.contactName}</strong> shortly for document verification and MoU onboarding.
            </p>
            <button
              type="button"
              onClick={onBack}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-6 py-2.5 text-sm font-black text-white shadow-md"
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

            {/* 1. Organization / Institution Details */}
            <section className="relative rounded-2xl border border-sky-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <Building2 className="h-4 w-4" />
                <span>1. Organization / Institution Details</span>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-12">
                <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                  Organization / Institution Name <span className="text-rose-600">*</span>
                  <div className="relative mt-1">
                    <Building2 className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#1D4ED8]" />
                    <input
                      required
                      value={form.orgName}
                      onChange={(e) => setForm((f) => ({ ...f, orgName: e.target.value }))}
                      placeholder="Enter organization / institution name"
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
                  { key: 'regCertFile' as const, label: 'Registration Certificate', req: true, icon: FileText, accept: 'image/*,.pdf' },
                  { key: 'panFile' as const, label: 'PAN Card (If Any)', req: false, icon: CreditCard, accept: 'image/*,.pdf' },
                  { key: 'authLetterFile' as const, label: 'Authorization Letter / MoU / Resolution', req: true, icon: BookOpen, accept: 'image/*,.pdf' },
                  { key: 'orgLogoFile' as const, label: 'Organization Logo', req: true, icon: ImageIcon, accept: 'image/*' },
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
                          const fileName = e.target.files?.[0]?.name ?? '';
                          setForm((f) => ({ ...f, [doc.key]: fileName }));
                        }}
                      />
                    </label>
                  );
                })}
              </div>
            </section>

            {/* Partnership Registration Form Fee — ₹5,000 via ELTNOY Payment */}
            <section className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-sky-50 via-white to-emerald-50 p-4 shadow-2xs sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#0B2545] to-[#087A35] text-white shadow">
                  <CreditCard className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-black uppercase tracking-wide text-[#0B2545]">
                    Partnership Application &amp; Onboarding Fee
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">
                    Includes MoU Verification, Institutional Onboarding &amp; Official Partner Listing ·{' '}
                    <strong className="text-[#0B2545]">Powered by ELTNOY Payment</strong>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-white px-4 py-2 shadow-2xs">
                <img src="/assets/eltnoy-logo.png" alt="ELTNOY Payment" className="h-6 w-auto object-contain" />
                <div className="border-l border-slate-200 pl-2.5 text-right">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Form Fee</p>
                  <p className="text-lg font-black leading-none text-[#087A35]">₹{PARTNERSHIP_FORM_FEE_INR.toLocaleString('en-IN')}</p>
                </div>
              </div>
            </section>

            {/* 6. Declaration */}
            <section className="relative rounded-2xl border border-emerald-200 bg-white px-4 pb-4 pt-7 shadow-2xs sm:px-5">
              <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                <ShieldCheck className="h-4 w-4" />
                <span>6. Declaration</span>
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

            {/* Green Submit Partnership Application Button */}
            <div className="flex justify-center pt-1">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full max-w-xl items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-8 py-3.5 text-base font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-60"
              >
                <Send className="h-5 w-5" />
                <span>
                  {busy
                    ? 'Submitting Partnership Application…'
                    : `Submit Partnership Application (₹${PARTNERSHIP_FORM_FEE_INR.toLocaleString('en-IN')} · ELTNOY)`}
                </span>
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};

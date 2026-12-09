import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileText,
  Globe,
  Loader2,
  LogIn,
  Mail,
  MapPin,
  Phone,
  Printer,
  QrCode,
  RotateCcw,
  ShieldCheck,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import {
  buildUpiUri,
  calculateFormFeeWithPlatformFee,
  formatInrFromPaise,
  isValidUtr,
  normalizeUtr,
} from '../../utils/subscription';
import type { DirectApplyTarget, OtrPrefillData } from './PublicDirectApplyModal';

type ExamTarget = Extract<DirectApplyTarget, { kind: 'exam' }>;

interface DirectExamApplicationFormProps {
  target: ExamTarget;
  siteSlug?: string;
  preview?: boolean;
  organizationName: string;
  organizationLogoUrl?: string | null;
  organizationTagline?: string;
  organizationAddress?: string;
  organizationRegCode?: string;
  brandingRemoved?: boolean;
  paymentGateway?: { upiId: string; upiPayeeName: string };
  studentLoginHref: string;
  onSwitchToOtr?: (prefill: OtrPrefillData) => void;
  onClose: () => void;
}

interface ExamReceipt {
  id: string;
  applicationNumber: string;
  examCode: string;
  examName: string;
  status: string;
  feeLabel: string;
  emailDelivery?: string;
}

const EXAM_CENTERS = [
  'Indore',
  'Bhopal',
  'Morena',
  'Gwalior',
  'Ujjain',
  'Jabalpur',
  'New Delhi',
  'Noida / Greater Noida',
  'Jaipur',
  'Lucknow',
  'Mumbai',
  'Pune',
  'Bengaluru',
  'Hyderabad',
  'Kolkata',
  'Chennai',
  'Patna',
] as const;

const PAPER_LANGUAGES = [
  'English',
  'Hindi',
  'Marathi',
  'Bengali',
  'Kannada',
  'Regional Bilingual',
] as const;

type ExamFieldKey =
  | 'candidateName'
  | 'fatherName'
  | 'dateOfBirth'
  | 'gender'
  | 'category'
  | 'email'
  | 'phone'
  | 'firstCityPreference'
  | 'secondCityPreference'
  | 'languageMedium'
  | 'utrNumber'
  | 'declarationAccepted';

type ExamFieldErrors = Partial<Record<ExamFieldKey, string>>;

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'IN';

export const DirectExamApplicationForm: React.FC<DirectExamApplicationFormProps> = ({
  target,
  siteSlug,
  preview = false,
  organizationName,
  organizationLogoUrl,
  organizationTagline,
  organizationAddress,
  organizationRegCode,
  brandingRemoved = false,
  paymentGateway,
  studentLoginHref,
  onSwitchToOtr,
  onClose,
}) => {
  const [candidateName, setCandidateName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other' | ''>('');
  const [category, setCategory] = useState<'General' | 'OBC-NCL' | 'SC' | 'ST' | 'Gen-EWS' | ''>('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [firstCityPreference, setFirstCityPreference] = useState<string>('Indore');
  const [secondCityPreference, setSecondCityPreference] = useState<string>('Bhopal');
  const [languageMedium, setLanguageMedium] = useState<string>('English');
  const [utrNumber, setUtrNumber] = useState('');
  const [declarationAccepted, setDeclarationAccepted] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<ExamFieldErrors>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<ExamReceipt | null>(null);
  const [copied, setCopied] = useState(false);

  const baseFeePaise =
    typeof target.feePaise === 'number' && Number.isFinite(target.feePaise)
      ? Math.max(0, Math.round(target.feePaise))
      : Math.max(0, Math.round((target.feeRupees || 0) * 100));

  const feeBreakdown = useMemo(
    () => calculateFormFeeWithPlatformFee(baseFeePaise),
    [baseFeePaise],
  );
  const isPaidExam = feeBreakdown.totalPayablePaise > 0;
  const upiId = (target.upiId || paymentGateway?.upiId || '8816876007@jio').trim();
  const upiPayeeName = (target.upiPayeeName || paymentGateway?.upiPayeeName || 'ELTNOY').trim();

  const qrSvgMarkup = useMemo(() => {
    if (!isPaidExam) return '';
    const uri = buildUpiUri({
      upiId,
      payeeName: upiPayeeName,
      amountPaise: feeBreakdown.totalPayablePaise,
      note: `${target.examCode} ${candidateName || 'Exam Fee'}`.trim(),
    });
    return generateQrSvgMarkup(uri, 2);
  }, [isPaidExam, upiId, upiPayeeName, feeBreakdown.totalPayablePaise, target.examCode, candidateName]);

  const clearFieldError = (key: ExamFieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleReset = () => {
    setCandidateName('');
    setFatherName('');
    setDateOfBirth('');
    setGender('');
    setCategory('');
    setEmail('');
    setPhone('');
    setFirstCityPreference('Indore');
    setSecondCityPreference('Bhopal');
    setLanguageMedium('English');
    setUtrNumber('');
    setDeclarationAccepted(false);
    setFieldErrors({});
    setBannerError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBannerError(null);

    if (preview) {
      setBannerError('Exam application submission is active on the live published website.');
      return;
    }

    const errors: ExamFieldErrors = {};
    if (candidateName.trim().length < 2) errors.candidateName = 'Candidate full name is required (min 2 characters).';
    if (fatherName.trim().length < 2) errors.fatherName = "Father / Guardian's name is required.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) errors.dateOfBirth = 'Valid date of birth is required.';
    if (!gender) errors.gender = 'Please select gender.';
    if (!category) errors.category = 'Please select category.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Valid email address is required.';
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length < 10) errors.phone = 'Enter a valid 10-digit mobile number.';
    if (!firstCityPreference.trim()) errors.firstCityPreference = 'Select 1st choice exam center.';
    if (!secondCityPreference.trim()) errors.secondCityPreference = 'Select 2nd choice exam center.';
    if (!languageMedium.trim()) errors.languageMedium = 'Select question paper language.';
    if (isPaidExam && !isValidUtr(utrNumber)) {
      errors.utrNumber = 'Scan the UPI QR code and enter a valid 6–40 character UPI UTR / Transaction ID.';
    }
    if (!declarationAccepted) {
      errors.declarationAccepted = 'Please accept the declaration before submitting.';
    }

    const errorCount = Object.keys(errors).length;
    if (errorCount > 0) {
      setFieldErrors(errors);
      setBannerError(
        errorCount === 1
          ? 'Please correct the highlighted field below before submitting.'
          : `Please complete or correct ${errorCount} highlighted mandatory fields before submitting.`,
      );
      return;
    }

    setFieldErrors({});
    setBusy(true);
    try {
      const endpoint = siteSlug
        ? `/api/public/sites/${encodeURIComponent(siteSlug)}/apply-exam`
        : '/api/public/apply-exam';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examCode: target.examCode,
          candidateName: candidateName.trim(),
          fatherName: fatherName.trim(),
          dateOfBirth,
          gender,
          category,
          email: email.trim().toLowerCase(),
          phone: cleanPhone,
          firstCityPreference,
          secondCityPreference,
          languageMedium,
          utrNumber: isPaidExam ? normalizeUtr(utrNumber) : '',
        }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        application?: ExamReceipt;
        error?: string;
      };

      if (!res.ok || !body.application) {
        setBannerError(body.error || 'Could not submit exam application. Please review your details.');
        return;
      }

      setReceipt(body.application);
    } catch (caught) {
      setBannerError(caught instanceof Error ? caught.message : 'Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const copyAppNo = () => {
    if (!receipt) return;
    navigator.clipboard?.writeText(receipt.applicationNumber).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const triggerOtrSwitch = () => {
    onSwitchToOtr?.({
      fullName: candidateName.trim(),
      fatherName: fatherName.trim(),
      dateOfBirth,
      gender,
      category,
      email: email.trim().toLowerCase(),
      mobile: phone.replace(/\D/g, '').slice(-10),
    });
  };

  const inputClass = (key: ExamFieldKey, extra = '') =>
    `w-full rounded-lg border bg-white/95 px-3 py-2 text-xs font-medium text-slate-900 shadow-2xs transition focus:outline-hidden focus:ring-2 ${
      fieldErrors[key]
        ? 'border-rose-500 ring-1 ring-rose-500/20 focus:border-rose-600 focus:ring-rose-500/25'
        : 'border-slate-300 focus:border-[#5B21B6] focus:ring-[#5B21B6]/20'
    } ${extra}`;

  const labelRow = 'flex items-center gap-1.5 text-xs font-extrabold text-slate-800';

  const renderFieldError = (key: ExamFieldKey) =>
    fieldErrors[key] ? (
      <p role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-bold text-rose-600">
        <AlertCircle className="h-3 w-3 shrink-0" />
        {fieldErrors[key]}
      </p>
    ) : null;

  return (
    <div
      role="region"
      aria-label="Online Examination Application Form Page"
      className="fixed inset-0 z-50 overflow-y-auto bg-[#EEF2F7] text-slate-900"
    >
      {/* Top Full-Page Navigation Strip */}
      <div className="sticky top-0 z-20 border-b border-slate-200 bg-[#240B52] text-white shadow-sm print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to {organizationName}
          </button>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="hidden text-[11px] font-semibold text-purple-200 md:inline">
              Online Examination Application Form
            </span>
            {onSwitchToOtr && (
              <button
                type="button"
                onClick={triggerOtrSwitch}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-extrabold text-white transition hover:bg-white/20"
              >
                <UserPlus className="h-3.5 w-3.5" /> OTR Registration
              </button>
            )}
            <a
              href={studentLoginHref}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#166534]"
            >
              <LogIn className="h-3.5 w-3.5" /> Have an OTR ID? Login
            </a>
          </div>
        </div>
      </div>

      {/* Main Full-Page Exam Application Sheet */}
      <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
        <div className="relative overflow-hidden rounded-2xl border-2 border-[#2E1065]/20 bg-white shadow-xl">
          <div className="h-2 w-full bg-gradient-to-r from-[#15803D] via-[#5B21B6] to-[#2E1065]" aria-hidden="true" />

          {!brandingRemoved && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center overflow-hidden select-none"
            >
              <div className="-rotate-24 flex flex-col items-center justify-center opacity-[0.05]">
                <img src="/assets/eltnoy-logo.png" alt="" className="h-44 w-auto object-contain grayscale sm:h-60" />
                <span className="mt-2 text-5xl font-black tracking-[0.28em] text-[#2E1065] sm:text-7xl">
                  ELTNOY
                </span>
                <span className="mt-1 text-xs font-extrabold uppercase tracking-[0.35em] text-[#15803D] sm:text-sm">
                  ONLINE EXAMINATION APPLICATION
                </span>
              </div>
            </div>
          )}

          {/* Official Letterhead & Exam Header */}
          <div className="relative z-10 border-b-2 border-slate-200 bg-gradient-to-b from-emerald-50/40 via-white to-white px-4 py-5 sm:px-8">
            <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
              <div className="flex flex-col items-center gap-3 sm:flex-row">
                {organizationLogoUrl ? (
                  <img
                    src={organizationLogoUrl}
                    alt={`${organizationName} logo`}
                    className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1 shadow-xs sm:h-20 sm:w-20"
                  />
                ) : (
                  <span className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#2E1065] to-[#15803D] text-xl font-black text-white shadow-xs sm:h-20 sm:w-20">
                    {initialsOf(organizationName)}
                  </span>
                )}
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#15803D]">
                    Official Examination Application Portal
                  </p>
                  <h1 className="mt-0.5 text-xl font-black tracking-tight text-[#1E1B4B] sm:text-2xl lg:text-3xl">
                    {organizationName}
                  </h1>
                  {organizationTagline && (
                    <p className="mt-0.5 text-xs font-bold text-[#5B21B6]">{organizationTagline}</p>
                  )}
                  {(organizationAddress || organizationRegCode) && (
                    <p className="mt-1 text-[11px] font-medium text-slate-600">
                      {organizationRegCode ? `Reg. Code: ${organizationRegCode}` : ''}
                      {organizationRegCode && organizationAddress ? ' · ' : ''}
                      {organizationAddress || ''}
                    </p>
                  )}
                </div>
              </div>

              <div className="shrink-0 rounded-xl border border-[#15803D]/30 bg-emerald-50/80 px-4 py-2.5 text-center sm:text-right">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#15803D]">
                  Exam Application
                </p>
                <p className="mt-0.5 text-sm font-black text-[#1E1B4B]">{target.title}</p>
                <p className="mt-0.5 font-mono text-[11px] font-bold text-[#5B21B6]">
                  {target.examCode}
                  {target.mode ? ` · ${target.mode}` : ''}
                  {target.deadline ? ` · Last Date: ${target.deadline}` : ''}
                </p>
                <p className="mt-1 text-xs font-black text-[#14532D]">
                  {isPaidExam
                    ? `Total Fee: ${formatInrFromPaise(feeBreakdown.totalPayablePaise)}`
                    : 'Application Fee: Free (₹0)'}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#15803D] via-[#166534] to-[#2E1065] px-5 py-2 text-sm font-black text-white shadow-sm sm:text-base">
                  <FileText className="h-4 w-4 text-[#FACC15]" />
                  Online Examination Application Form
                </span>
                <p className="text-xs font-extrabold text-slate-700">
                  Apply directly for {target.title} ({target.examCode}).
                </p>
              </div>
              <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-700">
                Fields marked with <span className="font-black text-rose-600">*</span> are mandatory
              </span>
            </div>
          </div>

          <div className="relative z-10 px-4 py-6 sm:px-8">
            {bannerError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800 shadow-2xs"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{bannerError}</span>
              </div>
            )}

            {!receipt ? (
              <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
                {/* OTR Auto-fill Banner */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#5B21B6]/25 bg-purple-50/75 px-4 py-3 text-xs text-[#1E1B4B]">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#5B21B6]" />
                    <span>
                      <strong>Already have an OTR ID?</strong> Login to auto-fill your profile, track admit cards, and manage applications.
                    </span>
                  </div>
                  <a
                    href={studentLoginHref}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-3 py-1.5 text-xs font-extrabold text-white transition hover:bg-[#4C1D95]"
                  >
                    <LogIn className="h-3.5 w-3.5" /> Login to Auto-fill
                  </a>
                </div>

                {/* Section 1: Candidate Details */}
                <div>
                  <div className="mb-4 flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#5B21B6] text-xs font-black text-white">
                      1
                    </span>
                    <h2 className="text-sm font-black text-[#1E1B4B]">Candidate Personal &amp; Contact Details</h2>
                  </div>

                  <div className="grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-2">
                    <div className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                      <label htmlFor="exam-input-name" className={`${labelRow} sm:pt-2`}>
                        <User className="h-4 w-4 text-[#5B21B6]" /> Candidate Name <span className="text-rose-600">*</span>
                      </label>
                      <div>
                        <input
                          id="exam-input-name"
                          maxLength={120}
                          value={candidateName}
                          onChange={(e) => {
                            setCandidateName(e.target.value);
                            clearFieldError('candidateName');
                          }}
                          placeholder="Enter candidate's full name"
                          className={inputClass('candidateName')}
                        />
                        {renderFieldError('candidateName')}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr]">
                      <label htmlFor="exam-input-father" className={`${labelRow} sm:pt-2`}>
                        <User className="h-4 w-4 text-[#5B21B6]" /> Father / Guardian Name <span className="text-rose-600">*</span>
                      </label>
                      <div>
                        <input
                          id="exam-input-father"
                          maxLength={120}
                          value={fatherName}
                          onChange={(e) => {
                            setFatherName(e.target.value);
                            clearFieldError('fatherName');
                          }}
                          placeholder="Enter father's or guardian's name"
                          className={inputClass('fatherName')}
                        />
                        {renderFieldError('fatherName')}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                      <label htmlFor="exam-input-dob" className={`${labelRow} sm:pt-2`}>
                        <Calendar className="h-4 w-4 text-[#5B21B6]" /> Date of Birth <span className="text-rose-600">*</span>
                      </label>
                      <div>
                        <input
                          id="exam-input-dob"
                          type="date"
                          value={dateOfBirth}
                          onChange={(e) => {
                            setDateOfBirth(e.target.value);
                            clearFieldError('dateOfBirth');
                          }}
                          className={inputClass('dateOfBirth')}
                        />
                        {renderFieldError('dateOfBirth')}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr]">
                      <span className={`${labelRow} sm:pt-2`}>
                        <Users className="h-4 w-4 text-[#5B21B6]" /> Gender <span className="text-rose-600">*</span>
                      </span>
                      <div>
                        <div className={`flex flex-wrap items-center gap-6 rounded-lg border px-3 py-2 ${fieldErrors.gender ? 'border-rose-500 bg-rose-50/40' : 'border-transparent'}`}>
                          {(['Male', 'Female', 'Other'] as const).map((g) => (
                            <label key={g} className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-800">
                              <input
                                type="radio"
                                name="exam-gender"
                                checked={gender === g}
                                onChange={() => {
                                  setGender(g);
                                  clearFieldError('gender');
                                }}
                                className="h-4 w-4 accent-[#5B21B6]"
                              />
                              {g}
                            </label>
                          ))}
                        </div>
                        {renderFieldError('gender')}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                      <label htmlFor="exam-input-category" className={`${labelRow} sm:pt-2`}>
                        <Users className="h-4 w-4 text-[#5B21B6]" /> Category <span className="text-rose-600">*</span>
                      </label>
                      <div>
                        <select
                          id="exam-input-category"
                          value={category}
                          onChange={(e) => {
                            setCategory(e.target.value as typeof category);
                            clearFieldError('category');
                          }}
                          className={inputClass('category')}
                        >
                          <option value="">Select category</option>
                          <option value="General">General</option>
                          <option value="OBC-NCL">OBC / OBC-NCL</option>
                          <option value="SC">SC</option>
                          <option value="ST">ST</option>
                          <option value="Gen-EWS">EWS / Gen-EWS</option>
                        </select>
                        {renderFieldError('category')}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr]">
                      <label htmlFor="exam-input-phone" className={`${labelRow} sm:pt-2`}>
                        <Phone className="h-4 w-4 text-[#5B21B6]" /> Mobile Number <span className="text-rose-600">*</span>
                      </label>
                      <div>
                        <input
                          id="exam-input-phone"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                            clearFieldError('phone');
                          }}
                          placeholder="Enter 10-digit mobile number"
                          className={inputClass('phone')}
                        />
                        {renderFieldError('phone')}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                      <label htmlFor="exam-input-email" className={`${labelRow} sm:pt-2`}>
                        <Mail className="h-4 w-4 text-[#5B21B6]" /> Email Address <span className="text-rose-600">*</span>
                      </label>
                      <div>
                        <input
                          id="exam-input-email"
                          type="email"
                          maxLength={254}
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            clearFieldError('email');
                          }}
                          placeholder="Enter your email address"
                          className={inputClass('email')}
                        />
                        {renderFieldError('email')}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Exam Center & Paper Language */}
                <div className="border-t border-slate-200 pt-5">
                  <div className="mb-4 flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#15803D] text-xs font-black text-white">
                      2
                    </span>
                    <h2 className="text-sm font-black text-[#1E1B4B]">Exam Center &amp; Question Paper Language</h2>
                  </div>

                  <div className="grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-3">
                    <div>
                      <label htmlFor="exam-input-center1" className={`${labelRow} mb-1.5`}>
                        <MapPin className="h-4 w-4 text-[#15803D]" /> 1st Choice Exam Center <span className="text-rose-600">*</span>
                      </label>
                      <select
                        id="exam-input-center1"
                        value={firstCityPreference}
                        onChange={(e) => {
                          setFirstCityPreference(e.target.value);
                          clearFieldError('firstCityPreference');
                        }}
                        className={inputClass('firstCityPreference')}
                      >
                        {EXAM_CENTERS.map((city) => (
                          <option key={city} value={city}>{city}</option>
                        ))}
                      </select>
                      {renderFieldError('firstCityPreference')}
                    </div>

                    <div>
                      <label htmlFor="exam-input-center2" className={`${labelRow} mb-1.5`}>
                        <MapPin className="h-4 w-4 text-[#15803D]" /> 2nd Choice Exam Center <span className="text-rose-600">*</span>
                      </label>
                      <select
                        id="exam-input-center2"
                        value={secondCityPreference}
                        onChange={(e) => {
                          setSecondCityPreference(e.target.value);
                          clearFieldError('secondCityPreference');
                        }}
                        className={inputClass('secondCityPreference')}
                      >
                        {EXAM_CENTERS.map((city) => (
                          <option key={city} value={city}>{city}</option>
                        ))}
                      </select>
                      {renderFieldError('secondCityPreference')}
                    </div>

                    <div>
                      <label htmlFor="exam-input-language" className={`${labelRow} mb-1.5`}>
                        <Globe className="h-4 w-4 text-[#5B21B6]" /> Paper Language / Medium <span className="text-rose-600">*</span>
                      </label>
                      <select
                        id="exam-input-language"
                        value={languageMedium}
                        onChange={(e) => {
                          setLanguageMedium(e.target.value);
                          clearFieldError('languageMedium');
                        }}
                        className={inputClass('languageMedium')}
                      >
                        {PAPER_LANGUAGES.map((lang) => (
                          <option key={lang} value={lang}>{lang}</option>
                        ))}
                      </select>
                      {renderFieldError('languageMedium')}
                    </div>
                  </div>
                </div>

                {/* Section 3: Fee & Payment */}
                <div className="border-t border-slate-200 pt-5">
                  <div className="mb-4 flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#2E1065] text-xs font-black text-white">
                      3
                    </span>
                    <h2 className="text-sm font-black text-[#1E1B4B]">Examination Fee &amp; Payment</h2>
                  </div>

                  {!isPaidExam ? (
                    <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/75 px-4 py-3 text-xs font-bold text-emerald-900">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" />
                      <span>No application fee is required for this examination (Free / ₹0).</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-5 rounded-xl border-2 border-[#5B21B6]/20 bg-purple-50/30 p-4 md:grid-cols-[200px_1fr]">
                      <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-3 text-center">
                        <div
                          className="h-36 w-36"
                          dangerouslySetInnerHTML={{ __html: qrSvgMarkup }}
                        />
                        <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-extrabold text-[#2E1065]">
                          <QrCode className="h-3.5 w-3.5" /> Scan &amp; Pay via UPI
                        </p>
                      </div>

                      <div className="space-y-3">
                        <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs sm:grid-cols-3">
                          <div>
                            <p className="text-[10px] font-bold uppercase text-slate-500">Exam Fee</p>
                            <p className="font-black text-slate-900">{formatInrFromPaise(feeBreakdown.baseFeePaise)}</p>
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase text-slate-500">Platform Fee ({feeBreakdown.platformFeePercent}%)</p>
                            <p className="font-black text-slate-900">{formatInrFromPaise(feeBreakdown.platformFeePaise)}</p>
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase text-[#15803D]">Total Payable</p>
                            <p className="text-sm font-black text-[#14532D]">{formatInrFromPaise(feeBreakdown.totalPayablePaise)}</p>
                          </div>
                        </div>

                        <p className="text-[11px] font-semibold text-slate-700">
                          Pay <strong>{formatInrFromPaise(feeBreakdown.totalPayablePaise)}</strong> to UPI ID{' '}
                          <span className="font-mono font-bold text-[#5B21B6]">{upiId}</span> ({upiPayeeName}) and enter the 12-digit UTR / Transaction ID below.
                        </p>

                        <div>
                          <label htmlFor="exam-input-utr" className={`${labelRow} mb-1`}>
                            UPI UTR / Transaction ID <span className="text-rose-600">*</span>
                          </label>
                          <input
                            id="exam-input-utr"
                            maxLength={40}
                            value={utrNumber}
                            onChange={(e) => {
                              setUtrNumber(e.target.value.toUpperCase());
                              clearFieldError('utrNumber');
                            }}
                            placeholder="Enter 12-digit UPI UTR / Reference Number"
                            className={inputClass('utrNumber', 'font-mono uppercase')}
                          />
                          {renderFieldError('utrNumber')}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Declaration */}
                <div>
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border-2 p-3.5 text-xs transition ${
                      fieldErrors.declarationAccepted
                        ? 'border-rose-500 bg-rose-50/70 text-rose-900'
                        : 'border-slate-200 bg-slate-50/90 text-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={declarationAccepted}
                      onChange={(e) => {
                        setDeclarationAccepted(e.target.checked);
                        clearFieldError('declarationAccepted');
                      }}
                      className="mt-0.5 h-4 w-4 rounded accent-[#15803D]"
                    />
                    <span>
                      I hereby declare that all details entered in this examination application are true and correct to the best of my knowledge.{' '}
                      <span className="font-black text-rose-600">*</span>
                    </span>
                  </label>
                  {renderFieldError('declarationAccepted')}
                </div>

                {/* Submit & Reset */}
                <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-w-52 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#15803D] via-[#166534] to-[#2E1065] px-7 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Submitting Application…
                      </>
                    ) : (
                      <>
                        <ClipboardCheck className="h-4 w-4" />
                        Submit Exam Application
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleReset}
                    className="inline-flex min-w-36 items-center justify-center gap-1.5 rounded-xl border-2 border-[#5B21B6]/40 bg-white px-6 py-3 text-sm font-extrabold text-[#4C1D95] transition hover:bg-purple-50 disabled:opacity-60"
                  >
                    <RotateCcw className="h-4 w-4" /> Reset
                  </button>
                </div>
              </form>
            ) : (
              /* Receipt Screen */
              <div className="mx-auto max-w-3xl space-y-6 py-4">
                <div className="text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-[#15803D] shadow-xs">
                    <CheckCircle2 className="h-9 w-9" />
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-[#15803D]">
                    Official Acknowledgement Receipt
                  </span>
                  <h2 className="mt-2 text-2xl font-black text-[#14532D] sm:text-3xl">
                    Exam Application Submitted!
                  </h2>
                  <p className="mt-1 text-xs font-medium text-slate-600">
                    {receipt.emailDelivery === 'sent'
                      ? 'Your confirmation PDF has been emailed to your registered address.'
                      : 'Save your Application Number below for future reference, OTR linking, and admit card download.'}
                  </p>
                </div>

                {/* Application Number Banner */}
                <div className="rounded-2xl border-2 border-[#15803D]/30 bg-gradient-to-br from-emerald-50 via-white to-purple-50/60 p-5 text-center shadow-xs">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803D]">
                    Application Number
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-2.5">
                    <span className="font-mono text-2xl font-black tracking-wider text-[#1E1B4B] sm:text-3xl">
                      {receipt.applicationNumber}
                    </span>
                    <button
                      type="button"
                      onClick={copyAppNo}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#15803D]/30 bg-white px-3 py-1.5 text-xs font-bold text-[#15803D] shadow-2xs transition hover:bg-emerald-50 print:hidden"
                    >
                      <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#5B21B6]/30 bg-white px-3 py-1.5 text-xs font-bold text-[#5B21B6] shadow-2xs transition hover:bg-purple-50 print:hidden"
                    >
                      <Printer className="h-3.5 w-3.5" /> Print Receipt
                    </button>
                  </div>
                </div>

                {/* 2-Column Application Summary Grid */}
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
                  <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#1E1B4B]">
                      Application Summary
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 divide-y divide-slate-100 text-xs sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    <div className="divide-y divide-slate-100">
                      <div className="flex items-center justify-between gap-3 px-5 py-3">
                        <span className="font-semibold text-slate-500">Examination</span>
                        <span className="text-right font-black text-[#1E1B4B]">
                          {receipt.examName} ({receipt.examCode})
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 px-5 py-3">
                        <span className="font-semibold text-slate-500">Candidate Name</span>
                        <span className="text-right font-bold text-slate-900">{candidateName}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 px-5 py-3">
                        <span className="font-semibold text-slate-500">Father / Guardian</span>
                        <span className="text-right font-bold text-slate-900">{fatherName}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 px-5 py-3">
                        <span className="font-semibold text-slate-500">DOB / Gender / Category</span>
                        <span className="text-right font-bold text-slate-900">
                          {dateOfBirth} · {gender} · {category}
                        </span>
                      </div>
                    </div>
                    <div className="divide-y divide-slate-100">
                      <div className="flex items-center justify-between gap-3 px-5 py-3">
                        <span className="font-semibold text-slate-500">Registered Email</span>
                        <span className="text-right font-bold text-slate-900 break-all">
                          {email.trim().toLowerCase()}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 px-5 py-3">
                        <span className="font-semibold text-slate-500">Registered Mobile</span>
                        <span className="text-right font-mono font-bold text-slate-900">
                          +91 {phone.replace(/\D/g, '').slice(-10)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 px-5 py-3">
                        <span className="font-semibold text-slate-500">Exam Centers (1st / 2nd)</span>
                        <span className="text-right font-bold text-slate-900">
                          {firstCityPreference} / {secondCityPreference}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 px-5 py-3">
                        <span className="font-semibold text-slate-500">Medium &amp; Fee</span>
                        <span className="text-right font-bold text-[#14532D]">
                          {languageMedium} · {receipt.feeLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Student Portal & OTR Auto-Link Callout */}
                <div className="rounded-2xl border-2 border-[#5B21B6]/20 bg-gradient-to-r from-purple-50/80 via-white to-emerald-50/70 p-5 shadow-2xs print:hidden">
                  <div className="flex flex-col items-center gap-3 text-center">
                    <div className="inline-flex items-center gap-2 text-sm font-black text-[#2E1065]">
                      <ShieldCheck className="h-4 w-4 text-[#15803D]" />
                      Access Your Student Portal &amp; Admit Card
                    </div>
                    <p className="max-w-xl text-xs font-medium text-slate-600">
                      Register for OTR or login using the same email (<strong>{email.trim().toLowerCase()}</strong>) or mobile number (<strong>{phone.replace(/\D/g, '').slice(-10)}</strong>) — this exam registration will automatically appear in your Student Portal dashboard.
                    </p>
                    <div className="flex flex-wrap justify-center gap-3 pt-1">
                      {onSwitchToOtr && (
                        <button
                          type="button"
                          onClick={triggerOtrSwitch}
                          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#15803D] px-6 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110"
                        >
                          <UserPlus className="h-4 w-4" />
                          Complete OTR Registration (Auto-Link Exam)
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      )}
                      <a
                        href={studentLoginHref}
                        className="inline-flex items-center gap-2 rounded-xl border-2 border-[#15803D] bg-white px-5 py-3 text-xs font-black text-[#14532D] shadow-xs transition hover:bg-emerald-50"
                      >
                        <LogIn className="h-4 w-4" />
                        Already Have OTR? Login to Portal
                      </a>
                      <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
                      >
                        Back to Website
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {!brandingRemoved && (
            <div className="relative z-10 border-t border-slate-200 bg-slate-50/90 px-4 py-3.5 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 opacity-80">
                  <img src="/assets/eltnoy-logo.png" alt="ELTNOY" className="h-6 w-auto object-contain" />
                  <div className="leading-tight">
                    <p className="text-[11px] font-black tracking-wide text-[#2E1065]">
                      ELTNOY · Official Examination &amp; Registration Platform
                    </p>
                    <p className="text-[10px] font-medium text-slate-500">
                      Online Examination Application powered by ELTNOY Technology Pvt Ltd
                    </p>
                  </div>
                </div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  ELTNOY VERIFIED EXAM FORM
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

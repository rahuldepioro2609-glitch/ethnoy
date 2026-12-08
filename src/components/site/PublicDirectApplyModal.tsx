// Full-Page Official Student One Time Registration (OTR) Form Portal.
// Opens as a full-page official registration form (not a small popup) when clicking "Apply Now"
// on any published exam, scholarship, free education, or job form. Features the Institute's
// official letterhead on top, a subtle ELTNOY watermark behind & below the form sheet, and
// generates a Registration Number (OTR-2026-XXXXXX) emailed to the candidate for immediate login.
import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  Home,
  IdCard,
  Lock,
  LogIn,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  ShieldCheck,
  Upload,
  User,
  Users,
} from 'lucide-react';

export type DirectApplyTarget =
  | {
      kind: 'exam';
      examCode: string;
      title: string;
      category?: string;
      mode?: string;
      deadline?: string;
      feeRupees: number;
    }
  | {
      kind: 'program';
      programType: 'scholarship' | 'free_education' | 'job';
      title: string;
      formId?: string;
      subtitle?: string;
      deadline?: string;
    };

interface PublicDirectApplyModalProps {
  target: DirectApplyTarget | null;
  siteSlug?: string;
  organizationName: string;
  organizationLogoUrl?: string | null;
  organizationTagline?: string;
  organizationAddress?: string;
  organizationRegCode?: string;
  brandingRemoved?: boolean;
  paymentGateway?: { upiId: string; upiPayeeName: string };
  studentLoginHref: string;
  onClose: () => void;
}

interface OtrReceipt {
  registrationNumber: string;
  studentName: string;
  email: string;
  mobile: string;
  organizationName: string;
  emailDelivery?: string;
}

const INDIAN_STATES = [
  'Madhya Pradesh', 'Uttar Pradesh', 'Rajasthan', 'Maharashtra', 'Delhi',
  'Bihar', 'Gujarat', 'Haryana', 'Karnataka', 'West Bengal', 'Tamil Nadu',
  'Telangana', 'Andhra Pradesh', 'Chhattisgarh', 'Jharkhand', 'Odisha',
  'Punjab', 'Uttarakhand', 'Himachal Pradesh', 'Assam', 'Kerala', 'Goa',
  'Jammu & Kashmir', 'Chandigarh', 'Other',
];

const CLASS_OPTIONS = [
  'Class 6th', 'Class 7th', 'Class 8th', 'Class 9th', 'Class 10th',
  'Class 11th', 'Class 12th', 'ITI / Diploma', 'Undergraduate (BA / BSc / BCom / BTech)',
  'Postgraduate (MA / MSc / MCom / MTech)', 'Competitive / Scholarship Exam', 'Other',
];

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'IN';

export const PublicDirectApplyModal: React.FC<PublicDirectApplyModalProps> = ({
  target,
  siteSlug,
  organizationName,
  organizationLogoUrl,
  organizationTagline,
  organizationAddress,
  organizationRegCode,
  brandingRemoved = false,
  studentLoginHref,
  onClose,
}) => {
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [mobile, setMobile] = useState('');
  const [alternateMobile, setAlternateMobile] = useState('');
  const [email, setEmail] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [category, setCategory] = useState<'General' | 'OBC-NCL' | 'SC' | 'ST' | 'Gen-EWS' | ''>('');
  const [classOrCourse, setClassOrCourse] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [stateName, setStateName] = useState('Madhya Pradesh');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [photoName, setPhotoName] = useState('');
  const [idProofName, setIdProofName] = useState('');
  const [declarationAccepted, setDeclarationAccepted] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<OtrReceipt | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!target) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [target]);

  if (!target) return null;

  const handleReset = () => {
    setFullName('');
    setGender('Male');
    setDateOfBirth('');
    setMobile('');
    setAlternateMobile('');
    setEmail('');
    setAadhaarNumber('');
    setFatherName('');
    setMotherName('');
    setCategory('');
    setClassOrCourse('');
    setInstitutionName('');
    setStateName('Madhya Pradesh');
    setDistrict('');
    setCity('');
    setAddress('');
    setPinCode('');
    setPassword('');
    setConfirmPassword('');
    setReferralCode('');
    setPhotoName('');
    setIdProofName('');
    setDeclarationAccepted(false);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!siteSlug) {
      setError('OTR registration is active on the live published website.');
      return;
    }
    const aadhaarDigits = aadhaarNumber.replace(/[\s-]/g, '');
    if (!/^\d{12}$/.test(aadhaarDigits)) {
      setError('Please enter a valid 12-digit Aadhaar number.');
      return;
    }
    if (!/^\d{6}$/.test(pinCode.trim())) {
      setError('Please enter a valid 6-digit PIN code.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Create Password and Confirm Password do not match.');
      return;
    }
    if (!declarationAccepted) {
      setError('Please tick the declaration checkbox to complete registration.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`/api/public/sites/${encodeURIComponent(siteSlug)}/otr-register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          gender,
          dateOfBirth,
          mobile: mobile.trim(),
          alternateMobile: alternateMobile.trim(),
          email: email.trim(),
          aadhaarNumber: aadhaarDigits,
          fatherName: fatherName.trim(),
          motherName: motherName.trim(),
          category,
          classOrCourse,
          institutionName: institutionName.trim(),
          state: stateName,
          district: district.trim(),
          city: city.trim(),
          address: address.trim(),
          pinCode: pinCode.trim(),
          password,
          referralCode: referralCode.trim(),
          declarationAccepted: true,
          examCode: target.kind === 'exam' ? target.examCode : '',
          programTitle: target.title,
        }),
      });
      const body = (await res.json()) as {
        registration?: OtrReceipt;
        error?: string;
      };
      if (!res.ok || !body.registration) {
        throw new Error(body.error || 'Could not complete OTR registration.');
      }
      setReceipt(body.registration);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not complete OTR registration.');
    } finally {
      setBusy(false);
    }
  };

  const loginWithRegHref = receipt
    ? `${studentLoginHref}${studentLoginHref.includes('?') ? '&' : '?'}reg=${encodeURIComponent(receipt.registrationNumber)}`
    : studentLoginHref;

  const copyRegNo = () => {
    if (!receipt) return;
    navigator.clipboard?.writeText(receipt.registrationNumber).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const fieldInput =
    'w-full rounded-lg border border-slate-300 bg-white/95 px-3 py-2 text-xs font-medium text-slate-900 shadow-2xs focus:border-[#5B21B6] focus:outline-hidden focus:ring-2 focus:ring-[#5B21B6]/20';
  const labelRow = 'flex items-center gap-1.5 text-xs font-extrabold text-slate-800';

  return (
    <div
      role="region"
      aria-label="Student One Time Registration Form Page"
      className="fixed inset-0 z-50 overflow-y-auto bg-[#EEF2F7] text-slate-900"
    >
      {/* Top Full-Page Navigation Strip */}
      <div className="sticky top-0 z-20 border-b border-slate-200 bg-[#240B52] text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to {organizationName}
          </button>
          <div className="flex items-center gap-3">
            <span className="hidden text-[11px] font-semibold text-purple-200 sm:inline">
              Official Online Registration Form
            </span>
            <a
              href={studentLoginHref}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#166534]"
            >
              <LogIn className="h-3.5 w-3.5" /> Already Registered? Login
            </a>
          </div>
        </div>
      </div>

      {/* Main Full-Page Official Form Sheet */}
      <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
        <div className="relative overflow-hidden rounded-2xl border-2 border-[#2E1065]/20 bg-white shadow-xl">
          {/* Top Accent Ribbon */}
          <div className="h-2 w-full bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#15803D]" aria-hidden="true" />

          {/* Background ELTNOY Watermark behind the entire form sheet */}
          {!brandingRemoved && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center overflow-hidden select-none"
            >
              <div className="-rotate-24 flex flex-col items-center justify-center opacity-[0.06]">
                <img
                  src="/assets/eltnoy-logo.png"
                  alt=""
                  className="h-44 w-auto object-contain grayscale sm:h-60"
                />
                <span className="mt-2 text-5xl font-black tracking-[0.28em] text-[#2E1065] sm:text-7xl">
                  ELTNOY
                </span>
                <span className="mt-1 text-xs font-extrabold uppercase tracking-[0.35em] text-[#15803D] sm:text-sm">
                  OFFICIAL EXAMINATION &amp; REGISTRATION PORTAL
                </span>
              </div>
            </div>
          )}

          {/* 1. Official Institute Letterhead Header (Top of Form) */}
          <div className="relative z-10 border-b-2 border-slate-200 bg-gradient-to-b from-purple-50/60 via-white to-white px-4 py-5 sm:px-8">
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
                    Official Student Application &amp; OTR Portal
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

              <div className="shrink-0 rounded-xl border border-[#5B21B6]/25 bg-purple-50/70 px-4 py-2.5 text-center sm:text-right">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#5B21B6]">
                  Applying For
                </p>
                <p className="mt-0.5 text-sm font-black text-[#1E1B4B]">{target.title}</p>
                {target.kind === 'exam' && (
                  <p className="mt-0.5 font-mono text-[11px] font-bold text-[#15803D]">
                    {target.examCode}{target.deadline ? ` · Last Date: ${target.deadline}` : ''}
                  </p>
                )}
                {target.kind === 'program' && target.deadline && (
                  <p className="mt-0.5 text-[11px] font-bold text-[#15803D]">
                    Last Date: {target.deadline}
                  </p>
                )}
              </div>
            </div>

            {/* OTR Pill Title Bar matching reference screenshot */}
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-200/80 pt-4">
              <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#4C1D95] px-5 py-2 text-sm font-black text-white shadow-sm sm:text-base">
                <FileText className="h-4 w-4 text-[#FACC15]" />
                Student One Time Registration Form
              </span>
              <span className="hidden h-0.5 flex-1 bg-[#15803D]/70 md:inline-block" aria-hidden="true" />
              <p className="text-xs font-extrabold text-slate-700">
                Please fill in the following details to create your student profile.
              </p>
            </div>
          </div>

          {/* 2. Form Body */}
          <div className="relative z-10 px-4 py-6 sm:px-8">
            {error && (
              <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
                {error}
              </div>
            )}

            {!receipt ? (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-950">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#15803D]" />
                    <span>
                      OTR सबमिट करने के बाद आपका <strong>Registration Number</strong> ईमेल पर आएगा। उसी Registration Number और Password से लॉगिन करके आप <strong>Test Category, Exam Center और Paper Language</strong> चुन पाएंगे।
                    </span>
                  </div>
                </div>

                {/* Official 2-column form layout */}
                <div className="grid grid-cols-1 gap-x-8 gap-y-3.5 lg:grid-cols-2">
                  {/* Row 1: Full Name | Gender */}
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label className={labelRow}><User className="h-4 w-4 text-[#5B21B6]" /> Student Full Name <span className="text-rose-600">*</span></label>
                    <input required minLength={2} maxLength={160} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Enter student's full name (as per official records)" className={fieldInput} />
                  </div>
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[185px_1fr]">
                    <span className={labelRow}><Users className="h-4 w-4 text-[#5B21B6]" /> Gender <span className="text-rose-600">*</span></span>
                    <div className="flex flex-wrap items-center gap-6 py-1">
                      {(['Male', 'Female', 'Other'] as const).map((g) => (
                        <label key={g} className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-800">
                          <input type="radio" name="otr-gender" checked={gender === g} onChange={() => setGender(g)} className="h-4 w-4 accent-[#5B21B6]" />
                          {g}
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Row 2: DOB | Alternate Mobile */}
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label className={labelRow}><Calendar className="h-4 w-4 text-[#5B21B6]" /> Date of Birth <span className="text-rose-600">*</span></label>
                    <input required type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className={fieldInput} />
                  </div>
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label className={labelRow}><Phone className="h-4 w-4 text-[#5B21B6]" /> Alternate Mobile Number</label>
                    <input type="tel" maxLength={20} value={alternateMobile} onChange={(e) => setAlternateMobile(e.target.value)} placeholder="Enter alternate mobile number (optional)" className={fieldInput} />
                  </div>

                  {/* Row 3: Mobile | Aadhaar */}
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label className={labelRow}><Phone className="h-4 w-4 text-[#5B21B6]" /> Mobile Number <span className="text-rose-600">*</span></label>
                    <input required type="tel" maxLength={20} value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Enter 10-digit mobile number" className={fieldInput} />
                  </div>
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label className={labelRow}><IdCard className="h-4 w-4 text-[#5B21B6]" /> Aadhaar Number <span className="text-rose-600">*</span></label>
                    <input required inputMode="numeric" maxLength={14} value={aadhaarNumber} onChange={(e) => setAadhaarNumber(e.target.value.replace(/[^0-9\s-]/g, ''))} placeholder="Enter 12-digit Aadhaar number" className={fieldInput} />
                  </div>

                  {/* Row 4: Email | Category */}
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label className={labelRow}><Mail className="h-4 w-4 text-[#5B21B6]" /> Email Address <span className="text-rose-600">*</span></label>
                    <input required type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email address" className={fieldInput} />
                  </div>
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label className={labelRow}><Users className="h-4 w-4 text-[#5B21B6]" /> Category <span className="text-rose-600">*</span></label>
                    <select required value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className={fieldInput}>
                      <option value="">Select category (General / OBC / SC / ST / EWS)</option>
                      <option value="General">General</option>
                      <option value="OBC-NCL">OBC / OBC-NCL</option>
                      <option value="SC">SC</option>
                      <option value="ST">ST</option>
                      <option value="Gen-EWS">EWS / Gen-EWS</option>
                    </select>
                  </div>

                  {/* Row 5: Father's Name | School / College Name */}
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label className={labelRow}><User className="h-4 w-4 text-[#5B21B6]" /> Father&apos;s Name <span className="text-rose-600">*</span></label>
                    <input required minLength={2} maxLength={120} value={fatherName} onChange={(e) => setFatherName(e.target.value)} placeholder="Enter father's full name" className={fieldInput} />
                  </div>
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label className={labelRow}><Building2 className="h-4 w-4 text-[#5B21B6]" /> School / College Name <span className="text-rose-600">*</span></label>
                    <input required minLength={2} maxLength={160} value={institutionName} onChange={(e) => setInstitutionName(e.target.value)} placeholder="Enter school / college / institute name" className={fieldInput} />
                  </div>

                  {/* Row 6: Mother's Name | District */}
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label className={labelRow}><User className="h-4 w-4 text-[#5B21B6]" /> Mother&apos;s Name <span className="text-rose-600">*</span></label>
                    <input required minLength={2} maxLength={120} value={motherName} onChange={(e) => setMotherName(e.target.value)} placeholder="Enter mother's full name" className={fieldInput} />
                  </div>
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label className={labelRow}><MapPin className="h-4 w-4 text-[#5B21B6]" /> District <span className="text-rose-600">*</span></label>
                    <input required minLength={2} maxLength={80} value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Enter district (e.g. Indore, Morena)" className={fieldInput} />
                  </div>

                  {/* Row 7: Class / Course | Full Address */}
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label className={labelRow}><GraduationCap className="h-4 w-4 text-[#5B21B6]" /> Class / Course <span className="text-rose-600">*</span></label>
                    <select required value={classOrCourse} onChange={(e) => setClassOrCourse(e.target.value)} className={fieldInput}>
                      <option value="">Select class / course</option>
                      {CLASS_OPTIONS.map((cls) => (
                        <option key={cls} value={cls}>{cls}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr] lg:row-span-2">
                    <label className={`${labelRow} pt-1.5`}><Home className="h-4 w-4 text-[#5B21B6]" /> Full Address <span className="text-rose-600">*</span></label>
                    <div>
                      <textarea
                        required
                        minLength={5}
                        maxLength={250}
                        rows={3}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Enter your full address (House No., Street, Area, Landmark, etc.)"
                        className={fieldInput}
                      />
                      <p className="mt-0.5 text-right text-[10px] font-semibold text-slate-400">{address.length} / 250</p>
                    </div>
                  </div>

                  {/* Row 8: State */}
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label className={labelRow}><MapPin className="h-4 w-4 text-[#5B21B6]" /> State <span className="text-rose-600">*</span></label>
                    <select required value={stateName} onChange={(e) => setStateName(e.target.value)} className={fieldInput}>
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>

                  {/* Row 9: City | PIN Code */}
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label className={labelRow}><MapPin className="h-4 w-4 text-[#5B21B6]" /> City <span className="text-rose-600">*</span></label>
                    <input required minLength={2} maxLength={80} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Enter city / town / village" className={fieldInput} />
                  </div>
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label className={labelRow}><Mail className="h-4 w-4 text-[#5B21B6]" /> PIN Code <span className="text-rose-600">*</span></label>
                    <input required inputMode="numeric" maxLength={6} value={pinCode} onChange={(e) => setPinCode(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Enter 6-digit PIN code" className={fieldInput} />
                  </div>

                  {/* Row 10: Create Password | Confirm Password */}
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label className={labelRow}><Lock className="h-4 w-4 text-[#5B21B6]" /> Create Password <span className="text-rose-600">*</span></label>
                    <div className="relative">
                      <input
                        required
                        minLength={8}
                        maxLength={128}
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create a password (min. 8 characters)"
                        className={`${fieldInput} pr-9`}
                      />
                      <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label="Toggle password" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800">
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label className={labelRow}><Lock className="h-4 w-4 text-[#5B21B6]" /> Confirm Password <span className="text-rose-600">*</span></label>
                    <div className="relative">
                      <input
                        required
                        minLength={8}
                        maxLength={128}
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter the password to confirm"
                        className={`${fieldInput} pr-9`}
                      />
                      <button type="button" onClick={() => setShowConfirmPassword((v) => !v)} aria-label="Toggle confirm password" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800">
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Referral & Document Uploads row */}
                <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 lg:grid-cols-3">
                  <div>
                    <label className={`${labelRow} mb-1.5`}><Users className="h-4 w-4 text-[#5B21B6]" /> Referral Code (Optional)</label>
                    <input maxLength={40} value={referralCode} onChange={(e) => setReferralCode(e.target.value.toUpperCase())} placeholder="Enter referral code (if any)" className={fieldInput} />
                  </div>
                  <div>
                    <span className={`${labelRow} mb-1.5`}>Upload Passport Size Photo <span className="text-[10px] font-normal text-slate-500">(JPG/PNG, max 2 MB)</span></span>
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[#5B21B6]/35 bg-purple-50/40 px-3 py-2.5 text-xs font-bold text-[#4C1D95] hover:bg-purple-50">
                      <Upload className="h-4 w-4" />
                      <span className="truncate">{photoName || 'Choose File or Drag & Drop'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f && f.size > 2 * 1024 * 1024) {
                            setError('Passport photo must be under 2 MB.');
                            return;
                          }
                          setPhotoName(f ? f.name : '');
                        }}
                      />
                    </label>
                  </div>
                  <div>
                    <span className={`${labelRow} mb-1.5`}>Upload ID Proof / Student Proof <span className="text-[10px] font-normal text-slate-500">(JPG/PNG/PDF, max 5 MB)</span></span>
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[#5B21B6]/35 bg-purple-50/40 px-3 py-2.5 text-xs font-bold text-[#4C1D95] hover:bg-purple-50">
                      <Upload className="h-4 w-4" />
                      <span className="truncate">{idProofName || 'Choose File or Drag & Drop'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,application/pdf"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f && f.size > 5 * 1024 * 1024) {
                            setError('ID proof must be under 5 MB.');
                            return;
                          }
                          setIdProofName(f ? f.name : '');
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* Declaration */}
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={declarationAccepted}
                    onChange={(e) => setDeclarationAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-[#15803D]"
                  />
                  <span>
                    I hereby declare that the information provided by me is true, complete and correct to the best of my knowledge.
                    I have read and agree to the <strong className="text-[#5B21B6]">Terms &amp; Conditions</strong> of <strong>{organizationName}</strong> for registration.
                  </span>
                </label>

                {/* Register Now & Reset buttons */}
                <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-w-48 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#15803D] to-[#16A34A] px-7 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
                  >
                    <ClipboardCheck className="h-4 w-4" />
                    {busy ? 'Registering…' : 'Register Now'}
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex min-w-36 items-center justify-center gap-1.5 rounded-xl border-2 border-[#5B21B6]/40 bg-white px-6 py-3 text-sm font-extrabold text-[#4C1D95] transition hover:bg-purple-50"
                  >
                    <RotateCcw className="h-4 w-4" /> Reset
                  </button>
                </div>
              </form>
            ) : (
              /* Success Screen with Registration Number & Direct Login CTA */
              <div className="mx-auto max-w-xl space-y-5 py-6 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-[#15803D]">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-[#14532D]">OTR Registration Successful!</h2>
                  <p className="mt-1 text-xs text-slate-600">
                    {receipt.emailDelivery === 'sent'
                      ? `Your Registration Number has been emailed to ${receipt.email}.`
                      : `Your OTR profile is active for ${receipt.organizationName}. Save your Registration Number below.`}
                  </p>
                </div>

                <div className="rounded-2xl border-2 border-[#5B21B6]/30 bg-gradient-to-br from-purple-50 to-emerald-50/50 p-6">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#5B21B6]">Your Registration Number (Login ID)</p>
                  <div className="mt-2 flex items-center justify-center gap-2">
                    <span className="font-mono text-2xl font-black tracking-wider text-[#1E1B4B]">
                      {receipt.registrationNumber}
                    </span>
                    <button
                      type="button"
                      onClick={copyRegNo}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#5B21B6]/30 bg-white px-2.5 py-1.5 text-xs font-bold text-[#4C1D95] hover:bg-purple-50"
                    >
                      <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-slate-600">
                    Candidate: <strong>{receipt.studentName}</strong> · Email: <strong>{receipt.email}</strong>
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-left text-xs text-emerald-950 space-y-1.5">
                  <p className="font-extrabold text-[#14532D]">Next Step (Login &amp; Choose Exam Details):</p>
                  <p>1. Click <strong>Login Now</strong> below and sign in using <strong>{receipt.registrationNumber}</strong> and the password you just created.</p>
                  <p>2. Select your <strong>Test Category</strong>, <strong>Exam Center</strong>, and <strong>Paper Language</strong> (Hindi / English / Regional).</p>
                  <p>3. Your selected Paper Language will appear on your Student Panel and your Online Exam will automatically open in that exact language.</p>
                </div>

                <div className="flex flex-wrap justify-center gap-3 pt-1">
                  <a
                    href={loginWithRegHref}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2E1065] to-[#15803D] px-6 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110"
                  >
                    <LogIn className="h-4 w-4" />
                    Login Now to Select Test Category, Center &amp; Language
                    <ArrowRight className="h-4 w-4" />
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
            )}
          </div>

          {/* 3. Official ELTNOY Watermark Footer Strip (Bottom of Form Sheet) */}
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
                      Secured One Time Registration (OTR) powered by ELTNOY Technology Pvt Ltd
                    </p>
                  </div>
                </div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  ELTNOY VERIFIED FORM SHEET
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

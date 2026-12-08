// Student One Time Registration (OTR) Modal Form.
// Opens directly when clicking "Apply Now" on any published exam, scholarship, free education,
// or job form. Creates an active candidate account with a generated Registration Number
// (OTR-2026-XXXXXX), emails the Registration Number to the candidate, and lets them log in
// immediately with Registration Number + Password to choose Test Category, Exam Center, and Paper Language.
import React, { useState } from 'react';
import {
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
  X,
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

export const PublicDirectApplyModal: React.FC<PublicDirectApplyModalProps> = ({
  target,
  siteSlug,
  organizationName,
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
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#5B21B6] focus:outline-hidden focus:ring-2 focus:ring-[#5B21B6]/20';
  const labelRow = 'flex items-center gap-1.5 text-xs font-extrabold text-slate-800';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Student One Time Registration Form"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/75 p-2 backdrop-blur-xs sm:p-5"
      onClick={onClose}
    >
      <div
        className="my-4 w-full max-w-5xl overflow-hidden rounded-2xl border-2 border-[#5B21B6]/25 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top OTR Banner matching screenshot */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-white via-purple-50/40 to-emerald-50/40 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#4C1D95] px-4 py-2 text-sm font-black text-white shadow-sm sm:text-base">
              <FileText className="h-4 w-4 text-[#FACC15]" />
              Student One Time Registration Form (OTR)
            </span>
            <span className="hidden h-0.5 w-8 bg-[#15803D] md:inline-block" aria-hidden="true" />
            <p className="text-xs font-bold text-slate-700">
              Fill your details for <strong>{organizationName}</strong> · {target.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close OTR form"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6">
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-800">
              {error}
            </div>
          )}

          {!receipt ? (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>
                    After submitting OTR, your <strong>Registration Number</strong> will be sent to your email. Login with that Registration Number &amp; password to select <strong>Test Category, Exam Center &amp; Paper Language</strong>.
                  </span>
                </div>
                <a href={studentLoginHref} className="shrink-0 font-black text-[#5B21B6] underline">
                  Already have OTR? Login →
                </a>
              </div>

              {/* 2-column grid matching screenshot */}
              <div className="grid grid-cols-1 gap-x-6 gap-y-3 lg:grid-cols-2">
                {/* Row 1: Full Name | Gender */}
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[165px_1fr]">
                  <label className={labelRow}><User className="h-4 w-4 text-[#5B21B6]" /> Student Full Name <span className="text-rose-600">*</span></label>
                  <input required minLength={2} maxLength={160} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Enter student's full name (as per official records)" className={fieldInput} />
                </div>
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                  <span className={labelRow}><Users className="h-4 w-4 text-[#5B21B6]" /> Gender <span className="text-rose-600">*</span></span>
                  <div className="flex flex-wrap items-center gap-5 py-1">
                    {(['Male', 'Female', 'Other'] as const).map((g) => (
                      <label key={g} className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-800">
                        <input type="radio" name="otr-gender" checked={gender === g} onChange={() => setGender(g)} className="h-4 w-4 accent-[#5B21B6]" />
                        {g}
                      </label>
                    ))}
                  </div>
                </div>

                {/* Row 2: DOB | Alternate Mobile */}
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[165px_1fr]">
                  <label className={labelRow}><Calendar className="h-4 w-4 text-[#5B21B6]" /> Date of Birth <span className="text-rose-600">*</span></label>
                  <input required type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className={fieldInput} />
                </div>
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                  <label className={labelRow}><Phone className="h-4 w-4 text-[#5B21B6]" /> Alternate Mobile Number</label>
                  <input type="tel" maxLength={20} value={alternateMobile} onChange={(e) => setAlternateMobile(e.target.value)} placeholder="Enter alternate mobile number (optional)" className={fieldInput} />
                </div>

                {/* Row 3: Mobile | Aadhaar */}
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[165px_1fr]">
                  <label className={labelRow}><Phone className="h-4 w-4 text-[#5B21B6]" /> Mobile Number <span className="text-rose-600">*</span></label>
                  <input required type="tel" maxLength={20} value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Enter 10-digit mobile number" className={fieldInput} />
                </div>
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                  <label className={labelRow}><IdCard className="h-4 w-4 text-[#5B21B6]" /> Aadhaar Number <span className="text-rose-600">*</span></label>
                  <input required inputMode="numeric" maxLength={14} value={aadhaarNumber} onChange={(e) => setAadhaarNumber(e.target.value.replace(/[^0-9\s-]/g, ''))} placeholder="Enter 12-digit Aadhaar number" className={fieldInput} />
                </div>

                {/* Row 4: Email | Category */}
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[165px_1fr]">
                  <label className={labelRow}><Mail className="h-4 w-4 text-[#5B21B6]" /> Email Address <span className="text-rose-600">*</span></label>
                  <input required type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email address" className={fieldInput} />
                </div>
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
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
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[165px_1fr]">
                  <label className={labelRow}><User className="h-4 w-4 text-[#5B21B6]" /> Father&apos;s Name <span className="text-rose-600">*</span></label>
                  <input required minLength={2} maxLength={120} value={fatherName} onChange={(e) => setFatherName(e.target.value)} placeholder="Enter father's full name" className={fieldInput} />
                </div>
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                  <label className={labelRow}><Building2 className="h-4 w-4 text-[#5B21B6]" /> School / College Name <span className="text-rose-600">*</span></label>
                  <input required minLength={2} maxLength={160} value={institutionName} onChange={(e) => setInstitutionName(e.target.value)} placeholder="Enter school / college / institute name" className={fieldInput} />
                </div>

                {/* Row 6: Mother's Name | District */}
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[165px_1fr]">
                  <label className={labelRow}><User className="h-4 w-4 text-[#5B21B6]" /> Mother&apos;s Name <span className="text-rose-600">*</span></label>
                  <input required minLength={2} maxLength={120} value={motherName} onChange={(e) => setMotherName(e.target.value)} placeholder="Enter mother's full name" className={fieldInput} />
                </div>
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                  <label className={labelRow}><MapPin className="h-4 w-4 text-[#5B21B6]" /> District <span className="text-rose-600">*</span></label>
                  <input required minLength={2} maxLength={80} value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Enter district (e.g. Indore, Morena)" className={fieldInput} />
                </div>

                {/* Row 7: Class / Course | Full Address */}
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[165px_1fr]">
                  <label className={labelRow}><GraduationCap className="h-4 w-4 text-[#5B21B6]" /> Class / Course <span className="text-rose-600">*</span></label>
                  <select required value={classOrCourse} onChange={(e) => setClassOrCourse(e.target.value)} className={fieldInput}>
                    <option value="">Select class / course</option>
                    {CLASS_OPTIONS.map((cls) => (
                      <option key={cls} value={cls}>{cls}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr] lg:row-span-2">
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
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[165px_1fr]">
                  <label className={labelRow}><MapPin className="h-4 w-4 text-[#5B21B6]" /> State <span className="text-rose-600">*</span></label>
                  <select required value={stateName} onChange={(e) => setStateName(e.target.value)} className={fieldInput}>
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>

                {/* Row 9: City | PIN Code */}
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[165px_1fr]">
                  <label className={labelRow}><MapPin className="h-4 w-4 text-[#5B21B6]" /> City <span className="text-rose-600">*</span></label>
                  <input required minLength={2} maxLength={80} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Enter city / town / village" className={fieldInput} />
                </div>
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
                  <label className={labelRow}><Mail className="h-4 w-4 text-[#5B21B6]" /> PIN Code <span className="text-rose-600">*</span></label>
                  <input required inputMode="numeric" maxLength={6} value={pinCode} onChange={(e) => setPinCode(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Enter 6-digit PIN code" className={fieldInput} />
                </div>

                {/* Row 10: Create Password | Confirm Password */}
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[165px_1fr]">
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
                <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[175px_1fr]">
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
              <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-3.5 lg:grid-cols-3">
                <div>
                  <label className={`${labelRow} mb-1`}><Users className="h-4 w-4 text-[#5B21B6]" /> Referral Code (Optional)</label>
                  <input maxLength={40} value={referralCode} onChange={(e) => setReferralCode(e.target.value.toUpperCase())} placeholder="Enter referral code (if any)" className={fieldInput} />
                </div>
                <div>
                  <span className={`${labelRow} mb-1`}>Upload Passport Size Photo <span className="text-[10px] font-normal text-slate-500">(JPG/PNG, max 2 MB)</span></span>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[#5B21B6]/35 bg-purple-50/40 px-3 py-2 text-xs font-bold text-[#4C1D95] hover:bg-purple-50">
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
                  <span className={`${labelRow} mb-1`}>Upload ID Proof / Student Proof <span className="text-[10px] font-normal text-slate-500">(JPG/PNG/PDF, max 5 MB)</span></span>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[#5B21B6]/35 bg-purple-50/40 px-3 py-2 text-xs font-bold text-[#4C1D95] hover:bg-purple-50">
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
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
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

              {/* Register Now & Reset buttons matching screenshot */}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex min-w-44 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#15803D] to-[#16A34A] px-6 py-2.5 text-sm font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  {busy ? 'Registering…' : 'Register Now'}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex min-w-32 items-center justify-center gap-1.5 rounded-xl border-2 border-[#5B21B6]/40 bg-white px-5 py-2.5 text-sm font-extrabold text-[#4C1D95] transition hover:bg-purple-50"
                >
                  <RotateCcw className="h-4 w-4" /> Reset
                </button>
              </div>
            </form>
          ) : (
            /* Success Screen with Registration Number & Direct Login CTA */
            <div className="mx-auto max-w-xl space-y-5 py-3 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-[#15803D]">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <div>
                <h3 className="text-xl font-black text-[#14532D]">OTR Registration Successful!</h3>
                <p className="mt-1 text-xs text-slate-600">
                  {receipt.emailDelivery === 'sent'
                    ? `Your Registration Number has been emailed to ${receipt.email}.`
                    : `Your OTR profile is active for ${receipt.organizationName}. Save your Registration Number below.`}
                </p>
              </div>

              <div className="rounded-2xl border-2 border-[#5B21B6]/30 bg-gradient-to-br from-purple-50 to-emerald-50/50 p-5">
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
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

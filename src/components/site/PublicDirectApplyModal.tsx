// Full-Page Official Student One Time Registration (OTR) Form Portal.
// Opens as a full-page official registration form (not a small popup) when clicking "Apply Now"
// on any published exam, scholarship, free education, or job form. Features the Institute's
// official letterhead on top, a subtle ELTNOY watermark behind & below the form sheet, strict
// frontend + backend mandatory field validation, Photo & Signature uploads with preview,
// real Cloudflare Turnstile / Google reCAPTCHA verification, and generates a Registration
// Number (OTR-2026-XXXXXX) emailed to the candidate for immediate login.
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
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
  Image as ImageIcon,
  Loader2,
  Lock,
  LogIn,
  Mail,
  MapPin,
  PenTool,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react';
import {
  OTR_ALLOWED_IMAGE_MIMES,
  OTR_FIELD_ORDER,
  OTR_PHOTO_MAX_BYTES,
  OTR_SIGNATURE_MAX_BYTES,
  type OtrFieldErrors,
  type OtrFieldKey,
  validateOtrClientForm,
} from '../../utils/otrValidation';
import { DirectExamApplicationForm } from './DirectExamApplicationForm';
import { NgoJobApplicationForm } from './NgoJobApplicationForm';
import type { NgoRazorpayConfig } from '../../utils/razorpayCheckout';

export type DirectApplyTarget =
  | {
      kind: 'exam';
      examCode: string;
      title: string;
      category?: string;
      mode?: string;
      deadline?: string;
      feeRupees: number;
      feePaise?: number;
      upiId?: string;
      upiPayeeName?: string;
    }
  | {
      kind: 'otr';
      title: string;
      subtitle?: string;
      deadline?: string;
    }
  | {
      kind: 'program';
      programType: 'scholarship' | 'free_education' | 'job' | 'member';
      title: string;
      formId?: string;
      subtitle?: string;
      deadline?: string;
    };

export interface OtrPrefillData {
  fullName?: string;
  fatherName?: string;
  dateOfBirth?: string;
  gender?: 'Male' | 'Female' | 'Other' | '';
  category?: 'General' | 'OBC-NCL' | 'SC' | 'ST' | 'Gen-EWS' | '';
  email?: string;
  mobile?: string;
}

interface PublicDirectApplyModalProps {
  target: DirectApplyTarget | null;
  siteSlug?: string;
  preview?: boolean;
  organizationName: string;
  organizationLogoUrl?: string | null;
  organizationTagline?: string;
  organizationAddress?: string;
  organizationRegCode?: string;
  brandingRemoved?: boolean;
  paymentGateway?: { upiId: string; upiPayeeName: string };
  razorpayConfig?: NgoRazorpayConfig;
  customJobFeeInr?: number;
  studentLoginHref: string;
  onOpenStudentLogin?: (regNumber?: string) => void;
  onClose: () => void;
}

interface OtrReceipt {
  registrationNumber: string;
  studentName: string;
  email: string;
  mobile: string;
  organizationName: string;
  emailDelivery?: string;
  linkedExamApplicationsCount?: number;
  linkedProgramApplicationsCount?: number;
}

interface UploadedImageAsset {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

const INDIAN_STATES = [
  'Madhya Pradesh', 'Uttar Pradesh', 'Rajasthan', 'Maharashtra', 'Delhi',
  'Bihar', 'Gujarat', 'Haryana', 'Karnataka', 'West Bengal', 'Tamil Nadu',
  'Telangana', 'Andhra Pradesh', 'Chhattisgarh', 'Jharkhand', 'Odisha',
  'Punjab', 'Uttarakhand', 'Himachal Pradesh', 'Assam', 'Kerala', 'Goa',
  'Jammu & Kashmir', 'Chandigarh', 'Other',
];

const CLASS_OPTIONS = [
  'Class 3rd', 'Class 4th', 'Class 5th',
  'Class 6th', 'Class 7th', 'Class 8th', 'Class 9th', 'Class 10th',
  'Class 11th', 'Class 12th', 'ITI / Diploma', 'Undergraduate (BA / BSc / BCom / BTech)',
  'Postgraduate (MA / MSc / MCom / MTech)', 'Competitive / Scholarship Exam', 'Other',
];

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'IN';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file.'));
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export const PublicDirectApplyModal: React.FC<PublicDirectApplyModalProps> = ({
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
  razorpayConfig,
  customJobFeeInr,
  studentLoginHref,
  onOpenStudentLogin,
  onClose,
}) => {
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other' | ''>('');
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
  const [stateName, setStateName] = useState('');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [photoAsset, setPhotoAsset] = useState<UploadedImageAsset | null>(null);
  const [signatureAsset, setSignatureAsset] = useState<UploadedImageAsset | null>(null);
  const [declarationAccepted, setDeclarationAccepted] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<OtrFieldErrors>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<OtrReceipt | null>(null);
  const [copied, setCopied] = useState(false);
  const [switchedToOtrTarget, setSwitchedToOtrTarget] = useState<DirectApplyTarget | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const signatureInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSwitchedToOtrTarget(null);
    setReceipt(null);
    setBannerError(null);
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [target]);

  if (!target) return null;

  const activeTarget = switchedToOtrTarget ?? target;

  const handleSwitchFromExamToOtr = (prefill: OtrPrefillData) => {
    if (prefill.fullName) setFullName(prefill.fullName);
    if (prefill.fatherName) setFatherName(prefill.fatherName);
    if (prefill.dateOfBirth) setDateOfBirth(prefill.dateOfBirth);
    if (prefill.gender) setGender(prefill.gender);
    if (prefill.category) setCategory(prefill.category);
    if (prefill.email) setEmail(prefill.email);
    if (prefill.mobile) setMobile(prefill.mobile);
    setFieldErrors({});
    setBannerError(null);
    setReceipt(null);
    setSwitchedToOtrTarget({
      kind: 'otr',
      title: target.kind === 'exam' ? `OTR Registration · ${target.title}` : target.title,
      deadline: target.deadline,
    });
  };

  if (activeTarget.kind === 'exam') {
    return (
      <DirectExamApplicationForm
        target={activeTarget}
        siteSlug={siteSlug}
        preview={preview}
        organizationName={organizationName}
        organizationLogoUrl={organizationLogoUrl}
        organizationTagline={organizationTagline}
        organizationAddress={organizationAddress}
        organizationRegCode={organizationRegCode}
        brandingRemoved={brandingRemoved}
        paymentGateway={paymentGateway}
        razorpayConfig={razorpayConfig}
        studentLoginHref={studentLoginHref}
        onSwitchToOtr={handleSwitchFromExamToOtr}
        onClose={onClose}
      />
    );
  }

  if (activeTarget.kind === 'program' && activeTarget.programType === 'job') {
    return (
      <NgoJobApplicationForm
        title={activeTarget.title}
        deadline={activeTarget.deadline}
        siteSlug={siteSlug}
        preview={preview}
        organizationName={organizationName}
        organizationLogoUrl={organizationLogoUrl}
        organizationTagline={organizationTagline}
        organizationAddress={organizationAddress}
        organizationRegCode={organizationRegCode}
        brandingRemoved={brandingRemoved}
        paymentGateway={paymentGateway}
        razorpayConfig={razorpayConfig}
        customFeeInr={customJobFeeInr}
        onClose={onClose}
      />
    );
  }

  const clearFieldError = (key: OtrFieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const scrollToFirstError = (errors: OtrFieldErrors) => {
    const firstKey = OTR_FIELD_ORDER.find((key) => Boolean(errors[key]))
      ?? (Object.keys(errors)[0] as OtrFieldKey | undefined);
    if (!firstKey) return;
    requestAnimationFrame(() => {
      const el = document.getElementById(`otr-field-${firstKey}`);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const focusTarget =
        el.matches('input, select, textarea, button')
          ? el
          : (el.querySelector('input, select, textarea, button') as HTMLElement | null) ?? el;
      focusTarget.focus?.({ preventScroll: true });
    });
  };

  const handleImageFile = async (
    file: File | undefined | null,
    kind: 'photo' | 'signature',
  ) => {
    if (!file) return;
    const maxBytes = kind === 'photo' ? OTR_PHOTO_MAX_BYTES : OTR_SIGNATURE_MAX_BYTES;
    const maxMbLabel = kind === 'photo' ? '2 MB' : '1 MB';
    const label = kind === 'photo' ? 'Passport-size photograph' : 'Student signature';

    const mimeLower = (file.type || '').toLowerCase();
    const extValid = /\.(jpe?g|png)$/i.test(file.name);
    const mimeValid = (OTR_ALLOWED_IMAGE_MIMES as readonly string[]).includes(mimeLower);
    if (!mimeValid || !extValid) {
      if (kind === 'photo') setPhotoAsset(null);
      else setSignatureAsset(null);
      setFieldErrors((prev) => ({
        ...prev,
        [kind]: `${label} must be a JPG, JPEG, or PNG image file.`,
      }));
      return;
    }

    if (file.size <= 0) {
      if (kind === 'photo') setPhotoAsset(null);
      else setSignatureAsset(null);
      setFieldErrors((prev) => ({
        ...prev,
        [kind]: `${label} file is empty. Please choose a valid image.`,
      }));
      return;
    }

    if (file.size > maxBytes) {
      if (kind === 'photo') setPhotoAsset(null);
      else setSignatureAsset(null);
      setFieldErrors((prev) => ({
        ...prev,
        [kind]: `${label} exceeds the ${maxMbLabel} limit (selected: ${formatFileSize(file.size)}).`,
      }));
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const asset: UploadedImageAsset = {
        fileName: file.name,
        mimeType: mimeLower,
        sizeBytes: file.size,
        dataUrl,
      };
      if (kind === 'photo') setPhotoAsset(asset);
      else setSignatureAsset(asset);
      clearFieldError(kind);
    } catch {
      setFieldErrors((prev) => ({
        ...prev,
        [kind]: `Could not read the selected ${label.toLowerCase()}. Please try another file.`,
      }));
    }
  };

  const handleRemoveImage = (kind: 'photo' | 'signature') => {
    if (kind === 'photo') {
      setPhotoAsset(null);
      if (photoInputRef.current) photoInputRef.current.value = '';
    } else {
      setSignatureAsset(null);
      if (signatureInputRef.current) signatureInputRef.current.value = '';
    }
  };

  const handleReset = () => {
    setFullName('');
    setGender('');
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
    setStateName('');
    setDistrict('');
    setCity('');
    setAddress('');
    setPinCode('');
    setPassword('');
    setConfirmPassword('');
    setReferralCode('');
    setPhotoAsset(null);
    setSignatureAsset(null);
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (signatureInputRef.current) signatureInputRef.current.value = '';
    setDeclarationAccepted(false);
    setFieldErrors({});
    setBannerError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBannerError(null);

    if (preview) {
      setBannerError('OTR registration is active on the live published website.');
      return;
    }

    const clientErrors = validateOtrClientForm({
      fullName,
      gender,
      dateOfBirth,
      mobile,
      alternateMobile,
      email,
      aadhaarNumber,
      fatherName,
      motherName,
      category,
      classOrCourse,
      institutionName,
      state: stateName,
      district,
      city,
      address,
      pinCode,
      password,
      confirmPassword,
      referralCode,
      hasPhoto: Boolean(photoAsset),
      photoError: fieldErrors.photo,
      hasSignature: Boolean(signatureAsset),
      signatureError: fieldErrors.signature,
      declarationAccepted,
    });

    const errorCount = Object.keys(clientErrors).length;
    if (errorCount > 0) {
      setFieldErrors(clientErrors);
      setBannerError(
        errorCount === 1
          ? 'Please correct the highlighted field below before submitting.'
          : `Please complete or correct ${errorCount} highlighted mandatory fields before submitting.`,
      );
      scrollToFirstError(clientErrors);
      return;
    }

    setFieldErrors({});
    setBusy(true);
    try {
      const endpoint = siteSlug ? `/api/public/sites/${encodeURIComponent(siteSlug)}/otr-register` : '/api/public/otr-register';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          gender,
          dateOfBirth,
          mobile: mobile.replace(/\D/g, ''),
          alternateMobile: alternateMobile.trim() ? alternateMobile.replace(/\D/g, '') : '',
          email: email.trim(),
          aadhaarNumber: aadhaarNumber.replace(/[\s-]/g, ''),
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
          confirmPassword,
          referralCode: referralCode.trim(),
          photo: photoAsset
            ? {
                fileName: photoAsset.fileName,
                mimeType: photoAsset.mimeType,
                dataBase64: photoAsset.dataUrl,
              }
            : null,
          signature: signatureAsset
            ? {
                fileName: signatureAsset.fileName,
                mimeType: signatureAsset.mimeType,
                dataBase64: signatureAsset.dataUrl,
              }
            : null,
          declarationAccepted: true,
          examCode: '',
          programTitle: activeTarget.title,
        }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        registration?: OtrReceipt;
        error?: string;
        fieldErrors?: OtrFieldErrors;
      };

      if (!res.ok || !body.registration) {
        if (body.fieldErrors && Object.keys(body.fieldErrors).length > 0) {
          setFieldErrors(body.fieldErrors);
          scrollToFirstError(body.fieldErrors);
        }
        setBannerError(body.error || 'Could not complete OTR registration. Please review your details.');
        return;
      }

      setReceipt(body.registration);
    } catch (caught) {
      setBannerError(caught instanceof Error ? caught.message : 'Network error. Please check your connection and try again.');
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

  const inputClass = (key: OtrFieldKey, extra = '') =>
    `w-full rounded-lg border bg-white/95 px-3 py-2 text-xs font-medium text-slate-900 shadow-2xs transition focus:outline-hidden focus:ring-2 ${
      fieldErrors[key]
        ? 'border-rose-500 ring-1 ring-rose-500/20 focus:border-rose-600 focus:ring-rose-500/25'
        : 'border-slate-300 focus:border-[#5B21B6] focus:ring-[#5B21B6]/20'
    } ${extra}`;

  const labelRow = 'flex items-center gap-1.5 text-xs font-extrabold text-slate-800';

  const renderFieldError = (key: OtrFieldKey) =>
    fieldErrors[key] ? (
      <p role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-bold text-rose-600">
        <AlertCircle className="h-3 w-3 shrink-0" />
        {fieldErrors[key]}
      </p>
    ) : null;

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
            {onOpenStudentLogin ? (
              <button
                type="button"
                onClick={() => onOpenStudentLogin()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#166534]"
              >
                <LogIn className="h-3.5 w-3.5" /> Already Registered? Login
              </button>
            ) : (
              <a
                href={studentLoginHref}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#166534]"
              >
                <LogIn className="h-3.5 w-3.5" /> Already Registered? Login
              </a>
            )}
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
                    onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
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
                <p className="mt-0.5 text-sm font-black text-[#1E1B4B]">{activeTarget.title}</p>
                {activeTarget.deadline && (
                  <p className="mt-0.5 text-[11px] font-bold text-[#15803D]">
                    Last Date: {activeTarget.deadline}
                  </p>
                )}
              </div>
            </div>

            {/* OTR Pill Title Bar */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#4C1D95] px-5 py-2 text-sm font-black text-white shadow-sm sm:text-base">
                  <FileText className="h-4 w-4 text-[#FACC15]" />
                  Student One Time Registration Form
                </span>
                <p className="text-xs font-extrabold text-slate-700">
                  Please fill in the following details to create your student profile.
                </p>
              </div>
              <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-700">
                Fields marked with <span className="font-black text-rose-600">*</span> are mandatory
              </span>
            </div>
          </div>

          {/* 2. Form Body */}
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
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-950">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#15803D]" />
                    <span>
                      OTR सबमिट करने के बाद आपका <strong>Registration Number</strong> ईमेल पर आएगा। उसी Registration Number और Password से लॉगिन करके आप <strong>Test Category, Exam Center और Paper Language</strong> चुन पाएंगे।
                    </span>
                  </div>
                </div>

                {/* Official 2-column form layout */}
                <div className="grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-2">
                  {/* Row 1: Full Name | Gender */}
                  <div id="otr-field-fullName" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label htmlFor="otr-input-fullName" className={`${labelRow} sm:pt-2`}>
                      <User className="h-4 w-4 text-[#5B21B6]" /> Student Full Name <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <input
                        id="otr-input-fullName"
                        maxLength={160}
                        value={fullName}
                        aria-invalid={Boolean(fieldErrors.fullName)}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          clearFieldError('fullName');
                        }}
                        placeholder="Enter student's full name (as per official records)"
                        className={inputClass('fullName')}
                      />
                      {renderFieldError('fullName')}
                    </div>
                  </div>

                  <div id="otr-field-gender" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr]">
                    <span className={`${labelRow} sm:pt-2`}>
                      <Users className="h-4 w-4 text-[#5B21B6]" /> Gender <span className="text-rose-600">*</span>
                    </span>
                    <div>
                      <div
                        className={`flex flex-wrap items-center gap-6 rounded-lg border px-3 py-2 ${
                          fieldErrors.gender ? 'border-rose-500 bg-rose-50/40' : 'border-transparent'
                        }`}
                      >
                        {(['Male', 'Female', 'Other'] as const).map((g) => (
                          <label key={g} className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-800">
                            <input
                              type="radio"
                              name="otr-gender"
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

                  {/* Row 2: DOB | Alternate Mobile (Optional) */}
                  <div id="otr-field-dateOfBirth" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label htmlFor="otr-input-dob" className={`${labelRow} sm:pt-2`}>
                      <Calendar className="h-4 w-4 text-[#5B21B6]" /> Date of Birth <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <input
                        id="otr-input-dob"
                        type="date"
                        value={dateOfBirth}
                        aria-invalid={Boolean(fieldErrors.dateOfBirth)}
                        onChange={(e) => {
                          setDateOfBirth(e.target.value);
                          clearFieldError('dateOfBirth');
                        }}
                        className={inputClass('dateOfBirth')}
                      />
                      {renderFieldError('dateOfBirth')}
                    </div>
                  </div>

                  <div id="otr-field-alternateMobile" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label htmlFor="otr-input-altMobile" className={`${labelRow} sm:pt-2`}>
                      <Phone className="h-4 w-4 text-[#5B21B6]" /> Alternate Mobile Number
                    </label>
                    <div>
                      <input
                        id="otr-input-altMobile"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={alternateMobile}
                        aria-invalid={Boolean(fieldErrors.alternateMobile)}
                        onChange={(e) => {
                          setAlternateMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                          clearFieldError('alternateMobile');
                        }}
                        placeholder="10-digit alternate mobile (optional)"
                        className={inputClass('alternateMobile')}
                      />
                      {renderFieldError('alternateMobile')}
                    </div>
                  </div>

                  {/* Row 3: Mobile | Aadhaar */}
                  <div id="otr-field-mobile" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label htmlFor="otr-input-mobile" className={`${labelRow} sm:pt-2`}>
                      <Phone className="h-4 w-4 text-[#5B21B6]" /> Mobile Number <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <input
                        id="otr-input-mobile"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={mobile}
                        aria-invalid={Boolean(fieldErrors.mobile)}
                        onChange={(e) => {
                          setMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                          clearFieldError('mobile');
                        }}
                        placeholder="Enter 10-digit mobile number"
                        className={inputClass('mobile')}
                      />
                      {renderFieldError('mobile')}
                    </div>
                  </div>

                  <div id="otr-field-aadhaarNumber" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label htmlFor="otr-input-aadhaar" className={`${labelRow} sm:pt-2`}>
                      <IdCard className="h-4 w-4 text-[#5B21B6]" /> Aadhaar Number <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <input
                        id="otr-input-aadhaar"
                        inputMode="numeric"
                        maxLength={14}
                        value={aadhaarNumber}
                        aria-invalid={Boolean(fieldErrors.aadhaarNumber)}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '').slice(0, 12);
                          const formatted = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
                          setAadhaarNumber(formatted);
                          clearFieldError('aadhaarNumber');
                        }}
                        placeholder="Enter 12-digit Aadhaar number"
                        className={inputClass('aadhaarNumber')}
                      />
                      {renderFieldError('aadhaarNumber')}
                    </div>
                  </div>

                  {/* Row 4: Email | Category */}
                  <div id="otr-field-email" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label htmlFor="otr-input-email" className={`${labelRow} sm:pt-2`}>
                      <Mail className="h-4 w-4 text-[#5B21B6]" /> Email Address <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <input
                        id="otr-input-email"
                        type="email"
                        maxLength={254}
                        value={email}
                        aria-invalid={Boolean(fieldErrors.email)}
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

                  <div id="otr-field-category" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label htmlFor="otr-input-category" className={`${labelRow} sm:pt-2`}>
                      <Users className="h-4 w-4 text-[#5B21B6]" /> Category <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <select
                        id="otr-input-category"
                        value={category}
                        aria-invalid={Boolean(fieldErrors.category)}
                        onChange={(e) => {
                          setCategory(e.target.value as typeof category);
                          clearFieldError('category');
                        }}
                        className={inputClass('category')}
                      >
                        <option value="">Select category (General / OBC / SC / ST / EWS)</option>
                        <option value="General">General</option>
                        <option value="OBC-NCL">OBC / OBC-NCL</option>
                        <option value="SC">SC</option>
                        <option value="ST">ST</option>
                        <option value="Gen-EWS">EWS / Gen-EWS</option>
                      </select>
                      {renderFieldError('category')}
                    </div>
                  </div>

                  {/* Row 5: Father's Name | School / College Name */}
                  <div id="otr-field-fatherName" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label htmlFor="otr-input-father" className={`${labelRow} sm:pt-2`}>
                      <User className="h-4 w-4 text-[#5B21B6]" /> Father&apos;s Name <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <input
                        id="otr-input-father"
                        maxLength={120}
                        value={fatherName}
                        aria-invalid={Boolean(fieldErrors.fatherName)}
                        onChange={(e) => {
                          setFatherName(e.target.value);
                          clearFieldError('fatherName');
                        }}
                        placeholder="Enter father's full name"
                        className={inputClass('fatherName')}
                      />
                      {renderFieldError('fatherName')}
                    </div>
                  </div>

                  <div id="otr-field-institutionName" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label htmlFor="otr-input-school" className={`${labelRow} sm:pt-2`}>
                      <Building2 className="h-4 w-4 text-[#5B21B6]" /> School / College Name <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <input
                        id="otr-input-school"
                        maxLength={160}
                        value={institutionName}
                        aria-invalid={Boolean(fieldErrors.institutionName)}
                        onChange={(e) => {
                          setInstitutionName(e.target.value);
                          clearFieldError('institutionName');
                        }}
                        placeholder="Enter school / college / organisation name"
                        className={inputClass('institutionName')}
                      />
                      {renderFieldError('institutionName')}
                    </div>
                  </div>

                  {/* Row 6: Mother's Name | District */}
                  <div id="otr-field-motherName" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label htmlFor="otr-input-mother" className={`${labelRow} sm:pt-2`}>
                      <User className="h-4 w-4 text-[#5B21B6]" /> Mother&apos;s Name <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <input
                        id="otr-input-mother"
                        maxLength={120}
                        value={motherName}
                        aria-invalid={Boolean(fieldErrors.motherName)}
                        onChange={(e) => {
                          setMotherName(e.target.value);
                          clearFieldError('motherName');
                        }}
                        placeholder="Enter mother's full name"
                        className={inputClass('motherName')}
                      />
                      {renderFieldError('motherName')}
                    </div>
                  </div>

                  <div id="otr-field-district" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label htmlFor="otr-input-district" className={`${labelRow} sm:pt-2`}>
                      <MapPin className="h-4 w-4 text-[#5B21B6]" /> District <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <input
                        id="otr-input-district"
                        maxLength={80}
                        value={district}
                        aria-invalid={Boolean(fieldErrors.district)}
                        onChange={(e) => {
                          setDistrict(e.target.value);
                          clearFieldError('district');
                        }}
                        placeholder="Enter district (e.g. Indore, Morena)"
                        className={inputClass('district')}
                      />
                      {renderFieldError('district')}
                    </div>
                  </div>

                  {/* Row 7: Class / Course | Full Address */}
                  <div id="otr-field-classOrCourse" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label htmlFor="otr-input-class" className={`${labelRow} sm:pt-2`}>
                      <GraduationCap className="h-4 w-4 text-[#5B21B6]" /> Class / Course <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <select
                        id="otr-input-class"
                        value={classOrCourse}
                        aria-invalid={Boolean(fieldErrors.classOrCourse)}
                        onChange={(e) => {
                          setClassOrCourse(e.target.value);
                          clearFieldError('classOrCourse');
                        }}
                        className={inputClass('classOrCourse')}
                      >
                        <option value="">Select class / course</option>
                        {CLASS_OPTIONS.map((cls) => (
                          <option key={cls} value={cls}>{cls}</option>
                        ))}
                      </select>
                      {renderFieldError('classOrCourse')}
                    </div>
                  </div>

                  <div id="otr-field-address" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr] lg:row-span-2">
                    <label htmlFor="otr-input-address" className={`${labelRow} sm:pt-2`}>
                      <Home className="h-4 w-4 text-[#5B21B6]" /> Full Address <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <textarea
                        id="otr-input-address"
                        maxLength={250}
                        rows={3}
                        value={address}
                        aria-invalid={Boolean(fieldErrors.address)}
                        onChange={(e) => {
                          setAddress(e.target.value);
                          clearFieldError('address');
                        }}
                        placeholder="Enter your full address (House No., Street, Area, Landmark, etc.)"
                        className={inputClass('address')}
                      />
                      <div className="mt-0.5 flex items-start justify-between gap-2">
                        <div className="flex-1">{renderFieldError('address')}</div>
                        <p className="text-[10px] font-semibold text-slate-400">{address.length} / 250</p>
                      </div>
                    </div>
                  </div>

                  {/* Row 8: State */}
                  <div id="otr-field-state" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label htmlFor="otr-input-state" className={`${labelRow} sm:pt-2`}>
                      <MapPin className="h-4 w-4 text-[#5B21B6]" /> State <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <select
                        id="otr-input-state"
                        value={stateName}
                        aria-invalid={Boolean(fieldErrors.state)}
                        onChange={(e) => {
                          setStateName(e.target.value);
                          clearFieldError('state');
                        }}
                        className={inputClass('state')}
                      >
                        <option value="">Select state</option>
                        {INDIAN_STATES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                      {renderFieldError('state')}
                    </div>
                  </div>

                  {/* Row 9: City | PIN Code */}
                  <div id="otr-field-city" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label htmlFor="otr-input-city" className={`${labelRow} sm:pt-2`}>
                      <MapPin className="h-4 w-4 text-[#5B21B6]" /> City <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <input
                        id="otr-input-city"
                        maxLength={80}
                        value={city}
                        aria-invalid={Boolean(fieldErrors.city)}
                        onChange={(e) => {
                          setCity(e.target.value);
                          clearFieldError('city');
                        }}
                        placeholder="Enter city / town / village"
                        className={inputClass('city')}
                      />
                      {renderFieldError('city')}
                    </div>
                  </div>

                  <div id="otr-field-pinCode" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label htmlFor="otr-input-pinCode" className={`${labelRow} sm:pt-2`}>
                      <Mail className="h-4 w-4 text-[#5B21B6]" /> PIN Code <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <input
                        id="otr-input-pinCode"
                        inputMode="numeric"
                        maxLength={6}
                        value={pinCode}
                        aria-invalid={Boolean(fieldErrors.pinCode)}
                        onChange={(e) => {
                          setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                          clearFieldError('pinCode');
                        }}
                        placeholder="Enter 6-digit PIN code"
                        className={inputClass('pinCode')}
                      />
                      {renderFieldError('pinCode')}
                    </div>
                  </div>

                  {/* Row 10: Create Password | Confirm Password */}
                  <div id="otr-field-password" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label htmlFor="otr-input-password" className={`${labelRow} sm:pt-2`}>
                      <Lock className="h-4 w-4 text-[#5B21B6]" /> Create Password <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <div className="relative">
                        <input
                          id="otr-input-password"
                          maxLength={128}
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          aria-invalid={Boolean(fieldErrors.password)}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            clearFieldError('password');
                            if (confirmPassword && e.target.value === confirmPassword) {
                              clearFieldError('confirmPassword');
                            }
                          }}
                          placeholder="Create a password (min. 8 characters)"
                          className={inputClass('password', 'pr-9')}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label="Toggle password visibility"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {renderFieldError('password')}
                    </div>
                  </div>

                  <div id="otr-field-confirmPassword" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[185px_1fr]">
                    <label htmlFor="otr-input-confirmPassword" className={`${labelRow} sm:pt-2`}>
                      <Lock className="h-4 w-4 text-[#5B21B6]" /> Confirm Password <span className="text-rose-600">*</span>
                    </label>
                    <div>
                      <div className="relative">
                        <input
                          id="otr-input-confirmPassword"
                          maxLength={128}
                          type={showConfirmPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          aria-invalid={Boolean(fieldErrors.confirmPassword)}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            clearFieldError('confirmPassword');
                          }}
                          placeholder="Re-enter the password to confirm"
                          className={inputClass('confirmPassword', 'pr-9')}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          aria-label="Toggle confirm password visibility"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                        >
                          {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {renderFieldError('confirmPassword')}
                    </div>
                  </div>

                  {/* Row 11: Referral Code (Optional) */}
                  <div id="otr-field-referralCode" className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-[175px_1fr]">
                    <label htmlFor="otr-input-referral" className={`${labelRow} sm:pt-2`}>
                      <Users className="h-4 w-4 text-[#5B21B6]" /> Referral Code (Optional)
                    </label>
                    <div>
                      <input
                        id="otr-input-referral"
                        maxLength={40}
                        value={referralCode}
                        aria-invalid={Boolean(fieldErrors.referralCode)}
                        onChange={(e) => {
                          setReferralCode(e.target.value.toUpperCase());
                          clearFieldError('referralCode');
                        }}
                        placeholder="Enter referral code (if any)"
                        className={inputClass('referralCode')}
                      />
                      {renderFieldError('referralCode')}
                    </div>
                  </div>
                </div>

                {/* Upload Photo & Signature Section */}
                <div className="border-t border-slate-200 pt-5">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#5B21B6] text-xs font-black text-white">
                      2
                    </span>
                    <h2 className="text-sm font-black text-[#1E1B4B]">Upload Photo &amp; Signature</h2>
                    <span className="text-[11px] font-semibold text-slate-500">
                      (Both passport-size photograph and student signature are mandatory)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    {/* Passport Size Photo Upload Card */}
                    <div
                      id="otr-field-photo"
                      tabIndex={-1}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        void handleImageFile(e.dataTransfer.files?.[0], 'photo');
                      }}
                      className={`rounded-xl border-2 p-4 transition ${
                        fieldErrors.photo
                          ? 'border-rose-500 bg-rose-50/60'
                          : photoAsset
                            ? 'border-emerald-300 bg-emerald-50/30'
                            : 'border-[#5B21B6]/20 bg-purple-50/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ImageIcon className="h-5 w-5 text-[#5B21B6]" />
                          <div>
                            <p className="text-xs font-extrabold text-slate-900">
                              Upload Passport Size Photo <span className="text-rose-600">*</span>
                            </p>
                            <p className="text-[11px] font-medium text-slate-500">
                              JPG / JPEG / PNG only · Max size: 2 MB
                            </p>
                          </div>
                        </div>
                        {photoAsset && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" /> Uploaded
                          </span>
                        )}
                      </div>

                      <input
                        ref={photoInputRef}
                        type="file"
                        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                        className="sr-only"
                        onChange={(e) => {
                          void handleImageFile(e.target.files?.[0], 'photo');
                        }}
                      />

                      {!photoAsset ? (
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          className={`mt-3 flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
                            fieldErrors.photo
                              ? 'border-rose-400 bg-white text-rose-700 hover:bg-rose-50'
                              : 'border-[#5B21B6]/40 bg-white/90 text-[#4C1D95] hover:bg-purple-50'
                          }`}
                        >
                          <Upload className="h-6 w-6" />
                          <span className="text-xs font-extrabold">Click to Upload or Drag &amp; Drop</span>
                          <span className="text-[10px] font-medium text-slate-500">
                            Recent clear passport-size photograph
                          </span>
                        </button>
                      ) : (
                        <div className="mt-3 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-3">
                          <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                            <img
                              src={photoAsset.dataUrl}
                              alt="Uploaded passport photo preview"
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </span>
                          </div>
                          <div className="min-w-0 flex-1 space-y-2">
                            <div>
                              <p className="truncate text-xs font-bold text-slate-800">{photoAsset.fileName}</p>
                              <p className="text-[11px] font-medium text-slate-500">
                                {formatFileSize(photoAsset.sizeBytes)} · {photoAsset.mimeType.replace('image/', '').toUpperCase()}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => photoInputRef.current?.click()}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#5B21B6]/30 bg-purple-50 px-2.5 py-1 text-[11px] font-bold text-[#4C1D95] hover:bg-purple-100"
                              >
                                <RefreshCw className="h-3 w-3" /> Replace
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveImage('photo')}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3 w-3" /> Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                      {renderFieldError('photo')}
                    </div>

                    {/* Student Signature Upload Card */}
                    <div
                      id="otr-field-signature"
                      tabIndex={-1}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        void handleImageFile(e.dataTransfer.files?.[0], 'signature');
                      }}
                      className={`rounded-xl border-2 p-4 transition ${
                        fieldErrors.signature
                          ? 'border-rose-500 bg-rose-50/60'
                          : signatureAsset
                            ? 'border-emerald-300 bg-emerald-50/30'
                            : 'border-[#5B21B6]/20 bg-purple-50/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <PenTool className="h-5 w-5 text-[#5B21B6]" />
                          <div>
                            <p className="text-xs font-extrabold text-slate-900">
                              Upload Student Signature <span className="text-rose-600">*</span>
                            </p>
                            <p className="text-[11px] font-medium text-slate-500">
                              JPG / JPEG / PNG only · Max size: 1 MB
                            </p>
                          </div>
                        </div>
                        {signatureAsset && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" /> Uploaded
                          </span>
                        )}
                      </div>

                      <input
                        ref={signatureInputRef}
                        type="file"
                        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                        className="sr-only"
                        onChange={(e) => {
                          void handleImageFile(e.target.files?.[0], 'signature');
                        }}
                      />

                      {!signatureAsset ? (
                        <button
                          type="button"
                          onClick={() => signatureInputRef.current?.click()}
                          className={`mt-3 flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
                            fieldErrors.signature
                              ? 'border-rose-400 bg-white text-rose-700 hover:bg-rose-50'
                              : 'border-[#5B21B6]/40 bg-white/90 text-[#4C1D95] hover:bg-purple-50'
                          }`}
                        >
                          <Upload className="h-6 w-6" />
                          <span className="text-xs font-extrabold">Click to Upload or Drag &amp; Drop</span>
                          <span className="text-[10px] font-medium text-slate-500">
                            Clear signature on white paper
                          </span>
                        </button>
                      ) : (
                        <div className="mt-3 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-3">
                          <div className="relative flex h-24 w-36 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1.5">
                            <img
                              src={signatureAsset.dataUrl}
                              alt="Uploaded student signature preview"
                              className="max-h-full max-w-full object-contain"
                            />
                            <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </span>
                          </div>
                          <div className="min-w-0 flex-1 space-y-2">
                            <div>
                              <p className="truncate text-xs font-bold text-slate-800">{signatureAsset.fileName}</p>
                              <p className="text-[11px] font-medium text-slate-500">
                                {formatFileSize(signatureAsset.sizeBytes)} · {signatureAsset.mimeType.replace('image/', '').toUpperCase()}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => signatureInputRef.current?.click()}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#5B21B6]/30 bg-purple-50 px-2.5 py-1 text-[11px] font-bold text-[#4C1D95] hover:bg-purple-100"
                              >
                                <RefreshCw className="h-3 w-3" /> Replace
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveImage('signature')}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3 w-3" /> Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                      {renderFieldError('signature')}
                    </div>
                  </div>
                </div>

                {/* Declaration */}
                <div id="otr-field-declarationAccepted">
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
                      aria-invalid={Boolean(fieldErrors.declarationAccepted)}
                      onChange={(e) => {
                        setDeclarationAccepted(e.target.checked);
                        clearFieldError('declarationAccepted');
                      }}
                      className="mt-0.5 h-4 w-4 rounded accent-[#15803D]"
                    />
                    <span>
                      I hereby declare that the information provided by me is true, complete and correct to the best of my knowledge.
                      I have read and agree to the <strong className="text-[#5B21B6]">Terms &amp; Conditions</strong> of <strong>{organizationName}</strong> for registration.{' '}
                      <span className="font-black text-rose-600">*</span>
                    </span>
                  </label>
                  {renderFieldError('declarationAccepted')}
                </div>

                {/* Register Now & Reset buttons */}
                <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-w-52 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#5B21B6] via-[#4C1D95] to-[#15803D] px-7 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Verifying &amp; Registering…
                      </>
                    ) : (
                      <>
                        <ClipboardCheck className="h-4 w-4" />
                        Register Now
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
                  {typeof receipt.linkedExamApplicationsCount === 'number' && receipt.linkedExamApplicationsCount > 0 && (
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {receipt.linkedExamApplicationsCount} existing exam application{receipt.linkedExamApplicationsCount > 1 ? 's' : ''} automatically linked to your Student Portal!
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-left text-xs text-emerald-950 space-y-1.5">
                  <p className="font-extrabold text-[#14532D]">Next Step (Login &amp; Choose Exam Details):</p>
                  <p>1. Click <strong>Login Now</strong> below and sign in using <strong>{receipt.registrationNumber}</strong> and the password you just created.</p>
                  <p>2. Select your <strong>Test Category</strong>, <strong>Exam Center</strong>, and <strong>Paper Language</strong> (Hindi / English / Regional).</p>
                  <p>3. Your selected Paper Language will appear on your Student Panel and your Online Exam will automatically open in that exact language.</p>
                </div>

                <div className="flex flex-wrap justify-center gap-3 pt-1">
                  {onOpenStudentLogin ? (
                    <button
                      type="button"
                      onClick={() => onOpenStudentLogin(receipt.registrationNumber)}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2E1065] to-[#15803D] px-6 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110"
                    >
                      <LogIn className="h-4 w-4" />
                      Login Now to Select Test Category, Center &amp; Language
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <a
                      href={loginWithRegHref}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2E1065] to-[#15803D] px-6 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110"
                    >
                      <LogIn className="h-4 w-4" />
                      Login Now to Select Test Category, Center &amp; Language
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  )}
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
                      Secured One Time Registration (OTR) powered by ELTNOY Technology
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

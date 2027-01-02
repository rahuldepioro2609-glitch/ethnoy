import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NgoForgotPasswordModal } from '../ngo/NgoForgotPasswordModal';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  IndianRupee,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Phone,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
  Upload,
  User,
  UserPlus,
} from 'lucide-react';
import {
  buildUpiUri,
  calculateNgoScholarshipFeeSplit,
  formatInrFromPaise,
  isValidUtr,
  NGO_SCHOLARSHIP_FORM_FEE_PAISE,
} from '../../utils/subscription';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { isGrowIndiaSlug, openNgoRazorpayCheckout, type NgoRazorpayConfig } from '../../utils/razorpayCheckout';
import type { NgoPaymentGatewayConfig } from './NgoSubPages';
import type { DirectApplyTarget } from './PublicDirectApplyModal';
import { GrowIndiaScholarshipAdvertisementCard } from './GrowIndiaScholarshipAdvertisementCard';

const SCHOLARSHIP_CLASSES = [
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
] as const;

type ScholarshipClass = (typeof SCHOLARSHIP_CLASSES)[number];

const EXAM_MEDIUMS = [
  'English',
  'Hindi',
  'Marathi',
  'Bengali',
  'Kannada',
  'Regional Bilingual',
];

const EXAM_CENTRES = [
  'Gwalior (Madhya Pradesh)',
  'Indore (Madhya Pradesh)',
  'Bhopal (Madhya Pradesh)',
  'Morena (Madhya Pradesh)',
  'New Delhi',
  'Jaipur (Rajasthan)',
  'Lucknow (Uttar Pradesh)',
  'Agra (Uttar Pradesh)',
  'Pune (Maharashtra)',
  'Patna (Bihar)',
];

const INDIAN_STATES = [
  'Madhya Pradesh',
  'Uttar Pradesh',
  'Rajasthan',
  'Delhi',
  'Maharashtra',
  'Bihar',
  'Gujarat',
  'Haryana',
  'Punjab',
  'West Bengal',
  'Karnataka',
  'Tamil Nadu',
  'Other',
];

type PortalView =
  | 'home'
  | 'bulletin'
  | 'dates'
  | 'how-to-apply'
  | 'instructions'
  | 'otr-register'
  | 'otp-verify'
  | 'login'
  | 'dashboard';

type DashboardTab = 'overview' | 'apply' | 'my-application' | 'profile';

interface CandidateSession {
  userId: string;
  registrationNumber: string;
  fullName: string;
  dateOfBirth: string;
  gender: string;
  email: string;
  mobile: string;
  fatherName?: string;
  motherName?: string;
  category?: string;
  address?: string;
  state?: string;
  district?: string;
  city?: string;
  pinCode?: string;
  currentClass?: string;
  schoolName?: string;
}

interface SubmittedScholarshipApp {
  id: string;
  applicationCode: string;
  subCategory: string;
  status: string;
  feePaise: number;
  utrNumber: string | null;
  formData?: Record<string, unknown>;
  createdAt: string;
}

export interface NgoScholarshipPortalProps {
  organizationName: string;
  organizationLogoUrl?: string | null;
  tagline?: string;
  contactEmail?: string;
  contactPhone?: string;
  siteSlug?: string;
  brandingRemoved?: boolean;
  initialView?: 'home' | 'login' | 'otr-register';
  paymentGateway?: NgoPaymentGatewayConfig;
  razorpayConfig?: NgoRazorpayConfig;
  customFeeInr?: number;
  onContactClick?: () => void;
  onOpenDirectApply?: (target: DirectApplyTarget) => void;
}

const STEP_LABELS = [
  'Personal Details',
  'Parent/Guardian Details',
  'Address Details',
  'Educational Details',
  'Scholarship & Exam Details',
  'Upload Documents',
  'Review & Submit',
] as const;

export const NgoScholarshipPortal: React.FC<NgoScholarshipPortalProps> = ({
  organizationName,
  organizationLogoUrl,
  tagline,
  contactEmail,
  contactPhone,
  siteSlug,
  brandingRemoved = false,
  initialView = 'home',
  paymentGateway,
  razorpayConfig,
  customFeeInr,
  onContactClick,
  onOpenDirectApply,
}) => {
  const [view, setView] = useState<PortalView>(initialView);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);
  const [dashTab, setDashTab] = useState<DashboardTab>('overview');
  const [instructionsAccepted, setInstructionsAccepted] = useState(false);

  // Step 3: OTR Registration form
  const [otrForm, setOtrForm] = useState({
    fullName: '',
    dateOfBirth: '',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    email: '',
    mobile: '',
    password: '',
    confirmPassword: '',
  });
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  // Step 4: Email OTP Verification
  const [otpId, setOtpId] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendCooldown, setResendCooldown] = useState(0);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Registered Candidate Login
  const [loginForm, setLoginForm] = useState({ identifier: '', password: '' });
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);

  // Logged-in Candidate Dashboard state
  const [candidate, setCandidate] = useState<CandidateSession | null>(null);
  const [applications, setApplications] = useState<SubmittedScholarshipApp[]>([]);

  // 7-Step Scholarship Application Form + Step 8 (Screen 11: Fee Payment)
  const [appStep, setAppStep] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8>(1);
  const [appForm, setAppForm] = useState({
    candidateName: '',
    dateOfBirth: '',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    category: 'General' as 'General' | 'OBC' | 'SC' | 'ST' | 'EWS',
    nationality: 'Indian',
    aadhaarNumber: '',
    fatherName: '',
    motherName: '',
    parentOccupation: 'Private Service',
    annualIncome: 'Below ₹2,50,000',
    address: '',
    state: 'Madhya Pradesh',
    district: '',
    city: '',
    pinCode: '',
    currentClass: 'Class 8',
    schoolName: '',
    schoolType: 'Government' as 'Government' | 'Private' | 'Other',
    lastPassingYear: '2026',
    selectedClasses: ['Class 8'] as ScholarshipClass[],
    testType: 'Online (CBT)' as 'Online (CBT)' | 'Offline (OMR)',
    examCentreFirst: 'Gwalior (Madhya Pradesh)',
    examCentreSecond: 'Indore (Madhya Pradesh)',
    examMedium: 'English',
    documents: {
      photograph: '',
      signature: '',
      incomeCertificate: '',
      lastMarksheet: '',
      categoryCertificate: '',
    },
    declarationAccepted: false,
    paymentMethod: 'UPI' as 'Razorpay' | 'UPI' | 'Card' | 'NetBanking',
    utrNumber: '',
  });
  const [receipt, setReceipt] = useState<{
    applicationCode: string;
    selectedClasses: string[];
    examMedium: string;
    testType: string;
    examCentreFirst: string;
    feePaise: number;
    utrNumber: string;
  } | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const isGrowIndia = isGrowIndiaSlug(siteSlug);
  const hideEltnoyBranding = Boolean(brandingRemoved || isGrowIndia);
  const razorpayEnabled = Boolean((razorpayConfig?.enabled || isGrowIndia) && siteSlug);
  useEffect(() => {
    if (razorpayEnabled) {
      setAppForm((prev) =>
        prev.paymentMethod === 'UPI' && !prev.utrNumber
          ? { ...prev, paymentMethod: 'Razorpay' }
          : prev,
      );
    }
  }, [razorpayEnabled]);

  const effectiveFeePaise = typeof customFeeInr === 'number' && Number.isFinite(customFeeInr) && customFeeInr >= 0
    ? Math.round(customFeeInr * 100)
    : NGO_SCHOLARSHIP_FORM_FEE_PAISE;
  const feeSplit = useMemo(() => calculateNgoScholarshipFeeSplit(effectiveFeePaise), [effectiveFeePaise]);
  const activeUpiId = paymentGateway?.upiId || '';
  const activeUpiPayee = paymentGateway?.upiPayeeName || organizationName || 'Grow India';
  const scholarshipUpiUri = useMemo(
    () =>
      buildUpiUri({
        upiId: activeUpiId,
        payeeName: activeUpiPayee,
        amountPaise: feeSplit.grossFeePaise,
        note: `SchForm ${(siteSlug || organizationName).slice(0, 18)}`,
      }),
    [activeUpiId, activeUpiPayee, feeSplit.grossFeePaise, siteSlug, organizationName],
  );
  const scholarshipQrSvg = useMemo(() => generateQrSvgMarkup(scholarshipUpiUri), [scholarshipUpiUri]);

  const hydrateAppFromCandidate = (c: CandidateSession) => {
    setAppForm((prev) => ({
      ...prev,
      candidateName: c.fullName || prev.candidateName,
      dateOfBirth: c.dateOfBirth || prev.dateOfBirth,
      gender: (c.gender === 'Female' || c.gender === 'Other' ? c.gender : 'Male'),
      category: (['General', 'OBC', 'SC', 'ST', 'EWS'].includes(c.category || '') ? c.category : prev.category) as typeof prev.category,
      fatherName: c.fatherName || prev.fatherName,
      motherName: c.motherName || prev.motherName,
      address: c.address || prev.address,
      state: c.state || prev.state,
      district: c.district || prev.district,
      city: c.city || prev.city,
      pinCode: c.pinCode || prev.pinCode,
      currentClass: c.currentClass || prev.currentClass,
      schoolName: c.schoolName || prev.schoolName,
    }));
  };

  // Step 3 -> Start OTR & Send Email OTP
  const handleStartOtr = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);
    if (!siteSlug) {
      setError('OTR registration is enabled on the live published organization website.');
      return;
    }
    if (otrForm.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (otrForm.password !== otrForm.confirmPassword) {
      setError('Create Password and Confirm Password do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/public/sites/${encodeURIComponent(siteSlug)}/scholarship-otr/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: otrForm.fullName.trim(),
          dateOfBirth: otrForm.dateOfBirth,
          gender: otrForm.gender,
          email: otrForm.email.trim(),
          mobile: otrForm.mobile.trim(),
          password: otrForm.password,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { otpId?: string; message?: string; error?: string };
      if (!res.ok || !body.otpId) {
        throw new Error(body.error || 'Could not start OTR registration.');
      }
      setOtpId(body.otpId);
      setOtpDigits(['', '', '', '', '', '']);
      setResendCooldown(60);
      setInfoNotice(body.message || `An OTP has been sent to ${otrForm.email.trim()}.`);
      setView('otp-verify');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send OTP.');
    } finally {
      setBusy(false);
    }
  };

  // Step 4 -> Verify 6-digit Email OTP & Enter Candidate Dashboard
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = otpDigits.join('');
    if (!/^\d{6}$/.test(code)) {
      setError('Please enter all 6 digits of the OTP sent to your email.');
      return;
    }
    if (!siteSlug || !otpId) {
      setError('OTP session expired. Please register again.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/public/sites/${encodeURIComponent(siteSlug)}/scholarship-otr/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otpId, otpCode: code }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        registration?: CandidateSession;
        message?: string;
        error?: string;
      };
      if (!res.ok || !body.registration) {
        throw new Error(body.error || 'OTP verification failed.');
      }
      setCandidate(body.registration);
      hydrateAppFromCandidate(body.registration);
      setApplications([]);
      setInfoNotice(body.message || `OTR Completed! Your Registration Number is ${body.registration.registrationNumber}.`);
      setDashTab('overview');
      setView('dashboard');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not verify OTP.');
    } finally {
      setBusy(false);
    }
  };

  // Registered Candidate Login
  const handleCandidateLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);
    if (!siteSlug) {
      setError('Candidate login is enabled on the live published organization website.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/public/sites/${encodeURIComponent(siteSlug)}/scholarship-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: loginForm.identifier.trim(),
          password: loginForm.password,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        candidate?: CandidateSession;
        applications?: SubmittedScholarshipApp[];
        error?: string;
      };
      if (!res.ok || !body.candidate) {
        throw new Error(body.error || 'Invalid credentials.');
      }
      setCandidate(body.candidate);
      hydrateAppFromCandidate(body.candidate);
      setApplications(body.applications ?? []);
      setDashTab('overview');
      setView('dashboard');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const toggleClassScheme = (cls: ScholarshipClass) => {
    setAppForm((prev) => {
      const exists = prev.selectedClasses.includes(cls);
      const next = exists
        ? prev.selectedClasses.filter((c) => c !== cls)
        : [...prev.selectedClasses, cls];
      return { ...prev, selectedClasses: next };
    });
  };

  const handleDocumentPick = (
    field: keyof typeof appForm.documents,
    file: File | undefined,
    maxKb: number,
  ) => {
    if (!file) return;
    setError(null);
    if (file.size > maxKb * 1024) {
      setError(`${file.name} exceeds the maximum size of ${maxKb >= 1024 ? `${maxKb / 1024} MB` : `${maxKb} KB`}.`);
      return;
    }
    setAppForm((prev) => ({
      ...prev,
      documents: { ...prev.documents, [field]: `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)` },
    }));
  };

  const validateAndAdvanceStep = (nextStep: 2 | 3 | 4 | 5 | 6 | 7 | 8) => {
    setError(null);
    if (appStep === 1) {
      if (appForm.candidateName.trim().length < 2 || !appForm.dateOfBirth) {
        setError('Please enter Candidate Full Name and Date of Birth.');
        return;
      }
    } else if (appStep === 2) {
      if (appForm.fatherName.trim().length < 2 || appForm.motherName.trim().length < 2) {
        setError("Please enter both Father's Name and Mother's Name.");
        return;
      }
    } else if (appStep === 3) {
      if (appForm.address.trim().length < 5 || !appForm.district.trim() || !appForm.city.trim() || !/^\d{6}$/.test(appForm.pinCode.trim())) {
        setError('Please complete full Address, District, City, and 6-digit PIN Code.');
        return;
      }
    } else if (appStep === 4) {
      if (appForm.schoolName.trim().length < 2) {
        setError('Please enter the Name of School.');
        return;
      }
    } else if (appStep === 5) {
      if (appForm.selectedClasses.length === 0) {
        setError('Select at least one class (Class 3 to Class 10) in Select Scholarship Scheme.');
        return;
      }
    } else if (appStep === 6) {
      if (!appForm.documents.photograph || !appForm.documents.signature || !appForm.documents.incomeCertificate || !appForm.documents.lastMarksheet) {
        setError('Please attach Photograph, Signature, Income Certificate, and Last Marksheet to proceed.');
        return;
      }
    } else if (appStep === 7) {
      if (!appForm.declarationAccepted) {
        setError('Please tick the declaration checkbox before proceeding to fee payment.');
        return;
      }
    }
    setAppStep(nextStep);
  };

  // Step 11 -> Submit ₹400 Payment & Scholarship Application
  const handleFinalPaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!siteSlug || !candidate) {
      setError('Please sign in first on the live organization website.');
      return;
    }
    const useRazorpay = appForm.paymentMethod === 'Razorpay' && razorpayEnabled;
    if (!useRazorpay && !isValidUtr(appForm.utrNumber)) {
      setError('Enter a valid 6–40 character alphanumeric 12-digit UPI UTR / Transaction ID.');
      return;
    }
    setBusy(true);
    try {
      let razorpayOrderId = '';
      let razorpayPaymentId = '';
      if (useRazorpay) {
        const payRes = await openNgoRazorpayCheckout({
          siteSlug,
          orgName: organizationName,
          amountInr: Math.max(1, Math.round(feeSplit.grossFeePaise / 100)),
          purpose: `Scholarship Exam Fee (${appForm.selectedClasses.join(', ')})`.slice(0, 120),
          donorName: appForm.candidateName.trim(),
          email: candidate.email,
          mobile: (candidate.mobile || '').replace(/\D/g, ''),
          donorAddress: `${appForm.address.trim()}, ${appForm.city.trim()}, ${appForm.district.trim()}, ${appForm.state} - ${appForm.pinCode.trim()}`.slice(0, 320),
          donorType: 'Individual',
          want80G: false,
          themeColor: '#087A35',
        });
        razorpayOrderId = payRes.orderId;
        razorpayPaymentId = payRes.paymentId;
      }
      const res = await fetch(`/api/public/sites/${encodeURIComponent(siteSlug)}/scholarship-apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationNumber: candidate.registrationNumber,
          candidateName: appForm.candidateName.trim(),
          dateOfBirth: appForm.dateOfBirth,
          gender: appForm.gender,
          category: appForm.category,
          nationality: appForm.nationality,
          aadhaarNumber: appForm.aadhaarNumber.trim(),
          email: candidate.email,
          mobile: candidate.mobile || '',
          fatherName: appForm.fatherName.trim(),
          motherName: appForm.motherName.trim(),
          parentOccupation: appForm.parentOccupation,
          annualIncome: appForm.annualIncome,
          address: appForm.address.trim(),
          state: appForm.state,
          district: appForm.district.trim(),
          city: appForm.city.trim(),
          pinCode: appForm.pinCode.trim(),
          currentClass: appForm.currentClass,
          schoolName: appForm.schoolName.trim(),
          schoolType: appForm.schoolType,
          lastPassingYear: appForm.lastPassingYear,
          selectedClasses: appForm.selectedClasses,
          testType: appForm.testType,
          examCentreFirst: appForm.examCentreFirst,
          examCentreSecond: appForm.examCentreSecond,
          examMedium: appForm.examMedium,
          documents: appForm.documents,
          paymentMethod: useRazorpay ? 'Razorpay' : appForm.paymentMethod,
          utrNumber: useRazorpay ? '' : appForm.utrNumber.trim().toUpperCase(),
          razorpayOrderId,
          razorpayPaymentId,
          declarationAccepted: true,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        application?: {
          id: string;
          applicationCode: string;
          subCategory: string;
          selectedClasses: string[];
          examMedium: string;
          testType: string;
          examCentreFirst: string;
          status: string;
          feePaise: number;
          utrNumber: string;
          createdAt: string;
        };
        error?: string;
      };
      if (!res.ok || !body.application) {
        throw new Error(body.error || 'Could not submit scholarship application.');
      }
      const created = body.application;
      setReceipt({
        applicationCode: created.applicationCode,
        selectedClasses: created.selectedClasses,
        examMedium: created.examMedium,
        testType: created.testType,
        examCentreFirst: created.examCentreFirst,
        feePaise: created.feePaise,
        utrNumber: created.utrNumber,
      });
      setApplications((prev) => [
        {
          id: created.id,
          applicationCode: created.applicationCode,
          subCategory: created.subCategory,
          status: created.status,
          feePaise: created.feePaise,
          utrNumber: created.utrNumber,
          createdAt: created.createdAt,
        },
        ...prev,
      ]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not complete payment.');
    } finally {
      setBusy(false);
    }
  };

  const hasSubmittedApp = applications.length > 0;
  const latestApp = applications[0] ?? null;

  return (
    <div className="overflow-hidden rounded-3xl border border-purple-200/80 bg-white shadow-lg">
      {/* Portal Top Brand Header */}
      <div className="border-b border-purple-100 bg-gradient-to-r from-white via-purple-50/60 to-white px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={organizationLogoUrl || '/assets/grow-india-logo.svg'}
              alt={organizationName}
              className="h-12 w-12 rounded-xl border border-slate-200 bg-white object-contain p-1"
              onError={(e) => {
                if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) {
                  e.currentTarget.src = '/assets/grow-india-logo.svg';
                }
              }}
            />
            <div>
              <p className="text-base font-black leading-tight text-[#1E1B4B] sm:text-lg">{organizationName}</p>
              {tagline && <p className="text-[11px] font-bold text-[#15803D]">{tagline}</p>}
            </div>
          </div>

          <span className="rounded-full bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#6D28D9] px-5 py-1.5 text-xs font-black tracking-wide text-white shadow-sm">
            Scholarship Examination Portal
          </span>

          {!hideEltnoyBranding && (
            <div className="hidden items-center gap-2 rounded-xl border border-purple-200 bg-purple-50/70 px-3 py-1.5 sm:flex">
              <img src="/assets/eltnoy-logo.png" alt="ELTNOY" className="h-6 w-auto object-contain" />
              <div className="leading-none">
                <p className="text-xs font-black text-[#2E1065]">ELTNOY</p>
                <p className="text-[9px] font-bold text-purple-700">Examination Partner</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Portal Sub-Navigation Strip */}
      <div className="bg-[#240B52] px-4 py-2 text-xs font-bold text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'home', label: 'Portal Home' },
                { id: 'bulletin', label: 'Information Bulletin' },
                { id: 'dates', label: 'Important Dates' },
                { id: 'how-to-apply', label: 'How to Apply' },
              ] as const
            ).map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => {
                  setError(null);
                  setView(nav.id);
                }}
                className={`rounded-lg px-3 py-1.5 transition ${
                  view === nav.id ? 'bg-[#6D28D9] text-white shadow-xs' : 'text-purple-100 hover:bg-white/10'
                }`}
              >
                {nav.label}
              </button>
            ))}
            {onContactClick && (
              <button
                type="button"
                onClick={onContactClick}
                className="rounded-lg px-3 py-1.5 text-purple-100 transition hover:bg-white/10"
              >
                Contact Us
              </button>
            )}
          </div>
          {candidate && (
            <button
              type="button"
              onClick={() => setView('dashboard')}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-700"
            >
              <User className="h-3.5 w-3.5" /> {candidate.registrationNumber}
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="p-5 sm:p-7">
        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
            {error}
          </div>
        )}
        {infoNotice && (
          <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
            {infoNotice}
          </div>
        )}

        {/* ================================================================= */}
        {/* SCREEN 1: PORTAL HOME PAGE                                        */}
        {/* ================================================================= */}
        {view === 'home' && (
          <div className="space-y-6">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#240B52] via-[#5B21B6] to-[#15803D] p-6 text-white shadow-md sm:p-9">
              <div className="max-w-xl space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  <GraduationCap className="h-3.5 w-3.5" /> Class 3 to Class 10 Scholarship Scheme
                </span>
                <h1 className="text-2xl font-black leading-tight sm:text-4xl">
                  {organizationName}{' '}
                  <span className="block text-[#FACC15]">Scholarship Examination 2027</span>
                </h1>
                <p className="text-sm text-purple-100">
                  Financial Support for Meritorious &amp; Needy Students across Class 3 to Class 10. Register once via OTR, fill your 7-step application, choose Online (CBT) or Offline (OMR), and select your preferred question paper language.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-bold">
                  <span className="rounded-full bg-white/15 px-3 py-1">Application Form Fee: ₹400</span>
                  <span className="rounded-full bg-white/15 px-3 py-1">Eligible: Class 3 – Class 10</span>
                  <span className="rounded-full bg-white/15 px-3 py-1">Mode: Online (CBT) / Offline</span>
                </div>
              </div>
            </div>

            {/* 3 Action Cards matching Screen 1 */}
            <div className="grid gap-4 md:grid-cols-3">
              <button
                type="button"
                onClick={() => setView('bulletin')}
                className="group flex flex-col items-center rounded-2xl border-2 border-blue-100 bg-blue-50/40 p-6 text-center transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md"
              >
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-600 text-white shadow-sm transition group-hover:scale-105">
                  <FileText className="h-7 w-7" />
                </span>
                <h2 className="mt-4 text-base font-black text-[#1E1B4B]">Information Bulletin</h2>
                <p className="mt-1 text-xs font-semibold text-slate-600">(View &amp; Download Guidelines)</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onOpenDirectApply) {
                    onOpenDirectApply({
                      kind: 'program',
                      programType: 'scholarship',
                      title: `${organizationName} Scholarship Examination 2027`,
                    });
                    return;
                  }
                  setError(null);
                  setInfoNotice(null);
                  setInstructionsAccepted(false);
                  setView('instructions');
                }}
                className="group flex flex-col items-center rounded-2xl border-2 border-purple-300 bg-purple-50/60 p-6 text-center shadow-xs transition hover:-translate-y-0.5 hover:border-[#5B21B6] hover:shadow-md"
              >
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#5B21B6] to-[#7E22CE] text-white shadow-sm transition group-hover:scale-105">
                  <UserPlus className="h-7 w-7" />
                </span>
                <h2 className="mt-4 text-base font-black text-[#2E1065]">New Registration</h2>
                <p className="mt-1 text-xs font-semibold text-purple-800">(One Time Registration · OTR)</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setInfoNotice(null);
                  setView('login');
                }}
                className="group flex flex-col items-center rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-6 text-center transition hover:-translate-y-0.5 hover:border-[#15803D] hover:shadow-md"
              >
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#15803D] text-white shadow-sm transition group-hover:scale-105">
                  <LogIn className="h-7 w-7" />
                </span>
                <h2 className="mt-4 text-base font-black text-[#14532D]">Registered Candidate Login</h2>
                <p className="mt-1 text-xs font-semibold text-slate-600">(Registration Number &amp; Password)</p>
              </button>
            </div>

            <GrowIndiaScholarshipAdvertisementCard
              onApply={() => {
                if (onOpenDirectApply) {
                  onOpenDirectApply({
                    kind: 'program',
                    programType: 'scholarship',
                    title: `${organizationName} Scholarship Examination 2027`,
                  });
                  return;
                }
                setError(null);
                setInfoNotice(null);
                setInstructionsAccepted(false);
                setView('instructions');
              }}
            />
          </div>
        )}

        {/* ================================================================= */}
        {/* INFORMATION BULLETIN / DATES / HOW TO APPLY                       */}
        {/* ================================================================= */}
        {view === 'bulletin' && (
          <div className="space-y-5">
            <GrowIndiaScholarshipAdvertisementCard
              defaultExpanded
              onApply={() => {
                if (onOpenDirectApply) {
                  onOpenDirectApply({
                    kind: 'program',
                    programType: 'scholarship',
                    title: `${organizationName} Scholarship Examination 2027`,
                  });
                  return;
                }
                setView('instructions');
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-black text-[#2E1065]">Information Bulletin — Scholarship Examination 2027</h2>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-bold text-[#5B21B6] hover:bg-purple-100">
                <Printer className="h-3.5 w-3.5" /> Print / Save PDF
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-700">
                <h3 className="text-sm font-black text-[#1E1B4B]">Eligibility &amp; Classes Covered</h3>
                <p className="mt-1">Students studying in <strong>Class 3, Class 4, Class 5, Class 6, Class 7, Class 8, Class 9, and Class 10</strong> in any recognized Government, Private, or Aided school across India can apply.</p>
                <p className="mt-2"><strong>Examination Fee:</strong> {formatInrFromPaise(feeSplit.grossFeePaise)} (payable online via {organizationName} Razorpay / UPI Payment Gateway after reviewing your 7-step application).</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-700">
                <h3 className="text-sm font-black text-[#1E1B4B]">Exam Pattern, Dates &amp; Paper Medium</h3>
                <p className="mt-1">Available in both <strong>Online (CBT)</strong> and <strong>Offline (OMR)</strong> modes. Question papers are automatically delivered in the candidate&apos;s selected language (English, Hindi, Marathi, Bengali, Kannada, or Regional Bilingual).</p>
                <p className="mt-2"><strong>Key Dates:</strong> Start <strong>15-12-2026</strong> · Final Last Date <strong>25-01-2027</strong> · Admit Card <strong>30/01/2027</strong> · Exam <strong>07/02/2027</strong> · Result <strong>15/02/2027</strong>.</p>
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs leading-6 text-slate-700">
              <h3 className="text-sm font-black text-[#0B2545]">Terms &amp; Conditions</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li>Application fees once paid through {organizationName}&apos;s official payment gateway are <strong>non-refundable and non-transferable</strong>.</li>
                <li>Only one application per student is permitted; duplicate or incorrect entries may be cancelled without refund.</li>
                <li>Admit Cards will be available for download from <strong>30/01/2027</strong>; carrying the Admit Card and a valid Photo ID on <strong>07/02/2027</strong> is mandatory.</li>
                <li>Any unfair means, impersonation, or forged documents will lead to immediate disqualification. All decisions of {organizationName} Examination Committee shall be final.</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => {
                if (onOpenDirectApply) {
                  onOpenDirectApply({
                    kind: 'program',
                    programType: 'scholarship',
                    title: `${organizationName} Scholarship Examination 2027`,
                  });
                  return;
                }
                setView('instructions');
              }}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#087A35] px-6 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110"
            >
              Proceed to New Registration (OTR) <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {view === 'dates' && (
          <div className="space-y-4">
            <h2 className="text-xl font-black text-[#0B2545]">Important Dates — Scholarship Examination 2026–27</h2>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
              {[
                ['Application Start Date', '15-12-2026 (15 Dec 2026)'],
                ['Application End Date (Final Last Date)', '15-01-2027 (15 Jan 2027 · till 11:00 PM)'],
                ['Admit Card Download Date', '30/01/2027 (30 Jan 2027)'],
                ['Scholarship Examination Date', '07/02/2027 (07 Feb 2027)'],
                ['Result Declaration Date', '15/02/2027 (15 Feb 2027)'],
                ['Application Form Fee', `${formatInrFromPaise(feeSplit.grossFeePaise)} (Grow India Razorpay / UPI)`],
                ['Eligible Classes', 'Class 3 to Class 10'],
                ['Examination Mode', 'Online (CBT) / Offline (OMR)'],
              ].map(([k, v]) => (
                <div key={k} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <span className="font-semibold text-slate-700">{k}</span>
                  <span className="font-extrabold text-[#087A35]">{v}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {view === 'how-to-apply' && (
          <div className="space-y-4">
            <h2 className="text-xl font-black text-[#2E1065]">How to Apply (4 Simple Stages)</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['01', 'New Registration (OTR)', 'Create your OTR account with name, DOB, email, mobile & password.'],
                ['02', 'Email OTP Verification', 'Enter the 6-digit OTP sent to your email to get your OTR Registration Number.'],
                ['03', '7-Step Application Form', 'Fill personal, parent, address, school details, select Class 3–10 scheme & upload documents.'],
                ['04', 'Pay ₹400 & Confirm', razorpayEnabled || isGrowIndia ? 'Pay ₹400 via Grow India Razorpay Checkout (UPI / Card / NetBanking) and download your receipt.' : 'Pay ₹400 via UPI QR Gateway, enter UTR, and download your receipt.'],
              ].map(([num, title, desc]) => (
                <div key={num} className="rounded-xl border border-purple-100 bg-purple-50/40 p-4">
                  <span className="inline-block rounded-full bg-[#5B21B6] px-2.5 py-0.5 text-[10px] font-black text-white">STEP {num}</span>
                  <h3 className="mt-2 text-sm font-black text-[#1E1B4B]">{title}</h3>
                  <p className="mt-1 text-xs leading-5 text-slate-600">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* SCREEN 2: IMPORTANT INSTRUCTIONS                                  */}
        {/* ================================================================= */}
        {view === 'instructions' && (
          <div className="mx-auto max-w-2xl space-y-5">
            <div className="text-center">
              <span className="inline-block rounded-full bg-[#5B21B6] px-4 py-1 text-xs font-extrabold text-white">
                Step 1 · Important Instructions
              </span>
              <h2 className="mt-2 text-2xl font-black text-[#1E1B4B]">Important Instructions for Registration</h2>
            </div>

            <div className="space-y-3 rounded-2xl border border-purple-200 bg-purple-50/30 p-5 text-sm text-slate-800">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" />
                <span>Read the Information Bulletin carefully before registration.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" />
                <span>Register only once through <strong>One Time Registration (OTR)</strong>.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" />
                <span>A valid and active <strong>Email ID</strong> is required for 6-digit OTP verification and receiving your Registration Number.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" />
                <div>
                  <p className="font-semibold">Keep the following details/documents ready:</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-slate-700">
                    <li>Personal and Parent/Guardian details</li>
                    <li>Class (Class 3 to Class 10) and school/educational details</li>
                    <li>Scanned photograph, signature, income certificate, and last marksheet (PDF/JPG)</li>
                    <li>Scholarship Scheme (Class 3–10), Test Type, Exam Centre, and Paper Medium</li>
                    <li>Important Dates: Start <strong>15-12-2026</strong> · Final Last Date <strong>25-01-2027</strong> · Admit Card <strong>30/01/2027</strong> · Exam <strong>07/02/2027</strong> · Result <strong>15/02/2027</strong></li>
                    <li>Application Form Fee: <strong>{formatInrFromPaise(feeSplit.grossFeePaise)}</strong> via {organizationName} Razorpay / UPI (Non-refundable)</li>
                  </ul>
                </div>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-emerald-200 bg-white p-3.5 text-sm font-bold text-[#0B2545]">
              <input
                type="checkbox"
                checked={instructionsAccepted}
                onChange={(e) => setInstructionsAccepted(e.target.checked)}
                className="h-4 w-4 rounded border-emerald-400 text-[#087A35] focus:ring-[#087A35]"
              />
              <span>I have read and understood the instructions, important dates, and Terms &amp; Conditions.</span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setView('home')}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button
                type="button"
                disabled={!instructionsAccepted}
                onClick={() => {
                  setError(null);
                  setView('otr-register');
                }}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#7E22CE] px-7 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-40"
              >
                Proceed for Registration <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* SCREEN 3: NEW REGISTRATION (OTR)                                  */}
        {/* ================================================================= */}
        {view === 'otr-register' && (
          <form onSubmit={(e) => void handleStartOtr(e)} className="mx-auto max-w-3xl space-y-5">
            <div className="text-center">
              <span className="inline-block rounded-full bg-[#5B21B6] px-4 py-1 text-xs font-extrabold text-white">
                One Time Registration (OTR)
              </span>
              <h2 className="mt-2 text-2xl font-black text-[#1E1B4B]">Create Your Account</h2>
            </div>

            <div className="grid gap-4 rounded-2xl border border-purple-200 bg-slate-50/60 p-5 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-700">
                Candidate&apos;s Full Name <span className="text-rose-600">*</span>
                <input
                  required
                  minLength={2}
                  maxLength={160}
                  value={otrForm.fullName}
                  onChange={(e) => setOtrForm((f) => ({ ...f, fullName: e.target.value }))}
                  placeholder="Enter full name (as per certificate)"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal"
                />
              </label>

              <label className="text-xs font-bold text-slate-700">
                Mobile Number <span className="text-rose-600">*</span>
                <input
                  required
                  type="tel"
                  value={otrForm.mobile}
                  onChange={(e) => setOtrForm((f) => ({ ...f, mobile: e.target.value }))}
                  placeholder="Enter 10-digit mobile number"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal"
                />
              </label>

              <label className="text-xs font-bold text-slate-700">
                Date of Birth <span className="text-rose-600">*</span>
                <input
                  required
                  type="date"
                  value={otrForm.dateOfBirth}
                  onChange={(e) => setOtrForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal"
                />
              </label>

              <label className="text-xs font-bold text-slate-700">
                Create Password <span className="text-rose-600">*</span>
                <div className="relative mt-1">
                  <input
                    required
                    minLength={8}
                    maxLength={128}
                    type={showPass ? 'text' : 'password'}
                    value={otrForm.password}
                    onChange={(e) => setOtrForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder="Enter password (min 8 characters)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-10 text-sm font-normal"
                  />
                  <button type="button" onClick={() => setShowPass((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500">
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <div className="text-xs font-bold text-slate-700">
                Gender <span className="text-rose-600">*</span>
                <div className="mt-2 flex flex-wrap gap-4">
                  {(['Male', 'Female', 'Other'] as const).map((g) => (
                    <label key={g} className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-slate-800">
                      <input
                        type="radio"
                        name="otrGender"
                        checked={otrForm.gender === g}
                        onChange={() => setOtrForm((f) => ({ ...f, gender: g }))}
                        className="text-[#5B21B6]"
                      />
                      {g}
                    </label>
                  ))}
                </div>
              </div>

              <label className="text-xs font-bold text-slate-700">
                Confirm Password <span className="text-rose-600">*</span>
                <div className="relative mt-1">
                  <input
                    required
                    minLength={8}
                    maxLength={128}
                    type={showConfirmPass ? 'text' : 'password'}
                    value={otrForm.confirmPassword}
                    onChange={(e) => setOtrForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                    placeholder="Re-enter password"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-10 text-sm font-normal"
                  />
                  <button type="button" onClick={() => setShowConfirmPass((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500">
                    {showConfirmPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                Email ID (Mandatory for 6-Digit OTP &amp; Registration Number) <span className="text-rose-600">*</span>
                <input
                  required
                  type="email"
                  value={otrForm.email}
                  onChange={(e) => setOtrForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="Enter your active email ID"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button type="button" onClick={() => setView('instructions')} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#7E22CE] px-7 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
              >
                {busy ? 'Sending Email OTP…' : 'Register (Create OTR)'} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}

        {/* ================================================================= */}
        {/* SCREEN 4: EMAIL OTP VERIFICATION                                  */}
        {/* ================================================================= */}
        {view === 'otp-verify' && (
          <form onSubmit={(e) => void handleVerifyOtp(e)} className="mx-auto max-w-md space-y-5 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-purple-100 text-[#5B21B6]">
              <Mail className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-[#1E1B4B]">Email OTP Verification</h2>
              <p className="mt-1 text-xs text-slate-600">
                An OTP has been sent to your email ID
              </p>
              <p className="mt-0.5 text-sm font-black text-[#5B21B6]">{otrForm.email}</p>
            </div>

            <div className="flex justify-center gap-2">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => { otpRefs.current[idx] = el; }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 1);
                    const next = [...otpDigits];
                    next[idx] = val;
                    setOtpDigits(next);
                    if (val && idx < 5) otpRefs.current[idx + 1]?.focus();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
                      otpRefs.current[idx - 1]?.focus();
                    }
                  }}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
                    if (pasted.length === 6) {
                      e.preventDefault();
                      setOtpDigits(pasted.split(''));
                      otpRefs.current[5]?.focus();
                    }
                  }}
                  className="h-12 w-11 rounded-xl border-2 border-purple-200 bg-slate-50 text-center font-mono text-lg font-black text-[#1E1B4B] focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                />
              ))}
            </div>

            <div className="text-xs text-slate-600">
              Didn&apos;t receive the OTP?{' '}
              <button
                type="button"
                disabled={resendCooldown > 0 || busy}
                onClick={(e) => void handleStartOtr(e as unknown as React.FormEvent)}
                className="font-bold text-[#5B21B6] underline disabled:text-slate-400"
              >
                Resend OTP {resendCooldown > 0 ? `(${resendCooldown} sec)` : ''}
              </button>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#7E22CE] px-6 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
            >
              {busy ? 'Verifying…' : 'Verify & Continue'} <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* ================================================================= */}
        {/* REGISTERED CANDIDATE LOGIN                                        */}
        {/* ================================================================= */}
        {view === 'login' && (
          <form onSubmit={(e) => void handleCandidateLogin(e)} className="mx-auto max-w-md space-y-4">
            <div className="text-center">
              <span className="inline-block rounded-full bg-[#15803D] px-4 py-1 text-xs font-extrabold text-white">
                Registered Candidate Login
              </span>
              <h2 className="mt-2 text-2xl font-black text-[#1E1B4B]">Sign In to Candidate Dashboard</h2>
              <p className="mt-1 text-xs text-slate-600">Use your OTR Registration Number (or Email) and Password.</p>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
              <label className="block text-xs font-bold text-slate-700">
                Registration Number / Email ID *
                <input
                  required
                  value={loginForm.identifier}
                  onChange={(e) => setLoginForm((f) => ({ ...f, identifier: e.target.value }))}
                  placeholder="OTR-2026-XXXXXX or email@example.com"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal"
                />
              </label>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700">Password *</label>
                  <button
                    type="button"
                    onClick={() => setForgotPasswordOpen(true)}
                    className="text-xs font-bold text-[#15803D] hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative mt-1">
                  <input
                    required
                    type={showLoginPass ? 'text' : 'password'}
                    value={loginForm.password}
                    onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-10 text-sm font-normal"
                  />
                  <button type="button" onClick={() => setShowLoginPass((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500">
                    {showLoginPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <NgoForgotPasswordModal
              open={forgotPasswordOpen}
              onClose={() => setForgotPasswordOpen(false)}
              title="Reset Candidate Password"
              subtitle="Enter your OTR Registration Number or Email to receive a 6-digit OTP."
              identifierLabel="OTR Registration Number / Email ID"
              identifierPlaceholder="OTR-2026-XXXXXX or email@example.com"
              startEndpoint={`/api/public/sites/${encodeURIComponent(siteSlug ?? '')}/scholarship-forgot-password/start`}
              confirmEndpoint={`/api/public/sites/${encodeURIComponent(siteSlug ?? '')}/scholarship-forgot-password/confirm`}
              minPasswordLength={8}
              accentColor="emerald"
              onSuccess={(id) => {
                setLoginForm((f) => ({ ...f, identifier: id || f.identifier, password: '' }));
              }}
            />

            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#15803D] to-[#166534] px-6 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" /> {busy ? 'Signing in…' : 'Login to Candidate Dashboard'}
            </button>

            <p className="text-center text-xs text-slate-600">
              New student?{' '}
              <button
                type="button"
                onClick={() => {
                  if (onOpenDirectApply) {
                    onOpenDirectApply({
                      kind: 'program',
                      programType: 'scholarship',
                      title: `${organizationName} Scholarship Examination 2027`,
                    });
                    return;
                  }
                  setView('instructions');
                }}
                className="font-extrabold text-[#5B21B6] hover:underline"
              >
                Create OTR Registration
              </button>
            </p>
          </form>
        )}

        {/* ================================================================= */}
        {/* SCREEN 5–11: CANDIDATE DASHBOARD & 7-STEP APPLICATION + PAYMENT   */}
        {/* ================================================================= */}
        {view === 'dashboard' && candidate && (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left Sidebar */}
            <aside className="space-y-1.5 rounded-2xl border border-purple-100 bg-purple-50/40 p-3 lg:col-span-3">
              {dashTab === 'apply' && !receipt ? (
                <div className="space-y-1.5">
                  <p className="px-2 pb-1 text-[11px] font-black uppercase tracking-wider text-[#5B21B6]">Application Steps</p>
                  {STEP_LABELS.map((label, idx) => {
                    const stepNum = (idx + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
                    const active = appStep === stepNum;
                    const done = appStep > stepNum;
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          if (stepNum <= appStep) setAppStep(stepNum);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                          active
                            ? 'bg-gradient-to-r from-[#2E1065] to-[#6D28D9] text-white shadow-xs'
                            : done
                              ? 'bg-emerald-50 text-[#14532D]'
                              : 'text-slate-600 hover:bg-white'
                        }`}
                      >
                        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-black ${
                          active ? 'bg-white text-[#5B21B6]' : done ? 'bg-[#15803D] text-white' : 'border border-purple-300 text-purple-700'
                        }`}>
                          {done ? '✓' : stepNum}
                        </span>
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
                  <div className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold ${appStep === 8 ? 'bg-[#15803D] text-white shadow-xs' : 'text-slate-500'}`}>
                    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-black ${appStep === 8 ? 'bg-white text-[#15803D]' : 'border border-slate-300'}`}>₹</span>
                    <span>Fee Payment (₹400)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDashTab('overview')}
                    className="mt-3 flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
                  </button>
                </div>
              ) : (
                <>
                  {(
                    [
                      { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
                      { id: 'apply', label: 'Apply for Scholarship', icon: ClipboardList },
                      { id: 'my-application', label: 'My Application', icon: FileText },
                      { id: 'profile', label: 'My Profile (OTR)', icon: User },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = dashTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setError(null);
                          setReceipt(null);
                          if (item.id === 'apply') setAppStep(1);
                          setDashTab(item.id);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-extrabold transition ${
                          active
                            ? 'bg-gradient-to-r from-[#2E1065] to-[#6D28D9] text-white shadow-sm'
                            : 'text-slate-700 hover:bg-white'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setCandidate(null);
                      setApplications([]);
                      setReceipt(null);
                      setView('home');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-extrabold text-rose-700 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4 shrink-0" /> Logout
                  </button>
                </>
              )}
            </aside>

            {/* Right Main Panel */}
            <div className="lg:col-span-9">
              {/* SCREEN 5: CANDIDATE DASHBOARD OVERVIEW */}
              {dashTab === 'overview' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-100 bg-gradient-to-r from-purple-50 to-white p-5">
                    <div className="flex items-center gap-3">
                      <span className="grid h-12 w-12 place-items-center rounded-full bg-[#5B21B6] text-base font-black text-white">
                        {candidate.fullName.slice(0, 2).toUpperCase()}
                      </span>
                      <div>
                        <h2 className="text-xl font-black text-[#1E1B4B]">Welcome, {candidate.fullName}</h2>
                        <p className="font-mono text-xs font-bold text-[#5B21B6]">
                          OTR Registration No: {candidate.registrationNumber}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                    <h3 className="text-base font-black text-[#1E1B4B]">Application Status</h3>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-center">
                        <CheckCircle2 className="mx-auto h-7 w-7 text-[#15803D]" />
                        <p className="mt-2 text-xs font-black text-[#14532D]">OTR</p>
                        <p className="text-[11px] font-bold text-emerald-700">Completed</p>
                      </div>
                      <div className={`rounded-xl border p-4 text-center ${hasSubmittedApp ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-slate-50'}`}>
                        <Edit3 className={`mx-auto h-7 w-7 ${hasSubmittedApp ? 'text-[#15803D]' : 'text-blue-600'}`} />
                        <p className="mt-2 text-xs font-black text-slate-800">Application</p>
                        <p className="text-[11px] font-bold text-slate-600">{hasSubmittedApp ? 'Submitted' : 'Not Started'}</p>
                      </div>
                      <div className={`rounded-xl border p-4 text-center ${hasSubmittedApp ? 'border-emerald-200 bg-emerald-50/60' : 'border-amber-200 bg-amber-50/60'}`}>
                        <IndianRupee className={`mx-auto h-7 w-7 ${hasSubmittedApp ? 'text-[#15803D]' : 'text-amber-600'}`} />
                        <p className="mt-2 text-xs font-black text-slate-800">Payment</p>
                        <p className="text-[11px] font-bold text-slate-600">
                          {latestApp
                            ? `Paid ${formatInrFromPaise(latestApp.feePaise)}`
                            : feeSplit.grossFeePaise === 0
                              ? 'Free (₹0)'
                              : `Not Paid (${formatInrFromPaise(feeSplit.grossFeePaise)})`}
                        </p>
                      </div>
                      <div className="rounded-xl border border-purple-100 bg-purple-50/40 p-4 text-center">
                        <Award className="mx-auto h-7 w-7 text-[#5B21B6]" />
                        <p className="mt-2 text-xs font-black text-slate-800">Admit Card</p>
                        <p className="text-[11px] font-semibold text-slate-500">
                          {latestApp?.status === 'approved' ? 'Ready' : '(Not Available)'}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setReceipt(null);
                          setAppStep(1);
                          setDashTab('apply');
                        }}
                        className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#7E22CE] px-8 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110"
                      >
                        {hasSubmittedApp ? 'Apply for Another Class / Scheme' : 'Apply for Scholarship'} <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* MY APPLICATION TAB */}
              {dashTab === 'my-application' && (
                <div className="space-y-4">
                  <h2 className="text-lg font-black text-[#1E1B4B]">My Scholarship Applications</h2>
                  {applications.length > 0 ? (
                    applications.map((app) => (
                      <article key={app.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-mono text-sm font-black text-[#2E1065]">{app.applicationCode}</p>
                            <p className="text-xs font-semibold text-slate-600">Selected Classes: {app.subCategory || 'Scholarship'}</p>
                          </div>
                          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black uppercase text-emerald-800">
                            {app.status}
                          </span>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                          <span><strong>Fee Paid:</strong> {formatInrFromPaise(app.feePaise)}</span>
                          {app.utrNumber && <span><strong>UTR:</strong> <span className="font-mono">{app.utrNumber}</span></span>}
                          <span><strong>Submitted:</strong> {new Date(app.createdAt).toLocaleDateString('en-IN')}</span>
                        </div>
                      </article>
                    ))
                  ) : (
                    <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                      You have not submitted a scholarship application yet. Click &ldquo;Apply for Scholarship&rdquo; to begin.
                    </p>
                  )}
                </div>
              )}

              {/* MY PROFILE (OTR) TAB */}
              {dashTab === 'profile' && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                  <h2 className="text-lg font-black text-[#1E1B4B]">My OTR Profile</h2>
                  <dl className="mt-4 divide-y divide-slate-100 text-xs">
                    {[
                      ['Registration Number', candidate.registrationNumber],
                      ['Candidate Full Name', candidate.fullName],
                      ['Date of Birth', candidate.dateOfBirth || '—'],
                      ['Gender', candidate.gender || '—'],
                      ['Email Address', candidate.email],
                      ['Mobile Number', candidate.mobile || '—'],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between py-2.5">
                        <dt className="font-semibold text-slate-500">{k}</dt>
                        <dd className="font-extrabold text-slate-900">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {/* ============================================================= */}
              {/* SCREENS 6–11: 7-STEP SCHOLARSHIP APPLICATION FORM + PAYMENT   */}
              {/* ============================================================= */}
              {dashTab === 'apply' && (
                receipt ? (
                  <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-6 text-center">
                    <CheckCircle2 className="mx-auto h-12 w-12 text-[#15803D]" />
                    <h2 className="text-2xl font-black text-[#14532D]">Application &amp; Payment Confirmed!</h2>
                    <p className="text-xs text-slate-700">
                      Your Scholarship Application for <strong>{organizationName}</strong> has been submitted successfully.
                    </p>
                    <dl className="mx-auto max-w-md divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white p-4 text-left text-xs">
                      <div className="flex justify-between py-2"><dt className="text-slate-500">Application Code</dt><dd className="font-mono font-black text-[#2E1065]">{receipt.applicationCode}</dd></div>
                      <div className="flex justify-between py-2"><dt className="text-slate-500">OTR Registration No</dt><dd className="font-mono font-bold">{candidate.registrationNumber}</dd></div>
                      <div className="flex justify-between py-2"><dt className="text-slate-500">Scholarship Class(es)</dt><dd className="font-bold">{receipt.selectedClasses.join(', ')}</dd></div>
                      <div className="flex justify-between py-2"><dt className="text-slate-500">Test Type &amp; Medium</dt><dd className="font-bold">{receipt.testType} · {receipt.examMedium}</dd></div>
                      <div className="flex justify-between py-2"><dt className="text-slate-500">1st Choice Exam Centre</dt><dd className="font-bold">{receipt.examCentreFirst}</dd></div>
                      <div className="flex justify-between py-2"><dt className="text-slate-500">Amount Paid</dt><dd className="font-mono font-black text-[#15803D]">{formatInrFromPaise(receipt.feePaise)}</dd></div>
                      <div className="flex justify-between py-2"><dt className="text-slate-500">UPI UTR Reference</dt><dd className="font-mono font-bold">{receipt.utrNumber}</dd></div>
                    </dl>
                    <div className="flex flex-wrap justify-center gap-3 pt-2">
                      <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-5 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-50">
                        <Printer className="h-3.5 w-3.5" /> Print Receipt
                      </button>
                      <button type="button" onClick={() => { setReceipt(null); setDashTab('overview'); }} className="inline-flex items-center gap-1.5 rounded-full bg-[#2E1065] px-6 py-2 text-xs font-extrabold text-white hover:bg-[#3B1E8C]">
                        Go to Candidate Dashboard
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-purple-200 bg-white p-5 shadow-2xs">
                    {/* STEP 1: PERSONAL DETAILS */}
                    {appStep === 1 && (
                      <div className="space-y-4">
                        <h3 className="text-lg font-black text-[#2E1065]">1. Personal Details</h3>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <label className="text-xs font-bold text-slate-700">
                            Candidate&apos;s Full Name *
                            <input value={appForm.candidateName} onChange={(e) => setAppForm((f) => ({ ...f, candidateName: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Date of Birth *
                            <input type="date" value={appForm.dateOfBirth} onChange={(e) => setAppForm((f) => ({ ...f, dateOfBirth: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                          <div className="text-xs font-bold text-slate-700">
                            Gender *
                            <div className="mt-2 flex gap-4">
                              {(['Male', 'Female', 'Other'] as const).map((g) => (
                                <label key={g} className="inline-flex items-center gap-1.5 text-sm font-semibold">
                                  <input type="radio" checked={appForm.gender === g} onChange={() => setAppForm((f) => ({ ...f, gender: g }))} /> {g}
                                </label>
                              ))}
                            </div>
                          </div>
                          <label className="text-xs font-bold text-slate-700">
                            Category *
                            <select value={appForm.category} onChange={(e) => setAppForm((f) => ({ ...f, category: e.target.value as typeof appForm.category }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              <option value="General">General</option>
                              <option value="OBC">OBC</option>
                              <option value="SC">SC</option>
                              <option value="ST">ST</option>
                              <option value="EWS">EWS</option>
                            </select>
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Nationality *
                            <select value={appForm.nationality} onChange={(e) => setAppForm((f) => ({ ...f, nationality: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              <option value="Indian">Indian</option>
                              <option value="Other">Other</option>
                            </select>
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Aadhaar Number (Optional)
                            <input maxLength={12} value={appForm.aadhaarNumber} onChange={(e) => setAppForm((f) => ({ ...f, aadhaarNumber: e.target.value.replace(/\D/g, '').slice(0, 12) }))} placeholder="Enter 12-digit Aadhaar number" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-normal" />
                          </label>
                        </div>
                        <div className="flex justify-end pt-2">
                          <button type="button" onClick={() => validateAndAdvanceStep(2)} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-6 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110">
                            Save &amp; Next <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* STEP 2: PARENT / GUARDIAN DETAILS */}
                    {appStep === 2 && (
                      <div className="space-y-4">
                        <h3 className="text-lg font-black text-[#2E1065]">2. Parent / Guardian Details</h3>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <label className="text-xs font-bold text-slate-700">
                            Father&apos;s Name *
                            <input value={appForm.fatherName} onChange={(e) => setAppForm((f) => ({ ...f, fatherName: e.target.value }))} placeholder="Enter father's name" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Mother&apos;s Name *
                            <input value={appForm.motherName} onChange={(e) => setAppForm((f) => ({ ...f, motherName: e.target.value }))} placeholder="Enter mother's name" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Occupation *
                            <select value={appForm.parentOccupation} onChange={(e) => setAppForm((f) => ({ ...f, parentOccupation: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              <option value="Agriculture / Farmer">Agriculture / Farmer</option>
                              <option value="Government Service">Government Service</option>
                              <option value="Private Service">Private Service</option>
                              <option value="Self-Employed / Business">Self-Employed / Business</option>
                              <option value="Daily Wage / Labour">Daily Wage / Labour</option>
                              <option value="Other">Other</option>
                            </select>
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Annual Income (₹) *
                            <select value={appForm.annualIncome} onChange={(e) => setAppForm((f) => ({ ...f, annualIncome: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              <option value="Below ₹1,00,000">Below ₹1,00,000</option>
                              <option value="Below ₹2,50,000">Below ₹2,50,000</option>
                              <option value="₹2,50,000 – ₹5,00,000">₹2,50,000 – ₹5,00,000</option>
                              <option value="₹5,00,000 – ₹8,00,000">₹5,00,000 – ₹8,00,000</option>
                              <option value="Above ₹8,00,000">Above ₹8,00,000</option>
                            </select>
                          </label>
                        </div>
                        <div className="flex justify-between pt-2">
                          <button type="button" onClick={() => setAppStep(1)} className="rounded-full border border-slate-300 px-5 py-2 text-xs font-bold text-slate-700">← Previous</button>
                          <button type="button" onClick={() => validateAndAdvanceStep(3)} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-6 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110">
                            Save &amp; Next <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* STEP 3: ADDRESS DETAILS */}
                    {appStep === 3 && (
                      <div className="space-y-4">
                        <h3 className="text-lg font-black text-[#2E1065]">3. Address Details</h3>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                            Full Address *
                            <textarea rows={2} value={appForm.address} onChange={(e) => setAppForm((f) => ({ ...f, address: e.target.value }))} placeholder="House No., Street, Village / Locality, Landmark" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            State *
                            <select value={appForm.state} onChange={(e) => setAppForm((f) => ({ ...f, state: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              {INDIAN_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
                            </select>
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            District *
                            <input value={appForm.district} onChange={(e) => setAppForm((f) => ({ ...f, district: e.target.value }))} placeholder="Enter district" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            City / Town *
                            <input value={appForm.city} onChange={(e) => setAppForm((f) => ({ ...f, city: e.target.value }))} placeholder="Enter city" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            PIN Code *
                            <input maxLength={6} value={appForm.pinCode} onChange={(e) => setAppForm((f) => ({ ...f, pinCode: e.target.value.replace(/\D/g, '').slice(0, 6) }))} placeholder="6-digit PIN code" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-normal" />
                          </label>
                        </div>
                        <div className="flex justify-between pt-2">
                          <button type="button" onClick={() => setAppStep(2)} className="rounded-full border border-slate-300 px-5 py-2 text-xs font-bold text-slate-700">← Previous</button>
                          <button type="button" onClick={() => validateAndAdvanceStep(4)} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-6 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110">
                            Save &amp; Next <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* STEP 4: EDUCATIONAL DETAILS */}
                    {appStep === 4 && (
                      <div className="space-y-4">
                        <h3 className="text-lg font-black text-[#2E1065]">4. Educational Details</h3>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <label className="text-xs font-bold text-slate-700">
                            Current Class *
                            <select value={appForm.currentClass} onChange={(e) => setAppForm((f) => ({ ...f, currentClass: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              {SCHOLARSHIP_CLASSES.map((cls) => <option key={cls} value={cls}>{cls}</option>)}
                            </select>
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Name of School *
                            <input value={appForm.schoolName} onChange={(e) => setAppForm((f) => ({ ...f, schoolName: e.target.value }))} placeholder="Enter school name" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                          <div className="text-xs font-bold text-slate-700">
                            School Type *
                            <div className="mt-2 flex flex-wrap gap-4">
                              {(['Government', 'Private', 'Other'] as const).map((st) => (
                                <label key={st} className="inline-flex items-center gap-1.5 text-sm font-semibold">
                                  <input type="radio" checked={appForm.schoolType === st} onChange={() => setAppForm((f) => ({ ...f, schoolType: st }))} /> {st}
                                </label>
                              ))}
                            </div>
                          </div>
                          <label className="text-xs font-bold text-slate-700">
                            Last Class Passing Year *
                            <select value={appForm.lastPassingYear} onChange={(e) => setAppForm((f) => ({ ...f, lastPassingYear: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              {['2026', '2025', '2024', '2023', '2022'].map((yr) => <option key={yr} value={yr}>{yr}</option>)}
                            </select>
                          </label>
                        </div>
                        <div className="flex justify-between pt-2">
                          <button type="button" onClick={() => setAppStep(3)} className="rounded-full border border-slate-300 px-5 py-2 text-xs font-bold text-slate-700">← Previous</button>
                          <button type="button" onClick={() => validateAndAdvanceStep(5)} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-6 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110">
                            Save &amp; Next <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* STEP 5: SCHOLARSHIP & EXAM DETAILS (CLASS 3 TO CLASS 10 CHECKBOXES!) */}
                    {appStep === 5 && (
                      <div className="space-y-5">
                        <h3 className="text-lg font-black text-[#2E1065]">5. Scholarship &amp; Exam Details</h3>

                        <div>
                          <p className="text-xs font-bold text-slate-700">
                            Select Scholarship Scheme (Class 3 to Class 10) <span className="text-rose-600">*</span>
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">Tick the class(es) you are applying for under this scholarship examination.</p>
                          <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            {SCHOLARSHIP_CLASSES.map((cls) => {
                              const checked = appForm.selectedClasses.includes(cls);
                              return (
                                <label
                                  key={cls}
                                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border-2 px-3.5 py-2.5 text-xs font-extrabold transition ${
                                    checked
                                      ? 'border-[#5B21B6] bg-purple-50 text-[#2E1065] shadow-2xs'
                                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-purple-300'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleClassScheme(cls)}
                                    className="h-4 w-4 rounded border-purple-400 text-[#5B21B6] focus:ring-[#5B21B6]"
                                  />
                                  <span>{cls}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="text-xs font-bold text-slate-700">
                            Test Type *
                            <div className="mt-2 flex gap-4">
                              {(['Online (CBT)', 'Offline (OMR)'] as const).map((tt) => (
                                <label key={tt} className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold">
                                  <input type="radio" checked={appForm.testType === tt} onChange={() => setAppForm((f) => ({ ...f, testType: tt }))} /> {tt}
                                </label>
                              ))}
                            </div>
                          </div>

                          <label className="text-xs font-bold text-slate-700">
                            Exam Medium (Question Paper Language) *
                            <select value={appForm.examMedium} onChange={(e) => setAppForm((f) => ({ ...f, examMedium: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              {EXAM_MEDIUMS.map((m) => <option key={m} value={m}>{m}</option>)}
                            </select>
                          </label>

                          <label className="text-xs font-bold text-slate-700">
                            1st Choice Exam Centre *
                            <select value={appForm.examCentreFirst} onChange={(e) => setAppForm((f) => ({ ...f, examCentreFirst: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              {EXAM_CENTRES.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </label>

                          <label className="text-xs font-bold text-slate-700">
                            2nd Choice Exam Centre *
                            <select value={appForm.examCentreSecond} onChange={(e) => setAppForm((f) => ({ ...f, examCentreSecond: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              {EXAM_CENTRES.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </label>
                        </div>

                        <div className="flex justify-between pt-2">
                          <button type="button" onClick={() => setAppStep(4)} className="rounded-full border border-slate-300 px-5 py-2 text-xs font-bold text-slate-700">← Previous</button>
                          <button type="button" onClick={() => validateAndAdvanceStep(6)} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-6 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110">
                            Save &amp; Next <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* STEP 6: UPLOAD DOCUMENTS */}
                    {appStep === 6 && (
                      <div className="space-y-4">
                        <h3 className="text-lg font-black text-[#2E1065]">6. Upload Required Documents</h3>
                        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/40">
                          {(
                            [
                              { key: 'photograph', label: 'Photograph *', spec: 'JPG/JPEG/PNG, max 200 KB', accept: 'image/jpeg,image/png', maxKb: 200 },
                              { key: 'signature', label: 'Signature *', spec: 'JPG/JPEG/PNG, max 100 KB', accept: 'image/jpeg,image/png', maxKb: 100 },
                              { key: 'incomeCertificate', label: 'Income Certificate *', spec: 'PDF/JPG, max 1 MB', accept: 'application/pdf,image/jpeg,image/png', maxKb: 1024 },
                              { key: 'lastMarksheet', label: 'Last Marksheet / Certificate *', spec: 'PDF/JPG, max 1 MB', accept: 'application/pdf,image/jpeg,image/png', maxKb: 1024 },
                              { key: 'categoryCertificate', label: 'Category Certificate (If applicable)', spec: 'PDF/JPG, max 1 MB', accept: 'application/pdf,image/jpeg,image/png', maxKb: 1024 },
                            ] as const
                          ).map((doc) => (
                            <div key={doc.key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                              <div>
                                <p className="text-xs font-extrabold text-[#1E1B4B]">{doc.label}</p>
                                <p className="text-[11px] text-slate-500">{doc.spec}</p>
                                {appForm.documents[doc.key] && (
                                  <p className="mt-0.5 text-[11px] font-bold text-[#15803D]">✓ {appForm.documents[doc.key]}</p>
                                )}
                              </div>
                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-3.5 py-2 text-xs font-extrabold text-[#5B21B6] hover:bg-purple-100">
                                <Upload className="h-3.5 w-3.5" /> Choose File
                                <input
                                  type="file"
                                  accept={doc.accept}
                                  className="sr-only"
                                  onChange={(e) => handleDocumentPick(doc.key, e.target.files?.[0], doc.maxKb)}
                                />
                              </label>
                            </div>
                          ))}
                        </div>
                        <div className="flex justify-between pt-2">
                          <button type="button" onClick={() => setAppStep(5)} className="rounded-full border border-slate-300 px-5 py-2 text-xs font-bold text-slate-700">← Previous</button>
                          <button type="button" onClick={() => validateAndAdvanceStep(7)} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-6 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110">
                            Save &amp; Next <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* STEP 7 (SCREEN 10): REVIEW & SUBMIT */}
                    {appStep === 7 && (
                      <div className="space-y-4">
                        <h3 className="text-lg font-black text-[#2E1065]">7. Review Application</h3>
                        <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50 text-xs">
                          {[
                            ['Candidate Name', appForm.candidateName],
                            ['Date of Birth', appForm.dateOfBirth],
                            ['Gender', appForm.gender],
                            ['Category', appForm.category],
                            ["Father's / Mother's Name", `${appForm.fatherName} / ${appForm.motherName}`],
                            ['School & Class', `${appForm.schoolName} (${appForm.currentClass})`],
                            ['Scholarship Scheme (Classes)', appForm.selectedClasses.join(', ')],
                            ['Test Type', appForm.testType],
                            ['Exam Centre (1st / 2nd)', `${appForm.examCentreFirst} / ${appForm.examCentreSecond}`],
                            ['Exam Medium', appForm.examMedium],
                            ['Application Form Fee', '₹400.00'],
                          ].map(([k, v]) => (
                            <div key={k} className="grid grid-cols-12 gap-2 px-4 py-2.5">
                              <dt className="col-span-5 font-bold text-slate-600">{k}</dt>
                              <dd className="col-span-7 font-extrabold text-[#1E1B4B]">{v}</dd>
                            </div>
                          ))}
                        </dl>

                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 text-[11px] leading-relaxed text-slate-700 space-y-1">
                          <p className="font-black text-[#0B2545]">Terms &amp; Conditions ({organizationName}):</p>
                          <p>• Schedule: Start <strong>15-12-2026</strong> · Final Last Date <strong>25-01-2027</strong> · Admit Card <strong>30/01/2027</strong> · Exam <strong>07/02/2027</strong> · Result <strong>15/02/2027</strong>.</p>
                          <p>• Examination fee once paid is strictly <strong>non-refundable and non-transferable</strong>. Any false details or unfair means will result in cancellation of candidature.</p>
                        </div>

                        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 text-xs font-bold text-[#0B2545]">
                          <input
                            type="checkbox"
                            checked={appForm.declarationAccepted}
                            onChange={(e) => setAppForm((f) => ({ ...f, declarationAccepted: e.target.checked }))}
                            className="mt-0.5 h-4 w-4 rounded border-emerald-400 text-[#087A35]"
                          />
                          <span>I hereby declare that all the information provided by me is true, complete and correct, and I accept all Scholarship Terms &amp; Conditions of {organizationName}.</span>
                        </label>

                        <div className="flex flex-wrap justify-between gap-3 pt-2">
                          <button type="button" onClick={() => setAppStep(1)} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-50 px-5 py-2.5 text-xs font-extrabold text-[#0B2545] hover:bg-slate-100">
                            <Edit3 className="h-3.5 w-3.5" /> Edit Details
                          </button>
                          <button
                            type="button"
                            onClick={() => validateAndAdvanceStep(8)}
                            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#087A35] px-7 py-2.5 text-xs font-black text-white shadow-md hover:brightness-110"
                          >
                            Final Submit &amp; Proceed to {formatInrFromPaise(feeSplit.grossFeePaise)} Payment <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* STEP 8 (SCREEN 11): FEE PAYMENT (Grow India Razorpay / UPI) */}
                    {appStep === 8 && (
                      <form onSubmit={(e) => void handleFinalPaySubmit(e)} className="space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-lg font-black text-[#0B2545]">{organizationName} — Application Fee Payment</h3>
                          <button type="button" onClick={() => setAppStep(7)} className="text-xs font-bold text-slate-600 hover:underline">
                            ← Back to Review
                          </button>
                        </div>

                        <div className="overflow-hidden rounded-xl border border-slate-200 text-xs">
                          <div className="flex justify-between bg-white px-4 py-2.5">
                            <span className="font-semibold text-slate-600">Application Fee (Class 3–10 Scholarship)</span>
                            <span className="font-mono font-bold text-slate-900">{formatInrFromPaise(feeSplit.grossFeePaise)}</span>
                          </div>
                          <div className="flex justify-between border-t border-slate-100 bg-white px-4 py-2.5">
                            <span className="font-semibold text-slate-600">Convenience Fee</span>
                            <span className="font-mono font-bold text-slate-900">₹0.00</span>
                          </div>
                          <div className="flex justify-between border-t border-emerald-200 bg-emerald-50 px-4 py-3 text-sm">
                            <span className="font-black text-[#14532D]">Total Payable Amount</span>
                            <span className="font-mono font-black text-[#087A35]">{formatInrFromPaise(feeSplit.grossFeePaise)}</span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <p className="text-xs font-black text-[#0B2545]">Payment Method</p>
                          <div className={`grid gap-2 ${razorpayEnabled ? 'sm:grid-cols-1' : 'sm:grid-cols-3'}`}>
                            {(razorpayEnabled
                              ? [
                                  { id: 'Razorpay' as const, label: `${organizationName} Razorpay (UPI / Card / NetBanking)` },
                                ]
                              : [
                                  { id: 'UPI' as const, label: 'UPI (GPay / PhonePe / Paytm)' },
                                  { id: 'Card' as const, label: 'Debit Card / Credit Card' },
                                  { id: 'NetBanking' as const, label: 'Net Banking' },
                                ]
                            ).map((pm) => (
                              <label
                                key={pm.id}
                                className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-xs font-bold ${
                                  appForm.paymentMethod === pm.id
                                    ? 'border-[#087A35] bg-emerald-50 text-[#0B2545]'
                                    : 'border-slate-200 bg-white text-slate-600'
                                }`}
                              >
                                <input
                                  type="radio"
                                  checked={appForm.paymentMethod === pm.id}
                                  onChange={() => setAppForm((f) => ({ ...f, paymentMethod: pm.id }))}
                                />
                                <span>{pm.label}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        {appForm.paymentMethod === 'Razorpay' && razorpayEnabled ? (
                          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs text-slate-700 space-y-1.5">
                            <p className="flex items-center gap-1.5 text-sm font-black text-[#065F2A]">
                              <ShieldCheck className="h-4 w-4 text-[#087A35]" /> Official {organizationName} Razorpay Checkout
                            </p>
                            <p>
                              Click the button below to pay <strong>{formatInrFromPaise(feeSplit.grossFeePaise)}</strong> securely via UPI, Debit/Credit Card, or NetBanking. Your scholarship application will submit automatically right after verified payment.
                            </p>
                          </div>
                        ) : (
                          <>
                            {/* Direct UPI QR Gateway Fallback */}
                            <div className="flex flex-col items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:flex-row">
                              <div
                                className="h-40 w-40 shrink-0 rounded-xl border border-slate-200 bg-white p-2 shadow-2xs"
                                dangerouslySetInnerHTML={{ __html: scholarshipQrSvg }}
                              />
                              <div className="flex-1 space-y-2 text-xs text-slate-700">
                                <p className="flex items-center gap-1.5 text-sm font-black text-[#14532D]">
                                  <QrCode className="h-4 w-4" /> Scan &amp; Pay Exact {formatInrFromPaise(feeSplit.grossFeePaise)}
                                </p>
                                <p>
                                  Scan using PhonePe, Google Pay, Paytm, or BHIM. Official UPI ID:{' '}
                                  <strong className="font-mono text-[#087A35]">{activeUpiId}</strong> ({activeUpiPayee}).
                                </p>
                                <a
                                  href={scholarshipUpiUri}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A35] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#065F2A]"
                                >
                                  <Smartphone className="h-3.5 w-3.5" /> Open UPI App &amp; Pay {formatInrFromPaise(feeSplit.grossFeePaise)}
                                </a>
                              </div>
                            </div>

                            <label className="block text-xs font-bold text-slate-800">
                              UPI Transaction ID / 12-Digit UTR *
                              <input
                                required
                                minLength={6}
                                maxLength={40}
                                value={appForm.utrNumber}
                                onChange={(e) => setAppForm((f) => ({ ...f, utrNumber: e.target.value.toUpperCase() }))}
                                placeholder="Enter 12-digit UPI UTR after completing payment"
                                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase"
                              />
                            </label>
                          </>
                        )}

                        <button
                          type="submit"
                          disabled={busy}
                          className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#087A35] px-6 py-3.5 text-sm font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
                        >
                          <CreditCard className="h-4 w-4" />
                          {busy
                            ? 'Processing Payment & Submitting…'
                            : appForm.paymentMethod === 'Razorpay' && razorpayEnabled
                              ? `Pay ${formatInrFromPaise(feeSplit.grossFeePaise)} via Grow India Razorpay & Submit →`
                              : `Confirm ${formatInrFromPaise(feeSplit.grossFeePaise)} Payment & Submit Application →`}
                        </button>
                      </form>
                    )}
                  </div>
                )
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

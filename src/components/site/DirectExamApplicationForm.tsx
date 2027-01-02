import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  HelpCircle,
  LifeBuoy,
  Loader2,
  LogIn,
  Save,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import {
  getRegisteredRazorpayHost,
  isGrowIndiaSlug,
  openNgoRazorpayCheckout,
  type NgoRazorpayConfig,
} from '../../utils/razorpayCheckout';
import {
  buildUpiUri,
  calculateFormFeeWithPlatformFee,
  formatInrFromPaise,
  normalizeUtr,
} from '../../utils/subscription';
import type { DirectApplyTarget, OtrPrefillData } from './PublicDirectApplyModal';
import {
  EXAM_APPLICATION_STEPS,
  INITIAL_FORM_DATA,
  generateDraftId,
  validateStep,
  type DocumentCategoryKey,
  type ExamApplicationFormData,
  type ExamReceipt,
  type ExamStepId,
  type FieldErrors,
  type UploadedDocFile,
} from './examApplication/types';
import { StepPersonalDetails } from './examApplication/StepPersonalDetails';
import { StepEducationalDetails } from './examApplication/StepEducationalDetails';
import { StepContactDetails } from './examApplication/StepContactDetails';
import { StepUploadDocuments } from './examApplication/StepUploadDocuments';
import { StepExamCentre } from './examApplication/StepExamCentre';
import { StepDeclaration } from './examApplication/StepDeclaration';
import { StepPayment } from './examApplication/StepPayment';
import { ApplicationSuccessView } from './examApplication/ApplicationSuccessView';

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
  razorpayConfig?: NgoRazorpayConfig;
  studentLoginHref?: string;
  onSwitchToOtr?: (prefill: OtrPrefillData) => void;
  onClose: () => void;
}

const FAQS = [
  {
    q: 'Can I save my application as a draft and continue later?',
    a: 'Yes. Click "Save Draft" on any step to save your entered fields in this browser. Uploaded files should be re-attached if you reopen in a new session.',
  },
  {
    q: 'How will this exam application appear in my Student Portal?',
    a: 'When you register for OTR or login with the same Email Address or 10-digit Mobile Number used here, your exam application is automatically linked to your Student Portal.',
  },
  {
    q: 'What file formats are accepted in Upload Documents?',
    a: 'Passport photograph and signature accept JPG/PNG (max 2 MB and 1 MB). Marksheets and supporting certificates accept PDF, JPG, or PNG (max 2 MB).',
  },
  {
    q: 'Where do I get my Application PDF and Admit Card?',
    a: 'Your Application PDF is available for immediate download on the confirmation screen and is also emailed to your registered address. Admit Cards are released inside the Student Portal.',
  },
] as const;

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || 'CD';

export const DirectExamApplicationForm: React.FC<DirectExamApplicationFormProps> = ({
  target,
  siteSlug,
  preview = false,
  organizationName,
  organizationLogoUrl,
  brandingRemoved = false,
  paymentGateway,
  razorpayConfig,
  studentLoginHref,
  onSwitchToOtr,
  onClose,
}) => {
  const draftStorageKey = `eltnoy_exam_draft_${target.examCode}`;

  const [step, setStep] = useState<ExamStepId>(1);
  const [completedSteps, setCompletedSteps] = useState<ExamStepId[]>([]);
  const [draftId, setDraftId] = useState<string>(() => generateDraftId(target.examCode));
  const [formData, setFormData] = useState<ExamApplicationFormData>(INITIAL_FORM_DATA);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [paymentFailure, setPaymentFailure] = useState<string | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<ExamReceipt | null>(null);

  const [showHelpdesk, setShowHelpdesk] = useState(false);
  const [showFaqs, setShowFaqs] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isGrowIndia = isGrowIndiaSlug(siteSlug);
  const razorpayEnabled = Boolean((razorpayConfig?.enabled || isGrowIndia) && siteSlug);

  // Open Grow India scholarship form on Grow India's registered domain so Grow India Razorpay Checkout works
  useEffect(() => {
    if (preview || typeof window === 'undefined' || !siteSlug) return;
    const registeredHost = getRegisteredRazorpayHost(siteSlug);
    const currentHost = window.location.hostname.toLowerCase();
    if (registeredHost && (currentHost === 'eltnoy.com' || currentHost === 'www.eltnoy.com')) {
      const redirectUrl = new URL(window.location.href);
      redirectUrl.protocol = 'https:';
      redirectUrl.hostname = `www.${registeredHost}`;
      redirectUrl.pathname = '/';
      redirectUrl.search = `?page=scholarship&openExam=${encodeURIComponent(target.examCode)}`;
      window.location.assign(redirectUrl.toString());
    }
  }, [preview, siteSlug, target.examCode]);

  useEffect(() => {
    if (razorpayEnabled) {
      setFormData((prev) =>
        prev.paymentMethod === 'upi' && !prev.utrNumber
          ? { ...prev, paymentMethod: 'razorpay' }
          : prev,
      );
    }
  }, [razorpayEnabled]);

  // Restore saved draft if present
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        draftId?: string;
        step?: ExamStepId;
        completedSteps?: ExamStepId[];
        data?: Partial<ExamApplicationFormData>;
      };
      if (parsed.draftId) setDraftId(parsed.draftId);
      if (parsed.data) {
        setFormData((prev) => ({ ...prev, ...parsed.data, documents: prev.documents }));
      }
      if (Array.isArray(parsed.completedSteps)) {
        setCompletedSteps(parsed.completedSteps);
      }
      if (parsed.step && parsed.step >= 1 && parsed.step <= 7) {
        setStep(parsed.step);
      }
    } catch {
      // Ignore malformed draft
    }
  }, [draftStorageKey]);

  const baseFeePaise =
    typeof target.feePaise === 'number' && Number.isFinite(target.feePaise)
      ? Math.max(0, Math.round(target.feePaise))
      : Math.max(0, Math.round((target.feeRupees || 0) * 100));

  const feeBreakdown = useMemo(
    () => calculateFormFeeWithPlatformFee(baseFeePaise),
    [baseFeePaise],
  );
  const isPaidExam = feeBreakdown.totalPayablePaise > 0;
  const upiId = isGrowIndia ? '' : (target.upiId || paymentGateway?.upiId || '').trim();
  const upiPayeeName = (target.upiPayeeName || paymentGateway?.upiPayeeName || organizationName || 'Organization').trim();

  const upiUri = useMemo(() => {
    if (!isPaidExam) return '';
    return buildUpiUri({
      upiId,
      payeeName: upiPayeeName,
      amountPaise: feeBreakdown.totalPayablePaise,
      note: `${target.examCode} ${formData.candidateName || 'Exam Fee'}`.trim(),
    });
  }, [isPaidExam, upiId, upiPayeeName, feeBreakdown.totalPayablePaise, target.examCode, formData.candidateName]);

  const qrSvgMarkup = useMemo(
    () => (upiUri ? generateQrSvgMarkup(upiUri, 2) : ''),
    [upiUri],
  );

  const scrollToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFieldChange = <K extends keyof ExamApplicationFormData>(
    key: K,
    value: ExamApplicationFormData[K],
  ) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
    setBannerError(null);
    if (key === 'utrNumber') setPaymentFailure(null);
    setFieldErrors((prev) => {
      if (!prev[String(key)]) return prev;
      const next = { ...prev };
      delete next[String(key)];
      return next;
    });
  };

  const handleUploadDoc = (key: DocumentCategoryKey, file: UploadedDocFile | null) => {
    setFormData((prev) => {
      const nextDocs = { ...prev.documents };
      if (file) nextDocs[key] = file;
      else delete nextDocs[key];
      return { ...prev, documents: nextDocs };
    });
    setIsDirty(true);
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleDocError = (key: DocumentCategoryKey, message: string | null) => {
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });
  };

  const handleSaveDraft = () => {
    try {
      const { documents: _omitDocs, ...serializable } = formData;
      localStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          draftId,
          step,
          completedSteps,
          data: serializable,
        }),
      );
      const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setDraftSavedAt(nowLabel);
      setIsDirty(false);
    } catch {
      setBannerError('Could not save draft in browser storage.');
    }
  };

  const handleRequestClose = () => {
    if (isDirty && !receipt) {
      setShowLeaveConfirm(true);
    } else {
      onClose();
    }
  };

  const triggerOtrSwitch = () => {
    onSwitchToOtr?.({
      fullName: formData.candidateName.trim(),
      fatherName: formData.fatherName.trim(),
      dateOfBirth: formData.dateOfBirth,
      gender: formData.gender,
      category: formData.category,
      email: formData.email.trim().toLowerCase(),
      mobile: formData.phone.replace(/\D/g, '').slice(-10),
    });
  };

  const handleNextStep = () => {
    const errors = validateStep(step, formData, isPaidExam);
    const errorCount = Object.keys(errors).length;
    if (errorCount > 0) {
      setFieldErrors(errors);
      setBannerError(
        errorCount === 1
          ? 'Please correct the highlighted field below before continuing.'
          : `Please complete or correct ${errorCount} highlighted fields before continuing.`,
      );
      scrollToTop();
      return;
    }

    setFieldErrors({});
    setBannerError(null);
    setCompletedSteps((prev) => (prev.includes(step) ? prev : [...prev, step]));

    if (step < 7) {
      const nextStep = (step + 1) as ExamStepId;
      setStep(nextStep);
      scrollToTop();
    }
  };

  const handlePrevStep = () => {
    if (step > 1) {
      setBannerError(null);
      setFieldErrors({});
      setStep((step - 1) as ExamStepId);
      scrollToTop();
    }
  };

  const handleSubmitFinal = async () => {
    if (busy) return;
    setBannerError(null);
    setPaymentFailure(null);

    if (preview) {
      setPaymentFailure('Exam application submission is active on the live published website.');
      return;
    }

    // Validate all required steps before final backend submission
    for (const checkStep of [1, 2, 3, 4, 5, 6, 7] as ExamStepId[]) {
      const errs = validateStep(checkStep, formData, isPaidExam);
      if (Object.keys(errs).length > 0) {
        setFieldErrors(errs);
        setStep(checkStep);
        setBannerError(`Please complete all mandatory fields in Step ${checkStep} before submitting.`);
        scrollToTop();
        return;
      }
    }

    setBusy(true);
    try {
      const endpoint = siteSlug
        ? `/api/public/sites/${encodeURIComponent(siteSlug)}/apply-exam`
        : '/api/public/apply-exam';

      const cleanPhone = formData.phone.replace(/\D/g, '').slice(-10);
      let razorpayOrderId = '';
      let razorpayPaymentId = '';
      if (isPaidExam && formData.paymentMethod === 'razorpay' && razorpayEnabled && siteSlug) {
        const payRes = await openNgoRazorpayCheckout({
          siteSlug,
          orgName: organizationName,
          amountInr: Math.max(1, Math.round(feeBreakdown.totalPayablePaise / 100)),
          purpose: `Scholarship Exam Fee: ${target.examCode}`.slice(0, 120),
          donorName: formData.candidateName.trim(),
          email: formData.email.trim().toLowerCase(),
          mobile: cleanPhone,
          donorAddress: `${formData.permanentAddress.trim()}, ${formData.city.trim()}, ${formData.district.trim()}, ${formData.state.trim()} - ${formData.pinCode.trim()}`.slice(0, 320),
          donorType: 'Individual',
          want80G: false,
          themeColor: '#087A35',
        });
        razorpayOrderId = payRes.orderId;
        razorpayPaymentId = payRes.paymentId;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examCode: target.examCode,
          candidateName: formData.candidateName.trim(),
          fatherName: formData.fatherName.trim(),
          dateOfBirth: formData.dateOfBirth,
          gender: formData.gender,
          category: formData.category,
          email: formData.email.trim().toLowerCase(),
          phone: cleanPhone,
          firstCityPreference: formData.firstCityPreference,
          secondCityPreference: formData.secondCityPreference,
          languageMedium: formData.languageMedium,
          utrNumber: isPaidExam && !razorpayPaymentId ? normalizeUtr(formData.utrNumber) : '',
          razorpayOrderId,
          razorpayPaymentId,
        }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        application?: ExamReceipt;
        error?: string;
      };

      if (!res.ok || !body.application) {
        setPaymentFailure(body.error || 'Could not submit exam application. Please verify your details and try again.');
        scrollToTop();
        return;
      }

      setReceipt(body.application);
      setCompletedSteps([1, 2, 3, 4, 5, 6, 7]);
      setIsDirty(false);
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // ignore
      }
      scrollToTop();
    } catch (caught) {
      setPaymentFailure(caught instanceof Error ? caught.message : 'Network error. Please retry your submission.');
      scrollToTop();
    } finally {
      setBusy(false);
    }
  };

  const currentStepMeta = EXAM_APPLICATION_STEPS[step - 1];
  const completionPct = receipt ? 100 : Math.round((completedSteps.length / 7) * 100);
  const candidateDisplayName = formData.candidateName.trim() || 'Candidate';

  return (
    <div
      ref={scrollContainerRef}
      role="region"
      aria-label={`${organizationName} Scholarship Examination Application Portal`}
      className="fixed inset-0 z-50 overflow-y-auto bg-[#EEF4F0] text-[#0B2545] antialiased"
    >
      {/* 1. GLOBAL HEADER */}
      <header className="sticky top-0 z-30 border-b border-emerald-200 bg-white/95 backdrop-blur-sm print:hidden">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={organizationLogoUrl || '/assets/grow-india-logo.svg'}
              alt={organizationName}
              onError={(e) => {
                if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) {
                  e.currentTarget.src = '/assets/grow-india-logo.svg';
                }
              }}
              className="h-10 w-10 shrink-0 rounded-lg border border-emerald-200 bg-white object-contain p-0.5"
            />
            <div className="hidden h-6 w-px bg-slate-200 sm:block" />
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-tight text-[#0B2545]">
                {organizationName}
              </p>
              <p className="truncate text-[11px] font-bold text-[#087A35]">
                Official Scholarship &amp; Examination Application Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={handleRequestClose}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4E1EF] bg-white px-3 py-1.5 text-xs font-bold text-[#201A3B] transition hover:bg-[#F7F8FC]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back to Website</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowHelpdesk((v) => !v);
                setShowFaqs(false);
                setShowProfileMenu(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-[#F7F8FC] hover:text-[#351078]"
            >
              <LifeBuoy className="h-4 w-4 text-[#5126A5]" />
              <span className="hidden md:inline">Helpdesk</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowFaqs((v) => !v);
                setShowHelpdesk(false);
                setShowProfileMenu(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-[#F7F8FC] hover:text-[#351078]"
            >
              <HelpCircle className="h-4 w-4 text-[#5126A5]" />
              <span className="hidden md:inline">FAQs</span>
            </button>

            {/* Candidate Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu((v) => !v);
                  setShowHelpdesk(false);
                  setShowFaqs(false);
                }}
                className="inline-flex items-center gap-2 rounded-full border border-[#E4E1EF] bg-[#F7F8FC] py-1 pl-1.5 pr-2.5 text-xs font-bold text-[#201A3B] transition hover:border-[#5126A5]/40"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#351078] text-[11px] font-extrabold text-white">
                  {initialsOf(candidateDisplayName)}
                </span>
                <span className="hidden max-w-[110px] truncate sm:inline">{candidateDisplayName}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              </button>

              {showProfileMenu && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-[#E4E1EF] bg-white p-2 shadow-xl">
                  <div className="border-b border-[#E4E1EF] px-3 py-2">
                    <p className="truncate text-xs font-extrabold text-[#201A3B]">{candidateDisplayName}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {formData.email || 'Guest Applicant'}
                    </p>
                  </div>
                  <div className="mt-1 space-y-1">
                    {onSwitchToOtr && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowProfileMenu(false);
                          triggerOtrSwitch();
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#351078] transition hover:bg-[#F7F8FC]"
                      >
                        <UserPlus className="h-4 w-4" /> OTR Registration
                      </button>
                    )}
                    {studentLoginHref && (
                      <a
                        href={studentLoginHref}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-[#15945B] transition hover:bg-[#15945B]/10"
                      >
                        <LogIn className="h-4 w-4" /> Student Portal Login
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 2. COMPACT APPLICATION INFORMATION STRIP */}
        <div className="border-t border-emerald-700/30 bg-gradient-to-r from-[#0B2545] via-[#0D4A3E] to-[#087A35] text-white">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-4 py-2 text-xs sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-extrabold">
                <FileText className="h-3.5 w-3.5 text-[#FACC15]" />
                {target.title}
                <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px]">
                  {target.examCode}
                </span>
              </span>
              <span className="text-emerald-100">
                {receipt ? 'Application No:' : 'Draft ID:'}{' '}
                <strong className="font-mono text-white">{receipt ? receipt.applicationNumber : draftId}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-emerald-100">
              {target.mode && <span>Mode: <strong className="text-white">{target.mode}</strong></span>}
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3 text-[#FACC15]" /> Last Date: <strong className="text-white">25-01-2027</strong>
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                  receipt
                    ? 'bg-[#087A35] text-white'
                    : draftSavedAt
                      ? 'bg-emerald-400/25 text-emerald-100'
                      : 'bg-white/15 text-white'
                }`}
              >
                {receipt ? 'Submitted' : draftSavedAt ? `Draft Saved · ${draftSavedAt}` : 'In Progress'}
              </span>
            </div>
          </div>
          <div className="border-t border-white/10 bg-[#081C36]/80 px-4 py-1.5 text-[11px] text-emerald-100 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <span><strong>Start:</strong> 15-12-2026</span>
              <span><strong>Final Last Date:</strong> 25-01-2027</span>
              <span><strong>Admit Card:</strong> 30/01/2027</span>
              <span><strong>Exam Date:</strong> 07/02/2027</span>
              <span><strong>Result:</strong> 15/02/2027</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        {/* 3. SEVEN-STEP PROGRESS INDICATOR */}
        {!receipt && (
          <section aria-label="Application progress" className="mb-6 print:hidden">
            {/* Desktop Horizontal 7-Step Indicator */}
            <div className="hidden rounded-2xl border border-[#E4E1EF] bg-white p-5 shadow-2xs lg:block">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Application Progress — Step {step} of 7
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#15945B]">
                  <ShieldCheck className="h-4 w-4" />
                  {completionPct}% Completed
                </span>
              </div>

              <ol className="grid grid-cols-7 gap-2">
                {EXAM_APPLICATION_STEPS.map((s, idx) => {
                  const isCompleted = completedSteps.includes(s.id) && s.id !== step;
                  const isCurrent = s.id === step;
                  const isClickable = completedSteps.includes(s.id) || s.id < step;

                  return (
                    <li key={s.id} className="relative flex flex-col items-center text-center">
                      {idx < EXAM_APPLICATION_STEPS.length - 1 && (
                        <div
                          aria-hidden="true"
                          className={`absolute left-[calc(50%+18px)] right-[calc(-50%+18px)] top-4 h-0.5 ${
                            completedSteps.includes(s.id) ? 'bg-[#15945B]' : 'bg-[#E4E1EF]'
                          }`}
                        />
                      )}
                      <button
                        type="button"
                        disabled={!isClickable}
                        onClick={() => {
                          if (!isClickable) return;
                          setBannerError(null);
                          setFieldErrors({});
                          setStep(s.id);
                        }}
                        className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-extrabold transition ${
                          isCompleted
                            ? 'bg-[#15945B] text-white shadow-xs'
                            : isCurrent
                              ? 'bg-[#351078] text-white ring-4 ring-[#5126A5]/20'
                              : 'border border-[#E4E1EF] bg-white text-slate-400'
                        } ${isClickable ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        {isCompleted ? <Check className="h-4 w-4" /> : s.id}
                      </button>
                      <span
                        className={`mt-2 text-[11px] font-bold leading-tight ${
                          isCurrent
                            ? 'text-[#351078]'
                            : isCompleted
                              ? 'text-[#15945B]'
                              : 'text-slate-400'
                        }`}
                      >
                        {s.title}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>

            {/* Mobile & Tablet Compact Stepper */}
            <div className="rounded-2xl border border-[#E4E1EF] bg-white p-4 shadow-2xs lg:hidden">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#5126A5]">
                    Step {step} of 7
                  </p>
                  <p className="text-sm font-extrabold text-[#201A3B]">{currentStepMeta.title}</p>
                </div>
                <span className="rounded-full bg-[#15945B]/10 px-2.5 py-1 text-xs font-extrabold text-[#15945B]">
                  {completionPct}% Done
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E4E1EF]">
                <div
                  className="h-full rounded-full bg-[#351078] transition-all duration-300"
                  style={{ width: `${Math.round((step / 7) * 100)}%` }}
                />
              </div>
            </div>
          </section>
        )}

        {/* Validation Banner */}
        {bannerError && !receipt && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{bannerError}</span>
          </div>
        )}

        {/* 4. MAIN FORM CARD OR SUCCESS CONFIRMATION */}
        <div className="rounded-2xl border border-[#E4E1EF] bg-white p-5 shadow-sm sm:p-8">
          {receipt ? (
            <ApplicationSuccessView
              receipt={receipt}
              data={formData}
              isPaidExam={isPaidExam}
              studentLoginHref={studentLoginHref}
              onSwitchToOtr={onSwitchToOtr ? triggerOtrSwitch : undefined}
              onClose={onClose}
            />
          ) : (
            <>
              {step === 1 && (
                <StepPersonalDetails
                  data={formData}
                  errors={fieldErrors}
                  onChange={handleFieldChange}
                />
              )}
              {step === 2 && (
                <StepEducationalDetails
                  data={formData}
                  errors={fieldErrors}
                  onChange={handleFieldChange}
                />
              )}
              {step === 3 && (
                <StepContactDetails
                  data={formData}
                  errors={fieldErrors}
                  onChange={handleFieldChange}
                />
              )}
              {step === 4 && (
                <StepUploadDocuments
                  data={formData}
                  errors={fieldErrors}
                  onUploadDoc={handleUploadDoc}
                  onDocError={handleDocError}
                />
              )}
              {step === 5 && (
                <StepExamCentre
                  data={formData}
                  errors={fieldErrors}
                  onChange={handleFieldChange}
                />
              )}
              {step === 6 && (
                <StepDeclaration
                  organizationName={organizationName}
                  examTitle={target.title}
                  data={formData}
                  errors={fieldErrors}
                  onChange={handleFieldChange}
                />
              )}
              {step === 7 && (
                <StepPayment
                  draftId={draftId}
                  examTitle={target.title}
                  examCode={target.examCode}
                  organizationName={organizationName}
                  razorpayEnabled={razorpayEnabled}
                  feeBreakdown={feeBreakdown}
                  isPaidExam={isPaidExam}
                  upiId={upiId}
                  upiPayeeName={upiPayeeName}
                  upiUri={upiUri}
                  qrSvgMarkup={qrSvgMarkup}
                  data={formData}
                  errors={fieldErrors}
                  paymentFailure={paymentFailure}
                  onRetryPayment={() => void handleSubmitFinal()}
                  onChange={handleFieldChange}
                />
              )}

              {/* 5. CONSISTENT BOTTOM NAVIGATION & ACTION BAR */}
              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E1EF] pt-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={step === 1 || busy}
                    onClick={handlePrevStep}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4E1EF] bg-white px-4 py-2.5 text-xs font-bold text-[#201A3B] transition hover:bg-[#F7F8FC] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <ArrowLeft className="h-4 w-4" /> Previous
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveDraft}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#5126A5]/30 bg-white px-4 py-2.5 text-xs font-bold text-[#351078] transition hover:bg-[#351078]/5 disabled:opacity-50"
                  >
                    {draftSavedAt && !isDirty ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-[#15945B]" /> Draft Saved
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" /> Save Draft
                      </>
                    )}
                  </button>
                </div>

                {step < 7 ? (
                  <button
                    type="button"
                    disabled={step === 6 && !formData.declarationAccepted}
                    onClick={handleNextStep}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0B2545] to-[#087A35] px-6 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <span>
                      {step === 6
                        ? isPaidExam
                          ? 'Proceed to Payment'
                          : 'Continue to Review & Submit'
                        : `Save & Continue: ${EXAM_APPLICATION_STEPS[step].shortTitle}`}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy || (isPaidExam && formData.paymentMethod !== 'upi' && formData.paymentMethod !== 'razorpay')}
                    onClick={() => void handleSubmitFinal()}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#087A35] px-7 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#065F2A] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Verifying &amp; Submitting…
                      </>
                    ) : isPaidExam ? (
                      <>
                        {formData.paymentMethod === 'razorpay' && razorpayEnabled
                          ? `Pay Now ${formatInrFromPaise(feeBreakdown.totalPayablePaise)} via Razorpay & Submit`
                          : `Pay Now ${formatInrFromPaise(feeBreakdown.totalPayablePaise)} & Submit`}
                        <ArrowRight className="h-4 w-4" />
                      </>
                    ) : (
                      <>
                        Submit Application (Free · ₹0)
                        <CheckCircle2 className="h-4 w-4" />
                      </>
                    )}
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {!brandingRemoved && (
          <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-600">
            <div className="flex items-center gap-2">
              <img src={organizationLogoUrl || '/assets/grow-india-logo.svg'} alt={organizationName} className="h-5 w-5 object-contain" />
              <span className="font-bold text-[#0B2545]">{organizationName}</span>
              <span>· Official Scholarship &amp; Examination Portal</span>
            </div>
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              growindiango.org · Secured Application Portal
            </span>
          </footer>
        )}
      </main>

      {/* Helpdesk Modal */}
      {showHelpdesk && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exam-helpdesk-modal-title"
          tabIndex={-1}
          onKeyDown={(e) => { if (e.key === 'Escape') setShowHelpdesk(false); }}
          onClick={() => setShowHelpdesk(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-[#E4E1EF] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 id="exam-helpdesk-modal-title" className="flex items-center gap-2 text-base font-extrabold text-[#201A3B]">
                <LifeBuoy className="h-5 w-5 text-[#5126A5]" /> Candidate Helpdesk
              </h3>
              <button
                type="button"
                onClick={() => setShowHelpdesk(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs text-slate-600">
              <p>Need assistance with your online examination application, document upload, or fee verification?</p>
              <div className="rounded-xl border border-[#E4E1EF] bg-[#F7F8FC] p-3.5 space-y-1.5">
                <p><strong>Support Email:</strong> {brandingRemoved || isGrowIndia ? 'growindia.ngo@gmail.com' : 'support@eltnoy.com'}</p>
                <p><strong>Support Hours:</strong> Mon – Sat, 9:30 AM to 6:30 PM IST</p>
                <p><strong>Reference Draft ID:</strong> <span className="font-mono font-bold text-[#351078]">{draftId}</span></p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FAQs Modal */}
      {showFaqs && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exam-faqs-modal-title"
          tabIndex={-1}
          onKeyDown={(e) => { if (e.key === 'Escape') setShowFaqs(false); }}
          onClick={() => setShowFaqs(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl border border-[#E4E1EF] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 id="exam-faqs-modal-title" className="flex items-center gap-2 text-base font-extrabold text-[#201A3B]">
                <HelpCircle className="h-5 w-5 text-[#5126A5]" /> Frequently Asked Questions
              </h3>
              <button
                type="button"
                onClick={() => setShowFaqs(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-1">
              {FAQS.map((item) => (
                <div key={item.q} className="rounded-xl border border-[#E4E1EF] bg-[#F7F8FC] p-3.5">
                  <p className="text-xs font-extrabold text-[#351078]">{item.q}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Leave Confirmation Modal */}
      {showLeaveConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exam-leave-confirm-title"
          tabIndex={-1}
          onKeyDown={(e) => { if (e.key === 'Escape') setShowLeaveConfirm(false); }}
          onClick={() => setShowLeaveConfirm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-[#E4E1EF] bg-white p-6 shadow-2xl">
            <h3 id="exam-leave-confirm-title" className="text-base font-extrabold text-[#201A3B]">Leave Incomplete Application?</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              You have unsaved changes in your examination application. Save your draft first so you can resume right where you left off.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowLeaveConfirm(false)}
                className="rounded-xl border border-[#E4E1EF] bg-white px-4 py-2 text-xs font-bold text-[#201A3B] hover:bg-[#F7F8FC]"
              >
                Continue Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSaveDraft();
                  setShowLeaveConfirm(false);
                  onClose();
                }}
                className="rounded-xl bg-[#351078] px-4 py-2 text-xs font-bold text-white hover:bg-[#5126A5]"
              >
                Save Draft &amp; Exit
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowLeaveConfirm(false);
                  onClose();
                }}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                Leave Without Saving
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// In-Portal Multi-Step Forms for Kids Academy Website Template (ET-005)
// Mirrors the NGO Portal multi-step design (Header + Sub-Nav + Left Stepper + Right Form Card + Live UPI QR Payment + Receipt)
// All forms open directly inside the Academy portal (no external redirects, no cramped popups).
import React, { useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Award, Briefcase, CheckCircle2, ClipboardList,
  CreditCard, Edit3, FileText, GraduationCap, Percent, Printer, QrCode,
  ShoppingBag, Smartphone, Upload,
} from 'lucide-react';
import { buildUpiUri } from '../../utils/subscription';
import { generateQrSvgMarkup } from '../../utils/qrCode';

export type AcademyPortalFormTarget =
  | { kind: 'registration' }
  | { kind: 'admission' }
  | { kind: 'scholarship' }
  | { kind: 'job' }
  | {
      kind: 'buy_note';
      item: {
        id: string;
        title: string;
        targetExam: string;
        formatLabel: string;
        pagesOrTests: string;
        priceRupees: number;
      };
    };

export interface AcademyPortalFormsProps {
  target: AcademyPortalFormTarget;
  onSwitchTarget: (next: AcademyPortalFormTarget) => void;
  onBackToHome: () => void;
  academyName: string;
  tagline: string;
  logoUrl: string | null;
  initials: string;
  siteSlug: string;
  brandingRemoved: boolean;
  upiId: string;
  upiPayee: string;
  registrationFeeRupees: number;
  admissionFeeRupees: number;
  scholarshipFeeRupees: number;
  paymentPercentActive: boolean;
  paymentPercent: number;
}

const INDIAN_STATES = [
  'Madhya Pradesh', 'Uttar Pradesh', 'Rajasthan', 'Delhi', 'Haryana',
  'Punjab', 'Bihar', 'Maharashtra', 'Gujarat', 'Uttarakhand',
  'Himachal Pradesh', 'Jharkhand', 'Chhattisgarh', 'West Bengal', 'Other',
];

const EXAM_MEDIUMS = ['English', 'Hindi', 'English & Hindi Bilingual'];

const EXAM_CENTRES = [
  'Gwalior (Madhya Pradesh)', 'Indore (Madhya Pradesh)', 'Bhopal (Madhya Pradesh)',
  'New Delhi', 'Jaipur (Rajasthan)', 'Lucknow (Uttar Pradesh)',
  'Agra (Uttar Pradesh)', 'Dehradun (Uttarakhand)', 'Chandigarh', 'Patna (Bihar)',
];

const calcFeeSplit = (baseRupees: number, active: boolean, percent: number) => {
  const safeBase = Math.max(0, Math.round(baseRupees));
  const gatewayFee = active && safeBase > 0 ? Math.round((safeBase * percent) / 100) : 0;
  return {
    baseRupees: safeBase,
    percent: active ? percent : 0,
    gatewayFee,
    totalRupees: safeBase + gatewayFee,
  };
};

export const AcademyPortalForms: React.FC<AcademyPortalFormsProps> = ({
  target,
  onSwitchTarget,
  onBackToHome,
  academyName,
  tagline,
  logoUrl,
  initials,
  siteSlug,
  brandingRemoved,
  upiId,
  upiPayee,
  registrationFeeRupees,
  admissionFeeRupees,
  scholarshipFeeRupees,
  paymentPercentActive,
  paymentPercent,
}) => {
  const isJob = target.kind === 'job';
  const isNote = target.kind === 'buy_note';

  const meta = useMemo(() => {
    if (target.kind === 'buy_note') {
      return {
        portalPill: 'Academy Notes & Books Store Portal',
        title: target.item.title,
        subtitle: `${target.item.formatLabel} · ${target.item.targetExam} · ${target.item.pagesOrTests}`,
        baseFee: target.item.priceRupees,
        prefix: 'ORD',
      };
    }
    if (target.kind === 'registration') {
      return {
        portalPill: 'Academy Registration Portal',
        title: 'Online Registration Form (RIMC / RMS / Sainik School)',
        subtitle: `Fixed Registration Fee: ₹${registrationFeeRupees} · Kids Academy Batch 2026–27`,
        baseFee: registrationFeeRupees,
        prefix: 'REG',
      };
    }
    if (target.kind === 'admission') {
      return {
        portalPill: 'Academy Admission Portal',
        title: 'Online Admission Form (Class 6th, 8th & 9th Batches)',
        subtitle: `Academy Adjustable Fee: ₹${admissionFeeRupees.toLocaleString('en-IN')} · Live Classes + App Access`,
        baseFee: admissionFeeRupees,
        prefix: 'ADM',
      };
    }
    if (target.kind === 'scholarship') {
      return {
        portalPill: 'Cadet Scholarship Examination Portal',
        title: 'All-India Cadet Scholarship Exam Form 2027',
        subtitle: `Win up to 100% Merit Fee Waiver · Fixed Scholarship Fee: ₹${scholarshipFeeRupees}`,
        baseFee: scholarshipFeeRupees,
        prefix: 'SCH',
      };
    }
    return {
      portalPill: 'Academy Recruitment & Careers Portal',
      title: `${academyName} — Faculty & Staff Job Application`,
      subtitle: 'Online Faculty, Doubt Mentor, Counsellor & Academic Coordinator Recruitment (Free Application)',
      baseFee: 0,
      prefix: 'JOB',
    };
  }, [target, academyName, registrationFeeRupees, admissionFeeRupees, scholarshipFeeRupees]);

  const feeSplit = useMemo(
    () => calcFeeSplit(meta.baseFee, paymentPercentActive, paymentPercent),
    [meta.baseFee, paymentPercentActive, paymentPercent],
  );

  const steps = useMemo(() => {
    if (isJob) {
      return [
        'Personal Details',
        'Qualification & Experience',
        'Role & Upload Resume',
        'Review & Submit',
      ];
    }
    if (isNote) {
      return [
        'Buyer / Student Details',
        'Delivery / Email Address',
        'Review Order',
        `Payment (₹${feeSplit.totalRupees.toLocaleString('en-IN')})`,
      ];
    }
    return [
      'Personal Details',
      'Parent & Address Details',
      'Exam, Course & Documents',
      'Review & Declaration',
      `Fee Payment (₹${feeSplit.totalRupees.toLocaleString('en-IN')})`,
    ];
  }, [isJob, isNote, feeSplit.totalRupees]);

  const [step, setStep] = useState<number>(1);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    dateOfBirth: '',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    category: 'General',
    mobile: '',
    email: '',
    aadhaarNumber: '',
    fatherName: '',
    motherName: '',
    address: '',
    state: 'Madhya Pradesh',
    district: '',
    city: '',
    pinCode: '',
    currentClass: 'Class 6th',
    schoolName: '',
    targetExam: 'RIMC + RMS + Sainik School',
    testType: 'Online (CBT)' as 'Online (CBT)' | 'Offline (OMR)',
    examMedium: 'English',
    examCentre: 'Gwalior (Madhya Pradesh)',
    roleApplied: 'Mathematics Faculty (Online)',
    highestQualification: 'M.Sc / B.Ed',
    experienceYears: '3+ Years',
    expectedSalary: '₹30,000 – ₹45,000 / month',
    documents: {
      photo: '',
      signature: '',
      marksheetOrResume: '',
    },
    declarationAccepted: false,
    paymentMethod: 'UPI' as 'UPI' | 'Card' | 'NetBanking',
    utrNumber: '',
  });

  const [receipt, setReceipt] = useState<{
    refCode: string;
    title: string;
    applicant: string;
    mobile: string;
    email: string;
    detailLine: string;
    totalRupees: number;
    utr: string;
    submittedAt: string;
  } | null>(null);

  const upiUri = useMemo(
    () =>
      buildUpiUri({
        upiId,
        payeeName: upiPayee,
        amountPaise: feeSplit.totalRupees * 100,
        note: `${meta.prefix} ${(siteSlug || academyName).slice(0, 16)}`,
      }),
    [upiId, upiPayee, feeSplit.totalRupees, meta.prefix, siteSlug, academyName],
  );
  const qrSvg = useMemo(() => generateQrSvgMarkup(upiUri), [upiUri]);

  const switchPortalTab = (next: AcademyPortalFormTarget) => {
    setError(null);
    setReceipt(null);
    setStep(1);
    onSwitchTarget(next);
  };

  const handleFilePick = (key: keyof typeof form.documents, file: File | undefined, maxKb: number) => {
    if (!file) return;
    setError(null);
    if (file.size > maxKb * 1024) {
      setError(`${file.name} exceeds max size of ${maxKb >= 1024 ? `${maxKb / 1024} MB` : `${maxKb} KB`}.`);
      return;
    }
    setForm((prev) => ({
      ...prev,
      documents: { ...prev.documents, [key]: `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)` },
    }));
  };

  const validateAndNext = () => {
    setError(null);
    if (step === 1) {
      if (form.fullName.trim().length < 2 || !form.mobile.trim() || !form.email.trim()) {
        setError('Please enter Full Name, Mobile Number, and Email Address to proceed.');
        return;
      }
    } else if (step === 2) {
      if (!isJob && !isNote && (form.fatherName.trim().length < 2 || form.address.trim().length < 4)) {
        setError("Please enter Father's Name and Address details.");
        return;
      }
      if (isNote && form.address.trim().length < 4) {
        setError('Please enter delivery/billing address.');
        return;
      }
    } else if ((isJob && step === 4) || (!isJob && !isNote && step === 4) || (isNote && step === 3)) {
      if (!form.declarationAccepted) {
        setError('Please tick the declaration checkbox before proceeding.');
        return;
      }
    }
    setStep((s) => Math.min(steps.length, s + 1));
  };

  const handleFinalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isJob && !form.declarationAccepted) {
      setError('Please tick the declaration checkbox before submitting your job application.');
      return;
    }
    if (feeSplit.totalRupees > 0 && form.utrNumber.trim().length < 6) {
      setError('Please enter a valid 12-digit UPI UTR / Transaction Reference ID.');
      return;
    }
    const refCode = `${meta.prefix}-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    setReceipt({
      refCode,
      title: meta.title,
      applicant: form.fullName.trim() || 'Applicant',
      mobile: form.mobile.trim(),
      email: form.email.trim(),
      detailLine: isJob
        ? `${form.roleApplied} · ${form.experienceYears}`
        : isNote
          ? target.item.formatLabel
          : `${form.targetExam} · ${form.currentClass} (${form.testType})`,
      totalRupees: feeSplit.totalRupees,
      utr: feeSplit.totalRupees > 0 ? form.utrNumber.trim().toUpperCase() : 'FREE-APPLICATION',
      submittedAt: new Date().toLocaleString('en-IN'),
    });
  };

  return (
    <section id="academy-portal-form" className="mx-auto max-w-7xl px-4 py-6">
      <div className="overflow-hidden rounded-3xl border-2 border-amber-400/70 bg-white shadow-xl">
        {/* NGO-STYLE PORTAL TOP BRAND HEADER */}
        <div className="border-b border-purple-100 bg-gradient-to-r from-white via-blue-50/60 to-white px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {logoUrl ? (
                <img src={logoUrl} alt={academyName} className="h-12 w-12 rounded-xl border border-amber-400 bg-white object-contain p-1" />
              ) : (
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-[#071A47] to-[#1D4ED8] font-serif text-sm font-black text-amber-300 ring-2 ring-amber-400">
                  {initials}
                </span>
              )}
              <div>
                <p className="font-serif text-base font-black leading-tight text-[#0B1F4D] sm:text-lg">{academyName}</p>
                <p className="text-[11px] font-bold text-emerald-700">{tagline}</p>
              </div>
            </div>

            <span className="rounded-full bg-gradient-to-r from-[#0B1F4D] via-[#4C1D95] to-[#6D28D9] px-5 py-1.5 text-xs font-black tracking-wide text-white shadow-sm">
              {meta.portalPill}
            </span>

            <div className="flex items-center gap-2">
              {!brandingRemoved && (
                <div className="hidden items-center gap-2 rounded-xl border border-purple-200 bg-purple-50/70 px-3 py-1.5 sm:flex">
                  <div className="leading-none">
                    <p className="text-xs font-black text-[#2E1065]">ELTNOY</p>
                    <p className="text-[9px] font-bold text-purple-700">Examination Partner</p>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={onBackToHome}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-1.5 text-xs font-extrabold text-[#0B1F4D] shadow-2xs transition hover:bg-slate-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Academy Home
              </button>
            </div>
          </div>
        </div>

        {/* NGO-STYLE DARK PORTAL SUB-NAVIGATION STRIP */}
        <div className="bg-gradient-to-r from-[#071A47] via-[#240B52] to-[#071A47] px-4 py-2 text-xs font-bold text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { kind: 'registration', label: `Registration Form (₹${registrationFeeRupees})`, icon: ClipboardList },
                  { kind: 'admission', label: `Admission Form (₹${admissionFeeRupees.toLocaleString('en-IN')})`, icon: GraduationCap },
                  { kind: 'scholarship', label: `Scholarship Form (₹${scholarshipFeeRupees})`, icon: Award },
                  { kind: 'job', label: 'Job / Faculty Form (Free)', icon: Briefcase },
                ] as const
              ).map((nav) => {
                const Icon = nav.icon;
                const active = target.kind === nav.kind;
                return (
                  <button
                    key={nav.kind}
                    type="button"
                    onClick={() => switchPortalTab({ kind: nav.kind })}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                      active ? 'bg-amber-400 text-[#061538] font-black shadow-xs' : 'text-purple-100 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {nav.label}
                  </button>
                );
              })}
              {isNote && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 font-black text-[#061538] shadow-xs">
                  <ShoppingBag className="h-3.5 w-3.5" /> Notes / Book Checkout
                </span>
              )}
            </div>
            {paymentPercentActive && feeSplit.totalRupees > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-3 py-1 text-[11px] font-extrabold text-white">
                <Percent className="h-3 w-3" /> Payment % Active ({paymentPercent}%)
              </span>
            )}
          </div>
        </div>

        {/* MAIN PORTAL FORM BODY */}
        <div className="p-5 sm:p-7">
          {/* Form Banner Title */}
          <div className="mb-6 rounded-2xl bg-gradient-to-r from-[#0B1F4D] via-[#3B1E8C] to-[#15803D] p-5 text-white shadow-md">
            <h1 className="font-serif text-xl font-black sm:text-2xl">{meta.title}</h1>
            <p className="mt-1 text-xs text-purple-100 sm:text-sm">{meta.subtitle}</p>
          </div>

          {error && (
            <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
              {error}
            </div>
          )}

          {receipt ? (
            <div className="mx-auto max-w-2xl space-y-5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-6 text-center">
              <CheckCircle2 className="mx-auto h-14 w-14 text-[#15803D]" />
              <div>
                <h2 className="font-serif text-2xl font-black text-[#14532D]">Application &amp; Submission Confirmed!</h2>
                <p className="mt-1 text-xs text-slate-700">
                  Your submission for <strong>{academyName}</strong> has been recorded inside the portal.
                </p>
              </div>
              <dl className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white p-4 text-left text-xs">
                <div className="flex justify-between py-2"><dt className="text-slate-500">Application / Order ID</dt><dd className="font-mono font-black text-[#2E1065]">{receipt.refCode}</dd></div>
                <div className="flex justify-between py-2"><dt className="text-slate-500">Form / Item</dt><dd className="font-bold text-slate-900">{receipt.title}</dd></div>
                <div className="flex justify-between py-2"><dt className="text-slate-500">Applicant Name</dt><dd className="font-bold text-slate-900">{receipt.applicant}</dd></div>
                <div className="flex justify-between py-2"><dt className="text-slate-500">Details</dt><dd className="font-bold text-slate-900">{receipt.detailLine}</dd></div>
                <div className="flex justify-between py-2"><dt className="text-slate-500">Mobile / Email</dt><dd className="font-bold text-slate-900">{receipt.mobile} · {receipt.email}</dd></div>
                <div className="flex justify-between py-2"><dt className="text-slate-500">Amount Paid</dt><dd className="font-mono font-black text-[#15803D]">₹{receipt.totalRupees.toLocaleString('en-IN')}</dd></div>
                <div className="flex justify-between py-2"><dt className="text-slate-500">Payment Ref / UTR</dt><dd className="font-mono font-bold text-slate-900">{receipt.utr}</dd></div>
                <div className="flex justify-between py-2"><dt className="text-slate-500">Timestamp</dt><dd className="font-semibold text-slate-700">{receipt.submittedAt}</dd></div>
              </dl>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-5 py-2.5 text-xs font-extrabold text-slate-800 hover:bg-slate-50">
                  <Printer className="h-4 w-4" /> Print Official Receipt
                </button>
                <button type="button" onClick={onBackToHome} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0B1F4D] to-[#5B21B6] px-6 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110">
                  <ArrowLeft className="h-4 w-4" /> Return to Academy Home
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* LEFT SIDEBAR: NGO-STYLE NUMBERED STEPPER */}
              <aside className="space-y-1.5 rounded-2xl border border-purple-100 bg-purple-50/40 p-3.5 lg:col-span-3">
                <p className="px-2 pb-1 text-[11px] font-black uppercase tracking-wider text-[#5B21B6]">
                  Application Steps
                </p>
                {steps.map((label, idx) => {
                  const num = idx + 1;
                  const active = step === num;
                  const done = step > num;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => { if (num <= step) { setError(null); setStep(num); } }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition ${
                        active
                          ? 'bg-gradient-to-r from-[#0B1F4D] via-[#4C1D95] to-[#6D28D9] text-white shadow-xs'
                          : done
                            ? 'bg-emerald-50 text-[#14532D]'
                            : 'text-slate-600 hover:bg-white'
                      }`}
                    >
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-black ${
                        active ? 'bg-amber-400 text-[#061538]' : done ? 'bg-[#15803D] text-white' : 'border border-purple-300 text-purple-700'
                      }`}>
                        {done ? '✓' : num}
                      </span>
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}

                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-slate-700">
                  <p className="font-black text-[#0B1F4D]">Fee Summary</p>
                  <div className="mt-1.5 flex justify-between"><span>Base Fee:</span><strong>₹{feeSplit.baseRupees.toLocaleString('en-IN')}</strong></div>
                  {feeSplit.gatewayFee > 0 && (
                    <div className="flex justify-between text-emerald-700"><span>Payment % ({feeSplit.percent}%):</span><strong>+₹{feeSplit.gatewayFee}</strong></div>
                  )}
                  <div className="mt-1 flex justify-between border-t border-amber-200 pt-1 text-xs font-black text-[#0B1F4D]">
                    <span>Total Payable:</span>
                    <span>₹{feeSplit.totalRupees.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </aside>

              {/* RIGHT PANEL: ACTIVE STEP FORM CARD */}
              <div className="rounded-2xl border border-purple-200 bg-white p-5 shadow-2xs lg:col-span-9">
                {/* STEP 1: PERSONAL DETAILS */}
                {step === 1 && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-black text-[#2E1065]">1. {steps[0]}</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="text-xs font-bold text-slate-700">
                        {isJob ? 'Applicant Full Name' : 'Student / Candidate Full Name'} <span className="text-rose-600">*</span>
                        <input
                          required
                          value={form.fullName}
                          onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                          placeholder="Enter full name (as per certificate)"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                        />
                      </label>
                      <label className="text-xs font-bold text-slate-700">
                        Mobile Number (WhatsApp) <span className="text-rose-600">*</span>
                        <input
                          required
                          type="tel"
                          value={form.mobile}
                          onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
                          placeholder="10-digit mobile number"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                        />
                      </label>
                      <label className="text-xs font-bold text-slate-700">
                        Email Address <span className="text-rose-600">*</span>
                        <input
                          required
                          type="email"
                          value={form.email}
                          onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                          placeholder="email@example.com"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                        />
                      </label>
                      {!isNote && (
                        <label className="text-xs font-bold text-slate-700">
                          Date of Birth
                          <input
                            type="date"
                            value={form.dateOfBirth}
                            onChange={(e) => setForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                          />
                        </label>
                      )}
                      {!isNote && (
                        <>
                          <div className="text-xs font-bold text-slate-700">
                            Gender
                            <div className="mt-2 flex gap-4">
                              {(['Male', 'Female', 'Other'] as const).map((g) => (
                                <label key={g} className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold">
                                  <input type="radio" checked={form.gender === g} onChange={() => setForm((f) => ({ ...f, gender: g }))} /> {g}
                                </label>
                              ))}
                            </div>
                          </div>
                          <label className="text-xs font-bold text-slate-700">
                            Category
                            <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              <option>General</option><option>OBC</option><option>SC</option><option>ST</option><option>EWS</option><option>Defence Ward</option>
                            </select>
                          </label>
                        </>
                      )}
                    </div>
                    <div className="flex justify-end pt-2">
                      <button type="button" onClick={validateAndNext} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-6 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110">
                        Save &amp; Next <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 2: PARENT & ADDRESS / JOB QUALIFICATION / DELIVERY */}
                {step === 2 && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-black text-[#2E1065]">2. {steps[1]}</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {isJob ? (
                        <>
                          <label className="text-xs font-bold text-slate-700">
                            Highest Qualification *
                            <input value={form.highestQualification} onChange={(e) => setForm((f) => ({ ...f, highestQualification: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Teaching / Relevant Experience *
                            <select value={form.experienceYears} onChange={(e) => setForm((f) => ({ ...f, experienceYears: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              <option>Fresher (0–1 Year)</option><option>1–3 Years</option><option>3+ Years</option><option>5+ Years (Defence Exam Specialist)</option>
                            </select>
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Expected Monthly Compensation
                            <input value={form.expectedSalary} onChange={(e) => setForm((f) => ({ ...f, expectedSalary: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Current City / State
                            <input value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} placeholder="e.g. Gwalior, Madhya Pradesh" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                        </>
                      ) : (
                        <>
                          {!isNote && (
                            <>
                              <label className="text-xs font-bold text-slate-700">
                                Father&apos;s / Guardian&apos;s Name <span className="text-rose-600">*</span>
                                <input value={form.fatherName} onChange={(e) => setForm((f) => ({ ...f, fatherName: e.target.value }))} placeholder="Enter father's name" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                              </label>
                              <label className="text-xs font-bold text-slate-700">
                                Mother&apos;s Name
                                <input value={form.motherName} onChange={(e) => setForm((f) => ({ ...f, motherName: e.target.value }))} placeholder="Enter mother's name" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                              </label>
                            </>
                          )}
                          <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                            Full Residential / Delivery Address <span className="text-rose-600">*</span>
                            <textarea rows={2} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} placeholder="House No., Street, Locality, Landmark" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            State
                            <select value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                              {INDIAN_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
                            </select>
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            District / City &amp; PIN Code
                            <input value={form.pinCode} onChange={(e) => setForm((f) => ({ ...f, pinCode: e.target.value }))} placeholder="e.g. Gwalior - 474006" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                          </label>
                        </>
                      )}
                    </div>
                    <div className="flex justify-between pt-2">
                      <button type="button" onClick={() => setStep(1)} className="rounded-full border border-slate-300 px-5 py-2 text-xs font-bold text-slate-700">← Previous</button>
                      <button type="button" onClick={validateAndNext} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-6 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110">
                        Save &amp; Next <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 3: EXAM/COURSE/ROLE & DOCUMENTS (OR REVIEW FOR NOTES) */}
                {step === 3 && !isNote && (
                  <div className="space-y-5">
                    <h2 className="text-lg font-black text-[#2E1065]">3. {steps[2]}</h2>
                    {isJob ? (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                          Position Applied For *
                          <select value={form.roleApplied} onChange={(e) => setForm((f) => ({ ...f, roleApplied: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                            <option>Mathematics Faculty (Online)</option>
                            <option>English &amp; RIMC Descriptive Faculty</option>
                            <option>GK, Science &amp; Reasoning Faculty</option>
                            <option>Admission Counsellor / Staff</option>
                            <option>Academic Coordinator / Doubt Mentor</option>
                          </select>
                        </label>
                      </div>
                    ) : (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="text-xs font-bold text-slate-700">
                          Class &amp; Entry Level *
                          <select value={form.currentClass} onChange={(e) => setForm((f) => ({ ...f, currentClass: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                            <option>Class 6th (RMS &amp; Sainik)</option>
                            <option>Class 8th Entry (RIMC Dehradun)</option>
                            <option>Class 9th (RMS &amp; Sainik)</option>
                          </select>
                        </label>
                        <label className="text-xs font-bold text-slate-700">
                          Target Entrance Exam *
                          <select value={form.targetExam} onChange={(e) => setForm((f) => ({ ...f, targetExam: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                            <option>RIMC + RMS + Sainik School</option>
                            <option>RIMC Dehradun</option>
                            <option>RMS (Rashtriya Military School)</option>
                            <option>AISSEE (Sainik School)</option>
                          </select>
                        </label>
                        <div className="text-xs font-bold text-slate-700">
                          Test Mode
                          <div className="mt-2 flex gap-4">
                            {(['Online (CBT)', 'Offline (OMR)'] as const).map((tt) => (
                              <label key={tt} className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold">
                                <input type="radio" checked={form.testType === tt} onChange={() => setForm((f) => ({ ...f, testType: tt }))} /> {tt}
                              </label>
                            ))}
                          </div>
                        </div>
                        <label className="text-xs font-bold text-slate-700">
                          Medium / Language
                          <select value={form.examMedium} onChange={(e) => setForm((f) => ({ ...f, examMedium: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                            {EXAM_MEDIUMS.map((m) => <option key={m} value={m}>{m}</option>)}
                          </select>
                        </label>
                        <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                          Preferred Exam Centre / Branch
                          <select value={form.examCentre} onChange={(e) => setForm((f) => ({ ...f, examCentre: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                            {EXAM_CENTRES.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </label>
                      </div>
                    )}

                    {/* NGO-Style Document Upload Rows */}
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/40">
                      {(
                        [
                          { key: 'photo', label: 'Passport Photograph (Optional)', spec: 'JPG/PNG, max 500 KB', accept: 'image/*', maxKb: 500 },
                          { key: 'signature', label: 'Candidate Signature (Optional)', spec: 'JPG/PNG, max 200 KB', accept: 'image/*', maxKb: 200 },
                          { key: 'marksheetOrResume', label: isJob ? 'Upload CV / Resume (PDF/DOC)' : 'Last Class Marksheet / School ID (Optional)', spec: 'PDF/JPG, max 2 MB', accept: '.pdf,.doc,.docx,image/*', maxKb: 2048 },
                        ] as const
                      ).map((doc) => (
                        <div key={doc.key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                          <div>
                            <p className="text-xs font-extrabold text-[#1E1B4B]">{doc.label}</p>
                            <p className="text-[11px] text-slate-500">{doc.spec}</p>
                            {form.documents[doc.key] && <p className="mt-0.5 text-[11px] font-bold text-[#15803D]">✓ {form.documents[doc.key]}</p>}
                          </div>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-3.5 py-2 text-xs font-extrabold text-[#5B21B6] hover:bg-purple-100">
                            <Upload className="h-3.5 w-3.5" /> Choose File
                            <input type="file" accept={doc.accept} className="sr-only" onChange={(e) => handleFilePick(doc.key, e.target.files?.[0], doc.maxKb)} />
                          </label>
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-between pt-2">
                      <button type="button" onClick={() => setStep(2)} className="rounded-full border border-slate-300 px-5 py-2 text-xs font-bold text-slate-700">← Previous</button>
                      <button type="button" onClick={validateAndNext} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-6 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110">
                        Save &amp; Review <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* REVIEW & DECLARATION STEP */}
                {((!isNote && step === 4) || (isNote && step === 3)) && (
                  <form onSubmit={isJob ? handleFinalSubmit : (e) => { e.preventDefault(); validateAndNext(); }} className="space-y-4">
                    <h2 className="text-lg font-black text-[#2E1065]">
                      {step}. Review {isNote ? 'Order' : 'Application'}
                    </h2>
                    <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50 text-xs">
                      {[
                        ['Form / Item', meta.title],
                        ['Full Name', form.fullName],
                        ['Mobile & Email', `${form.mobile} · ${form.email}`],
                        ...(isJob
                          ? [
                              ['Position Applied', form.roleApplied],
                              ['Qualification & Exp.', `${form.highestQualification} · ${form.experienceYears}`],
                            ]
                          : isNote
                            ? [['Delivery Address', `${form.address}, ${form.state} ${form.pinCode}`]]
                            : [
                                ["Father's Name", form.fatherName],
                                ['Class & Target Exam', `${form.currentClass} · ${form.targetExam}`],
                                ['Mode & Medium', `${form.testType} · ${form.examMedium}`],
                              ]),
                        ['Total Payable Fee', feeSplit.totalRupees > 0 ? `₹${feeSplit.totalRupees.toLocaleString('en-IN')}` : 'Free (₹0)'],
                      ].map(([k, v]) => (
                        <div key={k} className="grid grid-cols-12 gap-2 px-4 py-2.5">
                          <dt className="col-span-5 font-bold text-slate-600">{k}</dt>
                          <dd className="col-span-7 font-extrabold text-[#1E1B4B]">{v}</dd>
                        </div>
                      ))}
                    </dl>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-purple-200 bg-purple-50/40 p-3.5 text-xs font-bold text-[#1E1B4B]">
                      <input
                        type="checkbox"
                        checked={form.declarationAccepted}
                        onChange={(e) => setForm((f) => ({ ...f, declarationAccepted: e.target.checked }))}
                        className="mt-0.5 h-4 w-4 rounded border-purple-400 text-[#5B21B6]"
                      />
                      <span>I hereby declare that all the information provided by me is true, complete and correct.</span>
                    </label>

                    <div className="flex flex-wrap justify-between gap-3 pt-2">
                      <button type="button" onClick={() => setStep(1)} className="inline-flex items-center gap-1.5 rounded-full border border-purple-300 bg-purple-50 px-5 py-2.5 text-xs font-extrabold text-[#5B21B6] hover:bg-purple-100">
                        <Edit3 className="h-3.5 w-3.5" /> Edit Details
                      </button>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#7E22CE] px-7 py-2.5 text-xs font-black text-white shadow-md hover:brightness-110"
                      >
                        {isJob ? 'Submit Job Application' : `Proceed to ₹${feeSplit.totalRupees.toLocaleString('en-IN')} Payment`} <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </form>
                )}

                {/* FINAL PAYMENT STEP WITH LIVE UPI QR CODE (NGO STYLE) */}
                {((!isJob && !isNote && step === 5) || (isNote && step === 4)) && (
                  <form onSubmit={handleFinalSubmit} className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-lg font-black text-[#2E1065]">Online Fee Payment Gateway</h2>
                      <button type="button" onClick={() => setStep(step - 1)} className="text-xs font-bold text-slate-600 hover:underline">
                        ← Back to Review
                      </button>
                    </div>

                    <div className="overflow-hidden rounded-xl border border-slate-200 text-xs">
                      <div className="flex justify-between bg-white px-4 py-2.5">
                        <span className="font-semibold text-slate-600">{meta.title}</span>
                        <span className="font-mono font-bold text-slate-900">₹{feeSplit.baseRupees.toLocaleString('en-IN')}.00</span>
                      </div>
                      <div className="flex justify-between border-t border-slate-100 bg-white px-4 py-2.5">
                        <span className="font-semibold text-slate-600">Active Payment % ({feeSplit.percent}%)</span>
                        <span className="font-mono font-bold text-emerald-700">+ ₹{feeSplit.gatewayFee.toLocaleString('en-IN')}.00</span>
                      </div>
                      <div className="flex justify-between border-t border-emerald-200 bg-emerald-50 px-4 py-3 text-sm">
                        <span className="font-black text-[#14532D]">Total Payable Amount</span>
                        <span className="font-mono font-black text-[#15803D]">₹{feeSplit.totalRupees.toLocaleString('en-IN')}.00</span>
                      </div>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-3">
                      {(
                        [
                          { id: 'UPI', label: 'UPI (GPay / PhonePe / Paytm)' },
                          { id: 'Card', label: 'Debit / Credit Card' },
                          { id: 'NetBanking', label: 'Net Banking' },
                        ] as const
                      ).map((pm) => (
                        <label
                          key={pm.id}
                          className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-xs font-bold ${
                            form.paymentMethod === pm.id ? 'border-[#5B21B6] bg-purple-50 text-[#2E1065]' : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          <input type="radio" checked={form.paymentMethod === pm.id} onChange={() => setForm((f) => ({ ...f, paymentMethod: pm.id }))} />
                          <span>{pm.label}</span>
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-col items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:flex-row">
                      <div
                        className="h-40 w-40 shrink-0 rounded-xl border border-slate-200 bg-white p-2 shadow-2xs"
                        dangerouslySetInnerHTML={{ __html: qrSvg }}
                      />
                      <div className="flex-1 space-y-2 text-xs text-slate-700">
                        <p className="flex items-center gap-1.5 text-sm font-black text-[#14532D]">
                          <QrCode className="h-4 w-4" /> Scan &amp; Pay Exact ₹{feeSplit.totalRupees.toLocaleString('en-IN')}.00
                        </p>
                        <p>
                          Scan via PhonePe, Google Pay, Paytm, or BHIM. Official UPI ID:{' '}
                          <strong className="font-mono text-[#2E1065]">{upiId}</strong> ({upiPayee}).
                        </p>
                        <a
                          href={upiUri}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E1065] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#3B1E8C]"
                        >
                          <Smartphone className="h-3.5 w-3.5" /> Open UPI App &amp; Pay ₹{feeSplit.totalRupees.toLocaleString('en-IN')}
                        </a>
                      </div>
                    </div>

                    <label className="block text-xs font-bold text-slate-800">
                      UPI Transaction ID / 12-Digit UTR *
                      <input
                        required
                        minLength={6}
                        maxLength={40}
                        value={form.utrNumber}
                        onChange={(e) => setForm((f) => ({ ...f, utrNumber: e.target.value.toUpperCase() }))}
                        placeholder={`Enter 12-digit UPI UTR after paying ₹${feeSplit.totalRupees}`}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase"
                      />
                    </label>

                    <button
                      type="submit"
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#15803D] px-6 py-3.5 text-sm font-black text-white shadow-md transition hover:brightness-110"
                    >
                      <CreditCard className="h-4 w-4" />
                      Confirm ₹{feeSplit.totalRupees.toLocaleString('en-IN')} Payment &amp; Submit →
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

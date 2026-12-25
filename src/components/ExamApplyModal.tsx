/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  FileCheck,
  Ticket,
  Download,
  Mail,
  Loader2,
  QrCode,
  Globe2,
  ShieldCheck,
  CalendarDays,
  Clock,
  IndianRupee,
  Smartphone,
} from 'lucide-react';
import { ExamItem } from '../data/portalData';
import { apiRequest } from '../api';
import { useLanguage } from '../utils/languageContext';
import { buildUpiUri, calculateFormFeeWithPlatformFee, formatInrFromPaise } from '../utils/subscription';
import { generateQrSvgMarkup } from '../utils/qrCode';

export interface OtrProfileAutofill {
  display_name?: unknown;
  father_name?: unknown;
  date_of_birth?: unknown;
  gender?: unknown;
  category?: unknown;
  contact_email?: unknown;
  mobile?: unknown;
  city?: unknown;
  district?: unknown;
  class_or_course?: unknown;
}

interface ExamApplyModalProps {
  exam: ExamItem | null;
  otrProfile?: OtrProfileAutofill | null;
  onClose: () => void;
  onApplicationComplete: (appNo: string) => void;
}

interface ValidatedCoupon {
  code: string;
  paymentChannel: string;
  feeLabel: string;
  message: string;
}

interface SubmittedApplication {
  id: string;
  applicationNumber: string;
  feeStatus?: 'standard' | 'waived_nil' | 'paid';
  couponCode?: string | null;
  feeLabel?: string;
  receiptPdfUrl?: string;
  emailDelivery?: 'sent' | 'not_configured' | 'failed';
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
];

function normalizeCategory(raw: unknown): string {
  const value = String(raw || '').trim();
  if (['General', 'OBC-NCL', 'SC', 'ST', 'Gen-EWS'].includes(value)) return value;
  if (value.toUpperCase() === 'OBC') return 'OBC-NCL';
  if (value.toUpperCase() === 'EWS') return 'Gen-EWS';
  return '';
}

export const ExamApplyModal: React.FC<ExamApplyModalProps> = ({ exam, otrProfile, onClose, onApplicationComplete }) => {
  const { t } = useLanguage();
  const [step, setStep] = useState(1);
  const [candidateName, setCandidateName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [category, setCategory] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [testCategory, setTestCategory] = useState('');
  const [prefCity1, setPrefCity1] = useState('Indore');
  const [prefCity2, setPrefCity2] = useState('Bhopal');
  const [languageMedium, setLanguageMedium] = useState('English');

  // Single-use form-fee coupon state (separate from institute subscriptions)
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<ValidatedCoupon | null>(null);
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [utrNumber, setUtrNumber] = useState('');

  const [submittedApp, setSubmittedApp] = useState<SubmittedApplication | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Reset transient state when switching to a new exam
  useEffect(() => {
    if (!exam) return;
    setStep(1);
    setSubmittedApp(null);
    setSubmitError(null);
    setCouponInput('');
    setAppliedCoupon(null);
    setCouponError(null);
    setUtrNumber('');
    setTestCategory(exam.category || 'Scholarship');
  }, [exam?.code]);

  // Auto-fill from OTR profile when form opens
  useEffect(() => {
    if (!exam || !otrProfile) return;
    if (otrProfile.display_name && !candidateName) setCandidateName(String(otrProfile.display_name));
    if (otrProfile.father_name && !fatherName) setFatherName(String(otrProfile.father_name));
    if (otrProfile.date_of_birth && !dateOfBirth) setDateOfBirth(String(otrProfile.date_of_birth).slice(0, 10));
    if (otrProfile.gender && !gender) setGender(String(otrProfile.gender));
    const normCat = normalizeCategory(otrProfile.category);
    if (normCat && !category) setCategory(normCat);
    if (otrProfile.contact_email && !email) setEmail(String(otrProfile.contact_email));
    if (otrProfile.mobile && !phone) setPhone(String(otrProfile.mobile));
    const cityGuess = String(otrProfile.city || otrProfile.district || '').trim();
    if (cityGuess && EXAM_CENTERS.includes(cityGuess)) {
      setPrefCity1(cityGuess);
    }
  }, [exam, otrProfile]);

  const feeBreakdown = useMemo(() => calculateFormFeeWithPlatformFee(exam?.feePaise ?? 0), [exam?.feePaise]);
  const isPaidExam = feeBreakdown.totalPayablePaise > 0;
  const requiresUpi = isPaidExam && !appliedCoupon;

  const upiUri = useMemo(() => {
    if (!exam?.upiId || !requiresUpi) return '';
    return buildUpiUri({
      upiId: exam.upiId,
      payeeName: exam.upiPayeeName || 'ELTNOY',
      amountPaise: feeBreakdown.totalPayablePaise,
      note: `Form ${exam.code}`,
    });
  }, [exam?.upiId, exam?.upiPayeeName, exam?.code, feeBreakdown.totalPayablePaise, requiresUpi]);
  const qrSvg = useMemo(() => (upiUri ? generateQrSvgMarkup(upiUri) : ''), [upiUri]);

  if (!exam) return null;

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError('Enter a single-use coupon code.');
      return;
    }
    setCouponChecking(true);
    setCouponError(null);
    try {
      const response = await apiRequest<{ valid: boolean; coupon: ValidatedCoupon }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code, examCode: exam.code }),
      });
      setAppliedCoupon(response.coupon);
      setCouponInput(response.coupon.code);
    } catch (error) {
      setAppliedCoupon(null);
      setCouponError(error instanceof Error ? error.message : 'Coupon could not be validated.');
    } finally {
      setCouponChecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (step === 2) {
      setIsSubmitting(true);
      setSubmitError(null);
      try {
        const { application } = await apiRequest<{
          application: SubmittedApplication;
        }>('/api/applications', {
          method: 'POST',
          body: JSON.stringify({
            examCode: exam.code,
            candidateName: candidateName.trim(),
            fatherName: fatherName.trim(),
            dateOfBirth,
            gender,
            category,
            email: email.trim(),
            phone: phone.trim(),
            firstCityPreference: testCategory ? `${prefCity1} (${testCategory})` : prefCity1,
            secondCityPreference: prefCity2,
            languageMedium,
            couponCode: isPaidExam ? (appliedCoupon?.code ?? '') : '',
            utrNumber: requiresUpi ? utrNumber.trim() : '',
          }),
        });
        setSubmittedApp(application);
        setStep(3);
        onApplicationComplete(application.applicationNumber);
      } catch (error) {
        setSubmitError(error instanceof Error ? error.message : 'Could not submit the application.');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F4F6FB] text-slate-900">
      {/* Sticky Full-Page Action Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur shadow-xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t('Back to Examinations')}</span>
          </button>

          <div className="hidden sm:flex items-center gap-2 min-w-0">
            <FileCheck className="h-4 w-4 text-brand-700 shrink-0" />
            <span className="truncate text-sm font-extrabold text-slate-900">
              {exam.name} ({exam.code})
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label={t('Close application form')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Main Full-Page Official Application Sheet */}
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
          {/* Translucent Diagonal ELTNOY Watermark */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-[0.04]"
          >
            <span className="-rotate-24 text-[110px] sm:text-[150px] font-black tracking-[0.22em] text-brand-900 whitespace-nowrap">
              ELTNOY
            </span>
          </div>

          {/* Official Letterhead Banner */}
          <div className="relative bg-gradient-to-r from-[#2A1B6B] via-brand-800 to-brand-700 px-6 py-6 sm:px-10 sm:py-7 text-white">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-purple-100">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {t('Online Candidate Registration Window')}
                </span>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                  {exam.name}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-purple-100/90">
                  <span className="font-mono font-bold text-white">Code: {exam.code}</span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" />
                    Exam Date: {exam.examDate}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {exam.mode} · {exam.duration}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-right backdrop-blur-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-purple-100">
                  Application Fee
                </p>
                <p className="mt-0.5 text-lg font-black text-white font-mono">
                  {isPaidExam
                    ? formatInrFromPaise(feeBreakdown.totalPayablePaise)
                    : 'Free / ₹0'}
                </p>
                <p className="text-[10px] text-purple-100/80">
                  {isPaidExam
                    ? `${formatInrFromPaise(feeBreakdown.baseFeePaise)} + 5% ELTNOY Fee`
                    : 'No payment required'}
                </p>
              </div>
            </div>
          </div>

          {/* Full-Width 3-Step Progress Bar */}
          <div className="relative border-b border-slate-200 bg-slate-50 px-6 py-4 sm:px-10">
            <div className="grid grid-cols-3 gap-2 sm:gap-4 text-xs">
              {[
                { num: 1, title: t('OTR Candidate Info') },
                { num: 2, title: isPaidExam ? 'Preferences & Payment' : t('Test Category, Center & Language') },
                { num: 3, title: t('PDF Confirmation') },
              ].map((item) => {
                const active = step === item.num;
                const done = step > item.num;
                return (
                  <div
                    key={item.num}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
                      active
                        ? 'border-brand-300 bg-brand-50 text-brand-900 shadow-2xs'
                        : done
                          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-400'
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                        done
                          ? 'bg-emerald-600 text-white'
                          : active
                            ? 'bg-brand-700 text-white'
                            : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {done ? '✓' : item.num}
                    </span>
                    <span className="font-bold leading-tight truncate">{item.title}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Form Body */}
          <div className="relative px-6 py-7 sm:px-10 sm:py-9">
            {step === 1 && (
              <form onSubmit={handleSubmit} className="space-y-6 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50/60 px-4 py-3.5 text-xs text-brand-950">
                  <div>
                    <span className="font-extrabold">Step 1 — Candidate Personal Details:</span>{' '}
                    Verify your OTR details below before selecting your test category, exam centre, and paper language.
                  </div>
                  <span className={`rounded-full px-3 py-1 font-bold ${
                    isPaidExam ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'
                  }`}>
                    {isPaidExam
                      ? `Payable Fee: ${formatInrFromPaise(feeBreakdown.totalPayablePaise)}`
                      : 'Fee: ₹0 (Free)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="md:col-span-2">
                    <label htmlFor="exam-apply-name" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {t('Full Candidate Name (As in Class 10th Certificate)')} *
                    </label>
                    <input
                      id="exam-apply-name"
                      type="text"
                      value={candidateName}
                      onChange={(e) => setCandidateName(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-sm focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-hidden uppercase"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="exam-apply-father" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {t('Father / Guardian Name')} *
                    </label>
                    <input
                      id="exam-apply-father"
                      type="text"
                      value={fatherName}
                      onChange={(e) => setFatherName(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="exam-apply-dob" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {t('Date of Birth')} *
                    </label>
                    <input
                      id="exam-apply-dob"
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="exam-apply-gender" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {t('Gender')} *
                    </label>
                    <select
                      id="exam-apply-gender"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                      required
                    >
                      <option value="">{t('Select')}</option>
                      <option value="Male">{t('Male')}</option>
                      <option value="Female">{t('Female')}</option>
                      <option value="Other">{t('Other')}</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="exam-apply-category" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {t('Category')} *
                    </label>
                    <select
                      id="exam-apply-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                      required
                    >
                      <option value="">{t('Select')}</option>
                      <option value="General">{t('General')}</option>
                      <option value="OBC-NCL">{t('OBC-NCL')}</option>
                      <option value="SC">{t('SC')}</option>
                      <option value="ST">{t('ST')}</option>
                      <option value="Gen-EWS">{t('Gen-EWS')}</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="exam-apply-email" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {t('Email Address (PDF Receipt Sent Here)')} *
                    </label>
                    <input
                      id="exam-apply-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="exam-apply-phone" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {t('Mobile Number')} *
                    </label>
                    <input
                      id="exam-apply-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                      required
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-xl transition-colors"
                  >
                    {t('Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-3 bg-brand-700 hover:bg-brand-800 text-white font-bold text-sm rounded-xl flex items-center gap-2 transition-colors shadow-sm"
                  >
                    <span>{isPaidExam ? 'Continue to Preferences & Payment' : t('Select Test Category, Center & Language')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}

            {step === 2 && (
              <form onSubmit={handleSubmit} className="space-y-6 text-sm">
                {submitError && (
                  <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                    {submitError}
                  </div>
                )}

                {/* Exam Preferences Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label htmlFor="exam-apply-test-category" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {t('Test Category / Exam Level')} *
                    </label>
                    <select
                      id="exam-apply-test-category"
                      value={testCategory}
                      onChange={(e) => setTestCategory(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                      required
                    >
                      <option value="Scholarship">Scholarship Test</option>
                      <option value="Junior Level (Class 6-8)">Junior Level (Class 6–8)</option>
                      <option value="Senior Level (Class 9-12)">Senior Level (Class 9–12)</option>
                      <option value="Undergraduate">Undergraduate / College Level</option>
                      <option value="Teacher">Teacher / Recruitment Test</option>
                      <option value="Professional">Professional / Competitive Test</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="exam-apply-medium" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {t('Question Paper Language / Medium')} *
                    </label>
                    <select
                      id="exam-apply-medium"
                      value={languageMedium}
                      onChange={(e) => setLanguageMedium(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl font-semibold focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                    >
                      <option value="English">English</option>
                      <option value="Hindi">हिन्दी (Hindi)</option>
                      <option value="Marathi">मराठी (Marathi)</option>
                      <option value="Bengali">বাংলা (Bengali)</option>
                      <option value="Kannada">ಕನ್ನಡ (Kannada)</option>
                      <option value="Regional Bilingual">Regional Bilingual (English + Hindi)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="exam-apply-pref-1" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {t('1st Choice Exam Center')} *
                    </label>
                    <select
                      id="exam-apply-pref-1"
                      value={prefCity1}
                      onChange={(e) => setPrefCity1(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                    >
                      {EXAM_CENTERS.map((cityName) => (
                        <option key={cityName} value={cityName}>{cityName}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="exam-apply-pref-2" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {t('2nd Choice Exam Center')} *
                    </label>
                    <select
                      id="exam-apply-pref-2"
                      value={prefCity2}
                      onChange={(e) => setPrefCity2(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                    >
                      {EXAM_CENTERS.map((cityName) => (
                        <option key={cityName} value={cityName}>{cityName}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-semibold text-emerald-900">
                  <Globe2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  Your Student Panel &amp; Online Exam module will automatically convert to this selected paper language.
                </p>

                {/* Conditional Fee / Payment Section: Free (₹0) vs Paid (> ₹0) */}
                {!isPaidExam ? (
                  <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white">
                        <CheckCircle2 className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-extrabold text-emerald-950">
                          Application Fee: ₹0 (Free — No Payment Required)
                        </p>
                        <p className="mt-0.5 text-xs text-emerald-800">
                          This examination has zero application fee. Click <strong>Proceed &amp; Submit Application</strong> below to complete your registration immediately.
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-emerald-600 px-3.5 py-1.5 font-mono text-xs font-black text-white">
                      ₹0 · FREE
                    </span>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Paid Exam: Fee Breakdown & UPI QR Payment */}
                    <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 text-sm font-extrabold text-emerald-950">
                          <IndianRupee className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                          Examination Form Fee Payment (ELTNOY UPI Gateway)
                        </span>
                        <span className="font-mono text-base font-black text-emerald-800">
                          {appliedCoupon ? (
                            <>
                              <span className="line-through text-slate-400 mr-2">
                                {formatInrFromPaise(feeBreakdown.totalPayablePaise)}
                              </span>
                              <span className="text-emerald-700">₹0 (Waived)</span>
                            </>
                          ) : (
                            formatInrFromPaise(feeBreakdown.totalPayablePaise)
                          )}
                        </span>
                      </div>

                      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-emerald-200/80 bg-white p-3.5 text-xs">
                        <div>
                          <dt className="text-slate-500">Organisation Exam Fee</dt>
                          <dd className="mt-0.5 text-sm font-bold text-slate-900">
                            {formatInrFromPaise(feeBreakdown.baseFeePaise)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">ELTNOY Platform Fee (5%)</dt>
                          <dd className="mt-0.5 text-sm font-bold text-slate-900">
                            {formatInrFromPaise(feeBreakdown.platformFeePaise)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Total Payable</dt>
                          <dd className="mt-0.5 text-sm font-black text-emerald-700">
                            {appliedCoupon ? '₹0 (NIL)' : formatInrFromPaise(feeBreakdown.totalPayablePaise)}
                          </dd>
                        </div>
                      </dl>

                      {requiresUpi && (
                        <div className="flex flex-col sm:flex-row items-center gap-5 rounded-xl border border-slate-200 bg-white p-4">
                          {qrSvg ? (
                            <div
                              className="h-40 w-40 shrink-0 rounded-xl border border-slate-200 p-2 bg-white shadow-2xs"
                              dangerouslySetInnerHTML={{ __html: qrSvg }}
                            />
                          ) : (
                            <div className="grid h-36 w-36 shrink-0 place-items-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-500 text-center p-3">
                              <QrCode className="h-6 w-6 mb-1 text-slate-400" />
                              UPI ID not configured
                            </div>
                          )}

                          <div className="flex-1 space-y-2.5 text-xs text-slate-700 w-full">
                            <p className="text-sm font-extrabold text-slate-900">
                              Scan &amp; Pay {formatInrFromPaise(feeBreakdown.totalPayablePaise)} via PhonePe, Google Pay, Paytm or BHIM
                            </p>
                            {exam.upiId && (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-lg bg-brand-50 border border-brand-200 px-3 py-1.5 font-mono text-xs font-bold text-brand-900">
                                  UPI ID: {exam.upiId}
                                </span>
                                {upiUri && (
                                  <a
                                    href={upiUri}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-800"
                                  >
                                    <Smartphone className="h-3.5 w-3.5" />
                                    Open UPI App &amp; Pay {formatInrFromPaise(feeBreakdown.totalPayablePaise)}
                                  </a>
                                )}
                              </div>
                            )}
                            <p className="text-[11px] text-slate-500">
                              Organisation share ({formatInrFromPaise(feeBreakdown.baseFeePaise)}) is automatically credited to the institute wallet on submission.
                            </p>
                            <label className="block pt-1 font-bold text-slate-800">
                              UPI Transaction ID / 12-Digit UTR *
                              <input
                                type="text"
                                required={requiresUpi}
                                minLength={6}
                                maxLength={40}
                                value={utrNumber}
                                onChange={(e) => setUtrNumber(e.target.value.toUpperCase())}
                                placeholder="Enter 12-digit UPI UTR after payment"
                                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-xs uppercase focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                              />
                            </label>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Single-Use Form-Fee Coupon (only shown for paid exams) */}
                    <div className="rounded-2xl border border-brand-200 bg-brand-50/40 p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-eltnoy-navy-900">
                          <Ticket className="w-4 h-4 text-brand-700" aria-hidden="true" />
                          Have a Single-Use Offline / Cash Fee Coupon?
                        </span>
                        {appliedCoupon && (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            Fee Waived to ₹0
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600">
                        Paid via Cash or Offline Paytm at your organisation? Enter your single-use ELTNOY coupon code below to waive the fee to <strong>₹0 (NIL)</strong>.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => {
                            setCouponInput(e.target.value.toUpperCase());
                            if (appliedCoupon) setAppliedCoupon(null);
                            if (couponError) setCouponError(null);
                          }}
                          placeholder="e.g. CASH-7X9K-2M4P"
                          maxLength={40}
                          className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs uppercase focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                        />
                        {appliedCoupon ? (
                          <button
                            type="button"
                            onClick={() => { setAppliedCoupon(null); setCouponInput(''); setCouponError(null); }}
                            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            Remove Coupon
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={couponChecking || !couponInput.trim()}
                            onClick={() => void handleApplyCoupon()}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-800 disabled:opacity-50"
                          >
                            {couponChecking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            Apply Coupon
                          </button>
                        )}
                      </div>
                      {appliedCoupon && (
                        <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800">
                          ✓ {appliedCoupon.message} ({appliedCoupon.code})
                        </p>
                      )}
                      {couponError && (
                        <p role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-800">
                          {couponError}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-xl flex items-center gap-1.5 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>{t('Back')}</span>
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`px-6 py-3 disabled:opacity-60 text-white font-bold text-sm rounded-xl flex items-center gap-2 transition-colors shadow-sm ${
                      !requiresUpi
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-brand-700 hover:bg-brand-800'
                    }`}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{t('Submitting…')}</span>
                      </>
                    ) : !isPaidExam ? (
                      <>
                        <span>Proceed &amp; Submit Application</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    ) : appliedCoupon ? (
                      <>
                        <span>Proceed &amp; Submit (Fee NIL)</span>
                        <CheckCircle2 className="w-4 h-4" />
                      </>
                    ) : (
                      <>
                        <span>Pay {formatInrFromPaise(feeBreakdown.totalPayablePaise)} &amp; Submit Application</span>
                        <CheckCircle2 className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {step === 3 && submittedApp && (
              <div className="text-center py-6 space-y-5 max-w-2xl mx-auto">
                <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <h2 className="text-2xl font-black text-slate-900">
                  {t('Application Successfully Submitted!')}
                </h2>
                <p className="text-sm text-slate-600 max-w-lg mx-auto">
                  {submittedApp.emailDelivery === 'sent'
                    ? `Your watermarked ELTNOY Technology PDF confirmation has been emailed to ${email}.`
                    : `Your provisional registration for ${exam.name} is recorded. Download your watermarked ELTNOY Technology PDF confirmation below.`}
                </p>

                <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 text-left text-sm space-y-2.5">
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">{t('Application Number:')}</span>
                    <strong className="font-mono text-brand-700 text-base">{submittedApp.applicationNumber}</strong>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">{t('Candidate:')}</span>
                    <strong className="uppercase">{candidateName}</strong>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">{t('Test Category & Center:')}</span>
                    <strong>{prefCity1} ({testCategory})</strong>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">{t('Paper Language:')}</span>
                    <strong className="text-emerald-700">{languageMedium}</strong>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">{t('Form Fee:')}</span>
                    <strong className={submittedApp.feeStatus === 'waived_nil' || !isPaidExam ? 'text-emerald-700' : 'text-slate-900'}>
                      {submittedApp.feeStatus === 'waived_nil'
                        ? `₹0 (NIL · Coupon ${submittedApp.couponCode})`
                        : !isPaidExam
                          ? 'Free / ₹0'
                          : submittedApp.feeLabel || formatInrFromPaise(feeBreakdown.totalPayablePaise)}
                    </strong>
                  </div>
                  <div className="flex justify-between items-center gap-4">
                    <span className="text-slate-500">{t('Email PDF Receipt:')}</span>
                    <span className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full ${
                      submittedApp.emailDelivery === 'sent'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-brand-100 text-brand-800'
                    }`}>
                      <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                      {submittedApp.emailDelivery === 'sent' ? 'Emailed' : 'Ready to Download'}
                    </span>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap justify-center gap-3">
                  {submittedApp.receiptPdfUrl && (
                    <a
                      href={submittedApp.receiptPdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-6 py-3 bg-brand-700 hover:bg-brand-800 text-white font-bold text-sm rounded-xl transition-colors shadow-sm"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      Download Watermarked PDF
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm rounded-xl transition-colors"
                  >
                    {t('Done')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Official Bottom Watermark Strip */}
          <footer className="relative border-t border-slate-200 bg-slate-50 px-6 py-3.5 sm:px-10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="font-bold text-slate-600">
              {exam.name} · Official Online Application Form
            </span>
            <span className="font-semibold tracking-wide text-brand-800/80">
              Powered by ELTNOY Technology Examination Portal
            </span>
          </footer>
        </div>
      </div>
    </div>
  );
};

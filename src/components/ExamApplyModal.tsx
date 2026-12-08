/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { X, CheckCircle2, ArrowRight, ArrowLeft, FileCheck, Ticket, Download, Mail, Loader2, QrCode, Globe2 } from 'lucide-react';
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

  // Auto-fill from OTR profile when modal opens
  useEffect(() => {
    if (!exam) return;
    setTestCategory(exam.category || 'Scholarship');
    if (!otrProfile) return;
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

  // Single-use form-fee coupon state (separate from institute subscriptions)
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<ValidatedCoupon | null>(null);
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [utrNumber, setUtrNumber] = useState('');

  const feeBreakdown = useMemo(() => calculateFormFeeWithPlatformFee(exam?.feePaise ?? 0), [exam?.feePaise]);
  const requiresUpi = !appliedCoupon && feeBreakdown.totalPayablePaise > 0;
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

  const [submittedApp, setSubmittedApp] = useState<SubmittedApplication | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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
            couponCode: appliedCoupon?.code ?? '',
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
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden my-6 flex flex-col">
        {/* Header */}
        <div className="bg-brand-700 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-brand-800/40 rounded-lg">
              <FileCheck className="w-5 h-5 text-brand-100" />
            </div>
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-brand-100">
                {t('Online Candidate Registration Window')}
              </span>
              <h2 className="text-sm font-bold truncate max-w-sm">
                {exam.name} ({exam.code})
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-brand-100 hover:text-white hover:bg-brand-700 transition-colors"
            aria-label={t('Close application dialog')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                step >= 1 ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-600'
              }`}
            >
              1
            </span>
            <span className={step >= 1 ? 'font-bold text-slate-900' : 'text-slate-400'}>
              {t('OTR Candidate Info')}
            </span>
          </div>
          <span className="text-slate-300">———</span>
          <div className="flex items-center gap-2">
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                step >= 2 ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-600'
              }`}
            >
              2
            </span>
            <span className={step >= 2 ? 'font-bold text-slate-900' : 'text-slate-400'}>
              {t('Test Category, Center & Language')}
            </span>
          </div>
          <span className="text-slate-300">———</span>
          <div className="flex items-center gap-2">
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                step >= 3 ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-600'
              }`}
            >
              3
            </span>
            <span className={step >= 3 ? 'font-bold text-slate-900' : 'text-slate-400'}>
              {t('PDF Confirmation')}
            </span>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-6">
          {step === 1 && (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="p-3 bg-blue-50 rounded-xl border border-blue-200 text-blue-900 space-y-1">
                <span className="font-bold">{t('Exam Details:')}</span>
                <div>{t('Duration:')} {exam.duration} · {t('Mode:')} {exam.mode}</div>
                <div>{t('Standard Application Fee:')} <strong className="text-blue-950 font-mono">{exam.fee}</strong></div>
              </div>

              <div>
                <label htmlFor="exam-apply-name" className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('Full Candidate Name (As in Class 10th Certificate)')}
                </label>
                <input
                  id="exam-apply-name"
                  type="text"
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-sm focus:ring-2 focus:ring-brand-500 focus:outline-hidden uppercase"
                  required
                />
              </div>

              <div>
                <label htmlFor="exam-apply-dob" className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('Date of Birth')}
                </label>
                <input
                  id="exam-apply-dob"
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <label htmlFor="exam-apply-father" className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('Father / Guardian Name')}
                </label>
                <input
                  id="exam-apply-father"
                  type="text"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="exam-apply-gender" className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {t('Gender')}
                  </label>
                  <select
                    id="exam-apply-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                    required
                  >
                    <option value="">{t('Select')}</option>
                    <option value="Male">{t('Male')}</option>
                    <option value="Female">{t('Female')}</option>
                    <option value="Other">{t('Other')}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="exam-apply-category" className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {t('Category')}
                  </label>
                  <select
                    id="exam-apply-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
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
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="exam-apply-email" className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {t('Email Address (PDF Receipt Sent Here)')}
                  </label>
                  <input
                    id="exam-apply-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="exam-apply-phone" className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {t('Mobile Number')}
                  </label>
                  <input
                    id="exam-apply-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                    required
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <span>{t('Select Test Category, Center & Language')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              {submitError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
                  {submitError}
                </div>
              )}

              <div>
                <label htmlFor="exam-apply-test-category" className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('Test Category / Exam Level')} *
                </label>
                <select
                  id="exam-apply-test-category"
                  value={testCategory}
                  onChange={(e) => setTestCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="exam-apply-pref-1" className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {t('1st Choice Exam Center')} *
                  </label>
                  <select
                    id="exam-apply-pref-1"
                    value={prefCity1}
                    onChange={(e) => setPrefCity1(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                  >
                    {EXAM_CENTERS.map((cityName) => (
                      <option key={cityName} value={cityName}>{cityName}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="exam-apply-pref-2" className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {t('2nd Choice Exam Center')} *
                  </label>
                  <select
                    id="exam-apply-pref-2"
                    value={prefCity2}
                    onChange={(e) => setPrefCity2(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                  >
                    {EXAM_CENTERS.map((cityName) => (
                      <option key={cityName} value={cityName}>{cityName}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="exam-apply-medium" className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('Question Paper Language / Medium')} *
                </label>
                <select
                  id="exam-apply-medium"
                  value={languageMedium}
                  onChange={(e) => setLanguageMedium(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                >
                  <option value="English">English</option>
                  <option value="Hindi">हिन्दी (Hindi)</option>
                  <option value="Marathi">मराठी (Marathi)</option>
                  <option value="Bengali">বাংলা (Bengali)</option>
                  <option value="Kannada">ಕನ್ನಡ (Kannada)</option>
                  <option value="Regional Bilingual">Regional Bilingual (English + Hindi)</option>
                </select>
                <p className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900">
                  <Globe2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                  Your Student Panel &amp; Online Exam module will automatically convert to this selected paper language.
                </p>
              </div>

              {requiresUpi && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-950">
                      <QrCode className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                      UPI QR Payment (Form Fee + 5% ELTNOY Fee)
                    </span>
                    <span className="font-mono text-sm font-black text-emerald-800">
                      {formatInrFromPaise(feeBreakdown.totalPayablePaise)}
                    </span>
                  </div>
                  <dl className="grid grid-cols-3 gap-2 rounded-lg border border-emerald-200/80 bg-white p-2.5 text-[11px]">
                    <div><dt className="text-slate-500">Institute Fee</dt><dd className="font-bold text-slate-900">{formatInrFromPaise(feeBreakdown.baseFeePaise)}</dd></div>
                    <div><dt className="text-slate-500">Platform Fee (5%)</dt><dd className="font-bold text-slate-900">{formatInrFromPaise(feeBreakdown.platformFeePaise)}</dd></div>
                    <div><dt className="text-slate-500">Total Payable</dt><dd className="font-black text-emerald-700">{formatInrFromPaise(feeBreakdown.totalPayablePaise)}</dd></div>
                  </dl>
                  <div className="flex flex-col sm:flex-row items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
                    {qrSvg ? (
                      <div className="h-32 w-32 shrink-0 rounded-lg border border-slate-200 p-1.5 bg-white" dangerouslySetInnerHTML={{ __html: qrSvg }} />
                    ) : (
                      <div className="grid h-28 w-28 shrink-0 place-items-center rounded-lg border border-dashed border-slate-300 text-[10px] text-slate-500 text-center p-2">UPI ID not configured</div>
                    )}
                    <div className="flex-1 space-y-1.5 text-[11px] text-slate-700 w-full">
                      <p className="font-bold text-slate-900">Scan &amp; Pay {formatInrFromPaise(feeBreakdown.totalPayablePaise)} via any UPI App</p>
                      {exam.upiId && <p className="font-mono text-xs font-bold text-brand-800">UPI ID: {exam.upiId}</p>}
                      <p className="text-slate-500">Institute share ({formatInrFromPaise(feeBreakdown.baseFeePaise)}) is automatically credited to the institute wallet on submission.</p>
                      <label className="block pt-1 font-bold text-slate-800">
                        UPI Transaction ID / UTR *
                        <input
                          type="text"
                          required={requiresUpi}
                          minLength={6}
                          maxLength={40}
                          value={utrNumber}
                          onChange={(e) => setUtrNumber(e.target.value.toUpperCase())}
                          placeholder="Enter 12-digit UPI UTR"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs uppercase focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Single-Use Form-Fee Coupon (Cash / Offline Paytm -> Fee NIL) */}
              <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-eltnoy-navy-900">
                    <Ticket className="w-4 h-4 text-brand-700" aria-hidden="true" />
                    Form Fee &amp; Single-Use Offline Coupon
                  </span>
                  <span className="font-mono font-extrabold text-sm">
                    {appliedCoupon ? (
                      <>
                        <span className="line-through text-slate-400 mr-1.5">{exam.fee}</span>
                        <span className="text-emerald-700">₹0 (NIL)</span>
                      </>
                    ) : (
                      <span className="text-eltnoy-navy-900">{exam.fee}</span>
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Paid via Cash or Offline Paytm? Enter your single-use ELTNOY coupon code below to waive the form fee to <strong>NIL (₹0)</strong>. Each coupon works once only.
                </p>
                <div className="flex gap-2">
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
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs uppercase focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                  />
                  {appliedCoupon ? (
                    <button
                      type="button"
                      onClick={() => { setAppliedCoupon(null); setCouponInput(''); setCouponError(null); }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={couponChecking || !couponInput.trim()}
                      onClick={() => void handleApplyCoupon()}
                      className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-800 disabled:opacity-50"
                    >
                      {couponChecking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Apply Coupon
                    </button>
                  )}
                </div>
                {appliedCoupon && (
                  <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                    ✓ {appliedCoupon.message} ({appliedCoupon.code})
                  </p>
                )}
                {couponError && (
                  <p role="alert" className="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800">
                    {couponError}
                  </p>
                )}
              </div>

              <div className="pt-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl flex items-center gap-1 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{t('Back')}</span>
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white font-bold rounded-xl flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <span>{t(isSubmitting ? 'Submitting…' : appliedCoupon ? 'Final Submit (Fee NIL)' : 'Final Submit Application')}</span>
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {step === 3 && submittedApp && (
            <div className="text-center py-4 space-y-4">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">
                {t('Application Successfully Submitted!')}
              </h3>
              <p className="text-xs text-slate-600 max-w-sm mx-auto">
                {submittedApp.emailDelivery === 'sent'
                  ? `Your watermarked ELTNOY Pvt Ltd PDF confirmation has been emailed to ${email}.`
                  : `Your provisional registration for ${exam.name} is recorded. Download your watermarked ELTNOY Pvt Ltd PDF confirmation below.`}
              </p>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-left text-xs space-y-2 max-w-md mx-auto">
                <div className="flex justify-between">
                  <span className="text-slate-500">{t('Application Number:')}</span>
                  <strong className="font-mono text-brand-700 text-sm">{submittedApp.applicationNumber}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{t('Candidate:')}</span>
                  <strong className="uppercase">{candidateName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{t('Test Category & Center:')}</span>
                  <strong>{prefCity1} ({testCategory})</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{t('Paper Language:')}</span>
                  <strong className="text-emerald-700">{languageMedium}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{t('Form Fee:')}</span>
                  <strong className={submittedApp.feeStatus === 'waived_nil' ? 'text-emerald-700' : 'text-slate-900'}>
                    {submittedApp.feeStatus === 'waived_nil'
                      ? `₹0 (NIL · Coupon ${submittedApp.couponCode})`
                      : submittedApp.feeLabel || exam.fee}
                  </strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">{t('Email PDF Receipt:')}</span>
                  <span className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded ${
                    submittedApp.emailDelivery === 'sent'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-brand-100 text-brand-800'
                  }`}>
                    <Mail className="w-3 h-3" aria-hidden="true" />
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
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-brand-700 hover:bg-brand-800 text-white font-bold text-xs rounded-xl transition-colors shadow-sm"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    Download Watermarked PDF
                  </a>
                )}
                <button
                  onClick={onClose}
                  className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-colors"
                >
                  {t('Done')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

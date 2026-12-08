// Direct Public Application Form Portal (No Login Required; Email & Mobile Mandatory).
// Opens directly when clicking "Apply Now" on any published exam, scholarship, free education,
// job, or institute listing form. Applicants can create a Student Account anytime later using
// the same email & mobile number.
import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileCheck,
  Mail,
  QrCode,
  ShieldCheck,
  Smartphone,
  UserPlus,
  X,
} from 'lucide-react';
import { buildUpiUri, calculateFormFeeWithPlatformFee, formatInrFromPaise, isValidUtr } from '../../utils/subscription';
import { generateQrSvgMarkup } from '../../utils/qrCode';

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

interface DirectApplyReceipt {
  applicationNumber: string;
  title: string;
  applicantName: string;
  email: string;
  mobile: string;
  feeLabel?: string;
  emailDelivery?: string;
}

export const PublicDirectApplyModal: React.FC<PublicDirectApplyModalProps> = ({
  target,
  siteSlug,
  organizationName,
  paymentGateway,
  studentLoginHref,
  onClose,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other' | ''>('');
  const [category, setCategory] = useState<'General' | 'OBC-NCL' | 'SC' | 'ST' | 'Gen-EWS' | ''>('');

  // Exam-specific fields
  const [firstCity, setFirstCity] = useState('New Delhi');
  const [secondCity, setSecondCity] = useState('Noida / Greater Noida');
  const [languageMedium, setLanguageMedium] = useState('English');
  const [utrNumber, setUtrNumber] = useState('');

  // Program / Listing fields
  const [qualification, setQualification] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<DirectApplyReceipt | null>(null);

  const feePaise = target?.kind === 'exam' ? Math.max(0, Math.round(target.feeRupees * 100)) : 0;
  const feeBreakdown = useMemo(() => calculateFormFeeWithPlatformFee(feePaise), [feePaise]);
  const requiresUpi = target?.kind === 'exam' && feeBreakdown.totalPayablePaise > 0;
  const activeUpiId = paymentGateway?.upiId || '8816876007@jio';
  const activeUpiPayee = paymentGateway?.upiPayeeName || 'ELTNOY';

  const upiUri = useMemo(() => {
    if (!requiresUpi || !activeUpiId || target?.kind !== 'exam') return '';
    return buildUpiUri({
      upiId: activeUpiId,
      payeeName: activeUpiPayee,
      amountPaise: feeBreakdown.totalPayablePaise,
      note: `Form ${target.examCode}`,
    });
  }, [requiresUpi, activeUpiId, activeUpiPayee, feeBreakdown.totalPayablePaise, target]);
  const qrSvg = useMemo(() => (upiUri ? generateQrSvgMarkup(upiUri) : ''), [upiUri]);

  if (!target) return null;

  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid mandatory email address.');
      return;
    }
    if (!/^[0-9+\-\s]{7,24}$/.test(mobile.trim())) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setStep(2);
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!siteSlug) {
      setError('Direct online form submission is active on the live published website.');
      return;
    }
    if (requiresUpi && !isValidUtr(utrNumber)) {
      setError('Please scan the UPI QR code and enter a valid 6–40 character UPI Transaction ID / UTR.');
      return;
    }

    setBusy(true);
    try {
      if (target.kind === 'exam') {
        const res = await fetch(`/api/public/sites/${encodeURIComponent(siteSlug)}/apply-exam`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            examCode: target.examCode,
            candidateName: fullName.trim(),
            fatherName: fatherName.trim(),
            dateOfBirth,
            gender,
            category,
            email: email.trim(),
            phone: mobile.trim(),
            firstCityPreference: firstCity,
            secondCityPreference: secondCity,
            languageMedium,
            utrNumber: requiresUpi ? utrNumber.trim().toUpperCase() : '',
          }),
        });
        const body = (await res.json()) as {
          application?: { applicationNumber: string; examName?: string; feeLabel?: string; emailDelivery?: string };
          error?: string;
        };
        if (!res.ok || !body.application) {
          throw new Error(body.error || 'Could not submit your application.');
        }
        setReceipt({
          applicationNumber: body.application.applicationNumber,
          title: body.application.examName || target.title,
          applicantName: fullName.trim(),
          email: email.trim(),
          mobile: mobile.trim(),
          feeLabel: body.application.feeLabel,
          emailDelivery: body.application.emailDelivery,
        });
        setStep(3);
      } else {
        const res = await fetch(`/api/public/sites/${encodeURIComponent(siteSlug)}/apply-form`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            programType: target.programType,
            formTitle: target.title,
            formId: target.formId || '',
            fullName: fullName.trim(),
            email: email.trim(),
            mobile: mobile.trim(),
            fatherName: fatherName.trim(),
            dateOfBirth,
            gender,
            category,
            qualification: qualification.trim(),
            city: city.trim(),
            state: stateName.trim(),
            address: address.trim(),
            notes: notes.trim(),
          }),
        });
        const body = (await res.json()) as {
          application?: { applicationNumber: string; formTitle?: string };
          error?: string;
        };
        if (!res.ok || !body.application) {
          throw new Error(body.error || 'Could not submit your form.');
        }
        setReceipt({
          applicationNumber: body.application.applicationNumber,
          title: body.application.formTitle || target.title,
          applicantName: fullName.trim(),
          email: email.trim(),
          mobile: mobile.trim(),
          feeLabel: 'Free / ₹0',
        });
        setStep(3);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not submit your application.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Apply for ${target.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-3 backdrop-blur-xs sm:p-6"
      onClick={onClose}
    >
      <div
        className="my-6 flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#240B52] via-[#3B1E8C] to-[#15803D] px-5 py-4 text-white">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/15 text-[#FACC15]">
              <FileCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                Direct Application Portal · No Login Required
              </p>
              <h2 className="truncate text-sm font-black sm:text-base">
                {target.title}{target.kind === 'exam' ? ` (${target.examCode})` : ''}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close application form"
            className="rounded-lg p-1.5 text-purple-100 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-xs">
          <div className="flex items-center gap-1.5">
            <span className={`grid h-5 w-5 place-items-center rounded-full text-[10px] font-black ${step >= 1 ? 'bg-[#2E1065] text-white' : 'bg-slate-200 text-slate-600'}`}>1</span>
            <span className={step >= 1 ? 'font-extrabold text-[#1E1B4B]' : 'text-slate-400'}>Applicant Details</span>
          </div>
          <span className="mx-2 h-px flex-1 bg-slate-200" aria-hidden="true" />
          <div className="flex items-center gap-1.5">
            <span className={`grid h-5 w-5 place-items-center rounded-full text-[10px] font-black ${step >= 2 ? 'bg-[#15803D] text-white' : 'bg-slate-200 text-slate-600'}`}>2</span>
            <span className={step >= 2 ? 'font-extrabold text-[#14532D]' : 'text-slate-400'}>
              {target.kind === 'exam' ? 'Preferences & Fee' : 'Education & Submit'}
            </span>
          </div>
          <span className="mx-2 h-px flex-1 bg-slate-200" aria-hidden="true" />
          <div className="flex items-center gap-1.5">
            <span className={`grid h-5 w-5 place-items-center rounded-full text-[10px] font-black ${step >= 3 ? 'bg-[#15803D] text-white' : 'bg-slate-200 text-slate-600'}`}>3</span>
            <span className={step >= 3 ? 'font-extrabold text-[#14532D]' : 'text-slate-400'}>Confirmation</span>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6">
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800">
              {error}
            </div>
          )}

          {step === 1 && (
            <form onSubmit={handleStep1Next} className="space-y-3.5 text-xs">
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-950">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                <div>
                  <p className="font-bold">Apply directly with Email &amp; Mobile — Account optional</p>
                  <p className="mt-0.5 text-[11px] text-emerald-900/85">
                    Fill the form for <strong>{organizationName}</strong> right now. Email is mandatory for your application confirmation; you can create a Student Account anytime later.
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                  Full Name *
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter full name as per official ID / marksheet"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                    Email Address (Mandatory) *
                  </label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                    Mobile Number *
                  </label>
                  <input
                    required
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                    Father / Guardian Name {target.kind === 'exam' ? '*' : ''}
                  </label>
                  <input
                    required={target.kind === 'exam'}
                    minLength={target.kind === 'exam' ? 2 : undefined}
                    maxLength={120}
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    placeholder="Enter father / guardian name"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                    Date of Birth {target.kind === 'exam' ? '*' : ''}
                  </label>
                  <input
                    required={target.kind === 'exam'}
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                    Gender {target.kind === 'exam' ? '*' : ''}
                  </label>
                  <select
                    required={target.kind === 'exam'}
                    value={gender}
                    onChange={(e) => setGender(e.target.value as typeof gender)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-semibold focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                  >
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                    Category {target.kind === 'exam' ? '*' : ''}
                  </label>
                  <select
                    required={target.kind === 'exam'}
                    value={category}
                    onChange={(e) => setCategory(e.target.value as typeof category)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-semibold focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                  >
                    <option value="">Select</option>
                    <option value="General">General</option>
                    <option value="OBC-NCL">OBC-NCL</option>
                    <option value="SC">SC</option>
                    <option value="ST">ST</option>
                    <option value="Gen-EWS">Gen-EWS</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <a
                  href={studentLoginHref}
                  className="text-[11px] font-bold text-[#5B21B6] hover:underline"
                >
                  Already have a Student Account? Login
                </a>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#166534]"
                >
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={(e) => void handleFinalSubmit(e)} className="space-y-3.5 text-xs">
              {target.kind === 'exam' ? (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                        1st Choice Exam City
                      </label>
                      <input
                        required
                        value={firstCity}
                        onChange={(e) => setFirstCity(e.target.value)}
                        placeholder="e.g. Indore, Bhopal, New Delhi"
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                        2nd Choice Exam City
                      </label>
                      <input
                        required
                        value={secondCity}
                        onChange={(e) => setSecondCity(e.target.value)}
                        placeholder="e.g. Ujjain, Gwalior, Jaipur"
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                      Question Paper Language / Medium
                    </label>
                    <select
                      value={languageMedium}
                      onChange={(e) => setLanguageMedium(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium"
                    >
                      <option value="English">English</option>
                      <option value="Hindi">हिन्दी (Hindi)</option>
                      <option value="Regional Bilingual">Regional Bilingual (English + Hindi)</option>
                    </select>
                  </div>

                  {requiresUpi ? (
                    <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-950">
                          <QrCode className="h-4 w-4 text-emerald-700" />
                          UPI QR Form Fee (+ 5% ELTNOY Fee)
                        </span>
                        <span className="font-mono text-sm font-black text-emerald-800">
                          {formatInrFromPaise(feeBreakdown.totalPayablePaise)}
                        </span>
                      </div>
                      <dl className="grid grid-cols-3 gap-2 rounded-lg border border-emerald-200/80 bg-white p-2.5 text-[11px]">
                        <div><dt className="text-slate-500">Form Fee</dt><dd className="font-bold text-slate-900">{formatInrFromPaise(feeBreakdown.baseFeePaise)}</dd></div>
                        <div><dt className="text-slate-500">Platform (5%)</dt><dd className="font-bold text-slate-900">{formatInrFromPaise(feeBreakdown.platformFeePaise)}</dd></div>
                        <div><dt className="text-slate-500">Total Payable</dt><dd className="font-black text-emerald-700">{formatInrFromPaise(feeBreakdown.totalPayablePaise)}</dd></div>
                      </dl>
                      <div className="flex flex-col items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row">
                        {qrSvg && (
                          <div className="h-32 w-32 shrink-0 rounded-lg border border-slate-200 bg-white p-1.5" dangerouslySetInnerHTML={{ __html: qrSvg }} />
                        )}
                        <div className="w-full flex-1 space-y-1.5 text-[11px]">
                          <p className="font-bold text-slate-900">Scan &amp; Pay {formatInrFromPaise(feeBreakdown.totalPayablePaise)}</p>
                          <p className="font-mono font-bold text-[#2E1065]">UPI ID: {activeUpiId}</p>
                          {upiUri && (
                            <a href={upiUri} className="inline-flex items-center gap-1 rounded-lg bg-[#2E1065] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#3B1E8C]">
                              <Smartphone className="h-3.5 w-3.5" /> Open UPI App
                            </a>
                          )}
                          <label className="block pt-1 font-bold text-slate-800">
                            UPI Transaction ID / 12-Digit UTR *
                            <input
                              required
                              minLength={6}
                              maxLength={40}
                              value={utrNumber}
                              onChange={(e) => setUtrNumber(e.target.value.toUpperCase())}
                              placeholder="Enter 12-digit UPI UTR"
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs uppercase"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-900 font-bold">
                      Application Fee: Free (₹0) — No payment required.
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div>
                    <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                      Current Class / Course / Highest Qualification *
                    </label>
                    <input
                      required
                      maxLength={160}
                      value={qualification}
                      onChange={(e) => setQualification(e.target.value)}
                      placeholder="e.g. Class 10th, Class 12th, B.A., B.Tech, Graduate"
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                        City / District *
                      </label>
                      <input
                        required
                        maxLength={80}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g. Indore, Morena"
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                        State *
                      </label>
                      <input
                        required
                        maxLength={80}
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        placeholder="e.g. Madhya Pradesh"
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                      Full Address
                    </label>
                    <input
                      maxLength={500}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="House / Street / Village / PIN code"
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold uppercase tracking-wide text-slate-700">
                      Additional Details / Remarks (Optional)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="School/college name, percentage, or any note for the organization"
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => { setError(null); setStep(1); }}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-4 py-2.5 font-bold text-slate-700 hover:bg-slate-200"
                >
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-5 py-2.5 font-extrabold text-white shadow-sm hover:bg-[#166534] disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {busy ? 'Submitting…' : 'Submit Application Now'}
                </button>
              </div>
            </form>
          )}

          {step === 3 && receipt && (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div>
                <h3 className="text-lg font-black text-[#14532D]">Application Submitted Successfully!</h3>
                <p className="mt-1 text-xs text-slate-600">
                  {receipt.emailDelivery === 'sent'
                    ? `Confirmation receipt has been emailed to ${receipt.email}.`
                    : `Your application for ${receipt.title} has been recorded with ${organizationName}.`}
                </p>
              </div>

              <dl className="mx-auto max-w-md divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs">
                <div className="flex justify-between py-1.5">
                  <dt className="text-slate-500">Application Number</dt>
                  <dd className="font-mono text-sm font-black text-[#2E1065]">{receipt.applicationNumber}</dd>
                </div>
                <div className="flex justify-between py-1.5">
                  <dt className="text-slate-500">Applicant Name</dt>
                  <dd className="font-bold text-slate-900">{receipt.applicantName}</dd>
                </div>
                <div className="flex justify-between py-1.5">
                  <dt className="text-slate-500">Email (Mandatory)</dt>
                  <dd className="font-semibold text-slate-800">{receipt.email}</dd>
                </div>
                <div className="flex justify-between py-1.5">
                  <dt className="text-slate-500">Mobile</dt>
                  <dd className="font-mono font-semibold text-slate-800">{receipt.mobile}</dd>
                </div>
                {receipt.feeLabel && (
                  <div className="flex justify-between py-1.5">
                    <dt className="text-slate-500">Form Fee</dt>
                    <dd className="font-bold text-emerald-700">{receipt.feeLabel}</dd>
                  </div>
                )}
              </dl>

              <div className="mx-auto flex max-w-md items-start gap-2 rounded-xl border border-purple-200 bg-purple-50/70 p-3 text-left text-[11px] text-purple-950">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#5B21B6]" />
                <p>
                  Save your Application Number <strong>{receipt.applicationNumber}</strong>. You can create a Student Account anytime later using <strong>{receipt.email}</strong> &amp; <strong>{receipt.mobile}</strong> to download Admit Cards and check Results.
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-3 pt-1">
                <a
                  href={studentLoginHref}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B21B6] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#4C1D95]"
                >
                  <UserPlus className="h-4 w-4" /> Create Student Account Later
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-slate-800"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  CreditCard,
  Info,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { formatInrFromPaise } from '../../../utils/subscription';
import type { ExamApplicationFormData, FieldErrors } from './types';

interface FeeBreakdown {
  baseFeePaise: number;
  platformFeePaise: number;
  platformFeePercent: number;
  totalPayablePaise: number;
}

interface StepPaymentProps {
  draftId: string;
  examTitle: string;
  examCode: string;
  organizationName?: string;
  razorpayEnabled?: boolean;
  feeBreakdown: FeeBreakdown;
  isPaidExam: boolean;
  upiId: string;
  upiPayeeName: string;
  upiUri: string;
  qrSvgMarkup: string;
  data: ExamApplicationFormData;
  errors: FieldErrors;
  paymentFailure: string | null;
  onRetryPayment: () => void;
  onChange: <K extends keyof ExamApplicationFormData>(key: K, value: ExamApplicationFormData[K]) => void;
}

export const StepPayment: React.FC<StepPaymentProps> = ({
  draftId,
  examTitle,
  examCode,
  organizationName = 'Growindia Education and Social Welfare Foundation',
  razorpayEnabled = false,
  feeBreakdown,
  isPaidExam,
  upiId,
  upiPayeeName,
  upiUri,
  qrSvgMarkup,
  data,
  errors,
  paymentFailure,
  onRetryPayment,
  onChange,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#087A35]/10 text-[#087A35]">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-[#0B2545]">
              {isPaidExam ? `${organizationName} — Payment & Final Submission` : 'Fee Summary & Final Submission'}
            </h2>
            <p className="text-xs font-medium text-slate-500">
              {isPaidExam
                ? razorpayEnabled
                  ? `Complete your scholarship fee securely via ${organizationName} Razorpay Checkout (UPI, Cards, NetBanking) or Direct UPI QR.`
                  : `Review your application fee summary and complete verified ${organizationName} UPI payment to submit.`
                : 'Review your application summary and submit — no application fee is required for this exam.'}
            </p>
          </div>
        </div>
        <span className="hidden items-center gap-1.5 rounded-full border border-[#15945B]/30 bg-[#15945B]/10 px-3 py-1 text-[11px] font-bold text-[#15945B] sm:inline-flex">
          <Lock className="h-3.5 w-3.5" /> 256-Bit Encrypted Checkout
        </span>
      </div>

      {/* Payment Failure Banner with Retry */}
      {paymentFailure && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3.5 text-xs text-rose-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-extrabold">Submission / Payment Verification Failed</p>
              <p className="mt-0.5 font-medium">{paymentFailure}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetryPayment}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-rose-700"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry Submission
          </button>
        </div>
      )}

      {/* Main Checkout Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.35fr_0.85fr]">
        {/* Column 1: Application & Order Summary */}
        <div className="rounded-2xl border border-[#E4E1EF] bg-[#F7F8FC] p-5 space-y-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#351078]">
            Application Summary
          </h3>
          <dl className="space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-3">
              <dt className="text-slate-500">Candidate</dt>
              <dd className="text-right font-bold text-[#201A3B]">{data.candidateName || '—'}</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="text-slate-500">Draft Reference</dt>
              <dd className="font-mono text-right font-bold text-[#5126A5]">{draftId}</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="text-slate-500">Examination</dt>
              <dd className="text-right font-bold text-[#201A3B]">
                {examTitle} ({examCode})
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="text-slate-500">Exam Centre</dt>
              <dd className="text-right font-semibold text-slate-700">
                {data.firstCityPreference} / {data.secondCityPreference}
              </dd>
            </div>
          </dl>

          <div className="border-t border-[#E4E1EF] pt-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Application Fee</span>
              <span className="font-bold text-[#201A3B]">
                {isPaidExam ? formatInrFromPaise(feeBreakdown.baseFeePaise) : '₹0'}
              </span>
            </div>
            {isPaidExam && (
              <div className="flex items-center justify-between">
                <span className="text-slate-600">
                  Convenience Fee ({feeBreakdown.platformFeePercent}%)
                </span>
                <span className="font-bold text-[#201A3B]">
                  {formatInrFromPaise(feeBreakdown.platformFeePaise)}
                </span>
              </div>
            )}
            <div className="mt-2 flex items-center justify-between rounded-xl bg-[#15945B]/10 px-3.5 py-2.5">
              <span className="text-sm font-extrabold text-[#201A3B]">Total Amount</span>
              <span className="font-mono text-lg font-black text-[#15945B]">
                {isPaidExam ? formatInrFromPaise(feeBreakdown.totalPayablePaise) : '₹0 (Free)'}
              </span>
            </div>
          </div>
        </div>

        {/* Column 2: Payment Methods & UPI Verification */}
        <div className="rounded-2xl border border-[#E4E1EF] bg-white p-5 space-y-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#351078]">
            {isPaidExam ? 'Choose Payment Method' : 'Zero-Fee Verification'}
          </h3>

          {!isPaidExam ? (
            <div className="rounded-2xl border border-[#15945B]/30 bg-[#15945B]/[0.05] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#15945B]">
                <CheckCircle2 className="h-5 w-5" />
                No Payment Required (₹0)
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                This examination carries zero application fee. Click <strong>Submit Application</strong> below to generate your official Application Number and downloadable PDF confirmation immediately.
              </p>
            </div>
          ) : (
            <>
              <div className={`grid gap-2.5 ${razorpayEnabled ? 'grid-cols-2' : 'grid-cols-3'}`}>
                {(razorpayEnabled
                  ? [
                      { id: 'razorpay' as const, label: 'Grow India Razorpay (UPI / Card / NetBanking)', icon: CreditCard },
                      { id: 'upi' as const, label: 'Direct UPI QR & UTR', icon: QrCode },
                    ]
                  : [
                      { id: 'upi' as const, label: 'UPI / GPay / PhonePe', icon: QrCode },
                      { id: 'card' as const, label: 'Debit / Credit Card', icon: CreditCard },
                      { id: 'netbanking' as const, label: 'Net Banking', icon: Building2 },
                    ]
                ).map((m) => {
                  const Icon = m.icon;
                  const selected = data.paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChange('paymentMethod', m.id)}
                      className={`relative flex flex-col items-center justify-center gap-1.5 rounded-xl border p-3 text-center transition ${
                        selected
                          ? 'border-[#087A35] bg-[#087A35]/[0.06] text-[#0B2545] shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-[#087A35]/40'
                      }`}
                    >
                      {selected && (
                        <CheckCircle2 className="absolute right-2 top-2 h-3.5 w-3.5 text-[#087A35]" />
                      )}
                      <Icon className="h-5 w-5 text-[#087A35]" />
                      <span className="text-[11px] font-bold leading-tight">{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {data.paymentMethod === 'razorpay' && razorpayEnabled ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2.5 text-xs">
                  <div className="flex items-center gap-2 font-extrabold text-[#065F2A]">
                    <ShieldCheck className="h-4 w-4 text-[#087A35]" />
                    Official {organizationName} Razorpay Gateway Ready
                  </div>
                  <p className="leading-relaxed text-slate-700">
                    Pay <strong>{formatInrFromPaise(feeBreakdown.totalPayablePaise)}</strong> directly via <strong>{organizationName}</strong> Razorpay Checkout using UPI, Debit/Credit Card, Net Banking, or Wallets. No manual UTR entry is required — your application submits automatically upon verified payment.
                  </p>
                  <p className="text-[11px] font-semibold text-[#0B2545]">
                    Click <strong>Pay Now {formatInrFromPaise(feeBreakdown.totalPayablePaise)} via Razorpay &amp; Submit</strong> below to open the payment window.
                  </p>
                </div>
              ) : data.paymentMethod === 'upi' ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
                  <div className="flex flex-col items-center gap-4 sm:flex-row">
                    {qrSvgMarkup && (
                      <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs">
                        <div
                          className="h-32 w-32"
                          dangerouslySetInnerHTML={{ __html: qrSvgMarkup }}
                        />
                      </div>
                    )}
                    <div className="flex-1 space-y-2 text-xs">
                      <p className="font-extrabold text-[#0B2545]">
                        Scan &amp; Pay {formatInrFromPaise(feeBreakdown.totalPayablePaise)} via any UPI App
                      </p>
                      <p className="text-slate-600">
                        UPI ID: <span className="font-mono font-bold text-[#087A35]">{upiId}</span> ({upiPayeeName})
                      </p>
                      {upiUri && (
                        <a
                          href={upiUri}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A35] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#065F2A]"
                        >
                          <Smartphone className="h-3.5 w-3.5" /> Open UPI App
                        </a>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="pay-utr" className="mb-1.5 block text-xs font-bold text-[#0B2545]">
                      UPI Transaction ID / 12-Digit UTR <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="pay-utr"
                      type="text"
                      maxLength={40}
                      value={data.utrNumber}
                      onChange={(e) => onChange('utrNumber', e.target.value.toUpperCase())}
                      placeholder="Enter 12-digit UPI UTR after completing payment"
                      className={`w-full rounded-xl border bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-[#0B2545] focus:outline-hidden focus:ring-2 ${
                        errors.utrNumber
                          ? 'border-rose-500 ring-1 ring-rose-500/20 focus:ring-rose-500/25'
                          : 'border-slate-300 focus:border-[#087A35] focus:ring-[#087A35]/15'
                      }`}
                    />
                    {errors.utrNumber && (
                      <p role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {errors.utrNumber}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950 space-y-2">
                  <div className="flex items-center gap-2 font-extrabold">
                    <Info className="h-4 w-4 text-amber-700" />
                    Direct UPI Instant Verification Active
                  </div>
                  <p className="leading-relaxed">
                    Card and Net Banking gateway checkout is currently routed through verified UPI for zero gateway failure. Please switch to <strong>UPI / GPay / PhonePe</strong> to scan the official QR code and enter your UTR.
                  </p>
                  <button
                    type="button"
                    onClick={() => onChange('paymentMethod', 'upi')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A35] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#065F2A]"
                  >
                    Switch to UPI Payment
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Column 3: Important Instructions */}
        <div className="rounded-2xl border border-[#5126A5]/20 bg-[#351078]/[0.03] p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#351078]">
            <ShieldCheck className="h-4 w-4 text-[#15945B]" />
            Important Instructions
          </div>
          <ul className="space-y-2.5 text-xs text-slate-600">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15945B]" />
              <span>Do not refresh or close this tab while submitting your application.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15945B]" />
              <span>Your application is recorded only after verified backend confirmation.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15945B]" />
              <span>Download your Application PDF and Payment Receipt immediately after submission.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15945B]" />
              <span>Your application auto-links to your Student Portal using your email &amp; mobile number.</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};

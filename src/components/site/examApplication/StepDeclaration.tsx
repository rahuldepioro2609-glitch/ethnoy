import React from 'react';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import type { ExamApplicationFormData, FieldErrors } from './types';

interface StepDeclarationProps {
  organizationName: string;
  examTitle: string;
  data: ExamApplicationFormData;
  errors: FieldErrors;
  onChange: <K extends keyof ExamApplicationFormData>(key: K, value: ExamApplicationFormData[K]) => void;
}

export const StepDeclaration: React.FC<StepDeclarationProps> = ({
  organizationName,
  examTitle,
  data,
  errors,
  onChange,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 border-b border-slate-200 pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#087A35]/10 text-[#087A35]">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-[#0B2545]">Candidate Declaration &amp; Terms &amp; Conditions</h2>
          <p className="text-xs font-medium text-slate-500">
            Please review the important examination schedule and terms &amp; conditions carefully before proceeding to payment.
          </p>
        </div>
      </div>

      {/* Important Scholarship Examination Schedule */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#087A35]">
          Important Scholarship Dates
        </p>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-5">
          {[
            ['Start Date', '15-12-2026'],
            ['Final Last Date', '25-01-2027'],
            ['Admit Card', '30/01/2027'],
            ['Exam Date', '07/02/2027'],
            ['Result Date', '15/02/2027'],
          ].map(([label, val]) => (
            <div key={label} className="rounded-xl border border-emerald-200/80 bg-white px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
              <p className="mt-0.5 font-mono text-xs font-black text-[#0B2545]">{val}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Scrollable Formal Declaration & Terms Card */}
      <div className="max-h-72 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-xs leading-relaxed text-[#0B2545] space-y-4">
        <div>
          <h3 className="font-extrabold text-[#087A35]">1. Candidate Information Accuracy Statement</h3>
          <p className="mt-1 text-slate-600">
            I hereby declare that all personal, educational, contact, and category details submitted in this online scholarship examination application for <strong>{examTitle}</strong> are true, complete, and correct to the best of my knowledge and belief, and match my official records.
          </p>
        </div>

        <div>
          <h3 className="font-extrabold text-[#087A35]">2. Eligibility &amp; Important Schedule</h3>
          <p className="mt-1 text-slate-600">
            I confirm that I fulfill all prescribed eligibility conditions notified by <strong>{organizationName}</strong>. I note the official schedule: Application Window <strong>15-12-2026 to 25-01-2027 (Final)</strong>, Admit Card Download from <strong>30/01/2027</strong>, Examination on <strong>07/02/2027</strong>, and Result Declaration on <strong>15/02/2027</strong>.
          </p>
        </div>

        <div>
          <h3 className="font-extrabold text-[#087A35]">3. Document Verification Consent</h3>
          <p className="mt-1 text-slate-600">
            I authorize <strong>{organizationName}</strong> to verify my uploaded photograph, signature, marksheets, and supporting certificates at any stage of the examination or scholarship award process.
          </p>
        </div>

        <div>
          <h3 className="font-extrabold text-[#087A35]">4. Terms &amp; Conditions (Fee, Admit Card &amp; Conduct)</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600">
            <li>Application fees once paid through the official {organizationName} payment gateway are strictly <strong>non-refundable and non-transferable</strong> under any circumstances.</li>
            <li>Only one application per candidate is permitted; duplicate submissions may be rejected without refund.</li>
            <li>Candidates must download the Admit Card from <strong>30/01/2027</strong> onwards and carry a valid Photo ID to the examination centre on <strong>07/02/2027</strong>.</li>
            <li>Any use of unfair means, impersonation, or submission of false/forged documents will lead to immediate disqualification and cancellation of scholarship benefits.</li>
            <li>{organizationName} reserves the right to modify exam centres, schedules, or guidelines in case of administrative exigencies; all decisions of the Examination Committee shall be final.</li>
          </ul>
        </div>
      </div>

      {/* Mandatory Consent Checkbox */}
      <div>
        <label
          className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 text-sm transition ${
            errors.declarationAccepted
              ? 'border-rose-500 bg-rose-50/60'
              : data.declarationAccepted
                ? 'border-[#087A35] bg-[#087A35]/[0.05]'
                : 'border-slate-200 bg-white hover:border-[#087A35]/40'
          }`}
        >
          <input
            type="checkbox"
            checked={data.declarationAccepted}
            onChange={(e) => onChange('declarationAccepted', e.target.checked)}
            className="mt-0.5 h-5 w-5 rounded accent-[#087A35]"
          />
          <span className="font-bold text-[#0B2545]">
            I have read and agree to the above Candidate Declaration, Important Dates, and Terms &amp; Conditions of {organizationName}. <span className="text-rose-600">*</span>
          </span>
        </label>
        {errors.declarationAccepted && (
          <p role="alert" className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-rose-600">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {errors.declarationAccepted}
          </p>
        )}
      </div>
    </div>
  );
};

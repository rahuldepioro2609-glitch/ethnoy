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
      <div className="flex items-start gap-3 border-b border-[#E4E1EF] pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#351078]/10 text-[#351078]">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-[#201A3B]">Candidate Declaration</h2>
          <p className="text-xs font-medium text-slate-500">
            Please read all terms carefully and confirm your agreement before proceeding to the final step.
          </p>
        </div>
      </div>

      {/* Scrollable Formal Declaration Card */}
      <div className="max-h-72 overflow-y-auto rounded-2xl border border-[#E4E1EF] bg-[#F7F8FC]/70 p-5 text-xs leading-relaxed text-[#201A3B] space-y-4">
        <div>
          <h3 className="font-extrabold text-[#351078]">1. Candidate Information Accuracy Statement</h3>
          <p className="mt-1 text-slate-600">
            I hereby declare that all personal, educational, contact, and category details submitted in this online examination application for <strong>{examTitle}</strong> are true, complete, and correct to the best of my knowledge and belief, and match my official records.
          </p>
        </div>

        <div>
          <h3 className="font-extrabold text-[#351078]">2. Eligibility Declaration</h3>
          <p className="mt-1 text-slate-600">
            I confirm that I fulfill all prescribed eligibility conditions (age limit, educational qualification, and category criteria) notified by <strong>{organizationName}</strong> and ELTNOY Examination Portal for this examination.
          </p>
        </div>

        <div>
          <h3 className="font-extrabold text-[#351078]">3. Document Verification Consent</h3>
          <p className="mt-1 text-slate-600">
            I authorize {organizationName} and ELTNOY Examination Portal to verify my uploaded photograph, signature, marksheets, and supporting certificates at any stage of the examination or admission process.
          </p>
        </div>

        <div>
          <h3 className="font-extrabold text-[#351078]">4. Examination Rules &amp; Regulations</h3>
          <p className="mt-1 text-slate-600">
            I agree to strictly abide by all examination conduct guidelines, reporting schedules, CBT/OMR instructions, and invigilation policies. Any use of unfair means or impersonation will lead to immediate disqualification.
          </p>
        </div>

        <div>
          <h3 className="font-extrabold text-[#351078]">5. False Information Policy &amp; Terms</h3>
          <p className="mt-1 text-slate-600">
            I understand that if any information or document furnished by me is found to be false, forged, or misleading at any stage, my candidature and result shall be cancelled automatically without refund of fees, and appropriate action may be taken.
          </p>
        </div>
      </div>

      {/* Mandatory Consent Checkbox */}
      <div>
        <label
          className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 text-sm transition ${
            errors.declarationAccepted
              ? 'border-rose-500 bg-rose-50/60'
              : data.declarationAccepted
                ? 'border-[#15945B] bg-[#15945B]/[0.05]'
                : 'border-[#E4E1EF] bg-white hover:border-[#5126A5]/40'
          }`}
        >
          <input
            type="checkbox"
            checked={data.declarationAccepted}
            onChange={(e) => onChange('declarationAccepted', e.target.checked)}
            className="mt-0.5 h-5 w-5 rounded accent-[#15945B]"
          />
          <span className="font-bold text-[#201A3B]">
            I have read and agree to the above declaration. <span className="text-rose-600">*</span>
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

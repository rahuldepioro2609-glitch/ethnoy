import React from 'react';
import { AlertCircle, Info, User } from 'lucide-react';
import type { ExamApplicationFormData, FieldErrors } from './types';

interface StepPersonalDetailsProps {
  data: ExamApplicationFormData;
  errors: FieldErrors;
  onChange: <K extends keyof ExamApplicationFormData>(key: K, value: ExamApplicationFormData[K]) => void;
}

const inputBase = (hasError: boolean) =>
  `w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-medium text-[#201A3B] placeholder:text-slate-400 transition focus:outline-hidden focus:ring-2 ${
    hasError
      ? 'border-rose-500 ring-1 ring-rose-500/20 focus:border-rose-600 focus:ring-rose-500/25'
      : 'border-[#E4E1EF] focus:border-[#5126A5] focus:ring-[#5126A5]/15'
  }`;

const labelCls = 'mb-1.5 block text-xs font-bold text-[#201A3B]';

export const StepPersonalDetails: React.FC<StepPersonalDetailsProps> = ({ data, errors, onChange }) => {
  const err = (key: string) =>
    errors[key] ? (
      <p role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-rose-600">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        {errors[key]}
      </p>
    ) : null;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 border-b border-[#E4E1EF] pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#351078]/10 text-[#351078]">
          <User className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-[#201A3B]">Personal Details</h2>
          <p className="text-xs font-medium text-slate-500">
            Enter your personal information accurately as printed on your Class 10th certificate / Government ID.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div>
          <label htmlFor="ep-fullName" className={labelCls}>
            Applicant&apos;s Full Name <span className="text-rose-600">*</span>
          </label>
          <input
            id="ep-fullName"
            type="text"
            maxLength={120}
            value={data.candidateName}
            onChange={(e) => onChange('candidateName', e.target.value)}
            placeholder="e.g., Suryaprakash Kumar"
            className={inputBase(Boolean(errors.candidateName))}
          />
          {err('candidateName')}
        </div>

        <div>
          <label htmlFor="ep-dob" className={labelCls}>
            Date of Birth <span className="text-rose-600">*</span>
          </label>
          <input
            id="ep-dob"
            type="date"
            value={data.dateOfBirth}
            onChange={(e) => onChange('dateOfBirth', e.target.value)}
            className={inputBase(Boolean(errors.dateOfBirth))}
          />
          {err('dateOfBirth')}
        </div>

        <div>
          <label htmlFor="ep-gender" className={labelCls}>
            Gender <span className="text-rose-600">*</span>
          </label>
          <select
            id="ep-gender"
            value={data.gender}
            onChange={(e) => onChange('gender', e.target.value as ExamApplicationFormData['gender'])}
            className={inputBase(Boolean(errors.gender))}
          >
            <option value="">Select gender</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>
          {err('gender')}
        </div>

        <div>
          <label htmlFor="ep-category" className={labelCls}>
            Category <span className="text-rose-600">*</span>
          </label>
          <select
            id="ep-category"
            value={data.category}
            onChange={(e) => onChange('category', e.target.value as ExamApplicationFormData['category'])}
            className={inputBase(Boolean(errors.category))}
          >
            <option value="">Select category</option>
            <option value="General">General</option>
            <option value="OBC-NCL">OBC (Non-Creamy Layer)</option>
            <option value="SC">SC</option>
            <option value="ST">ST</option>
            <option value="Gen-EWS">Gen-EWS</option>
          </select>
          {err('category')}
        </div>

        <div>
          <label htmlFor="ep-subCategory" className={labelCls}>
            Sub Category <span className="font-normal text-slate-400">(if applicable)</span>
          </label>
          <select
            id="ep-subCategory"
            value={data.subCategory}
            onChange={(e) => onChange('subCategory', e.target.value)}
            className={inputBase(false)}
          >
            <option value="">Not Applicable</option>
            <option value="PwD / Divyangjan">PwD / Divyangjan</option>
            <option value="Ex-Servicemen">Ex-Servicemen</option>
            <option value="Freedom Fighter Dependent">Freedom Fighter Dependent</option>
            <option value="Economically Weaker Section">Economically Weaker Section</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <div>
          <label htmlFor="ep-nationality" className={labelCls}>
            Nationality <span className="text-rose-600">*</span>
          </label>
          <select
            id="ep-nationality"
            value={data.nationality}
            onChange={(e) => onChange('nationality', e.target.value)}
            className={inputBase(Boolean(errors.nationality))}
          >
            <option value="Indian">Indian</option>
            <option value="NRI / OCI">NRI / OCI</option>
            <option value="Foreign National">Foreign National</option>
          </select>
          {err('nationality')}
        </div>

        <div>
          <label htmlFor="ep-fatherName" className={labelCls}>
            Father&apos;s / Guardian&apos;s Name <span className="text-rose-600">*</span>
          </label>
          <input
            id="ep-fatherName"
            type="text"
            maxLength={120}
            value={data.fatherName}
            onChange={(e) => onChange('fatherName', e.target.value)}
            placeholder="Enter father's full name"
            className={inputBase(Boolean(errors.fatherName))}
          />
          {err('fatherName')}
        </div>

        <div>
          <label htmlFor="ep-motherName" className={labelCls}>
            Mother&apos;s Name <span className="text-rose-600">*</span>
          </label>
          <input
            id="ep-motherName"
            type="text"
            maxLength={120}
            value={data.motherName}
            onChange={(e) => onChange('motherName', e.target.value)}
            placeholder="Enter mother's full name"
            className={inputBase(Boolean(errors.motherName))}
          />
          {err('motherName')}
        </div>

        <div>
          <label htmlFor="ep-idType" className={labelCls}>
            Identification Type <span className="text-rose-600">*</span>
          </label>
          <select
            id="ep-idType"
            value={data.idType}
            onChange={(e) => onChange('idType', e.target.value as ExamApplicationFormData['idType'])}
            className={inputBase(Boolean(errors.idType))}
          >
            <option value="">Select ID type</option>
            <option value="Aadhaar Card">Aadhaar Card</option>
            <option value="PAN Card">PAN Card</option>
            <option value="Passport">Passport</option>
            <option value="Voter ID">Voter ID</option>
            <option value="Driving License">Driving License</option>
            <option value="School / College ID">School / College ID</option>
          </select>
          {err('idType')}
        </div>

        <div>
          <label htmlFor="ep-idNumber" className={labelCls}>
            Identification Number <span className="text-rose-600">*</span>
          </label>
          <input
            id="ep-idNumber"
            type="text"
            maxLength={32}
            value={data.idNumber}
            onChange={(e) => onChange('idNumber', e.target.value.toUpperCase())}
            placeholder="Enter ID number"
            className={`${inputBase(Boolean(errors.idNumber))} font-mono uppercase`}
          />
          {err('idNumber')}
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[#5126A5]/20 bg-[#351078]/[0.04] px-4 py-3 text-xs text-[#201A3B]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#5126A5]" />
        <span>
          Ensure all personal details match your official government ID and Class 10th certificate. These details will be printed directly on your <strong>Admit Card</strong> and <strong>Scorecard</strong>.
        </span>
      </div>
    </div>
  );
};

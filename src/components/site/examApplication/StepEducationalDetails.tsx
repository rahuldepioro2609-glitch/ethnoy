import React from 'react';
import { AlertCircle, BookOpen, GraduationCap } from 'lucide-react';
import type { ExamApplicationFormData, FieldErrors } from './types';

interface StepEducationalDetailsProps {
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

export const StepEducationalDetails: React.FC<StepEducationalDetailsProps> = ({ data, errors, onChange }) => {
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
          <GraduationCap className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-[#201A3B]">Educational Details</h2>
          <p className="text-xs font-medium text-slate-500">
            Provide your academic qualification details according to the examination eligibility criteria.
          </p>
        </div>
      </div>

      {/* Card 1: 10th / Secondary Details */}
      <div className="rounded-2xl border border-[#E4E1EF] bg-[#F7F8FC]/60 p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#351078]" />
            <h3 className="text-sm font-extrabold text-[#201A3B]">10th / Secondary Details</h3>
          </div>
          <span className="rounded-full bg-[#351078]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#351078]">
            Mandatory
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="ed-10-board" className={labelCls}>
              Board Name <span className="text-rose-600">*</span>
            </label>
            <input
              id="ed-10-board"
              type="text"
              maxLength={120}
              value={data.tenthBoard}
              onChange={(e) => onChange('tenthBoard', e.target.value)}
              placeholder="e.g., CBSE, ICSE, MPBSE, UP Board"
              className={inputBase(Boolean(errors.tenthBoard))}
            />
            {err('tenthBoard')}
          </div>

          <div>
            <label htmlFor="ed-10-roll" className={labelCls}>
              Roll Number <span className="text-rose-600">*</span>
            </label>
            <input
              id="ed-10-roll"
              type="text"
              maxLength={40}
              value={data.tenthRollNumber}
              onChange={(e) => onChange('tenthRollNumber', e.target.value.toUpperCase())}
              placeholder="Enter 10th roll number"
              className={`${inputBase(Boolean(errors.tenthRollNumber))} font-mono`}
            />
            {err('tenthRollNumber')}
          </div>

          <div>
            <label htmlFor="ed-10-year" className={labelCls}>
              Passing Year <span className="text-rose-600">*</span>
            </label>
            <input
              id="ed-10-year"
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={data.tenthPassingYear}
              onChange={(e) => onChange('tenthPassingYear', e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="e.g., 2021"
              className={inputBase(Boolean(errors.tenthPassingYear))}
            />
            {err('tenthPassingYear')}
          </div>

          <div>
            <label htmlFor="ed-10-pct" className={labelCls}>
              Percentage / CGPA <span className="text-rose-600">*</span>
            </label>
            <input
              id="ed-10-pct"
              type="text"
              maxLength={20}
              value={data.tenthPercentage}
              onChange={(e) => onChange('tenthPercentage', e.target.value)}
              placeholder="e.g., 85.40% or 9.0 CGPA"
              className={inputBase(Boolean(errors.tenthPercentage))}
            />
            {err('tenthPercentage')}
          </div>
        </div>
      </div>

      {/* Card 2: 12th / Higher Secondary Details */}
      <div className="rounded-2xl border border-[#E4E1EF] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#5126A5]" />
            <h3 className="text-sm font-extrabold text-[#201A3B]">12th / Higher Secondary Details</h3>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#351078]">
            <input
              type="checkbox"
              checked={data.hasTwelfth}
              onChange={(e) => onChange('hasTwelfth', e.target.checked)}
              className="h-4 w-4 rounded accent-[#351078]"
            />
            Include 12th Qualification
          </label>
        </div>

        {data.hasTwelfth && (
          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#E4E1EF] pt-4 md:grid-cols-2">
            <div>
              <label htmlFor="ed-12-board" className={labelCls}>
                Board Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="ed-12-board"
                type="text"
                maxLength={120}
                value={data.twelfthBoard}
                onChange={(e) => onChange('twelfthBoard', e.target.value)}
                placeholder="e.g., CBSE, State Board"
                className={inputBase(Boolean(errors.twelfthBoard))}
              />
              {err('twelfthBoard')}
            </div>

            <div>
              <label htmlFor="ed-12-stream" className={labelCls}>
                Stream <span className="text-rose-600">*</span>
              </label>
              <select
                id="ed-12-stream"
                value={data.twelfthStream}
                onChange={(e) => onChange('twelfthStream', e.target.value)}
                className={inputBase(false)}
              >
                <option value="Science (PCM)">Science (PCM)</option>
                <option value="Science (PCB)">Science (PCB)</option>
                <option value="Commerce">Commerce</option>
                <option value="Arts / Humanities">Arts / Humanities</option>
                <option value="Vocational / Diploma">Vocational / Diploma</option>
              </select>
            </div>

            <div>
              <label htmlFor="ed-12-roll" className={labelCls}>
                Roll Number <span className="text-rose-600">*</span>
              </label>
              <input
                id="ed-12-roll"
                type="text"
                maxLength={40}
                value={data.twelfthRollNumber}
                onChange={(e) => onChange('twelfthRollNumber', e.target.value.toUpperCase())}
                placeholder="Enter 12th roll number"
                className={`${inputBase(Boolean(errors.twelfthRollNumber))} font-mono`}
              />
              {err('twelfthRollNumber')}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ed-12-year" className={labelCls}>
                  Passing Year <span className="text-rose-600">*</span>
                </label>
                <input
                  id="ed-12-year"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={data.twelfthPassingYear}
                  onChange={(e) => onChange('twelfthPassingYear', e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="2023"
                  className={inputBase(Boolean(errors.twelfthPassingYear))}
                />
                {err('twelfthPassingYear')}
              </div>

              <div>
                <label htmlFor="ed-12-pct" className={labelCls}>
                  % / CGPA <span className="text-rose-600">*</span>
                </label>
                <input
                  id="ed-12-pct"
                  type="text"
                  maxLength={20}
                  value={data.twelfthPercentage}
                  onChange={(e) => onChange('twelfthPercentage', e.target.value)}
                  placeholder="88.5%"
                  className={inputBase(Boolean(errors.twelfthPercentage))}
                />
                {err('twelfthPercentage')}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Card 3: Graduation Details (if applicable) */}
      <div className="rounded-2xl border border-[#E4E1EF] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-[#15945B]" />
            <h3 className="text-sm font-extrabold text-[#201A3B]">Graduation Details (if applicable)</h3>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#351078]">
            <input
              type="checkbox"
              checked={data.hasGraduation}
              onChange={(e) => onChange('hasGraduation', e.target.checked)}
              className="h-4 w-4 rounded accent-[#351078]"
            />
            Include Graduation Details
          </label>
        </div>

        {data.hasGraduation && (
          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#E4E1EF] pt-4 md:grid-cols-2">
            <div>
              <label htmlFor="ed-grad-deg" className={labelCls}>
                Degree <span className="text-rose-600">*</span>
              </label>
              <input
                id="ed-grad-deg"
                type="text"
                maxLength={100}
                value={data.graduationDegree}
                onChange={(e) => onChange('graduationDegree', e.target.value)}
                placeholder="e.g., B.Sc, B.Tech, B.A., B.Com"
                className={inputBase(Boolean(errors.graduationDegree))}
              />
              {err('graduationDegree')}
            </div>

            <div>
              <label htmlFor="ed-grad-uni" className={labelCls}>
                University / Organisation <span className="text-rose-600">*</span>
              </label>
              <input
                id="ed-grad-uni"
                type="text"
                maxLength={140}
                value={data.graduationUniversity}
                onChange={(e) => onChange('graduationUniversity', e.target.value)}
                placeholder="e.g., DAVV Indore, Ranchi University"
                className={inputBase(Boolean(errors.graduationUniversity))}
              />
              {err('graduationUniversity')}
            </div>

            <div>
              <label htmlFor="ed-grad-year" className={labelCls}>
                Passing Year <span className="text-rose-600">*</span>
              </label>
              <input
                id="ed-grad-year"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={data.graduationPassingYear}
                onChange={(e) => onChange('graduationPassingYear', e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="e.g., 2026"
                className={inputBase(Boolean(errors.graduationPassingYear))}
              />
              {err('graduationPassingYear')}
            </div>

            <div>
              <label htmlFor="ed-grad-pct" className={labelCls}>
                Percentage / CGPA <span className="text-rose-600">*</span>
              </label>
              <input
                id="ed-grad-pct"
                type="text"
                maxLength={20}
                value={data.graduationPercentage}
                onChange={(e) => onChange('graduationPercentage', e.target.value)}
                placeholder="e.g., 74.20% or 7.8 CGPA"
                className={inputBase(Boolean(errors.graduationPercentage))}
              />
              {err('graduationPercentage')}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

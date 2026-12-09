import React from 'react';
import { AlertCircle, CheckCircle2, Mail, MapPin, Phone } from 'lucide-react';
import { INDIAN_STATES_LIST, type ExamApplicationFormData, type FieldErrors } from './types';

interface StepContactDetailsProps {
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

export const StepContactDetails: React.FC<StepContactDetailsProps> = ({ data, errors, onChange }) => {
  const isPhoneValid = /^\d{10}$/.test(data.phone.replace(/\D/g, ''));
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim());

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
          <Phone className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-[#201A3B]">Contact Details</h2>
          <p className="text-xs font-medium text-slate-500">
            Your application confirmation PDF, admit card alerts, and OTR auto-linking use this mobile number and email address.
          </p>
        </div>
      </div>

      {/* Primary Contact Verification Row */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="cd-phone" className="text-xs font-bold text-[#201A3B]">
              Mobile Number <span className="text-rose-600">*</span>
            </label>
            {isPhoneValid ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#15945B]/10 px-2 py-0.5 text-[10px] font-bold text-[#15945B]">
                <CheckCircle2 className="h-3 w-3" /> Valid 10-Digit Mobile
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-slate-400">SMS &amp; OTR Link</span>
            )}
          </div>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
              +91
            </span>
            <input
              id="cd-phone"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={data.phone}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                onChange('phone', digits);
                onChange('mobileVerified', digits.length === 10);
              }}
              placeholder="10-digit mobile number"
              className={`${inputBase(Boolean(errors.phone))} pl-12 pr-9 font-mono`}
            />
            {isPhoneValid && (
              <CheckCircle2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#15945B]" />
            )}
          </div>
          {err('phone')}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="cd-email" className="text-xs font-bold text-[#201A3B]">
              Email Address <span className="text-rose-600">*</span>
            </label>
            {isEmailValid ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#15945B]/10 px-2 py-0.5 text-[10px] font-bold text-[#15945B]">
                <CheckCircle2 className="h-3 w-3" /> Format Verified
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-slate-400">PDF Receipt Sent Here</span>
            )}
          </div>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="cd-email"
              type="email"
              maxLength={254}
              value={data.email}
              onChange={(e) => {
                const val = e.target.value;
                onChange('email', val);
                onChange('emailVerified', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim()));
              }}
              placeholder="name@example.com"
              className={`${inputBase(Boolean(errors.email))} pl-10 pr-9`}
            />
            {isEmailValid && (
              <CheckCircle2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#15945B]" />
            )}
          </div>
          {err('email')}
        </div>
      </div>

      {/* Location Details */}
      <div className="rounded-2xl border border-[#E4E1EF] bg-[#F7F8FC]/60 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-[#351078]" />
          <h3 className="text-sm font-extrabold text-[#201A3B]">Residential Address Details</h3>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="cd-state" className={labelCls}>
              State / UT <span className="text-rose-600">*</span>
            </label>
            <select
              id="cd-state"
              value={data.state}
              onChange={(e) => onChange('state', e.target.value)}
              className={inputBase(Boolean(errors.state))}
            >
              <option value="">Select state</option>
              {INDIAN_STATES_LIST.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
            {err('state')}
          </div>

          <div>
            <label htmlFor="cd-district" className={labelCls}>
              District <span className="text-rose-600">*</span>
            </label>
            <input
              id="cd-district"
              type="text"
              maxLength={80}
              value={data.district}
              onChange={(e) => onChange('district', e.target.value)}
              placeholder="Enter district"
              className={inputBase(Boolean(errors.district))}
            />
            {err('district')}
          </div>

          <div>
            <label htmlFor="cd-city" className={labelCls}>
              City / Town / Village <span className="text-rose-600">*</span>
            </label>
            <input
              id="cd-city"
              type="text"
              maxLength={80}
              value={data.city}
              onChange={(e) => onChange('city', e.target.value)}
              placeholder="Enter city or town"
              className={inputBase(Boolean(errors.city))}
            />
            {err('city')}
          </div>

          <div>
            <label htmlFor="cd-pin" className={labelCls}>
              PIN Code <span className="text-rose-600">*</span>
            </label>
            <input
              id="cd-pin"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={data.pinCode}
              onChange={(e) => onChange('pinCode', e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit PIN code"
              className={`${inputBase(Boolean(errors.pinCode))} font-mono`}
            />
            {err('pinCode')}
          </div>
        </div>

        <div>
          <label htmlFor="cd-perm-addr" className={labelCls}>
            Permanent Address <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="cd-perm-addr"
            rows={2}
            maxLength={300}
            value={data.permanentAddress}
            onChange={(e) => {
              onChange('permanentAddress', e.target.value);
              if (data.sameAsPermanent) onChange('correspondenceAddress', e.target.value);
            }}
            placeholder="House / Flat No., Street, Locality, Landmark"
            className={inputBase(Boolean(errors.permanentAddress))}
          />
          {err('permanentAddress')}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#351078]">
          <input
            type="checkbox"
            checked={data.sameAsPermanent}
            onChange={(e) => {
              onChange('sameAsPermanent', e.target.checked);
              if (e.target.checked) onChange('correspondenceAddress', data.permanentAddress);
            }}
            className="h-4 w-4 rounded accent-[#15945B]"
          />
          Correspondence Address is the same as Permanent Address
        </label>

        {!data.sameAsPermanent && (
          <div>
            <label htmlFor="cd-corr-addr" className={labelCls}>
              Correspondence Address <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="cd-corr-addr"
              rows={2}
              maxLength={300}
              value={data.correspondenceAddress}
              onChange={(e) => onChange('correspondenceAddress', e.target.value)}
              placeholder="Enter correspondence address"
              className={inputBase(Boolean(errors.correspondenceAddress))}
            />
            {err('correspondenceAddress')}
          </div>
        )}
      </div>
    </div>
  );
};

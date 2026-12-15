import React from 'react';

export function GovOfIndiaEmblem({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <circle cx="18" cy="18" r="16" fill="#F1F5F9" stroke="#102B55" strokeWidth="1.5" />
      <path
        d="M18 7c-2.5 0-4.2 1.8-4.2 4.2 0 1.4.6 2.6 1.5 3.4l-.8 5.4h7l-.8-5.4c.9-.8 1.5-2 1.5-3.4C22.2 8.8 20.5 7 18 7z"
        fill="#102B55"
      />
      <rect x="12" y="21" width="12" height="2.2" rx="1" fill="#FF8A00" />
      <circle cx="18" cy="26.5" r="2.4" fill="none" stroke="#087A35" strokeWidth="1.4" />
    </svg>
  );
}

export function NitiAayogEmblem({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <circle cx="18" cy="18" r="16" fill="#FFFBEB" stroke="#D97706" strokeWidth="1.5" />
      <circle cx="18" cy="14" r="5" fill="none" stroke="#D97706" strokeWidth="1.8" />
      <circle cx="18" cy="14" r="1.8" fill="#B45309" />
      <path
        d="M10 24c2.4-2.8 5.1-4 8-4s5.6 1.2 8 4"
        fill="none"
        stroke="#087A35"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MsmeEmblem({ className = 'h-7 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 42 36" className={className} aria-hidden="true">
      <rect x="2" y="5" width="38" height="26" rx="6" fill="#EEF2FF" stroke="#1E3A8A" strokeWidth="1.5" />
      <text
        x="21"
        y="19"
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="900"
        fill="#1E3A8A"
        fontFamily="sans-serif"
      >
        MSME
      </text>
      <rect x="8" y="23" width="26" height="2.5" rx="1.2" fill="#FF8A00" />
    </svg>
  );
}

export function NitiDarpanEmblem({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <circle cx="18" cy="18" r="15.5" fill="#EA580C" />
      <circle cx="18" cy="18" r="12.5" fill="none" stroke="#FFEDD5" strokeWidth="1.2" />
      <text
        x="18"
        y="23"
        textAnchor="middle"
        fontSize="14"
        fontWeight="900"
        fill="#FFFFFF"
        fontFamily="sans-serif"
      >
        N
      </text>
    </svg>
  );
}

export const NgoOfficialEmblems: React.FC<{
  variant: 'idcard' | 'certificate-left' | 'certificate-right';
}> = ({ variant }) => {
  if (variant === 'idcard') {
    return (
      <div className="mt-2 grid grid-cols-4 gap-1 rounded-lg border border-slate-200/90 bg-slate-50/90 px-1.5 py-1.5">
        <div className="flex flex-col items-center justify-center text-center">
          <GovOfIndiaEmblem className="h-5 w-5" />
          <span className="mt-0.5 text-[7px] font-extrabold leading-tight text-slate-700">
            Govt. of India
          </span>
        </div>
        <div className="flex flex-col items-center justify-center border-l border-slate-200/80 pl-1 text-center">
          <NitiAayogEmblem className="h-5 w-5" />
          <span className="mt-0.5 text-[7px] font-extrabold leading-tight text-slate-700">
            NITI Aayog
          </span>
        </div>
        <div className="flex flex-col items-center justify-center border-l border-slate-200/80 pl-1 text-center">
          <MsmeEmblem className="h-5 w-6" />
          <span className="mt-0.5 text-[7px] font-extrabold leading-tight text-slate-700">
            MSME
          </span>
        </div>
        <div className="flex flex-col items-center justify-center border-l border-slate-200/80 pl-1 text-center">
          <NitiDarpanEmblem className="h-5 w-5" />
          <span className="mt-0.5 text-[7px] font-extrabold leading-tight text-slate-700">
            NITI DARPAN
          </span>
        </div>
      </div>
    );
  }

  if (variant === 'certificate-left') {
    return (
      <div className="flex items-center gap-2 text-left">
        <GovOfIndiaEmblem className="h-9 w-9 shrink-0" />
        <div className="leading-tight">
          <div className="text-[11px] font-extrabold text-slate-900">भारत सरकार</div>
          <div className="text-[10px] font-extrabold text-slate-800">Government of India</div>
          <div className="text-[8.5px] font-bold text-slate-500">Ministry of Corporate Affairs</div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <div className="flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50/70 px-1.5 py-1">
        <NitiAayogEmblem className="h-5 w-5 shrink-0" />
        <div className="text-left leading-none">
          <div className="text-[8.5px] font-extrabold text-slate-900">NITI Aayog</div>
          <div className="text-[7px] font-semibold text-slate-500">Registered</div>
        </div>
      </div>
      <div className="flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50/70 px-1.5 py-1">
        <MsmeEmblem className="h-5 w-6 shrink-0" />
        <div className="text-left leading-none">
          <div className="text-[8.5px] font-extrabold text-slate-900">MSME</div>
          <div className="text-[7px] font-semibold text-slate-500">Certified</div>
        </div>
      </div>
      <div className="flex items-center gap-1 rounded-md border border-orange-200 bg-orange-50/70 px-1.5 py-1">
        <NitiDarpanEmblem className="h-5 w-5 shrink-0" />
        <div className="text-left leading-none">
          <div className="text-[8.5px] font-extrabold text-slate-900">NITI DARPAN</div>
          <div className="text-[7px] font-semibold text-slate-500">Portal</div>
        </div>
      </div>
    </div>
  );
};

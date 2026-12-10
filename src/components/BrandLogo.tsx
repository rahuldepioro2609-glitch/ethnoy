import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  light?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, light = false }) => (
  <span className="inline-flex items-center gap-2.5">
    <img
      src="/assets/eltnoy-logo.png"
      alt="ELTNOY Technology"
      className={`${compact ? 'h-10 w-12' : 'h-11 w-14'} shrink-0 rounded-md bg-white object-contain`}
    />
    <span className="flex flex-col leading-none">
      <span className={`text-[22px] font-black tracking-[-0.04em] sm:text-[25px] ${light ? 'text-white' : 'text-[#0B224B]'}`}>
        <span className="text-[#0EA5E9]">ELT</span>NOY<sup className="ml-0.5 text-[10px] font-bold text-slate-400">®</sup>
      </span>
      <span className={`mt-1 text-[10px] font-extrabold tracking-[0.06em] sm:text-[11px] ${light ? 'text-sky-200' : 'text-[#1E3A8A]'}`}>
        Technology
      </span>
    </span>
  </span>
);

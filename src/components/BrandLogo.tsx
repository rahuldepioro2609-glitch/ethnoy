import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  light?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, light = false }) => (
  <span className="inline-flex items-center gap-2.5">
    <img
      src="/assets/eltnoy-logo.png"
      alt="ELTNOY Technology Pvt. Ltd."
      className={`${compact ? 'h-9 w-11' : 'h-10 w-12'} shrink-0 rounded-md bg-white object-contain`}
    />
    <span className="flex flex-col leading-none">
      <span
        className={`text-[21px] font-black tracking-[-0.04em] sm:text-[24px] ${
          light ? 'text-white' : 'text-[#1B0F4E]'
        }`}
      >
        <span className={light ? 'text-amber-300' : 'text-[#4F1CC8]'}>ELT</span>NOY
        <sup className="ml-0.5 text-[10px] font-bold text-slate-400">®</sup>
      </span>
      <span
        className={`mt-0.5 text-[10px] font-extrabold tracking-[0.03em] sm:text-[10.5px] ${
          light ? 'text-purple-200' : 'text-[#2D1B69]'
        }`}
      >
        Technology Pvt. Ltd.
      </span>
    </span>
  </span>
);

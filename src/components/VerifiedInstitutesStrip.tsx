import React, { useEffect, useState } from 'react';
import { Building2, ShieldCheck } from 'lucide-react';
import type { HomepageVerifiedInstitute } from '../utils/subscription';

/**
 * Partner With Us — Circular moving organization logos marquee.
 * Displays ONLY non-clickable circular logos moving smoothly (no external/portal links).
 */
export const VerifiedInstitutesStrip: React.FC = () => {
  const [institutes, setInstitutes] = useState<HomepageVerifiedInstitute[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/public/homepage-institutes')
      .then((res) => (res.ok ? res.json() : { institutes: [] }))
      .then((data: { institutes?: HomepageVerifiedInstitute[] }) => {
        if (active && Array.isArray(data.institutes)) {
          setInstitutes(data.institutes);
        }
      })
      .catch(() => {
        // Non-blocking showcase strip
      });
    return () => {
      active = false;
    };
  }, []);

  if (institutes.length === 0) return null;

  // Repeat logos so the circular marquee scrolls seamlessly without gaps
  const marqueeItems =
    institutes.length >= 6
      ? [...institutes, ...institutes]
      : [...institutes, ...institutes, ...institutes, ...institutes];

  return (
    <section
      aria-label="Partner Organizations on ELTNOY Technology"
      className="py-10 bg-gradient-to-b from-[#F0F7FF] to-white border-t border-sky-100"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-6">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100 text-[#0B224B] text-xs font-extrabold mb-2">
            <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
            Partner With Us
          </span>
          <h2 className="text-2xl font-black text-[#0B224B] tracking-tight">
            Trusted Partner Organizations
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            NGOs, schools, coaching institutes, and organizations powered by ELTNOY Technology.
          </p>
        </div>

        {/* Circular Moving Logo Marquee — Logos Only, Zero Links */}
        <div className="relative overflow-hidden rounded-3xl border border-sky-100 bg-white/90 py-6 shadow-sm">
          <div className="ngo-gallery-marquee flex w-max items-center gap-8 px-4">
            {marqueeItems.map((inst, idx) => (
              <div
                key={`${inst.instituteId}-${idx}`}
                className="flex shrink-0 flex-col items-center justify-center select-none"
                title={inst.name}
              >
                <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-full border-4 border-white bg-white p-2 shadow-md ring-2 ring-sky-200 flex items-center justify-center overflow-hidden">
                  {inst.logoUrl ? (
                    <img
                      src={inst.logoUrl}
                      alt={inst.name}
                      loading="lazy"
                      className="h-full w-full rounded-full object-contain"
                    />
                  ) : (
                    <div className="h-full w-full rounded-full bg-gradient-to-br from-[#0B224B] to-[#1D4ED8] text-white flex items-center justify-center font-black text-xl">
                      {inst.name.slice(0, 2).toUpperCase() || <Building2 className="w-7 h-7" />}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

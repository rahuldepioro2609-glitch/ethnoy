import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Building2, ShieldCheck } from 'lucide-react';
import type { HomepageVerifiedInstitute } from '../utils/subscription';

/**
 * Public Homepage bottom scrolling strip displaying verified, active-subscription institutes
 * with their logo and a direct "Go to Portal" link to /i/<username>.
 * Renders nothing when no verified institutes are currently approved for homepage display.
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

  return (
    <section className="py-12 bg-gradient-to-b from-[#FAF8FF] to-white border-t border-purple-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100 text-purple-800 text-xs font-bold mb-2">
              <ShieldCheck className="w-3.5 h-3.5" />
              ELTNOY Verified Institutions
            </span>
            <h2 className="text-2xl font-extrabold text-[#1E1038] tracking-tight">
              Partner Institutes on ELTNOY
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Explore verified institutions conducting examinations, admissions, and recruitment directly through ELTNOY.
            </p>
          </div>
        </div>

        <div className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory">
          {institutes.map((inst) => (
            <div
              key={inst.instituteId}
              className="snap-start shrink-0 w-72 bg-white rounded-2xl border border-purple-100 p-4 shadow-xs hover:shadow-md hover:border-purple-300 transition-all flex flex-col justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                {inst.logoUrl ? (
                  <img
                    src={inst.logoUrl}
                    alt={inst.name}
                    className="w-12 h-12 rounded-xl object-cover border border-purple-100 shrink-0 bg-purple-50"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-600 to-violet-700 text-white flex items-center justify-center shrink-0 font-extrabold text-base">
                    {inst.name.slice(0, 2).toUpperCase() || <Building2 className="w-5 h-5" />}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-[#1E1038] truncate">{inst.name}</div>
                  {inst.tagline && (
                    <div className="text-xs text-slate-500 line-clamp-1 mt-0.5">{inst.tagline}</div>
                  )}
                  <div className="text-[11px] font-semibold text-purple-700 mt-0.5">/i/{inst.slug}</div>
                </div>
              </div>

              <a
                href={inst.portalPath}
                className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-colors"
              >
                Go to Portal
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

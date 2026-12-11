import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Building2, Globe, ShieldCheck } from 'lucide-react';
import type { HomepageVerifiedInstitute } from '../utils/subscription';

const ORG_CATEGORY_BADGE: Record<string, { label: string; badgeClass: string }> = {
  'ET-002': { label: 'NGO Partner', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  'ET-005': { label: 'Academy', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  'ET-003': { label: 'Coaching', badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  'ET-004': { label: 'College', badgeClass: 'bg-violet-50 text-violet-800 border-violet-200' },
  'ET-006': { label: 'University', badgeClass: 'bg-sky-50 text-sky-800 border-sky-200' },
  'ET-007': { label: 'Skill Institute', badgeClass: 'bg-teal-50 text-teal-800 border-teal-200' },
  'ET-008': { label: 'Corporate', badgeClass: 'bg-slate-100 text-slate-800 border-slate-200' },
  'ET-001': { label: 'School', badgeClass: 'bg-blue-50 text-blue-800 border-blue-200' },
};

const TEMPLATE_TO_CODE: Record<string, string> = {
  ngo: 'ET-002',
  academy: 'ET-005',
  coaching: 'ET-003',
  college: 'ET-004',
  university: 'ET-006',
  skill: 'ET-007',
  corporate: 'ET-008',
  school: 'ET-001',
};

function resolvePartnerBadge(inst: HomepageVerifiedInstitute): { label: string; badgeClass: string } {
  const code = (inst.organizationTypeCode || '').trim().toUpperCase();
  if (code && ORG_CATEGORY_BADGE[code]) return ORG_CATEGORY_BADGE[code];
  const tpl = (inst.siteTemplate || '').trim().toLowerCase();
  const mapped = TEMPLATE_TO_CODE[tpl];
  if (mapped && ORG_CATEGORY_BADGE[mapped]) return ORG_CATEGORY_BADGE[mapped];
  return { label: 'Verified Partner', badgeClass: 'bg-sky-50 text-[#0B224B] border-sky-200' };
}

/**
 * Partner With Us — Live Partner Organizations Showcase.
 * Displays verified partner organizations (including live NGO & Academy websites)
 * with direct links to their live ELTNOY portal (/i/<slug>).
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
    <section
      aria-label="Partner Organizations on ELTNOY Technology"
      className="py-12 bg-gradient-to-b from-[#F0F7FF] to-white border-t border-sky-100"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-8">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100 text-[#0B224B] text-xs font-extrabold mb-2">
            <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
            Partner With Us · Live Websites
          </span>
          <h2 className="text-2xl sm:text-3xl font-black text-[#0B224B] tracking-tight">
            Trusted Partner Organizations
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1.5 max-w-2xl mx-auto">
            Explore live NGOs, academies, schools, and partner websites powered by ELTNOY Technology.
          </p>
        </div>

        <div className="flex flex-wrap items-stretch justify-center gap-5">
          {institutes.map((inst) => {
            const badge = resolvePartnerBadge(inst);
            return (
              <a
                key={inst.instituteId}
                href={inst.portalPath}
                className="group w-full sm:w-[340px] rounded-2xl border border-sky-100 bg-white p-5 shadow-sm hover:shadow-lg hover:border-sky-300 transition-all flex flex-col justify-between gap-4 text-left"
              >
                <div className="flex items-start gap-4">
                  <div className="h-16 w-16 shrink-0 rounded-2xl border-2 border-sky-100 bg-slate-50 p-1.5 shadow-sm flex items-center justify-center overflow-hidden">
                    {inst.logoUrl ? (
                      <img
                        src={inst.logoUrl}
                        alt={inst.name}
                        loading="lazy"
                        className="h-full w-full rounded-xl object-contain"
                      />
                    ) : (
                      <div className="h-full w-full rounded-xl bg-gradient-to-br from-[#0B224B] to-[#1D4ED8] text-white flex items-center justify-center font-black text-lg">
                        {inst.name.slice(0, 2).toUpperCase() || <Building2 className="w-6 h-6" />}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${badge.badgeClass}`}
                      >
                        {badge.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Live
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-[#0B224B] group-hover:text-[#1D4ED8] transition-colors line-clamp-2">
                      {inst.name}
                    </h3>
                    {inst.tagline ? (
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">{inst.tagline}</p>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 truncate">
                    <Globe className="w-3.5 h-3.5 shrink-0 text-sky-600" />
                    <span className="truncate">{inst.portalPath}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1D4ED8] group-hover:translate-x-0.5 transition-transform shrink-0">
                    Visit Website
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Globe,
  Handshake,
  Search,
  X,
} from 'lucide-react';
import type { HomepageVerifiedInstitute } from '../utils/subscription';

const ORG_CATEGORY_BADGE: Record<string, { label: string; badgeClass: string }> = {
  'ET-002': { label: 'NGO Partner', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  'ET-005': { label: 'Academy', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  'ET-003': { label: 'Hospital', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200' },
  'ET-004': { label: 'College', badgeClass: 'bg-violet-50 text-violet-800 border-violet-200' },
  'ET-006': { label: 'Industry', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  'ET-007': { label: 'Government', badgeClass: 'bg-teal-50 text-teal-800 border-teal-200' },
  'ET-008': { label: 'PSU', badgeClass: 'bg-slate-100 text-slate-800 border-slate-200' },
  'ET-001': { label: 'School', badgeClass: 'bg-blue-50 text-blue-800 border-blue-200' },
};

const TEMPLATE_TO_CODE: Record<string, string> = {
  ngo: 'ET-002',
  academy: 'ET-005',
  hospital: 'ET-003',
  coaching: 'ET-005',
  college: 'ET-004',
  industry: 'ET-006',
  university: 'ET-006',
  government: 'ET-007',
  govt: 'ET-007',
  skill: 'ET-007',
  psu: 'ET-008',
  corporate: 'ET-008',
  school: 'ET-001',
};

function resolvePartnerBadge(inst: HomepageVerifiedInstitute): { label: string; badgeClass: string } {
  const code = (inst.organizationTypeCode || '').trim().toUpperCase();
  if (code && ORG_CATEGORY_BADGE[code]) return ORG_CATEGORY_BADGE[code];
  const tpl = (inst.siteTemplate || '').trim().toLowerCase();
  const mapped = TEMPLATE_TO_CODE[tpl];
  if (mapped && ORG_CATEGORY_BADGE[mapped]) return ORG_CATEGORY_BADGE[mapped];
  return { label: 'Verified Partner', badgeClass: 'bg-purple-50 text-[#231059] border-purple-200' };
}

/**
 * Trusted by Our Partners — Mockup-aligned purple curved banner + gold-bordered partner pill strip,
 * backed by live verified organizations from /api/public/homepage-institutes.
 */
export const VerifiedInstitutesStrip: React.FC = () => {
  const [institutes, setInstitutes] = useState<HomepageVerifiedInstitute[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showDirectory, setShowDirectory] = useState(false);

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

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const inst of institutes) {
      const label = resolvePartnerBadge(inst).label;
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return [...map.entries()];
  }, [institutes]);

  const filteredInstitutes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return institutes.filter((inst) => {
      const badge = resolvePartnerBadge(inst);
      if (selectedCategory !== 'ALL' && badge.label !== selectedCategory) return false;
      if (!q) return true;
      return (
        inst.name.toLowerCase().includes(q)
        || (inst.tagline || '').toLowerCase().includes(q)
        || inst.portalPath.toLowerCase().includes(q)
        || badge.label.toLowerCase().includes(q)
      );
    });
  }, [institutes, selectedCategory, searchQuery]);

  if (institutes.length === 0) return null;

  return (
    <section
      id="eltnoy-partners"
      aria-label="Trusted Partner Organizations on ELTNOY Technology"
      className="scroll-mt-24 border-t border-purple-100 bg-gradient-to-b from-[#F5F1FF] to-white py-6"
    >
      {/* Featured Mockup Strip: Curved Royal Purple Banner + Gold-Bordered Partner Pill Tray */}
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-stretch gap-4 lg:flex-row lg:items-center">
          {/* Left Curved Purple Banner */}
          <div className="flex shrink-0 items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#341282] via-[#531DB3] to-[#6D28D9] px-6 py-4 text-white shadow-md lg:rounded-r-full lg:rounded-l-2xl lg:pr-8">
            <div className="leading-tight">
              <p className="text-base font-black tracking-tight sm:text-lg">Trusted by</p>
              <p className="text-base font-black tracking-tight text-amber-300 sm:text-lg">Our Partners</p>
            </div>
            <ArrowRight className="h-5 w-5 text-white/90 shrink-0" aria-hidden="true" />
          </div>

          {/* Right Gold/Purple-Bordered White Pill Container */}
          <div className="flex flex-1 flex-wrap items-center gap-2.5 rounded-2xl border border-amber-200/90 bg-white p-2.5 shadow-[0_8px_28px_rgba(59,25,153,0.08)]">
            {institutes.slice(0, 5).map((inst) => {
              const badge = resolvePartnerBadge(inst);
              return (
                <a
                  key={inst.instituteId}
                  href={inst.portalPath}
                  className="group flex min-w-[200px] flex-1 items-center gap-3 rounded-xl border border-purple-100/90 bg-[#FCF9FF] px-3.5 py-2.5 transition hover:border-purple-300 hover:bg-white hover:shadow-sm"
                >
                  <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-purple-100 bg-white p-1 shadow-2xs">
                    {inst.logoUrl ? (
                      <img
                        src={inst.logoUrl}
                        alt={inst.name}
                        loading="lazy"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="grid h-full w-full place-items-center rounded-lg bg-gradient-to-br from-[#341282] to-[#6D28D9] text-xs font-black text-white">
                        {inst.name.slice(0, 2).toUpperCase() || <Building2 className="h-4 w-4" />}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-black text-[#1B0C47] group-hover:text-[#5B21B6]">
                      {inst.name}
                    </p>
                    <p className="truncate text-[11px] font-semibold text-slate-500">
                      {inst.tagline || badge.label}
                    </p>
                  </div>
                </a>
              );
            })}

            {/* More Partners Toggle Pill */}
            <button
              type="button"
              onClick={() => setShowDirectory((prev) => !prev)}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-purple-200 bg-gradient-to-r from-[#FAF8FF] to-[#F2ECFF] px-4 py-3 text-xs font-extrabold text-[#231059] shadow-2xs transition hover:border-purple-400 hover:bg-purple-100/60 cursor-pointer"
            >
              <Handshake className="h-4 w-4 text-[#5B21B6]" />
              <span>{showDirectory ? 'Hide Directory' : 'More Partners'}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#5B21B6]" />
            </button>
          </div>
        </div>

        {/* Expandable Full Searchable Partner Directory */}
        {showDirectory && (
          <div className="mt-6 rounded-3xl border border-purple-100 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex flex-col items-center justify-between gap-3 sm:flex-row">
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('ALL')}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                    selectedCategory === 'ALL'
                      ? 'border-[#5B21B6] bg-[#5B21B6] text-white shadow-xs'
                      : 'border-purple-200 bg-white text-slate-700 hover:bg-purple-50'
                  }`}
                >
                  All ({institutes.length})
                </button>
                {categoryCounts.map(([label, count]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setSelectedCategory(label)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                      selectedCategory === label
                        ? 'border-[#5B21B6] bg-[#5B21B6] text-white shadow-xs'
                        : 'border-purple-200 bg-white text-slate-700 hover:bg-purple-50'
                    }`}
                  >
                    {label} ({count})
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search partner name..."
                  aria-label="Search partner organizations"
                  className="w-full rounded-full border border-purple-200 bg-white py-1.5 pl-8 pr-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-100"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {filteredInstitutes.length === 0 ? (
              <div className="mx-auto max-w-md rounded-2xl border border-dashed border-purple-200 bg-purple-50/30 p-6 text-center">
                <p className="text-sm font-bold text-slate-700">No partner website matches your filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('ALL');
                    setSearchQuery('');
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#5B21B6] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4C1D95] transition"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredInstitutes.map((inst) => {
                  const badge = resolvePartnerBadge(inst);
                  return (
                    <a
                      key={inst.instituteId}
                      href={inst.portalPath}
                      className="group flex flex-col justify-between gap-4 rounded-2xl border border-purple-100 bg-[#FAF8FF] p-4 text-left transition hover:border-purple-300 hover:bg-white hover:shadow-md"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-purple-100 bg-white p-1.5 shadow-xs">
                          {inst.logoUrl ? (
                            <img
                              src={inst.logoUrl}
                              alt={inst.name}
                              loading="lazy"
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center rounded-lg bg-gradient-to-br from-[#341282] to-[#6D28D9] text-sm font-black text-white">
                              {inst.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${badge.badgeClass}`}
                            >
                              {badge.label}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              Live
                            </span>
                          </div>
                          <h3 className="line-clamp-2 text-sm font-extrabold text-[#160B3B] group-hover:text-[#5B21B6]">
                            {inst.name}
                          </h3>
                          {inst.tagline ? (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-600">{inst.tagline}</p>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t border-purple-100 pt-2.5">
                        <span className="inline-flex items-center gap-1.5 truncate text-xs font-medium text-slate-500">
                          <Globe className="h-3.5 w-3.5 shrink-0 text-purple-600" />
                          <span className="truncate">{inst.portalPath}</span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-extrabold text-[#5B21B6] group-hover:translate-x-0.5 transition-transform">
                          Visit Website
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Globe, MapPin, Search } from 'lucide-react';
import {
  EXAM_CENTRE_CATALOG,
  PAPER_LANGUAGES,
  type ExamApplicationFormData,
  type ExamCentreOption,
  type FieldErrors,
} from './types';

interface StepExamCentreProps {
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

export const StepExamCentre: React.FC<StepExamCentreProps> = ({ data, errors, onChange }) => {
  const [searchQuery, setSearchQuery] = useState('');

  const availableStates = useMemo(
    () => Array.from(new Set(EXAM_CENTRE_CATALOG.map((c) => c.state))).sort(),
    [],
  );

  const availableDistricts = useMemo(() => {
    const filtered = data.centreStateFilter
      ? EXAM_CENTRE_CATALOG.filter((c) => c.state === data.centreStateFilter)
      : EXAM_CENTRE_CATALOG;
    return Array.from(new Set(filtered.map((c) => c.district))).sort();
  }, [data.centreStateFilter]);

  const filteredCentres = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EXAM_CENTRE_CATALOG.filter((c) => {
      if (data.centreStateFilter && c.state !== data.centreStateFilter) return false;
      if (data.centreDistrictFilter && c.district !== data.centreDistrictFilter) return false;
      if (q) {
        return (
          c.name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data.centreStateFilter, data.centreDistrictFilter, searchQuery]);

  const primaryCentre = useMemo(
    () =>
      EXAM_CENTRE_CATALOG.find((c) => c.code === data.firstCentreCode) ??
      EXAM_CENTRE_CATALOG.find((c) => c.city === data.firstCityPreference) ??
      EXAM_CENTRE_CATALOG[0],
    [data.firstCentreCode, data.firstCityPreference],
  );

  const secondaryCentre = useMemo(
    () =>
      EXAM_CENTRE_CATALOG.find((c) => c.code === data.secondCentreCode) ??
      EXAM_CENTRE_CATALOG.find((c) => c.city === data.secondCityPreference) ??
      EXAM_CENTRE_CATALOG[2],
    [data.secondCentreCode, data.secondCityPreference],
  );

  const selectCentre = (centre: ExamCentreOption, slot: 1 | 2) => {
    if (slot === 1) {
      onChange('firstCentreCode', centre.code);
      onChange('firstCityPreference', centre.city);
    } else {
      onChange('secondCentreCode', centre.code);
      onChange('secondCityPreference', centre.city);
    }
  };

  const mapEmbedUrl = useMemo(() => {
    const { lat, lng } = primaryCentre;
    const d = 0.04;
    return `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d},${lng + d},${lat + d}&layer=mapnik&marker=${lat},${lng}`;
  }, [primaryCentre]);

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
          <MapPin className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-[#201A3B]">Exam Centre Selection</h2>
          <p className="text-xs font-medium text-slate-500">
            Filter by state or district, search centres, and choose your 1st &amp; 2nd exam centre preferences along with your question paper medium.
          </p>
        </div>
      </div>

      {/* Filters & Language Row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div>
          <label htmlFor="ec-state" className={labelCls}>
            State
          </label>
          <select
            id="ec-state"
            value={data.centreStateFilter}
            onChange={(e) => {
              onChange('centreStateFilter', e.target.value);
              onChange('centreDistrictFilter', '');
            }}
            className={inputBase(false)}
          >
            <option value="">All States</option>
            {availableStates.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ec-district" className={labelCls}>
            District
          </label>
          <select
            id="ec-district"
            value={data.centreDistrictFilter}
            onChange={(e) => onChange('centreDistrictFilter', e.target.value)}
            className={inputBase(false)}
          >
            <option value="">All Districts</option>
            {availableDistricts.map((dist) => (
              <option key={dist} value={dist}>{dist}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ec-search" className={labelCls}>
            Search Exam Centre
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="ec-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="City, centre name or code"
              className={`${inputBase(false)} pl-9`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="ec-lang" className={labelCls}>
            <span className="inline-flex items-center gap-1">
              <Globe className="h-3.5 w-3.5 text-[#5126A5]" /> Paper Medium <span className="text-rose-600">*</span>
            </span>
          </label>
          <select
            id="ec-lang"
            value={data.languageMedium}
            onChange={(e) => onChange('languageMedium', e.target.value)}
            className={inputBase(Boolean(errors.languageMedium))}
          >
            {PAPER_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>{lang}</option>
            ))}
          </select>
          {err('languageMedium')}
        </div>
      </div>

      {/* Selected Preferences Summary + Map Preview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_1fr]">
        <div className="overflow-hidden rounded-2xl border border-[#E4E1EF] bg-white">
          <iframe
            title={`Map preview for ${primaryCentre.name}`}
            src={mapEmbedUrl}
            className="h-52 w-full border-0"
            loading="lazy"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E1EF] bg-[#F7F8FC] px-4 py-2.5 text-xs">
            <span className="font-bold text-[#201A3B]">
              1st Choice Map Preview: <span className="text-[#351078]">{primaryCentre.city}</span>
            </span>
            <span className="font-mono text-[11px] font-bold text-[#15945B]">{primaryCentre.code}</span>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E4E1EF] bg-[#F7F8FC]/70 p-4">
          <div className="space-y-3">
            <div className="rounded-xl border border-[#15945B]/35 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#15945B]/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#15945B]">
                  <CheckCircle2 className="h-3 w-3" /> 1st Preference Selected
                </span>
                <span className="font-mono text-[11px] font-bold text-[#5126A5]">{primaryCentre.code}</span>
              </div>
              <p className="mt-1.5 text-sm font-extrabold text-[#201A3B]">{primaryCentre.name}</p>
              <p className="mt-0.5 text-xs text-slate-500">{primaryCentre.address}</p>
            </div>

            <div className="rounded-xl border border-[#5126A5]/25 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#351078]/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#351078]">
                  2nd Preference Selected
                </span>
                <span className="font-mono text-[11px] font-bold text-slate-500">{secondaryCentre.code}</span>
              </div>
              <p className="mt-1.5 text-sm font-extrabold text-[#201A3B]">{secondaryCentre.name}</p>
              <p className="mt-0.5 text-xs text-slate-500">{secondaryCentre.address}</p>
            </div>
          </div>
          {(errors.firstCityPreference || errors.secondCityPreference) && (
            <div className="text-xs font-semibold text-rose-600">
              {errors.firstCityPreference || errors.secondCityPreference}
            </div>
          )}
        </div>
      </div>

      {/* Available Exam Centre Cards */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Available Examination Centres ({filteredCentres.length})
          </h3>
          {(data.centreStateFilter || data.centreDistrictFilter || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                onChange('centreStateFilter', '');
                onChange('centreDistrictFilter', '');
                setSearchQuery('');
              }}
              className="text-xs font-bold text-[#5126A5] hover:underline"
            >
              Show All Centres
            </button>
          )}
        </div>

        {filteredCentres.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E4E1EF] bg-[#F7F8FC] p-8 text-center text-xs text-slate-500">
            No exam centres matched your filter. Try clearing the search or selecting another state.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {filteredCentres.map((centre) => {
              const isFirst = data.firstCentreCode === centre.code;
              const isSecond = data.secondCentreCode === centre.code;
              return (
                <div
                  key={centre.code}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    isFirst
                      ? 'border-[#15945B] bg-[#15945B]/[0.04] shadow-xs'
                      : isSecond
                        ? 'border-[#5126A5] bg-[#351078]/[0.03]'
                        : 'border-[#E4E1EF] bg-white hover:border-[#5126A5]/40'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[11px] font-bold text-[#5126A5]">{centre.code}</span>
                        <h4 className="mt-0.5 text-sm font-extrabold text-[#201A3B]">{centre.name}</h4>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          centre.availability === 'Available'
                            ? 'bg-[#15945B]/10 text-[#15945B]'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {centre.availability}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{centre.address}</p>
                    <p className="mt-1 text-[11px] font-semibold text-slate-600">
                      {centre.city}, {centre.state}
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E4E1EF]/80 pt-3">
                    <button
                      type="button"
                      onClick={() => selectCentre(centre, 1)}
                      className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        isFirst
                          ? 'bg-[#15945B] text-white'
                          : 'border border-[#E4E1EF] bg-white text-[#201A3B] hover:border-[#15945B] hover:text-[#15945B]'
                      }`}
                    >
                      {isFirst ? '✓ 1st Preference' : 'Set as 1st Choice'}
                    </button>
                    <button
                      type="button"
                      onClick={() => selectCentre(centre, 2)}
                      className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        isSecond
                          ? 'bg-[#351078] text-white'
                          : 'border border-[#E4E1EF] bg-white text-[#201A3B] hover:border-[#5126A5] hover:text-[#5126A5]'
                      }`}
                    >
                      {isSecond ? '✓ 2nd Preference' : 'Set as 2nd Choice'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Building2,
  Factory,
  GraduationCap,
  Handshake,
  HeartPulse,
  Hotel,
  UsersRound,
} from 'lucide-react';
import { useLanguage } from '../utils/languageContext';

const partnerTypes = [
  { label: 'Schools', icon: Building2 },
  { label: 'Colleges & Universities', icon: GraduationCap },
  { label: 'Hospitals & Healthcare', icon: HeartPulse },
  { label: 'Hotels & Hospitality', icon: Hotel },
  { label: 'Industries', icon: Factory },
  { label: 'NGOs & Community Groups', icon: Handshake },
  { label: 'Coaching Organisations', icon: BookOpenCheck },
  { label: 'Recruitment Agencies', icon: UsersRound },
];

interface PartnerNetworkSectionProps {
  onRegisterInstitution: () => void;
}

export const PartnerNetworkSection: React.FC<PartnerNetworkSectionProps> = ({ onRegisterInstitution }) => {
  const { t } = useLanguage();
  const trackRef = useRef<HTMLDivElement>(null);

  const scrollTrack = (direction: -1 | 1) => {
    trackRef.current?.scrollBy({ left: direction * 280, behavior: 'smooth' });
  };

  return (
    <section aria-labelledby="partner-network-heading" className="bg-white py-7 sm:py-9">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-2xl border border-purple-200 bg-gradient-to-r from-[#35106D] via-[#5417A5] to-[#35106D] text-white shadow-lg shadow-purple-950/10">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/15"><Handshake className="h-5 w-5" /></span>
              <div>
                <h2 id="partner-network-heading" className="text-sm font-black sm:text-base">{t('Grow opportunities together')}</h2>
                <p className="text-[11px] text-purple-100 sm:text-xs">{t('Organizations across India can join the ELTNOY network')}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => scrollTrack(-1)} aria-label={t('Scroll partner categories left')} className="grid h-8 w-8 place-items-center rounded-full border border-white/30 transition hover:bg-white/15"><ArrowLeft className="h-4 w-4" /></button>
              <button type="button" onClick={() => scrollTrack(1)} aria-label={t('Scroll partner categories right')} className="grid h-8 w-8 place-items-center rounded-full border border-white/30 transition hover:bg-white/15"><ArrowRight className="h-4 w-4" /></button>
            </div>
          </div>

          <div
            ref={trackRef}
            className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 py-3 sm:px-6"
            aria-label={t('Organization types invited to partner')}
          >
            {partnerTypes.map(({ label, icon: Icon }) => (
              <div key={label} className="flex min-h-[76px] min-w-[145px] snap-start flex-col items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-center sm:min-w-[160px]">
                <Icon className="h-5 w-5 text-amber-200" />
                <span className="text-[11px] font-bold leading-tight text-white">{t(label)}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-col items-start justify-between gap-3 border-t border-white/15 bg-black/10 px-4 py-3 sm:flex-row sm:items-center sm:px-6">
            <p className="text-xs leading-5 text-purple-100">{t('Offer exams, admissions, recruitment, scholarships, or training through your organisation.')}</p>
            <button type="button" onClick={onRegisterInstitution} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-extrabold text-purple-800 transition hover:bg-purple-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {t('Register your organisation')} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

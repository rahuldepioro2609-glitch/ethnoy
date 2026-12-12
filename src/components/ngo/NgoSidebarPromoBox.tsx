import React, { useEffect, useState } from 'react';
import { Sparkles, Megaphone, ChevronLeft, ChevronRight, ArrowUpRight, Rocket } from 'lucide-react';

interface NgoSidebarPromoBoxProps {
  onNavigateSection: (sectionId: string) => void;
}

interface PromoSlide {
  id: string;
  badge: string;
  tag: 'NEW LAUNCH' | 'MONETIZATION AD';
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetSectionId: string;
  externalUrl?: string | null;
  imageUrl?: string | null;
  gradient: string;
  accentCls: string;
  sponsorName?: string | null;
  isFromDb?: boolean;
}

const DEFAULT_PROMO_SLIDES: PromoSlide[] = [
  {
    id: 'launch-ai-mentor',
    badge: 'New Launch #1',
    tag: 'NEW LAUNCH',
    title: 'AI Mentor Reports',
    subtitle: 'Generate CA-ready P&L, CSR & Donor Impact reports in 1 click · ₹99/report',
    ctaLabel: 'Open AI Mentor',
    targetSectionId: 'institute-ai-mentor',
    gradient: 'from-violet-600 via-indigo-600 to-blue-700',
    accentCls: 'bg-amber-300 text-slate-950',
  },
  {
    id: 'launch-cloud-camp',
    badge: 'New Launch #2',
    tag: 'NEW LAUNCH',
    title: 'Cloud Vault & Camp ERP',
    subtitle: '25 GB NGO Storage (₹199/mo) & Blood Camp ERP (₹999/mo) now live',
    ctaLabel: 'Explore Store',
    targetSectionId: 'institute-eltnoy-services',
    gradient: 'from-emerald-600 via-teal-600 to-cyan-700',
    accentCls: 'bg-white text-emerald-950',
  },
  {
    id: 'monetization-ad-slot',
    badge: 'Sponsored · 1:1 Ad',
    tag: 'MONETIZATION AD',
    title: 'ELTNOY Ad Network',
    subtitle: 'Promote CSR drives, NGO events & partner brands directly on NGO dashboards',
    ctaLabel: 'Book Ad Slot',
    targetSectionId: 'institute-marketing-services',
    gradient: 'from-rose-600 via-fuchsia-600 to-purple-700',
    accentCls: 'bg-amber-300 text-slate-950',
  },
];

export const NgoSidebarPromoBox: React.FC<NgoSidebarPromoBoxProps> = ({ onNavigateSection }) => {
  const [slides, setSlides] = useState<PromoSlide[]>(DEFAULT_PROMO_SLIDES);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/ngo/admin/sidebar-promos', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ads?: PromoSlide[] } | null) => {
        if (cancelled || !data?.ads?.length) return;
        const dbSlides = data.ads.map((ad) => ({
          id: ad.id,
          badge: ad.badge || (ad.tag === 'MONETIZATION AD' ? 'Sponsored · 1:1 Ad' : 'New Launch'),
          tag: ad.tag === 'MONETIZATION AD' ? 'MONETIZATION AD' : 'NEW LAUNCH',
          title: ad.title,
          subtitle: ad.subtitle,
          ctaLabel: ad.ctaLabel || 'Explore Now',
          targetSectionId: ad.targetSectionId || 'institute-eltnoy-services',
          externalUrl: ad.externalUrl ?? null,
          imageUrl: ad.imageUrl ?? null,
          gradient: ad.gradient || 'from-violet-600 via-indigo-600 to-blue-700',
          accentCls: ad.accentCls || 'bg-amber-300 text-slate-950',
          sponsorName: ad.sponsorName ?? null,
          isFromDb: true,
        } satisfies PromoSlide));
        setSlides(dbSlides);
        setActiveIdx(0);
      })
      .catch(() => {
        // Keep built-in fallback slides silently
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  const safeIdx = activeIdx % slides.length;
  const slide = slides[safeIdx] ?? DEFAULT_PROMO_SLIDES[0];

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIdx((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIdx((prev) => (prev + 1) % slides.length);
  };

  const handleCtaClick = () => {
    if (slide.isFromDb) {
      void fetch(`/api/ngo/admin/sidebar-promos/${encodeURIComponent(slide.id)}/click`, {
        method: 'POST',
        credentials: 'include',
      }).catch(() => {});
    }
    if (slide.externalUrl && /^https?:\/\//i.test(slide.externalUrl)) {
      window.open(slide.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    onNavigateSection(slide.targetSectionId);
  };

  return (
    <div className="px-3 py-2.5 shrink-0 border-b border-white/10">
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-2xl border border-white/20 bg-gradient-to-br ${slide.gradient} p-3.5 text-white shadow-inner flex flex-col justify-between`}
      >
        {slide.imageUrl && (
          <>
            <img
              src={slide.imageUrl}
              alt={slide.title}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/55" />
          </>
        )}

        {/* Top Tag + Arrows */}
        <div className="relative z-10 flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white/95 backdrop-blur-sm">
            {slide.tag === 'NEW LAUNCH' ? (
              <Rocket className="h-2.5 w-2.5 text-amber-300" />
            ) : (
              <Megaphone className="h-2.5 w-2.5 text-amber-300" />
            )}
            {slide.badge}
          </span>
          {slides.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous promo"
                className="grid h-5 w-5 cursor-pointer place-items-center rounded-full bg-black/35 text-white/90 hover:bg-black/55"
              >
                <ChevronLeft className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next promo"
                className="grid h-5 w-5 cursor-pointer place-items-center rounded-full bg-black/35 text-white/90 hover:bg-black/55"
              >
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {/* Center Promo Copy */}
        <div className="relative z-10 my-auto py-1">
          <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/85">
            <Sparkles className="h-3 w-3 text-amber-300" />
            <span>
              {slide.sponsorName
                ? `By ${slide.sponsorName}`
                : slide.tag === 'NEW LAUNCH'
                  ? 'ELTNOY Feature'
                  : 'Monetization Slot'}
            </span>
          </div>
          <h4 className="mt-1 text-sm font-black leading-tight text-white drop-shadow-sm">{slide.title}</h4>
          <p className="mt-1 line-clamp-3 text-[11px] leading-snug text-white/90 drop-shadow-sm">{slide.subtitle}</p>
        </div>

        {/* Bottom CTA + Dots */}
        <div className="relative z-10 space-y-2">
          <button
            type="button"
            onClick={handleCtaClick}
            className={`flex w-full cursor-pointer items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-black shadow-sm transition hover:brightness-95 ${slide.accentCls}`}
          >
            <span>{slide.ctaLabel}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
          {slides.length > 1 && (
            <div className="flex items-center justify-center gap-1.5">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Show slide ${idx + 1}`}
                  onClick={() => setActiveIdx(idx)}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === safeIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/45 hover:bg-white/75'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default NgoSidebarPromoBox;

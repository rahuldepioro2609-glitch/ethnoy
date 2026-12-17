import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles, Megaphone, ChevronLeft, ChevronRight, ArrowUpRight, Rocket } from 'lucide-react';

interface NgoSidebarPromoBoxProps {
  onNavigateSection: (sectionId: string) => void;
  orgTypeCode?: string;
}

export interface PromoSlide {
  id: string;
  badge: string;
  tag: 'NEW LAUNCH' | 'MONETIZATION AD';
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetSectionId: string;
  /** Optional relative requisition form slug/URL to connect later when custom form is ready. */
  requisitionFormSlug?: string;
  requisitionFormUrl?: string | null;
  externalUrl?: string | null;
  imageUrl?: string | null;
  gradient: string;
  accentCls: string;
  sponsorName?: string | null;
  isFromDb?: boolean;
  ngoOnly?: boolean;
}

export const INSTITUTE_PROMO_BANNERS: PromoSlide[] = [
  {
    id: 'ad-social-marketing',
    badge: 'Social Growth · 1:1',
    tag: 'MONETIZATION AD',
    title: 'Social Marketing, Post & Promotion',
    subtitle: 'अपनी संस्था की सभी गतिविधियों की सोशल मार्केटिंग, पोस्ट और प्रमोशन करें।',
    ctaLabel: 'यहाँ क्लिक करें',
    targetSectionId: 'institute-marketing-services',
    requisitionFormSlug: 'social-marketing',
    imageUrl: '/assets/ads/social-marketing.jpg',
    gradient: 'from-blue-700 via-indigo-700 to-purple-800',
    accentCls: 'bg-amber-300 text-slate-950',
  },
  {
    id: 'ad-utility-tool-suite',
    badge: '5 Free Files · Credits',
    tag: 'NEW LAUNCH',
    title: 'Utility Tool Suite',
    subtitle: 'PDF ↔ Word, JPG → PDF, Merge & Compress · 5 Free Files, फिर ₹1/Credit (+18% GST)',
    ctaLabel: 'Use Utility Tools',
    targetSectionId: 'institute-doc-utility',
    requisitionFormSlug: 'utility-tool-suite',
    imageUrl: '/assets/ads/utility-tool-suite.jpg',
    gradient: 'from-indigo-700 via-blue-700 to-cyan-700',
    accentCls: 'bg-amber-300 text-slate-950',
  },
  {
    id: 'ad-online-survey',
    badge: 'Digital Survey · 1:1',
    tag: 'MONETIZATION AD',
    title: 'Online Survey Portal',
    subtitle: 'NGO, Social Organisation व Research Project के लिए लिंक/QR से डिजिटल सर्वे व Analytics।',
    ctaLabel: 'अपना सर्वे बनाएं',
    targetSectionId: 'institute-eltnoy-services',
    requisitionFormSlug: 'online-survey',
    imageUrl: '/assets/ads/online-survey.jpg',
    gradient: 'from-violet-700 via-purple-700 to-indigo-800',
    accentCls: 'bg-amber-300 text-slate-950',
    ngoOnly: true,
  },
  {
    id: 'ad-csr-project-file',
    badge: 'CSR & DPR · 1:1',
    tag: 'MONETIZATION AD',
    title: 'CSR / Project File',
    subtitle: 'कंपनी CSR गाइडलाइन के अनुसार प्रोफेशनल DPR, Log Frame, M&E रिपोर्ट व Proposal।',
    ctaLabel: 'CSR फाइल बनवाएं',
    targetSectionId: 'institute-csr-funding',
    requisitionFormSlug: 'csr-project-file',
    imageUrl: '/assets/ads/csr-project-file.jpg',
    gradient: 'from-sky-700 via-blue-700 to-indigo-800',
    accentCls: 'bg-amber-300 text-slate-950',
    ngoOnly: true,
  },
  {
    id: 'ad-exam-tender',
    badge: 'Exam Tender · 1:1',
    tag: 'MONETIZATION AD',
    title: 'Offline / Online Exam Tender',
    subtitle: 'स्कूल, कॉलेज, एकेडमी व संस्थानों के लिए OMR/CBT परीक्षा और Result Automation।',
    ctaLabel: 'Exam Tender संपर्क करें',
    targetSectionId: 'institute-exam-management',
    requisitionFormSlug: 'exam-tender',
    imageUrl: '/assets/ads/exam-tender.jpg',
    gradient: 'from-blue-800 via-indigo-700 to-teal-700',
    accentCls: 'bg-amber-300 text-slate-950',
  },
  {
    id: 'ad-live-training-ngo',
    badge: 'Live Training · 1:1',
    tag: 'NEW LAUNCH',
    title: 'Live Training for NGO',
    subtitle: 'NGO ERP, CSR फंड, 80G/12A/FCRA कंप्लायंस व सोशल प्रमोशन हेतु लाइव प्रशिक्षण।',
    ctaLabel: 'ट्रेनिंग में जुड़ें',
    targetSectionId: 'institute-ngo-portal',
    requisitionFormSlug: 'live-training-ngo',
    imageUrl: '/assets/ads/live-training-ngo.jpg',
    gradient: 'from-indigo-700 via-violet-700 to-fuchsia-700',
    accentCls: 'bg-amber-300 text-slate-950',
    ngoOnly: true,
  },
  {
    id: 'ad-ngo-staff-erp',
    badge: 'Staff ERP · 1:1',
    tag: 'MONETIZATION AD',
    title: 'NGO Staff ERP',
    subtitle: 'Staff Login, GPS Attendance, Field Visit, Task Tracking व MIS रिपोर्टिंग 100% डिजिटल।',
    ctaLabel: 'आज ही Connect करें',
    targetSectionId: 'institute-staff',
    requisitionFormSlug: 'ngo-staff-erp',
    imageUrl: '/assets/ads/ngo-staff-erp.jpg',
    gradient: 'from-emerald-700 via-teal-700 to-blue-800',
    accentCls: 'bg-amber-300 text-slate-950',
    ngoOnly: true,
  },
  {
    id: 'ad-ngo-mobile-app',
    badge: 'Branded App · Android',
    tag: 'NEW LAUNCH',
    title: 'NGO Branded Mobile App',
    subtitle: 'अपने NGO के नाम व लोगो से ब्रांडेड Android ऐप — Members, Volunteers, Donation, CSR व Live Training।',
    ctaLabel: 'अभी संपर्क करें',
    targetSectionId: 'institute-eltnoy-services',
    requisitionFormSlug: 'ngo-mobile-app',
    imageUrl: '/assets/ads/ngo-mobile-app.jpg',
    gradient: 'from-blue-800 via-indigo-800 to-purple-900',
    accentCls: 'bg-amber-300 text-slate-950',
    ngoOnly: true,
  },
  {
    id: 'ad-cloud-storage',
    badge: 'Cloud Storage · 1:1',
    tag: 'MONETIZATION AD',
    title: 'ELTNOY Cloud Storage',
    subtitle: 'संस्थान के डॉक्यूमेंट, PDF, वीडियो व बैकअप के लिए Secure & Encrypted Cloud Space (50 GB Free + Add-ons)।',
    ctaLabel: 'Cloud Storage देखें',
    targetSectionId: 'institute-live-eclass',
    requisitionFormSlug: 'cloud-storage',
    imageUrl: '/assets/ads/cloud-storage.jpg',
    gradient: 'from-sky-700 via-blue-700 to-indigo-900',
    accentCls: 'bg-amber-300 text-slate-950',
  },
  {
    id: 'ad-csr-funding-apply',
    badge: 'CSR Funding · 9-Step',
    tag: 'NEW LAUNCH',
    title: 'Apply for CSR Funding',
    subtitle: 'अपने NGO / Trust के प्रोजेक्ट के लिए 9-Step CSR आवेदन भरें — बड़ी CSR कंपनियों तक सीधी पहुँच।',
    ctaLabel: 'Apply for CSR Now',
    targetSectionId: 'institute-csr-funding',
    requisitionFormSlug: 'csr-funding-application',
    imageUrl: '/assets/ads/csr-funding-apply.jpg',
    gradient: 'from-emerald-700 via-blue-800 to-indigo-900',
    accentCls: 'bg-amber-300 text-slate-950',
    ngoOnly: true,
  },
];

const NGO_ONLY_CLIENT_RE = /\bngo\b|csr\s*funding|80g|12a|fcra|non-profit|institute-ngo-portal|ngo-mobile-app/i;

export const NgoSidebarPromoBox: React.FC<NgoSidebarPromoBoxProps> = ({ onNavigateSection, orgTypeCode = 'ET-001' }) => {
  const [dbSlides, setDbSlides] = useState<PromoSlide[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const isNgoOrg = String(orgTypeCode).trim().toUpperCase() === 'ET-002';

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/ngo/admin/sidebar-promos', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ads?: PromoSlide[] } | null) => {
        if (cancelled || !data?.ads?.length) return;
        const parsed = data.ads
          .filter((ad) => isNgoOrg || !NGO_ONLY_CLIENT_RE.test(`${ad.id} ${ad.title} ${ad.subtitle} ${ad.targetSectionId ?? ''} ${ad.imageUrl ?? ''}`))
          .map((ad) => ({
            id: ad.id,
            badge: ad.badge || (ad.tag === 'MONETIZATION AD' ? 'Sponsored · 1:1 Ad' : 'New Launch'),
            tag: ad.tag === 'MONETIZATION AD' ? 'MONETIZATION AD' : 'NEW LAUNCH',
            title: ad.title,
            subtitle: ad.subtitle,
            ctaLabel: ad.ctaLabel || 'Explore Now',
            targetSectionId: ad.targetSectionId || (isNgoOrg ? 'institute-eltnoy-services' : 'institute-doc-utility'),
            requisitionFormUrl: ad.requisitionFormUrl ?? null,
            externalUrl: ad.externalUrl && /^https?:\/\//i.test(ad.externalUrl) ? ad.externalUrl : null,
            imageUrl: ad.imageUrl && (/^\/assets\//i.test(ad.imageUrl) || /^https:\/\//i.test(ad.imageUrl)) ? ad.imageUrl : null,
            gradient: ad.gradient || 'from-violet-600 via-indigo-600 to-blue-700',
            accentCls: ad.accentCls || 'bg-amber-300 text-slate-950',
            sponsorName: ad.sponsorName ?? null,
            isFromDb: true,
          } satisfies PromoSlide));
        setDbSlides(parsed);
      })
      .catch(() => {
        // Keep eligible built-in banners silently
      });
    return () => {
      cancelled = true;
    };
  }, [isNgoOrg]);

  const eligibleBuiltIn = useMemo(
    () => INSTITUTE_PROMO_BANNERS.filter((b) => isNgoOrg || !b.ngoOnly),
    [isNgoOrg],
  );

  const slides = useMemo(() => {
    if (dbSlides.length === 0) return eligibleBuiltIn;
    const seen = new Set(dbSlides.map((s) => s.id));
    const coreRemaining = eligibleBuiltIn.filter((s) => !seen.has(s.id));
    return [...dbSlides, ...coreRemaining];
  }, [dbSlides, eligibleBuiltIn]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  if (slides.length === 0) {
    return (
      <div className="rounded-2xl border border-white/15 bg-white/5 p-3 text-center text-[11px] font-semibold text-slate-300">
        ELTNOY Workspace Tools Ready
      </div>
    );
  }

  const safeIdx = activeIdx % slides.length;
  const slide = slides[safeIdx] ?? slides[0];
  const showBannerImage = Boolean(slide.imageUrl && !failedImages[slide.id]);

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
    const directUrl = slide.requisitionFormUrl || slide.externalUrl;
    if (directUrl && /^https?:\/\//i.test(directUrl)) {
      window.open(directUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    onNavigateSection(slide.targetSectionId);
  };

  return (
    <div className="px-3 py-2.5 shrink-0 border-b border-white/10">
      <div
        role="region"
        aria-label="Organisation Services & Ad Banners"
        onClick={handleCtaClick}
        className={`relative aspect-square w-full cursor-pointer overflow-hidden rounded-2xl border border-white/20 bg-gradient-to-br ${slide.gradient} ${showBannerImage ? 'p-2' : 'p-3.5'} text-white shadow-md flex flex-col justify-between group`}
      >
        {showBannerImage && slide.imageUrl && (
          <>
            <img
              src={slide.imageUrl}
              alt={slide.title}
              onError={() =>
                setFailedImages((prev) => (prev[slide.id] ? prev : { ...prev, [slide.id]: true }))
              }
              className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-slate-950/75 to-transparent" />
          </>
        )}

        {/* Top Tag + Arrows */}
        <div className="relative z-10 flex items-center justify-between gap-1">
          {!showBannerImage ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white/95 backdrop-blur-sm">
              {slide.tag === 'NEW LAUNCH' ? (
                <Rocket className="h-2.5 w-2.5 text-amber-300" />
              ) : (
                <Megaphone className="h-2.5 w-2.5 text-amber-300" />
              )}
              {slide.badge}
            </span>
          ) : (
            <span />
          )}
          {slides.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous promo"
                className="grid h-6 w-6 cursor-pointer place-items-center rounded-full bg-black/55 text-white/95 backdrop-blur-sm hover:bg-black/75"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next promo"
                className="grid h-6 w-6 cursor-pointer place-items-center rounded-full bg-black/55 text-white/95 backdrop-blur-sm hover:bg-black/75"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Center Promo Copy (only shown on gradient fallback when image isn't loaded) */}
        {!showBannerImage && (
          <div className="relative z-10 my-auto py-1">
            <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/85">
              <Sparkles className="h-3 w-3 text-amber-300" />
              <span>
                {slide.sponsorName
                  ? `By ${slide.sponsorName}`
                  : slide.tag === 'NEW LAUNCH'
                    ? 'ELTNOY Feature'
                    : 'ELTNOY Service'}
              </span>
            </div>
            <h4 className="mt-1 text-sm font-black leading-tight text-white drop-shadow-sm">{slide.title}</h4>
            <p className="mt-1 text-[11px] leading-snug text-white/90 drop-shadow-sm line-clamp-3">
              {slide.subtitle}
            </p>
          </div>
        )}

        {/* Bottom CTA + Dots */}
        <div className="relative z-10 space-y-1.5" onClick={(e) => e.stopPropagation()}>
          {!showBannerImage && (
            <button
              type="button"
              onClick={handleCtaClick}
              data-requisition-slug={slide.requisitionFormSlug || ''}
              className={`flex w-full cursor-pointer items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-black shadow-sm transition hover:brightness-95 ${slide.accentCls}`}
            >
              <span>{slide.ctaLabel}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
          {slides.length > 1 && (
            <div className="flex items-center justify-center gap-1 pb-0.5">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Show slide ${idx + 1}`}
                  onClick={() => setActiveIdx(idx)}
                  className={`h-1.5 cursor-pointer rounded-full transition-all ${
                    idx === safeIdx ? 'w-4 bg-white shadow' : 'w-1.5 bg-white/55 hover:bg-white/85'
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

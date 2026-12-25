import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';

export type RewardedAdPurpose = 'certificate' | 'solution';

export interface PublicRevenueAd {
  id: string;
  badge: string;
  tag: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  externalUrl: string | null;
  imageUrl: string | null;
  gradient: string;
  accentCls: string;
  sponsorName: string;
  displayOrder: number;
}

interface RewardedAdGateModalProps {
  open: boolean;
  purpose: RewardedAdPurpose;
  academyName: string;
  durationSeconds?: number;
  ads?: PublicRevenueAd[];
  onAdClick?: (adId: string) => void;
  onUnlock: () => void;
  onClose: () => void;
}

interface DemoAdCreative {
  id: string;
  sponsor: string;
  tag: string;
  headline: string;
  body: string;
  cta: string;
  externalUrl?: string | null;
  imageUrl?: string | null;
  isLive?: boolean;
  gradient: string;
  badgeColor: string;
}

// Replace these demo creatives with Google AdSense / Google Ad Manager Rewarded Ad slots in production.
const DEMO_REWARDED_ADS: DemoAdCreative[] = [
  {
    id: 'demo-ad-1',
    sponsor: 'ELTNOY Smart Learning Partner',
    tag: 'Sponsored • Ad 1 of 3',
    headline: 'Master Competitive Exams with Daily Live Mock Tests',
    body: 'Practice chapter-wise PYQs, instant AI explanations, and national rank analytics across SSC, Banking, Railway, Defence & School Boards.',
    cta: 'Explore Test Series',
    gradient: 'from-[#0B1E4A] via-[#1A3E86] to-[#312E81]',
    badgeColor: 'bg-amber-400 text-[#0B1E4A]',
  },
  {
    id: 'demo-ad-2',
    sponsor: 'MCQCast Creator Revenue Program',
    tag: 'Sponsored • Ad 2 of 3',
    headline: 'Free Tests Powered by Ad Revenue Sharing',
    body: 'Watching this short 30-second ad directly supports your academy and keeps online mock tests, certificates, and detailed solutions free for students.',
    cta: 'Learn How It Works',
    gradient: 'from-[#064E3B] via-[#0F766E] to-[#115E59]',
    badgeColor: 'bg-emerald-300 text-emerald-950',
  },
  {
    id: 'demo-ad-3',
    sponsor: 'ELTNOY Study Vault & PDF Mart',
    tag: 'Sponsored • Ad 3 of 3',
    headline: 'Download High-Yield Revision Notes & Formula Sheets',
    body: 'Access curated study notes, solved previous year papers, and topic-wise revision booklets prepared by verified educators across India.',
    cta: 'Browse Notes Library',
    gradient: 'from-[#4C1D95] via-[#6D28D9] to-[#4338CA]',
    badgeColor: 'bg-fuchsia-200 text-purple-950',
  },
];

export const RewardedAdGateModal: React.FC<RewardedAdGateModalProps> = ({
  open,
  purpose,
  academyName,
  durationSeconds = 30,
  ads = [],
  onAdClick,
  onUnlock,
  onClose,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(durationSeconds);

  useEffect(() => {
    if (!open) return;
    setSecondsLeft(durationSeconds);
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [open, durationSeconds]);

  if (!open) return null;

  const resolvedAds: DemoAdCreative[] =
    ads.length > 0
      ? ads.map((ad, idx) => ({
          id: ad.id,
          sponsor: ad.sponsorName || ad.badge || 'ELTNOY Sponsored Partner',
          tag: `${ad.badge || 'Sponsored'} • Ad ${idx + 1} of ${ads.length}`,
          headline: ad.title,
          body: ad.subtitle,
          cta: ad.ctaLabel || 'Open Link',
          externalUrl: ad.externalUrl,
          imageUrl: ad.imageUrl,
          isLive: true,
          gradient: ad.gradient || 'from-[#0B1E4A] via-[#1A3E86] to-[#312E81]',
          badgeColor: ad.accentCls || 'bg-amber-400 text-[#0B1E4A]',
        }))
      : DEMO_REWARDED_ADS;

  const isUnlocked = secondsLeft <= 0;
  const elapsed = Math.max(0, durationSeconds - secondsLeft);
  const progressPct = Math.min(100, Math.round((elapsed / Math.max(1, durationSeconds)) * 100));
  const adIndex = Math.min(
    resolvedAds.length - 1,
    Math.floor((elapsed / Math.max(1, durationSeconds)) * resolvedAds.length),
  );
  const currentAd = resolvedAds[adIndex] ?? resolvedAds[0];

  const actionTitle =
    purpose === 'certificate' ? 'Download Official Certificate' : 'Download Complete Solution Sheet';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Sponsored Ad Gate"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10.5px] font-black uppercase tracking-wider text-amber-800">
              <Sparkles className="h-3 w-3" />
              Sponsored Ad
            </span>
            <span className="text-xs font-bold text-slate-600">
              {isUnlocked ? 'Reward Unlocked!' : `Unlocks in ${secondsLeft}s`}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
            aria-label="Close ad modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full bg-slate-200">
          <div
            className={`h-full transition-all duration-700 ${
              isUnlocked ? 'bg-emerald-500' : 'bg-gradient-to-r from-[#6D28D9] to-[#2563EB]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Demo Ad Creative Container (Google AdSense / Rewarded Ad Slot Placeholder) */}
        <div className="p-5 sm:p-6 space-y-4">
          <div
            data-ad-slot="mcqcast-rewarded-30s"
            data-ad-purpose={purpose}
            className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${currentAd.gradient} p-6 text-white shadow-lg`}
          >
            {/* Decorative light circles */}
            <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-xl" />
            <div className="pointer-events-none absolute -bottom-12 -left-10 h-36 w-36 rounded-full bg-white/10 blur-xl" />

            <div className="relative z-10 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${currentAd.badgeColor}`}>
                  {currentAd.tag}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-1 text-[11px] font-extrabold text-white/95 tabular-nums">
                  {isUnlocked ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                      Completed
                    </>
                  ) : (
                    <>
                      <Clock className="h-3.5 w-3.5 text-amber-300" />
                      00:{String(secondsLeft).padStart(2, '0')}
                    </>
                  )}
                </span>
              </div>

              {currentAd.imageUrl && (
                <div className="overflow-hidden rounded-xl border border-white/20 bg-black/20">
                  <img
                    src={currentAd.imageUrl}
                    alt={currentAd.headline}
                    className="h-36 w-full object-cover"
                  />
                </div>
              )}

              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-xs">
                  {adIndex % 3 === 0 ? (
                    <GraduationCap className="h-6 w-6 text-amber-300" />
                  ) : adIndex % 3 === 1 ? (
                    <Award className="h-6 w-6 text-emerald-300" />
                  ) : (
                    <BookOpen className="h-6 w-6 text-fuchsia-200" />
                  )}
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                    {currentAd.sponsor}
                  </p>
                  <h3 className="mt-0.5 text-lg font-black leading-snug text-white">
                    {currentAd.headline}
                  </h3>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-white/90">{currentAd.body}</p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-[11px] font-extrabold text-white">
                  <Volume2 className="h-3.5 w-3.5" />
                  {currentAd.isLive ? 'ELTNOY Live Ad Network' : 'Demo Ad Slot (Google Ads Ready)'}
                </span>
                {currentAd.externalUrl ? (
                  <a
                    href={currentAd.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onAdClick?.(currentAd.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-white px-3.5 py-1.5 text-xs font-black text-slate-900 shadow-xs hover:bg-amber-50 transition"
                  >
                    {currentAd.cta}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-white px-3.5 py-1.5 text-xs font-black text-slate-900 shadow-xs">
                    {currentAd.cta}
                    <ExternalLink className="h-3 w-3" />
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Creator Revenue Share Notice */}
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-[11.5px] font-semibold text-emerald-900">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              Ad revenue from this view is shared directly with <strong>{academyName}</strong> to keep practice tests free.
            </span>
          </div>

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
              {purpose === 'certificate' ? (
                <Award className="h-4 w-4 text-amber-600" />
              ) : (
                <FileCheck2 className="h-4 w-4 text-violet-600" />
              )}
              <span>{actionTitle}</span>
            </div>

            <button
              type="button"
              disabled={!isUnlocked}
              onClick={onUnlock}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black shadow-sm transition ${
                isUnlocked
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer'
                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
              }`}
            >
              {isUnlocked ? (
                <>
                  <Download className="h-4 w-4" />
                  {purpose === 'certificate' ? 'Unlock & Open Certificate' : 'Download Solution Sheet'}
                </>
              ) : (
                <>
                  <Clock className="h-4 w-4" />
                  Wait {secondsLeft}s to Unlock
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

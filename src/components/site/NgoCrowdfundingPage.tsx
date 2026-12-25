import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  GraduationCap,
  Heart,
  HeartHandshake,
  Leaf,
  Loader2,
  Megaphone,
  MousePointerClick,
  Rocket,
  Share2,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Target,
  Users,
  Wrench,
} from 'lucide-react';
import type { NgoPageId } from './NgoSubPages';

interface NgoCrowdfundingPageProps {
  siteSlug: string;
  orgName: string;
  logoSrc: string;
  onNavigatePage: (page: NgoPageId, presetDonate?: string) => void;
  onDonateToCampaign?: (campaign: { id: string; title: string } | null) => void;
}

type PillarKey =
  | 'All'
  | 'Education Support'
  | 'Health & Nutrition'
  | 'Women Empowerment'
  | 'Livelihood & Skills'
  | 'Community Development';

interface CrowdfundingCampaign {
  id: string;
  title: string;
  badge: string;
  badgeType: 'education' | 'girl-education' | 'health' | 'skill' | 'community';
  pillar: Exclude<PillarKey, 'All'>;
  imageUrl: string;
  raisedAmount: number;
  goalAmount: number;
  percent: number;
  supporters: number;
  daysLeft: number;
  suggestedAmount: string;
  featured: boolean;
  badgeBakedIn?: boolean;
  isLiveDb?: boolean;
  campaignCode?: string;
  summary?: string;
}

interface LiveCampaignApiRow {
  id: string;
  campaignCode: string;
  title: string;
  pillar: Exclude<PillarKey, 'All'>;
  summary: string;
  imageUrl: string;
  goalInr: number;
  raisedInr: number;
  percent: number;
  supportersCount: number;
  suggestedAmountInr: number;
  daysLeft: number;
  status: string;
  isFeatured: boolean;
}

function defaultPillarMedia(pillar: Exclude<PillarKey, 'All'>): { imageUrl: string; badge: string; badgeType: CrowdfundingCampaign['badgeType'] } {
  switch (pillar) {
    case 'Health & Nutrition':
      return { imageUrl: '/assets/cf-health.jpg', badge: 'Health', badgeType: 'health' };
    case 'Women Empowerment':
      return { imageUrl: '/assets/cf-bicycle.jpg', badge: 'Women', badgeType: 'girl-education' };
    case 'Livelihood & Skills':
      return { imageUrl: '/assets/cf-women-skill.jpg', badge: 'Skills', badgeType: 'skill' };
    case 'Community Development':
      return { imageUrl: '/assets/gallery-plantation.jpg', badge: 'Community', badgeType: 'community' };
    default:
      return { imageUrl: '/assets/cf-education.jpg', badge: 'Education', badgeType: 'education' };
  }
}

const PILLARS: Array<{
  key: Exclude<PillarKey, 'All'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  bgClass: string;
}> = [
  {
    key: 'Education Support',
    label: 'Education Support',
    icon: GraduationCap,
    iconColor: 'text-[#6B21A8]',
    bgClass: 'bg-purple-50 border-purple-200',
  },
  {
    key: 'Health & Nutrition',
    label: 'Health & Nutrition',
    icon: Heart,
    iconColor: 'text-[#E11D48]',
    bgClass: 'bg-rose-50 border-rose-200',
  },
  {
    key: 'Women Empowerment',
    label: 'Women Empowerment',
    icon: Users,
    iconColor: 'text-[#C026D3]',
    bgClass: 'bg-fuchsia-50 border-fuchsia-200',
  },
  {
    key: 'Livelihood & Skills',
    label: 'Livelihood & Skills',
    icon: Leaf,
    iconColor: 'text-[#65A30D]',
    bgClass: 'bg-lime-50 border-lime-200',
  },
  {
    key: 'Community Development',
    label: 'Community Development',
    icon: HeartHandshake,
    iconColor: 'text-[#7E22CE]',
    bgClass: 'bg-violet-50 border-violet-200',
  },
];

const HERO_STATS = [
  { value: '₹ 2,48,75,000+', label: 'Total Funds Raised', icon: Users },
  { value: '28+', label: 'Active Campaigns', icon: Target },
  { value: '18,450+', label: 'Supporters', icon: Users },
  { value: '34+', label: 'Projects Completed', icon: HeartHandshake },
];

const CAMPAIGNS: CrowdfundingCampaign[] = [
  {
    id: 'cf-education-children',
    title: 'Support Education for Underprivileged Children',
    badge: 'Education',
    badgeType: 'education',
    pillar: 'Education Support',
    imageUrl: '/assets/cf-education.jpg',
    raisedAmount: 425000,
    goalAmount: 500000,
    percent: 85,
    supporters: 412,
    daysLeft: 12,
    suggestedAmount: '1100',
    featured: true,
    badgeBakedIn: true,
  },
  {
    id: 'cf-bicycle-girls',
    title: 'Bicycle for Rural Girls (Education Access Project)',
    badge: 'Girl Education',
    badgeType: 'girl-education',
    pillar: 'Women Empowerment',
    imageUrl: '/assets/cf-bicycle.jpg',
    raisedAmount: 310000,
    goalAmount: 400000,
    percent: 78,
    supporters: 256,
    daysLeft: 18,
    suggestedAmount: '1500',
    featured: true,
    badgeBakedIn: true,
  },
  {
    id: 'cf-rural-health',
    title: 'Rural Health & Medical Camp',
    badge: 'Health',
    badgeType: 'health',
    pillar: 'Health & Nutrition',
    imageUrl: '/assets/cf-health.jpg',
    raisedAmount: 285000,
    goalAmount: 350000,
    percent: 81,
    supporters: 238,
    daysLeft: 10,
    suggestedAmount: '1000',
    featured: true,
    badgeBakedIn: true,
  },
  {
    id: 'cf-women-skill',
    title: 'Women Skill Training & Livelihood Project',
    badge: 'Skill Development',
    badgeType: 'skill',
    pillar: 'Livelihood & Skills',
    imageUrl: '/assets/cf-women-skill.jpg',
    raisedAmount: 560000,
    goalAmount: 700000,
    percent: 80,
    supporters: 485,
    daysLeft: 15,
    suggestedAmount: '2100',
    featured: true,
    badgeBakedIn: true,
  },
  {
    id: 'cf-nutrition-meals',
    title: 'Daily Nutritious Meals & Ration Support Drive',
    badge: 'Health & Food',
    badgeType: 'health',
    pillar: 'Health & Nutrition',
    imageUrl: '/assets/emergency/food-water.jpg',
    raisedAmount: 196000,
    goalAmount: 300000,
    percent: 65,
    supporters: 174,
    daysLeft: 21,
    suggestedAmount: '500',
    featured: false,
  },
  {
    id: 'cf-community-green',
    title: 'Rural Community Development & Green Village Drive',
    badge: 'Community',
    badgeType: 'community',
    pillar: 'Community Development',
    imageUrl: '/assets/gallery-plantation.jpg',
    raisedAmount: 240000,
    goalAmount: 350000,
    percent: 69,
    supporters: 192,
    daysLeft: 19,
    suggestedAmount: '1000',
    featured: false,
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    number: '1',
    title: 'Choose a Campaign',
    desc: 'Select a cause you want to support.',
    icon: MousePointerClick,
  },
  {
    number: '2',
    title: 'Donate Securely',
    desc: 'Make a contribution of any amount.',
    icon: CreditCard,
  },
  {
    number: '3',
    title: 'Track the Impact',
    desc: 'See real-time progress and updates.',
    icon: BarChart3,
  },
  {
    number: '4',
    title: 'Create Your Campaign (For NGO / Organisation)',
    desc: 'Raise funds for your own social project on our platform.',
    icon: Rocket,
  },
];

function formatInr(amount: number): string {
  return `₹ ${amount.toLocaleString('en-IN')}`;
}

function renderBadgeIcon(type: CrowdfundingCampaign['badgeType']) {
  if (type === 'education') return <GraduationCap className="w-3.5 h-3.5 text-[#6B21A8]" />;
  if (type === 'girl-education') return <Users className="w-3.5 h-3.5 text-[#DB2777]" />;
  if (type === 'health') return <Heart className="w-3.5 h-3.5 text-[#E11D48]" />;
  if (type === 'skill') return <Wrench className="w-3.5 h-3.5 text-[#7E22CE]" />;
  return <HeartHandshake className="w-3.5 h-3.5 text-[#087A35]" />;
}

export const NgoCrowdfundingPage: React.FC<NgoCrowdfundingPageProps> = ({
  siteSlug,
  orgName,
  logoSrc,
  onNavigatePage,
  onDonateToCampaign,
}) => {
  const [selectedPillar, setSelectedPillar] = useState<PillarKey>('All');
  const [showAllCampaigns, setShowAllCampaigns] = useState(false);
  const [liveCampaigns, setLiveCampaigns] = useState<CrowdfundingCampaign[]>([]);
  const [liveSummary, setLiveSummary] = useState<{
    totalRaisedPaise: number;
    totalSupporters: number;
    activeCount: number;
    completedCount: number;
  } | null>(null);

  const [campaignTitle, setCampaignTitle] = useState('');
  const [campaignCategory, setCampaignCategory] = useState<Exclude<PillarKey, 'All'>>('Education Support');
  const [targetAmount, setTargetAmount] = useState('100000');
  const [durationDays, setDurationDays] = useState('30 Days');
  const [organizerName, setOrganizerName] = useState('');
  const [organizerPhone, setOrganizerPhone] = useState('');
  const [organizerEmail, setOrganizerEmail] = useState('');
  const [organizerLocation, setOrganizerLocation] = useState('');
  const [campaignStory, setCampaignStory] = useState('');
  const [declarationAccepted, setDeclarationAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [copiedCampaignId, setCopiedCampaignId] = useState<string | null>(null);
  const [highlightedCampaignId, setHighlightedCampaignId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return (new URLSearchParams(window.location.search).get('campaign') || '').trim();
  });

  const getCampaignShareUrl = (campaign: CrowdfundingCampaign) => {
    const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://eltnoy.com';
    const pathname = typeof window !== 'undefined' ? (window.location?.pathname || '/') : '/';
    const basePath = pathname.startsWith('/i/') && siteSlug ? `/i/${encodeURIComponent(siteSlug)}` : '/';
    return `${origin}${basePath}?page=crowdfunding&campaign=${encodeURIComponent(campaign.id)}`;
  };

  const handleCopyCampaignLink = (campaign: CrowdfundingCampaign) => {
    const shareUrl = getCampaignShareUrl(campaign);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareUrl).catch(() => undefined);
    }
    setCopiedCampaignId(campaign.id);
    window.setTimeout(() => {
      setCopiedCampaignId((prev) => (prev === campaign.id ? null : prev));
    }, 2000);
  };

  const handleWhatsAppShare = (campaign: CrowdfundingCampaign) => {
    const shareUrl = getCampaignShareUrl(campaign);
    const text = `Support "${campaign.title}" by ${orgName} (${campaign.percent}% funded — ${formatInr(campaign.raisedAmount)} raised of ${formatInr(campaign.goalAmount)}). Donate & get 80G receipt: ${shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  useEffect(() => {
    if (!siteSlug) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/campaigns`);
        if (!res.ok) return;
        const data = (await res.json().catch(() => ({}))) as {
          campaigns?: LiveCampaignApiRow[];
          summary?: {
            totalRaisedPaise: number;
            totalSupporters: number;
            activeCount: number;
            completedCount: number;
          };
        };
        if (cancelled) return;
        const mapped: CrowdfundingCampaign[] = (data.campaigns ?? []).map((c) => {
          const fallback = defaultPillarMedia(c.pillar);
          return {
            id: c.id,
            campaignCode: c.campaignCode,
            title: c.title,
            summary: c.summary,
            badge: fallback.badge,
            badgeType: fallback.badgeType,
            pillar: c.pillar,
            imageUrl: c.imageUrl || fallback.imageUrl,
            raisedAmount: c.raisedInr,
            goalAmount: c.goalInr,
            percent: c.percent,
            supporters: c.supportersCount,
            daysLeft: c.daysLeft,
            suggestedAmount: String(c.suggestedAmountInr || 1000),
            featured: Boolean(c.isFeatured),
            isLiveDb: true,
          };
        });
        setLiveCampaigns(mapped);
        if (data.summary) setLiveSummary(data.summary);
      } catch {
        // fallback to curated flagship campaigns
      }
    })();
    return () => { cancelled = true; };
  }, [siteSlug]);

  const activeCampaignPool = liveCampaigns.length > 0 ? liveCampaigns : CAMPAIGNS;

  const displayStats = useMemo(() => {
    if (liveCampaigns.length > 0 && liveSummary) {
      return [
        { value: formatInr(Math.round(liveSummary.totalRaisedPaise / 100)), label: 'Live Funds Raised', icon: Users },
        { value: String(liveSummary.activeCount), label: 'Active Campaigns', icon: Target },
        { value: String(liveSummary.totalSupporters), label: 'Verified Supporters', icon: Users },
        { value: String(liveSummary.completedCount), label: 'Projects Completed', icon: HeartHandshake },
      ];
    }
    return HERO_STATS;
  }, [liveCampaigns.length, liveSummary]);

  const visibleCampaigns = useMemo(() => {
    if (selectedPillar !== 'All') {
      return activeCampaignPool.filter((c) => c.pillar === selectedPillar);
    }
    return showAllCampaigns ? activeCampaignPool : activeCampaignPool.filter((c) => c.featured);
  }, [activeCampaignPool, selectedPillar, showAllCampaigns]);

  useEffect(() => {
    if (!highlightedCampaignId) return;
    const match = activeCampaignPool.find((c) => c.id === highlightedCampaignId);
    if (!match) return;
    if (!match.featured && !showAllCampaigns) {
      setShowAllCampaigns(true);
      return;
    }
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`campaign-${highlightedCampaignId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [highlightedCampaignId, activeCampaignPool, showAllCampaigns]);

  const scrollToForm = () => {
    const el = document.getElementById('start-fundraiser');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleStartCampaignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (
      !campaignTitle.trim() ||
      !organizerName.trim() ||
      !organizerPhone.trim() ||
      !organizerEmail.trim() ||
      !campaignStory.trim()
    ) {
      setSubmitError('Please fill in all required campaign and organizer details.');
      return;
    }
    if (!declarationAccepted) {
      setSubmitError('Please confirm the crowd funding verification declaration before submitting.');
      return;
    }

    setSubmitting(true);
    const refId = `GI-CF-${Date.now().toString().slice(-6)}`;
    if (!siteSlug) {
      setSubmitError('Organization site context is missing. Please reload the page.');
      setSubmitting(false);
      return;
    }
    try {
      const response = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: organizerName.trim().slice(0, 160),
          email: organizerEmail.trim(),
          mobile: organizerPhone.trim(),
          subject: `Crowd Funding Campaign Proposal [${refId}]: ${campaignTitle.trim()}`.slice(0, 160),
          message: [
            `Reference ID: ${refId}`,
            `Category: ${campaignCategory}`,
            `Target Amount: ₹${targetAmount || '100000'}`,
            `Duration: ${durationDays}`,
            `Location: ${organizerLocation.trim() || 'Not specified'}`,
            '',
            'Campaign Story & Purpose:',
            campaignStory.trim(),
          ].join('\n').slice(0, 2000),
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.error || 'Could not submit campaign proposal. Please try again.');
      }
      setSubmittedRef(refId);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setCampaignTitle('');
    setCampaignCategory('Education Support');
    setTargetAmount('100000');
    setDurationDays('30 Days');
    setOrganizerName('');
    setOrganizerPhone('');
    setOrganizerEmail('');
    setOrganizerLocation('');
    setCampaignStory('');
    setDeclarationAccepted(false);
    setSubmittedRef(null);
    setSubmitError('');
  };

  return (
    <div className="bg-[#FAF7FD] min-h-screen pb-14">
      {/* HERO BANNER */}
      <section className="relative overflow-hidden bg-gradient-to-r from-[#FDFBFE] via-[#FFFFFF] to-[#FFF9EE] border-b border-purple-100">
        <div className="max-w-[1400px] mx-auto grid lg:grid-cols-12 items-center">
          {/* Left Student Photo with Curved Yellow Trim */}
          <div className="hidden lg:block lg:col-span-3 relative h-full min-h-[300px]">
            <img
              src="/assets/cf-hero-student.jpg"
              alt="Support Real Change Together"
              className="w-full h-full object-cover object-left"
            />
          </div>

          {/* Center Hero Content */}
          <div className="lg:col-span-6 px-5 sm:px-8 py-8 sm:py-10 text-center flex flex-col items-center">
            <div className="inline-flex items-center gap-3 px-7 py-2.5 rounded-2xl bg-gradient-to-r from-[#5B1677] via-[#7B1FA2] to-[#4A148C] shadow-lg border border-purple-300/30">
              <Users className="w-7 h-7 text-white shrink-0" />
              <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Crowd <span className="text-[#FACC15]">Funding</span>
              </span>
            </div>

            <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold text-[#3B0764] tracking-tight">
              Support Real Change, Together!
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-700 max-w-xl leading-relaxed font-medium">
              Join our crowd funding campaigns to support education, health, empowerment and social welfare projects across India.
            </p>

            {/* 5 Focus Pillars */}
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-2.5 w-full max-w-2xl">
              {PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                const isSelected = selectedPillar === pillar.key;
                return (
                  <button
                    key={pillar.key}
                    type="button"
                    onClick={() => setSelectedPillar((prev) => (prev === pillar.key ? 'All' : pillar.key))}
                    className={`flex flex-col items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl border transition-all text-center ${
                      isSelected
                        ? 'bg-[#5B1677] text-white border-[#5B1677] shadow-md scale-[1.02]'
                        : `${pillar.bgClass} text-slate-800 hover:shadow-sm`
                    }`}
                  >
                    <Icon className={`w-6 h-6 ${isSelected ? 'text-[#FACC15]' : pillar.iconColor}`} />
                    <span className="text-[11px] font-bold leading-tight">{pillar.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Crowd Funding Coin Jar Visual */}
          <div className="hidden lg:block lg:col-span-3 relative h-full min-h-[300px]">
            <img
              src="/assets/cf-hero-jar.jpg"
              alt="Crowd Funding Coin Jar"
              className="w-full h-full object-cover object-center"
            />
          </div>
        </div>
      </section>

      {/* STATS BAR + START CAMPAIGN CTA */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 mt-5">
        <div className="bg-white rounded-2xl border border-purple-100 shadow-sm px-5 py-4 flex flex-col xl:flex-row items-center justify-between gap-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 w-full xl:flex-1">
            {displayStats.map((stat, idx) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className={`flex items-center gap-3 ${
                    idx > 0 ? 'sm:border-l sm:border-slate-200 sm:pl-5' : ''
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-purple-50 text-[#6B21A8] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-base sm:text-lg font-extrabold text-[#3B0764] leading-tight">
                      {stat.value}
                    </p>
                    <p className="text-xs font-semibold text-slate-600">{stat.label}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={scrollToForm}
            className="w-full xl:w-auto shrink-0 inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#4A0E6B] via-[#6B1D8C] to-[#7B1FA2] hover:from-[#3B0764] hover:to-[#6B1D8C] text-[#FDE047] font-extrabold text-sm shadow-md transition-all"
          >
            <Rocket className="w-4 h-4 text-[#FACC15]" />
            Start a Crowd Funding Campaign
          </button>
        </div>
      </section>

      {/* ONGOING CAMPAIGNS + HOW IT WORKS SIDEBAR */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 mt-7">
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left 9 Columns: Ongoing Crowd Funding Campaigns */}
          <div className="lg:col-span-9">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  Ongoing <span className="text-[#6B21A8]">Crowd Funding Campaigns</span>
                </h2>
                {selectedPillar !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setSelectedPillar('All')}
                    className="text-xs font-bold px-2.5 py-1 rounded-full bg-purple-100 text-[#5B1677] hover:bg-purple-200 transition-colors"
                  >
                    {selectedPillar} ✕
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedPillar('All');
                  setShowAllCampaigns((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#4A0E6B] hover:text-[#7B1FA2] transition-colors"
              >
                {showAllCampaigns ? 'Show Featured Campaigns' : 'View All Campaigns'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {visibleCampaigns.map((campaign) => (
                <article
                  key={campaign.id}
                  id={`campaign-${campaign.id}`}
                  onClick={() => {
                    if (highlightedCampaignId === campaign.id) setHighlightedCampaignId('');
                  }}
                  className={`bg-white rounded-2xl border shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col ${
                    highlightedCampaignId === campaign.id
                      ? 'border-[#6B1D8C] ring-2 ring-[#F59E0B] shadow-lg'
                      : 'border-purple-100'
                  }`}
                >
                  <div className="relative h-40 bg-slate-100 overflow-hidden">
                    <img
                      src={campaign.imageUrl}
                      alt={campaign.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    {campaign.isLiveDb && (
                      <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600/95 text-white text-[10px] font-black tracking-wide shadow-sm">
                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                        LIVE
                      </span>
                    )}
                    {!campaign.badgeBakedIn && (
                      <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 text-slate-800 text-[11px] font-bold shadow-sm">
                        {renderBadgeIcon(campaign.badgeType)}
                        {campaign.badge}
                      </span>
                    )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col">
                    <h3 className="text-sm font-extrabold text-slate-900 leading-snug min-h-[40px]">
                      {campaign.title}
                    </h3>

                    <div className="mt-3">
                      <p className="text-xs text-slate-600">
                        <span className="font-extrabold text-slate-900">{formatInr(campaign.raisedAmount)}</span>{' '}
                        raised of {formatInr(campaign.goalAmount)}
                      </p>

                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="flex-1 h-2.5 rounded-full bg-purple-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#5B1677] via-[#7B1FA2] to-[#A855F7]"
                            style={{ width: `${campaign.percent}%` }}
                          />
                        </div>
                        <span className="text-xs font-extrabold text-slate-800 shrink-0">
                          {campaign.percent}%
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-[#6B21A8]" /> {campaign.supporters} Supporters
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#6B21A8]" /> {campaign.daysLeft} Days Left
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onDonateToCampaign?.(campaign.isLiveDb ? { id: campaign.id, title: campaign.title } : null);
                        onNavigatePage('donate', campaign.suggestedAmount);
                      }}
                      className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#4A0E6B] via-[#6B1D8C] to-[#7B1FA2] hover:from-[#3B0764] hover:to-[#6B1D8C] text-white text-xs font-extrabold shadow-sm transition-all"
                    >
                      Donate Now <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleWhatsAppShare(campaign)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 transition-colors"
                      >
                        <Share2 className="w-3 h-3" /> WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyCampaignLink(campaign)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2 py-1.5 text-[11px] font-bold text-[#5B1677] hover:bg-purple-100 transition-colors"
                      >
                        {copiedCampaignId === campaign.id ? (
                          <><Check className="w-3 h-3 text-emerald-600" /> Copied</>
                        ) : (
                          <><Copy className="w-3 h-3" /> Copy Link</>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>

          {/* Right 3 Columns: How It Works? Sidebar */}
          <aside className="lg:col-span-3 bg-gradient-to-b from-[#F5EEFB] to-[#FFFFFF] rounded-2xl border border-purple-200/80 shadow-sm p-5">
            <h2 className="text-xl font-extrabold text-[#3B0764] mb-4">How It Works?</h2>
            <div className="space-y-4">
              {HOW_IT_WORKS_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div key={step.number} className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#5B1677] to-[#8E24AA] text-white flex items-center justify-center shrink-0 shadow-sm">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-[#5B1677] text-white text-[11px] font-extrabold inline-flex items-center justify-center shrink-0">
                          {step.number}
                        </span>
                        <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 leading-snug">
                          {step.title}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      </section>

      {/* VERIFIED SUPPORTERS & IMPACT TRANSPARENCY WALL */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-purple-100 shadow-sm p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#3B0764] flex items-center gap-2">
                  <Heart className="w-5 h-5 text-rose-500" /> Verified Supporters &amp; Donor Wall
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Recent verified contributions eligible for instant 80G tax-exemption receipts.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-extrabold text-emerald-800">
                <ShieldCheck className="w-3.5 h-3.5" /> 100% Audited
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {[
                { name: 'Ananya Verma', city: 'Indore, MP', amount: 5100, cause: 'Education Support', time: '2 hrs ago' },
                { name: 'Vikramaditya Singh', city: 'Gwalior, MP', amount: 2500, cause: 'Bicycle for Rural Girls', time: '5 hrs ago' },
                { name: 'Dr. Meera Kulkarni', city: 'Pune, MH', amount: 11000, cause: 'Rural Health Camp', time: 'Yesterday' },
                { name: 'Sandeep & Family', city: 'Bhopal, MP', amount: 2100, cause: 'Women Skill Training', time: '2 days ago' },
              ].map((donor) => (
                <div
                  key={`${donor.name}-${donor.amount}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-purple-100 bg-purple-50/40 px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">{donor.name}</p>
                    <p className="text-[11px] text-slate-600 truncate">{donor.cause} · {donor.city}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-black text-[#5B1677]">{formatInr(donor.amount)}</p>
                    <p className="text-[10px] font-semibold text-emerald-700">80G · {donor.time}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-purple-100 shadow-sm p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-[#3B0764] flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[#6B21A8]" /> Fund Utilization Transparency
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Every rupee contributed to {orgName} is tracked with quarterly impact reports.
              </p>
              <div className="mt-4 space-y-3">
                {[
                  { label: 'Direct Beneficiary Aid (Books, Bicycles, Camps)', pct: 78, bar: 'bg-[#6B21A8]' },
                  { label: 'Field Logistics, Trainers & Volunteer Drives', pct: 14, bar: 'bg-emerald-600' },
                  { label: 'Digital Receipts, Compliance & Audit', pct: 8, bar: 'bg-amber-500' },
                ].map((item) => (
                  <div key={item.label}>
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>{item.label}</span>
                      <span className="text-[#3B0764]">{item.pct}%</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full ${item.bar}`} style={{ width: `${item.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigatePage('donate', '1100')}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 px-4 py-2.5 text-xs font-extrabold text-[#4A0E6B] transition-colors"
            >
              Contribute &amp; Get Instant 80G Receipt <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* BOTTOM PURPLE CTA BANNER */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        <div className="rounded-2xl bg-gradient-to-r from-[#4A0E6B] via-[#6B1D8C] to-[#4A0E6B] px-6 sm:px-8 py-6 text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-5">
          <div className="flex items-center gap-4 text-center md:text-left">
            <div className="hidden sm:flex w-12 h-12 rounded-2xl bg-white/15 border border-white/20 items-center justify-center shrink-0">
              <Megaphone className="w-6 h-6 text-[#FACC15]" />
            </div>
            <div>
              <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight">
                Have a Project? Raise Funds with Grow India!
              </h2>
              <p className="text-xs sm:text-sm text-purple-100 mt-1">
                Create your own crowd funding campaign and get support from individuals, CSR partners and organisations.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={scrollToForm}
            className="shrink-0 inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#F59E0B] hover:brightness-105 text-[#1E1B4B] font-extrabold text-sm shadow-lg transition-all"
          >
            Start Your Crowd Funding Now <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* START A CROWD FUNDING CAMPAIGN FORM */}
      <section id="start-fundraiser" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">
        <div className="bg-white rounded-3xl border border-purple-200/80 shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-[#4A0E6B] via-[#6B1D8C] to-[#7B1FA2] px-6 sm:px-8 py-5 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={logoSrc}
                alt={orgName}
                className="w-10 h-10 rounded-full bg-white p-0.5 object-contain border border-purple-200"
                onError={(e) => {
                  if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) {
                    e.currentTarget.src = '/assets/grow-india-logo.svg';
                  }
                }}
              />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#FDE047]">
                  Peer-to-Peer &amp; Organisational Fundraising
                </p>
                <h2 className="text-lg sm:text-xl font-extrabold">Start a Crowd Funding Campaign</h2>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-amber-200 border border-white/20">
              <ShieldCheck className="w-3.5 h-3.5" /> 12A • 80G • CSR Eligible
            </span>
          </div>

          <div className="p-6 sm:p-8">
            {submittedRef ? (
              <div className="rounded-2xl bg-purple-50 border border-purple-200 p-6 text-center space-y-3">
                <CheckCircle2 className="w-12 h-12 text-[#6B21A8] mx-auto" />
                <h3 className="text-lg font-extrabold text-[#3B0764]">Campaign Proposal Submitted!</h3>
                <p className="text-sm text-slate-700 max-w-xl mx-auto">
                  Thank you, <span className="font-bold">{organizerName}</span>. Your crowd funding proposal has been received with Reference ID{' '}
                  <span className="font-mono font-bold text-[#6B21A8]">{submittedRef}</span>. Our team will verify and publish your campaign shortly.
                </p>
                <div className="pt-2 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="px-5 py-2.5 rounded-xl bg-[#5B1677] hover:bg-[#4A0E6B] text-white text-xs font-bold transition-colors"
                  >
                    Submit Another Campaign
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('donate')}
                    className="px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-white text-xs font-bold transition-colors"
                  >
                    Make a Direct Donation
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleStartCampaignSubmit} className="space-y-5">
                {submitError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700">
                    {submitError}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Campaign Title <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={campaignTitle}
                      onChange={(e) => setCampaignTitle(e.target.value)}
                      placeholder="e.g., Sponsor Bicycles for 50 Rural School Girls"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-[#6B21A8]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="ngo-ngocrowdfundingpage-1">Cause Category</label>
                    <select id="ngo-ngocrowdfundingpage-1"
                      value={campaignCategory}
                      onChange={(e) => setCampaignCategory(e.target.value as Exclude<PillarKey, 'All'>)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-[#6B21A8]"
                    >
                      <option value="Education Support">Education Support</option>
                      <option value="Health & Nutrition">Health &amp; Nutrition</option>
                      <option value="Women Empowerment">Women Empowerment</option>
                      <option value="Livelihood & Skills">Livelihood &amp; Skills</option>
                      <option value="Community Development">Community Development</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="ngo-ngocrowdfundingpage-2">Target Goal (₹)</label>
                      <input id="ngo-ngocrowdfundingpage-2"
                        type="number"
                        min={5000}
                        step={1000}
                        value={targetAmount}
                        onChange={(e) => setTargetAmount(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-[#6B21A8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="ngo-ngocrowdfundingpage-3">Duration</label>
                      <select id="ngo-ngocrowdfundingpage-3"
                        value={durationDays}
                        onChange={(e) => setDurationDays(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-[#6B21A8]"
                      >
                        <option value="15 Days">15 Days</option>
                        <option value="30 Days">30 Days</option>
                        <option value="45 Days">45 Days</option>
                        <option value="60 Days">60 Days</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Organizer / NGO / Organisation Name <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={organizerName}
                      onChange={(e) => setOrganizerName(e.target.value)}
                      placeholder="Full name or organization name"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-[#6B21A8]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Mobile / WhatsApp Number <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={organizerPhone}
                      onChange={(e) => setOrganizerPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-[#6B21A8]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Email Address <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={organizerEmail}
                      onChange={(e) => setOrganizerEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-[#6B21A8]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="ngo-ngocrowdfundingpage-4">City / State</label>
                    <input id="ngo-ngocrowdfundingpage-4"
                      type="text"
                      value={organizerLocation}
                      onChange={(e) => setOrganizerLocation(e.target.value)}
                      placeholder="e.g., Gwalior, Madhya Pradesh"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-[#6B21A8]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Project Story &amp; Fund Utilisation Plan <span className="text-rose-600">*</span>
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={campaignStory}
                      onChange={(e) => setCampaignStory(e.target.value)}
                      placeholder="Describe the beneficiaries, project goals, and how the funds will be used..."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-[#6B21A8]"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={declarationAccepted}
                    onChange={(e) => setDeclarationAccepted(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#6B21A8] focus:ring-[#6B21A8]"
                  />
                  <span>
                    I confirm that all funds raised under this crowd funding campaign will follow {orgName}&apos;s transparent verification and social welfare guidelines.
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1"><BookOpen className="w-3.5 h-3.5 text-[#6B21A8]" /> Education</span>
                    <span className="inline-flex items-center gap-1"><Stethoscope className="w-3.5 h-3.5 text-rose-500" /> Health</span>
                    <span className="inline-flex items-center gap-1"><Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" /> CSR Ready</span>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#4A0E6B] via-[#6B1D8C] to-[#7B1FA2] hover:from-[#3B0764] hover:to-[#6B1D8C] disabled:opacity-60 text-[#FDE047] text-sm font-extrabold shadow-sm transition-all"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
                    {submitting ? 'Submitting Proposal...' : 'Submit Crowd Funding Campaign'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

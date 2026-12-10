import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  CreditCard,
  GraduationCap,
  Heart,
  HeartHandshake,
  Leaf,
  Loader2,
  Megaphone,
  MousePointerClick,
  Rocket,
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
    imageUrl: '/assets/gallery-classroom.jpg',
    raisedAmount: 425000,
    goalAmount: 500000,
    percent: 85,
    supporters: 412,
    daysLeft: 12,
    suggestedAmount: '1100',
    featured: true,
  },
  {
    id: 'cf-bicycle-girls',
    title: 'Bicycle for Rural Girls (Education Access Project)',
    badge: 'Girl Education',
    badgeType: 'girl-education',
    pillar: 'Women Empowerment',
    imageUrl: '/assets/hero-education.jpg',
    raisedAmount: 310000,
    goalAmount: 400000,
    percent: 78,
    supporters: 256,
    daysLeft: 18,
    suggestedAmount: '1500',
    featured: true,
  },
  {
    id: 'cf-rural-health',
    title: 'Rural Health & Medical Camp',
    badge: 'Health',
    badgeType: 'health',
    pillar: 'Health & Nutrition',
    imageUrl: '/assets/gallery-health.jpg',
    raisedAmount: 285000,
    goalAmount: 350000,
    percent: 81,
    supporters: 238,
    daysLeft: 10,
    suggestedAmount: '1000',
    featured: true,
  },
  {
    id: 'cf-women-skill',
    title: 'Women Skill Training & Livelihood Project',
    badge: 'Skill Development',
    badgeType: 'skill',
    pillar: 'Livelihood & Skills',
    imageUrl: '/assets/gallery-women.jpg',
    raisedAmount: 560000,
    goalAmount: 700000,
    percent: 80,
    supporters: 485,
    daysLeft: 15,
    suggestedAmount: '2100',
    featured: true,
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
    title: 'Create Your Campaign (For NGO / Institution)',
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
}) => {
  const [selectedPillar, setSelectedPillar] = useState<PillarKey>('All');
  const [showAllCampaigns, setShowAllCampaigns] = useState(false);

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

  const visibleCampaigns = useMemo(() => {
    if (selectedPillar !== 'All') {
      return CAMPAIGNS.filter((c) => c.pillar === selectedPillar);
    }
    return showAllCampaigns ? CAMPAIGNS : CAMPAIGNS.filter((c) => c.featured);
  }, [selectedPillar, showAllCampaigns]);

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
    try {
      const response = await fetch(`/api/ngo/${encodeURIComponent(siteSlug || 'growindia')}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: organizerName.trim(),
          email: organizerEmail.trim(),
          phone: organizerPhone.trim(),
          subject: `Crowd Funding Campaign Proposal [${refId}]: ${campaignTitle.trim()}`,
          message: [
            `Reference ID: ${refId}`,
            `Category: ${campaignCategory}`,
            `Target Amount: ₹${targetAmount || '100000'}`,
            `Duration: ${durationDays}`,
            `Location: ${organizerLocation.trim() || 'Not specified'}`,
            '',
            'Campaign Story & Purpose:',
            campaignStory.trim(),
          ].join('\n'),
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
            <div className="relative h-full w-full overflow-hidden rounded-r-[160px] border-r-[6px] border-[#FACC15] shadow-md">
              <img
                src="/assets/mission-students.jpg"
                alt="Support Real Change Together"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-white/10" />
            </div>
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
          <div className="hidden lg:flex lg:col-span-3 items-center justify-center p-6 bg-gradient-to-l from-[#FEF3C7]/70 via-[#FFFBEB]/40 to-transparent h-full min-h-[300px]">
            <div className="relative flex flex-col items-center">
              {/* Sprout leaves */}
              <div className="flex items-end justify-center -mb-2 z-10">
                <Leaf className="w-9 h-9 text-[#16A34A] -rotate-45 drop-shadow-sm" />
                <Leaf className="w-11 h-11 text-[#22C55E] rotate-12 -ml-3 drop-shadow-sm" />
              </div>
              {/* Glass Jar */}
              <div className="relative w-44 h-48 rounded-b-[36px] rounded-t-2xl border-4 border-amber-200/90 bg-gradient-to-b from-white/80 via-amber-50/70 to-amber-200/80 shadow-xl flex flex-col items-center justify-between p-3 overflow-hidden">
                <div className="w-32 h-3 rounded-full bg-amber-100 border border-amber-300/80" />
                <div className="z-10 my-auto px-4 py-2.5 rounded-lg bg-[#FFFBEB] border-2 border-[#F59E0B] shadow-md text-center">
                  <p className="text-lg font-black text-[#1E1B4B] leading-tight">Crowd</p>
                  <p className="text-lg font-black text-[#1E1B4B] leading-tight">Funding</p>
                </div>
                {/* Coin stack layer */}
                <div className="w-full h-12 rounded-b-[26px] bg-gradient-to-t from-[#B45309] via-[#D97706] to-[#F59E0B]/80 flex items-center justify-center gap-1 opacity-90">
                  <span className="text-[10px] font-extrabold text-amber-100 tracking-wider uppercase">80G • Verified</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* STATS BAR + START CAMPAIGN CTA */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 mt-5">
        <div className="bg-white rounded-2xl border border-purple-100 shadow-sm px-5 py-4 flex flex-col xl:flex-row items-center justify-between gap-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 w-full xl:flex-1">
            {HERO_STATS.map((stat, idx) => {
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
                  className="bg-white rounded-2xl border border-purple-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col"
                >
                  <div className="relative h-40 bg-slate-100 overflow-hidden">
                    <img
                      src={campaign.imageUrl}
                      alt={campaign.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 text-slate-800 text-[11px] font-bold shadow-sm">
                      {renderBadgeIcon(campaign.badgeType)}
                      {campaign.badge}
                    </span>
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
                      onClick={() => onNavigatePage('donate', campaign.suggestedAmount)}
                      className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#4A0E6B] via-[#6B1D8C] to-[#7B1FA2] hover:from-[#3B0764] hover:to-[#6B1D8C] text-white text-xs font-extrabold shadow-sm transition-all"
                    >
                      Donate Now <ArrowRight className="w-3.5 h-3.5" />
                    </button>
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
                Create your own crowd funding campaign and get support from individuals, CSR partners and institutions.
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
              />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#FDE047]">
                  Peer-to-Peer &amp; Institutional Fundraising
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
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Cause Category</label>
                    <select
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
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">Target Goal (₹)</label>
                      <input
                        type="number"
                        min={5000}
                        step={1000}
                        value={targetAmount}
                        onChange={(e) => setTargetAmount(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-[#6B21A8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">Duration</label>
                      <select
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
                      Organizer / NGO / Institution Name <span className="text-rose-600">*</span>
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
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">City / State</label>
                    <input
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

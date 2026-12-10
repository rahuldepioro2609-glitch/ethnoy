import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Heart,
  HeartHandshake,
  IndianRupee,
  Loader2,
  Megaphone,
  Share2,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Target,
  Users,
  Utensils,
} from 'lucide-react';
import type { NgoPageId } from './NgoSubPages';

interface NgoCrowdfundingPageProps {
  siteSlug: string;
  orgName: string;
  logoSrc: string;
  onNavigatePage: (page: NgoPageId, presetDonate?: string) => void;
}

type CampaignCategory =
  | 'All'
  | 'Education'
  | 'Health'
  | 'Food & Nutrition'
  | 'Women Empowerment'
  | 'Emergency Relief';

interface CrowdfundingCampaign {
  id: string;
  title: string;
  category: Exclude<CampaignCategory, 'All'>;
  location: string;
  summary: string;
  imageUrl: string;
  raisedAmount: number;
  goalAmount: number;
  supporters: number;
  daysLeft: number;
  suggestedAmount: string;
  tag: string;
}

const CAMPAIGNS: CrowdfundingCampaign[] = [
  {
    id: 'cf-school-kits',
    title: 'School Kits & Digital Study Support for 500 Rural Students',
    category: 'Education',
    location: 'Gwalior & Morena, Madhya Pradesh',
    summary:
      'Provide notebooks, school bags, uniforms, and foundational coaching support to first-generation learners from underserved rural families.',
    imageUrl: '/assets/gallery-books.jpg',
    raisedAmount: 342500,
    goalAmount: 500000,
    supporters: 218,
    daysLeft: 18,
    suggestedAmount: '1100',
    tag: '80G Tax Benefit',
  },
  {
    id: 'cf-mobile-health',
    title: 'Free Rural Health Check-Up & Medicine Distribution Camp',
    category: 'Health',
    location: 'Chambal & Bundelkhand Region',
    summary:
      'Fund doctor-led outreach camps, basic diagnostic screenings, maternal care counseling, and free essential medicines for 1,200 villagers.',
    imageUrl: '/assets/gallery-health.jpg',
    raisedAmount: 278000,
    goalAmount: 400000,
    supporters: 164,
    daysLeft: 14,
    suggestedAmount: '1500',
    tag: 'Verified Camp',
  },
  {
    id: 'cf-nutrition-meals',
    title: 'Daily Nutritious Meals for Underprivileged Children',
    category: 'Food & Nutrition',
    location: 'Urban Slums & Semi-Urban Clusters',
    summary:
      'Sponsor warm, hygienic, nutrient-rich midday meals and ration kits for children and elderly families facing daily food insecurity.',
    imageUrl: '/assets/emergency/food-water.jpg',
    raisedAmount: 196000,
    goalAmount: 300000,
    supporters: 142,
    daysLeft: 21,
    suggestedAmount: '500',
    tag: 'High Impact',
  },
  {
    id: 'cf-women-livelihood',
    title: 'Sewing Machines & Skill Micro-Grants for Rural Women',
    category: 'Women Empowerment',
    location: 'Gwalior, Shivpuri & Datia',
    summary:
      'Equip 100 trained women with sewing machines, tailoring toolkits, and self-help group mentorship to build independent household income.',
    imageUrl: '/assets/gallery-women.jpg',
    raisedAmount: 415000,
    goalAmount: 600000,
    supporters: 247,
    daysLeft: 11,
    suggestedAmount: '2100',
    tag: 'Livelihood Mission',
  },
  {
    id: 'cf-smart-classroom',
    title: 'Community Learning Centre & Youth Computer Lab',
    category: 'Education',
    location: 'Block-Level Learning Hubs, MP',
    summary:
      'Set up solar-backed learning desks, basic computer terminals, and career-readiness workshops for school dropouts and youth.',
    imageUrl: '/assets/gallery-classroom.jpg',
    raisedAmount: 265000,
    goalAmount: 450000,
    supporters: 131,
    daysLeft: 25,
    suggestedAmount: '2500',
    tag: 'Digital India',
  },
  {
    id: 'cf-emergency-relief',
    title: 'Emergency Flood & Disaster Relief Family Kits',
    category: 'Emergency Relief',
    location: 'Flood-Affected Villages Across North India',
    summary:
      'Keep rapid-response hygiene kits, dry rations, clean drinking water packs, and tarpaulin shelters ready for sudden calamity relief.',
    imageUrl: '/assets/emergency/flood-relief.jpg',
    raisedAmount: 318000,
    goalAmount: 450000,
    supporters: 195,
    daysLeft: 9,
    suggestedAmount: '1000',
    tag: 'Rapid Response',
  },
];

const CATEGORIES: CampaignCategory[] = [
  'All',
  'Education',
  'Health',
  'Food & Nutrition',
  'Women Empowerment',
  'Emergency Relief',
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Pick a Cause or Start a Fundraiser',
    desc: 'Support any verified grassroots campaign or submit your own community fundraiser proposal.',
    icon: Target,
  },
  {
    step: '02',
    title: 'Share With Friends & Network',
    desc: 'Amplify the campaign across WhatsApp, family groups, alumni circles, and workplace teams.',
    icon: Megaphone,
  },
  {
    step: '03',
    title: '100% Transparent Contributions',
    desc: 'Every contribution goes directly to the registered NGO account with instant receipt & 80G eligibility.',
    icon: ShieldCheck,
  },
  {
    step: '04',
    title: 'Verified Ground Impact Updates',
    desc: 'Receive utilisation updates, field photographs, and beneficiary milestones as targets are reached.',
    icon: Award,
  },
];

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export const NgoCrowdfundingPage: React.FC<NgoCrowdfundingPageProps> = ({
  siteSlug,
  orgName,
  logoSrc,
  onNavigatePage,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<CampaignCategory>('All');
  const [copiedCampaignId, setCopiedCampaignId] = useState<string | null>(null);

  const [campaignTitle, setCampaignTitle] = useState('');
  const [campaignCategory, setCampaignCategory] = useState<Exclude<CampaignCategory, 'All'>>('Education');
  const [targetAmount, setTargetAmount] = useState('50000');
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

  const filteredCampaigns = useMemo(() => {
    if (selectedCategory === 'All') return CAMPAIGNS;
    return CAMPAIGNS.filter((item) => item.category === selectedCategory);
  }, [selectedCategory]);

  const totals = useMemo(() => {
    const raised = CAMPAIGNS.reduce((sum, c) => sum + c.raisedAmount, 0);
    const supporters = CAMPAIGNS.reduce((sum, c) => sum + c.supporters, 0);
    return { raised, supporters, activeCount: CAMPAIGNS.length };
  }, []);

  const handleShareCampaign = (campaign: CrowdfundingCampaign) => {
    const shareText = `Support "${campaign.title}" with ${orgName}. Every contribution counts!`;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
      navigator.clipboard.writeText(shareUrl ? `${shareText} ${shareUrl}` : shareText).catch(() => undefined);
    }
    setCopiedCampaignId(campaign.id);
    window.setTimeout(() => {
      setCopiedCampaignId((prev) => (prev === campaign.id ? null : prev));
    }, 2200);
  };

  const handleStartCampaignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!campaignTitle.trim() || !organizerName.trim() || !organizerPhone.trim() || !organizerEmail.trim() || !campaignStory.trim()) {
      setSubmitError('Please fill in all required campaign and organizer details.');
      return;
    }
    if (!declarationAccepted) {
      setSubmitError('Please confirm the crowdfunding verification declaration before submitting.');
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
          subject: `Crowdfunding Campaign Proposal [${refId}]: ${campaignTitle.trim()}`,
          message: [
            `Reference ID: ${refId}`,
            `Category: ${campaignCategory}`,
            `Target Amount: ₹${targetAmount || '50000'}`,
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
    setCampaignCategory('Education');
    setTargetAmount('50000');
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
    <div className="bg-[#F8FAFC] min-h-screen pb-16">
      {/* Identity Strip */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src={logoSrc} alt={orgName} className="w-9 h-9 rounded-full object-contain border border-slate-200 bg-white p-0.5" />
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#087A35]">Get Involved • Community Crowdfunding</p>
              <p className="text-sm font-bold text-[#0B2545]">{orgName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-[#087A35] border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" /> 100% Verified Campaigns
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              <Sparkles className="w-3.5 h-3.5" /> 80G Tax Eligible
            </span>
          </div>
        </div>
      </div>

      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0B2545] via-[#123A63] to-[#087A35] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-sm text-xs font-bold uppercase tracking-wider text-amber-200 border border-white/20">
                <HeartHandshake className="w-4 h-4" /> People-Powered Social Impact
              </span>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight">
                Crowdfunding for <span className="text-[#FFB74D]">Grassroots Change</span>
              </h1>
              <p className="text-sm sm:text-base text-slate-100/90 max-w-2xl leading-relaxed">
                Small contributions from caring citizens come together to fund free education, rural health camps, nutritious meals, women&apos;s livelihoods, and emergency relief across India. Back a verified campaign or start your own peer-to-peer fundraiser today.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#active-campaigns"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#FF8A00] hover:bg-[#E67A00] text-white font-bold text-sm shadow-lg transition-colors"
                >
                  Explore Campaigns <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="#start-fundraiser"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-sm border border-white/30 backdrop-blur-sm transition-colors"
                >
                  Start a Fundraiser <Sparkles className="w-4 h-4" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="grid grid-cols-3 gap-3 bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-5">
                <div className="text-center p-3 rounded-xl bg-white/10">
                  <IndianRupee className="w-5 h-5 mx-auto text-[#FFB74D] mb-1.5" />
                  <p className="text-lg sm:text-xl font-extrabold">{formatInr(totals.raised)}</p>
                  <p className="text-[11px] text-slate-200 mt-0.5">Raised Together</p>
                </div>
                <div className="text-center p-3 rounded-xl bg-white/10">
                  <Users className="w-5 h-5 mx-auto text-emerald-300 mb-1.5" />
                  <p className="text-lg sm:text-xl font-extrabold">{totals.supporters.toLocaleString('en-IN')}+</p>
                  <p className="text-[11px] text-slate-200 mt-0.5">Supporters</p>
                </div>
                <div className="text-center p-3 rounded-xl bg-white/10">
                  <Target className="w-5 h-5 mx-auto text-sky-200 mb-1.5" />
                  <p className="text-lg sm:text-xl font-extrabold">{totals.activeCount}</p>
                  <p className="text-[11px] text-slate-200 mt-0.5">Live Causes</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Active Crowdfunding Campaigns */}
      <section id="active-campaigns" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#087A35]">Active Fundraisers</p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B2545] mt-1">
              Support a Verified Campaign
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3.5 py-2 rounded-full text-xs font-bold transition-all border ${
                    active
                      ? 'bg-[#087A35] text-white border-[#087A35] shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-[#087A35]/50 hover:text-[#087A35]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCampaigns.map((campaign) => {
            const percent = Math.min(100, Math.round((campaign.raisedAmount / campaign.goalAmount) * 100));
            return (
              <article
                key={campaign.id}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col"
              >
                <div className="relative h-48 overflow-hidden bg-slate-100">
                  <img
                    src={campaign.imageUrl}
                    alt={campaign.title}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#0B2545]/90 text-white text-[11px] font-bold">
                    {campaign.category}
                  </span>
                  <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                    {campaign.tag}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">{campaign.location}</p>
                  <h3 className="text-base font-extrabold text-[#0B2545] mt-1 leading-snug">{campaign.title}</h3>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed flex-1">{campaign.summary}</p>

                  {/* Progress Bar */}
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <div className="flex items-baseline justify-between text-xs mb-1.5">
                      <span className="font-extrabold text-[#087A35] text-sm">{formatInr(campaign.raisedAmount)}</span>
                      <span className="text-slate-500 font-semibold">of {formatInr(campaign.goalAmount)} ({percent}%)</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#087A35] to-[#22C55E]"
                        style={{ width: `${percent}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mt-2.5">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#087A35]" /> {campaign.supporters} supporters
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#FF8A00]" /> {campaign.daysLeft} days left
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigatePage('donate', campaign.suggestedAmount)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FF8A00] hover:bg-[#E67A00] text-white text-xs font-extrabold shadow-sm transition-colors"
                    >
                      <Heart className="w-3.5 h-3.5" /> Contribute ₹{Number(campaign.suggestedAmount).toLocaleString('en-IN')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShareCampaign(campaign)}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors"
                      title="Copy campaign link"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      {copiedCampaignId === campaign.id ? 'Copied' : 'Share'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* How Crowdfunding Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-sm">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#087A35]">Simple & Transparent</p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B2545] mt-1">How Crowdfunding Works</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="rounded-2xl border border-slate-100 bg-slate-50/70 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 text-[#087A35] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-black text-slate-300">{item.step}</span>
                  </div>
                  <h3 className="text-sm font-extrabold text-[#0B2545]">{item.title}</h3>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Start a Crowdfunding Campaign Form */}
      <section id="start-fundraiser" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-14">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-[#0B2545] to-[#087A35] px-6 sm:px-8 py-6 text-white">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-200">Peer-to-Peer Fundraising</p>
            <h2 className="text-xl sm:text-2xl font-extrabold mt-1">Start a Crowdfunding Campaign</h2>
            <p className="text-xs sm:text-sm text-slate-100/90 mt-1">
              Want to raise funds for a birthday, community drive, student scholarship, or local medical camp? Submit your campaign details and our team will review &amp; activate it within 24 hours.
            </p>
          </div>

          <div className="p-6 sm:p-8">
            {submittedRef ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-3">
                <CheckCircle2 className="w-12 h-12 text-[#087A35] mx-auto" />
                <h3 className="text-lg font-extrabold text-[#0B2545]">Campaign Proposal Submitted!</h3>
                <p className="text-sm text-slate-700 max-w-xl mx-auto">
                  Thank you, <span className="font-bold">{organizerName}</span>. Your crowdfunding proposal has been received with Reference ID{' '}
                  <span className="font-mono font-bold text-[#087A35]">{submittedRef}</span>. Our coordinator will contact you shortly to verify and publish your fundraiser.
                </p>
                <div className="pt-2 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="px-5 py-2.5 rounded-xl bg-[#087A35] hover:bg-[#06632B] text-white text-xs font-bold transition-colors"
                  >
                    Submit Another Proposal
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('donate')}
                    className="px-5 py-2.5 rounded-xl bg-[#FF8A00] hover:bg-[#E67A00] text-white text-xs font-bold transition-colors"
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
                      placeholder="e.g., Sponsor School Books for 50 Children in Gwalior"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Cause Category</label>
                    <select
                      value={campaignCategory}
                      onChange={(e) => setCampaignCategory(e.target.value as Exclude<CampaignCategory, 'All'>)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    >
                      <option value="Education">Education</option>
                      <option value="Health">Health</option>
                      <option value="Food & Nutrition">Food &amp; Nutrition</option>
                      <option value="Women Empowerment">Women Empowerment</option>
                      <option value="Emergency Relief">Emergency Relief</option>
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
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">Duration</label>
                      <select
                        value={durationDays}
                        onChange={(e) => setDurationDays(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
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
                      Organizer Full Name <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={organizerName}
                      onChange={(e) => setOrganizerName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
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
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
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
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">City / State</label>
                    <input
                      type="text"
                      value={organizerLocation}
                      onChange={(e) => setOrganizerLocation(e.target.value)}
                      placeholder="e.g., Gwalior, Madhya Pradesh"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Campaign Story &amp; Fund Utilisation Plan <span className="text-rose-600">*</span>
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={campaignStory}
                      onChange={(e) => setCampaignStory(e.target.value)}
                      placeholder="Describe who will benefit, why this cause matters, and how the raised funds will be utilised..."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={declarationAccepted}
                    onChange={(e) => setDeclarationAccepted(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#087A35] focus:ring-[#087A35]"
                  />
                  <span>
                    I confirm that all funds raised under this crowdfunding initiative will be processed transparently through {orgName}&apos;s official charitable account and verified guidelines.
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1"><BookOpen className="w-3.5 h-3.5 text-[#087A35]" /> Education</span>
                    <span className="inline-flex items-center gap-1"><Stethoscope className="w-3.5 h-3.5 text-rose-500" /> Health</span>
                    <span className="inline-flex items-center gap-1"><Utensils className="w-3.5 h-3.5 text-[#FF8A00]" /> Food Aid</span>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#087A35] hover:bg-[#06632B] disabled:opacity-60 text-white text-sm font-extrabold shadow-sm transition-colors"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    {submitting ? 'Submitting Proposal...' : 'Submit Crowdfunding Proposal'}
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

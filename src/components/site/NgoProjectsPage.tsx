import React, { useMemo, useState } from 'react';
import {
  Accessibility,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Filter,
  Heart,
  HeartPulse,
  LayoutGrid,
  Leaf,
  List,
  MapPin,
  RotateCcw,
  Sparkles,
  Sprout,
  Target,
  Users,
  X,
} from 'lucide-react';

export type ProjectStatus = 'ongoing' | 'upcoming' | 'completed';

export type ProjectCategory =
  | 'Education'
  | 'Health & Wellness'
  | 'Women Empowerment'
  | 'Skill Development'
  | 'Child Welfare'
  | 'Environment & Sustainability'
  | 'Divyang Support'
  | 'Community Development';

export interface NgoProjectRecord {
  id: string;
  title: string;
  category: ProjectCategory;
  status: ProjectStatus;
  summary: string;
  fullDescription: string;
  image: string;
  location: string;
  timeline: string;
  beneficiaries: string;
  fundedPercent: number;
  raisedAmount: number;
  goalAmount: number;
  suggestedDonation: number;
  launchDate?: string;
  completedDate?: string;
  impactHighlights: string[];
  createdOrder: number;
}

interface NgoProjectsPageProps {
  orgName: string;
  cmsProjects?: Array<{
    id?: string;
    title: string;
    description?: string;
    imageId?: string;
    image?: string;
    linkUrl?: string;
    status?: string;
    category?: string;
    location?: string;
    impact?: string;
  }>;
  mediaUrl?: (path: string) => string;
  onDonate: (suggestedAmount?: number) => void;
  onNavigatePage: (page: string, amount?: number) => void;
}

const CATEGORY_META: Array<{
  key: ProjectCategory;
  shortLabel: string;
  barLabel: string;
  pillClass: string;
  iconColor: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'Education',
    shortLabel: 'Education',
    barLabel: 'Education Projects',
    pillClass: 'bg-[#5B21B6] text-white',
    iconColor: 'text-[#4338CA]',
    icon: BookOpen,
  },
  {
    key: 'Health & Wellness',
    shortLabel: 'Health & Wellness',
    barLabel: 'Health & Wellness',
    pillClass: 'bg-[#BE185D] text-white',
    iconColor: 'text-[#E11D48]',
    icon: HeartPulse,
  },
  {
    key: 'Women Empowerment',
    shortLabel: 'Women Empowerment',
    barLabel: 'Women Empowerment',
    pillClass: 'bg-[#A21CAF] text-white',
    iconColor: 'text-[#DB2777]',
    icon: Users,
  },
  {
    key: 'Skill Development',
    shortLabel: 'Skill Development',
    barLabel: 'Skill Development',
    pillClass: 'bg-[#6D28D9] text-white',
    iconColor: 'text-[#16A34A]',
    icon: Sprout,
  },
  {
    key: 'Child Welfare',
    shortLabel: 'Child Welfare',
    barLabel: 'Child Welfare',
    pillClass: 'bg-[#DB2777] text-white',
    iconColor: 'text-[#EA580C]',
    icon: Heart,
  },
  {
    key: 'Environment & Sustainability',
    shortLabel: 'Environment',
    barLabel: 'Environment & Sustainability',
    pillClass: 'bg-[#15803D] text-white',
    iconColor: 'text-[#15803D]',
    icon: Leaf,
  },
  {
    key: 'Divyang Support',
    shortLabel: 'Divyang Support',
    barLabel: 'Divyang Support',
    pillClass: 'bg-[#1D4ED8] text-white',
    iconColor: 'text-[#1D4ED8]',
    icon: Accessibility,
  },
  {
    key: 'Community Development',
    shortLabel: 'Community Development',
    barLabel: 'Community Development',
    pillClass: 'bg-[#B45309] text-white',
    iconColor: 'text-[#D97706]',
    icon: Sparkles,
  },
];

const DEFAULT_PROJECTS: NgoProjectRecord[] = [
  {
    id: 'rural-education-support',
    title: 'Rural Education Support Program',
    category: 'Education',
    status: 'ongoing',
    summary: 'Quality education, study materials and digital learning for rural children.',
    fullDescription:
      'Delivering structured after-school coaching, smart digital classrooms, textbooks, uniforms, and scholarship mentorship to first-generation learners across underserved rural blocks.',
    image: '/assets/cf-education.jpg',
    location: 'Madhya Pradesh & Uttar Pradesh Rural Clusters',
    timeline: 'Jan 2026 – Dec 2026',
    beneficiaries: '1,450+ Rural Students',
    fundedPercent: 72,
    raisedAmount: 720000,
    goalAmount: 1000000,
    suggestedDonation: 1500,
    impactHighlights: [
      '24 community learning centres equipped with digital tablets',
      'Free NCERT books, school bags, and exam kits distributed',
      'Weekly doubt-clearing & scholarship preparation workshops',
    ],
    createdOrder: 12,
  },
  {
    id: 'mobile-health-care-camp',
    title: 'Mobile Health Care Camp',
    category: 'Health & Wellness',
    status: 'ongoing',
    summary: 'Free health check-up, basic treatment and awareness in rural areas.',
    fullDescription:
      'Weekly doctor-led mobile medical vans providing maternal check-ups, eye screening, blood-pressure & diabetes diagnostics, essential generic medicines, and hygiene awareness in remote villages.',
    image: '/assets/cf-health.jpg',
    location: '18 Tribal & Semi-Urban Panchayats',
    timeline: 'Feb 2026 – Jan 2027',
    beneficiaries: '4,200+ Villagers Screened',
    fundedPercent: 64,
    raisedAmount: 512000,
    goalAmount: 800000,
    suggestedDonation: 1000,
    impactHighlights: [
      'Free doctor consultations & basic pathology tests at village doorstep',
      'Cataract screening with referral tie-ups for zero-cost surgery',
      'Iron & nutrition supplements for expectant mothers and children',
    ],
    createdOrder: 11,
  },
  {
    id: 'shg-women-initiative',
    title: 'Self-Help Group (SHG) Initiative',
    category: 'Women Empowerment',
    status: 'ongoing',
    summary: 'Skill training, micro-finance support and livelihood opportunities for women.',
    fullDescription:
      'Empowering rural and semi-urban women with tailoring machines, food-processing training, financial literacy, and cooperative market linkages so every household gains steady independent income.',
    image: '/assets/cf-women-skill.jpg',
    location: 'Gwalior, Morena & Bhind Districts',
    timeline: 'Mar 2026 – Feb 2027',
    beneficiaries: '680+ Women Entrepreneurs',
    fundedPercent: 81,
    raisedAmount: 648000,
    goalAmount: 800000,
    suggestedDonation: 2100,
    impactHighlights: [
      '42 active Women Self-Help Groups formed with bank linkage',
      'Sewing, embroidery & organic spice packaging micro-units launched',
      'Dedicated digital bookkeeping and marketplace onboarding support',
    ],
    createdOrder: 10,
  },
  {
    id: 'support-fatherless-girls',
    title: 'Support for Fatherless Girls',
    category: 'Child Welfare',
    status: 'ongoing',
    summary: 'Scholarship, education and overall development support for fatherless girls.',
    fullDescription:
      'Providing annual school fees, nutrition kits, bicycles, mentorship, and safe academic continuity for single-parent and fatherless girl students from Class 6 to Graduation.',
    image: '/assets/cf-bicycle.jpg',
    location: 'Central & North India Chapters',
    timeline: 'Apr 2026 – Mar 2027',
    beneficiaries: '320+ Girl Scholars',
    fundedPercent: 58,
    raisedAmount: 348000,
    goalAmount: 600000,
    suggestedDonation: 1100,
    impactHighlights: [
      '100% annual tuition fee & exam registration coverage',
      'Monthly ration and personal hygiene kit distribution',
      'Career counseling & computer literacy certification',
    ],
    createdOrder: 9,
  },
  {
    id: 'divyang-mobility-aid-drive',
    title: 'Divyang Assistive & Mobility Drive',
    category: 'Divyang Support',
    status: 'ongoing',
    summary: 'Wheelchairs, hearing aids, tricycles and inclusive skill training for Divyangjan.',
    fullDescription:
      'Distributing customized wheelchairs, motorized tricycles, calipers, and digital hearing aids along with UDID card registration assistance and inclusive vocational guidance.',
    image: '/assets/gallery-health.jpg',
    location: 'Indore, Bhopal & Gwalior Divisions',
    timeline: 'May 2026 – Apr 2027',
    beneficiaries: '260+ Divyang Beneficiaries',
    fundedPercent: 69,
    raisedAmount: 414000,
    goalAmount: 600000,
    suggestedDonation: 2500,
    impactHighlights: [
      'Free physiotherapy & assistive device measurement camps',
      'UDID card & government pension documentation desk',
      'Work-from-home computer & tally skill fellowships',
    ],
    createdOrder: 8,
  },
  {
    id: 'youth-skill-employment',
    title: 'Youth Skill & Employment Program',
    category: 'Skill Development',
    status: 'upcoming',
    summary: 'Vocational training, certification and job placement support.',
    fullDescription:
      'Industry-aligned 90-day bootcamps in solar technician skills, tally & GST accounting, basic web & office automation, and spoken English with direct placement drives.',
    image: '/assets/gallery-skills.jpg',
    location: 'Regional Skill Hubs',
    timeline: 'Launching 15 Jan 2027',
    launchDate: '15 Jan 2027',
    beneficiaries: '500 Youth Target (Batch 1)',
    fundedPercent: 34,
    raisedAmount: 204000,
    goalAmount: 600000,
    suggestedDonation: 1500,
    impactHighlights: [
      'NSQF-aligned certification & hands-on workshop labs',
      'Resume workshops and mock interviews with hiring partners',
      'Zero tuition fee for EWS and rural youth applicants',
    ],
    createdOrder: 7,
  },
  {
    id: 'green-india-plantation',
    title: 'Green India Plantation Drive',
    category: 'Environment & Sustainability',
    status: 'upcoming',
    summary: 'Tree plantation, environment awareness and community participation for a cleaner India.',
    fullDescription:
      'Community-led plantation of 25,000 native fruit and shade saplings across schools, highway belts, and village commons with 2-year geo-tagged watering & survival tracking.',
    image: '/assets/gallery-plantation.jpg',
    location: '50+ Schools & Gram Panchayats',
    timeline: 'Launching 01 Feb 2027',
    launchDate: '01 Feb 2027',
    beneficiaries: '25,000+ Native Saplings',
    fundedPercent: 42,
    raisedAmount: 168000,
    goalAmount: 400000,
    suggestedDonation: 500,
    impactHighlights: [
      'Tree guards and drip-watering kits for high survival rate',
      'Student Eco-Clubs formed in partner government schools',
      'Quarterly survival audit published openly on the portal',
    ],
    createdOrder: 6,
  },
  {
    id: 'clean-water-village-mission',
    title: 'Clean Drinking Water & Sanitation Mission',
    category: 'Community Development',
    status: 'upcoming',
    summary: 'Community RO water stations and school sanitation upgrades in water-scarce villages.',
    fullDescription:
      'Installing solar-powered RO drinking water units and child-friendly handwash stations in drought-prone village schools and community squares.',
    image: '/assets/emergency/relief-team.jpg',
    location: 'Bundelkhand & Chambal Belt',
    timeline: 'Launching 20 Feb 2027',
    launchDate: '20 Feb 2027',
    beneficiaries: '6,000+ Residents Across 8 Villages',
    fundedPercent: 28,
    raisedAmount: 196000,
    goalAmount: 700000,
    suggestedDonation: 2000,
    impactHighlights: [
      'Solar-backed low-maintenance RO filtration kiosks',
      'Village Water Committee trained for local upkeep',
      'Monthly water-quality testing and public reporting',
    ],
    createdOrder: 5,
  },
  {
    id: 'digital-smart-library-2026',
    title: 'Rural Smart Library & Book Bank',
    category: 'Education',
    status: 'completed',
    summary: 'Established 12 free rural libraries with 15,000+ competitive & academic books.',
    fullDescription:
      'Successfully set up 12 solar-lit community study halls and book banks stocked with NCERT, banking, SSC, NEET, and state board reference material, serving students free of cost.',
    image: '/assets/gallery-books.jpg',
    location: '12 Block Headquarters',
    timeline: 'Completed Oct 2026',
    completedDate: 'Oct 2026',
    beneficiaries: '3,800+ Active Library Readers',
    fundedPercent: 100,
    raisedAmount: 550000,
    goalAmount: 550000,
    suggestedDonation: 1000,
    impactHighlights: [
      '15,000+ textbooks & competitive exam guides catalogued',
      '12 solar-powered study rooms open 7 days a week',
      '180+ rural youth cleared state & scholarship exams',
    ],
    createdOrder: 4,
  },
  {
    id: 'winter-blanket-nutrition-drive',
    title: 'Winter Blanket & Nutrition Relief Drive',
    category: 'Community Development',
    status: 'completed',
    summary: 'Distributed 5,200 warm blankets and winter ration kits to vulnerable families.',
    fullDescription:
      'Completed winter relief distribution across night shelters, daily-wage settlements, and elderly homes with woollen blankets, dry ration packs, and hot meal counters.',
    image: '/assets/gallery-classroom.jpg',
    location: '14 Urban & Rural Distribution Points',
    timeline: 'Completed Jan 2026',
    completedDate: 'Jan 2026',
    beneficiaries: '5,200+ Families Supported',
    fundedPercent: 100,
    raisedAmount: 420000,
    goalAmount: 420000,
    suggestedDonation: 500,
    impactHighlights: [
      '5,200 heavy-duty woollen blankets distributed transparently',
      '1,800 monthly family dry-ration kits handed directly to households',
      '100% volunteer-verified field distribution reports',
    ],
    createdOrder: 3,
  },
  {
    id: 'maternal-nutrition-camp-2025',
    title: 'Maternal Health & Anemia Free Camp',
    category: 'Health & Wellness',
    status: 'completed',
    summary: 'Hemoglobin screening, iron supplements and doctor counseling for 2,400 women.',
    fullDescription:
      'Completed a 6-month maternal wellness campaign across 22 villages focused on anemia reduction, safe pregnancy nutrition, and newborn care awareness.',
    image: '/assets/hero-health.jpg',
    location: '22 Rural Primary Centres',
    timeline: 'Completed Nov 2025',
    completedDate: 'Nov 2025',
    beneficiaries: '2,400+ Mothers & Adolescent Girls',
    fundedPercent: 100,
    raisedAmount: 360000,
    goalAmount: 360000,
    suggestedDonation: 1000,
    impactHighlights: [
      '2,400 hemoglobin & nutrition screenings completed',
      '6-month iron, calcium & folic-acid kits provided free',
      'Reduced severe anemia incidence by 41% in follow-up checks',
    ],
    createdOrder: 2,
  },
  {
    id: 'women-tailoring-center-2025',
    title: 'Rural Women Tailoring & Boutique Hub',
    category: 'Women Empowerment',
    status: 'completed',
    summary: 'Trained 310 rural women and distributed 120 sewing machines for self-employment.',
    fullDescription:
      'Completed 3 batches of certified tailoring and garment design training, equipping graduates with sewing machines and uniform stitching orders from local schools.',
    image: '/assets/gallery-women.jpg',
    location: '6 Rural Training Centres',
    timeline: 'Completed Aug 2025',
    completedDate: 'Aug 2025',
    beneficiaries: '310 Certified Women Artisans',
    fundedPercent: 100,
    raisedAmount: 480000,
    goalAmount: 480000,
    suggestedDonation: 1500,
    impactHighlights: [
      '310 women certified with practical tailoring & pattern skills',
      '120 sewing machines gifted to top-performing graduates',
      'Average household income rose by Rs. 6,500/month',
    ],
    createdOrder: 1,
  },
];

function mapCmsCategory(raw?: string): ProjectCategory {
  const val = (raw || '').toLowerCase();
  if (val.includes('health') || val.includes('medical')) return 'Health & Wellness';
  if (val.includes('women') || val.includes('shg')) return 'Women Empowerment';
  if (val.includes('skill') || val.includes('employ') || val.includes('youth')) return 'Skill Development';
  if (val.includes('child') || val.includes('girl')) return 'Child Welfare';
  if (val.includes('env') || val.includes('green') || val.includes('tree')) return 'Environment & Sustainability';
  if (val.includes('divyang') || val.includes('disab')) return 'Divyang Support';
  if (val.includes('comm') || val.includes('relief') || val.includes('water')) return 'Community Development';
  return 'Education';
}

function mapCmsStatus(raw?: string): ProjectStatus {
  const val = (raw || '').toLowerCase();
  if (val.includes('complete') || val.includes('done') || val.includes('closed')) return 'completed';
  if (val.includes('upcom') || val.includes('plan') || val.includes('soon')) return 'upcoming';
  return 'ongoing';
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export const NgoProjectsPage: React.FC<NgoProjectsPageProps> = ({
  orgName,
  cmsProjects,
  mediaUrl = (p) => p,
  onDonate,
}) => {
  const resolveImg = (src: string): string => {
    const trimmed = (src || '').trim();
    if (!trimmed) return '/assets/cf-education.jpg';
    if (trimmed.startsWith('/') || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
      return trimmed;
    }
    return mediaUrl(trimmed);
  };

  const allProjects = useMemo<NgoProjectRecord[]>(() => {
    const custom: NgoProjectRecord[] = (cmsProjects || [])
      .filter((item) => item && item.title && item.title.trim().length > 0)
      .map((item, idx) => {
        const status = mapCmsStatus(item.status);
        const category = mapCmsCategory(item.category);
        const fundedPercent = status === 'completed' ? 100 : status === 'upcoming' ? 35 : 68;
        const goalAmount = 500000;
        const raisedAmount = Math.round((goalAmount * fundedPercent) / 100);
        return {
          id: `cms-project-${idx}-${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          title: item.title.trim(),
          category,
          status,
          summary:
            item.description?.trim() ||
            `Dedicated ${category.toLowerCase()} initiative led by ${orgName}.`,
          fullDescription:
            item.description?.trim() ||
            `Structured ${category.toLowerCase()} initiative implemented by ${orgName} with transparent field reporting and direct community impact.`,
          image: item.imageId?.trim() || item.image?.trim() || '/assets/cf-education.jpg',
          location: item.location?.trim() || 'India (Active Project Chapters)',
          timeline:
            status === 'completed'
              ? 'Completed Project'
              : status === 'upcoming'
                ? 'Upcoming Launch'
                : 'Active / Ongoing',
          beneficiaries: item.impact?.trim() || 'Community Beneficiaries',
          fundedPercent,
          raisedAmount,
          goalAmount,
          suggestedDonation: 1100,
          launchDate: status === 'upcoming' ? 'Launching Soon' : undefined,
          completedDate: status === 'completed' ? 'Completed' : undefined,
          impactHighlights: [
            item.impact?.trim() || 'Verified community outreach & transparent execution',
            'Direct donor updates & 80G tax-exempt donation support',
            `Managed by ${orgName}`,
          ],
          createdOrder: 100 - idx,
        };
      });

    // Avoid duplicating titles if CMS already has identical project names
    const existingTitles = new Set(custom.map((p) => p.title.toLowerCase()));
    const merged = [
      ...custom,
      ...DEFAULT_PROJECTS.filter((p) => !existingTitles.has(p.title.toLowerCase())),
    ];
    return merged;
  }, [cmsProjects, orgName]);

  const [selectedStatuses, setSelectedStatuses] = useState<ProjectStatus[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<ProjectCategory[]>([]);
  const [sortBy, setSortBy] = useState<'latest' | 'funded' | 'status'>('latest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [activeModalProject, setActiveModalProject] = useState<NgoProjectRecord | null>(null);

  const statusCounts = useMemo(() => {
    const counts: Record<ProjectStatus, number> = { ongoing: 0, upcoming: 0, completed: 0 };
    for (const project of allProjects) {
      counts[project.status] += 1;
    }
    return counts;
  }, [allProjects]);

  const categoryCounts = useMemo(() => {
    const counts = {} as Record<ProjectCategory, number>;
    for (const meta of CATEGORY_META) counts[meta.key] = 0;
    for (const project of allProjects) {
      counts[project.category] = (counts[project.category] || 0) + 1;
    }
    return counts;
  }, [allProjects]);

  const filteredProjects = useMemo(() => {
    const list = allProjects.filter((project) => {
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(project.status)) {
        return false;
      }
      if (selectedCategories.length > 0 && !selectedCategories.includes(project.category)) {
        return false;
      }
      return true;
    });

    const statusOrder: Record<ProjectStatus, number> = { ongoing: 0, upcoming: 1, completed: 2 };
    return [...list].sort((a, b) => {
      if (sortBy === 'funded') return b.fundedPercent - a.fundedPercent;
      if (sortBy === 'status') return statusOrder[a.status] - statusOrder[b.status];
      return b.createdOrder - a.createdOrder;
    });
  }, [allProjects, selectedStatuses, selectedCategories, sortBy]);

  const toggleStatus = (status: ProjectStatus) => {
    setSelectedStatuses((prev) =>
      prev.includes(status) ? prev.filter((item) => item !== status) : [...prev, status],
    );
  };

  const toggleCategory = (category: ProjectCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((item) => item !== category) : [...prev, category],
    );
  };

  const handleTopCategoryClick = (category: ProjectCategory) => {
    setSelectedCategories((prev) =>
      prev.length === 1 && prev[0] === category ? [] : [category],
    );
  };

  const resetFilters = () => {
    setSelectedStatuses([]);
    setSelectedCategories([]);
    setSortBy('latest');
  };

  const getCategoryMeta = (category: ProjectCategory) =>
    CATEGORY_META.find((m) => m.key === category) || CATEGORY_META[0];

  return (
    <div className="space-y-5">
      {/* HERO BANNER — Matches Reference Mockup */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-r from-[#EFF6FF] via-white to-[#F0FDF4] shadow-sm">
        {/* Decorative tricolor top-left & top-right waves */}
        <div className="pointer-events-none absolute -left-8 -top-8 h-24 w-40 rounded-full bg-gradient-to-r from-[#F97316]/30 via-white/20 to-[#16A34A]/30 blur-xl" />
        <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-40 rounded-full bg-gradient-to-l from-[#F97316]/30 via-white/20 to-[#16A34A]/30 blur-xl" />

        <div className="relative grid grid-cols-1 items-center gap-4 px-5 py-6 md:grid-cols-[170px_1fr_170px] md:px-7">
          {/* Left Accent Photo */}
          <div className="hidden overflow-hidden rounded-xl border-2 border-white shadow-md md:block">
            <img
              src="/assets/cf-hero-student.jpg"
              alt="Students supported by NGO projects"
              className="h-28 w-full object-cover"
            />
          </div>

          {/* Center Title & Subtitle */}
          <div className="text-center">
            <div className="inline-flex items-center justify-center gap-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D] shadow-xs">
                <Target className="h-6 w-6" />
              </span>
              <h1 className="text-3xl font-black tracking-tight text-[#1E1B4B] sm:text-4xl">
                Available <span className="text-[#15803D]">Projects</span>
              </h1>
            </div>
            <div className="mt-2 flex items-center justify-center gap-2">
              <span className="hidden h-0.5 w-8 rounded-full bg-[#F97316] sm:inline-block" />
              <p className="text-xs font-semibold text-slate-700 sm:text-sm">
                Live Ongoing, Upcoming &amp; Completed Social, Educational and Welfare Projects
              </p>
              <span className="hidden h-0.5 w-8 rounded-full bg-[#F97316] sm:inline-block" />
            </div>

            {/* Quick Status Summary Pills */}
            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedStatuses(['ongoing'])}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  selectedStatuses.length === 1 && selectedStatuses[0] === 'ongoing'
                    ? 'bg-[#15803D] text-white shadow-xs'
                    : 'bg-[#DCFCE7] text-[#166534] hover:bg-[#BBF7D0]'
                }`}
              >
                <span className="h-2 w-2 animate-pulse rounded-full bg-current" />
                Live Ongoing ({statusCounts.ongoing})
              </button>
              <button
                type="button"
                onClick={() => setSelectedStatuses(['upcoming'])}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  selectedStatuses.length === 1 && selectedStatuses[0] === 'upcoming'
                    ? 'bg-[#EA580C] text-white shadow-xs'
                    : 'bg-[#FFEDD5] text-[#C2410C] hover:bg-[#FED7AA]'
                }`}
              >
                <Calendar className="h-3 w-3" />
                Upcoming ({statusCounts.upcoming})
              </button>
              <button
                type="button"
                onClick={() => setSelectedStatuses(['completed'])}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  selectedStatuses.length === 1 && selectedStatuses[0] === 'completed'
                    ? 'bg-[#1E40AF] text-white shadow-xs'
                    : 'bg-[#DBEAFE] text-[#1E40AF] hover:bg-[#BFDBFE]'
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                Completed ({statusCounts.completed})
              </button>
            </div>
          </div>

          {/* Right Accent Photo */}
          <div className="hidden overflow-hidden rounded-xl border-2 border-white shadow-md md:block">
            <img
              src="/assets/gallery-plantation.jpg"
              alt="Environment and plantation initiative"
              className="h-28 w-full object-cover"
            />
          </div>
        </div>

        {/* 8-CATEGORY HORIZONTAL ICON FILTER BAR */}
        <div className="border-t border-slate-200/80 bg-white/95 px-3 py-2.5">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8">
            {CATEGORY_META.map((cat) => {
              const Icon = cat.icon;
              const isSelected = selectedCategories.includes(cat.key);
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => handleTopCategoryClick(cat.key)}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                    isSelected
                      ? 'border-[#5B21B6] bg-[#F5F3FF] shadow-xs'
                      : 'border-transparent bg-slate-50/70 hover:border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${cat.iconColor}`} />
                  <span className="text-[11px] font-bold leading-tight text-slate-800">
                    {cat.barLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* MAIN CONTENT: LEFT SIDEBAR + PROJECT CARDS GRID */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[260px_1fr]">
        {/* LEFT FILTER SIDEBAR */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-20">
          <div className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] px-3.5 py-2.5 text-white shadow-xs">
            <Filter className="h-4 w-4" />
            <span className="text-sm font-extrabold tracking-wide">Filter Projects</span>
          </div>

          {/* Project Status */}
          <div className="mt-4 border-b border-slate-100 pb-4">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#1E1B4B]">
              Project Status
            </h2>
            <div className="mt-2.5 space-y-2">
              {(
                [
                  { id: 'ongoing' as const, label: 'Ongoing Projects', count: statusCounts.ongoing },
                  { id: 'upcoming' as const, label: 'Upcoming Projects', count: statusCounts.upcoming },
                  { id: 'completed' as const, label: 'Completed Projects', count: statusCounts.completed },
                ]
              ).map((item) => {
                const checked = selectedStatuses.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleStatus(item.id)}
                        className="h-4 w-4 rounded border-slate-300 text-[#15803D] focus:ring-[#15803D]"
                      />
                      <span>{item.label}</span>
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                      {item.count}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Project Category */}
          <div className="mt-4">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#1E1B4B]">
              Project Category
            </h2>
            <div className="mt-2.5 space-y-1.5">
              {CATEGORY_META.map((cat) => {
                const checked = selectedCategories.includes(cat.key);
                return (
                  <label
                    key={cat.key}
                    className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCategory(cat.key)}
                        className="h-4 w-4 rounded border-slate-300 text-[#5B21B6] focus:ring-[#5B21B6]"
                      />
                      <span className="truncate">{cat.shortLabel}</span>
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                      {categoryCounts[cat.key] || 0}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:opacity-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Filter</span>
          </button>
        </aside>

        {/* RIGHT PROJECTS AREA */}
        <section className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B21B6]">
                <Target className="h-4 w-4" />
              </span>
              <h2 className="text-base font-black text-[#1E1B4B] sm:text-lg">
                Available Projects ({filteredProjects.length})
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                <label htmlFor="ngo-projects-sort">Sort By:</label>
                <select
                  id="ngo-projects-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'latest' | 'funded' | 'status')}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:border-[#5B21B6] focus:outline-none"
                >
                  <option value="latest">Latest First</option>
                  <option value="funded">Highest Funded</option>
                  <option value="status">Project Status</option>
                </select>
              </div>

              <div className="inline-flex overflow-hidden rounded-lg border border-slate-300">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={`p-1.5 transition ${
                    viewMode === 'grid'
                      ? 'bg-[#5B21B6] text-white'
                      : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`p-1.5 transition ${
                    viewMode === 'list'
                      ? 'bg-[#5B21B6] text-white'
                      : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Empty State */}
          {filteredProjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-sm font-bold text-slate-700">
                No projects match the selected filters.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-extrabold text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Show All Projects
              </button>
            </div>
          ) : (
            <div
              className={
                viewMode === 'grid'
                  ? 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'
                  : 'space-y-4'
              }
            >
              {filteredProjects.map((project) => {
                const catMeta = getCategoryMeta(project.category);
                const CatIcon = catMeta.icon;
                const statusBadge =
                  project.status === 'ongoing'
                    ? {
                        label: 'Ongoing',
                        badgeClass: 'bg-[#15803D] text-white',
                        dotClass: 'bg-[#86EFAC] animate-pulse',
                      }
                    : project.status === 'upcoming'
                      ? {
                          label: 'Upcoming',
                          badgeClass: 'bg-[#EA580C] text-white',
                          dotClass: 'bg-[#FED7AA]',
                        }
                      : {
                          label: 'Completed',
                          badgeClass: 'bg-[#1E40AF] text-white',
                          dotClass: 'bg-[#93C5FD]',
                        };

                return (
                  <article
                    key={project.id}
                    className={`flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                      viewMode === 'list' ? 'sm:flex-row' : ''
                    }`}
                  >
                    {/* Card Body */}
                    <div className={`flex flex-1 flex-col p-3.5 ${viewMode === 'list' ? 'sm:flex-row sm:gap-4' : ''}`}>
                      {/* Image */}
                      <div
                        className={`relative overflow-hidden rounded-xl bg-slate-100 ${
                          viewMode === 'list'
                            ? 'h-44 w-full shrink-0 sm:h-auto sm:w-52'
                            : 'h-40 w-full'
                        }`}
                      >
                        <img
                          src={resolveImg(project.image)}
                          alt={project.title}
                          className="h-full w-full object-cover transition duration-300 hover:scale-105"
                        />
                        <span
                          className={`absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold shadow-xs ${statusBadge.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dotClass}`} />
                          {statusBadge.label}
                        </span>
                      </div>

                      {/* Details */}
                      <div className="mt-3 flex flex-1 flex-col justify-between sm:mt-0">
                        <div>
                          <div className="mt-0 flex flex-wrap items-center justify-between gap-1.5 sm:mt-1">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${catMeta.pillClass}`}
                            >
                              <CatIcon className="h-3 w-3" />
                              {catMeta.shortLabel}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                              <MapPin className="h-3 w-3 text-[#15803D]" />
                              {project.location.split(',')[0]}
                            </span>
                          </div>

                          <h3 className="mt-2 text-sm font-black leading-snug text-[#1E1B4B]">
                            {project.title}
                          </h3>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                            {project.summary}
                          </p>
                        </div>

                        {/* Progress / Launch / Completed Bar */}
                        <div className="mt-3">
                          {project.status === 'upcoming' ? (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] font-bold text-[#C2410C]">
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3.5 w-3.5" />
                                  Launch: {project.launchDate || project.timeline}
                                </span>
                                <span>{project.fundedPercent}% Pledged</span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-orange-100">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#F97316] to-[#FB923C]"
                                  style={{ width: `${project.fundedPercent}%` }}
                                />
                              </div>
                            </div>
                          ) : project.status === 'completed' ? (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] font-bold text-[#1E40AF]">
                                <span className="inline-flex items-center gap-1">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  100% Completed ({project.completedDate || 'Done'})
                                </span>
                                <span>{project.beneficiaries.split(' ')[0]}</span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-blue-100">
                                <div className="h-full w-full rounded-full bg-gradient-to-r from-[#1D4ED8] to-[#2563EB]" />
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] font-extrabold text-[#15803D]">
                                <span>{project.fundedPercent}% Funded</span>
                                <span className="font-semibold text-slate-500">
                                  {formatInr(project.raisedAmount)} / {formatInr(project.goalAmount)}
                                </span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-100">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#16A34A] to-[#22C55E]"
                                  style={{ width: `${project.fundedPercent}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action Footer — Every Project has View Details + Donate Now */}
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                      <button
                        type="button"
                        onClick={() => setActiveModalProject(project)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] px-3 py-2 text-[11px] font-extrabold text-white shadow-xs transition hover:opacity-95"
                      >
                        <span>View Details</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDonate(project.suggestedDonation)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-[#15803D] to-[#16A34A] px-3 py-2 text-[11px] font-extrabold text-white shadow-xs transition hover:brightness-110"
                      >
                        <Heart className="h-3.5 w-3.5 fill-white/30" />
                        <span>Donate Now</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* PROJECT DETAILS MODAL */}
      {activeModalProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeModalProject.title || 'Project Details'}
          tabIndex={-1}
          onKeyDown={(e) => { if (e.key === 'Escape') setActiveModalProject(null); }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={() => setActiveModalProject(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-52 w-full bg-slate-100">
              <img
                src={resolveImg(activeModalProject.image)}
                alt={activeModalProject.title}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setActiveModalProject(null)}
                aria-label="Close project details"
                className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-md transition hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="absolute bottom-3 left-3 flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold shadow-xs ${
                    getCategoryMeta(activeModalProject.category).pillClass
                  }`}
                >
                  {activeModalProject.category}
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold text-white shadow-xs ${
                    activeModalProject.status === 'ongoing'
                      ? 'bg-[#15803D]'
                      : activeModalProject.status === 'upcoming'
                        ? 'bg-[#EA580C]'
                        : 'bg-[#1E40AF]'
                  }`}
                >
                  {activeModalProject.status === 'ongoing'
                    ? 'Live Ongoing Project'
                    : activeModalProject.status === 'upcoming'
                      ? 'Upcoming Project'
                      : 'Completed Project'}
                </span>
              </div>
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              <div>
                <h2 className="text-xl font-black text-[#1E1B4B]">{activeModalProject.title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {activeModalProject.fullDescription}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Location
                  </div>
                  <div className="mt-1 text-xs font-extrabold text-slate-800">
                    {activeModalProject.location}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Timeline
                  </div>
                  <div className="mt-1 text-xs font-extrabold text-slate-800">
                    {activeModalProject.timeline}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Impact Reach
                  </div>
                  <div className="mt-1 text-xs font-extrabold text-slate-800">
                    {activeModalProject.beneficiaries}
                  </div>
                </div>
              </div>

              {/* Funding Progress */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#166534]">
                  <span>
                    {activeModalProject.fundedPercent}% Funded ({formatInr(activeModalProject.raisedAmount)} raised)
                  </span>
                  <span>Goal: {formatInr(activeModalProject.goalAmount)}</span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-emerald-200/80">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#15803D] to-[#22C55E]"
                    style={{ width: `${activeModalProject.fundedPercent}%` }}
                  />
                </div>
              </div>

              {/* Key Highlights */}
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#1E1B4B]">
                  Key Project Highlights
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {activeModalProject.impactHighlights.map((highlight, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                      <span>{highlight}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Modal Donate CTA */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <div className="text-xs text-slate-600">
                  Suggested contribution:{' '}
                  <strong className="text-[#15803D]">
                    {formatInr(activeModalProject.suggestedDonation)}
                  </strong>{' '}
                  (80G receipt available)
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModalProject(null)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const amt = activeModalProject.suggestedDonation;
                      setActiveModalProject(null);
                      onDonate(amt);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#15803D] to-[#16A34A] px-5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110"
                  >
                    <Heart className="h-3.5 w-3.5 fill-white/30" />
                    <span>Donate to This Project</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

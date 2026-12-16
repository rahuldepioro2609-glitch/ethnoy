// ELTNOY Technology Corporate SaaS Homepage — Modern Purple & Indigo Visual Design
import React from 'react';
import {
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  ClipboardCheck,
  Cloud,
  Cpu,
  GraduationCap,
  IdCard,
  IndianRupee,
  Landmark,
  Laptop,
  Layers,
  Mail,
  Network,
  Phone,
  Play,
  PlayCircle,
  Rocket,
  School,
  Settings,
  ShieldCheck,
  Smartphone,
  Sprout,
  Users,
  Video,
} from 'lucide-react';
import type { ExamItem, NoticeItem } from '../data/portalData';

export interface PublicHomeProps {
  examinations: ExamItem[];
  notices: NoticeItem[];
  noticeLoadError: string | null;
  instituteListings: Record<string, unknown>[];
  filterExamId?: string;
  isAuthenticated: boolean;
  onOpenExamApply: (exam: ExamItem) => void;
  onOpenNotice: (notice: NoticeItem) => void;
  onOpenAdmitCard: () => void;
  onOpenResults: () => void;
  onOpenAnswerKey: () => void;
  onOpenMockExam: () => void;
  onOpenCenterLocator: () => void;
  onOpenGrievance: () => void;
  onCandidateEntry: () => void;
  onInstituteEntry: () => void;
  onNavigate: (path: string) => void;
}

const HERO_TILES = [
  {
    title: 'NGO ERP',
    subtitle: 'For Social Organisations',
    icon: Users,
    tileClass:
      'from-emerald-500/40 via-emerald-700/55 to-emerald-950/75 border-emerald-400/70 shadow-[0_0_24px_rgba(16,185,129,0.32)]',
    iconBg: 'bg-emerald-400/25 text-emerald-100',
    target: 'solutions',
  },
  {
    title: 'School ERP',
    subtitle: 'For Schools & Institutions',
    icon: School,
    tileClass:
      'from-blue-500/40 via-blue-700/55 to-indigo-950/75 border-blue-400/70 shadow-[0_0_24px_rgba(59,130,246,0.32)]',
    iconBg: 'bg-blue-400/25 text-blue-100',
    target: 'solutions',
  },
  {
    title: 'LMS',
    subtitle: 'Learning Management',
    icon: Layers,
    tileClass:
      'from-purple-500/45 via-violet-700/60 to-purple-950/80 border-purple-400/75 shadow-[0_0_24px_rgba(168,85,247,0.36)]',
    iconBg: 'bg-purple-400/25 text-purple-100',
    target: 'solutions',
  },
  {
    title: 'Live Meet',
    subtitle: 'Virtual Classes & Meetings',
    icon: Video,
    tileClass:
      'from-amber-500/40 via-orange-700/55 to-amber-950/75 border-amber-400/70 shadow-[0_0_24px_rgba(245,158,11,0.32)]',
    iconBg: 'bg-amber-400/25 text-amber-100',
    target: '/live-meet',
  },
  {
    title: 'Online Exam',
    subtitle: 'Create, Conduct & Evaluate Exams',
    icon: ClipboardCheck,
    tileClass:
      'from-pink-500/40 via-fuchsia-700/55 to-purple-950/75 border-pink-400/70 shadow-[0_0_24px_rgba(236,72,153,0.34)]',
    iconBg: 'bg-pink-400/25 text-pink-100',
    target: 'solutions',
  },
];

const HERO_SHOWCASE_PANELS = [
  {
    title: 'NGO',
    subtitle: 'Solutions',
    image: '/assets/gallery-books.jpg',
    imgPosition: 'object-center',
    icon: Sprout,
    gradient: 'from-emerald-700/95 via-emerald-600/80 to-transparent',
    badgeBg: 'bg-emerald-600/90',
  },
  {
    title: 'School',
    subtitle: 'Solutions',
    image: '/assets/gallery-classroom.jpg',
    imgPosition: 'object-top',
    icon: BookOpen,
    gradient: 'from-blue-700/95 via-blue-600/80 to-transparent',
    badgeBg: 'bg-blue-600/90',
  },
  {
    title: 'Academy',
    subtitle: 'Solutions',
    image: '/assets/academy/slide-3.jpg',
    imgPosition: 'object-[26%_top]',
    icon: GraduationCap,
    gradient: 'from-amber-600/95 via-orange-500/80 to-transparent',
    badgeBg: 'bg-amber-500/90',
  },
  {
    title: 'AI',
    subtitle: 'Powered',
    image: '/assets/gallery-skills.jpg',
    imgPosition: 'object-center',
    icon: Cpu,
    gradient: 'from-purple-800/95 via-violet-700/80 to-transparent',
    badgeBg: 'bg-purple-700/90',
  },
];

const PLATFORM_STATS = [
  { value: '5,000+', label: 'Institutions Onboarded', icon: Landmark },
  { value: '20 Lakh+', label: 'Students', icon: Users },
  { value: '2 Lakh+', label: 'Teachers & Staff', icon: GraduationCap },
  { value: '75 Lakh+', label: 'Exams Conducted', icon: ClipboardCheck },
  { value: '10 Lakh+', label: 'Live Sessions', icon: PlayCircle },
  { value: '99.9%', label: 'Uptime & Secure', icon: ShieldCheck },
];

const COMPREHENSIVE_SOLUTIONS = [
  {
    title: 'NGO ERP',
    desc: 'Digitize your NGO operations, projects, volunteers, donations & impact reports.',
    image: '/assets/gallery-books.jpg',
    imgPosition: 'object-center',
    titleColor: 'text-[#15803D]',
    arrowBg: 'bg-[#16A34A] hover:bg-[#15803D]',
    borderAccent: 'hover:border-emerald-300',
    route: '/visitor-enquiry',
  },
  {
    title: 'School ERP',
    desc: 'Manage admissions, fees, attendance, academics, transport, staff & more.',
    image: '/assets/academy/slide-5.jpg',
    imgPosition: 'object-[78%_center]',
    titleColor: 'text-[#1D4ED8]',
    arrowBg: 'bg-[#2563EB] hover:bg-[#1D4ED8]',
    borderAccent: 'hover:border-blue-300',
    route: '/visitor-enquiry',
  },
  {
    title: 'LMS',
    desc: 'Create, deliver and track online courses, assignments & learning.',
    image: '/assets/gallery-skills.jpg',
    imgPosition: 'object-center',
    titleColor: 'text-[#6D28D9]',
    arrowBg: 'bg-[#7C3AED] hover:bg-[#6D28D9]',
    borderAccent: 'hover:border-purple-300',
    route: '/live-eclass',
    overlayBadge: 'play',
  },
  {
    title: 'Live Meet',
    desc: 'Conduct interactive, real-time online classes, training & meetings.',
    image: '/assets/gallery-classroom.jpg',
    imgPosition: 'object-center',
    titleColor: 'text-[#EA580C]',
    arrowBg: 'bg-[#F97316] hover:bg-[#EA580C]',
    borderAccent: 'hover:border-orange-300',
    route: '/live-meet',
    overlayBadge: 'live',
  },
  {
    title: 'Online Exam',
    desc: 'Create tests, schedule exams, auto-evaluation & instant results.',
    image: '/assets/eltnoy-cbt-lab.jpg',
    imgPosition: 'object-center',
    titleColor: 'text-[#C026D3]',
    arrowBg: 'bg-[#D946EF] hover:bg-[#C026D3]',
    borderAccent: 'hover:border-fuchsia-300',
    route: '/visitor-enquiry',
  },
];

const CAPABILITY_BADGES = [
  { label: 'Secure & Scalable', icon: ShieldCheck },
  { label: 'Cloud Based', icon: Cloud },
  { label: 'Multi-Tenant', icon: Layers },
  { label: 'Mobile Ready', icon: Smartphone },
  { label: 'Customizable', icon: Settings },
  { label: 'Reports & Analytics', icon: BarChart3 },
  { label: 'Quick Deployment', icon: Rocket },
];

const FEATURE_MODULES = [
  { label: 'Member Management', icon: Users, color: 'text-purple-700', bg: 'bg-purple-50 border-purple-100' },
  { label: 'Student Management', icon: GraduationCap, color: 'text-indigo-700', bg: 'bg-indigo-50 border-indigo-100' },
  { label: 'Fees & Finance', icon: IndianRupee, color: 'text-amber-600', bg: 'bg-amber-50 border-amber-100' },
  { label: 'LMS (e-Learning)', icon: Laptop, color: 'text-violet-700', bg: 'bg-violet-50 border-violet-100' },
  { label: 'Online Examination', icon: ClipboardCheck, color: 'text-fuchsia-700', bg: 'bg-fuchsia-50 border-fuchsia-100' },
  { label: 'Live Meet & Webinar', icon: Video, color: 'text-orange-600', bg: 'bg-orange-50 border-orange-100' },
  { label: 'ID Card & Certificate', icon: IdCard, color: 'text-indigo-700', bg: 'bg-indigo-50 border-indigo-100' },
  { label: 'Reports & Analytics', icon: BarChart3, color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-100' },
  { label: 'Notice & Communication', icon: Bell, color: 'text-rose-600', bg: 'bg-rose-50 border-rose-100' },
  { label: 'Project & CSR Management', icon: Settings, color: 'text-blue-700', bg: 'bg-blue-50 border-blue-100' },
  { label: 'Multi-Tenant Platform', icon: Network, color: 'text-purple-700', bg: 'bg-purple-50 border-purple-100' },
  { label: 'AI Assistant & Live Chat', icon: Bot, color: 'text-violet-700', bg: 'bg-violet-50 border-violet-100' },
];

const ELTNOY_INTERNAL_JOBS = [
  {
    title: 'Full-Stack Web Developer (React / Node.js)',
    department: 'ELTNOY Product Engineering',
    type: 'Full-Time · Remote / On-Site',
    summary: 'Build and scale ELTNOY NGO ERP, School ERP, LMS, and Live Meet web platforms.',
  },
  {
    title: 'UI/UX & Web Designer',
    department: 'ELTNOY Design Studio',
    type: 'Full-Time · Hybrid',
    summary: 'Design responsive institutional websites, dashboards, certificates, and ID templates.',
  },
  {
    title: 'Client Onboarding & Support Executive',
    department: 'ELTNOY Customer Success',
    type: 'Full-Time · On-Site / Hybrid',
    summary: 'Guide NGOs, schools, and coaching partners through ERP setup, training, and live support.',
  },
  {
    title: 'Business Development Executive (SaaS)',
    department: 'ELTNOY Growth Team',
    type: 'Full-Time · Field & Inside Sales',
    summary: 'Conduct product demos and partner with schools, NGOs, and educational institutions across India.',
  },
];

export const PublicHome: React.FC<PublicHomeProps> = (p) => {
  return (
    <div className="bg-[#FAF8FF]">
      {/* ===================================================================== */}
      {/* 1. HERO SECTION — Royal Purple/Indigo Left + 4 Slanted Photo Strips  */}
      {/* ===================================================================== */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#130A42] via-[#261170] to-[#3B1999] text-white">
        {/* Subtle luminous magenta/violet glow */}
        <div
          className="pointer-events-none absolute -left-24 top-10 h-80 w-80 rounded-full bg-fuchsia-600/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute left-1/3 bottom-0 h-72 w-72 rounded-full bg-violet-500/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative mx-auto max-w-[1440px]">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.03fr)_minmax(0,0.97fr)]">
            {/* LEFT COLUMN: Headline, Subtitle, 5 Glowing Feature Tiles, 2 CTAs */}
            <div className="relative z-10 px-4 pt-9 pb-16 sm:px-6 lg:px-8 lg:pt-11 lg:pb-24">
              <h1 className="text-[30px] font-black leading-[1.12] tracking-tight text-white sm:text-[40px] xl:text-[46px]">
                <span className="block">One Digital Platform for</span>
                <span className="mt-0.5 block text-[#FFD426]">NGOs, Schools &amp; Academies</span>
              </h1>

              {/* Subtitle with bright gold left bar */}
              <div className="mt-4 flex items-stretch gap-3 max-w-xl">
                <span className="w-1 shrink-0 rounded-full bg-[#FFD426]" aria-hidden="true" />
                <p className="text-sm font-medium leading-6 text-purple-100/95 sm:text-[15.5px]">
                  Manage, Teach, Learn, Meet and Conduct Exams Online — All in One Secure &amp;
                  Scalable Platform by <strong className="font-black text-[#FFD426]">ELTNOY.</strong>
                </p>
              </div>

              {/* 5 Glowing Solution Tiles */}
              <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {HERO_TILES.map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <button
                      key={tile.title}
                      type="button"
                      onClick={() => {
                        if (tile.target.startsWith('/')) {
                          p.onNavigate(tile.target);
                        } else {
                          document.getElementById('eltnoy-solutions')?.scrollIntoView({ behavior: 'smooth' });
                        }
                      }}
                      className={`group flex flex-col items-center justify-start rounded-2xl border bg-gradient-to-b ${tile.tileClass} px-2.5 py-3 text-center backdrop-blur-md transition duration-200 hover:-translate-y-1 hover:brightness-110 cursor-pointer`}
                    >
                      <span
                        className={`grid h-10 w-10 place-items-center rounded-xl ${tile.iconBg} transition-transform group-hover:scale-110`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="mt-2 text-[13px] font-extrabold leading-tight text-white">
                        {tile.title}
                      </span>
                      <span className="mt-1 text-[10px] font-medium leading-tight text-white/85">
                        {tile.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 2 Primary CTA Buttons */}
              <div className="mt-6 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={p.onInstituteEntry}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FFD426] via-[#FFC414] to-[#FFA800] px-6 py-3 text-sm font-black text-[#1B0C47] shadow-[0_8px_24px_rgba(255,196,20,0.4)] transition hover:-translate-y-0.5 hover:brightness-105 sm:text-[15px] cursor-pointer"
                >
                  <Rocket className="h-4 w-4 stroke-[2.5]" />
                  <span>Get Started Free</span>
                  <ArrowRight className="h-4 w-4 stroke-[2.5]" />
                </button>

                <button
                  type="button"
                  onClick={() => p.onNavigate('/visitor-enquiry')}
                  className="inline-flex items-center gap-2 rounded-full border-2 border-white/60 bg-white/10 px-6 py-2.5 text-sm font-extrabold text-white backdrop-blur-sm transition hover:bg-white/20 sm:text-[15px] cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-white text-white" />
                  <span>Request a Demo</span>
                </button>
              </div>
            </div>

            {/* RIGHT COLUMN: 4 Diagonal Slanted Photo Showcase Panels (Desktop) */}
            <div className="relative hidden lg:block min-h-[430px] overflow-hidden">
              {/* Slanted diagonal strips container */}
              <div className="absolute inset-y-0 -right-12 left-2 flex gap-1.5">
                {HERO_SHOWCASE_PANELS.map((panel) => {
                  const Icon = panel.icon;
                  return (
                    <div
                      key={panel.title}
                      className="group relative flex-1 -skew-x-[13deg] overflow-hidden border-l-[3px] border-white/75 shadow-2xl first:border-l-[4px] first:border-amber-300/90"
                    >
                      <img
                        src={panel.image}
                        alt={`${panel.title} ${panel.subtitle}`}
                        className={`h-full w-[138%] max-w-none -translate-x-[14%] skew-x-[13deg] object-cover ${panel.imgPosition} transition duration-500 group-hover:scale-105`}
                      />
                      {/* Colored bottom gradient overlay */}
                      <div
                        className={`pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t ${panel.gradient}`}
                      />
                      {/* Bottom badge label */}
                      <div className="absolute bottom-14 left-3 right-3 skew-x-[13deg] flex items-center gap-2 text-white drop-shadow">
                        <span
                          className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${panel.badgeBg} ring-1 ring-white/40`}
                        >
                          <Icon className="h-4 w-4 text-white" />
                        </span>
                        <div className="leading-tight">
                          <span className="block text-[14px] font-black">{panel.title}</span>
                          <span className="block text-[11px] font-semibold text-white/95">
                            {panel.subtitle}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Mobile / Tablet Compact 2x2 Photo Showcase */}
            <div className="grid grid-cols-2 gap-2.5 px-4 pb-16 sm:grid-cols-4 sm:px-6 lg:hidden">
              {HERO_SHOWCASE_PANELS.map((panel) => {
                const Icon = panel.icon;
                return (
                  <div
                    key={panel.title}
                    className="relative h-36 overflow-hidden rounded-2xl border border-white/25 shadow-lg"
                  >
                    <img
                      src={panel.image}
                      alt={`${panel.title} ${panel.subtitle}`}
                      className={`h-full w-full object-cover ${panel.imgPosition}`}
                    />
                    <div className={`absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t ${panel.gradient}`} />
                    <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 text-white">
                      <span className={`grid h-6 w-6 place-items-center rounded-md ${panel.badgeBg}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="leading-none">
                        <span className="block text-xs font-black">{panel.title}</span>
                        <span className="block text-[10px] text-white/90">{panel.subtitle}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 2. FLOATING OVERLAP 6-METRIC STATS BAR                               */}
      {/* ===================================================================== */}
      <section
        aria-label="ELTNOY Platform Impact Metrics"
        className="relative z-20 mx-auto -mt-10 max-w-[1380px] px-4 sm:-mt-11 sm:px-6 lg:px-8"
      >
        <div className="rounded-3xl border border-purple-200/80 bg-gradient-to-r from-[#F3ECFF] via-white to-[#F3ECFF] px-4 py-3.5 shadow-[0_14px_38px_rgba(35,16,89,0.14)] backdrop-blur-md lg:rounded-full lg:px-6 lg:py-4">
          <div className="grid grid-cols-2 gap-y-3 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-purple-200/80">
            {PLATFORM_STATS.map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="flex items-center justify-start gap-2.5 px-2.5 sm:justify-center lg:px-3"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-purple-100/80 text-[#3B1999]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-base font-black leading-none text-[#1B0C47] sm:text-lg">
                      {stat.value}
                    </p>
                    <p className="mt-1 truncate text-[11px] font-semibold text-slate-600">
                      {stat.label}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 3. OUR COMPREHENSIVE DIGITAL SOLUTIONS + 7 CAPABILITY BADGES          */}
      {/* ===================================================================== */}
      <div className="mx-auto max-w-[1440px] space-y-12 px-4 py-10 sm:px-6 lg:px-8">
        <section id="eltnoy-solutions" aria-labelledby="solutions-heading" className="scroll-mt-24">
          {/* Centered Heading with Side Lines */}
          <div className="flex items-center justify-center gap-3 text-center">
            <span className="hidden h-px w-16 bg-gradient-to-r from-transparent to-purple-400 sm:block" aria-hidden="true" />
            <h2
              id="solutions-heading"
              className="text-2xl font-black tracking-tight text-[#160B3B] sm:text-[30px]"
            >
              Our <span className="text-[#6D28D9]">Comprehensive</span> Digital Solutions
            </h2>
            <span className="hidden h-px w-16 bg-gradient-to-l from-transparent to-purple-400 sm:block" aria-hidden="true" />
          </div>

          {/* 5 Solution Cards with Left Thumbnail + Colored Arrow Button */}
          <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
            {COMPREHENSIVE_SOLUTIONS.map((sol) => (
              <button
                key={sol.title}
                type="button"
                onClick={() => p.onNavigate(sol.route)}
                className={`group relative flex items-stretch gap-3 rounded-2xl border border-purple-100/90 bg-white p-2.5 text-left shadow-[0_6px_22px_rgba(35,16,89,0.06)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(35,16,89,0.12)] ${sol.borderAccent} cursor-pointer`}
              >
                {/* Left Thumbnail */}
                <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:w-28 xl:w-[96px]">
                  <img
                    src={sol.image}
                    alt={sol.title}
                    loading="lazy"
                    className={`h-full w-full object-cover ${sol.imgPosition} transition duration-300 group-hover:scale-105`}
                  />
                  {sol.overlayBadge === 'play' && (
                    <span className="absolute inset-0 grid place-items-center bg-purple-900/25">
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-[#7C3AED] text-white shadow-md">
                        <Play className="h-3.5 w-3.5 fill-white ml-0.5" />
                      </span>
                    </span>
                  )}
                  {sol.overlayBadge === 'live' && (
                    <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-orange-600 px-1.5 py-0.5 text-[9px] font-black uppercase text-white shadow">
                      <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                      Live
                    </span>
                  )}
                </div>

                {/* Right Text + Bottom-Right Arrow */}
                <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5 pr-1">
                  <div>
                    <h3 className={`text-[16px] font-black leading-tight ${sol.titleColor}`}>
                      {sol.title}
                    </h3>
                    <p className="mt-1.5 text-[11.5px] font-medium leading-[1.45] text-slate-600 line-clamp-4">
                      {sol.desc}
                    </p>
                  </div>
                  <div className="mt-2 flex justify-end">
                    <span
                      className={`grid h-6 w-6 place-items-center rounded-full text-white shadow-xs transition-transform group-hover:translate-x-0.5 ${sol.arrowBg}`}
                    >
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* 7 Trust / Capability Icons Inline Strip */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 rounded-2xl border border-purple-100/80 bg-white/80 px-5 py-3.5 shadow-2xs lg:justify-between">
            {CAPABILITY_BADGES.map((badge) => {
              const Icon = badge.icon;
              return (
                <div
                  key={badge.label}
                  className="inline-flex items-center gap-2 text-xs font-extrabold text-[#1E1048] sm:text-[13px]"
                >
                  <Icon className="h-4.5 w-4.5 text-[#3B1999] shrink-0" aria-hidden="true" />
                  <span>{badge.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* ===================================================================== */}
        {/* 4. KEY FEATURES & MODULES (12 TILES — Harmonized Purple Theme)        */}
        {/* ===================================================================== */}
        <section id="eltnoy-modules" aria-labelledby="modules-heading" className="scroll-mt-24">
          <div className="flex items-center justify-center gap-3 text-center">
            <span className="h-0.5 w-10 rounded-full bg-purple-500 sm:w-16" aria-hidden="true" />
            <h2 id="modules-heading" className="text-xl font-black tracking-tight text-[#160B3B] sm:text-2xl">
              Key Features &amp; <span className="text-[#6D28D9]">ERP Modules</span>
            </h2>
            <span className="h-0.5 w-10 rounded-full bg-purple-500 sm:w-16" aria-hidden="true" />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {FEATURE_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.label}
                  type="button"
                  onClick={() => p.onNavigate('/visitor-enquiry')}
                  className="group flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-purple-100 bg-white px-3 py-5 text-center shadow-xs transition hover:-translate-y-0.5 hover:border-purple-300 hover:shadow-md cursor-pointer"
                >
                  <span
                    className={`grid h-11 w-11 place-items-center rounded-xl border ${mod.bg} ${mod.color} transition-transform group-hover:scale-110`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-extrabold leading-snug text-[#1B0C47] sm:text-[13px]">
                    {mod.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* ===================================================================== */}
        {/* 5. CAREERS AT ELTNOY TECHNOLOGY (Internal Team Only)                  */}
        {/* ===================================================================== */}
        <section
          id="eltnoy-careers"
          aria-labelledby="careers-heading"
          className="scroll-mt-24 rounded-3xl border border-purple-200/80 bg-white p-6 shadow-sm sm:p-8"
        >
          <div className="flex flex-col justify-between gap-4 border-b border-purple-100 pb-5 md:flex-row md:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#5B21B6]">
                <Briefcase className="h-3.5 w-3.5" />
                Careers at ELTNOY Technology · Internal Team Only
              </span>
              <h2 id="careers-heading" className="mt-2 text-2xl font-black text-[#160B3B]">
                Join the ELTNOY Technology Team
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">
                Openings listed here are exclusively for ELTNOY Technology&apos;s own employees and
                engineering/operations team — client organization vacancies are hosted separately on
                their respective portals.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href="mailto:support@eltnoy.com?subject=Career%20Application%20-%20ELTNOY%20Technology"
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#5B21B6] to-[#7C3AED] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:brightness-110 sm:text-sm"
              >
                <Mail className="h-4 w-4" />
                <span>Apply via Email</span>
              </a>
              <a
                href="tel:08062180615"
                className="inline-flex items-center gap-2 rounded-full border border-purple-200 bg-purple-50 px-4 py-2.5 text-xs font-bold text-[#1B0C47] transition hover:bg-purple-100 sm:text-sm"
              >
                <Phone className="h-4 w-4 text-[#5B21B6]" />
                <span>IVR: 08062180615</span>
              </a>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {ELTNOY_INTERNAL_JOBS.map((job) => (
              <article
                key={job.title}
                className="flex flex-col justify-between rounded-2xl border border-purple-100 bg-[#FAF8FF] p-4 transition hover:border-purple-300 hover:bg-white hover:shadow-sm"
              >
                <div>
                  <span className="inline-block rounded-md bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-[#5B21B6]">
                    {job.department}
                  </span>
                  <h3 className="mt-2 text-sm font-black text-[#160B3B]">{job.title}</h3>
                  <p className="mt-1 text-[11px] font-semibold text-emerald-700">{job.type}</p>
                  <p className="mt-2 text-xs leading-5 text-slate-600">{job.summary}</p>
                </div>
                <a
                  href={`mailto:support@eltnoy.com?subject=${encodeURIComponent(`Application for ${job.title}`)}`}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-[#5B21B6] hover:underline"
                >
                  <span>Send Resume to HR</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

// ELTNOY Technology Corporate SaaS Homepage (Zero client job forms, exams, news, or admit cards).
import React from 'react';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  GraduationCap,
  Handshake,
  Headphones,
  IdCard,
  IndianRupee,
  Laptop,
  Mail,
  Network,
  Phone,
  Play,
  Rocket,
  School,
  Settings,
  ShieldCheck,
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

const CORE_SOLUTIONS = [
  {
    title: 'NGO ERP',
    desc: 'Membership, Projects, Donations, Volunteers, CSR, Reporting & Complete NGO Management.',
    icon: Sprout,
    cardBg: 'from-emerald-50/90 via-white to-white border-emerald-200/80',
    iconBg: 'bg-emerald-100 text-emerald-700',
    titleColor: 'text-emerald-800',
    arrowBg: 'bg-emerald-600 text-white',
  },
  {
    title: 'School ERP',
    desc: 'Admissions, Fees, Classes, Exams, LMS, Homework, Transport, Attendance & More.',
    icon: School,
    cardBg: 'from-blue-50/90 via-white to-white border-blue-200/80',
    iconBg: 'bg-blue-100 text-blue-700',
    titleColor: 'text-[#0E3A8A]',
    arrowBg: 'bg-blue-600 text-white',
  },
  {
    title: 'Web Designing',
    desc: 'Professional, Responsive & Secure Websites for NGO, Schools, Coaching & Institutions.',
    icon: Code2,
    cardBg: 'from-amber-50/90 via-white to-white border-amber-200/80',
    iconBg: 'bg-amber-100 text-amber-700',
    titleColor: 'text-amber-700',
    arrowBg: 'bg-amber-500 text-white',
  },
  {
    title: 'Exam Management',
    desc: 'Create Exams, Online Tests, Admit Cards, Result, Merit List, OMR & Assessment Reports.',
    icon: ClipboardCheck,
    cardBg: 'from-rose-50/90 via-white to-white border-rose-200/80',
    iconBg: 'bg-rose-100 text-rose-700',
    titleColor: 'text-rose-700',
    arrowBg: 'bg-rose-600 text-white',
  },
  {
    title: 'Live Meet',
    desc: 'HD Video Meetings, Virtual Classes, Webinars, Interviews, Training & Collaboration Tools.',
    icon: Video,
    cardBg: 'from-violet-50/90 via-white to-white border-violet-200/80',
    iconBg: 'bg-violet-100 text-violet-700',
    titleColor: 'text-violet-800',
    arrowBg: 'bg-violet-600 text-white',
  },
];

const FEATURE_MODULES = [
  { label: 'Member Management', icon: Users, color: 'text-blue-700', bg: 'bg-blue-50 border-blue-100' },
  { label: 'Student Management', icon: GraduationCap, color: 'text-indigo-700', bg: 'bg-indigo-50 border-indigo-100' },
  { label: 'Fees & Finance', icon: IndianRupee, color: 'text-amber-600', bg: 'bg-amber-50 border-amber-100' },
  { label: 'LMS (e-Learning)', icon: Laptop, color: 'text-sky-700', bg: 'bg-sky-50 border-sky-100' },
  { label: 'Online Examination', icon: ClipboardCheck, color: 'text-blue-800', bg: 'bg-blue-50 border-blue-100' },
  { label: 'Live Meet & Webinar', icon: Video, color: 'text-blue-600', bg: 'bg-sky-50 border-sky-100' },
  { label: 'ID Card & Certificate', icon: IdCard, color: 'text-indigo-700', bg: 'bg-indigo-50 border-indigo-100' },
  { label: 'Reports & Analytics', icon: BarChart3, color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-100' },
  { label: 'Notice & Communication', icon: Bell, color: 'text-rose-600', bg: 'bg-rose-50 border-rose-100' },
  { label: 'Project & CSR Management', icon: Settings, color: 'text-blue-700', bg: 'bg-blue-50 border-blue-100' },
  { label: 'Multi-Tenant Platform', icon: Network, color: 'text-orange-600', bg: 'bg-orange-50 border-orange-100' },
  { label: 'AI Assistant & Live Chat', icon: Bot, color: 'text-cyan-700', bg: 'bg-cyan-50 border-cyan-100' },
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
    <div className="bg-[#F4F8FD]">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#DCEEFF] via-[#F2F8FF] to-[#E3F2FF] border-b border-blue-100">
        {/* Decorative Soft Waves */}
        <div
          className="pointer-events-none absolute -right-32 -top-24 h-96 w-96 rounded-full bg-blue-300/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -left-24 bottom-0 h-72 w-72 rounded-full bg-sky-300/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:px-8 lg:py-14">
          {/* Left Hero Copy */}
          <div className="min-w-0">
            <p className="text-lg font-extrabold tracking-tight text-[#0B224B] sm:text-2xl">
              Complete Digital Platforms for
            </p>
            <h1 className="mt-1 text-3xl font-black leading-tight tracking-tight text-[#0B2A6B] sm:text-4xl xl:text-[44px]">
              NGO <span className="text-slate-300 font-light">|</span> School{' '}
              <span className="text-slate-300 font-light">|</span> Web{' '}
              <span className="text-slate-300 font-light">|</span> Exam{' '}
              <span className="text-slate-300 font-light">|</span>{' '}
              <span className="text-[#0E8A38]">Live Meet</span>
            </h1>

            {/* Highlighted Ribbon Pill */}
            <div className="mt-3 inline-flex items-center rounded-md bg-gradient-to-r from-[#0E4FA8] via-[#1772D0] to-[#1FA0DF] px-4 py-1.5 text-sm font-extrabold tracking-wide text-white shadow-sm sm:text-base">
              ERP · LMS · Examination · Communication
            </div>

            <p className="mt-4 max-w-xl text-sm font-medium leading-6 text-slate-700 sm:text-base">
              A powerful, integrated and secure platform to manage your organization, learning,
              examinations and online meetings — all in one place.
            </p>

            {/* 4 Green Checkmarks */}
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2.5 text-xs font-bold text-[#0B224B] sm:text-sm">
              {[
                'Automate Operations',
                'Digital Learning (LMS)',
                'Conduct Online Exams',
                'Live Classes & Meetings',
              ].map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#199A3E]" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            {/* Primary CTA Buttons */}
            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => p.onNavigate('/visitor-enquiry')}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0E3F96] to-[#1E6CE0] px-6 py-3 text-sm font-extrabold text-white shadow-md shadow-blue-900/20 transition hover:from-[#0A3178] hover:to-[#185BC2] sm:text-base"
              >
                <span className="grid h-6 w-6 place-items-center rounded-full bg-white/20">
                  <Play className="h-3.5 w-3.5 fill-white text-white" />
                </span>
                <span>Book a Free Demo</span>
              </button>
              <button
                type="button"
                onClick={p.onInstituteEntry}
                className="inline-flex items-center gap-2 rounded-full border-2 border-[#1658B8] bg-white px-6 py-3 text-sm font-extrabold text-[#0B2A6B] shadow-xs transition hover:bg-blue-50 sm:text-base"
              >
                <Rocket className="h-4 w-4 text-[#1658B8]" />
                <span>Get Started Now</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Right Visual: Laptop (ELTNOY ERP Dashboard) + Mobile (ELTNOY Digital Campus) */}
          <div className="relative mx-auto w-full max-w-[600px] lg:mx-0 lg:ml-auto">
            <div className="relative flex items-end justify-center sm:justify-end">
              {/* Laptop Frame */}
              <div className="w-full max-w-[490px] rounded-t-2xl border-[6px] border-slate-800 bg-white shadow-2xl">
                {/* Laptop Screen Header */}
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#13429A] text-[10px] font-black text-white">
                      E
                    </span>
                    <span className="text-xs font-black text-[#0B224B]">
                      ELTNOY <span className="font-semibold text-slate-500">ERP Dashboard</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span className="text-[10px] font-bold text-slate-500">Live Suite v3.0</span>
                  </div>
                </div>

                {/* Laptop Screen Body */}
                <div className="grid grid-cols-[108px_minmax(0,1fr)] bg-[#F7FAFF]">
                  {/* Sidebar */}
                  <div className="space-y-1 bg-[#0E347E] p-2.5 text-[10px] font-semibold text-blue-100">
                    <div className="rounded bg-[#2274D8] px-2 py-1.5 font-bold text-white">Dashboard</div>
                    <div className="px-2 py-1">Members</div>
                    <div className="px-2 py-1">Students</div>
                    <div className="px-2 py-1">Exams</div>
                    <div className="px-2 py-1">Live Meet</div>
                    <div className="px-2 py-1">LMS Courses</div>
                    <div className="px-2 py-1">Reports</div>
                    <div className="px-2 py-1">Settings</div>
                  </div>

                  {/* Main Dashboard Area */}
                  <div className="p-3 space-y-2.5">
                    {/* 4 Mini KPI Cards */}
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { label: 'Total Users', val: '12,430', accent: 'text-blue-700 bg-blue-50' },
                        { label: 'Active Exams', val: '28', accent: 'text-amber-700 bg-amber-50' },
                        { label: 'Live Meets', val: '05', accent: 'text-emerald-700 bg-emerald-50' },
                        { label: 'Courses', val: '56', accent: 'text-violet-700 bg-violet-50' },
                      ].map((kpi) => (
                        <div key={kpi.label} className="rounded-lg border border-slate-200/80 bg-white p-1.5 text-center shadow-2xs">
                          <div className={`mx-auto mb-0.5 inline-block rounded px-1 text-[8px] font-bold ${kpi.accent}`}>
                            {kpi.label}
                          </div>
                          <div className="text-xs font-black text-[#0B224B]">{kpi.val}</div>
                        </div>
                      ))}
                    </div>

                    {/* Chart + Quick Actions */}
                    <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)] gap-2">
                      <div className="rounded-lg border border-slate-200/80 bg-white p-2">
                        <p className="text-[10px] font-bold text-[#0B224B]">Activity Overview</p>
                        <svg viewBox="0 0 180 65" className="mt-1 h-16 w-full" aria-hidden="true">
                          <defs>
                            <linearGradient id="eltnoyArea" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#1D6CE0" stopOpacity="0.35" />
                              <stop offset="100%" stopColor="#1D6CE0" stopOpacity="0.02" />
                            </linearGradient>
                          </defs>
                          <path
                            d="M0 55 L28 42 L55 46 L82 26 L112 36 L142 18 L175 10 L175 62 L0 62 Z"
                            fill="url(#eltnoyArea)"
                          />
                          <path
                            d="M0 55 L28 42 L55 46 L82 26 L112 36 L142 18 L175 10"
                            fill="none"
                            stroke="#1D6CE0"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                          />
                          <circle cx="82" cy="26" r="3" fill="#1D6CE0" />
                          <circle cx="142" cy="18" r="3" fill="#16A34A" />
                          <circle cx="175" cy="10" r="3" fill="#16A34A" />
                        </svg>
                      </div>
                      <div className="rounded-lg border border-slate-200/80 bg-white p-2 space-y-1">
                        <p className="text-[10px] font-bold text-[#0B224B]">Quick Actions</p>
                        {['Create Exam', 'Schedule Meet', 'Add Course', 'Send Notice'].map((act) => (
                          <div key={act} className="flex items-center gap-1.5 rounded bg-slate-50 px-1.5 py-1 text-[9px] font-semibold text-slate-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                            <span className="truncate">{act}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Floating Mobile Phone Mockup */}
              <div className="hidden sm:block -ml-10 z-10 w-[132px] shrink-0 rounded-[22px] border-[5px] border-slate-900 bg-white p-2.5 shadow-2xl">
                <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-slate-200" />
                <div className="text-center">
                  <p className="text-[10px] font-black text-[#0B2A6B]">ELTNOY</p>
                  <p className="text-[8px] font-semibold text-slate-500">Digital Campus</p>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {[
                    { name: 'ERP', bg: 'bg-blue-600' },
                    { name: 'LMS', bg: 'bg-emerald-600' },
                    { name: 'Exam', bg: 'bg-indigo-600' },
                    { name: 'Meet', bg: 'bg-rose-600' },
                    { name: 'Notice', bg: 'bg-sky-600' },
                    { name: 'More', bg: 'bg-amber-500' },
                  ].map((app) => (
                    <div key={app.name} className="flex flex-col items-center rounded-lg bg-slate-50 p-1.5">
                      <span className={`grid h-6 w-6 place-items-center rounded-md text-[9px] font-black text-white ${app.bg}`}>
                        {app.name.slice(0, 1)}
                      </span>
                      <span className="mt-0.5 text-[8px] font-bold text-slate-700">{app.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            {/* Laptop Base Bar */}
            <div className="mx-auto hidden h-3 max-w-[520px] rounded-b-xl bg-gradient-to-b from-slate-300 to-slate-400 shadow-md sm:block" />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1440px] space-y-10 px-4 py-8 sm:px-6 lg:px-8">
        {/* 5 CORE PLATFORM CARDS */}
        <section id="eltnoy-solutions" aria-labelledby="solutions-heading" className="scroll-mt-36">
          <h2 id="solutions-heading" className="sr-only">
            ELTNOY Technology Core Platforms
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {CORE_SOLUTIONS.map((sol) => {
              const Icon = sol.icon;
              return (
                <button
                  key={sol.title}
                  type="button"
                  onClick={() => p.onNavigate(sol.title === 'Live Meet' ? '/live-meet' : '/visitor-enquiry')}
                  className={`group flex flex-col justify-between rounded-2xl border bg-gradient-to-br ${sol.cardBg} p-4 text-left shadow-sm transition hover:-translate-y-1 hover:shadow-md`}
                >
                  <div className="flex items-start gap-3">
                    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${sol.iconBg}`}>
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className={`text-base font-black ${sol.titleColor}`}>{sol.title}</h3>
                      <p className="mt-1 text-xs leading-5 text-slate-600">{sol.desc}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <span className={`grid h-6 w-6 place-items-center rounded-full ${sol.arrowBg} transition-transform group-hover:translate-x-0.5`}>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* KEY FEATURES & MODULES (12 TILES) */}
        <section id="eltnoy-modules" aria-labelledby="modules-heading" className="scroll-mt-36">
          <div className="flex items-center justify-center gap-3 text-center">
            <span className="h-0.5 w-10 rounded-full bg-emerald-500 sm:w-16" aria-hidden="true" />
            <h2 id="modules-heading" className="text-xl font-black tracking-tight text-[#0B224B] sm:text-2xl">
              Key Features &amp; Modules
            </h2>
            <span className="h-0.5 w-10 rounded-full bg-emerald-500 sm:w-16" aria-hidden="true" />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {FEATURE_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.label}
                  type="button"
                  onClick={() => p.onNavigate('/visitor-enquiry')}
                  className={`group flex flex-col items-center justify-center gap-2.5 rounded-2xl border ${mod.bg} bg-white px-3 py-5 text-center shadow-xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md`}
                >
                  <span className={`grid h-11 w-11 place-items-center rounded-xl ${mod.bg} ${mod.color} transition-transform group-hover:scale-110`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-extrabold leading-snug text-[#0B224B] sm:text-[13px]">
                    {mod.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* CAREERS AT ELTNOY TECHNOLOGY (FOR ELTNOY EMPLOYEES ONLY) */}
        <section
          id="eltnoy-careers"
          aria-labelledby="careers-heading"
          className="scroll-mt-36 rounded-3xl border border-blue-200/80 bg-white p-6 shadow-sm sm:p-8"
        >
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 md:flex-row md:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#0E3A8A]">
                <Briefcase className="h-3.5 w-3.5" />
                Careers at ELTNOY Technology · Internal Team Only
              </span>
              <h2 id="careers-heading" className="mt-2 text-2xl font-black text-[#0B224B]">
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
                href="mailto:eltnoyofficial@gmail.com?subject=Career%20Application%20-%20ELTNOY%20Technology"
                className="inline-flex items-center gap-2 rounded-xl bg-[#13429A] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0D3278] sm:text-sm"
              >
                <Mail className="h-4 w-4" />
                <span>Apply via Email</span>
              </a>
              <a
                href="tel:08062180615"
                className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-[#0B224B] transition hover:bg-blue-100 sm:text-sm"
              >
                <Phone className="h-4 w-4 text-[#13429A]" />
                <span>IVR: 08062180615</span>
              </a>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {ELTNOY_INTERNAL_JOBS.map((job) => (
              <article
                key={job.title}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-blue-300 hover:bg-white hover:shadow-sm"
              >
                <div>
                  <span className="inline-block rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-[#0E3A8A]">
                    {job.department}
                  </span>
                  <h3 className="mt-2 text-sm font-black text-[#0B224B]">{job.title}</h3>
                  <p className="mt-1 text-[11px] font-semibold text-emerald-700">{job.type}</p>
                  <p className="mt-2 text-xs leading-5 text-slate-600">{job.summary}</p>
                </div>
                <a
                  href={`mailto:eltnoyofficial@gmail.com?subject=${encodeURIComponent(`Application for ${job.title}`)}`}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-[#13429A] hover:underline"
                >
                  <span>Send Resume to HR</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </article>
            ))}
          </div>
        </section>
      </div>

      {/* BOTTOM DARK BLUE STATS & PARTNER BANNER */}
      <section
        id="eltnoy-partner"
        aria-label="ELTNOY Platform Reach and Partnership"
        className="scroll-mt-32 bg-gradient-to-r from-[#0A2558] via-[#0F3C8E] to-[#0A2558] text-white"
      >
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-6 px-4 py-7 sm:px-6 lg:flex-row lg:px-8">
          <div className="grid w-full grid-cols-2 gap-4 sm:grid-cols-3 lg:flex lg:w-auto lg:flex-1 lg:items-center lg:justify-between lg:divide-x lg:divide-blue-400/25">
            {[
              { icon: Users, value: '500+', label: 'Organizations' },
              { icon: Building2, value: '200+', label: 'Schools & Institutes' },
              { icon: GraduationCap, value: '100,000+', label: 'Active Users' },
              { icon: ShieldCheck, value: '99.9%', label: 'Uptime & Security' },
              { icon: Headphones, value: '24×7', label: 'Support' },
            ].map((stat, idx) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className={`flex items-center gap-3 ${idx > 0 ? 'lg:pl-5' : ''}`}
                >
                  <Icon className="h-7 w-7 shrink-0 text-sky-300" aria-hidden="true" />
                  <div>
                    <p className="text-lg font-black leading-none sm:text-xl">{stat.value}</p>
                    <p className="mt-1 text-[11px] font-medium text-blue-200">{stat.label}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={p.onInstituteEntry}
            className="inline-flex shrink-0 items-center gap-3 rounded-full bg-white px-5 py-3 text-left text-[#0B224B] shadow-lg transition hover:bg-blue-50"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 text-emerald-700">
              <Handshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-black leading-tight">Partner with ELTNOY</span>
              <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                Become a Digital Partner Today <ArrowRight className="h-3.5 w-3.5 text-[#13429A]" />
              </span>
            </span>
          </button>
        </div>
      </section>
    </div>
  );
};

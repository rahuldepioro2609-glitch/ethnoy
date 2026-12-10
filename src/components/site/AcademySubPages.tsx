// Dedicated Multi-Section Inner Pages for Kids Academy Website Template (ET-005)
// Mirrors NGO's rich multi-page portal structure, tailored for RMS, Sainik School & RIMC Dehradun ("The Cadet Campus" base)
import React, { useState } from 'react';
import {
  ArrowLeft, ArrowRight, Award, BarChart3, BookMarked, BookOpen, Brain, Briefcase,
  Building2, CalendarDays, CheckCircle2, Clock, Download, ExternalLink, FileText,
  Globe, GraduationCap, Headphones, Image as ImageIcon, Layers, Lock, Mail, MapPin,
  MessageCircle, MonitorPlay, Percent, Phone, Play, Printer, Radio, School, Send,
  ShieldAlert, ShieldCheck, ShoppingBag, Smartphone, Sparkles, Target, Trophy,
  UserCheck, Users, Video, Wallet,
} from 'lucide-react';
import type { SiteData } from './InstituteSite';

export type AcademyPageId =
  | 'home'
  | 'about-academy'
  | 'director-message'
  | 'why-choose-us'
  | 'campus-gallery'
  | 'course-rimc'
  | 'course-rms'
  | 'course-sainik'
  | 'course-batches'
  | 'syllabus-rimc'
  | 'syllabus-rms'
  | 'syllabus-sainik'
  | 'exam-pattern'
  | 'notes-store'
  | 'previous-papers'
  | 'prospectus-downloads'
  | 'test-series'
  | 'scholarship-test'
  | 'live-study-room'
  | 'results'
  | 'staff'
  | 'admission-process'
  | 'contact';

export interface AcademyStudyProduct {
  id: string;
  title: string;
  category: 'pdf' | 'book' | 'test';
  targetExam: string;
  formatLabel: string;
  pagesOrTests: string;
  priceRupees: number;
  mrpRupees: number;
  accent: string;
  highlights: string[];
}

export interface AcademyResultItem {
  roll: string;
  name: string;
  batch: string;
  badge: string;
  initials: string;
  tone: string;
}

export interface AcademyFacultyItem {
  name: string;
  role: string;
  exp: string;
  initials: string;
  color: string;
}

export interface AcademySubPagesProps {
  page: Exclude<AcademyPageId, 'home'>;
  data: SiteData;
  academyName: string;
  tagline: string;
  aboutText: string;
  directorName: string;
  directorTitle: string;
  contactPhone: string;
  contactEmail: string;
  address: string;
  websiteLabel: string;
  logoUrl: string | null;
  initials: string;
  mediaUrl: (id: string) => string;
  registrationFeeRupees: number;
  admissionFeeRupees: number;
  scholarshipFeeRupees: number;
  paymentPercent: number;
  studyProducts: AcademyStudyProduct[];
  results: AcademyResultItem[];
  faculty: AcademyFacultyItem[];
  whyChoosePoints: string[];
  examPatternRows: Array<{ exam: string; subjects: string; marks: string }>;
  onNavigatePage: (page: AcademyPageId) => void;
  onOpenForm: (form: 'registration' | 'admission' | 'scholarship' | 'job') => void;
  onBuyNote: (item: AcademyStudyProduct) => void;
  onOpenLiveStudyRoom: () => void;
  onOpenLiveMeet: () => void;
  onOpenProspectus: () => void;
  onOpenStudentApp: () => void;
  onOpenParentsApp: () => void;
  onOpenStaffWeb: () => void;
  onOpenLightbox: (index: number) => void;
}

const PageBanner: React.FC<{
  badge: string;
  title: string;
  highlight: string;
  subtitle: string;
  icon: React.ReactNode;
  onBackHome: () => void;
  sectionLabel: string;
}> = ({ badge, title, highlight, subtitle, icon, onBackHome, sectionLabel }) => (
  <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs shadow-2xs">
      <div className="flex items-center gap-2 font-bold text-slate-600">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 font-extrabold text-[#0B1F4D] hover:text-blue-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Home
        </button>
        <span className="text-slate-400">/</span>
        <span className="text-amber-700">{sectionLabel}</span>
      </div>
      <span className="rounded-full bg-[#0B1F4D] px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
        Kids Academy Portal
      </span>
    </div>

    <section className="relative overflow-hidden rounded-3xl border-2 border-[#F5C542]/70 bg-gradient-to-r from-[#051233] via-[#0C2661] to-[#081A40] p-6 text-white shadow-lg sm:p-8">
      <div className="pointer-events-none absolute right-0 top-0 h-1.5 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808]" />
      <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-[#F5C542]/70 bg-white/10 text-amber-300 shadow-inner">
            {icon}
          </span>
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-300 ring-1 ring-amber-300/40">
              <Sparkles className="h-3 w-3" /> {badge}
            </span>
            <h1 className="mt-2 font-serif text-2xl font-black leading-tight sm:text-3xl">
              {title} <span className="text-[#FFE159]">{highlight}</span>
            </h1>
            <p className="mt-1.5 max-w-2xl text-xs leading-6 text-sky-100 sm:text-sm">{subtitle}</p>
          </div>
        </div>
      </div>
    </section>
  </div>
);

const SubTabs: React.FC<{
  tabs: Array<{ id: AcademyPageId; label: string }>;
  active: AcademyPageId;
  onSelect: (id: AcademyPageId) => void;
}> = ({ tabs, active, onSelect }) => (
  <div className="flex flex-wrap items-center gap-2">
    {tabs.map((t) => (
      <button
        key={t.id}
        type="button"
        onClick={() => onSelect(t.id)}
        className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
          t.id === active
            ? 'bg-[#0B1F4D] text-amber-300 shadow-sm ring-2 ring-[#F5C542]/70'
            : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/60 hover:text-[#0B1F4D]'
        }`}
      >
        {t.label}
      </button>
    ))}
  </div>
);

export const AcademySubPages: React.FC<AcademySubPagesProps> = ({
  page,
  data,
  academyName,
  tagline,
  aboutText,
  directorName,
  directorTitle,
  contactPhone,
  contactEmail,
  address,
  websiteLabel,
  initials,
  mediaUrl,
  registrationFeeRupees,
  admissionFeeRupees,
  scholarshipFeeRupees,
  paymentPercent,
  studyProducts,
  results,
  faculty,
  whyChoosePoints,
  examPatternRows,
  onNavigatePage,
  onOpenForm,
  onBuyNote,
  onOpenLiveStudyRoom,
  onOpenLiveMeet,
  onOpenProspectus,
  onOpenStudentApp,
  onOpenParentsApp,
  onOpenStaffWeb,
  onOpenLightbox,
}) => {
  const [storeFilter, setStoreFilter] = useState<'all' | 'pdf' | 'book' | 'test'>('all');
  const [resultFilter, setResultFilter] = useState<'all' | 'RMS' | 'Sainik' | 'RIMC'>('all');
  const [contactForm, setContactForm] = useState({
    parentName: '',
    studentName: '',
    mobile: '',
    targetExam: 'RMS + Sainik School (Class 6th)',
    message: '',
  });
  const [contactSubmitted, setContactSubmitted] = useState<string | null>(null);

  const aboutTabs: Array<{ id: AcademyPageId; label: string }> = [
    { id: 'about-academy', label: 'About Academy' },
    { id: 'director-message', label: "Director's Message" },
    { id: 'why-choose-us', label: 'Why Choose Us' },
    { id: 'campus-gallery', label: 'Campus & Cadet Gallery' },
  ];

  const courseTabs: Array<{ id: AcademyPageId; label: string }> = [
    { id: 'course-rimc', label: 'RIMC Dehradun' },
    { id: 'course-rms', label: 'RMS (Class 6th & 9th)' },
    { id: 'course-sainik', label: 'Sainik School (AISSEE)' },
    { id: 'course-batches', label: 'New Batches & Timetable' },
  ];

  const syllabusTabs: Array<{ id: AcademyPageId; label: string }> = [
    { id: 'syllabus-rimc', label: 'RIMC Syllabus' },
    { id: 'syllabus-rms', label: 'RMS CET Syllabus' },
    { id: 'syllabus-sainik', label: 'Sainik AISSEE Syllabus' },
    { id: 'exam-pattern', label: 'Exam Pattern & Eligibility' },
  ];

  const materialTabs: Array<{ id: AcademyPageId; label: string }> = [
    { id: 'notes-store', label: 'Purchase PDF Notes & Books' },
    { id: 'previous-papers', label: 'Previous Year Papers (PYQs)' },
    { id: 'prospectus-downloads', label: 'Prospectus & Downloads' },
  ];

  const testTabs: Array<{ id: AcademyPageId; label: string }> = [
    { id: 'test-series', label: 'Online & OMR Test Series' },
    { id: 'scholarship-test', label: 'Cadet Scholarship Test (₹500)' },
    { id: 'live-study-room', label: 'Live Study Room & Live Meet' },
  ];

  // =========================================================================
  // 1. ABOUT US SECTION (4 Pages)
  // =========================================================================
  if (page === 'about-academy') {
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="About Us · Kids Academy"
          title="About"
          highlight={academyName}
          subtitle={tagline}
          icon={<Building2 className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="About Us / About Academy"
        />
        <SubTabs tabs={aboutTabs} active={page} onSelect={onNavigatePage} />

        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
            <h2 className="font-serif text-xl font-black text-[#0B1F4D]">Building Future Officers &amp; Disciplined Cadets</h2>
            <p className="text-sm leading-7 text-slate-700">{aboutText}</p>
            <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
              <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
                <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-blue-900">
                  <Target className="h-4 w-4 text-blue-700" /> Our Mission
                </p>
                <p className="mt-1.5 text-xs leading-5 text-slate-700">
                  To deliver disciplined, affordable, and result-oriented online live coaching for RIMC Dehradun, Rashtriya Military Schools, and Sainik Schools across India.
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-emerald-900">
                  <Award className="h-4 w-4 text-emerald-700" /> Our Vision
                </p>
                <p className="mt-1.5 text-xs leading-5 text-slate-700">
                  To nurture young minds of Class 6th &amp; 9th with strong fundamentals, officer-like discipline, and national-level exam confidence.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <button type="button" onClick={() => onOpenForm('registration')} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-blue-900">
                Register Now (₹{registrationFeeRupees}) <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={onOpenProspectus} className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-xs font-extrabold text-amber-950 hover:bg-amber-100">
                <BookOpen className="h-3.5 w-3.5" /> View Our Prospectus
              </button>
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
            <h3 className="font-serif text-lg font-black text-[#0B1F4D]">Academy Snapshot</h3>
            <div className="grid grid-cols-2 gap-3">
              {[
                { val: '5000+', lbl: 'Students Trained', cls: 'bg-blue-50 text-blue-900' },
                { val: '1000+', lbl: 'RMS / Sainik Selections', cls: 'bg-emerald-50 text-emerald-900' },
                { val: '100%', lbl: 'Live Interactive Discipline', cls: 'bg-amber-50 text-amber-950' },
                { val: '24×7', lbl: 'Doubt & Mentor Support', cls: 'bg-rose-50 text-rose-900' },
              ].map((s) => (
                <div key={s.lbl} className={`rounded-xl p-3.5 text-center ${s.cls}`}>
                  <p className="font-serif text-2xl font-black">{s.val}</p>
                  <p className="mt-0.5 text-[11px] font-bold">{s.lbl}</p>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
              <p className="font-black text-[#0B1F4D]">Official Entrance Exams Covered:</p>
              <ul className="mt-2 space-y-1.5 font-semibold">
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> RIMC Dehradun (Class 8th Entry)</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Rashtriya Military School (RMS CET Class 6th &amp; 9th)</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> All India Sainik School Entrance Exam (NTA AISSEE)</li>
              </ul>
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (page === 'director-message') {
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="Leadership Desk"
          title="Director's"
          highlight="Message"
          subtitle={`A personal note from ${directorName} (${directorTitle}, ${academyName}) to every aspiring cadet and parent.`}
          icon={<Award className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="About Us / Director's Message"
        />
        <SubTabs tabs={aboutTabs} active={page} onSelect={onNavigatePage} />

        <section className="grid grid-cols-1 gap-6 rounded-3xl border-2 border-[#F5C542]/70 bg-white p-6 shadow-md lg:grid-cols-12 sm:p-8">
          <div className="flex flex-col items-center rounded-2xl bg-gradient-to-b from-[#071A47] to-[#12337A] p-6 text-center text-white lg:col-span-4">
            <div className="grid h-28 w-28 place-items-center rounded-full border-4 border-[#F5C542] bg-white/10 font-serif text-3xl font-black text-[#FFE159] shadow-lg">
              {initials}
            </div>
            <h2 className="mt-4 font-serif text-xl font-black text-[#FFE159]">{directorName}</h2>
            <p className="mt-1 text-xs font-extrabold uppercase tracking-wider text-sky-200">{directorTitle}</p>
            <p className="mt-0.5 text-xs font-bold text-white/85">{academyName}</p>
            <div className="mt-5 w-full rounded-xl bg-white/10 p-3 text-left text-[11px] leading-5 text-sky-100">
              <p className="font-black text-amber-300">Guiding Motto:</p>
              <p className="mt-1">“मेहनत है तो संभव है — Discipline today creates the Officers of tomorrow.”</p>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-8">
            <h3 className="border-l-4 border-[#F5B700] pl-3 font-serif text-xl font-black text-[#0B1F4D]">
              Dear Cadets &amp; Respected Parents,
            </h3>
            <p className="text-sm leading-7 text-slate-700">
              Rashtriya Indian Military College (RIMC Dehradun), Rashtriya Military Schools (RMS), and Sainik Schools are not merely residential schools — they are nurseries of leadership, character, patriotism, and lifelong discipline.
            </p>
            <p className="text-sm leading-7 text-slate-700">
              At <strong className="text-[#0B1F4D]">{academyName}</strong>, we have built a complete online Kids Academy ecosystem so that talented students from every district and town of India can access India&apos;s finest defence entrance coaching right from home. Through our <strong>Web Live Study Room (Zero-Recording Live Discipline)</strong>, structured PDF notes &amp; printed workbooks, weekly OMR/CBT mock tests, and dedicated <strong>Student &amp; Parents Mobile Apps</strong>, every child receives personal attention and measurable weekly progress.
            </p>
            <p className="text-sm leading-7 text-slate-700">
              I warmly welcome you to join our upcoming batch and take the first confident step toward wearing the prestigious cadet uniform.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button type="button" onClick={() => onOpenForm('admission')} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-blue-900">
                Apply for Admission <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={onOpenLiveMeet} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700">
                <Video className="h-3.5 w-3.5" /> Book Live Meet Counselling
              </button>
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (page === 'why-choose-us') {
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="Academy Ecosystem"
          title="Why Choose"
          highlight={`${academyName}?`}
          subtitle="What makes our Kids Academy preparation ecosystem uniquely effective for Class 6th, 8th & 9th defence entrance aspirants."
          icon={<ShieldCheck className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="About Us / Why Choose Us"
        />
        <SubTabs tabs={aboutTabs} active={page} onSelect={onNavigatePage} />

        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {whyChoosePoints.map((pt, i) => (
            <div key={pt} className="flex items-start gap-3.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#0B1F4D] text-xs font-black text-amber-300">
                0{i + 1}
              </span>
              <div>
                <p className="text-sm font-extrabold text-[#0B1F4D]">{pt}</p>
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  Designed specifically for young defence aspirants with structured daily targets, regular parent updates, and exam-oriented practice.
                </p>
              </div>
            </div>
          ))}
        </section>

        <section className="grid grid-cols-1 gap-4 rounded-2xl bg-gradient-to-r from-[#071A47] to-[#12337A] p-6 text-white md:grid-cols-3">
          <div className="rounded-xl bg-white/10 p-4">
            <Radio className="h-6 w-6 text-amber-300" />
            <h3 className="mt-2 font-serif text-base font-black">Web Live Study Room</h3>
            <p className="mt-1 text-xs text-sky-100">Zero-recording live interactive classroom with chalkboard, speed polls, and live doubt queue.</p>
            <button type="button" onClick={onOpenLiveStudyRoom} className="mt-3 text-xs font-black text-amber-300 hover:underline">Launch Study Room →</button>
          </div>
          <div className="rounded-xl bg-white/10 p-4">
            <Smartphone className="h-6 w-6 text-sky-300" />
            <h3 className="mt-2 font-serif text-base font-black">Student &amp; Parents Apps</h3>
            <p className="mt-1 text-xs text-sky-100">Separate Student and Parents mobile app logins for attendance, mock scores, and fee receipts.</p>
            <button type="button" onClick={onOpenParentsApp} className="mt-3 text-xs font-black text-amber-300 hover:underline">Open Parents App →</button>
          </div>
          <div className="rounded-xl bg-white/10 p-4">
            <ShoppingBag className="h-6 w-6 text-emerald-300" />
            <h3 className="mt-2 font-serif text-base font-black">Notes &amp; Books E-Store</h3>
            <p className="mt-1 text-xs text-sky-100">Curated RMS, Sainik &amp; RIMC PDF notes, printed workbooks, and 10-year solved papers.</p>
            <button type="button" onClick={() => onNavigatePage('notes-store')} className="mt-3 text-xs font-black text-amber-300 hover:underline">Browse Notes Store →</button>
          </div>
        </section>
      </main>
    );
  }

  if (page === 'campus-gallery') {
    const defaultGalleryPhotos = [
      { src: '/assets/academy/slide-1.jpg', title: 'Cadet Obstacle & Physical Readiness Training' },
      { src: '/assets/academy/slide-2.jpg', title: 'Ceremonial Parade & Salute Discipline' },
      { src: '/assets/academy/slide-3.jpg', title: 'Officer Mentorship & Heritage Campus Inspiration' },
      { src: '/assets/academy/slide-4.jpg', title: 'RIMC Dehradun Ceremonial Cadets' },
      { src: '/assets/academy/slide-5.jpg', title: 'Young Cadets Marching Parade' },
      { src: '/assets/academy/slide-6.jpg', title: 'Future Defence Officers — Cadet Squad' },
    ];
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="Visual Showcase"
          title="Campus &amp; Cadet"
          highlight="Gallery"
          subtitle="Training glimpses, ceremonial parade moments, and uploaded Academy campus photographs."
          icon={<ImageIcon className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="About Us / Campus Gallery"
        />
        <SubTabs tabs={aboutTabs} active={page} onSelect={onNavigatePage} />

        {data.media.gallery.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="font-serif text-lg font-black text-[#0B1F4D]">Uploaded Academy Photos</h2>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {data.media.gallery.map((id, idx) => (
                <button key={id} type="button" onClick={() => onOpenLightbox(idx)} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <img src={mediaUrl(id)} alt={`${academyName} gallery ${idx + 1}`} className="aspect-[4/3] w-full object-cover transition hover:scale-105" />
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="font-serif text-lg font-black text-[#0B1F4D]">Cadet Training &amp; Defence Campus Showcase</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {defaultGalleryPhotos.map((p) => (
              <figure key={p.src} className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xs">
                <img src={p.src} alt={p.title} className="aspect-[16/9] w-full object-cover" />
                <figcaption className="px-4 py-2.5 text-xs font-extrabold text-[#0B1F4D]">{p.title}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      </main>
    );
  }

  // =========================================================================
  // 2. OUR COURSES SECTION (4 Pages)
  // =========================================================================
  if (page === 'course-rimc' || page === 'course-rms' || page === 'course-sainik') {
    const courseConfigs = {
      'course-rimc': {
        badge: 'RIMC Dehradun · Class 8th Entry',
        title: 'RIMC Dehradun',
        highlight: 'Entrance Coaching',
        subtitle: 'Comprehensive written, descriptive essay/maths, and Viva Voce preparation for Rashtriya Indian Military College, Dehradun.',
        officialUrl: 'https://rimc.gov.in',
        officialLabel: 'rimc.gov.in',
        eligibility: 'Boys & Girls · Age 11.5 to 13 years · Studying in / Passed Class 7th',
        examMarks: '450 Marks (English 125 · Maths 200 · GK 75 + Viva Voce 50)',
        schedule: 'Daily 2.5 Hrs Live Classes + Weekly Descriptive Paper Evaluation',
        highlights: [
          'Dedicated Descriptive English Essay, Precis & Letter Writing drills',
          'Step-by-step RIMC Subjective Mathematics problem-solving sessions',
          'Static Defence GK, Armed Forces Current Affairs & Mock Viva Voce',
          'Last 12 Years RIMC Solved Papers + Personal Mentor Feedback',
        ],
      },
      'course-rms': {
        badge: 'Rashtriya Military Schools · CET Class 6th & 9th',
        title: 'RMS Entrance Exam',
        highlight: 'Coaching (Class 6th & 9th)',
        subtitle: 'Targeted online live preparation for all 5 Rashtriya Military Schools — Chail, Ajmer, Belgaum, Bengaluru & Dholpur.',
        officialUrl: 'https://www.rashtriyamilitaryschools.edu.in',
        officialLabel: 'rashtriyamilitaryschools.edu.in',
        eligibility: 'Class 6th (10–12 yrs) & Class 9th (13–15 yrs) · Boys & Girls',
        examMarks: '200 Marks Objective OMR Test + Interview (20 / 50 Marks)',
        schedule: 'Daily Live Interactive Classes + Sunday Full-Length RMS OMR Mock',
        highlights: [
          'Complete coverage of English, Intelligence, Mathematics & GK (Class 6th)',
          'Full Class 9th NCERT Science, SST, Maths, English & Hindi mastery',
          'OMR Sheet Speed-Accuracy drills + Mock Interview Preparation',
          'Chapter-wise PDF Notes, Practice MCQs & AI Weak-Topic Reports',
        ],
      },
      'course-sainik': {
        badge: 'NTA AISSEE · 33+ Sainik Schools',
        title: 'Sainik School (AISSEE)',
        highlight: 'Entrance Preparation',
        subtitle: 'Structured NTA AISSEE Class 6th & 9th live coaching with OMR practice, bilingual notes, and All-India Rank mock tests.',
        officialUrl: 'https://exams.nta.ac.in/AISSEE/',
        officialLabel: 'exams.nta.ac.in/AISSEE',
        eligibility: 'Class 6th (10–12 yrs) & Class 9th (13–15 yrs) · Boys & Girls',
        examMarks: 'Class 6th: 300 Marks (125 Qs) · Class 9th: 400 Marks (150 Qs)',
        schedule: 'Daily Live Classes + VOD Revision + 30 Full-Length AISSEE Mocks',
        highlights: [
          '100% NTA AISSEE Latest Pattern Mathematics & Intelligence shortcuts',
          'Language & General Knowledge daily flashcards + bilingual study notes',
          'Real-time Parent App progress reports & All-India Rank leaderboard',
          'Printed AISSEE Master Workbook + 24×7 Doubt Resolution',
        ],
      },
    };
    const cfg = courseConfigs[page];
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge={cfg.badge}
          title={cfg.title}
          highlight={cfg.highlight}
          subtitle={cfg.subtitle}
          icon={<GraduationCap className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel={`Our Courses / ${cfg.title}`}
        />
        <SubTabs tabs={courseTabs} active={page} onSelect={onNavigatePage} />

        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-8">
            <h2 className="font-serif text-xl font-black text-[#0B1F4D]">Course Highlights &amp; Curriculum Structure</h2>
            <ul className="space-y-3">
              {cfg.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3.5 text-xs font-bold text-slate-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5">
                <p className="text-[10px] font-black uppercase text-blue-800">Eligibility</p>
                <p className="mt-1 text-xs font-bold text-[#0B1F4D]">{cfg.eligibility}</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <p className="text-[10px] font-black uppercase text-amber-800">Exam Pattern</p>
                <p className="mt-1 text-xs font-bold text-[#0B1F4D]">{cfg.examMarks}</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <p className="text-[10px] font-black uppercase text-emerald-800">Class Schedule</p>
                <p className="mt-1 text-xs font-bold text-[#0B1F4D]">{cfg.schedule}</p>
              </div>
            </div>
          </div>

          <aside className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#F5C542] bg-gradient-to-b from-[#071A47] to-[#0D2B6E] p-6 text-white shadow-md lg:col-span-4">
            <div className="space-y-3">
              <span className="inline-block rounded-full bg-amber-400 px-3 py-0.5 text-[10px] font-black uppercase text-[#071A47]">
                New Batch Starts 10 Feb 2027
              </span>
              <h3 className="font-serif text-xl font-black text-[#FFE159]">Fee &amp; Enrollment</h3>
              <div className="space-y-2 rounded-xl bg-white/10 p-4 text-xs">
                <div className="flex justify-between"><span>Registration Fee:</span><strong className="text-amber-300">₹{registrationFeeRupees}</strong></div>
                <div className="flex justify-between"><span>Admission Fee:</span><strong className="text-amber-300">₹{admissionFeeRupees.toLocaleString('en-IN')}</strong></div>
                <div className="flex justify-between"><span>Scholarship Test:</span><strong className="text-emerald-300">₹{scholarshipFeeRupees}</strong></div>
              </div>
              <a href={cfg.officialUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-200 hover:text-amber-300">
                Official Exam Website ({cfg.officialLabel}) <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
            <div className="space-y-2">
              <button type="button" onClick={() => onOpenForm('registration')} className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-black text-[#071A47] hover:bg-amber-300">
                Register Now (₹{registrationFeeRupees}) <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => onOpenForm('admission')} className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-500">
                Direct Admission Form
              </button>
              <button type="button" onClick={onOpenLiveStudyRoom} className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20">
                <Play className="h-3.5 w-3.5 text-amber-300" /> Attend Demo Live Study Room
              </button>
            </div>
          </aside>
        </section>
      </main>
    );
  }

  if (page === 'course-batches') {
    const batches = [
      { name: 'Vikramaditya Batch — RMS + Sainik Class 6th', start: '10 Feb 2027', timing: '4:00 PM – 6:30 PM (Mon–Sat)', mode: 'Online Live + Study Room', seats: 'Open' },
      { name: 'Shaurya Batch — RMS + Sainik Class 9th', start: '10 Feb 2027', timing: '5:30 PM – 8:00 PM (Mon–Sat)', mode: 'Online Live + VOD Revision', seats: 'Open' },
      { name: 'Dehradun Elite — RIMC Foundation Batch', start: '15 Feb 2027', timing: '6:00 PM – 8:30 PM (Mon–Sat)', mode: 'Live Descriptive + Viva Lab', seats: 'Limited Seats' },
      { name: 'Sunday All-India OMR & CBT Test Batch', start: 'Every Sunday', timing: '10:00 AM – 12:30 PM', mode: 'Online CBT + OMR Upload', seats: 'Open' },
    ];
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="2026–27 Academic Calendar"
          title="New Batches &"
          highlight="Live Timetable"
          subtitle="Structured evening schedules crafted for school-going cadets of Class 5th to 9th."
          icon={<CalendarDays className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="Our Courses / New Batches"
        />
        <SubTabs tabs={courseTabs} active={page} onSelect={onNavigatePage} />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {batches.map((b) => (
            <article key={b.name} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-[10px] font-black uppercase text-emerald-800">{b.seats}</span>
                  <span className="text-xs font-bold text-amber-700">Starts: {b.start}</span>
                </div>
                <h2 className="mt-3 font-serif text-lg font-black text-[#0B1F4D]">{b.name}</h2>
                <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-slate-600"><Clock className="h-4 w-4 text-blue-700" /> {b.timing}</p>
                <p className="mt-1 flex items-center gap-2 text-xs font-semibold text-slate-600"><MonitorPlay className="h-4 w-4 text-rose-600" /> {b.mode}</p>
              </div>
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => onOpenForm('registration')} className="flex-1 rounded-xl bg-[#0B1F4D] px-3 py-2 text-xs font-extrabold text-white hover:bg-blue-900">
                  Register (₹{registrationFeeRupees})
                </button>
                <button type="button" onClick={() => onOpenForm('admission')} className="flex-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-700">
                  Admission Now
                </button>
              </div>
            </article>
          ))}
        </div>
      </main>
    );
  }

  // =========================================================================
  // 3. SYLLABUS SECTION (4 Pages)
  // =========================================================================
  if (page === 'syllabus-rimc' || page === 'syllabus-rms' || page === 'syllabus-sainik') {
    const syllabusMap = {
      'syllabus-rimc': {
        title: 'RIMC Dehradun',
        highlight: 'Detailed Syllabus',
        subtitle: 'Subject-wise written & descriptive syllabus for Rashtriya Indian Military College, Dehradun (450 Marks).',
        subjects: [
          { name: 'English (125 Marks · Descriptive)', topics: ['Essay Writing & Story Composition', 'Comprehension Passages & Precis', 'Formal / Informal Letters', 'Grammar: Tenses, Active-Passive, Direct-Indirect, Idioms & Vocabulary'] },
          { name: 'Mathematics (200 Marks · Subjective)', topics: ['Number System, Fractions, Decimals & HCF/LCM', 'Ratio, Proportion, Percentage, Profit & Loss, SI & CI', 'Algebraic Expressions, Linear Equations & Factorization', 'Geometry, Mensuration (Area & Volume), Speed-Time-Distance & Work'] },
          { name: 'General Knowledge (75 Marks)', topics: ['Indian History, Freedom Struggle & Constitution', 'Geography of India & World, Rivers, Peaks & Parks', 'General Science (Physics, Chemistry, Biology Basics)', 'Indian Armed Forces, Ranks, Gallantry Awards & Current Affairs'] },
        ],
      },
      'syllabus-rms': {
        title: 'RMS CET',
        highlight: 'Detailed Syllabus (Class 6th & 9th)',
        subtitle: 'Complete chapter-wise syllabus for Rashtriya Military School Common Entrance Test.',
        subjects: [
          { name: 'Mathematics (50 Marks · Class 6th / 9th)', topics: ['Number System, LCM-HCF, Fractions & Decimals', 'Unitary Method, Percentage, Profit-Loss, Simple Interest', 'Average, Ratio & Proportion, Speed-Distance-Time', 'Geometry, Perimeter-Area, Volume & Class 9th Algebra/Mensuration'] },
          { name: 'Intelligence & Reasoning (50 Marks)', topics: ['Analogy, Classification & Odd One Out', 'Number & Alphabet Series, Coding-Decoding', 'Direction Sense, Blood Relations & Ranking', 'Mirror/Water Images, Pattern Completion & Spatial Visualization'] },
          { name: 'English & GK / Science-SST', topics: ['Comprehension, Grammar, Synonyms-Antonyms, Sentence Rearrangement', 'Static GK: Sports, Awards, Defence Forces, Indian Heritage', 'Class 9th: NCERT Class 8 Science (Force, Light, Microorganisms, Metals)', 'Class 9th: History, Civics, Geography & Hindi Vyakaran'] },
        ],
      },
      'syllabus-sainik': {
        title: 'Sainik School (AISSEE)',
        highlight: 'Detailed Syllabus (Class 6th & 9th)',
        subtitle: 'Official NTA AISSEE topic-wise syllabus for Class 6th (300 Marks) and Class 9th (400 Marks).',
        subjects: [
          { name: 'Mathematics (150 / 200 Marks)', topics: ['Natural Numbers, LCM/HCF, Fractions, Decimals & Roman Numerals', 'Percentage, Profit & Loss, Simple Interest, Average & Ratio', 'Area, Perimeter, Volume, Angles, Triangles & Circles', 'Class 9th: Rational Numbers, Squares/Cubes, Linear Equations, Quadrilaterals & Data Handling'] },
          { name: 'Intelligence (50 Marks)', topics: ['Analogies (Mathematical & Verbal), Pattern & Series', 'Visual & Spatial Reasoning, Paper Folding & Embedded Figures', 'Classification, Coding-Decoding & Logical Deduction'] },
          { name: 'Language & GK / Science-SST', topics: ['Reading Comprehension, Prepositions, Articles, Tenses & Vocabulary', 'GK (Class 6th): Science in Daily Life, Indian Culture, Defence & Sports', 'Science (Class 9th): Crop Production, Force, Sound, Electricity & Solar System', 'Social Science (Class 9th): Modern Indian History, Constitution & Resources'] },
        ],
      },
    };
    const syl = syllabusMap[page];
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="Official Syllabus Guide"
          title={syl.title}
          highlight={syl.highlight}
          subtitle={syl.subtitle}
          icon={<BookOpen className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel={`Syllabus / ${syl.title}`}
        />
        <SubTabs tabs={syllabusTabs} active={page} onSelect={onNavigatePage} />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {syl.subjects.map((sub) => (
            <article key={sub.name} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="border-b border-slate-100 pb-3 font-serif text-base font-black text-[#0B1F4D]">{sub.name}</h2>
              <ul className="mt-3.5 space-y-2.5 text-xs text-slate-700">
                {sub.topics.map((t) => (
                  <li key={t} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span className="font-semibold leading-5">{t}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5">
          <div>
            <p className="text-sm font-black text-[#0B1F4D]">Want Chapter-wise PDF Notes &amp; Printed Books for this Syllabus?</p>
            <p className="text-xs text-slate-700">Purchase curated notes and 10-year solved papers directly from our Academy E-Store.</p>
          </div>
          <button type="button" onClick={() => onNavigatePage('notes-store')} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-blue-900">
            <ShoppingBag className="h-3.5 w-3.5 text-amber-300" /> Open Notes &amp; Books Store
          </button>
        </div>
      </main>
    );
  }

  if (page === 'exam-pattern') {
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="Eligibility & Marks Overview"
          title="Exam Pattern &"
          highlight="Age Eligibility"
          subtitle="Side-by-side comparison of RMS CET, Sainik School AISSEE, and RIMC Dehradun entrance exam structure."
          icon={<FileText className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="Syllabus / Exam Pattern & Eligibility"
        />
        <SubTabs tabs={syllabusTabs} active={page} onSelect={onNavigatePage} />

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="font-serif text-xl font-black text-[#0B1F4D]">Complete Examination Pattern Table</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#0B1F4D] text-white">
                  <th className="rounded-tl-xl px-4 py-3 font-extrabold">Entrance Exam</th>
                  <th className="px-4 py-3 font-extrabold">Subjects Covered</th>
                  <th className="rounded-tr-xl px-4 py-3 text-right font-extrabold">Total Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {examPatternRows.map((row) => (
                  <tr key={row.exam} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-black text-[#0B1F4D]">{row.exam}</td>
                    <td className="px-4 py-3 text-slate-700">{row.subjects}</td>
                    <td className="px-4 py-3 text-right font-black text-blue-800">{row.marks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    );
  }

  // =========================================================================
  // 4. STUDY MATERIAL SECTION (3 Pages)
  // =========================================================================
  if (page === 'notes-store') {
    const filtered = storeFilter === 'all' ? studyProducts : studyProducts.filter((p) => p.category === storeFilter);
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="Academy E-Store"
          title="Purchase PDF Notes,"
          highlight="Books & Test Packs"
          subtitle="Instant PDF downloads and home-delivered printed workbooks crafted by our RMS, Sainik & RIMC subject faculty."
          icon={<ShoppingBag className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="Study Material / Notes & Books Store"
        />
        <SubTabs tabs={materialTabs} active={page} onSelect={onNavigatePage} />

        <div className="flex flex-wrap gap-2">
          {([
            ['all', 'All Study Material'],
            ['pdf', 'Online PDF Notes'],
            ['book', 'Printed Books'],
            ['test', 'Solved PYQs & Test Packs'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStoreFilter(key)}
              className={storeFilter === key
                ? 'rounded-xl bg-[#0B1F4D] px-4 py-2 text-xs font-extrabold text-amber-300'
                : 'rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50'}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <article key={item.id} className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs transition hover:border-blue-300 hover:shadow-md">
              <div>
                <div className={`bg-gradient-to-br ${item.accent} p-4 text-white`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-amber-200">{item.targetExam}</span>
                    <span className="rounded-md bg-black/25 px-2 py-0.5 text-[10px] font-bold">{item.formatLabel}</span>
                  </div>
                  <h2 className="mt-3 font-serif text-base font-black leading-snug">{item.title}</h2>
                  <p className="mt-1 text-[11px] text-white/80">{item.pagesOrTests}</p>
                </div>
                <ul className="space-y-1.5 p-4 text-xs text-slate-700">
                  {item.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /><span>{h}</span></li>
                  ))}
                </ul>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-3">
                <div>
                  <span className="text-lg font-black text-[#0B1F4D]">₹{item.priceRupees}</span>
                  <span className="ml-1.5 text-xs text-slate-400 line-through">₹{item.mrpRupees}</span>
                  <p className="text-[10px] font-semibold text-emerald-700">+{paymentPercent}% payment fee</p>
                </div>
                <button type="button" onClick={() => onBuyNote(item)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-900">
                  <ShoppingBag className="h-3.5 w-3.5 text-amber-300" /> Buy Now
                </button>
              </div>
            </article>
          ))}
        </div>
      </main>
    );
  }

  if (page === 'previous-papers') {
    const pyqPacks = [
      { title: 'RMS CET Class 6th — 2016 to 2025 Solved Papers (10 Years)', format: 'PDF + Video Solutions', exam: 'RMS CET' },
      { title: 'RMS CET Class 9th — 2016 to 2025 Solved Papers (10 Years)', format: 'PDF + Detailed Key', exam: 'RMS CET' },
      { title: 'Sainik School AISSEE Class 6th — NTA 2018 to 2026 Papers', format: 'PDF + OMR Practice Sheet', exam: 'AISSEE' },
      { title: 'Sainik School AISSEE Class 9th — NTA 2018 to 2026 Papers', format: 'PDF + Chapter Analysis', exam: 'AISSEE' },
      { title: 'RIMC Dehradun — Last 12 Years Descriptive Maths & English Papers', format: 'Solved Model Answers PDF', exam: 'RIMC' },
    ];
    const pyqProduct = studyProducts.find((p) => p.id === 'pyq-10yr-pack') ?? studyProducts[0];
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="10-Year Archive"
          title="Previous Year"
          highlight="Solved Papers (PYQs)"
          subtitle="Authentic past entrance question papers with step-by-step solutions for RMS, Sainik School & RIMC Dehradun."
          icon={<Layers className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="Study Material / Previous Year Papers"
        />
        <SubTabs tabs={materialTabs} active={page} onSelect={onNavigatePage} />

        <div className="space-y-3">
          {pyqPacks.map((p) => (
            <div key={p.title} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-black text-blue-800">{p.exam}</span>
                <h2 className="mt-1.5 text-sm font-black text-[#0B1F4D]">{p.title}</h2>
                <p className="text-xs text-slate-500">{p.format}</p>
              </div>
              <button type="button" onClick={() => onBuyNote(pyqProduct)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-900">
                <Download className="h-3.5 w-3.5 text-amber-300" /> Unlock PYQ Pack (₹{pyqProduct.priceRupees})
              </button>
            </div>
          ))}
        </div>
      </main>
    );
  }

  if (page === 'prospectus-downloads') {
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="Official Downloads"
          title="Our Prospectus &"
          highlight="Free Downloads"
          subtitle="Download or print the official 2026–27 Academy Prospectus, Exam Calendar, and OMR Practice guidelines."
          icon={<BookMarked className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="Study Material / Prospectus & Downloads"
        />
        <SubTabs tabs={materialTabs} active={page} onSelect={onNavigatePage} />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/60 p-5">
            <BookOpen className="h-7 w-7 text-amber-700" />
            <h2 className="mt-3 font-serif text-lg font-black text-[#0B1F4D]">Official Prospectus 2026–27</h2>
            <p className="mt-1 text-xs leading-5 text-slate-700">Complete course roadmap, fee structure, faculty list, and Student/Parents App guide.</p>
            <button type="button" onClick={onOpenProspectus} className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-4 py-2 text-xs font-extrabold text-white">
              <Printer className="h-3.5 w-3.5 text-amber-300" /> Open &amp; Print Prospectus
            </button>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <CalendarDays className="h-7 w-7 text-blue-700" />
            <h2 className="mt-3 font-serif text-lg font-black text-[#0B1F4D]">Defence Exam Calendar 2026–27</h2>
            <p className="mt-1 text-xs leading-5 text-slate-700">RMS CET (13 Dec 2026), AISSEE (31 Jan 2027), RIMC June &amp; December cycles.</p>
            <button type="button" onClick={() => onNavigatePage('exam-pattern')} className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-extrabold text-[#0B1F4D] hover:bg-slate-50">
              View Exam Pattern <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <Smartphone className="h-7 w-7 text-emerald-700" />
            <h2 className="mt-3 font-serif text-lg font-black text-[#0B1F4D]">Cadet Mobile App Setup</h2>
            <p className="mt-1 text-xs leading-5 text-slate-700">Access live classes, daily practice quizzes, and performance analytics on Student &amp; Parents App.</p>
            <button type="button" onClick={onOpenStudentApp} className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white">
              Open Student App
            </button>
          </div>
        </div>
      </main>
    );
  }

  // =========================================================================
  // 5. TEST SERIES & LIVE STUDY ROOM SECTION (3 Pages)
  // =========================================================================
  if (page === 'test-series') {
    const testPacks = [
      { title: 'RMS CET All-India Mock Test Series (Class 6th & 9th)', count: '25 Full-Length + 40 Chapter Tests', price: 349 },
      { title: 'Sainik School NTA AISSEE OMR & CBT Test Series', count: '30 Full-Length + 50 Topic Quizzes', price: 399 },
      { title: 'RIMC Dehradun Descriptive & Objective Test Series', count: '15 Evaluated Descriptive Papers + Viva', price: 599 },
    ];
    const pyqProduct = studyProducts.find((p) => p.category === 'test') ?? studyProducts[0];
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="Performance Analytics"
          title="Online CBT &"
          highlight="OMR Test Series"
          subtitle="Real exam timer, All-India Rank leaderboard, and AI-powered weak-topic analysis for every test."
          icon={<BarChart3 className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="Test Series / Online & OMR Mocks"
        />
        <SubTabs tabs={testTabs} active={page} onSelect={onNavigatePage} />

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {testPacks.map((tp) => (
            <article key={tp.title} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <span className="rounded-full bg-indigo-50 px-3 py-0.5 text-[10px] font-black text-indigo-800">{tp.count}</span>
                <h2 className="mt-3 font-serif text-lg font-black text-[#0B1F4D]">{tp.title}</h2>
                <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Instant Scorecard &amp; AIR Ranking</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Detailed Step-by-Step Solutions</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Parent App Score Notifications</li>
                </ul>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-lg font-black text-[#0B1F4D]">₹{tp.price}</span>
                <button type="button" onClick={() => onBuyNote({ ...pyqProduct, title: tp.title, priceRupees: tp.price })} className="rounded-xl bg-[#0B1F4D] px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-900">
                  Enroll Test Series
                </button>
              </div>
            </article>
          ))}
        </div>
      </main>
    );
  }

  if (page === 'scholarship-test') {
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge={`Scholarship Exam Fee: ₹${scholarshipFeeRupees}`}
          title="All-India Cadet"
          highlight="Scholarship Test"
          subtitle="Win up to 100% merit tuition waiver on RIMC, RMS & Sainik School online live batches."
          icon={<Trophy className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="Test Series / Scholarship Test"
        />
        <SubTabs tabs={testTabs} active={page} onSelect={onNavigatePage} />

        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-8">
            <h2 className="font-serif text-xl font-black text-[#0B1F4D]">Merit Scholarship Fee Waiver Slabs</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { rank: 'Rank 1 – 10', waiver: '100% Waiver', cls: 'bg-amber-50 border-amber-300 text-amber-900' },
                { rank: 'Rank 11 – 50', waiver: '75% Waiver', cls: 'bg-emerald-50 border-emerald-300 text-emerald-900' },
                { rank: 'Rank 51 – 150', waiver: '50% Waiver', cls: 'bg-blue-50 border-blue-300 text-blue-900' },
                { rank: 'Rank 151 – 500', waiver: '25% Waiver', cls: 'bg-purple-50 border-purple-300 text-purple-900' },
              ].map((s) => (
                <div key={s.rank} className={`rounded-2xl border-2 p-4 text-center ${s.cls}`}>
                  <p className="text-xs font-extrabold">{s.rank}</p>
                  <p className="mt-1 font-serif text-xl font-black">{s.waiver}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs leading-6 text-slate-600">
              Scholarship exam is conducted online for Class 4th to 8th students preparing for Class 6th, 8th (RIMC) &amp; 9th defence school admissions. Registration fee is ₹{scholarshipFeeRupees} (+{paymentPercent}% payment gateway fee).
            </p>
          </div>
          <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-b from-[#0B1F4D] to-[#173983] p-6 text-white lg:col-span-4">
            <div>
              <p className="text-xs font-black uppercase text-amber-300">Direct Portal Form</p>
              <h3 className="mt-2 font-serif text-xl font-black">Apply Inside This Portal</h3>
              <p className="mt-2 text-xs text-sky-100">Fill the NGO-style Scholarship Application Form and complete UPI payment seamlessly right here.</p>
            </div>
            <button type="button" onClick={() => onOpenForm('scholarship')} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-xs font-black text-[#071A47] hover:bg-amber-300">
              Open Scholarship Form (₹{scholarshipFeeRupees}) <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (page === 'live-study-room') {
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="Web-Only Live Classroom"
          title="Live Study Room &"
          highlight="Academy Live Meet"
          subtitle="Interactive web chalkboard, instant speed quiz polls, and live doubt queue — strictly unrecorded for 100% live discipline."
          icon={<Radio className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="Test Series / Live Study Room"
        />
        <SubTabs tabs={testTabs} active={page} onSelect={onNavigatePage} />

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="rounded-2xl border-2 border-rose-200 bg-white p-6 shadow-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-[11px] font-black text-rose-800">
              <ShieldAlert className="h-3.5 w-3.5" /> No Class Recording · 100% Live Focus
            </span>
            <h2 className="mt-3 font-serif text-xl font-black text-[#0B1F4D]">Web Live Study Room</h2>
            <p className="mt-2 text-xs leading-6 text-slate-600">
              Specially engineered for young cadets: interactive green chalkboard, real-time RMS/Sainik speed polls, raise-hand mic controls, and live doubt queue — directly in the web browser without class recording.
            </p>
            <button type="button" onClick={onOpenLiveStudyRoom} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-rose-700">
              <MonitorPlay className="h-4 w-4" /> Launch Live Study Room Now
            </button>
          </div>

          <div className="rounded-2xl border-2 border-emerald-200 bg-white p-6 shadow-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-black text-emerald-800">
              <Lock className="h-3.5 w-3.5" /> HD Video Counselling &amp; PTM
            </span>
            <h2 className="mt-3 font-serif text-xl font-black text-[#0B1F4D]">{academyName} Live Meet</h2>
            <p className="mt-2 text-xs leading-6 text-slate-600">
              Join Parent-Teacher Meetings, admission counselling sessions, faculty interviews, and live student orientation rooms with your room code.
            </p>
            <button type="button" onClick={onOpenLiveMeet} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700">
              <Video className="h-4 w-4" /> Join Academy Live Meet
            </button>
          </div>
        </div>
      </main>
    );
  }

  // =========================================================================
  // 6. RESULTS SECTION
  // =========================================================================
  if (page === 'results') {
    const filteredResults = resultFilter === 'all'
      ? results
      : results.filter((r) => r.batch.toLowerCase().includes(resultFilter.toLowerCase()) || r.badge.toLowerCase().includes(resultFilter.toLowerCase()));
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="Hall of Fame · 1000+ Selections"
          title="Our Proud"
          highlight="Selections & Results"
          subtitle="Consistent All-India selections in RIMC Dehradun, Rashtriya Military Schools (RMS), and Sainik Schools."
          icon={<Trophy className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="Results / Hall of Fame"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(['all', 'RIMC', 'RMS', 'Sainik'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setResultFilter(f)}
                className={resultFilter === f
                  ? 'rounded-full bg-[#0B1F4D] px-4 py-1.5 text-xs font-extrabold text-amber-300'
                  : 'rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50'}
              >
                {f === 'all' ? 'All Selections' : f}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => onOpenForm('scholarship')} className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-[#071A47] hover:bg-amber-300">
            Apply for Next Scholarship Test (₹{scholarshipFeeRupees})
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filteredResults.map((r) => (
            <div key={r.roll} className="flex items-center gap-3.5 rounded-2xl border-2 border-amber-300/70 bg-white p-4 shadow-xs">
              <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${r.tone} font-serif text-base font-black text-white ring-4 ring-amber-300`}>
                {r.initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-black text-[#0B1F4D]">{r.name}</p>
                <p className="text-[11px] font-bold text-slate-600">Roll No.: {r.roll}</p>
                <p className="text-[11px] font-semibold text-slate-500">Batch: {r.batch}</p>
                <span className="mt-1 inline-block rounded-full bg-rose-700 px-2.5 py-0.5 text-[10px] font-extrabold text-white">{r.badge}</span>
              </div>
            </div>
          ))}
        </div>
      </main>
    );
  }

  // =========================================================================
  // 7. STAFF & FACULTY SECTION
  // =========================================================================
  if (page === 'staff') {
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge="Academic Mentors"
          title="Our Expert"
          highlight="Faculty & Staff"
          subtitle="Experienced subject specialists dedicated to RIMC Dehradun, RMS CET & Sainik School AISSEE mentorship."
          icon={<Users className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="Staff / Expert Faculty Team"
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {faculty.map((f) => (
            <article key={f.name} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className={`grid h-16 w-16 shrink-0 place-items-center rounded-full bg-gradient-to-br ${f.color} font-serif text-lg font-black text-amber-200 ring-2 ring-amber-300`}>
                {f.initials}
              </div>
              <div className="min-w-0">
                <span className="rounded-full bg-[#0B1F4D] px-2.5 py-0.5 text-[10px] font-extrabold text-amber-300">{f.role}</span>
                <h2 className="mt-1.5 text-sm font-black text-[#0B1F4D]">{f.name}</h2>
                <p className="mt-0.5 text-xs text-slate-600">{f.exp}</p>
              </div>
            </article>
          ))}
        </div>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div>
            <h3 className="font-serif text-lg font-black text-[#0B1F4D]">Academy Staff Web Desk &amp; Teaching Careers</h3>
            <p className="mt-1 text-xs text-slate-600">Existing staff can manage fees/notices on the web desk, and aspiring teachers can apply via our Job Form.</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={onOpenStaffWeb} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-blue-900">
              <UserCheck className="h-3.5 w-3.5 text-amber-300" /> Staff Web Login
            </button>
            <button type="button" onClick={() => onOpenForm('job')} className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-rose-800">
              <Briefcase className="h-3.5 w-3.5" /> Apply for Faculty / Job
            </button>
          </div>
        </section>
      </main>
    );
  }

  // =========================================================================
  // 8. ADMISSIONS PROCESS & FEE STRUCTURE SECTION
  // =========================================================================
  if (page === 'admission-process') {
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageBanner
          badge={`Payment % Active (${paymentPercent}%)`}
          title="Admissions Process &"
          highlight="Fee Structure"
          subtitle="All forms — Registration, Admission, Scholarship & Job — open directly inside this portal with transparent fee breakdown."
          icon={<Wallet className="h-7 w-7" />}
          onBackHome={() => onNavigatePage('home')}
          sectionLabel="Admissions / Process & Fees"
        />

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { step: '01', title: 'Online Registration', desc: `Submit student details with ₹${registrationFeeRupees} registration fee.` },
            { step: '02', title: 'Choose Target Exam', desc: 'Select RIMC Dehradun, RMS CET, or Sainik School AISSEE batch.' },
            { step: '03', title: 'Online Fee Payment', desc: `Pay adjustable Academy Admission Fee (₹${admissionFeeRupees.toLocaleString('en-IN')}) via UPI QR.` },
            { step: '04', title: 'Start Live Classes', desc: 'Get instant Student & Parents App access + Live Study Room entry.' },
          ].map((s) => (
            <div key={s.step} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <span className="inline-block rounded-full bg-amber-400 px-3 py-0.5 text-xs font-black text-[#071A47]">Step {s.step}</span>
              <h2 className="mt-3 font-serif text-base font-black text-[#0B1F4D]">{s.title}</h2>
              <p className="mt-1 text-xs leading-5 text-slate-600">{s.desc}</p>
            </div>
          ))}
        </section>

        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <button type="button" onClick={() => onOpenForm('registration')} className="rounded-2xl border-2 border-blue-200 bg-blue-50/70 p-5 text-left transition hover:border-blue-500">
            <span className="text-[10px] font-black uppercase text-blue-800">Fixed Fee · ₹{registrationFeeRupees}</span>
            <p className="mt-2 font-serif text-lg font-black text-[#0B1F4D]">Registration Form →</p>
          </button>
          <button type="button" onClick={() => onOpenForm('admission')} className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 p-5 text-left transition hover:border-emerald-500">
            <span className="text-[10px] font-black uppercase text-emerald-800">Adjustable · ₹{admissionFeeRupees.toLocaleString('en-IN')}</span>
            <p className="mt-2 font-serif text-lg font-black text-[#0B1F4D]">Admission Form →</p>
          </button>
          <button type="button" onClick={() => onOpenForm('scholarship')} className="rounded-2xl border-2 border-amber-300 bg-amber-50/70 p-5 text-left transition hover:border-amber-500">
            <span className="text-[10px] font-black uppercase text-amber-800">Fixed Fee · ₹{scholarshipFeeRupees}</span>
            <p className="mt-2 font-serif text-lg font-black text-[#0B1F4D]">Scholarship Form →</p>
          </button>
          <button type="button" onClick={() => onOpenForm('job')} className="rounded-2xl border-2 border-rose-200 bg-rose-50/70 p-5 text-left transition hover:border-rose-500">
            <span className="text-[10px] font-black uppercase text-rose-800">Free · Academy Careers</span>
            <p className="mt-2 font-serif text-lg font-black text-[#0B1F4D]">Job / Faculty Form →</p>
          </button>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-5 py-4 text-xs text-emerald-950">
          <span className="inline-flex items-center gap-2 font-bold">
            <Percent className="h-4 w-4 text-emerald-700" /> Transparent {paymentPercent}% online payment gateway fee applies on paid forms.
          </span>
          <button type="button" onClick={onOpenStaffWeb} className="font-black text-[#0B1F4D] underline">
            Staff: Adjust Admission Fee
          </button>
        </div>
      </main>
    );
  }

  // =========================================================================
  // 9. CONTACT US SECTION
  // =========================================================================
  const waDigits = contactPhone.replace(/[^0-9]/g, '');
  const waHref = waDigits ? `https://api.whatsapp.com/send?phone=${waDigits.startsWith('91') ? waDigits : `91${waDigits.replace(/^0+/, '')}`}` : '#';

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <PageBanner
        badge="Campus Helpdesk"
        title="Contact"
        highlight={academyName}
        subtitle="Reach out for RIMC, RMS & Sainik School admission counselling, batch timings, or parent support."
        icon={<Headphones className="h-7 w-7" />}
        onBackHome={() => onNavigatePage('home')}
        sectionLabel="Contact Us"
      />

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
          <h2 className="font-serif text-xl font-black text-[#0B1F4D]">Direct Helpdesk &amp; Campus Address</h2>
          <ul className="space-y-3 text-xs text-slate-700">
            <li className="flex items-start gap-3 rounded-xl bg-slate-50 p-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div><p className="font-black text-[#0B1F4D]">Campus Address</p><p className="mt-0.5">{address}</p></div>
            </li>
            <li className="flex items-start gap-3 rounded-xl bg-slate-50 p-3">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div><p className="font-black text-[#0B1F4D]">Helpline Number</p><a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="mt-0.5 font-bold text-blue-800 hover:underline">{contactPhone}</a></div>
            </li>
            <li className="flex items-start gap-3 rounded-xl bg-slate-50 p-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div><p className="font-black text-[#0B1F4D]">Official Email</p><a href={`mailto:${contactEmail}`} className="mt-0.5 font-bold text-blue-800 hover:underline">{contactEmail}</a></div>
            </li>
            <li className="flex items-start gap-3 rounded-xl bg-slate-50 p-3">
              <Globe className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div><p className="font-black text-[#0B1F4D]">Website</p><p className="mt-0.5 font-bold">{websiteLabel}</p></div>
            </li>
          </ul>
          <div className="flex flex-wrap gap-2 pt-2">
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-4 py-2 text-xs font-extrabold text-white">
              <MessageCircle className="h-4 w-4" /> WhatsApp Support
            </a>
            <button type="button" onClick={onOpenLiveMeet} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-4 py-2 text-xs font-extrabold text-white">
              <Video className="h-4 w-4 text-amber-300" /> Join Live Meet
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
          <h2 className="font-serif text-xl font-black text-[#0B1F4D]">Request Admission Callback / Enquiry</h2>
          <p className="mt-1 text-xs text-slate-600">Fill your details below and our Academy counsellor will call you back with batch details.</p>

          {contactSubmitted ? (
            <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-xs text-emerald-900">
              <p className="text-sm font-black">✓ Enquiry Submitted Successfully!</p>
              <p className="mt-1">{contactSubmitted}</p>
              <button type="button" onClick={() => setContactSubmitted(null)} className="mt-3 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white">
                Send Another Enquiry
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setContactSubmitted(`Thank you ${contactForm.parentName}! Reference ID: ENQ-${Date.now().toString().slice(-6)}. Our counsellor will contact ${contactForm.mobile} shortly for ${contactForm.targetExam}.`);
                setContactForm({ parentName: '', studentName: '', mobile: '', targetExam: 'RMS + Sainik School (Class 6th)', message: '' });
              }}
              className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2"
            >
              <label className="text-xs font-bold text-slate-700">
                Parent / Guardian Name *
                <input required value={contactForm.parentName} onChange={(e) => setContactForm((p) => ({ ...p, parentName: e.target.value }))} placeholder="Enter parent name" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Student Name *
                <input required value={contactForm.studentName} onChange={(e) => setContactForm((p) => ({ ...p, studentName: e.target.value }))} placeholder="Enter cadet name" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Mobile / WhatsApp Number *
                <input required value={contactForm.mobile} onChange={(e) => setContactForm((p) => ({ ...p, mobile: e.target.value }))} placeholder="10-digit mobile number" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Target Entrance Exam
                <select value={contactForm.targetExam} onChange={(e) => setContactForm((p) => ({ ...p, targetExam: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900">
                  <option>RMS + Sainik School (Class 6th)</option>
                  <option>RMS + Sainik School (Class 9th)</option>
                  <option>RIMC Dehradun (Class 8th Entry)</option>
                  <option>Scholarship Test / Notes Enquiry</option>
                </select>
              </label>
              <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                Message / Query
                <textarea rows={3} value={contactForm.message} onChange={(e) => setContactForm((p) => ({ ...p, message: e.target.value }))} placeholder="Ask about batch timings, admission fee, scholarship, or study material..." className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900" />
              </label>
              <div className="sm:col-span-2">
                <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[#0B1F4D] px-6 py-2.5 text-xs font-extrabold text-white hover:bg-blue-900">
                  <Send className="h-3.5 w-3.5 text-amber-300" /> Submit Callback Request
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </main>
  );
};

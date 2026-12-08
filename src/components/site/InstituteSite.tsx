// Premium Multi-Industry Public Website Template (Education & Hospital) at eltnoy.com/i/<username>
// and www.<username>.eltnoy.com. Uses the ELTNOY purple/white/indigo design system with direct
// student login (no generic login dropdown) and DB-enforced ₹20,000 white-label branding control.
import React, { useEffect, useState } from 'react';
import {
  Activity, ArrowRight, Award, BadgeCheck, Bell, BookOpen, Briefcase, Building2, CalendarDays,
  ChevronLeft, ChevronRight, Clock, ExternalLink, GraduationCap, Heart, HeartHandshake, IdCard,
  Image as ImageIcon, Link2, Mail, MapPin, Megaphone, Menu, Phone, PhoneCall, ShieldCheck,
  Sparkles, Stethoscope, Trophy, Users, X,
} from 'lucide-react';
import { SECTION_LABEL, type SectionKey, type SiteTemplate } from '../../utils/instituteWebsite';
import {
  ORG_TYPE_BY_CODE, type BuilderContentPayload, type OrgTypeCode, type TemplateFamily,
} from '../../utils/websiteBuilder';
import { dateText } from '../../utils/settingsView';

export interface SiteExam {
  id: string;
  code: string;
  title: string;
  category: string;
  mode: string;
  applicationOpens: string | null;
  applicationCloses: string | null;
  examDate: string | null;
  feeRupees: number;
  status: string;
  section: string;
}

export interface SiteListing {
  id: string;
  type: string;
  title: string;
  description: string;
  eligibility: string;
  deadline: string | null;
  applyUrl: string | null;
}

export interface SiteData {
  site: {
    username: string;
    title: string;
    tagline: string;
    about: string;
    siteTemplate?: SiteTemplate;
    organizationTypeCode?: OrgTypeCode | string;
    templateFamily?: TemplateFamily | string;
    instituteCode?: string | null;
    builderContent?: Partial<BuilderContentPayload> | null;
    customDomain?: string | null;
    brandingRemoved?: boolean;
    brandingCompany?: { name: string; email: string };
    socialLinks: Record<string, string>;
    importantLinks: Array<{ label: string; url: string }>;
    showSections: Record<string, boolean>;
  };
  institute: {
    name: string;
    type: string;
    registrationNumber: string;
    affiliation: string;
    address: string;
    state: string;
    district: string;
    pinCode: string;
    email: string;
    phone: string;
    website: string;
    head: { name: string; designation: string } | null;
  } | null;
  media: {
    logo: string | null;
    banner: string | null;
    gallery: string[];
    videos?: string[];
  };
  notices: Array<{
    id: string;
    title: string;
    body: string;
    linkUrl: string;
    publishedAt: string | null;
  }>;
  examinations: SiteExam[];
  listings: SiteListing[];
}

const enabled = (data: SiteData, key: SectionKey) => data.site.showSections[key] !== false;
const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'O';

const statusLabel: Record<string, string> = {
  published: 'Not open yet',
  registration_open: 'Applications open',
  closed: 'Applications closed',
};

function candidateUrl(base: string, params: Record<string, string | undefined>): string {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v && v.trim()) clean[k] = v.trim();
  }
  const sep = base.includes('?') ? '&' : '?';
  const query = new URLSearchParams(clean).toString();
  return query ? `${base}${sep}${query}` : base;
}

function splitHeroHeading(fullName: string): { accent: string; rest: string } {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return { accent: fullName, rest: '' };
  if (words.length === 2) return { accent: words[0], rest: words[1] };
  return { accent: words.slice(0, 2).join(' '), rest: words.slice(2).join(' ') };
}

function noticeDateBadge(iso: string | null): { day: string; month: string } {
  if (!iso) return { day: '--', month: 'NEW' };
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) return { day: '--', month: 'NEW' };
  return {
    day: String(parsed.getDate()).padStart(2, '0'),
    month: parsed.toLocaleString('en-IN', { month: 'short' }),
  };
}

const EltLogoMark: React.FC<{ className?: string }> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="eltSiteMarkGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#7C3AED" />
        <stop offset="55%" stopColor="#4F46E5" />
        <stop offset="100%" stopColor="#06B6D4" />
      </linearGradient>
    </defs>
    <rect width="36" height="36" rx="10" fill="url(#eltSiteMarkGrad)" />
    <path d="M18 7L29 18L18 29L7 18Z" fill="none" stroke="#FFFFFF" strokeWidth="2.4" />
    <path d="M18 12.5L23.5 18L18 23.5L12.5 18Z" fill="#EDE9FE" />
  </svg>
);

const DEFAULT_EDUCATION_HIGHLIGHTS = [
  { title: 'Scholarships & Merit Support', sub: 'For Deserving Students', icon: 'users' as const },
  { title: 'Quality Education for All', sub: 'Structured Learning', icon: 'book' as const },
  { title: 'Transparent Examinations', sub: 'Online CBT & Results', icon: 'heart' as const },
  { title: 'Student Empowerment', sub: 'Guided Opportunities', icon: 'handshake' as const },
];

const DEFAULT_HOSPITAL_HIGHLIGHTS = [
  { title: '24/7 Emergency Care', sub: 'Rapid Clinical Response', icon: 'activity' as const },
  { title: 'Specialist Doctors', sub: 'Experienced Physicians', icon: 'stethoscope' as const },
  { title: 'Modern Diagnostics', sub: 'Labs & Imaging Desk', icon: 'shield' as const },
  { title: 'Compassionate Care', sub: 'Patient-First Standards', icon: 'heart' as const },
];

const HighlightCardIcon: React.FC<{
  kind: 'users' | 'book' | 'heart' | 'handshake' | 'activity' | 'stethoscope' | 'shield';
  className?: string;
}> = ({ kind, className = 'h-6 w-6' }) => {
  switch (kind) {
    case 'users': return <Users className={className} aria-hidden="true" />;
    case 'book': return <BookOpen className={className} aria-hidden="true" />;
    case 'heart': return <Heart className={className} aria-hidden="true" />;
    case 'handshake': return <HeartHandshake className={className} aria-hidden="true" />;
    case 'activity': return <Activity className={className} aria-hidden="true" />;
    case 'stethoscope': return <Stethoscope className={className} aria-hidden="true" />;
    case 'shield': return <ShieldCheck className={className} aria-hidden="true" />;
  }
};

/** `mediaUrl` turns a media id into a URL (public route, or the Institute's own route in dashboard preview). */
export const InstituteSite: React.FC<{
  data: SiteData;
  mediaUrl: (id: string) => string;
  candidatePortal: string;
  preview?: boolean;
}> = ({ data, mediaUrl, candidatePortal, preview = false }) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const orgCode = data.site.organizationTypeCode;
  const orgMeta = orgCode && orgCode in ORG_TYPE_BY_CODE
    ? ORG_TYPE_BY_CODE[orgCode as OrgTypeCode]
    : null;
  const isHospital = orgCode === 'ET-003' || data.site.siteTemplate === 'hospital';
  const isNgo = orgCode === 'ET-002' || data.site.siteTemplate === 'ngo';
  const industryLabel = isHospital ? 'Hospital' : 'Education';

  const cms = data.site.builderContent ?? null;
  const brandingRemoved = Boolean(data.site.brandingRemoved);
  const companyName = data.site.brandingCompany?.name || 'ELTNOY Pvt Ltd';
  const companyEmail = data.site.brandingCompany?.email || 'support@eltnoy.com';

  const siteSlug = data.site.username && data.site.username !== 'preview' ? data.site.username : undefined;
  const name = cms?.instituteName?.trim() || data.institute?.name || data.site.title || 'Organization';
  const title = data.site.title || name;
  const aboutText = cms?.about?.trim() || data.site.about || '';
  const contactEmail = cms?.contactEmail?.trim() || data.institute?.email || '';
  const contactPhone = cms?.contactPhone?.trim() || data.institute?.phone || '';
  const emergencyPhone = cms?.emergencyPhone?.trim() || contactPhone;
  const appointmentHours = cms?.appointmentHours?.trim() || 'Mon – Sat · 9:00 AM – 6:00 PM';
  const doctors = Array.isArray(cms?.doctors) ? cms.doctors.filter((d) => d.name?.trim()) : [];

  const address = cms?.address?.trim() || [
    data.institute?.address,
    data.institute?.district,
    data.institute?.state,
    data.institute?.pinCode,
  ].filter(Boolean).join(', ');

  const examsFor = (section: string) => data.examinations.filter((e) => e.section === section);
  const recruitmentListings = data.listings.filter((l) => l.type === 'teacher_recruitment');
  const examListings = data.listings.filter((l) => l.type !== 'teacher_recruitment');
  const openExams = data.examinations.filter((e) => e.status === 'registration_open');
  const singleOpenExam = openExams.length === 1 ? openExams[0] : null;
  const applyTargetProps = preview ? { target: '_blank', rel: 'noopener noreferrer' } : {};

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightboxIndex(null);
      else if (event.key === 'ArrowRight') setLightboxIndex((i) => (i === null ? null : (i + 1) % data.media.gallery.length));
      else if (event.key === 'ArrowLeft') setLightboxIndex((i) => (i === null ? null : (i - 1 + data.media.gallery.length) % data.media.gallery.length));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, data.media.gallery.length]);

  const showSection = (key: SectionKey, hasItems: boolean) => enabled(data, key) && (preview || hasItems);
  const showNotices = showSection('notices', data.notices.length > 0);
  const showExams = showSection('examinations', examsFor('examinations').length > 0 || examListings.length > 0);
  const showAdmissions = showSection('admissions', examsFor('admissions').length > 0);
  const showRecruitment = showSection('recruitment', examsFor('recruitment').length > 0 || recruitmentListings.length > 0);
  const showScholarships = showSection('scholarships', examsFor('scholarships').length > 0);
  const showGallery = showSection('gallery', data.media.gallery.length > 0);
  const showAbout = showSection('about', Boolean(aboutText || data.institute?.registrationNumber || data.institute?.affiliation || data.institute?.head));
  const showContact = showSection('contact', Boolean(address || contactPhone || contactEmail || data.institute?.website || Object.keys(data.site.socialLinks).length));

  const go = (id: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    setMobileNavOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  // Direct Student Login links (always pass `site=<username>` so Student Dashboard's "Public website" returns here)
  const applyOnlineHref = singleOpenExam
    ? candidateUrl(candidatePortal, { exam: singleOpenExam.code, site: siteSlug })
    : openExams.length > 0
      ? '#site-opportunities'
      : candidateUrl(candidatePortal, { site: siteSlug });
  const admitCardHref = candidateUrl(candidatePortal, { service: 'admit-card', site: siteSlug });
  const checkResultHref = candidateUrl(candidatePortal, { service: 'results', site: siteSlug });

  // Navigation items (NO Login dropdown, NO generic Login button)
  const navItems: Array<[string, string]> = [
    ['Home', 'site-top'],
    ['About', 'site-about-bento'],
    ...(isHospital
      ? [
        ...(doctors.length > 0 || preview ? [['Doctors', 'site-doctors'] as [string, string]] : []),
        ['Departments', 'site-departments'] as [string, string],
        ['Appointments', 'site-appointments'] as [string, string],
      ]
      : [
        ...(showScholarships ? [['Scholarships', 'site-scholarships'] as [string, string]] : []),
        ...(showExams ? [['Examinations', 'site-examinations'] as [string, string]] : []),
        ...(showAdmissions ? [['Admissions', 'site-admissions'] as [string, string]] : []),
        ...(cms && Array.isArray(cms.courses) && cms.courses.length > 0 ? [['Courses', 'site-courses'] as [string, string]] : []),
      ]),
    ...(showGallery ? [['Gallery', 'site-gallery'] as [string, string]] : []),
    ...(showContact ? [['Contact', 'site-contact'] as [string, string]] : []),
  ];

  // Dynamic hero pillars from tagline or industry defaults
  const rawTagline = (cms?.tagline?.trim() || data.site.tagline || '').trim();
  const taglinePillars = rawTagline && /[•|·,]/.test(rawTagline)
    ? rawTagline.split(/[•|·,]+/).map((s) => s.trim()).filter(Boolean).slice(0, 3)
    : isHospital
      ? ['Healthcare', 'Specialists', '24/7 Care']
      : isNgo
        ? ['Education', 'Empowerment', 'Social Welfare']
        : ['Academics', 'Admissions', 'Excellence'];

  const heroDescription = rawTagline && !/[•|·,]/.test(rawTagline)
    ? rawTagline
    : aboutText
      ? (aboutText.length > 155 ? `${aboutText.slice(0, 152).trim()}…` : aboutText)
      : isHospital
        ? 'Committed to compassionate medical care, qualified specialists, and modern healthcare facilities.'
        : 'Committed to providing quality education, scholarships, and verified opportunities for a brighter future.';

  const headingParts = splitHeroHeading(name);
  const heroPhotoId = data.media.banner || data.media.gallery[0] || null;
  const aboutPhotoId = data.media.gallery[0] || data.media.banner || null;

  const customHighlights = (cms?.facilities ?? []).slice(0, 4).map((fac, idx) => ({
    title: fac,
    sub: isHospital ? 'Clinical Facility' : 'Key Highlight',
    icon: (isHospital
      ? (['activity', 'stethoscope', 'shield', 'heart'] as const)[idx % 4]
      : (['users', 'book', 'heart', 'handshake'] as const)[idx % 4]),
  }));
  const highlightCards = customHighlights.length >= 2
    ? customHighlights
    : isHospital
      ? DEFAULT_HOSPITAL_HIGHLIGHTS
      : DEFAULT_EDUCATION_HIGHLIGHTS;

  const topNotices = data.notices.slice(0, 3);
  const socialEntries = Object.entries(data.site.socialLinks || {}).filter(([, url]) => Boolean(url));

  const ExamCards: React.FC<{ items: SiteExam[]; empty: string }> = ({ items, empty }) => items.length ? (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {items.map((exam) => {
        const isOpen = exam.status === 'registration_open';
        const isClosed = exam.status === 'closed';
        return (
          <li key={exam.id} className="flex flex-col justify-between rounded-2xl border border-purple-100 bg-white p-5 shadow-sm transition hover:border-purple-300 hover:shadow-md">
            <div>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-purple-700">
                    {exam.code} · {exam.category} · {exam.mode}
                  </p>
                  <h3 className="mt-1 text-lg font-extrabold text-[#1E1B4B]">{exam.title}</h3>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${isOpen ? 'bg-emerald-50 text-emerald-700' : isClosed ? 'bg-slate-100 text-slate-600' : 'bg-purple-50 text-purple-800'}`}>
                  {statusLabel[exam.status] ?? exam.status}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-xl bg-purple-50/50 p-3 text-xs text-slate-700">
                <div><dt className="font-semibold text-slate-500">Application window</dt><dd className="font-semibold text-slate-900">{dateText(exam.applicationOpens)} – {dateText(exam.applicationCloses)}</dd></div>
                <div><dt className="font-semibold text-slate-500">Exam date</dt><dd className="font-semibold text-slate-900">{dateText(exam.examDate)}</dd></div>
                <div><dt className="font-semibold text-slate-500">Application fee</dt><dd className="font-semibold text-slate-900">{exam.feeRupees ? `₹${exam.feeRupees.toLocaleString('en-IN')}` : 'No fee'}</dd></div>
                <div><dt className="font-semibold text-slate-500">Mode</dt><dd className="font-semibold capitalize text-slate-900">{exam.mode}</dd></div>
              </dl>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              {isOpen ? (
                <a
                  href={candidateUrl(candidatePortal, { exam: exam.code, site: siteSlug })}
                  {...applyTargetProps}
                  className="inline-flex items-center gap-2 rounded-full bg-purple-700 px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-purple-800"
                >
                  Apply Online <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-500">
                  {statusLabel[exam.status] ?? 'Unavailable'}
                </span>
              )}
              {contactEmail && (
                <a href={`mailto:${contactEmail}`} className="text-xs font-semibold text-purple-700 hover:underline">
                  Helpdesk
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  ) : <p className="rounded-2xl border border-dashed border-purple-200 bg-white p-5 text-sm text-slate-500">{empty}</p>;

  const ListingCards: React.FC<{ items: SiteListing[] }> = ({ items }) => items.length ? (
    <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
      {items.map((listing) => (
        <li key={listing.id} className="flex flex-col justify-between rounded-2xl border border-purple-100 bg-white p-5 shadow-sm">
          <div>
            <h3 className="text-base font-extrabold text-[#1E1B4B]">{listing.title}</h3>
            {listing.description && <p className="mt-1.5 text-sm text-slate-600">{listing.description}</p>}
            {listing.eligibility && <p className="mt-2 text-xs text-slate-600"><span className="font-semibold text-slate-800">Eligibility:</span> {listing.eligibility}</p>}
            {listing.deadline && <p className="mt-1 text-xs text-slate-600"><span className="font-semibold text-slate-800">Last date:</span> {dateText(listing.deadline)}</p>}
          </div>
          <div className="mt-4">
            {listing.applyUrl ? (
              <a href={listing.applyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-purple-700 px-4 py-2 text-xs font-bold text-white hover:bg-purple-800">
                Apply online <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : contactEmail ? (
              <a href={`mailto:${contactEmail}`} className="inline-flex rounded-full border border-purple-200 px-3.5 py-2 text-xs font-bold text-purple-800 hover:bg-purple-50">
                Contact organization
              </a>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  ) : null;

  return (
    <div id="site-top" className="min-h-screen bg-[#F7F6FC] text-slate-900 antialiased">
      {preview && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-amber-950">
          Live Preview ({industryLabel} Template{orgMeta ? ` · ${orgMeta.name}` : ''}) —{' '}
          {brandingRemoved
            ? 'White-Label active (ELTNOY Pvt Ltd watermark removed).'
            : 'Default ELTNOY Pvt Ltd branding shown (removable via ₹20,000 White-Label upgrade).'}
        </div>
      )}

      {/* Top Contact & Social Bar */}
      <div className="bg-[#1E1B4B] px-4 py-2 text-xs text-indigo-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {(contactEmail || !brandingRemoved) && (
              <a
                href={`mailto:${contactEmail || companyEmail}`}
                className="inline-flex items-center gap-1.5 font-medium text-indigo-100 transition hover:text-white"
              >
                <Mail className="h-3.5 w-3.5 text-purple-300" aria-hidden="true" />
                {contactEmail || companyEmail}
              </a>
            )}
            {contactPhone && (
              <>
                <span className="hidden opacity-40 sm:inline">|</span>
                <a
                  href={`tel:${contactPhone.replace(/[\s-]/g, '')}`}
                  className="inline-flex items-center gap-1.5 font-medium text-indigo-100 transition hover:text-white"
                >
                  <Phone className="h-3.5 w-3.5 text-purple-300" aria-hidden="true" />
                  {contactPhone}
                </a>
              </>
            )}
            {isHospital && emergencyPhone && (
              <>
                <span className="hidden opacity-40 sm:inline">|</span>
                <a
                  href={`tel:${emergencyPhone.replace(/[\s-]/g, '')}`}
                  className="inline-flex items-center gap-1.5 font-bold text-rose-300 transition hover:text-rose-200"
                >
                  <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                  Emergency: {emergencyPhone}
                </a>
              </>
            )}
          </div>
          {socialEntries.length > 0 && (
            <div className="flex items-center gap-3">
              {socialEntries.map(([key, url]) => (
                <a
                  key={key}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-bold uppercase tracking-wider text-indigo-200 transition hover:text-white"
                >
                  {key === 'x' ? 'X' : key}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Sticky Header — NO Login dropdown, NO generic Login button */}
      <header className="sticky top-0 z-30 border-b border-purple-100/80 bg-white/95 shadow-xs backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <a href="#site-top" onClick={go('site-top')} className="flex min-w-0 items-center gap-3">
            {!brandingRemoved && (
              <div className="hidden items-center gap-2.5 sm:flex">
                <EltLogoMark className="h-8 w-8 shrink-0" />
                <div className="leading-none">
                  <span className="block text-base font-black tracking-tight text-[#1E1B4B]">ELTNOY</span>
                  <span className="block text-[9px] font-bold tracking-[0.14em] text-slate-500">EXAMINATION PORTAL</span>
                </div>
                <span className="mx-1 h-7 w-px bg-slate-200" aria-hidden="true" />
              </div>
            )}
            {data.media.logo ? (
              <img
                src={mediaUrl(data.media.logo)}
                alt={`${name} logo`}
                className="h-10 w-10 shrink-0 rounded-xl border border-purple-100 bg-white object-contain p-0.5 shadow-xs"
              />
            ) : (
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-purple-700 to-indigo-800 text-sm font-black text-white shadow-xs"
                aria-hidden="true"
              >
                {initials(name)}
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-sm font-black leading-tight text-[#1E1B4B] sm:text-base">{title}</span>
              {orgMeta && (
                <span className="block truncate text-[11px] font-semibold text-purple-700">
                  {orgMeta.shortLabel}{data.site.instituteCode ? ` · ${data.site.instituteCode}` : ''}
                </span>
              )}
            </span>
          </a>

          {/* Desktop Navigation Pills */}
          <nav aria-label="Website sections" className="hidden items-center gap-1.5 lg:flex">
            {navItems.map(([label, id], idx) => (
              <a
                key={id}
                href={`#${id}`}
                onClick={go(id)}
                className={idx === 0
                  ? 'rounded-full bg-purple-700 px-4 py-1.5 text-sm font-bold text-white shadow-xs transition hover:bg-purple-800'
                  : 'rounded-full px-3.5 py-1.5 text-sm font-semibold text-[#1E1B4B] transition hover:bg-purple-50 hover:text-purple-800'}
              >
                {label}
              </a>
            ))}
          </nav>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="inline-flex rounded-xl border border-purple-200 p-2 text-[#1E1B4B] lg:hidden"
          >
            {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileNavOpen && (
          <nav aria-label="Mobile sections" className="border-t border-purple-100 bg-white px-4 py-3 lg:hidden">
            <div className="flex flex-wrap gap-2">
              {navItems.map(([label, id], idx) => (
                <a
                  key={id}
                  href={`#${id}`}
                  onClick={go(id)}
                  className={idx === 0
                    ? 'rounded-full bg-purple-700 px-4 py-1.5 text-xs font-bold text-white'
                    : 'rounded-full border border-purple-100 bg-purple-50/60 px-3.5 py-1.5 text-xs font-semibold text-[#1E1B4B]'}
                >
                  {label}
                </a>
              ))}
            </div>
          </nav>
        )}
      </header>

      {/* Hero Banner — Soft Purple/Lavender Wave Split Design */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#F9F7FF] via-[#F1ECFE] to-[#E6DEFE] pb-20 pt-10 sm:pb-24 sm:pt-14">
        {/* Decorative Purple Wave Ribbons */}
        <svg
          className="pointer-events-none absolute -left-24 bottom-0 h-72 w-72 opacity-80 sm:h-96 sm:w-96"
          viewBox="0 0 320 320"
          fill="none"
          aria-hidden="true"
        >
          <path d="M0 90 C110 110, 175 200, 260 320 L0 320 Z" fill="url(#heroWaveLeft)" />
          <defs>
            <linearGradient id="heroWaveLeft" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#6D28D9" stopOpacity="0.85" />
            </linearGradient>
          </defs>
        </svg>
        <svg
          className="pointer-events-none absolute -right-20 top-0 h-full w-64 opacity-85 sm:w-80"
          viewBox="0 0 280 420"
          fill="none"
          aria-hidden="true"
        >
          <path d="M280 0 C175 110, 185 270, 80 420 L280 420 Z" fill="url(#heroWaveRight)" />
          <defs>
            <linearGradient id="heroWaveRight" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#5B21B6" stopOpacity="0.95" />
            </linearGradient>
          </defs>
        </svg>

        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-white/85 px-3 py-1 text-xs font-bold text-purple-800 shadow-xs backdrop-blur">
              <BadgeCheck className="h-3.5 w-3.5 text-purple-700" aria-hidden="true" />
              {orgMeta ? `Verified ${orgMeta.name} Portal` : isHospital ? 'Verified Healthcare Portal' : 'Verified Official Portal'}
              {data.site.instituteCode && <span className="font-mono text-[11px] text-slate-500">· {data.site.instituteCode}</span>}
            </div>

            <h1 className="mt-4 text-3xl font-black leading-[1.12] tracking-tight sm:text-5xl">
              <span className="text-purple-700">{headingParts.accent}</span>
              {headingParts.rest && <span className="text-[#1E1B4B]"> {headingParts.rest}</span>}
            </h1>

            <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-extrabold text-[#1E1B4B] sm:text-base">
              {taglinePillars.map((pillar, idx) => (
                <React.Fragment key={`${pillar}-${idx}`}>
                  {idx > 0 && <span className="text-purple-600" aria-hidden="true">•</span>}
                  <span>{pillar}</span>
                </React.Fragment>
              ))}
            </p>

            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-700 sm:text-base">
              {heroDescription}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {isHospital ? (
                <a
                  href="#site-appointments"
                  onClick={go('site-appointments')}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-700 to-indigo-700 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-purple-700/25 transition hover:from-purple-800 hover:to-indigo-800"
                >
                  Book Appointment <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : (
                <a
                  href={applyOnlineHref}
                  onClick={applyOnlineHref.startsWith('#') ? go(applyOnlineHref.slice(1)) : undefined}
                  {...(!applyOnlineHref.startsWith('#') ? applyTargetProps : {})}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-700 to-indigo-700 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-purple-700/25 transition hover:from-purple-800 hover:to-indigo-800"
                >
                  {singleOpenExam ? `Apply Now · ${singleOpenExam.code}` : 'Explore Opportunities'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
              {address && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs">
                  <MapPin className="h-3.5 w-3.5 text-purple-700" aria-hidden="true" />
                  <span className="max-w-[260px] truncate">{address}</span>
                </span>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            {heroPhotoId ? (
              <div className="relative overflow-hidden rounded-3xl border-4 border-white/90 bg-white shadow-2xl shadow-purple-900/15">
                <img
                  src={mediaUrl(heroPhotoId)}
                  alt={`${name} banner`}
                  className="aspect-[16/10] w-full object-cover"
                />
              </div>
            ) : (
              <div className="relative overflow-hidden rounded-3xl border border-purple-200/80 bg-white/90 p-7 shadow-xl shadow-purple-900/10 backdrop-blur">
                <div className="flex items-center gap-3">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-purple-100 text-purple-700">
                    {isHospital ? <Stethoscope className="h-6 w-6" /> : <GraduationCap className="h-6 w-6" />}
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-purple-700">{industryLabel} Portal</p>
                    <p className="text-base font-black text-[#1E1B4B]">{name}</p>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-2xl bg-purple-50/80 p-3.5">
                    <p className="text-2xl font-black text-purple-800">{openExams.length}</p>
                    <p className="mt-0.5 font-semibold text-slate-600">Open Applications</p>
                  </div>
                  <div className="rounded-2xl bg-indigo-50/80 p-3.5">
                    <p className="text-2xl font-black text-indigo-800">{data.notices.length}</p>
                    <p className="mt-0.5 font-semibold text-slate-600">Official Notices</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="mx-auto max-w-7xl space-y-8 px-4 pb-16">
        {/* Floating 4-Card Quick Action Strip — Direct Student Login / Hospital Quick Actions */}
        <section
          aria-label="Quick actions"
          className="relative z-10 -mt-12 grid grid-cols-1 divide-y divide-purple-100 rounded-3xl border border-purple-100/90 bg-white shadow-xl shadow-purple-950/10 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
        >
          {isHospital ? (
            <>
              <a
                href="#site-appointments"
                onClick={go('site-appointments')}
                className="group flex items-center justify-between gap-3 px-5 py-5 transition hover:bg-purple-50/50 lg:first:rounded-l-3xl"
              >
                <div className="flex items-center gap-3.5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-purple-100/80 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                    <CalendarDays className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#1E1B4B]">Book Appointment</p>
                    <p className="text-xs text-slate-500">OPD &amp; specialist timings</p>
                  </div>
                </div>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-purple-50 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </a>

              <a
                href="#site-doctors"
                onClick={go('site-doctors')}
                className="group flex items-center justify-between gap-3 px-5 py-5 transition hover:bg-purple-50/50"
              >
                <div className="flex items-center gap-3.5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-purple-100/80 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                    <Stethoscope className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#1E1B4B]">Doctors &amp; Depts</p>
                    <p className="text-xs text-slate-500">Meet our specialists</p>
                  </div>
                </div>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-purple-50 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </a>

              <a
                href={emergencyPhone ? `tel:${emergencyPhone.replace(/[\s-]/g, '')}` : '#site-contact'}
                onClick={emergencyPhone ? undefined : go('site-contact')}
                className="group flex items-center justify-between gap-3 px-5 py-5 transition hover:bg-rose-50/60"
              >
                <div className="flex items-center gap-3.5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-rose-100 text-rose-700 transition group-hover:bg-rose-600 group-hover:text-white">
                    <PhoneCall className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#1E1B4B]">Emergency Contact</p>
                    <p className="text-xs text-slate-500">{emergencyPhone || '24/7 urgent helpline'}</p>
                  </div>
                </div>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-rose-50 text-rose-700 transition group-hover:bg-rose-600 group-hover:text-white">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </a>

              <a
                href="#site-notices"
                onClick={go('site-notices')}
                className="group flex items-center justify-between gap-3 px-5 py-5 transition hover:bg-purple-50/50 lg:last:rounded-r-3xl"
              >
                <div className="flex items-center gap-3.5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-purple-100/80 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                    <Bell className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#1E1B4B]">Latest Notices</p>
                    <p className="text-xs text-slate-500">Health camps &amp; updates</p>
                  </div>
                </div>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-purple-50 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </a>
            </>
          ) : (
            <>
              <a
                href={applyOnlineHref}
                onClick={applyOnlineHref.startsWith('#') ? go(applyOnlineHref.slice(1)) : undefined}
                {...(!applyOnlineHref.startsWith('#') ? applyTargetProps : {})}
                className="group flex items-center justify-between gap-3 px-5 py-5 transition hover:bg-purple-50/50 lg:first:rounded-l-3xl"
              >
                <div className="flex items-center gap-3.5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-purple-100/80 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                    <GraduationCap className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#1E1B4B]">Apply Online</p>
                    <p className="text-xs text-slate-500">Start your application</p>
                  </div>
                </div>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-purple-50 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </a>

              <a
                href={admitCardHref}
                {...applyTargetProps}
                className="group flex items-center justify-between gap-3 px-5 py-5 transition hover:bg-purple-50/50"
              >
                <div className="flex items-center gap-3.5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-purple-100/80 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                    <IdCard className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#1E1B4B]">Admit Card</p>
                    <p className="text-xs text-slate-500">Download your admit card</p>
                  </div>
                </div>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-purple-50 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </a>

              <a
                href={checkResultHref}
                {...applyTargetProps}
                className="group flex items-center justify-between gap-3 px-5 py-5 transition hover:bg-purple-50/50"
              >
                <div className="flex items-center gap-3.5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-purple-100/80 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                    <Trophy className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#1E1B4B]">Check Result</p>
                    <p className="text-xs text-slate-500">View your results</p>
                  </div>
                </div>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-purple-50 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </a>

              <a
                href="#site-notices"
                onClick={go('site-notices')}
                className="group flex items-center justify-between gap-3 px-5 py-5 transition hover:bg-purple-50/50 lg:last:rounded-r-3xl"
              >
                <div className="flex items-center gap-3.5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-purple-100/80 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                    <Bell className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#1E1B4B]">Latest Notices</p>
                    <p className="text-xs text-slate-500">Stay updated</p>
                  </div>
                </div>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-purple-50 text-purple-700 transition group-hover:bg-purple-700 group-hover:text-white">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </a>
            </>
          )}
        </section>

        {/* 3-Column Bento Grid: About Organization | Our Highlights (2x2) | Latest Notice */}
        <section id="site-about-bento" className="scroll-mt-24 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Card 1: About Our Organization / Hospital */}
          <div className="flex flex-col justify-between rounded-3xl border border-purple-100/90 bg-white p-6 shadow-sm lg:col-span-5">
            <div className="flex items-center gap-2.5">
              <span className="h-6 w-1.5 rounded-full bg-purple-700" aria-hidden="true" />
              <h2 className="text-xl font-black text-[#1E1B4B]">
                {isHospital ? 'About Our Hospital' : 'About Our Organization'}
              </h2>
            </div>

            <div className="mt-4 grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
              <div className={aboutPhotoId ? 'sm:col-span-7' : 'sm:col-span-12'}>
                <p className="text-sm leading-6 text-slate-600">
                  {aboutText
                    ? (aboutText.length > 240 ? `${aboutText.slice(0, 237).trim()}…` : aboutText)
                    : `${name} is dedicated to delivering verified institutional services, transparent announcements, and community excellence.`}
                </p>
                <a
                  href="#site-about"
                  onClick={go('site-about')}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#2E1065] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-purple-800"
                >
                  Know More <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
              {aboutPhotoId && (
                <div className="sm:col-span-5">
                  <img
                    src={mediaUrl(aboutPhotoId)}
                    alt={`${name} campus`}
                    className="aspect-[4/3] w-full rounded-2xl border border-purple-100 object-cover shadow-xs"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Card 2: Our Highlights (2x2 Grid) */}
          <div className="rounded-3xl border border-purple-100/90 bg-white p-6 shadow-sm lg:col-span-4">
            <div className="flex items-center gap-2.5">
              <span className="h-6 w-1.5 rounded-full bg-purple-700" aria-hidden="true" />
              <h2 className="text-xl font-black text-[#1E1B4B]">Our Highlights</h2>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {highlightCards.map((item, idx) => (
                <div
                  key={`${item.title}-${idx}`}
                  className="flex flex-col items-center rounded-2xl bg-[#F6F3FF] px-3 py-4 text-center transition hover:bg-purple-100/70"
                >
                  <span className="text-purple-700">
                    <HighlightCardIcon kind={item.icon} className="h-6 w-6" />
                  </span>
                  <p className="mt-2 text-xs font-extrabold leading-tight text-[#1E1B4B]">{item.title}</p>
                  <p className="mt-0.5 text-[11px] leading-tight text-slate-600">{item.sub}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Card 3: Latest Notice */}
          <div className="flex flex-col justify-between rounded-3xl border border-purple-100/90 bg-white p-6 shadow-sm lg:col-span-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-lg font-black text-[#1E1B4B]">
                  <Megaphone className="h-5 w-5 text-purple-700" aria-hidden="true" />
                  Latest Notice
                </h2>
                {showNotices && (
                  <a href="#site-notices" onClick={go('site-notices')} className="inline-flex items-center gap-1 text-xs font-bold text-purple-700 hover:underline">
                    View All <ArrowRight className="h-3 w-3" />
                  </a>
                )}
              </div>

              {topNotices.length > 0 ? (
                <ul className="mt-4 divide-y divide-purple-100/80">
                  {topNotices.map((n) => {
                    const badge = noticeDateBadge(n.publishedAt);
                    return (
                      <li key={n.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-purple-100/80 leading-none text-purple-800">
                          <span className="text-sm font-black">{badge.day}</span>
                          <span className="mt-0.5 text-[10px] font-bold uppercase">{badge.month}</span>
                        </div>
                        <a
                          href="#site-notices"
                          onClick={go('site-notices')}
                          className="line-clamp-2 text-xs font-semibold leading-5 text-slate-800 hover:text-purple-800"
                        >
                          {n.title}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-4 rounded-2xl border border-dashed border-purple-200 bg-purple-50/40 p-4 text-xs text-slate-500">
                  No notices published yet. New announcements will appear here automatically.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* HOSPITAL-SPECIFIC SECTIONS (ET-003) */}
        {isHospital && (
          <>
            {/* Appointment & Emergency Information */}
            <section id="site-appointments" className="scroll-mt-24 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-3xl border border-purple-100 bg-white p-6 shadow-sm">
                <p className="text-xs font-extrabold uppercase tracking-wider text-purple-700">Appointment Desk</p>
                <h2 className="mt-1 text-xl font-black text-[#1E1B4B]">OPD &amp; Consultation Timings</h2>
                <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <Clock className="h-4 w-4 text-purple-700" aria-hidden="true" />
                  {appointmentHours}
                </p>
                <p className="mt-2 text-xs leading-5 text-slate-600">
                  Contact our reception desk by phone or email to confirm specialist availability and consultation slots.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {contactPhone && (
                    <a
                      href={`tel:${contactPhone.replace(/[\s-]/g, '')}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-purple-700 px-4 py-2 text-xs font-bold text-white hover:bg-purple-800"
                    >
                      <Phone className="h-3.5 w-3.5" /> Call Reception
                    </a>
                  )}
                  {contactEmail && (
                    <a
                      href={`mailto:${contactEmail}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 px-4 py-2 text-xs font-bold text-purple-800 hover:bg-purple-50"
                    >
                      <Mail className="h-3.5 w-3.5" /> Email Desk
                    </a>
                  )}
                </div>
              </div>

              <div className="rounded-3xl border border-rose-200 bg-gradient-to-br from-rose-50 via-white to-purple-50 p-6 shadow-sm">
                <p className="text-xs font-extrabold uppercase tracking-wider text-rose-700">24/7 Emergency Helpline</p>
                <h2 className="mt-1 text-xl font-black text-[#1E1B4B]">Urgent Medical Assistance</h2>
                <p className="mt-2 text-sm text-slate-700">
                  For medical emergencies, ambulance dispatch, or trauma care, reach our emergency desk immediately.
                </p>
                <div className="mt-4">
                  {emergencyPhone ? (
                    <a
                      href={`tel:${emergencyPhone.replace(/[\s-]/g, '')}`}
                      className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-rose-700"
                    >
                      <PhoneCall className="h-4 w-4" /> {emergencyPhone}
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-2 rounded-full bg-rose-100 px-4 py-2 text-xs font-bold text-rose-800">
                      Emergency number not added yet
                    </span>
                  )}
                </div>
              </div>
            </section>

            {/* Doctors & Specialists */}
            {(doctors.length > 0 || preview) && (
              <section id="site-doctors" className="scroll-mt-24">
                <h2 className="flex items-center gap-2 text-2xl font-black text-[#1E1B4B]">
                  <Stethoscope className="h-6 w-6 text-purple-700" aria-hidden="true" />
                  Doctors &amp; Specialists
                </h2>
                {doctors.length > 0 ? (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {doctors.map((doc, idx) => (
                      <article key={`${doc.name}-${idx}`} className="rounded-2xl border border-purple-100 bg-white p-5 shadow-sm">
                        <div className="flex items-center gap-3">
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-purple-100 text-sm font-black text-purple-800">
                            {initials(doc.name)}
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-extrabold text-[#1E1B4B]">{doc.name}</h3>
                            {doc.specialty && <p className="text-xs font-bold text-purple-700">{doc.specialty}</p>}
                          </div>
                        </div>
                        {doc.qualification && <p className="mt-3 text-xs text-slate-600">{doc.qualification}</p>}
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 rounded-2xl border border-dashed border-purple-200 bg-white p-5 text-sm text-slate-500">
                    Add your doctors &amp; specialists in Website Builder to showcase them here.
                  </p>
                )}
              </section>
            )}
          </>
        )}

        {/* Opportunities / Scholarships / Examinations / Admissions / Recruitment */}
        <div id="site-opportunities" className="space-y-8">
          {showScholarships && (
            <section id="site-scholarships" className="scroll-mt-24">
              <h2 className="mb-3 flex items-center gap-2 text-2xl font-black text-[#1E1B4B]">
                <Award className="h-6 w-6 text-purple-700" aria-hidden="true" />
                {SECTION_LABEL.scholarships}
              </h2>
              <ExamCards items={examsFor('scholarships')} empty="No scholarships are open at the moment." />
            </section>
          )}

          {showExams && (
            <section id="site-examinations" className="scroll-mt-24" aria-labelledby="site-exams-h">
              <h2 id="site-exams-h" className="mb-3 flex items-center gap-2 text-2xl font-black text-[#1E1B4B]">
                <CalendarDays className="h-6 w-6 text-purple-700" aria-hidden="true" />
                {SECTION_LABEL.examinations}
              </h2>
              <ExamCards items={examsFor('examinations')} empty="No examinations are published at the moment." />
              <ListingCards items={examListings} />
            </section>
          )}

          {showAdmissions && (
            <section id="site-admissions" className="scroll-mt-24">
              <h2 className="mb-3 flex items-center gap-2 text-2xl font-black text-[#1E1B4B]">
                <GraduationCap className="h-6 w-6 text-purple-700" aria-hidden="true" />
                {SECTION_LABEL.admissions}
              </h2>
              <ExamCards items={examsFor('admissions')} empty="No admissions are open at the moment." />
            </section>
          )}

          {showRecruitment && (
            <section id="site-recruitment" className="scroll-mt-24">
              <h2 className="mb-3 flex items-center gap-2 text-2xl font-black text-[#1E1B4B]">
                <Briefcase className="h-6 w-6 text-purple-700" aria-hidden="true" />
                {isNgo ? 'Volunteer & Recruitment' : SECTION_LABEL.recruitment}
              </h2>
              <ExamCards items={examsFor('recruitment')} empty="No recruitment is open at the moment." />
              <ListingCards items={recruitmentListings} />
            </section>
          )}
        </div>

        {/* Departments / Services & Courses / Programs from CMS */}
        {cms && Array.isArray(cms.services) && cms.services.length > 0 && (
          <section id="site-departments" className="scroll-mt-24">
            <h2 className="text-2xl font-black text-[#1E1B4B]">
              {isHospital ? 'Medical Departments & Services' : isNgo ? 'Programs & Social Initiatives' : 'Departments & Key Offerings'}
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {cms.services.map((svc, idx) => (
                <article key={`${svc.title}-${idx}`} className="rounded-2xl border border-purple-100 bg-white p-5 shadow-sm">
                  <h3 className="text-base font-extrabold text-[#1E1B4B]">{svc.title}</h3>
                  {svc.description && <p className="mt-1.5 text-sm leading-6 text-slate-600">{svc.description}</p>}
                </article>
              ))}
            </div>
          </section>
        )}

        {cms && Array.isArray(cms.courses) && cms.courses.length > 0 && (
          <section id="site-courses" className="scroll-mt-24">
            <h2 className="text-2xl font-black text-[#1E1B4B]">
              {orgMeta?.slug === 'government' || orgMeta?.slug === 'psu' ? 'Schemes & Projects' : 'Courses & Academic Programs'}
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {cms.courses.map((course, idx) => (
                <article key={`${course.title}-${idx}`} className="rounded-2xl border border-purple-100 bg-white p-4 shadow-sm">
                  <h3 className="text-sm font-extrabold text-[#1E1B4B]">{course.title}</h3>
                  {course.detail && <p className="mt-1 text-xs leading-5 text-slate-600">{course.detail}</p>}
                </article>
              ))}
            </div>
          </section>
        )}

        {cms && Array.isArray(cms.facilities) && cms.facilities.length > 0 && (
          <section>
            <h2 className="text-2xl font-black text-[#1E1B4B]">
              {isHospital ? 'Medical Facilities & Infrastructure' : 'Facilities & Infrastructure'}
            </h2>
            <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {cms.facilities.map((facility, idx) => (
                <li key={`${facility}-${idx}`} className="flex items-center gap-2 rounded-2xl border border-purple-100 bg-white px-4 py-3 text-sm font-bold text-[#1E1B4B] shadow-xs">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-purple-700" aria-hidden="true" />
                  <span>{facility}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Gallery + Purple Mission CTA Banner (Matching Reference Screenshot Bottom Row) */}
        {(showGallery || true) && (
          <section id="site-gallery" className="scroll-mt-24 grid grid-cols-1 gap-5 lg:grid-cols-12">
            {showGallery && (
              <div className="rounded-3xl border border-purple-100/90 bg-white p-6 shadow-sm lg:col-span-7">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-xl font-black text-[#1E1B4B]">
                    <ImageIcon className="h-5 w-5 text-purple-700" aria-hidden="true" />
                    {SECTION_LABEL.gallery}
                  </h2>
                  {data.media.gallery.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(0)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-purple-700 hover:underline"
                    >
                      View All ({data.media.gallery.length}) <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
                {data.media.gallery.length > 0 ? (
                  <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {data.media.gallery.slice(0, 8).map((id, index) => (
                      <li key={id}>
                        <button
                          type="button"
                          onClick={() => setLightboxIndex(index)}
                          className="group block w-full overflow-hidden rounded-2xl border border-purple-100 bg-slate-50 shadow-xs"
                        >
                          <img
                            src={mediaUrl(id)}
                            alt={`${name} gallery ${index + 1}`}
                            loading="lazy"
                            className="aspect-[4/3] w-full object-cover transition duration-200 group-hover:scale-105"
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 rounded-2xl border border-dashed border-purple-200 bg-purple-50/40 p-5 text-sm text-slate-500">
                    No gallery images uploaded yet.
                  </p>
                )}
              </div>
            )}

            <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#4C1D95] p-6 text-white shadow-lg shadow-purple-900/20 ${showGallery ? 'lg:col-span-5' : 'lg:col-span-12'}`}>
              <div className="relative z-10 flex h-full flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15 backdrop-blur">
                    {isHospital ? <Heart className="h-6 w-6 text-white" /> : <HeartHandshake className="h-6 w-6 text-white" />}
                  </span>
                  {data.media.gallery.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(0)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-purple-100 hover:text-white"
                    >
                      View All Gallery <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div>
                  <h2 className="text-2xl font-black leading-tight">
                    {isHospital ? 'Committed to Compassionate Care' : 'Together for a Better Tomorrow'}
                  </h2>
                  <p className="mt-1.5 text-sm text-purple-100">
                    {cms?.mission?.trim()
                      ? (cms.mission.length > 130 ? `${cms.mission.slice(0, 127).trim()}…` : cms.mission)
                      : isHospital
                        ? `Delivering trusted clinical excellence and patient-centered healthcare at ${name}.`
                        : `Building an educated, empowered, and opportunity-driven community with ${name}.`}
                  </p>
                </div>

                <div>
                  <a
                    href="#site-contact"
                    onClick={go('site-contact')}
                    className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold text-purple-800 shadow-sm transition hover:bg-purple-50"
                  >
                    {isHospital ? 'Contact Hospital Desk' : 'Connect With Us'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Full Notices Board */}
        {showNotices && (
          <section id="site-notices" className="scroll-mt-24" aria-labelledby="site-notices-h">
            <h2 id="site-notices-h" className="flex items-center gap-2 text-2xl font-black text-[#1E1B4B]">
              <Megaphone className="h-6 w-6 text-purple-700" aria-hidden="true" />
              {SECTION_LABEL.notices}
            </h2>
            {data.notices.length ? (
              <ul className="mt-3 divide-y divide-purple-100 rounded-3xl border border-purple-100 bg-white shadow-sm">
                {data.notices.map((n) => (
                  <li key={n.id} className="px-6 py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-extrabold text-[#1E1B4B]">{n.title}</h3>
                      <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-bold text-purple-800">
                        {dateText(n.publishedAt)}
                      </span>
                    </div>
                    {n.body && <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-slate-600">{n.body}</p>}
                    {n.linkUrl && (
                      <a
                        href={n.linkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-purple-700 hover:underline"
                      >
                        Open attachment / link <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-2xl border border-dashed border-purple-200 bg-white p-5 text-sm text-slate-500">
                No notices published yet.
              </p>
            )}
          </section>
        )}

        {/* Important Links */}
        {data.site.importantLinks.length > 0 && (
          <section aria-labelledby="site-links-h">
            <h2 id="site-links-h" className="flex items-center gap-2 text-2xl font-black text-[#1E1B4B]">
              <Link2 className="h-6 w-6 text-purple-700" aria-hidden="true" />
              Important Links
            </h2>
            <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {data.site.importantLinks.map((l) => (
                <li key={l.url}>
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-2xl border border-purple-100 bg-white px-4 py-3 text-sm font-bold text-[#1E1B4B] shadow-xs transition hover:border-purple-300"
                  >
                    {l.label}
                    <ArrowRight className="h-4 w-4 text-purple-700" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Full About + Mission/Vision & Contact Section */}
        {(showAbout || showContact) && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {showAbout && (
              <section id="site-about" className="scroll-mt-24 rounded-3xl border border-purple-100 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-xl font-black text-[#1E1B4B]">
                  <Building2 className="h-5 w-5 text-purple-700" aria-hidden="true" />
                  {isHospital ? 'About the Hospital' : 'About & Governance'}
                </h2>
                {aboutText ? (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{aboutText}</p>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">Organization details will appear here once updated.</p>
                )}
                {cms?.mission && (
                  <div className="mt-4 rounded-2xl bg-purple-50/60 p-3.5">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-purple-800">Our Mission</p>
                    <p className="mt-1 text-xs leading-5 text-slate-700">{cms.mission}</p>
                  </div>
                )}
                {cms?.vision && (
                  <div className="mt-3 rounded-2xl bg-indigo-50/60 p-3.5">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-800">Our Vision</p>
                    <p className="mt-1 text-xs leading-5 text-slate-700">{cms.vision}</p>
                  </div>
                )}
                <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-700">
                  {data.institute?.registrationNumber && <div><dt className="inline font-bold text-[#1E1B4B]">Registration No.: </dt><dd className="inline">{data.institute.registrationNumber}</dd></div>}
                  {data.institute?.affiliation && <div><dt className="inline font-bold text-[#1E1B4B]">Affiliation: </dt><dd className="inline">{data.institute.affiliation}</dd></div>}
                  {data.institute?.head && <div><dt className="inline font-bold text-[#1E1B4B]">{data.institute.head.designation || 'Head of Organization'}: </dt><dd className="inline">{data.institute.head.name}</dd></div>}
                </dl>
              </section>
            )}

            {showContact && (
              <section id="site-contact" className="scroll-mt-24 rounded-3xl border border-purple-100 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-xl font-black text-[#1E1B4B]">
                  <Mail className="h-5 w-5 text-purple-700" aria-hidden="true" />
                  {SECTION_LABEL.contact}
                </h2>
                <ul className="mt-4 space-y-3 text-sm text-slate-700">
                  {address && (
                    <li className="flex items-start gap-2.5">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-purple-700" aria-hidden="true" />
                      <span>{address}</span>
                    </li>
                  )}
                  {contactPhone && (
                    <li className="flex items-center gap-2.5">
                      <Phone className="h-4 w-4 shrink-0 text-purple-700" aria-hidden="true" />
                      <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="font-semibold hover:text-purple-800 hover:underline">
                        {contactPhone}
                      </a>
                    </li>
                  )}
                  {contactEmail && (
                    <li className="flex items-center gap-2.5">
                      <Mail className="h-4 w-4 shrink-0 text-purple-700" aria-hidden="true" />
                      <a href={`mailto:${contactEmail}`} className="font-semibold hover:text-purple-800 hover:underline">
                        {contactEmail}
                      </a>
                    </li>
                  )}
                  {data.institute?.website && (
                    <li className="flex items-center gap-2.5">
                      <ExternalLink className="h-4 w-4 shrink-0 text-purple-700" aria-hidden="true" />
                      <a href={data.institute.website} target="_blank" rel="noopener noreferrer" className="font-semibold hover:text-purple-800 hover:underline">
                        {data.institute.website}
                      </a>
                    </li>
                  )}
                </ul>
                {socialEntries.length > 0 && (
                  <ul className="mt-5 flex flex-wrap gap-2">
                    {socialEntries.map(([key, url]) => (
                      <li key={key}>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-full border border-purple-200 bg-purple-50/50 px-3.5 py-1.5 text-xs font-bold capitalize text-purple-900 hover:bg-purple-100"
                        >
                          {key === 'x' ? 'X' : key}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Gallery Lightbox Modal */}
      {lightboxIndex !== null && data.media.gallery[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Gallery image viewer"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            aria-label="Close gallery viewer"
            onClick={() => setLightboxIndex(null)}
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          {data.media.gallery.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous image"
                onClick={(event) => { event.stopPropagation(); setLightboxIndex((lightboxIndex - 1 + data.media.gallery.length) % data.media.gallery.length); }}
                className="absolute left-4 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                aria-label="Next image"
                onClick={(event) => { event.stopPropagation(); setLightboxIndex((lightboxIndex + 1) % data.media.gallery.length); }}
                className="absolute right-4 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}
          <img
            src={mediaUrl(data.media.gallery[lightboxIndex])}
            alt={`${name} gallery ${lightboxIndex + 1}`}
            className="max-h-[85vh] max-w-[90vw] rounded-2xl object-contain shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}

      {/* Dark Navy Footer — "Powered by ELTNOY Pvt Ltd" removed ONLY when DB white-label (₹20,000) is approved */}
      <footer className="bg-[#1E1B4B] px-4 py-6 text-xs text-indigo-200">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 lg:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-3 lg:justify-start">
            {!brandingRemoved && (
              <>
                <span className="inline-flex items-center gap-2">
                  <EltLogoMark className="h-6 w-6 shrink-0" />
                  <span className="leading-none">
                    <span className="block text-sm font-black text-white">ELTNOY</span>
                    <span className="block text-[8px] font-bold tracking-[0.14em] text-indigo-300">EXAMINATION PORTAL</span>
                  </span>
                </span>
                <span className="hidden h-5 w-px bg-indigo-700 sm:inline-block" aria-hidden="true" />
              </>
            )}
            <div>
              <p className="font-medium text-indigo-100">© {new Date().getFullYear()} {name}. All rights reserved.</p>
              {cms?.footerText && <p className="mt-0.5 text-[11px] text-indigo-300">{cms.footerText}</p>}
            </div>
          </div>

          {!brandingRemoved && (
            <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-950/60 px-3.5 py-1.5 text-xs font-semibold text-white">
              <Sparkles className="h-3.5 w-3.5 text-purple-300" aria-hidden="true" />
              <span>Powered by <strong>{companyName}</strong></span>
            </div>
          )}

          <div className="flex items-center gap-3 text-indigo-200">
            {showContact && <a href="#site-contact" onClick={go('site-contact')} className="hover:text-white hover:underline">Contact</a>}
            {showNotices && (
              <>
                <span className="opacity-40">|</span>
                <a href="#site-notices" onClick={go('site-notices')} className="hover:text-white hover:underline">Notices</a>
              </>
            )}
            <span className="opacity-40">|</span>
            <a href="#site-top" onClick={go('site-top')} className="hover:text-white hover:underline">Back to Top</a>
          </div>
        </div>
      </footer>
    </div>
  );
};

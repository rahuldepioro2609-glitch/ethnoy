// Organization-type public website templates (School, NGO, Hospital, Institute) at eltnoy.com/i/<username>
// and www.<username>.eltnoy.com. Displays "ELTNOY Pvt Ltd" + logo + email (NO mobile number) in header
// and footer unless the organization has approved ₹20,000 white-label branding removal.
import React, { useEffect, useState } from 'react';
import {
  ArrowRight, Award, BadgeCheck, BookOpen, Briefcase, Building2, CalendarDays, ChevronLeft, ChevronRight,
  ClipboardCheck, ExternalLink, Film, GraduationCap, HeartHandshake, IdCard, Image as ImageIcon, Link2,
  Mail, MapPin, Megaphone, Phone, School, ShieldCheck, Stethoscope, Users, X,
} from 'lucide-react';
import { SECTION_LABEL, type SectionKey, type SiteTemplate } from '../../utils/instituteWebsite';
import { ORG_TYPE_BY_CODE, TEMPLATE_BY_KEY, type BuilderContentPayload, type OrgTypeCode, type TemplateFamily } from '../../utils/websiteBuilder';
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
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'O';
const statusLabel: Record<string, string> = {
  published: 'Not open yet',
  registration_open: 'Applications open',
  closed: 'Applications closed',
};

function candidateUrl(base: string, params: Record<string, string>): string {
  const sep = base.includes('?') ? '&' : '?';
  const query = new URLSearchParams(params).toString();
  return query ? `${base}${sep}${query}` : base;
}

interface TemplateTheme {
  topBarBg: string;
  heroBg: string;
  badgeText: string;
  ctaBg: string;
  accentText: string;
  cardBorder: string;
  quickLinks: [string, string, string, string];
  highlightsTitle: string;
  highlights: Array<{ title: string; desc: string; icon: 'book' | 'users' | 'shield' | 'award' | 'heart' | 'medical' }>;
  footerBg: string;
}

const TEMPLATE_THEMES: Record<SiteTemplate, TemplateTheme> = {
  school: {
    topBarBg: 'bg-indigo-950 text-indigo-100',
    heroBg: 'bg-gradient-to-br from-indigo-950 via-blue-900 to-indigo-700',
    badgeText: 'Official School Academic & Admissions Portal',
    ctaBg: 'bg-indigo-700 hover:bg-indigo-800',
    accentText: 'text-indigo-700',
    cardBorder: 'border-indigo-100 hover:border-indigo-300',
    quickLinks: ['Online Admissions', 'Admit Card / Hall Ticket', 'Results & Merit', 'School Notice Board'],
    highlightsTitle: 'Academics, Campus Life & Facilities',
    highlights: [
      { title: 'Structured Academics & Smart Classrooms', desc: 'Complete curriculum delivery, digital assessments, and transparent progress tracking.', icon: 'book' },
      { title: 'Experienced & Verified Faculty', desc: 'Dedicated educators focused on conceptual clarity, discipline, and holistic student growth.', icon: 'users' },
      { title: 'Online Admissions & Examination Desk', desc: 'End-to-end online form submission, admit cards, notices, and merit lists in one portal.', icon: 'shield' },
      { title: 'Scholarships & Co-Curricular Excellence', desc: 'Merit scholarships, sports, cultural activities, and student achievements.', icon: 'award' },
    ],
    footerBg: 'bg-indigo-950 text-indigo-200',
  },
  ngo: {
    topBarBg: 'bg-emerald-950 text-emerald-100',
    heroBg: 'bg-gradient-to-br from-emerald-950 via-teal-900 to-emerald-700',
    badgeText: 'Verified NGO & Social Impact Portal',
    ctaBg: 'bg-emerald-700 hover:bg-emerald-800',
    accentText: 'text-emerald-700',
    cardBorder: 'border-emerald-100 hover:border-emerald-300',
    quickLinks: ['Apply / Join Drive', 'Download Pass', 'Impact & Results', 'Latest Updates'],
    highlightsTitle: 'Mission, Programs & Community Impact',
    highlights: [
      { title: 'Grassroots Welfare & Education Programs', desc: 'Active community initiatives supporting education, livelihood, and social upliftment.', icon: 'heart' },
      { title: 'Volunteer & Fellowship Network', desc: 'Open volunteer drives, fellowship applications, and recruitment opportunities.', icon: 'users' },
      { title: 'Transparent & Registered Governance', desc: 'Verified institutional registration with clear public circulars and announcements.', icon: 'shield' },
      { title: 'Scholarships & Beneficiary Support', desc: 'Structured scholarship and grant programs with auditable selection records.', icon: 'award' },
    ],
    footerBg: 'bg-emerald-950 text-emerald-200',
  },
  hospital: {
    topBarBg: 'bg-cyan-950 text-cyan-100',
    heroBg: 'bg-gradient-to-br from-slate-950 via-cyan-900 to-teal-700',
    badgeText: 'Official Hospital & Healthcare Portal',
    ctaBg: 'bg-cyan-700 hover:bg-cyan-800',
    accentText: 'text-cyan-700',
    cardBorder: 'border-cyan-100 hover:border-cyan-300',
    quickLinks: ['Register / Apply', 'Download Slip / Card', 'Reports & Lists', 'Hospital Notices'],
    highlightsTitle: 'Clinical Departments & Healthcare Services',
    highlights: [
      { title: 'Multi-Specialty Patient Care', desc: 'Outpatient consultations, preventive health checkups, and dedicated clinical departments.', icon: 'medical' },
      { title: 'Qualified Medical & Nursing Staff', desc: 'Experienced doctors, nurses, and allied healthcare specialists committed to patient safety.', icon: 'users' },
      { title: 'Accredited Standards & Compliance', desc: 'Verified hospital registration, clinical protocols, and public health circulars.', icon: 'shield' },
      { title: 'Health Camps & Medical Recruitment', desc: 'Community health drives, paramedical training, and staff recruitment notices.', icon: 'heart' },
    ],
    footerBg: 'bg-cyan-950 text-cyan-200',
  },
  institute: {
    topBarBg: 'bg-eltnoy-navy-950 text-brand-100',
    heroBg: 'bg-gradient-to-br from-eltnoy-navy-950 via-eltnoy-navy-800 to-brand-700',
    badgeText: 'Official Institute Examination Portal',
    ctaBg: 'bg-brand-700 hover:bg-brand-800',
    accentText: 'text-brand-700',
    cardBorder: 'border-brand-100 hover:border-brand-300',
    quickLinks: ['Apply Online', 'Admit Card', 'Check Result', 'Latest Notices'],
    highlightsTitle: '',
    highlights: [],
    footerBg: 'bg-eltnoy-navy-950 text-brand-200',
  },
};

const EltLogoMark: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect width="32" height="32" rx="8" fill="#6d28d9" />
    <path d="M16 6L26 16L16 26L6 16Z" fill="none" stroke="#ffffff" strokeWidth="2.4" />
    <path d="M16 11L21 16L16 21L11 16Z" fill="#ddd6fe" />
  </svg>
);

const HighlightIcon: React.FC<{ kind: TemplateTheme['highlights'][number]['icon']; className?: string }> = ({ kind, className }) => {
  switch (kind) {
    case 'book': return <BookOpen className={className} aria-hidden="true" />;
    case 'users': return <Users className={className} aria-hidden="true" />;
    case 'shield': return <ShieldCheck className={className} aria-hidden="true" />;
    case 'award': return <Award className={className} aria-hidden="true" />;
    case 'heart': return <HeartHandshake className={className} aria-hidden="true" />;
    case 'medical': return <Stethoscope className={className} aria-hidden="true" />;
  }
};

/** `mediaUrl` turns a media id into a URL (public route, or the Institute's own route in the dashboard preview). */
export const InstituteSite: React.FC<{
  data: SiteData;
  mediaUrl: (id: string) => string;
  candidatePortal: string;
  preview?: boolean;
}> = ({ data, mediaUrl, candidatePortal, preview = false }) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const template: SiteTemplate = data.site.siteTemplate && data.site.siteTemplate in TEMPLATE_THEMES
    ? data.site.siteTemplate
    : 'institute';
  const theme = TEMPLATE_THEMES[template];
  const orgMeta = data.site.organizationTypeCode && data.site.organizationTypeCode in ORG_TYPE_BY_CODE
    ? ORG_TYPE_BY_CODE[data.site.organizationTypeCode as OrgTypeCode]
    : null;
  const tplMeta = data.site.templateFamily && data.site.templateFamily in TEMPLATE_BY_KEY
    ? TEMPLATE_BY_KEY[data.site.templateFamily as TemplateFamily]
    : TEMPLATE_BY_KEY.premium_modern;
  const cms = data.site.builderContent ?? null;
  const heroBgClass = data.site.templateFamily ? `bg-gradient-to-br ${tplMeta.heroGradient}` : theme.heroBg;
  const isMinimal = tplMeta.key === 'minimal_premium';
  const isCorporate = tplMeta.key === 'corporate_professional';
  const brandingRemoved = Boolean(data.site.brandingRemoved);
  const companyName = data.site.brandingCompany?.name || 'ELTNOY Pvt Ltd';
  const companyEmail = data.site.brandingCompany?.email || 'support@eltnoy.com';

  const name = cms?.instituteName || data.institute?.name || data.site.title || 'Organization';
  const title = data.site.title || name;
  const address = [data.institute?.address, data.institute?.district, data.institute?.state, data.institute?.pinCode]
    .filter(Boolean)
    .join(', ');
  const videos = data.media.videos ?? [];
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
  const showVideos = showSection('videos', videos.length > 0);
  const showAbout = showSection('about', Boolean(data.site.about || data.institute?.registrationNumber || data.institute?.affiliation || data.institute?.head));
  const showContact = showSection('contact', Boolean(address || data.institute?.phone || data.institute?.email || data.institute?.website || Object.keys(data.site.socialLinks).length));

  const nav: Array<[string, string]> = [
    ['Home', 'site-top'],
    ...(theme.highlights.length > 0 ? [[template === 'school' ? 'Academics' : template === 'ngo' ? 'Programs' : 'Services', 'site-highlights'] as [string, string]] : []),
    ...(showNotices ? [['Notices', 'site-notices'] as [string, string]] : []),
    ...(showExams ? [['Examinations', 'site-examinations'] as [string, string]] : []),
    ...(showAdmissions ? [['Admissions', 'site-admissions'] as [string, string]] : []),
    ...(showRecruitment ? [[template === 'ngo' ? 'Volunteer' : 'Recruitment', 'site-recruitment'] as [string, string]] : []),
    ...(showScholarships ? [['Scholarships', 'site-scholarships'] as [string, string]] : []),
    ...(showGallery ? [['Gallery', 'site-gallery'] as [string, string]] : []),
    ...(showVideos ? [['Videos', 'site-videos'] as [string, string]] : []),
    ...(showAbout ? [['About', 'site-about'] as [string, string]] : []),
    ...(showContact ? [['Contact', 'site-contact'] as [string, string]] : []),
  ];

  const go = (id: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const applyHref = singleOpenExam
    ? candidateUrl(candidatePortal, { exam: singleOpenExam.code })
    : openExams.length > 0
      ? '#site-examinations'
      : candidatePortal;

  const ExamCards: React.FC<{ items: SiteExam[]; empty: string }> = ({ items, empty }) => items.length ? (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {items.map((exam) => {
        const isOpen = exam.status === 'registration_open';
        const isClosed = exam.status === 'closed';
        return (
          <li key={exam.id} className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm transition hover:shadow-md ${theme.cardBorder}`}>
            <div>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className={`text-xs font-bold uppercase tracking-wide ${theme.accentText}`}>{exam.code} · {exam.category} · {exam.mode}</p>
                  <h3 className="mt-1 text-lg font-extrabold text-slate-900">{exam.title}</h3>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${isOpen ? 'bg-emerald-50 text-emerald-700' : isClosed ? 'bg-slate-100 text-slate-600' : 'bg-brand-50 text-brand-800'}`}>
                  {statusLabel[exam.status] ?? exam.status}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                <div><dt className="font-semibold text-slate-500">Application window</dt><dd className="font-semibold">{dateText(exam.applicationOpens)} – {dateText(exam.applicationCloses)}</dd></div>
                <div><dt className="font-semibold text-slate-500">Exam date</dt><dd className="font-semibold">{dateText(exam.examDate)}</dd></div>
                <div><dt className="font-semibold text-slate-500">Application fee</dt><dd className="font-semibold">{exam.feeRupees ? `₹${exam.feeRupees.toLocaleString('en-IN')}` : 'No fee'}</dd></div>
                <div><dt className="font-semibold text-slate-500">Mode</dt><dd className="font-semibold capitalize">{exam.mode}</dd></div>
              </dl>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              {isOpen ? (
                <a
                  href={candidateUrl(candidatePortal, { exam: exam.code })}
                  {...applyTargetProps}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm transition ${theme.ctaBg}`}
                >
                  Apply Now <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : (
                <span className="inline-flex items-center rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-500">
                  {statusLabel[exam.status] ?? 'Unavailable'}
                </span>
              )}
              {data.institute?.email && (
                <a href={`mailto:${data.institute.email}`} className={`text-xs font-semibold hover:underline ${theme.accentText}`}>
                  Helpdesk
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  ) : <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-sm text-slate-500">{empty}</p>;

  const ListingCards: React.FC<{ items: SiteListing[] }> = ({ items }) => items.length ? (
    <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
      {items.map((listing) => (
        <li key={listing.id} className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm ${theme.cardBorder}`}>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">{listing.title}</h3>
            {listing.description && <p className="mt-1.5 text-sm text-slate-600">{listing.description}</p>}
            {listing.eligibility && <p className="mt-2 text-xs text-slate-600"><span className="font-semibold text-slate-800">Eligibility:</span> {listing.eligibility}</p>}
            {listing.deadline && <p className="mt-1 text-xs text-slate-600"><span className="font-semibold text-slate-800">Last date:</span> {dateText(listing.deadline)}</p>}
          </div>
          <div className="mt-4">
            {listing.applyUrl ? (
              <a href={listing.applyUrl} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white ${theme.ctaBg}`}>
                Apply online <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : data.institute?.email ? (
              <a href={`mailto:${data.institute.email}`} className="inline-flex rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50">
                Contact organization
              </a>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  ) : null;

  return (
    <div id="site-top" className="min-h-screen bg-slate-50 text-slate-900">
      {preview && (
        <p className="bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-amber-900">
          Preview ({template.toUpperCase()} Template) — {brandingRemoved ? 'White-Label active (ELTNOY branding removed).' : 'Default ELTNOY Pvt Ltd header & footer branding shown.'}
        </p>
      )}

      {/* Top Branding Bar: ELTNOY Pvt Ltd + logo + email ONLY (NO mobile number). Hidden if white-label approved. */}
      {!brandingRemoved && (
        <div className={`${theme.topBarBg} px-4 py-2 text-xs`}>
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-bold">
              <EltLogoMark className="h-5 w-5 shrink-0" />
              <span>{companyName}</span>
            </span>
            <a href={`mailto:${companyEmail}`} className="inline-flex items-center gap-1.5 hover:text-white">
              <Mail className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
              {companyEmail}
            </a>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <a href="#site-top" onClick={go('site-top')} className="flex min-w-0 items-center gap-3">
            {data.media.logo ? (
              <img src={mediaUrl(data.media.logo)} alt={`${name} logo`} className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-0.5" />
            ) : (
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-lg font-black text-white shadow-sm ${theme.heroBg}`} aria-hidden="true">
                {initials(name)}
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-lg font-black text-slate-900">{title}</span>
              {data.institute?.type && <span className="block truncate text-xs font-medium text-slate-500">{data.institute.type}</span>}
            </span>
          </a>
          <nav aria-label="Website sections" className="flex flex-wrap items-center gap-1">
            {nav.map(([label, id]) => (
              <a key={id} href={`#${id}`} onClick={go(id)} className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-950">
                {label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <section className={`relative overflow-hidden ${isMinimal ? 'bg-slate-900 border-b-4 border-brand-600' : heroBgClass} text-white`}>
        {data.media.banner && (
          <img src={mediaUrl(data.media.banner)} alt="" className={`absolute inset-0 h-full w-full object-cover ${isMinimal ? 'opacity-20' : 'opacity-30'}`} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/30 to-transparent" aria-hidden="true" />
        <div className={`relative mx-auto max-w-6xl px-4 ${isCorporate ? 'py-12 sm:py-16' : 'py-14 sm:py-20'}`}>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-bold text-white/95 backdrop-blur">
              <BadgeCheck className="h-3.5 w-3.5 text-white" aria-hidden="true" />
              {orgMeta ? `${orgMeta.name} (${orgMeta.code}) · ${tplMeta.name}` : theme.badgeText}
            </div>
            {data.site.instituteCode && (
              <span className="rounded-full border border-white/20 bg-black/25 px-3 py-1 font-mono text-[11px] font-bold text-white/90">
                ID: {data.site.instituteCode}
              </span>
            )}
          </div>
          <h1 className="mt-4 max-w-3xl text-3xl font-black leading-tight sm:text-5xl">{name}</h1>
          {data.site.tagline && <p className="mt-3 max-w-2xl text-base text-white/90 sm:text-lg">{data.site.tagline}</p>}
          {address && (
            <p className="mt-3 flex items-center gap-1.5 text-sm text-white/85">
              <MapPin className="h-4 w-4 shrink-0 text-white/80" aria-hidden="true" />
              {address}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a
              href={applyHref}
              onClick={applyHref.startsWith('#') ? go(applyHref.slice(1)) : undefined}
              {...(!applyHref.startsWith('#') ? applyTargetProps : {})}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-black text-slate-900 shadow-lg transition hover:bg-slate-100"
            >
              {singleOpenExam ? `Apply Now · ${singleOpenExam.code}` : theme.quickLinks[0]}
              <ArrowRight className={`h-4 w-4 ${theme.accentText}`} aria-hidden="true" />
            </a>
            {showNotices && (
              <a
                href="#site-notices"
                onClick={go('site-notices')}
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20"
              >
                {theme.quickLinks[3]}
              </a>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-10 px-4 pb-14">
        <section aria-label="Quick services" className="relative -mt-8 grid grid-cols-2 gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-xl sm:grid-cols-4">
          <a
            href={applyHref}
            onClick={applyHref.startsWith('#') ? go(applyHref.slice(1)) : undefined}
            {...(!applyHref.startsWith('#') ? applyTargetProps : {})}
            className={`flex flex-col items-center gap-2 rounded-2xl border px-2 py-4 text-center text-sm font-bold text-slate-900 transition hover:bg-slate-50 hover:shadow-md ${theme.cardBorder}`}
          >
            <span className={theme.accentText} aria-hidden="true"><ClipboardCheck className="h-6 w-6" /></span>
            {theme.quickLinks[0]}
          </a>
          <a
            href={candidateUrl(candidatePortal, { service: 'admit-card' })}
            {...applyTargetProps}
            className={`flex flex-col items-center gap-2 rounded-2xl border px-2 py-4 text-center text-sm font-bold text-slate-900 transition hover:bg-slate-50 hover:shadow-md ${theme.cardBorder}`}
          >
            <span className={theme.accentText} aria-hidden="true"><IdCard className="h-6 w-6" /></span>
            {theme.quickLinks[1]}
          </a>
          <a
            href={candidateUrl(candidatePortal, { service: 'results' })}
            {...applyTargetProps}
            className={`flex flex-col items-center gap-2 rounded-2xl border px-2 py-4 text-center text-sm font-bold text-slate-900 transition hover:bg-slate-50 hover:shadow-md ${theme.cardBorder}`}
          >
            <span className={theme.accentText} aria-hidden="true"><Award className="h-6 w-6" /></span>
            {theme.quickLinks[2]}
          </a>
          <a
            href="#site-notices"
            onClick={go('site-notices')}
            className={`flex flex-col items-center gap-2 rounded-2xl border px-2 py-4 text-center text-sm font-bold text-slate-900 transition hover:bg-slate-50 hover:shadow-md ${theme.cardBorder}`}
          >
            <span className={theme.accentText} aria-hidden="true"><Megaphone className="h-6 w-6" /></span>
            {theme.quickLinks[3]}
          </a>
          <div className="col-span-2 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600 sm:col-span-4">
            <span><strong className="text-slate-900">{openExams.length}</strong> open application{openExams.length === 1 ? '' : 's'}</span>
            <span><strong className="text-slate-900">{data.notices.length}</strong> active notice{data.notices.length === 1 ? '' : 's'}</span>
            <span><strong className="text-slate-900">{data.listings.length}</strong> listing{data.listings.length === 1 ? '' : 's'}</span>
            <span><strong className="text-slate-900">{data.media.gallery.length + videos.length}</strong> media item{data.media.gallery.length + videos.length === 1 ? '' : 's'}</span>
          </div>
        </section>

        {/* Rich CMS Builder Sections: Mission & Vision, Facilities, Services, Courses, Announcements */}
        {cms && (cms.mission || cms.vision) && (
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {cms.mission && (
              <div className={`rounded-2xl border bg-white p-6 shadow-sm ${theme.cardBorder}`}>
                <p className={`text-xs font-extrabold uppercase tracking-wider ${theme.accentText}`}>Our Mission</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{cms.mission}</p>
              </div>
            )}
            {cms.vision && (
              <div className={`rounded-2xl border bg-white p-6 shadow-sm ${theme.cardBorder}`}>
                <p className={`text-xs font-extrabold uppercase tracking-wider ${theme.accentText}`}>Our Vision</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{cms.vision}</p>
              </div>
            )}
          </section>
        )}

        {cms && Array.isArray(cms.facilities) && cms.facilities.length > 0 && (
          <section>
            <h2 className="text-2xl font-black text-slate-900">Facilities &amp; Infrastructure</h2>
            <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {cms.facilities.map((facility, idx) => (
                <li key={`${facility}-${idx}`} className={`flex items-center gap-2 rounded-xl border bg-white px-4 py-3 text-sm font-bold text-slate-800 shadow-sm ${theme.cardBorder}`}>
                  <ShieldCheck className={`h-4 w-4 shrink-0 ${theme.accentText}`} aria-hidden="true" />
                  <span>{facility}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {cms && Array.isArray(cms.services) && cms.services.length > 0 && (
          <section>
            <h2 className="text-2xl font-black text-slate-900">{orgMeta?.slug === 'hospital' ? 'Departments & Medical Services' : orgMeta?.slug === 'ngo' ? 'Active Programs & Campaigns' : 'Services & Key Offerings'}</h2>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {cms.services.map((svc, idx) => (
                <article key={`${svc.title}-${idx}`} className={`rounded-2xl border bg-white p-5 shadow-sm ${theme.cardBorder}`}>
                  <h3 className="text-base font-extrabold text-slate-900">{svc.title}</h3>
                  {svc.description && <p className="mt-1.5 text-sm leading-6 text-slate-600">{svc.description}</p>}
                </article>
              ))}
            </div>
          </section>
        )}

        {cms && Array.isArray(cms.courses) && cms.courses.length > 0 && (
          <section>
            <h2 className="text-2xl font-black text-slate-900">{orgMeta?.slug === 'government' || orgMeta?.slug === 'psu' ? 'Schemes & Projects' : 'Courses & Academic Programs'}</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {cms.courses.map((course, idx) => (
                <article key={`${course.title}-${idx}`} className={`rounded-2xl border bg-white p-4 shadow-sm ${theme.cardBorder}`}>
                  <h3 className="text-sm font-extrabold text-slate-900">{course.title}</h3>
                  {course.detail && <p className="mt-1 text-xs leading-5 text-slate-600">{course.detail}</p>}
                </article>
              ))}
            </div>
          </section>
        )}

        {cms && Array.isArray(cms.announcements) && cms.announcements.length > 0 && (
          <section>
            <h2 className="text-2xl font-black text-slate-900">Announcements</h2>
            <ul className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm">
              {cms.announcements.map((ann, idx) => (
                <li key={`${ann.title}-${idx}`} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{ann.title}</h3>
                    {ann.date && <span className="text-xs font-medium text-slate-500">{ann.date}</span>}
                  </div>
                  {ann.body && <p className="mt-1 text-sm text-slate-600">{ann.body}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Organization-type specific showcase section (School / NGO / Hospital) */}
        {theme.highlights.length > 0 && (
          <section id="site-highlights" className="scroll-mt-24">
            <h2 className="text-2xl font-black text-slate-900">{theme.highlightsTitle}</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {theme.highlights.map((item) => (
                <div key={item.title} className={`rounded-2xl border bg-white p-5 shadow-sm ${theme.cardBorder}`}>
                  <div className={`inline-flex rounded-xl bg-slate-100 p-2.5 ${theme.accentText}`}>
                    <HighlightIcon kind={item.icon} className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3 text-sm font-extrabold text-slate-900">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-5 text-slate-600">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {showNotices && (
          <section id="site-notices" className="scroll-mt-24" aria-labelledby="site-notices-h">
            <h2 id="site-notices-h" className="flex items-center gap-2 text-2xl font-black text-slate-900">
              <Megaphone className={`h-6 w-6 ${theme.accentText}`} aria-hidden="true" />
              {SECTION_LABEL.notices}
            </h2>
            {data.notices.length ? (
              <ul className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm">
                {data.notices.map((n) => (
                  <li key={n.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-bold text-slate-900">{n.title}</h3>
                      <span className="text-xs font-medium text-slate-500">{dateText(n.publishedAt)}</span>
                    </div>
                    {n.body && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{n.body}</p>}
                    {n.linkUrl && (
                      <a href={n.linkUrl} target="_blank" rel="noopener noreferrer" className={`mt-2 inline-flex items-center gap-1 text-sm font-bold hover:underline ${theme.accentText}`}>
                        Open link <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-sm text-slate-500">No notices published yet.</p>
            )}
          </section>
        )}

        {showExams && (
          <section id="site-examinations" className="scroll-mt-24" aria-labelledby="site-exams-h">
            <h2 id="site-exams-h" className="mb-3 flex items-center gap-2 text-2xl font-black text-slate-900">
              <CalendarDays className={`h-6 w-6 ${theme.accentText}`} aria-hidden="true" />
              {SECTION_LABEL.examinations}
            </h2>
            <ExamCards items={examsFor('examinations')} empty="No examinations are published at the moment." />
            <ListingCards items={examListings} />
          </section>
        )}

        {showAdmissions && (
          <section id="site-admissions" className="scroll-mt-24">
            <h2 className="mb-3 flex items-center gap-2 text-2xl font-black text-slate-900">
              <GraduationCap className={`h-6 w-6 ${theme.accentText}`} aria-hidden="true" />
              {SECTION_LABEL.admissions}
            </h2>
            <ExamCards items={examsFor('admissions')} empty="No admissions are open at the moment." />
          </section>
        )}

        {showRecruitment && (
          <section id="site-recruitment" className="scroll-mt-24">
            <h2 className="mb-3 flex items-center gap-2 text-2xl font-black text-slate-900">
              <Briefcase className={`h-6 w-6 ${theme.accentText}`} aria-hidden="true" />
              {template === 'ngo' ? 'Volunteer & Recruitment' : SECTION_LABEL.recruitment}
            </h2>
            <ExamCards items={examsFor('recruitment')} empty="No recruitment is open at the moment." />
            <ListingCards items={recruitmentListings} />
          </section>
        )}

        {showScholarships && (
          <section id="site-scholarships" className="scroll-mt-24">
            <h2 className="mb-3 flex items-center gap-2 text-2xl font-black text-slate-900">
              <Award className={`h-6 w-6 ${theme.accentText}`} aria-hidden="true" />
              {SECTION_LABEL.scholarships}
            </h2>
            <ExamCards items={examsFor('scholarships')} empty="No scholarships are open at the moment." />
          </section>
        )}

        {data.site.importantLinks.length > 0 && (
          <section aria-labelledby="site-links-h">
            <h2 id="site-links-h" className="flex items-center gap-2 text-2xl font-black text-slate-900">
              <Link2 className={`h-6 w-6 ${theme.accentText}`} aria-hidden="true" />
              Important links
            </h2>
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {data.site.importantLinks.map((l) => (
                <li key={l.url}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className={`flex items-center justify-between rounded-xl border bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-sm transition ${theme.cardBorder}`}>
                    {l.label}
                    <ArrowRight className={`h-4 w-4 ${theme.accentText}`} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {showGallery && (
          <section id="site-gallery" className="scroll-mt-24" aria-labelledby="site-gallery-h">
            <h2 id="site-gallery-h" className="flex items-center gap-2 text-2xl font-black text-slate-900">
              <ImageIcon className={`h-6 w-6 ${theme.accentText}`} aria-hidden="true" />
              {SECTION_LABEL.gallery}
            </h2>
            {data.media.gallery.length ? (
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {data.media.gallery.map((id, index) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(index)}
                      className="group block w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                    >
                      <img
                        src={mediaUrl(id)}
                        alt={`${name} gallery ${index + 1}`}
                        loading="lazy"
                        className="aspect-video w-full object-cover transition duration-200 group-hover:scale-105"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-sm text-slate-500">No gallery images uploaded yet.</p>
            )}
          </section>
        )}

        {showVideos && (
          <section id="site-videos" className="scroll-mt-24" aria-labelledby="site-videos-h">
            <h2 id="site-videos-h" className="flex items-center gap-2 text-2xl font-black text-slate-900">
              <Film className={`h-6 w-6 ${theme.accentText}`} aria-hidden="true" />
              {SECTION_LABEL.videos}
            </h2>
            {videos.length ? (
              <ul className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
                {videos.map((id) => (
                  <li key={id} className="overflow-hidden rounded-2xl border border-slate-200 bg-black shadow-sm">
                    <video
                      controls
                      playsInline
                      preload="metadata"
                      src={mediaUrl(id)}
                      className="aspect-video w-full"
                      aria-label={`${name} campus video`}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-sm text-slate-500">No campus videos uploaded yet.</p>
            )}
          </section>
        )}

        {(showAbout || showContact) && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {showAbout && (
              <section id="site-about" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-xl font-black text-slate-900">
                  <Building2 className={`h-5 w-5 ${theme.accentText}`} aria-hidden="true" />
                  {template === 'school' ? 'About the School & Principal Desk' : template === 'hospital' ? 'About the Hospital' : template === 'ngo' ? 'About the Organization' : SECTION_LABEL.about}
                </h2>
                {data.site.about ? (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{data.site.about}</p>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">Description has not been added yet.</p>
                )}
                <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-sm text-slate-700">
                  {data.institute?.registrationNumber && <div><dt className="inline font-semibold">Registration no.: </dt><dd className="inline">{data.institute.registrationNumber}</dd></div>}
                  {data.institute?.affiliation && <div><dt className="inline font-semibold">Affiliation: </dt><dd className="inline">{data.institute.affiliation}</dd></div>}
                  {data.institute?.head && <div><dt className="inline font-semibold">{data.institute.head.designation || 'Head of organization'}: </dt><dd className="inline">{data.institute.head.name}</dd></div>}
                </dl>
              </section>
            )}
            {showContact && (
              <section id="site-contact" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-xl font-black text-slate-900">
                  <School className={`h-5 w-5 ${theme.accentText}`} aria-hidden="true" />
                  {SECTION_LABEL.contact}
                </h2>
                <ul className="mt-3 space-y-2.5 text-sm text-slate-700">
                  {address && <li className="flex gap-2"><MapPin className={`mt-0.5 h-4 w-4 shrink-0 ${theme.accentText}`} aria-hidden="true" />{address}</li>}
                  {data.institute?.phone && <li className="flex gap-2"><Phone className={`mt-0.5 h-4 w-4 shrink-0 ${theme.accentText}`} aria-hidden="true" /><a href={`tel:${data.institute.phone.replace(/[\s-]/g, '')}`} className="hover:underline">{data.institute.phone}</a></li>}
                  {data.institute?.email && <li className="flex gap-2"><Mail className={`mt-0.5 h-4 w-4 shrink-0 ${theme.accentText}`} aria-hidden="true" /><a href={`mailto:${data.institute.email}`} className="hover:underline">{data.institute.email}</a></li>}
                  {data.institute?.website && <li className="flex gap-2"><ExternalLink className={`mt-0.5 h-4 w-4 shrink-0 ${theme.accentText}`} aria-hidden="true" /><a href={data.institute.website} target="_blank" rel="noopener noreferrer" className="hover:underline">{data.institute.website}</a></li>}
                </ul>
                {Object.keys(data.site.socialLinks).length > 0 && (
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {Object.entries(data.site.socialLinks).map(([key, url]) => (
                      <li key={key}>
                        <a href={url} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold capitalize text-slate-800 hover:bg-slate-50">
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

      {/* Footer: ELTNOY Pvt Ltd + logo + email (NO mobile number), hidden ONLY when white-label ₹20,000 is approved */}
      <footer className={`${theme.footerBg} px-4 py-6 text-xs`}>
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 sm:flex-row">
          <div>
            <p>© {new Date().getFullYear()} {name}. All rights reserved.</p>
            {cms?.footerText && <p className="mt-1 opacity-80">{cms.footerText}</p>}
          </div>
          {!brandingRemoved && (
            <div className="inline-flex items-center gap-2 font-semibold">
              <EltLogoMark className="h-4 w-4 shrink-0" />
              <span>Powered by <strong>{companyName}</strong></span>
              <span className="opacity-60">·</span>
              <a href={`mailto:${companyEmail}`} className="hover:underline">{companyEmail}</a>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
};

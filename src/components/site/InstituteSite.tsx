// Master Multi-Tenant Public Website Template (Education/NGO & Hospital) at eltnoy.com/i/<username>
// and www.<username>.eltnoy.com. Institutional Deep Navy, White, Royal Purple & Gold design system
// with direct student login (no generic login dropdown) and DB-enforced ₹20,000 white-label control.
import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Activity, ArrowRight, Award, Bell, BookOpen, Briefcase, Building2, CalendarDays,
  ChevronLeft, ChevronRight, Clock, ExternalLink, Globe, GraduationCap, IdCard,
  Image as ImageIcon, Link2, Mail, MapPin, Megaphone, Menu, Phone, PhoneCall,
  ShieldCheck, Sparkles, Stethoscope, Trophy, X,
} from 'lucide-react';
import { SECTION_LABEL, type SectionKey, type SiteTemplate } from '../../utils/instituteWebsite';
import {
  ORG_TYPE_BY_CODE, type BuilderContentPayload, type OrgTypeCode, type ProgramApplicationCounts, type TemplateFamily,
} from '../../utils/websiteBuilder';
import { dateText } from '../../utils/settingsView';
import type { DirectApplyTarget } from './PublicDirectApplyModal';

const AcademySiteTemplate = lazy(() => import('./AcademySiteTemplate').then((m) => ({ default: m.AcademySiteTemplate })));
const NgoSiteTemplate = lazy(() => import('./NgoSiteTemplate').then((m) => ({ default: m.NgoSiteTemplate })));
const SchoolSiteTemplate = lazy(() => import('./SchoolSiteTemplate').then((m) => ({ default: m.SchoolSiteTemplate })));
const PublicDirectApplyModal = lazy(() => import('./PublicDirectApplyModal').then((m) => ({ default: m.PublicDirectApplyModal })));

const SiteTemplateFallback = (
  <div className="grid min-h-screen place-items-center bg-slate-50 p-10 text-sm font-semibold text-slate-600">
    Loading website…
  </div>
);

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
  paymentGateway?: { upiId: string; upiPayeeName: string };
  programApplicationCounts?: ProgramApplicationCounts;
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
  return { accent: words[0], rest: words.slice(1).join(' ') };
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

/** `mediaUrl` turns a media id into a URL (public route, or the Institute's own route in dashboard preview). */
export const InstituteSite: React.FC<{
  data: SiteData;
  mediaUrl: (id: string) => string;
  candidatePortal: string;
  preview?: boolean;
}> = (props) => {
  const isNgo = props.data.site.organizationTypeCode === 'ET-002' || props.data.site.siteTemplate === 'ngo';
  if (isNgo) return <Suspense fallback={SiteTemplateFallback}><NgoSiteTemplate {...props} /></Suspense>;
  const isAcademy = props.data.site.organizationTypeCode === 'ET-005' || props.data.site.siteTemplate === 'academy';
  if (isAcademy) return <Suspense fallback={SiteTemplateFallback}><AcademySiteTemplate {...props} /></Suspense>;
  const isSchool = props.data.site.organizationTypeCode === 'ET-001' || props.data.site.siteTemplate === 'school';
  if (isSchool) return <Suspense fallback={SiteTemplateFallback}><SchoolSiteTemplate {...props} /></Suspense>;
  return <InstitutionalSiteView {...props} />;
};

const InstitutionalSiteView: React.FC<{
  data: SiteData;
  mediaUrl: (id: string) => string;
  candidatePortal: string;
  preview?: boolean;
}> = ({ data, mediaUrl, candidatePortal, preview = false }) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [policyModal, setPolicyModal] = useState<'privacy' | 'terms' | null>(null);
  const [directApplyTarget, setDirectApplyTarget] = useState<DirectApplyTarget | null>(null);

  const orgCode = data.site.organizationTypeCode;
  const orgMeta = orgCode && orgCode in ORG_TYPE_BY_CODE
    ? ORG_TYPE_BY_CODE[orgCode as OrgTypeCode]
    : null;
  const isHospital = orgCode === 'ET-003' || data.site.siteTemplate === 'hospital';
  const isNgo = orgCode === 'ET-002' || data.site.siteTemplate === 'ngo';
  const industryLabel = isHospital ? 'Hospital' : isNgo ? 'Foundation' : 'Organisation';

  const cms = data.site.builderContent ?? null;
  const brandingRemoved = Boolean(data.site.brandingRemoved);
  const companyName = data.site.brandingCompany?.name || 'ELTNOY Technology';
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
    if (lightboxIndex === null && policyModal === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxIndex(null);
        setPolicyModal(null);
      } else if (lightboxIndex !== null && event.key === 'ArrowRight') {
        setLightboxIndex((i) => (i === null ? null : (i + 1) % data.media.gallery.length));
      } else if (lightboxIndex !== null && event.key === 'ArrowLeft') {
        setLightboxIndex((i) => (i === null ? null : (i - 1 + data.media.gallery.length) % data.media.gallery.length));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, policyModal, data.media.gallery.length]);

  const showSection = (key: SectionKey, hasItems: boolean) => enabled(data, key) && (preview || hasItems);
  const showNotices = showSection('notices', data.notices.length > 0);
  const showExams = showSection('examinations', examsFor('examinations').length > 0 || examListings.length > 0);
  const showAdmissions = showSection('admissions', examsFor('admissions').length > 0);
  const showRecruitment = showSection('recruitment', examsFor('recruitment').length > 0 || recruitmentListings.length > 0);
  const showScholarships = showSection('scholarships', examsFor('scholarships').length > 0);
  const showGallery = showSection('gallery', data.media.gallery.length > 0);
  const showAbout = showSection('about', Boolean(aboutText || data.institute?.registrationNumber || data.institute?.affiliation || data.institute?.head));
  const showContact = showSection('contact', Boolean(address || contactPhone || contactEmail || data.institute?.website || Object.keys(data.site.socialLinks).length));

  const hasCoursesOrServices = Boolean(
    (cms && Array.isArray(cms.courses) && cms.courses.length > 0)
    || (cms && Array.isArray(cms.services) && cms.services.length > 0),
  );

  const go = (id: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    setMobileNavOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  // Direct Student Login links (always preserve `site=<username>` for institute-scoped return)
  const applyOnlineHref = singleOpenExam
    ? candidateUrl(candidatePortal, { exam: singleOpenExam.code, site: siteSlug })
    : openExams.length > 0
      ? '#site-opportunities'
      : candidateUrl(candidatePortal, { site: siteSlug });
  const admitCardHref = candidateUrl(candidatePortal, { service: 'admit-card', site: siteSlug });
  const checkResultHref = candidateUrl(candidatePortal, { service: 'results', site: siteSlug });

  // Clean institutional navigation (NO Login dropdown, NO generic Login button)
  const navItems: Array<[string, string]> = [
    ['Home', 'site-top'],
    ['About Us', 'site-about-editorial'],
    ...(isHospital
      ? [
        ...(doctors.length > 0 || preview ? [['Doctors', 'site-doctors'] as [string, string]] : []),
        ['Departments', 'site-departments'] as [string, string],
        ['Appointments', 'site-appointments'] as [string, string],
      ]
      : [
        ...(showScholarships ? [['Scholarships', 'site-scholarships'] as [string, string]] : showExams ? [['Examinations', 'site-examinations'] as [string, string]] : []),
        ...(hasCoursesOrServices ? [['Programs', 'site-programs'] as [string, string]] : []),
      ]),
    ...(showGallery ? [['Gallery', 'site-gallery'] as [string, string]] : []),
    ...(showNotices ? [['Notices', 'site-notices'] as [string, string]] : []),
    ...(showContact ? [['Contact', 'site-contact'] as [string, string]] : []),
  ];

  // Eyebrow pillars (dynamic from tagline or org type)
  const rawTagline = (cms?.tagline?.trim() || data.site.tagline || '').trim();
  const eyebrowText = rawTagline && /[•|·,]/.test(rawTagline)
    ? rawTagline.split(/[•|·,]+/).map((s) => s.trim().toUpperCase()).filter(Boolean).slice(0, 3).join('  •  ')
    : isHospital
      ? 'HEALTHCARE  •  SPECIALISTS  •  PATIENT CARE'
      : isNgo
        ? 'EDUCATION  •  EMPOWERMENT  •  SOCIAL WELFARE'
        : 'ACADEMICS  •  EXCELLENCE  •  OPPORTUNITY';

  const heroDescription = rawTagline && !/[•|·,]/.test(rawTagline)
    ? rawTagline
    : aboutText
      ? (aboutText.length > 155 ? `${aboutText.slice(0, 152).trim()}…` : aboutText)
      : isHospital
        ? 'Committed to providing compassionate healthcare, specialist consultations, and modern medical facilities.'
        : 'Committed to providing quality education, scholarships and opportunities for a brighter future.';

  const headingParts = splitHeroHeading(name);

  // Image assets: prefer actual uploaded org photos, with clean self-hosted fallbacks where appropriate
  const heroImageSrc = data.media.banner
    ? mediaUrl(data.media.banner)
    : '/assets/eltnoy-hero-campus.jpg';
  const aboutImageSrc = data.media.gallery[0]
    ? mediaUrl(data.media.gallery[0])
    : data.media.banner
      ? mediaUrl(data.media.banner)
      : '/assets/eltnoy-institutions.jpg';
  const missionImageSrc = data.media.gallery[1]
    ? mediaUrl(data.media.gallery[1])
    : data.media.banner
      ? mediaUrl(data.media.banner)
      : '/assets/mission-students.jpg';

  const topNotices = data.notices.slice(0, 3);
  const socialEntries = Object.entries(data.site.socialLinks || {}).filter(([, url]) => Boolean(url));
  const orgSubtitle = orgMeta
    ? `${orgMeta.name} - ${orgMeta.code}`
    : data.institute?.type || '';

  const ExamCards: React.FC<{ items: SiteExam[]; empty: string }> = ({ items, empty }) => items.length ? (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {items.map((exam) => {
        const isOpen = exam.status === 'registration_open';
        const isClosed = exam.status === 'closed';
        return (
          <li key={exam.id} className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-purple-300 hover:shadow-md">
            <div>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-purple-700">
                    {exam.code} · {exam.category} · {exam.mode}
                  </p>
                  <h3 className="mt-1 font-serif text-lg font-bold text-[#0F1736]">{exam.title}</h3>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${isOpen ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : isClosed ? 'bg-slate-100 text-slate-600' : 'bg-purple-50 text-purple-800 ring-1 ring-purple-200'}`}>
                  {statusLabel[exam.status] ?? exam.status}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-slate-100 bg-[#F8F7FC] p-3 text-xs text-slate-700">
                <div><dt className="font-medium text-slate-500">Application Window</dt><dd className="font-semibold text-[#0F1736]">{dateText(exam.applicationOpens)} – {dateText(exam.applicationCloses)}</dd></div>
                <div><dt className="font-medium text-slate-500">Examination Date</dt><dd className="font-semibold text-[#0F1736]">{dateText(exam.examDate)}</dd></div>
                <div><dt className="font-medium text-slate-500">Application Fee</dt><dd className="font-semibold text-[#0F1736]">{exam.feeRupees ? `₹${exam.feeRupees.toLocaleString('en-IN')}` : 'No fee'}</dd></div>
                <div><dt className="font-medium text-slate-500">Mode</dt><dd className="font-semibold capitalize text-[#0F1736]">{exam.mode}</dd></div>
              </dl>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              {!isClosed ? (
                <button
                  type="button"
                  onClick={() => setDirectApplyTarget({
                    kind: 'exam',
                    examCode: exam.code,
                    title: exam.title,
                    category: exam.category,
                    mode: exam.mode,
                    deadline: exam.applicationCloses ? dateText(exam.applicationCloses) : undefined,
                    feeRupees: exam.feeRupees,
                    feePaise: exam.feeRupees * 100,
                    upiId: data.paymentGateway?.upiId,
                    upiPayeeName: data.paymentGateway?.upiPayeeName,
                  })}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#4C1D95]"
                >
                  Apply Now <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <span className="inline-flex items-center rounded-lg bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-500">
                  {statusLabel[exam.status] ?? 'Unavailable'}
                </span>
              )}
              {contactEmail && (
                <a href={`mailto:${contactEmail}`} className="text-xs font-semibold text-[#5B21B6] hover:underline">
                  Helpdesk
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  ) : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500">{empty}</p>;

  const ListingCards: React.FC<{ items: SiteListing[] }> = ({ items }) => items.length ? (
    <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
      {items.map((listing) => (
        <li key={listing.id} className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div>
            <h3 className="font-serif text-base font-bold text-[#0F1736]">{listing.title}</h3>
            {listing.description && <p className="mt-1.5 text-sm leading-6 text-slate-600">{listing.description}</p>}
            {listing.eligibility && <p className="mt-2 text-xs text-slate-600"><span className="font-semibold text-[#0F1736]">Eligibility:</span> {listing.eligibility}</p>}
            {listing.deadline && <p className="mt-1 text-xs text-slate-600"><span className="font-semibold text-[#0F1736]">Last Date:</span> {dateText(listing.deadline)}</p>}
          </div>
          <div className="mt-4">
            {listing.applyUrl ? (
              <a href={listing.applyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-bold text-white hover:bg-[#4C1D95]">
                Apply Now <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setDirectApplyTarget({
                  kind: 'program',
                  programType: listing.type === 'teacher_recruitment' ? 'job' : 'scholarship',
                  title: listing.title,
                  formId: listing.id,
                  deadline: listing.deadline ? dateText(listing.deadline) : undefined,
                })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-bold text-white hover:bg-[#4C1D95]"
              >
                Apply Now <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  ) : null;

  return (
    <div id="site-top" className="min-h-screen bg-[#F5F4FA] text-slate-900 antialiased">
      {preview && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-amber-950">
          Live Preview ({industryLabel} Template{orgMeta ? ` · ${orgMeta.name}` : ''}) —{' '}
          {brandingRemoved
            ? 'Custom Branding active (ELTNOY Technology watermark removed).'
            : 'Default ELTNOY Technology branding active (removable via ₹20,000 Custom Branding upgrade).'}
        </div>
      )}

      {/* Level 1: Deep Navy Top Utility Bar */}
      <div className="bg-[#0B122E] px-4 py-2 text-xs text-slate-200">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {!brandingRemoved && (
              <>
                <span className="font-semibold tracking-wide text-white">{companyName}</span>
                <span className="hidden text-slate-600 sm:inline">|</span>
              </>
            )}
            {(contactEmail || !brandingRemoved) && (
              <a
                href={`mailto:${contactEmail || companyEmail}`}
                className="inline-flex items-center gap-1.5 text-slate-200 transition hover:text-white"
              >
                <Mail className="h-3.5 w-3.5 text-purple-300" aria-hidden="true" />
                {contactEmail || companyEmail}
              </a>
            )}
            {contactPhone && (
              <>
                <span className="hidden text-slate-600 sm:inline">|</span>
                <a
                  href={`tel:${contactPhone.replace(/[\s-]/g, '')}`}
                  className="inline-flex items-center gap-1.5 text-slate-200 transition hover:text-white"
                >
                  <Phone className="h-3.5 w-3.5 text-purple-300" aria-hidden="true" />
                  {contactPhone}
                </a>
              </>
            )}
            {isHospital && emergencyPhone && (
              <>
                <span className="hidden text-slate-600 sm:inline">|</span>
                <a
                  href={`tel:${emergencyPhone.replace(/[\s-]/g, '')}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-amber-300 transition hover:text-amber-200"
                >
                  <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                  Emergency: {emergencyPhone}
                </a>
              </>
            )}
          </div>
          {socialEntries.length > 0 && (
            <div className="flex items-center gap-3.5">
              {socialEntries.map(([key, url]) => (
                <a
                  key={key}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold uppercase tracking-wider text-slate-300 transition hover:text-white"
                >
                  {key === 'x' ? 'X' : key}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Level 2: Main Institutional Header — NO Login dropdown, NO generic Login button */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-2xs backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <a href="#site-top" onClick={go('site-top')} className="flex min-w-0 items-center gap-3">
            {!brandingRemoved && (
              <div className="hidden items-center gap-2.5 sm:flex">
                <img
                  src="/assets/eltnoy-logo.png"
                  alt="ELTNOY Examination Portal"
                  className="h-9 w-auto object-contain"
                />
                <div className="leading-none">
                  <span className="block text-base font-black tracking-tight text-[#1E1B4B]">ELTNOY</span>
                  <span className="block text-[8px] font-bold tracking-[0.16em] text-slate-500">EXAMINATION PORTAL</span>
                </div>
                <span className="mx-1.5 h-8 w-px bg-slate-200" aria-hidden="true" />
              </div>
            )}
            {data.media.logo ? (
              <img
                src={mediaUrl(data.media.logo)}
                alt={`${name} logo`}
                className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5"
              />
            ) : (
              <span
                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#0F1736] font-serif text-base font-bold text-amber-300"
                aria-hidden="true"
              >
                {initials(name)}
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate font-serif text-sm font-bold leading-snug text-[#0F1736] sm:text-base">{title}</span>
              {orgSubtitle && (
                <span className="block truncate text-[11px] font-semibold tracking-wide text-slate-500">
                  {orgSubtitle}
                </span>
              )}
            </span>
          </a>

          {/* Desktop Navigation — Clean Understated Institutional Links */}
          <nav aria-label="Website sections" className="hidden items-center gap-6 lg:flex">
            {navItems.map(([label, id], idx) => (
              <a
                key={id}
                href={`#${id}`}
                onClick={go(id)}
                className={idx === 0
                  ? 'border-b-2 border-[#5B21B6] pb-1 text-sm font-bold text-[#0F1736]'
                  : 'border-b-2 border-transparent pb-1 text-sm font-medium text-slate-700 transition hover:border-purple-300 hover:text-[#0F1736]'}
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
            className="inline-flex rounded-lg border border-slate-200 p-2 text-[#0F1736] lg:hidden"
          >
            {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileNavOpen && (
          <nav aria-label="Mobile navigation" className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
            <div className="flex flex-wrap gap-2">
              {navItems.map(([label, id], idx) => (
                <a
                  key={id}
                  href={`#${id}`}
                  onClick={go(id)}
                  className={idx === 0
                    ? 'rounded-lg bg-[#0F1736] px-3.5 py-1.5 text-xs font-bold text-white'
                    : 'rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50'}
                >
                  {label}
                </a>
              ))}
            </div>
          </nav>
        )}
      </header>

      {/* Hero Section — Deep Navy Left + Diagonal High-Res Classroom Photograph Right */}
      <section className="relative overflow-hidden bg-[#0F1736] text-white">
        {/* Right-side full-bleed photograph on lg+ */}
        <div
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-[54%] lg:block"
          style={{ clipPath: 'polygon(11% 0, 100% 0, 100% 100%, 0% 100%)' }}
          aria-hidden="true"
        >
          <img
            src={heroImageSrc}
            alt=""
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#1A1852]/80 via-[#1A1852]/20 to-transparent" />
        </div>

        {/* Left navy-to-royal-purple institutional depth */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-full bg-gradient-to-br from-[#0B122E] via-[#171B4D] to-[#2B1F68]/95 lg:w-[58%]" aria-hidden="true" />

        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 pb-16 pt-12 sm:pb-20 sm:pt-16 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-semibold tracking-[0.18em] text-indigo-200">
                {eyebrowText}
              </span>
              <span className="hidden h-px w-12 bg-indigo-400/50 sm:inline-block" aria-hidden="true" />
            </div>

            <h1 className="mt-4 font-serif text-3xl font-bold leading-[1.14] tracking-tight sm:text-5xl">
              <span className="text-[#FACC15]">{headingParts.accent}</span>
              {headingParts.rest && <span className="text-white"> {headingParts.rest}</span>}
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-7 text-slate-200 sm:text-base">
              {heroDescription}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              {isHospital ? (
                <a
                  href="#site-appointments"
                  onClick={go('site-appointments')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#6D28D9] px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-[#5B21B6]"
                >
                  Book Appointment <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : showScholarships ? (
                <a
                  href="#site-scholarships"
                  onClick={go('site-scholarships')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#6D28D9] px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-[#5B21B6]"
                >
                  Explore Scholarships
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : singleOpenExam ? (
                <button
                  type="button"
                  onClick={() => setDirectApplyTarget({
                    kind: 'exam',
                    examCode: singleOpenExam.code,
                    title: singleOpenExam.title,
                    category: singleOpenExam.category,
                    mode: singleOpenExam.mode,
                    deadline: singleOpenExam.applicationCloses ? dateText(singleOpenExam.applicationCloses) : undefined,
                    feeRupees: singleOpenExam.feeRupees,
                    feePaise: singleOpenExam.feeRupees * 100,
                    upiId: data.paymentGateway?.upiId,
                    upiPayeeName: data.paymentGateway?.upiPayeeName,
                  })}
                  className="inline-flex items-center gap-2 rounded-full bg-[#6D28D9] px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-[#5B21B6]"
                >
                  Apply · {singleOpenExam.code}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : openExams.length > 1 ? (
                <a
                  href="#site-opportunities"
                  onClick={go('site-opportunities')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#6D28D9] px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-[#5B21B6]"
                >
                  Explore Opportunities
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => setDirectApplyTarget({
                    kind: 'otr',
                    title: `${name} Registration`,
                  })}
                  className="inline-flex items-center gap-2 rounded-full bg-[#6D28D9] px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-[#5B21B6]"
                >
                  Apply Online
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <a
                href="#site-about-editorial"
                onClick={go('site-about-editorial')}
                className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/5 px-6 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:border-white hover:bg-white/10"
              >
                About the {industryLabel}
              </a>
            </div>
          </div>

          {/* Mobile & Tablet Hero Photo */}
          <div className="lg:hidden">
            <div className="overflow-hidden rounded-xl border border-white/15 shadow-xl">
              <img
                src={heroImageSrc}
                alt={`${name} campus environment`}
                className="aspect-[16/10] w-full object-cover object-center"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="mx-auto max-w-7xl space-y-8 px-4 pb-16">
        {/* Student Quick Access Strip (4 Premium Cards) */}
        <section
          aria-label="Quick access"
          className="relative z-10 -mt-9 grid grid-cols-1 divide-y divide-slate-200/80 rounded-2xl border border-slate-200/90 bg-white shadow-lg shadow-slate-900/8 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
        >
          {isHospital ? (
            <>
              <a href="#site-appointments" onClick={go('site-appointments')} className="group flex items-center justify-between gap-3 px-5 py-4.5 transition hover:bg-[#F8F7FC] lg:first:rounded-l-2xl">
                <div className="flex items-center gap-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F3EFFC] text-[#5B21B6] transition group-hover:bg-[#5B21B6] group-hover:text-white">
                    <CalendarDays className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F1736]">Book Appointment</p>
                    <p className="text-xs text-slate-500">OPD &amp; specialist timings</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#5B21B6]" />
              </a>

              <a href="#site-doctors" onClick={go('site-doctors')} className="group flex items-center justify-between gap-3 px-5 py-4.5 transition hover:bg-[#F8F7FC]">
                <div className="flex items-center gap-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F3EFFC] text-[#5B21B6] transition group-hover:bg-[#5B21B6] group-hover:text-white">
                    <Stethoscope className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F1736]">Doctors &amp; Departments</p>
                    <p className="text-xs text-slate-500">Specialist clinical care</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#5B21B6]" />
              </a>

              <a href={emergencyPhone ? `tel:${emergencyPhone.replace(/[\s-]/g, '')}` : '#site-contact'} onClick={emergencyPhone ? undefined : go('site-contact')} className="group flex items-center justify-between gap-3 px-5 py-4.5 transition hover:bg-rose-50/50">
                <div className="flex items-center gap-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-700 transition group-hover:bg-rose-600 group-hover:text-white">
                    <PhoneCall className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F1736]">Emergency Contact</p>
                    <p className="text-xs text-slate-500">{emergencyPhone || '24/7 urgent helpline'}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-rose-700" />
              </a>

              <a href="#site-notices" onClick={go('site-notices')} className="group flex items-center justify-between gap-3 px-5 py-4.5 transition hover:bg-[#F8F7FC] lg:last:rounded-r-2xl">
                <div className="flex items-center gap-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F3EFFC] text-[#5B21B6] transition group-hover:bg-[#5B21B6] group-hover:text-white">
                    <Bell className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F1736]">Latest Notices</p>
                    <p className="text-xs text-slate-500">Stay updated</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#5B21B6]" />
              </a>
            </>
          ) : (
            <>
              {singleOpenExam ? (
                <button
                  type="button"
                  onClick={() => setDirectApplyTarget({
                    kind: 'exam',
                    examCode: singleOpenExam.code,
                    title: singleOpenExam.title,
                    category: singleOpenExam.category,
                    mode: singleOpenExam.mode,
                    deadline: singleOpenExam.applicationCloses ? dateText(singleOpenExam.applicationCloses) : undefined,
                    feeRupees: singleOpenExam.feeRupees,
                    feePaise: singleOpenExam.feeRupees * 100,
                    upiId: data.paymentGateway?.upiId,
                    upiPayeeName: data.paymentGateway?.upiPayeeName,
                  })}
                  className="group flex w-full items-center justify-between gap-3 px-5 py-4.5 text-left transition hover:bg-[#F8F7FC] lg:first:rounded-l-2xl"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F3EFFC] text-[#5B21B6] transition group-hover:bg-[#5B21B6] group-hover:text-white">
                      <GraduationCap className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#0F1736]">Apply Online</p>
                      <p className="text-xs text-slate-500">Start your application</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#5B21B6]" />
                </button>
              ) : openExams.length > 0 ? (
                <a
                  href="#site-opportunities"
                  onClick={go('site-opportunities')}
                  className="group flex items-center justify-between gap-3 px-5 py-4.5 transition hover:bg-[#F8F7FC] lg:first:rounded-l-2xl"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F3EFFC] text-[#5B21B6] transition group-hover:bg-[#5B21B6] group-hover:text-white">
                      <GraduationCap className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#0F1736]">Apply Online</p>
                      <p className="text-xs text-slate-500">Start your application</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#5B21B6]" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => setDirectApplyTarget({
                    kind: 'otr',
                    title: `${name} Registration`,
                  })}
                  className="group flex w-full items-center justify-between gap-3 px-5 py-4.5 text-left transition hover:bg-[#F8F7FC] lg:first:rounded-l-2xl"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F3EFFC] text-[#5B21B6] transition group-hover:bg-[#5B21B6] group-hover:text-white">
                      <GraduationCap className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#0F1736]">Apply Online</p>
                      <p className="text-xs text-slate-500">Start your application</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#5B21B6]" />
                </button>
              )}

              <a
                href={admitCardHref}
                {...applyTargetProps}
                className="group flex items-center justify-between gap-3 px-5 py-4.5 transition hover:bg-[#F8F7FC]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F3EFFC] text-[#5B21B6] transition group-hover:bg-[#5B21B6] group-hover:text-white">
                    <IdCard className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F1736]">Admit Card</p>
                    <p className="text-xs text-slate-500">Download your admit card</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#5B21B6]" />
              </a>

              <a
                href={checkResultHref}
                {...applyTargetProps}
                className="group flex items-center justify-between gap-3 px-5 py-4.5 transition hover:bg-[#F8F7FC]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F3EFFC] text-[#5B21B6] transition group-hover:bg-[#5B21B6] group-hover:text-white">
                    <Trophy className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F1736]">Check Result</p>
                    <p className="text-xs text-slate-500">View your examination results</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#5B21B6]" />
              </a>

              <a
                href="#site-notices"
                onClick={go('site-notices')}
                className="group flex items-center justify-between gap-3 px-5 py-4.5 transition hover:bg-[#F8F7FC] lg:last:rounded-r-2xl"
              >
                <div className="flex items-center gap-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F3EFFC] text-[#5B21B6] transition group-hover:bg-[#5B21B6] group-hover:text-white">
                    <Bell className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F1736]">Latest Notices</p>
                    <p className="text-xs text-slate-500">Stay updated</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#5B21B6]" />
              </a>
            </>
          )}
        </section>

        {/* Middle Editorial Row: About the Foundation | Scholarships & Programs | Latest Notices */}
        <section id="site-about-editorial" className="scroll-mt-24 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Card 1: About the Foundation / Organization (Editorial 2-column split) */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-5">
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
              <h2 className="font-serif text-xl font-bold text-[#0F1736]">
                About the {industryLabel}
              </h2>
            </div>

            <div className="mt-4 grid grid-cols-1 items-center gap-5 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <p className="text-sm leading-6 text-slate-600">
                  {aboutText
                    ? (aboutText.length > 235 ? `${aboutText.slice(0, 232).trim()}…` : aboutText)
                    : `${name} is committed to transparent organisational services, community advancement, and verified opportunities.`}
                </p>
                <a
                  href="#site-about"
                  onClick={go('site-about')}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#3B1E8C] px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#2E1065]"
                >
                  Learn More <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
              <div className="sm:col-span-6">
                <img
                  src={aboutImageSrc}
                  alt={`${name} building`}
                  loading="lazy"
                  className="aspect-[4/3] w-full rounded-xl border border-slate-200/80 object-cover object-center"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Scholarships & Programs (or Clinical Services for Hospital) */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-4">
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
              <h2 className="font-serif text-xl font-bold text-[#0F1736]">
                {isHospital ? 'Departments & Care' : enabled(data, 'scholarships') ? 'Scholarships & Programs' : 'Examinations & Programs'}
              </h2>
            </div>

            <div className="mt-4 grid flex-1 grid-cols-2 gap-3">
              {isHospital ? (
                <>
                  <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-[#F9F8FD] p-4 text-center">
                    <div>
                      <span className="mx-auto grid h-10 w-10 place-items-center rounded-lg bg-white text-[#5B21B6] shadow-2xs">
                        <Stethoscope className="h-5 w-5" />
                      </span>
                      <h3 className="mt-3 font-serif text-sm font-bold text-[#0F1736]">Specialists</h3>
                      <p className="mt-1 text-[11px] leading-4 text-slate-600">
                        {doctors.length > 0 ? `${doctors.length} registered doctor${doctors.length === 1 ? '' : 's'}` : 'Qualified physicians'}
                      </p>
                    </div>
                    <a href="#site-doctors" onClick={go('site-doctors')} className="mt-4 inline-flex items-center justify-center gap-1 rounded-lg border border-purple-200 bg-white px-3 py-1.5 text-[11px] font-bold text-[#5B21B6] transition hover:bg-purple-50">
                      Know More <ArrowRight className="h-3 w-3" />
                    </a>
                  </div>

                  <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-[#F9F8FD] p-4 text-center">
                    <div>
                      <span className="mx-auto grid h-10 w-10 place-items-center rounded-lg bg-white text-[#5B21B6] shadow-2xs">
                        <Activity className="h-5 w-5" />
                      </span>
                      <h3 className="mt-3 font-serif text-sm font-bold text-[#0F1736]">OPD &amp; Depts</h3>
                      <p className="mt-1 text-[11px] leading-4 text-slate-600">Clinical departments &amp; labs</p>
                    </div>
                    <a href="#site-departments" onClick={go('site-departments')} className="mt-4 inline-flex items-center justify-center gap-1 rounded-lg border border-purple-200 bg-white px-3 py-1.5 text-[11px] font-bold text-[#5B21B6] transition hover:bg-purple-50">
                      Explore Care <ArrowRight className="h-3 w-3" />
                    </a>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-[#F9F8FD] p-4 text-center">
                    <div>
                      <span className="mx-auto grid h-10 w-10 place-items-center rounded-lg bg-white text-[#5B21B6] shadow-2xs">
                        <GraduationCap className="h-5 w-5" />
                      </span>
                      <h3 className="mt-3 font-serif text-sm font-bold text-[#0F1736]">
                        {enabled(data, 'scholarships') ? 'Scholarships' : 'Examinations'}
                      </h3>
                      <p className="mt-1 text-[11px] leading-4 text-slate-600">
                        {enabled(data, 'scholarships')
                          ? (examsFor('scholarships').length > 0
                            ? `${examsFor('scholarships').length} active scholarship${examsFor('scholarships').length === 1 ? '' : 's'}`
                            : 'For deserving students')
                          : (data.examinations.length > 0
                            ? `${data.examinations.length} active examination${data.examinations.length === 1 ? '' : 's'}`
                            : 'Admissions & entrance exams')}
                      </p>
                    </div>
                    <a
                      href={showScholarships ? '#site-scholarships' : showExams ? '#site-examinations' : applyOnlineHref}
                      onClick={showScholarships ? go('site-scholarships') : showExams ? go('site-examinations') : applyOnlineHref.startsWith('#') ? go(applyOnlineHref.slice(1)) : undefined}
                      {...(!showScholarships && !showExams && !applyOnlineHref.startsWith('#') ? applyTargetProps : {})}
                      className="mt-4 inline-flex items-center justify-center gap-1 rounded-lg border border-purple-200 bg-white px-3 py-1.5 text-[11px] font-bold text-[#5B21B6] transition hover:bg-purple-50"
                    >
                      Know More <ArrowRight className="h-3 w-3" />
                    </a>
                  </div>

                  <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-[#F9F8FD] p-4 text-center">
                    <div>
                      <span className="mx-auto grid h-10 w-10 place-items-center rounded-lg bg-white text-[#5B21B6] shadow-2xs">
                        <BookOpen className="h-5 w-5" />
                      </span>
                      <h3 className="mt-3 font-serif text-sm font-bold text-[#0F1736]">Educational Programs</h3>
                      <p className="mt-1 text-[11px] leading-4 text-slate-600">
                        {hasCoursesOrServices ? 'Courses & initiatives' : 'Examinations & learning'}
                      </p>
                    </div>
                    <a
                      href={hasCoursesOrServices ? '#site-programs' : '#site-opportunities'}
                      onClick={go(hasCoursesOrServices ? 'site-programs' : 'site-opportunities')}
                      className="mt-4 inline-flex items-center justify-center gap-1 rounded-lg border border-purple-200 bg-white px-3 py-1.5 text-[11px] font-bold text-[#5B21B6] transition hover:bg-purple-50"
                    >
                      Explore Programs <ArrowRight className="h-3 w-3" />
                    </a>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Card 3: Formal Latest Notices (Deep Royal Purple Header + Crisp White Body) */}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-3">
            <div className="flex items-center justify-between gap-2 bg-[#3B1E8C] px-5 py-3.5 text-white">
              <h2 className="flex items-center gap-2 font-serif text-base font-bold">
                <Megaphone className="h-4 w-4 text-purple-200" aria-hidden="true" />
                Latest Notices
              </h2>
              {showNotices && (
                <a href="#site-notices" onClick={go('site-notices')} className="inline-flex items-center gap-1 text-xs font-semibold text-purple-100 hover:text-white">
                  View All <ArrowRight className="h-3 w-3" />
                </a>
              )}
            </div>

            <div className="flex-1 p-5">
              {topNotices.length > 0 ? (
                <ul className="divide-y divide-slate-100">
                  {topNotices.map((n) => {
                    const badge = noticeDateBadge(n.publishedAt);
                    return (
                      <li key={n.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-[#F3EFFC] leading-none text-[#3B1E8C]">
                          <span className="text-sm font-extrabold">{badge.day}</span>
                          <span className="mt-0.5 text-[10px] font-bold uppercase">{badge.month}</span>
                        </div>
                        <a
                          href="#site-notices"
                          onClick={go('site-notices')}
                          className="line-clamp-2 text-xs font-semibold leading-5 text-[#0F1736] hover:text-[#5B21B6]"
                        >
                          {n.title}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs leading-5 text-slate-500">
                  No notices published yet. Official circulars and announcements will appear here automatically.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Bottom 3-Column Row: Gallery (Actual Uploaded Photos) | Mission Banner | Contact Information */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Gallery — Actual Uploaded Organization Photos ONLY */}
          <div id="site-gallery" className="scroll-mt-24 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
                <h2 className="font-serif text-xl font-bold text-[#0F1736]">Gallery</h2>
              </div>
              {data.media.gallery.length > 0 && (
                <button
                  type="button"
                  onClick={() => setLightboxIndex(0)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#5B21B6] hover:underline"
                >
                  View All ({data.media.gallery.length}) <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>

            {data.media.gallery.length > 0 ? (
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {data.media.gallery.slice(0, 4).map((id, index) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(index)}
                      className="group block w-full overflow-hidden rounded-lg border border-slate-200/80 bg-slate-50"
                    >
                      <img
                        src={mediaUrl(id)}
                        alt={`${name} photograph ${index + 1}`}
                        loading="lazy"
                        className="aspect-[4/3] w-full object-cover object-center transition duration-200 group-hover:scale-105"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-[#F9F8FD] px-4 py-8 text-center">
                <ImageIcon className="h-6 w-6 text-slate-400" aria-hidden="true" />
                <p className="mt-2 text-xs font-medium text-slate-500">
                  Organization photographs uploaded in the portal will appear here.
                </p>
              </div>
            )}
          </div>

          {/* Mission & Social Welfare Banner */}
          <div className="relative flex min-h-[210px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-[#1B1454] p-6 text-white shadow-xs lg:col-span-4">
            <img
              src={missionImageSrc}
              alt=""
              loading="lazy"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#120E3A]/95 via-[#25176B]/85 to-[#1B1454]/35"
              aria-hidden="true"
            />

            <div className="relative z-10 max-w-xs">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-indigo-200">Our Mission</span>
                <span className="h-px w-8 bg-indigo-300/60" aria-hidden="true" />
              </div>
              <h2 className="mt-2 font-serif text-xl font-bold leading-snug text-white">
                {isHospital ? 'Committed to Compassionate Care' : 'Together for a Better Tomorrow'}
              </h2>
              <p className="mt-2 text-xs leading-5 text-indigo-100">
                {cms?.mission?.trim()
                  ? (cms.mission.length > 130 ? `${cms.mission.slice(0, 127).trim()}…` : cms.mission)
                  : isHospital
                    ? 'Delivering trusted clinical care, modern diagnostics, and patient-first medical standards.'
                    : 'Building an educated and empowered society through education, opportunity and social welfare.'}
              </p>
            </div>

            <div className="relative z-10 mt-4">
              <a
                href="#site-contact"
                onClick={go('site-contact')}
                className="inline-flex items-center gap-2 rounded-full bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#4C1D95]"
              >
                {isHospital ? 'Contact Hospital Desk' : 'Support Our Mission'}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Contact Information Card */}
          <div id="site-contact" className="scroll-mt-24 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-3">
            <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[#0F1736]">
              <MapPin className="h-4 w-4 text-[#5B21B6]" aria-hidden="true" />
              Contact Information
            </h2>
            <ul className="mt-4 space-y-2.5 text-xs leading-5 text-slate-700">
              {address && (
                <li className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5B21B6]" aria-hidden="true" />
                  <span>{address}</span>
                </li>
              )}
              {contactPhone && (
                <li className="flex items-center gap-2.5">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-[#5B21B6]" aria-hidden="true" />
                  <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="font-semibold text-[#0F1736] hover:text-[#5B21B6] hover:underline">
                    {contactPhone}
                  </a>
                </li>
              )}
              {contactEmail && (
                <li className="flex items-center gap-2.5">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[#5B21B6]" aria-hidden="true" />
                  <a href={`mailto:${contactEmail}`} className="break-all font-semibold text-[#0F1736] hover:text-[#5B21B6] hover:underline">
                    {contactEmail}
                  </a>
                </li>
              )}
              {data.institute?.website && (
                <li className="flex items-center gap-2.5">
                  <Globe className="h-3.5 w-3.5 shrink-0 text-[#5B21B6]" aria-hidden="true" />
                  <a href={data.institute.website} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-[#5B21B6] hover:underline">
                    {data.institute.website}
                  </a>
                </li>
              )}
              {data.institute?.registrationNumber && (
                <li className="flex items-center gap-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#5B21B6]" aria-hidden="true" />
                  <span>Reg. No.: <strong className="text-[#0F1736]">{data.institute.registrationNumber}</strong></span>
                </li>
              )}
            </ul>
          </div>
        </section>

        {/* HOSPITAL-SPECIFIC SECTIONS (ET-003) */}
        {isHospital && (
          <>
            <section id="site-appointments" className="scroll-mt-24 grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B21B6]">Appointment Information</p>
                <h2 className="mt-1 font-serif text-xl font-bold text-[#0F1736]">OPD &amp; Consultation Timings</h2>
                <p className="mt-2.5 flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <Clock className="h-4 w-4 text-[#5B21B6]" aria-hidden="true" />
                  {appointmentHours}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {contactPhone && (
                    <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 py-2 text-xs font-bold text-white hover:bg-[#4C1D95]">
                      <Phone className="h-3.5 w-3.5" /> Call Reception
                    </a>
                  )}
                  {contactEmail && (
                    <a href={`mailto:${contactEmail}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#0F1736] hover:bg-slate-50">
                      <Mail className="h-3.5 w-3.5" /> Email Desk
                    </a>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-6 shadow-xs">
                <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Emergency Contact</p>
                <h2 className="mt-1 font-serif text-xl font-bold text-[#0F1736]">24/7 Urgent Care Helpline</h2>
                <p className="mt-2 text-sm text-slate-700">Reach our emergency desk immediately for urgent medical assistance.</p>
                <div className="mt-4">
                  {emergencyPhone ? (
                    <a href={`tel:${emergencyPhone.replace(/[\s-]/g, '')}`} className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-800">
                      <PhoneCall className="h-4 w-4" /> {emergencyPhone}
                    </a>
                  ) : (
                    <span className="inline-flex rounded-lg bg-rose-100 px-3.5 py-2 text-xs font-semibold text-rose-800">
                      Emergency number not configured yet
                    </span>
                  )}
                </div>
              </div>
            </section>

            {(doctors.length > 0 || preview) && (
              <section id="site-doctors" className="scroll-mt-24">
                <h2 className="flex items-center gap-2 font-serif text-2xl font-bold text-[#0F1736]">
                  <Stethoscope className="h-5 w-5 text-[#5B21B6]" aria-hidden="true" />
                  Doctors &amp; Specialists
                </h2>
                {doctors.length > 0 ? (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {doctors.map((doc, idx) => (
                      <article key={`${doc.name}-${idx}`} className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
                        <div className="flex items-center gap-3">
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#F3EFFC] font-serif text-sm font-bold text-[#3B1E8C]">
                            {initials(doc.name)}
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate font-serif text-base font-bold text-[#0F1736]">{doc.name}</h3>
                            {doc.specialty && <p className="text-xs font-semibold text-[#5B21B6]">{doc.specialty}</p>}
                          </div>
                        </div>
                        {doc.qualification && <p className="mt-3 text-xs text-slate-600">{doc.qualification}</p>}
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500">
                    Add your doctors &amp; specialists in Website Builder to display them here.
                  </p>
                )}
              </section>
            )}
          </>
        )}

        {/* Live Scholarships, Examinations, Admissions & Recruitment (Only Actual Organization Data) */}
        <div id="site-opportunities" className="space-y-8">
          {showScholarships && (
            <section id="site-scholarships" className="scroll-mt-24">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
                <h2 className="font-serif text-2xl font-bold text-[#0F1736]">{SECTION_LABEL.scholarships}</h2>
              </div>
              <ExamCards items={examsFor('scholarships')} empty="No scholarships are open at the moment." />
            </section>
          )}

          {showExams && (
            <section id="site-examinations" className="scroll-mt-24" aria-labelledby="site-exams-h">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
                <h2 id="site-exams-h" className="font-serif text-2xl font-bold text-[#0F1736]">{SECTION_LABEL.examinations}</h2>
              </div>
              <ExamCards items={examsFor('examinations')} empty="No examinations are published at the moment." />
              <ListingCards items={examListings} />
            </section>
          )}

          {showAdmissions && (
            <section id="site-admissions" className="scroll-mt-24">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
                <h2 className="font-serif text-2xl font-bold text-[#0F1736]">{SECTION_LABEL.admissions}</h2>
              </div>
              <ExamCards items={examsFor('admissions')} empty="No admissions are open at the moment." />
            </section>
          )}

          {showRecruitment && (
            <section id="site-recruitment" className="scroll-mt-24">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
                <h2 className="font-serif text-2xl font-bold text-[#0F1736]">
                  {isNgo ? 'Volunteer & Recruitment' : SECTION_LABEL.recruitment}
                </h2>
              </div>
              <ExamCards items={examsFor('recruitment')} empty="No recruitment is open at the moment." />
              <ListingCards items={recruitmentListings} />
            </section>
          )}
        </div>

        {/* Programs, Departments, Courses & Facilities from CMS (Only Actual Organization Data) */}
        <div id="site-programs" className="space-y-8">
          {cms && Array.isArray(cms.services) && cms.services.length > 0 && (
            <section id="site-departments" className="scroll-mt-24">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
                <h2 className="font-serif text-2xl font-bold text-[#0F1736]">
                  {isHospital ? 'Medical Departments & Services' : isNgo ? 'Educational & Social Welfare Programs' : 'Departments & Programs'}
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {cms.services.map((svc, idx) => (
                  <article key={`${svc.title}-${idx}`} className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
                    <div>
                      <h3 className="font-serif text-base font-bold text-[#0F1736]">{svc.title}</h3>
                      {svc.description && <p className="mt-1.5 text-sm leading-6 text-slate-600">{svc.description}</p>}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {cms && Array.isArray(cms.courses) && cms.courses.length > 0 && (
            <section id="site-courses" className="scroll-mt-24">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
                <h2 className="font-serif text-2xl font-bold text-[#0F1736]">
                  {orgMeta?.slug === 'government' || orgMeta?.slug === 'psu' ? 'Schemes & Projects' : 'Courses & Academic Programs'}
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {cms.courses.map((course, idx) => (
                  <article key={`${course.title}-${idx}`} className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
                    <h3 className="font-serif text-base font-bold text-[#0F1736]">{course.title}</h3>
                    {course.detail && <p className="mt-1.5 text-xs leading-5 text-slate-600">{course.detail}</p>}
                  </article>
                ))}
              </div>
            </section>
          )}

          {cms && Array.isArray(cms.facilities) && cms.facilities.length > 0 && (
            <section>
              <div className="mb-4 flex items-center gap-2.5">
                <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
                <h2 className="font-serif text-2xl font-bold text-[#0F1736]">
                  {isHospital ? 'Medical Facilities' : 'Facilities & Infrastructure'}
                </h2>
              </div>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {cms.facilities.map((facility, idx) => (
                  <li key={`${facility}-${idx}`} className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-sm font-semibold text-[#0F1736] shadow-2xs">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#5B21B6]" aria-hidden="true" />
                    <span>{facility}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Full Formal Notice Board */}
        {showNotices && (
          <section id="site-notices" className="scroll-mt-24" aria-labelledby="site-notices-h">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
                <h2 id="site-notices-h" className="font-serif text-2xl font-bold text-[#0F1736]">{SECTION_LABEL.notices}</h2>
              </div>
            </div>
            {data.notices.length ? (
              <ul className="divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white shadow-xs">
                {data.notices.map((n) => {
                  const badge = noticeDateBadge(n.publishedAt);
                  return (
                    <li key={n.id} className="flex items-start gap-4 px-6 py-4">
                      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-[#F3EFFC] leading-none text-[#3B1E8C]">
                        <span className="text-sm font-extrabold">{badge.day}</span>
                        <span className="mt-0.5 text-[10px] font-bold uppercase">{badge.month}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="font-serif text-base font-bold text-[#0F1736]">{n.title}</h3>
                          <span className="text-xs font-medium text-slate-500">{dateText(n.publishedAt)}</span>
                        </div>
                        {n.body && <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{n.body}</p>}
                        {n.linkUrl && (
                          <a href={n.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#5B21B6] hover:underline">
                            View Notice Attachment <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500">No notices published yet.</p>
            )}
          </section>
        )}

        {/* Important Links */}
        {data.site.importantLinks.length > 0 && (
          <section aria-labelledby="site-links-h">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
              <h2 id="site-links-h" className="font-serif text-2xl font-bold text-[#0F1736]">Important Links</h2>
            </div>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {data.site.importantLinks.map((l) => (
                <li key={l.url}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-sm font-semibold text-[#0F1736] shadow-2xs transition hover:border-purple-300">
                    <span className="flex items-center gap-2"><Link2 className="h-4 w-4 text-[#5B21B6]" aria-hidden="true" />{l.label}</span>
                    <ArrowRight className="h-4 w-4 text-[#5B21B6]" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Detailed Institutional Profile & Governance */}
        {showAbout && (
          <section id="site-about" className="scroll-mt-24 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1 rounded-full bg-[#5B21B6]" aria-hidden="true" />
              <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-[#0F1736]">
                <Building2 className="h-5 w-5 text-[#5B21B6]" aria-hidden="true" />
                Organisational Profile &amp; Governance
              </h2>
            </div>
            {aboutText && (
              <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-700">{aboutText}</p>
            )}
            {(cms?.mission || cms?.vision) && (
              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                {cms.mission && (
                  <div className="rounded-xl border border-slate-200/70 bg-[#F8F7FC] p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B21B6]">Our Mission</p>
                    <p className="mt-1.5 text-sm leading-6 text-slate-700">{cms.mission}</p>
                  </div>
                )}
                {cms.vision && (
                  <div className="rounded-xl border border-slate-200/70 bg-[#F8F7FC] p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B21B6]">Our Vision</p>
                    <p className="mt-1.5 text-sm leading-6 text-slate-700">{cms.vision}</p>
                  </div>
                )}
              </div>
            )}
            {(data.institute?.registrationNumber || data.institute?.affiliation || data.institute?.head) && (
              <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 text-xs text-slate-700 sm:grid-cols-3">
                {data.institute?.registrationNumber && (
                  <div><dt className="font-semibold text-slate-500">Registration Number</dt><dd className="mt-0.5 font-bold text-[#0F1736]">{data.institute.registrationNumber}</dd></div>
                )}
                {data.institute?.affiliation && (
                  <div><dt className="font-semibold text-slate-500">Affiliation / Recognition</dt><dd className="mt-0.5 font-bold text-[#0F1736]">{data.institute.affiliation}</dd></div>
                )}
                {data.institute?.head && (
                  <div><dt className="font-semibold text-slate-500">{data.institute.head.designation || 'Head of Organization'}</dt><dd className="mt-0.5 font-bold text-[#0F1736]">{data.institute.head.name}</dd></div>
                )}
              </dl>
            )}
          </section>
        )}
      </div>

      {/* Gallery Lightbox Modal */}
      {lightboxIndex !== null && data.media.gallery[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Gallery image viewer"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-xs"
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
            className="max-h-[85vh] max-w-[90vw] rounded-xl object-contain shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}

      {directApplyTarget && (
        <Suspense fallback={null}>
          <PublicDirectApplyModal
            target={directApplyTarget}
            siteSlug={siteSlug}
            preview={preview}
            organizationName={name}
            organizationLogoUrl={data.media.logo ? mediaUrl(data.media.logo) : null}
            organizationTagline={rawTagline}
            organizationAddress={address}
            organizationRegCode={data.institute?.registrationNumber}
            brandingRemoved={brandingRemoved}
            paymentGateway={data.paymentGateway}
            studentLoginHref={candidateUrl(candidatePortal, { site: siteSlug })}
            onClose={() => setDirectApplyTarget(null)}
          />
        </Suspense>
      )}

      {/* Privacy Policy / Terms Modal */}
      {policyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={policyModal === 'privacy' ? 'Privacy Policy' : 'Terms and Conditions'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={() => setPolicyModal(null)}
        >
          <div className="max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h3 className="font-serif text-lg font-bold text-[#0F1736]">
                {policyModal === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions'}
              </h3>
              <button type="button" onClick={() => setPolicyModal(null)} aria-label="Close" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              {policyModal === 'privacy'
                ? `This official organisational portal for ${name} is hosted on ELTNOY. Candidate applications, admit cards, and results are processed securely through authenticated student sessions. For data inquiries, contact ${contactEmail || companyEmail}.`
                : `Information, notices, and schedules published on this website are maintained by ${name}. Applicants must verify eligibility criteria and official deadlines before submitting applications.`}
            </p>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setPolicyModal(null)} className="rounded-lg bg-[#0F1736] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E1B4B]">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dark Navy Institutional Footer — "Powered by ELTNOY Technology" visible by default, removed ONLY via DB ₹20,000 white-label */}
      <footer className="bg-[#0B122E] px-4 py-7 text-xs text-slate-300">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 lg:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-3 lg:justify-start">
            {data.media.logo ? (
              <img src={mediaUrl(data.media.logo)} alt={`${name} logo`} className="h-9 w-9 shrink-0 rounded-lg bg-white object-contain p-0.5" />
            ) : (
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 font-serif text-xs font-bold text-amber-300" aria-hidden="true">
                {initials(name)}
              </span>
            )}
            <span className="font-serif text-sm font-bold text-white">{name}</span>
            <span className="hidden h-5 w-px bg-slate-700 sm:inline-block" aria-hidden="true" />
            <div>
              <p className="text-slate-300">© {new Date().getFullYear()} {name}. All rights reserved.</p>
              {cms?.footerText && <p className="mt-0.5 text-[11px] text-slate-400">{cms.footerText}</p>}
            </div>
          </div>

          {!brandingRemoved && (
            <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/30 bg-[#1B1454]/80 px-3.5 py-1.5 text-xs font-semibold text-white">
              <Sparkles className="h-3.5 w-3.5 text-purple-300" aria-hidden="true" />
              <span>Powered by <strong>{companyName}</strong></span>
            </div>
          )}

          <div className="flex items-center gap-3 text-slate-300">
            <button type="button" onClick={() => setPolicyModal('privacy')} className="hover:text-white hover:underline">Privacy Policy</button>
            <span className="text-slate-600">|</span>
            <button type="button" onClick={() => setPolicyModal('terms')} className="hover:text-white hover:underline">Terms &amp; Conditions</button>
          </div>
        </div>
      </footer>
    </div>
  );
};

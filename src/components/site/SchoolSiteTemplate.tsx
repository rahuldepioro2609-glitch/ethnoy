// Distinct School Public Website Template (ET-001 / school) at eltnoy.com/i/<username>
// Warm Ivory, Heritage Forest Emerald, Academic Burgundy & Gold crest design — distinct from Academy & NGO.
// Shared ERP & LMS architecture for Academy & School; Live E-Class integration highlighted.
import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  GraduationCap,
  IdCard,
  Image as ImageIcon,
  Layers,
  Link2,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  Video,
  X,
} from 'lucide-react';
import { SECTION_LABEL, type SectionKey } from '../../utils/instituteWebsite';
import { dateText } from '../../utils/settingsView';
import { resolvePortalControls } from '../../utils/websiteBuilder';
import type { SiteData, SiteExam, SiteListing } from './InstituteSite';
import { PublicDirectApplyModal, type DirectApplyTarget } from './PublicDirectApplyModal';

interface LiveEclassCatalogEntry {
  instituteId: string;
  instituteName: string;
  orgTypeCode: string;
  monthlyFeeInr: number;
  yearlyFeeInr: number;
  batchTitle: string;
  location: string;
}

interface LiveEclassEnrollResult {
  enrollmentId?: string;
  studentName: string;
  plan: 'monthly' | 'yearly';
  amountInr: number;
  whatsappReceiptUrl?: string;
}

const enabled = (data: SiteData, key: SectionKey) => data.site.showSections[key] !== false;
const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'S';

function candidateUrl(base: string, params: Record<string, string | undefined>): string {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v && v.trim()) clean[k] = v.trim();
  }
  const sep = base.includes('?') ? '&' : '?';
  const query = new URLSearchParams(clean).toString();
  return query ? `${base}${sep}${query}` : base;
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

const DEFAULT_SCHOOL_WINGS = [
  {
    badge: 'Nursery – Class II',
    title: 'Foundational Wing',
    desc: 'Activity-based early learning, phonics, numeracy, storytelling, and joyful classroom mentorship.',
    accent: 'border-emerald-700/30 bg-emerald-50/60',
  },
  {
    badge: 'Class III – Class V',
    title: 'Preparatory Wing',
    desc: 'Strong conceptual grounding in Languages, Mathematics, Environmental Science, and Computer Literacy.',
    accent: 'border-amber-700/30 bg-amber-50/60',
  },
  {
    badge: 'Class VI – Class VIII',
    title: 'Middle School Wing',
    desc: 'Structured STEM labs, Olympiad prep, projects, and digital Live E-Class reinforcement.',
    accent: 'border-rose-900/25 bg-rose-50/50',
  },
  {
    badge: 'Class IX – Class XII',
    title: 'Senior Secondary Wing',
    desc: 'Board exam mastery across Science, Commerce & Humanities with regular assessments & career guidance.',
    accent: 'border-teal-800/30 bg-teal-50/60',
  },
];

export const SchoolSiteTemplate: React.FC<{
  data: SiteData;
  mediaUrl: (id: string) => string;
  candidatePortal: string;
  preview?: boolean;
}> = ({ data, mediaUrl, candidatePortal, preview = false }) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [directApplyTarget, setDirectApplyTarget] = useState<DirectApplyTarget | null>(null);

  // In-site Live E-Class Enrollment Modal state
  const [liveEclassOpen, setLiveEclassOpen] = useState(false);
  const [liveEclassLoading, setLiveEclassLoading] = useState(false);
  const [liveEclassEntry, setLiveEclassEntry] = useState<LiveEclassCatalogEntry | null>(null);
  const [eclassPlan, setEclassPlan] = useState<'monthly' | 'yearly'>('monthly');
  const [eclassName, setEclassName] = useState('');
  const [eclassRollNo, setEclassRollNo] = useState('');
  const [eclassMobile, setEclassMobile] = useState('');
  const [eclassSubmitting, setEclassSubmitting] = useState(false);
  const [eclassError, setEclassError] = useState<string | null>(null);
  const [eclassResult, setEclassResult] = useState<LiveEclassEnrollResult | null>(null);

  const cms = data.site.builderContent ?? null;
  const portalControls = resolvePortalControls(cms);
  const brandingRemoved = Boolean(data.site.brandingRemoved);
  const companyName = data.site.brandingCompany?.name || 'ELTNOY Technology';
  const siteSlug = data.site.username && data.site.username !== 'preview' ? data.site.username : undefined;

  const name = cms?.instituteName?.trim() || data.institute?.name || data.site.title || 'Public School';
  const tagline = cms?.tagline?.trim() || data.site.tagline || 'Nurturing Excellence, Character & Lifelong Learning';
  const aboutText = cms?.about?.trim() || data.site.about || '';
  const contactEmail = cms?.contactEmail?.trim() || data.institute?.email || '';
  const contactPhone = cms?.contactPhone?.trim() || data.institute?.phone || '';
  const affiliation = data.institute?.affiliation || 'Recognized Senior Secondary School';
  const regNo = data.institute?.registrationNumber || '';
  const address =
    cms?.address?.trim() ||
    [data.institute?.address, data.institute?.district, data.institute?.state, data.institute?.pinCode]
      .filter(Boolean)
      .join(', ');

  const socialMap = data.site.socialLinks || {};
  const waDigits = contactPhone.replace(/[^0-9]/g, '');
  const waHref =
    socialMap.whatsapp ||
    (waDigits
      ? `https://api.whatsapp.com/send?phone=${waDigits.startsWith('91') ? waDigits : `91${waDigits.replace(/^0+/, '')}`}`
      : '');

  const defaultEclassEntry: LiveEclassCatalogEntry = {
    instituteId: siteSlug || 'school-live',
    instituteName: name,
    orgTypeCode: 'ET-001',
    monthlyFeeInr: 999,
    yearlyFeeInr: 9999,
    batchTitle: `${name} Live E-Class (Nursery – Class XII)`,
    location: address || 'Online Live Classroom',
  };

  const openLiveEclassModal = async () => {
    setMobileNavOpen(false);
    setEclassError(null);
    setEclassResult(null);
    setLiveEclassOpen(true);
    if (liveEclassEntry) return;
    setLiveEclassLoading(true);
    try {
      const res = await fetch('/api/public/live-eclass/catalog');
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        const list: LiveEclassCatalogEntry[] = Array.isArray(json?.institutes) ? json.institutes : [];
        const matched =
          list.find((inst) => inst.instituteName?.toLowerCase() === name.toLowerCase()) ||
          list.find((inst) => inst.orgTypeCode === 'ET-001') ||
          defaultEclassEntry;
        setLiveEclassEntry(matched);
      } else {
        setLiveEclassEntry(defaultEclassEntry);
      }
    } catch {
      setLiveEclassEntry(defaultEclassEntry);
    } finally {
      setLiveEclassLoading(false);
    }
  };

  const submitLiveEclass = async (event: React.FormEvent) => {
    event.preventDefault();
    const activeEntry = liveEclassEntry || defaultEclassEntry;
    if (!eclassName.trim() || !eclassRollNo.trim() || !eclassMobile.trim()) {
      setEclassError('Please fill Student Name, Roll No. / OTR ID, and Mobile Number.');
      return;
    }
    setEclassSubmitting(true);
    setEclassError(null);
    try {
      const res = await fetch('/api/public/live-eclass/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instituteId: activeEntry.instituteId,
          studentName: eclassName.trim(),
          rollNo: eclassRollNo.trim(),
          mobile: eclassMobile.trim(),
          plan: eclassPlan,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEclassError(json?.error || 'Could not complete enrollment. Please try again.');
        return;
      }
      const amountInr = eclassPlan === 'yearly' ? activeEntry.yearlyFeeInr : activeEntry.monthlyFeeInr;
      setEclassResult({
        enrollmentId: json?.enrollment?.id || json?.enrollment?.enrollmentId,
        studentName: eclassName.trim(),
        plan: eclassPlan,
        amountInr,
        whatsappReceiptUrl: json?.whatsappReceiptUrl,
      });
    } catch {
      setEclassError('Network error while submitting enrollment. Please try again.');
    } finally {
      setEclassSubmitting(false);
    }
  };

  const examsFor = (section: string) => data.examinations.filter((e) => e.section === section);
  const openExams = data.examinations.filter((e) => e.status === 'registration_open');
  const applyTargetProps = preview ? { target: '_blank', rel: 'noopener noreferrer' } : {};

  const admitCardHref = candidateUrl(candidatePortal, { service: 'admit-card', site: siteSlug });
  const checkResultHref = candidateUrl(candidatePortal, { service: 'results', site: siteSlug });
  const studentPortalHref = siteSlug
    ? `/portal/${encodeURIComponent(siteSlug)}?template=school`
    : '/portal?template=school';

  const heroImageSrc = data.media.banner ? mediaUrl(data.media.banner) : '/assets/eltnoy-hero-campus.jpg';

  useEffect(() => {
    if (lightboxIndex === null && !liveEclassOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
        setLiveEclassOpen(false);
      } else if (lightboxIndex !== null && e.key === 'ArrowRight') {
        setLightboxIndex((i) => (i === null ? null : (i + 1) % data.media.gallery.length));
      } else if (lightboxIndex !== null && e.key === 'ArrowLeft') {
        setLightboxIndex((i) => (i === null ? null : (i - 1 + data.media.gallery.length) % data.media.gallery.length));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, liveEclassOpen, data.media.gallery.length]);

  const go = (id: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    setMobileNavOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const navItems: Array<[string, string]> = [
    ['Home', 'school-top'],
    ['Academic Wings', 'school-wings'],
    ['Live E-Class', 'school-eclass'],
    ['Admissions', 'school-admissions'],
    ['Notices', 'school-notices'],
    ['Gallery', 'school-gallery'],
    ['Contact', 'school-contact'],
  ];

  const renderExamList = (items: SiteExam[]) => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {items.map((exam) => {
        const closedByPortal = exam.section === 'scholarships' && !portalControls.forms.scholarship;
        const isClosed = exam.status === 'closed' || closedByPortal;
        return (
          <div
            key={exam.id}
            className="rounded-2xl border border-[#D9CEB8] bg-white p-5 shadow-xs flex flex-col justify-between hover:border-[#8B1E3F]/50 transition"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#8B1E3F]">
                    {exam.code} · {exam.category}
                  </p>
                  <h3 className="font-serif text-lg font-bold text-[#0F3D2E] mt-1">{exam.title}</h3>
                </div>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                    !isClosed && exam.status === 'registration_open'
                      ? 'bg-emerald-100 text-emerald-800'
                      : isClosed
                        ? 'bg-slate-100 text-slate-500'
                        : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {isClosed ? 'Closed' : exam.status === 'registration_open' ? 'Open' : 'Upcoming'}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[#FAF8F3] border border-[#EAE2D3] p-3 text-xs">
                <div>
                  <dt className="text-slate-500">Application Window</dt>
                  <dd className="font-bold text-[#0F3D2E]">
                    {dateText(exam.applicationOpens)} – {dateText(exam.applicationCloses)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Exam / Interaction</dt>
                  <dd className="font-bold text-[#0F3D2E]">{dateText(exam.examDate)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Registration Fee</dt>
                  <dd className="font-bold text-[#0F3D2E]">
                    {exam.feeRupees ? `₹${exam.feeRupees.toLocaleString('en-IN')}` : 'No Fee'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Mode</dt>
                  <dd className="font-bold capitalize text-[#0F3D2E]">{exam.mode}</dd>
                </div>
              </dl>
              {closedByPortal && (
                <p className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
                  {portalControls.closedNotice}
                </p>
              )}
            </div>
            <div className="mt-4 pt-3 border-t border-[#EFE8DA] flex items-center justify-between">
              {!isClosed ? (
                <button
                  type="button"
                  onClick={() =>
                    setDirectApplyTarget({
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
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B1E3F] hover:bg-[#701631] px-4 py-2 text-xs font-bold text-white transition"
                >
                  Apply Now <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="text-xs font-semibold text-slate-400">Applications Closed</span>
              )}
              {contactPhone && (
                <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="text-xs font-bold text-[#0F3D2E] hover:underline">
                  Admission Desk
                </a>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderListings = (items: SiteListing[]) =>
    items.length ? (
      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item) => {
          const isJob = item.type === 'teacher_recruitment';
          const closedByPortal = isJob ? !portalControls.forms.job : !portalControls.forms.scholarship;
          return (
            <div key={item.id} className="rounded-2xl border border-[#D9CEB8] bg-white p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-serif text-base font-bold text-[#0F3D2E]">{item.title}</h3>
                  {closedByPortal && (
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
                      Closed
                    </span>
                  )}
                </div>
                {item.description && <p className="mt-1.5 text-sm text-slate-600">{item.description}</p>}
                {item.eligibility && (
                  <p className="mt-2 text-xs text-slate-600">
                    <strong className="text-[#0F3D2E]">Eligibility:</strong> {item.eligibility}
                  </p>
                )}
                {item.deadline && (
                  <p className="mt-1 text-xs text-slate-600">
                    <strong className="text-[#0F3D2E]">Last Date:</strong> {dateText(item.deadline)}
                  </p>
                )}
                {closedByPortal && (
                  <p className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
                    {portalControls.closedNotice}
                  </p>
                )}
              </div>
              <div className="mt-4">
                {closedByPortal ? (
                  <span className="inline-flex items-center rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-400">
                    Applications Closed
                  </span>
                ) : item.applyUrl ? (
                  <a
                    href={item.applyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D2E] px-4 py-2 text-xs font-bold text-white hover:bg-[#0A2B20]"
                  >
                    Apply Online <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setDirectApplyTarget({
                        kind: 'program',
                        programType: isJob ? 'job' : 'scholarship',
                        title: item.title,
                        formId: item.id,
                        deadline: item.deadline ? dateText(item.deadline) : undefined,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D2E] px-4 py-2 text-xs font-bold text-white hover:bg-[#0A2B20]"
                  >
                    Apply Online <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    ) : null;

  return (
    <div id="school-top" className="min-h-screen bg-[#FAF8F3] text-slate-900 antialiased">
      {preview && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-amber-950">
          Live Preview (Dedicated School Front Web Page Design) —{' '}
          {brandingRemoved
            ? 'Custom Branding active (ELTNOY watermark removed).'
            : 'Default ELTNOY Technology branding active.'}
        </div>
      )}

      {/* Heritage Forest Emerald Top Utility Bar */}
      <div className="bg-[#0F3D2E] text-amber-50/90 px-4 py-2 text-xs border-b border-[#C89B3C]/40">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-bold text-[#F3D287]">{affiliation}</span>
            {regNo && (
              <>
                <span className="text-emerald-700">|</span>
                <span>School Code / Reg.: <strong>{regNo}</strong></span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {contactPhone && (
              <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="inline-flex items-center gap-1.5 hover:text-white">
                <Phone className="w-3.5 h-3.5 text-[#F3D287]" /> {contactPhone}
              </a>
            )}
            {contactEmail && (
              <a href={`mailto:${contactEmail}`} className="inline-flex items-center gap-1.5 hover:text-white">
                <Mail className="w-3.5 h-3.5 text-[#F3D287]" /> {contactEmail}
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Warm Ivory Sticky Academic Header */}
      <header className="sticky top-0 z-30 bg-[#FAF8F3]/95 backdrop-blur border-b-2 border-[#C89B3C]/50 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <a href="#school-top" onClick={go('school-top')} className="flex items-center gap-3 min-w-0">
            {data.media.logo ? (
              <img
                src={mediaUrl(data.media.logo)}
                alt={`${name} crest`}
                className="h-12 w-12 rounded-full border-2 border-[#C89B3C] bg-white object-contain p-1 shadow-xs shrink-0"
              />
            ) : (
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#0F3D2E] border-2 border-[#C89B3C] font-serif text-lg font-black text-[#F3D287]">
                {initials(name)}
              </span>
            )}
            <div className="min-w-0">
              <p className="font-serif text-base sm:text-xl font-black text-[#0F3D2E] truncate leading-tight">
                {name}
              </p>
              <p className="text-[11px] font-semibold text-[#8B1E3F] truncate">{tagline}</p>
            </div>
          </a>

          <nav aria-label="School navigation" className="hidden lg:flex items-center gap-5">
            {navItems.map(([label, id], idx) => (
              <a
                key={id}
                href={`#${id}`}
                onClick={go(id)}
                className={
                  idx === 0
                    ? 'text-xs font-extrabold uppercase tracking-wider text-[#8B1E3F] border-b-2 border-[#8B1E3F] pb-1'
                    : 'text-xs font-bold uppercase tracking-wider text-[#0F3D2E] hover:text-[#8B1E3F] pb-1 transition'
                }
              >
                {label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => setDirectApplyTarget({ kind: 'otr', title: `${name} — Admission Enquiry` })}
              className="rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition"
            >
              Admissions Open
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            className="lg:hidden p-2 rounded-xl border border-[#D9CEB8] text-[#0F3D2E]"
            aria-label="Toggle school menu"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileNavOpen && (
          <nav className="lg:hidden border-t border-[#E5DAC6] bg-white px-4 py-3 flex flex-wrap gap-2">
            {navItems.map(([label, id]) => (
              <a
                key={id}
                href={`#${id}`}
                onClick={go(id)}
                className="rounded-full border border-[#D9CEB8] px-3 py-1.5 text-xs font-bold text-[#0F3D2E]"
              >
                {label}
              </a>
            ))}
          </nav>
        )}
      </header>

      {/* Heritage Split School Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0F3D2E] via-[#144B39] to-[#1D2B24] text-white">
        <div className="max-w-7xl mx-auto px-4 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#C89B3C]/60 bg-[#C89B3C]/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-[#F3D287]">
              <Award className="w-3.5 h-3.5" /> Holistic K–12 School Campus
            </span>
            <h1 className="font-serif text-3xl sm:text-5xl font-black leading-[1.12] tracking-tight">
              {name}
            </h1>
            <p className="text-sm sm:text-base text-emerald-100/90 leading-relaxed max-w-xl">
              {aboutText
                ? aboutText.length > 180
                  ? `${aboutText.slice(0, 177).trim()}…`
                  : aboutText
                : `${name} blends strong academic foundations, values, sports, and smart digital classrooms to prepare confident future leaders.`}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDirectApplyTarget({ kind: 'otr', title: `${name} — Online Admission` })}
                className="inline-flex items-center gap-2 rounded-full bg-[#C89B3C] hover:bg-[#B6882B] text-[#0F291F] px-6 py-3 text-sm font-black shadow-md transition"
              >
                Apply for Admission <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={openLiveEclassModal}
                className="inline-flex items-center gap-2 rounded-full bg-[#8B1E3F] hover:bg-[#701631] text-white px-5 py-3 text-sm font-bold shadow-md transition"
              >
                <Video className="w-4 h-4" /> Live E-Class
              </button>
              <a
                href={studentPortalHref}
                {...applyTargetProps}
                className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-white/10 hover:bg-white/20 text-white px-5 py-3 text-sm font-bold transition"
              >
                Student Portal
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-3xl overflow-hidden border-4 border-[#C89B3C]/70 shadow-2xl">
              <img
                src={heroImageSrc}
                alt={`${name} campus`}
                className="aspect-[16/10] w-full object-cover"
              />
              <div className="absolute bottom-3 left-3 right-3 rounded-2xl bg-[#0F3D2E]/90 backdrop-blur-xs border border-[#C89B3C]/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-serif font-bold text-[#F3D287]">Academic Session Admissions</p>
                  <p className="text-emerald-100 text-[11px]">Nursery to Class XII • Smart Classrooms &amp; Live E-Class</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#C89B3C] text-[#0F291F] font-black text-[11px]">
                  {openExams.length > 0 ? `${openExams.length} Open` : 'Enquire Now'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Student & Parent Strip */}
      <div className="max-w-7xl mx-auto px-4 -mt-6 relative z-10">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              title: 'Online Admission',
              sub: 'Register for new session',
              icon: GraduationCap,
              onClick: () => setDirectApplyTarget({ kind: 'otr', title: `${name} — Online Admission` }),
            },
            {
              title: 'Live E-Class',
              sub: 'Monthly / Yearly School E-Class',
              icon: Video,
              onClick: openLiveEclassModal,
            },
            {
              title: 'Admit Card',
              sub: 'Download exam hall ticket',
              icon: IdCard,
              href: admitCardHref,
              external: true,
            },
            {
              title: 'Exam Results',
              sub: 'Check report card & marks',
              icon: Trophy,
              href: checkResultHref,
              external: true,
            },
          ].map((item) => {
            const Icon = item.icon;
            const cls =
              'rounded-2xl border border-[#DFD4BE] bg-white hover:border-[#8B1E3F] p-4 shadow-md flex items-center gap-3.5 text-left transition group';
            const inner = (
              <>
                <span className="w-11 h-11 rounded-xl bg-[#FAF4E8] border border-[#E5D5B4] text-[#8B1E3F] group-hover:bg-[#8B1E3F] group-hover:text-white flex items-center justify-center shrink-0 transition">
                  <Icon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-serif text-sm font-bold text-[#0F3D2E] truncate">{item.title}</p>
                  <p className="text-[11px] text-slate-500 truncate">{item.sub}</p>
                </div>
              </>
            );
            return item.href ? (
              <a key={item.title} href={item.href} {...(item.external ? applyTargetProps : {})} className={cls}>
                {inner}
              </a>
            ) : (
              <button key={item.title} type="button" onClick={item.onClick} className={cls}>
                {inner}
              </button>
            );
          })}
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 py-12 space-y-12">
        {/* School Campus Highlights Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: BookOpen,
              title: 'Nursery – Class XII',
              subtitle: 'Foundational, Preparatory, Middle & Senior Secondary wings',
              accent: 'bg-[#0F3D2E]/10 text-[#0F3D2E] border-[#0F3D2E]/20',
            },
            {
              icon: Users,
              title: 'NEP-Aligned Curriculum',
              subtitle: 'Activity-based learning, labs, sports & board mentorship',
              accent: 'bg-[#8B1E3F]/10 text-[#8B1E3F] border-[#8B1E3F]/20',
            },
            {
              icon: Video,
              title: 'Live E-Class + LMS',
              subtitle: 'Interactive live classes, PDF notes & recorded LMS replays',
              accent: 'bg-[#C89B3C]/15 text-[#7A5912] border-[#C89B3C]/30',
            },
            {
              icon: ShieldCheck,
              title: '100% Digital School ERP',
              subtitle: 'Online admissions, attendance, fee receipts & parent circulars',
              accent: 'bg-[#0F3D2E]/10 text-[#0F3D2E] border-[#0F3D2E]/20',
            },
          ].map((item) => {
            const IconComp = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl bg-white border border-[#E5DEC9] p-5 shadow-sm hover:shadow-md transition-shadow flex items-start gap-3.5"
              >
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${item.accent}`}>
                  <IconComp className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#0F3D2E]">{item.title}</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.subtitle}</p>
                </div>
              </div>
            );
          })}
        </section>

        {/* Academic Wings (Nursery – XII) */}
        <section id="school-wings" className="scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#8B1E3F]">Academic Structure</p>
              <h2 className="font-serif text-2xl sm:text-3xl font-black text-[#0F3D2E] mt-1">
                School Wings (Nursery to Class XII)
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F3D2E] bg-[#EFE8DA] px-3.5 py-1.5 rounded-full">
              <Layers className="w-3.5 h-3.5 text-[#8B1E3F]" /> NEP-Aligned Curriculum
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {DEFAULT_SCHOOL_WINGS.map((wing) => (
              <article
                key={wing.title}
                className={`rounded-2xl border-2 p-5 shadow-xs ${wing.accent}`}
              >
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-white border border-[#D9CEB8] text-[10px] font-black uppercase tracking-wider text-[#8B1E3F]">
                  {wing.badge}
                </span>
                <h3 className="font-serif text-lg font-bold text-[#0F3D2E] mt-3">{wing.title}</h3>
                <p className="text-xs text-slate-700 leading-relaxed mt-2">{wing.desc}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Live E-Class Banner for School Students */}
        <section
          id="school-eclass"
          className="scroll-mt-24 rounded-3xl bg-gradient-to-r from-[#8B1E3F] via-[#6F1733] to-[#0F3D2E] text-white p-6 sm:p-8 shadow-xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
        >
          <div className="lg:col-span-8 space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-[#F3D287] text-[11px] font-black uppercase tracking-wider">
              <Video className="w-3.5 h-3.5" /> Interactive School Live E-Class
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl font-black">
              Attend Daily Live Classes &amp; Recorded Revisions Online
            </h2>
            <p className="text-xs sm:text-sm text-rose-100/90 max-w-2xl leading-relaxed">
              Students can enroll in {name}&rsquo;s Live E-Class with flexible <strong>Monthly</strong> or <strong>One-Time Yearly</strong> school fees.{!brandingRemoved && <> Powered by {companyName}&rsquo;s shared School ERP &amp; LMS platform.</>}
            </p>
          </div>
          <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-3">
            <button
              type="button"
              onClick={openLiveEclassModal}
              className="inline-flex items-center gap-2 rounded-full bg-[#C89B3C] hover:bg-[#B6882B] text-[#0F291F] px-6 py-3 text-sm font-black shadow-md transition"
            >
              Enroll in Live E-Class <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* Principal's Desk & School Profile + Notice Board */}
        <section id="school-notices" className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-3xl border border-[#DFD4BE] bg-white p-6 sm:p-8 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="h-6 w-1.5 rounded-full bg-[#8B1E3F]" />
              <h2 className="font-serif text-2xl font-black text-[#0F3D2E]">
                {data.institute?.head ? `From the ${data.institute.head.designation || "Principal's"} Desk` : `About ${name}`}
              </h2>
            </div>
            <p className="text-sm text-slate-700 leading-7 whitespace-pre-wrap">
              {aboutText ||
                `${name} is dedicated to nurturing curious minds with strong academic discipline, ethical values, sports, and modern digital learning.`}
            </p>
            {(cms?.mission || cms?.vision) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {cms.mission && (
                  <div className="rounded-2xl bg-[#FAF8F3] border border-[#E6DCC8] p-4">
                    <p className="text-[11px] font-black uppercase tracking-wider text-[#8B1E3F]">Our Mission</p>
                    <p className="text-xs text-slate-700 leading-relaxed mt-1">{cms.mission}</p>
                  </div>
                )}
                {cms.vision && (
                  <div className="rounded-2xl bg-[#FAF8F3] border border-[#E6DCC8] p-4">
                    <p className="text-[11px] font-black uppercase tracking-wider text-[#0F3D2E]">Our Vision</p>
                    <p className="text-xs text-slate-700 leading-relaxed mt-1">{cms.vision}</p>
                  </div>
                )}
              </div>
            )}
            {data.institute?.head && (
              <div className="pt-3 border-t border-[#EFE8DA] flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-[#0F3D2E] text-[#F3D287] font-serif font-black flex items-center justify-center">
                  {initials(data.institute.head.name)}
                </span>
                <div>
                  <p className="font-serif text-sm font-bold text-[#0F3D2E]">{data.institute.head.name}</p>
                  <p className="text-xs text-[#8B1E3F] font-semibold">
                    {data.institute.head.designation || 'Principal'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Official School Notice Board */}
          <div className="lg:col-span-5 rounded-3xl border border-[#DFD4BE] bg-white overflow-hidden shadow-xs flex flex-col">
            <div className="bg-[#0F3D2E] text-white px-5 py-4 flex items-center justify-between">
              <h2 className="font-serif text-lg font-bold flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#F3D287]" /> School Notice Board
              </h2>
              <Bell className="w-4 h-4 text-[#F3D287]" />
            </div>
            <div className="p-5 flex-1">
              {data.notices.length > 0 ? (
                <ul className="divide-y divide-[#EFE8DA]">
                  {data.notices.slice(0, 6).map((n) => {
                    const badge = noticeDateBadge(n.publishedAt);
                    return (
                      <li key={n.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                        <div className="w-11 h-11 rounded-xl bg-[#FAF4E8] border border-[#E5D5B4] text-[#8B1E3F] flex flex-col items-center justify-center shrink-0 leading-none">
                          <span className="text-sm font-black">{badge.day}</span>
                          <span className="text-[9px] font-bold uppercase mt-0.5">{badge.month}</span>
                        </div>
                        <div className="min-w-0">
                          <p className="font-serif text-sm font-bold text-[#0F3D2E]">{n.title}</p>
                          {n.body && <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">{n.body}</p>}
                          {n.linkUrl && (
                            <a
                              href={n.linkUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8B1E3F] hover:underline mt-1"
                            >
                              View Circular <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="rounded-2xl border border-dashed border-[#DFD4BE] bg-[#FAF8F3] p-5 text-xs text-slate-500 text-center">
                  Official school circulars, holiday notices, and exam timetables will appear here.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Admissions, Examinations & Scholarships */}
        <section id="school-admissions" className="scroll-mt-24 space-y-8">
          {enabled(data, 'admissions') && examsFor('admissions').length > 0 && (
            <div>
              <h2 className="font-serif text-2xl font-black text-[#0F3D2E] mb-4">{SECTION_LABEL.admissions}</h2>
              {renderExamList(examsFor('admissions'))}
            </div>
          )}
          {enabled(data, 'examinations') && (examsFor('examinations').length > 0 || data.listings.length > 0) && (
            <div>
              <h2 className="font-serif text-2xl font-black text-[#0F3D2E] mb-4">{SECTION_LABEL.examinations}</h2>
              {examsFor('examinations').length > 0 && renderExamList(examsFor('examinations'))}
              {renderListings(data.listings)}
            </div>
          )}
          {enabled(data, 'scholarships') && examsFor('scholarships').length > 0 && (
            <div>
              <h2 className="font-serif text-2xl font-black text-[#0F3D2E] mb-4">{SECTION_LABEL.scholarships}</h2>
              {renderExamList(examsFor('scholarships'))}
            </div>
          )}
        </section>

        {/* Campus Facilities (CMS) */}
        {cms && Array.isArray(cms.facilities) && cms.facilities.length > 0 && (
          <section>
            <h2 className="font-serif text-2xl font-black text-[#0F3D2E] mb-4">Campus Facilities</h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {cms.facilities.map((fac, idx) => (
                <li
                  key={`${fac}-${idx}`}
                  className="rounded-xl border border-[#DFD4BE] bg-white px-4 py-3 text-sm font-bold text-[#0F3D2E] flex items-center gap-2.5"
                >
                  <ShieldCheck className="w-4 h-4 text-[#8B1E3F] shrink-0" />
                  <span>{fac}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Campus Gallery */}
        {enabled(data, 'gallery') && (
          <section id="school-gallery" className="scroll-mt-24">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-serif text-2xl font-black text-[#0F3D2E]">Campus Life &amp; Gallery</h2>
              {data.media.gallery.length > 0 && (
                <button
                  type="button"
                  onClick={() => setLightboxIndex(0)}
                  className="text-xs font-extrabold text-[#8B1E3F] hover:underline"
                >
                  View All ({data.media.gallery.length})
                </button>
              )}
            </div>
            {data.media.gallery.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {data.media.gallery.slice(0, 8).map((id, idx) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="group overflow-hidden rounded-2xl border-2 border-[#E5DAC6] bg-white"
                  >
                    <img
                      src={mediaUrl(id)}
                      alt={`${name} campus ${idx + 1}`}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover group-hover:scale-105 transition duration-200"
                    />
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#D9CEB8] bg-white p-8 text-center text-xs text-slate-500">
                <ImageIcon className="w-6 h-6 mx-auto text-slate-400 mb-2" />
                School campus photos uploaded in Website Builder will appear here.
              </div>
            )}
          </section>
        )}

        {/* Important Links */}
        {data.site.importantLinks.length > 0 && (
          <section>
            <h2 className="font-serif text-2xl font-black text-[#0F3D2E] mb-4">Important School Links</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {data.site.importantLinks.map((l) => (
                <a
                  key={l.url}
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-xl border border-[#DFD4BE] bg-white px-4 py-3 text-sm font-bold text-[#0F3D2E] hover:border-[#8B1E3F]"
                >
                  <span className="flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[#8B1E3F]" /> {l.label}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#8B1E3F]" />
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Contact & Campus Desk */}
        <section id="school-contact" className="scroll-mt-24 rounded-3xl border border-[#DFD4BE] bg-white p-6 sm:p-8 shadow-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#8B1E3F]">Campus Address</p>
              <p className="text-sm text-slate-700 flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#0F3D2E] shrink-0 mt-0.5" />
                <span>{address || 'Campus address updated via Organisation Dashboard.'}</span>
              </p>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#8B1E3F]">School Office</p>
              {contactPhone && (
                <p className="text-sm font-bold text-[#0F3D2E] flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#8B1E3F]" /> {contactPhone}
                </p>
              )}
              {contactEmail && (
                <p className="text-sm font-bold text-[#0F3D2E] flex items-center gap-2 break-all">
                  <Mail className="w-4 h-4 text-[#8B1E3F]" /> {contactEmail}
                </p>
              )}
              {data.institute?.website && (
                <a
                  href={data.institute.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-[#8B1E3F] inline-flex items-center gap-1 hover:underline"
                >
                  <Globe className="w-3.5 h-3.5" /> {data.institute.website}
                </a>
              )}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#8B1E3F]">Quick Actions</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setDirectApplyTarget({ kind: 'otr', title: `${name} — Admission Form` })}
                  className="rounded-xl bg-[#0F3D2E] hover:bg-[#0A2B20] px-4 py-2 text-xs font-bold text-white"
                >
                  Admission Enquiry
                </button>
                <button
                  type="button"
                  onClick={openLiveEclassModal}
                  className="rounded-xl bg-[#8B1E3F] hover:bg-[#6E1631] px-4 py-2 text-xs font-bold text-white"
                >
                  Live E-Class
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Gallery Lightbox */}
      {lightboxIndex !== null && data.media.gallery[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
            aria-label="Close gallery"
          >
            <X className="w-5 h-5" />
          </button>
          {data.media.gallery.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex - 1 + data.media.gallery.length) % data.media.gallery.length);
                }}
                className="absolute left-4 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
                aria-label="Previous"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex + 1) % data.media.gallery.length);
                }}
                className="absolute right-4 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
                aria-label="Next"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}
          <img
            src={mediaUrl(data.media.gallery[lightboxIndex])}
            alt={`${name} gallery ${lightboxIndex + 1}`}
            className="max-h-[85vh] max-w-[90vw] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* In-Site Live E-Class Enrollment Modal */}
      {liveEclassOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => setLiveEclassOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border-2 border-[#C89B3C]/60 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#EFE8DA] pb-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F]/10 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-[#8B1E3F]">
                  <Video className="w-3.5 h-3.5" /> In-Site Live E-Class
                </span>
                <h3 className="mt-1.5 font-serif text-xl font-black text-[#0F3D2E]">
                  {(liveEclassEntry || defaultEclassEntry).batchTitle}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Enroll directly on {name}&rsquo;s official website — instant receipt &amp; WhatsApp confirmation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLiveEclassOpen(false)}
                className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Close Live E-Class modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {liveEclassLoading ? (
              <div className="py-10 text-center text-xs font-bold text-[#0F3D2E]">
                Loading Live E-Class fee plans...
              </div>
            ) : eclassResult ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
                  <div className="flex items-center gap-2 text-sm font-black text-emerald-800">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" /> Live E-Class Enrollment Confirmed
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-emerald-700">Student</dt>
                      <dd className="font-bold">{eclassResult.studentName}</dd>
                    </div>
                    <div>
                      <dt className="text-emerald-700">Plan</dt>
                      <dd className="font-bold capitalize">{eclassResult.plan}</dd>
                    </div>
                    <div>
                      <dt className="text-emerald-700">Fee Amount</dt>
                      <dd className="font-bold">₹{eclassResult.amountInr.toLocaleString('en-IN')}</dd>
                    </div>
                    {eclassResult.enrollmentId && (
                      <div>
                        <dt className="text-emerald-700">Enrollment ID</dt>
                        <dd className="font-bold">{eclassResult.enrollmentId}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {eclassResult.whatsappReceiptUrl && (
                    <a
                      href={eclassResult.whatsappReceiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] px-4 py-2.5 text-xs font-black text-white shadow-xs transition"
                    >
                      <MessageCircle className="w-4 h-4" /> WhatsApp Receipt
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setLiveEclassOpen(false)}
                    className="rounded-xl bg-[#0F3D2E] hover:bg-[#0A2B20] px-4 py-2.5 text-xs font-bold text-white"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={submitLiveEclass} className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  {([
                    ['monthly', 'Monthly Plan', (liveEclassEntry || defaultEclassEntry).monthlyFeeInr, 'per month'],
                    ['yearly', 'One-Time Yearly', (liveEclassEntry || defaultEclassEntry).yearlyFeeInr, 'full academic year'],
                  ] as const).map(([planKey, label, fee, sub]) => (
                    <button
                      key={planKey}
                      type="button"
                      onClick={() => setEclassPlan(planKey)}
                      className={`rounded-2xl border-2 p-3.5 text-left transition ${
                        eclassPlan === planKey
                          ? 'border-[#8B1E3F] bg-[#FAF4E8]'
                          : 'border-[#E5DAC6] bg-white hover:border-[#C89B3C]'
                      }`}
                    >
                      <p className="text-[11px] font-black uppercase tracking-wider text-[#8B1E3F]">{label}</p>
                      <p className="mt-1 font-serif text-xl font-black text-[#0F3D2E]">
                        ₹{fee.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-slate-500">{sub}</p>
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  <label className="block text-xs font-bold text-[#0F3D2E]">
                    Student Full Name
                    <input
                      type="text"
                      required
                      value={eclassName}
                      onChange={(e) => setEclassName(e.target.value)}
                      placeholder="Enter student name"
                      className="mt-1 w-full rounded-xl border border-[#D9CEB8] bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F3D2E] focus:outline-none"
                    />
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block text-xs font-bold text-[#0F3D2E]">
                      Roll No. / OTR ID
                      <input
                        type="text"
                        required
                        value={eclassRollNo}
                        onChange={(e) => setEclassRollNo(e.target.value)}
                        placeholder="e.g. SCH-2026-01"
                        className="mt-1 w-full rounded-xl border border-[#D9CEB8] bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F3D2E] focus:outline-none"
                      />
                    </label>
                    <label className="block text-xs font-bold text-[#0F3D2E]">
                      Mobile Number
                      <input
                        type="tel"
                        required
                        value={eclassMobile}
                        onChange={(e) => setEclassMobile(e.target.value)}
                        placeholder="10-digit mobile"
                        className="mt-1 w-full rounded-xl border border-[#D9CEB8] bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F3D2E] focus:outline-none"
                      />
                    </label>
                  </div>
                </div>

                {eclassError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                    {eclassError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={eclassSubmitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#8B1E3F] hover:bg-[#6E1631] disabled:opacity-60 px-5 py-3 text-sm font-black text-white shadow-md transition"
                >
                  {eclassSubmitting ? 'Enrolling...' : 'Confirm Live E-Class Enrollment'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <PublicDirectApplyModal
        target={directApplyTarget}
        siteSlug={siteSlug}
        preview={preview}
        organizationName={name}
        organizationLogoUrl={data.media.logo ? mediaUrl(data.media.logo) : null}
        organizationTagline={tagline}
        organizationAddress={address}
        organizationRegCode={regNo}
        brandingRemoved={brandingRemoved}
        paymentGateway={data.paymentGateway}
        studentLoginHref={studentPortalHref}
        onClose={() => setDirectApplyTarget(null)}
      />

      {/* Heritage Footer with Social Media Icons */}
      <footer className="bg-[#0F3D2E] text-emerald-100 px-4 py-8 text-xs border-t-4 border-[#C89B3C]">
        <div className="max-w-7xl mx-auto flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="font-serif text-sm font-black text-[#F3D287]">{name}</span>
              <span className="text-emerald-700">|</span>
              <span>© {new Date().getFullYear()} All rights reserved.</span>
            </div>

            {/* Footer Social Media Links with Icons */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {([
                ['facebook', 'Facebook', socialMap.facebook, 'bg-[#1877F2]'],
                ['instagram', 'Instagram', socialMap.instagram, 'bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]'],
                ['youtube', 'YouTube', socialMap.youtube, 'bg-[#FF0000]'],
                ['twitter', 'X / Twitter', socialMap.twitter || socialMap.x, 'bg-slate-900'],
                ['telegram', 'Telegram', socialMap.telegram, 'bg-[#229ED9]'],
                ['whatsapp', 'WhatsApp', waHref, 'bg-[#25D366]'],
              ] as const)
                .filter(([, , href]) => Boolean(href))
                .map(([key, label, href, bg]) => (
                  <a
                    key={key}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition hover:brightness-110 ${bg}`}
                  >
                    {key === 'whatsapp' ? <MessageCircle className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                    <span>{label}</span>
                  </a>
                ))}
            </div>

            {!brandingRemoved && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C89B3C]/40 bg-white/10 px-3.5 py-1.5 font-semibold text-white">
                <Sparkles className="w-3.5 h-3.5 text-[#F3D287]" />
                <span>
                  Powered by <strong>{companyName}</strong>
                </span>
              </div>
            )}
          </div>
        </div>
      </footer>

      {/* Fixed Bottom-Left WhatsApp Floating Button */}
      {waHref && (
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp"
          title="Chat on WhatsApp"
          className="fixed bottom-5 left-4 z-40 inline-flex items-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] px-4 py-2.5 text-xs font-black text-white shadow-xl ring-2 ring-white/80 transition hover:scale-105"
        >
          <MessageCircle className="w-4 h-4" />
          <span className="hidden sm:inline">WhatsApp</span>
        </a>
      )}

      {/* Fixed Bottom-Right Scroll Up / Scroll Down Buttons */}
      <div className="fixed bottom-5 right-4 z-40 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll to top"
          title="Scroll to top"
          className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#C89B3C] bg-[#0F3D2E] text-[#F3D287] shadow-lg transition hover:scale-105 hover:bg-[#14523E]"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })}
          aria-label="Scroll to bottom"
          title="Scroll to bottom"
          className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#C89B3C] bg-[#8B1E3F] text-white shadow-lg transition hover:scale-105 hover:bg-[#A6254C]"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

// Dedicated NGO / Social Welfare Foundation Website Template (ET-002 / siteTemplate === 'ngo').
// Reference-inspired GROWINDIA × ELTNOY multi-page responsive NGO website:
// Home, About, Projects, Impact, Free Education, Scholarship, Become a Member, Volunteer,
// Apply for Job, Gallery, Notices, Contact, Privacy Policy, and Terms & Refund Policy.
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, Award, BarChart3, BookOpen, Briefcase, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  ExternalLink, Eye, FileText, Globe, GraduationCap, Heart, HeartHandshake, Home, Image as ImageIcon,
  Leaf, LogIn, Mail, MapPin, Megaphone, Menu, MessageCircle, Phone, ShieldCheck, Sparkles, Sprout,
  Target, UserPlus, Users, Wrench, X,
} from 'lucide-react';
import type { SiteData } from './InstituteSite';
import { dateText } from '../../utils/settingsView';
import { NgoSubPages, type NgoPageId, type NgoPaymentGatewayConfig, type NgoVerifiedStats } from './NgoSubPages';
import { PublicDirectApplyModal, type DirectApplyTarget } from './PublicDirectApplyModal';

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'N';

function candidateUrl(base: string, params: Record<string, string | undefined>): string {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v && v.trim()) clean[k] = v.trim();
  }
  const sep = base.includes('?') ? '&' : '?';
  const query = new URLSearchParams(clean).toString();
  return query ? `${base}${sep}${query}` : base;
}

const DEFAULT_FOCUS_AREAS = [
  'Education for All',
  'Scholarship Programme',
  'Women Empowerment',
  'Child Welfare',
  'Rural Development',
  'Health & Awareness',
  'Environment & Sustainability',
  'Skill Development',
];

const FocusIcon: React.FC<{ idx: number; className?: string }> = ({ idx, className = 'h-4 w-4' }) => {
  switch (idx % 8) {
    case 0: return <GraduationCap className={className} />;
    case 1: return <HeartHandshake className={className} />;
    case 2: return <Heart className={className} />;
    case 3: return <Users className={className} />;
    case 4: return <Sprout className={className} />;
    case 5: return <ShieldCheck className={className} />;
    case 6: return <Leaf className={className} />;
    default: return <Wrench className={className} />;
  }
};

function mapHrefToPage(href: string, id: string): NgoPageId | null {
  const key = `${id} ${href}`.toLowerCase();
  if (key.includes('free-education') || key.includes('free_education')) return 'free-education';
  if (key.includes('scholarship')) return 'scholarship';
  if (key.includes('member')) return 'become-member';
  if (key.includes('volunteer')) return 'volunteer';
  if (key.includes('job') || key.includes('recruit')) return 'apply-job';
  if (key.includes('about')) return 'about';
  if (key.includes('project')) return 'projects';
  if (key.includes('impact')) return 'impact';
  if (key.includes('donat')) return 'donate';
  if (key.includes('gallery')) return 'gallery';
  if (key.includes('notice')) return 'notices';
  if (key.includes('contact')) return 'contact';
  if (key.includes('privacy')) return 'privacy';
  if (key.includes('term') || key.includes('refund')) return 'terms';
  if (key.includes('home') || href === '#ngo-top') return 'home';
  return null;
}

export const NgoSiteTemplate: React.FC<{
  data: SiteData;
  mediaUrl: (id: string) => string;
  candidatePortal: string;
  preview?: boolean;
}> = ({ data, mediaUrl, candidatePortal, preview = false }) => {
  const [activePage, setActivePage] = useState<NgoPageId>('home');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loginMenuOpen, setLoginMenuOpen] = useState(false);
  const loginMenuRef = useRef<HTMLDivElement | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [directApplyTarget, setDirectApplyTarget] = useState<DirectApplyTarget | null>(null);
  const [verifiedStats, setVerifiedStats] = useState<NgoVerifiedStats | null>(null);
  const [paymentGateway, setPaymentGateway] = useState<NgoPaymentGatewayConfig>({ upiId: '8816876007@jio', upiPayeeName: 'ELTNOY' });

  useEffect(() => {
    if (!loginMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (loginMenuRef.current && !loginMenuRef.current.contains(e.target as Node)) {
        setLoginMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLoginMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [loginMenuOpen]);

  const cms = data.site.builderContent ?? null;
  const brandingRemoved = Boolean(data.site.brandingRemoved);
  const companyName = data.site.brandingCompany?.name || 'ELTNOY Technology Pvt Ltd';
  const siteSlug = data.site.username && data.site.username !== 'preview' ? data.site.username : undefined;
  const applyTargetProps: Record<string, string> = preview ? { target: '_blank', rel: 'noopener noreferrer' } : {};

  // Fetch live verified NGO statistics & active ELTNOY UPI payment gateway config
  useEffect(() => {
    if (!siteSlug) return;
    let active = true;
    fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/statistics`, { credentials: 'omit' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { verifiedCounts?: NgoVerifiedStats; paymentGateway?: NgoPaymentGatewayConfig } | null) => {
        if (!active || !payload) return;
        if (payload.verifiedCounts) setVerifiedStats(payload.verifiedCounts);
        if (payload.paymentGateway?.upiId) setPaymentGateway(payload.paymentGateway);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [siteSlug]);

  const name = cms?.instituteName?.trim() || data.institute?.name || data.site.title || 'Organization';
  const title = data.site.title || name;
  const tagline = cms?.tagline?.trim() || data.site.tagline || 'Educate • Empower • Uplift';
  const aboutText = cms?.about?.trim() || data.site.about || '';
  const missionText = cms?.mission?.trim() || aboutText || 'To provide quality education, equal opportunities, and social support to every section of society.';
  const visionText = cms?.vision?.trim() || '';
  const contactEmail = cms?.contactEmail?.trim() || data.institute?.email || '';
  const contactPhone = cms?.contactPhone?.trim() || data.institute?.phone || '';
  const whatsappRaw = (cms?.whatsappNumber?.trim() || contactPhone || '').replace(/[^0-9]/g, '');
  const address = cms?.address?.trim() || [
    data.institute?.address,
    data.institute?.district,
    data.institute?.state,
    data.institute?.pinCode,
  ].filter(Boolean).join(', ');

  // Direct Student Login destinations for Scholarship / Free Education / Job / Member forms
  const openScholarship = data.examinations.find((e) => e.section === 'scholarships' && e.status === 'registration_open');
  const openRecruitment = data.examinations.find((e) => e.section === 'recruitment' && e.status === 'registration_open');
  const applyScholarshipHref = candidateUrl(candidatePortal, {
    ...(openScholarship ? { exam: openScholarship.code } : { service: 'scholarship' }),
    site: siteSlug,
  });
  const applyFreeEducationHref = candidateUrl(candidatePortal, { service: 'free-education', site: siteSlug });
  const applyJobHref = candidateUrl(candidatePortal, {
    ...(openRecruitment ? { exam: openRecruitment.code } : { service: 'job' }),
    site: siteSlug,
  });
  const becomeMemberHref = candidateUrl(candidatePortal, { service: 'member', site: siteSlug });
  const studentLoginHref = candidateUrl(candidatePortal, { site: siteSlug });
  const admitCardHref = candidateUrl(candidatePortal, { service: 'admit-card', site: siteSlug });
  const checkResultHref = candidateUrl(candidatePortal, { service: 'results', site: siteSlug });
  const volunteerPortalHref = siteSlug ? `/ngo/volunteer?site=${encodeURIComponent(siteSlug)}` : '/ngo/volunteer';

  // Editable Navigation Tabs (matching reference order; customizable via Website Management)
  const defaultNavTabs = [
    { id: 'home', label: 'Home', href: '#ngo-top', visible: true },
    { id: 'about', label: 'About Us', href: '#ngo-about', visible: true },
    { id: 'projects', label: 'Our Projects', href: '#ngo-projects', visible: true },
    { id: 'impact', label: 'Our Impact', href: '#ngo-impact', visible: true },
    { id: 'scholarship', label: 'Scholarship', href: '#ngo-scholarship', visible: true },
    { id: 'free-education', label: 'Free Education', href: '#ngo-free-education', visible: true },
    { id: 'volunteer', label: 'Volunteer', href: '#ngo-volunteer', visible: true },
    { id: 'gallery', label: 'Gallery', href: '#ngo-gallery', visible: true },
    { id: 'notices', label: 'Notices', href: '#ngo-notices', visible: true },
    { id: 'contact', label: 'Contact Us', href: '#ngo-contact', visible: true },
  ];
  const navTabs = (cms?.navTabs && cms.navTabs.length > 0 ? cms.navTabs : defaultNavTabs).filter((t) => t.visible !== false);

  const navigatePage = (nextPage: NgoPageId) => {
    setActivePage(nextPage);
    setMobileNavOpen(false);
    setLoginMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Editable Trust Badges in Header (only from org's DB/CMS)
  const trustBadges = (cms?.trustBadges && cms.trustBadges.length > 0)
    ? cms.trustBadges
    : [
      ...(data.institute?.registrationNumber ? [{ id: 'reg', title: 'Registration Code', subtitle: data.institute.registrationNumber }] : []),
      ...(data.institute?.affiliation ? [{ id: 'aff', title: 'Recognition', subtitle: data.institute.affiliation }] : []),
    ];

  // Editable Hero
  const hero = cms?.hero;
  const heroHeading = hero?.heading?.trim() || 'Working for';
  const heroHighlight = hero?.highlightWord?.trim() || 'Education, Equality and Social Welfare';
  const heroDesc = hero?.description?.trim()
    || (aboutText ? (aboutText.length > 160 ? `${aboutText.slice(0, 157).trim()}…` : aboutText) : 'A non-profit organization committed to education, women empowerment, child welfare, and inclusive social development.');
  const heroImageSrc = hero?.imageId
    ? mediaUrl(hero.imageId)
    : data.media.banner
      ? mediaUrl(data.media.banner)
      : '/assets/mission-students.png';

  const missionImageSrc = data.media.gallery[0]
    ? mediaUrl(data.media.gallery[0])
    : data.media.banner
      ? mediaUrl(data.media.banner)
      : '/assets/eltnoy-hero-campus.jpg';

  const focusAreas = (cms?.focusAreas && cms.focusAreas.length > 0) ? cms.focusAreas : DEFAULT_FOCUS_AREAS;
  const impactMetrics = Array.isArray(cms?.impactMetrics) ? cms.impactMetrics.filter((m) => m.value?.trim() && m.label?.trim()) : [];
  const projects = Array.isArray(cms?.projects) && cms.projects.length > 0
    ? cms.projects
    : (cms?.services ?? []).map((s, idx) => ({
      id: `svc-${idx}`,
      title: s.title,
      description: s.description,
      imageId: data.media.gallery[idx] ?? '',
      linkUrl: '',
    }));
  const staffMembers = Array.isArray(cms?.staffMembers) ? cms.staffMembers.filter((m) => m.name?.trim()) : [];
  const socialEntries = Object.entries(data.site.socialLinks || {}).filter(([, url]) => Boolean(url));

  // Two Strict Form-Link Tables — Direct Apply Now opens the form portal without requiring login first
  const table1Title = cms?.formTables?.table1Title?.trim() || 'Active Application, Scholarship & Job Forms';
  type NgoTableRow = {
    id: string;
    name: string;
    category: string;
    deadline: string;
    url: string;
    actionLabel: string;
    directTarget?: DirectApplyTarget;
  };
  const liveExamRows: NgoTableRow[] = data.examinations.map((exam) => ({
    id: `exam-${exam.id}`,
    name: exam.title,
    category: `${exam.code} · ${exam.category}`,
    deadline: exam.applicationCloses ? dateText(exam.applicationCloses) : (exam.examDate ? dateText(exam.examDate) : 'Open'),
    url: candidateUrl(candidatePortal, { exam: exam.code, site: siteSlug }),
    actionLabel: exam.status === 'closed' ? 'Closed' : 'Apply Now',
    directTarget: exam.status === 'closed' ? undefined : {
      kind: 'exam',
      examCode: exam.code,
      title: exam.title,
      category: exam.category,
      mode: exam.mode,
      deadline: exam.applicationCloses ? dateText(exam.applicationCloses) : undefined,
      feeRupees: exam.feeRupees,
    },
  }));
  const liveListingRows: NgoTableRow[] = data.listings.map((l) => ({
    id: `listing-${l.id}`,
    name: l.title,
    category: l.type.replace(/_/g, ' '),
    deadline: l.deadline ? dateText(l.deadline) : 'Open',
    url: l.applyUrl || candidateUrl(candidatePortal, { site: siteSlug }),
    actionLabel: 'Apply Now',
    directTarget: l.applyUrl ? undefined : {
      kind: 'program',
      programType: l.type === 'teacher_recruitment' ? 'job' : 'scholarship',
      title: l.title,
      formId: l.id,
      deadline: l.deadline ? dateText(l.deadline) : undefined,
    },
  }));
  const customTable1Rows: NgoTableRow[] = (cms?.formTables?.table1Rows ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category || 'Application Form',
    deadline: r.deadline || 'Open',
    url: r.url || candidateUrl(candidatePortal, { site: siteSlug }),
    actionLabel: 'Apply Now',
    directTarget: r.url ? undefined : {
      kind: 'program',
      programType: /job|recruit/i.test(`${r.name} ${r.category}`) ? 'job' : /free\s*edu/i.test(`${r.name} ${r.category}`) ? 'free_education' : 'scholarship',
      title: r.name,
      deadline: r.deadline || undefined,
    },
  }));
  const table1Rows: NgoTableRow[] = [...liveExamRows, ...liveListingRows, ...customTable1Rows];

  const table2Title = cms?.formTables?.table2Title?.trim() || 'Student Services, Admit Card, Results & Volunteer Portal';
  const builtInTable2: NgoTableRow[] = [
    {
      id: 't2-sch',
      name: 'Apply for Scholarship',
      category: 'Scholarship',
      deadline: 'Active',
      url: applyScholarshipHref,
      actionLabel: 'Apply Now',
      directTarget: { kind: 'program', programType: 'scholarship', title: 'Scholarship Programme Application' },
    },
    {
      id: 't2-edu',
      name: 'Free Education Programme',
      category: 'Free Education',
      deadline: 'Active',
      url: applyFreeEducationHref,
      actionLabel: 'Apply Now',
      directTarget: { kind: 'program', programType: 'free_education', title: 'Free Education Programme Application' },
    },
    {
      id: 't2-job',
      name: 'Apply for Job / Recruitment',
      category: 'Recruitment',
      deadline: 'Active',
      url: applyJobHref,
      actionLabel: 'Apply Now',
      directTarget: { kind: 'program', programType: 'job', title: 'Job & Recruitment Application' },
    },
    { id: 't2-vol', name: 'Dedicated Volunteer Portal (Separate Login)', category: 'Volunteer', deadline: 'Active', url: volunteerPortalHref, actionLabel: 'Volunteer Portal' },
    { id: 't2-adm', name: 'Download Admit Card / Hall Ticket', category: 'Examination', deadline: 'Active', url: admitCardHref, actionLabel: 'Admit Card' },
    { id: 't2-res', name: 'Check Examination / Scholarship Result', category: 'Results', deadline: 'Active', url: checkResultHref, actionLabel: 'Check Result' },
  ];
  const importantLinkRows: NgoTableRow[] = (data.site.importantLinks ?? []).map((l, idx) => ({
    id: `imp-${idx}`,
    name: l.label,
    category: 'Official Link',
    deadline: 'Active',
    url: l.url,
    actionLabel: 'Open Link',
  }));
  const customTable2Rows: NgoTableRow[] = (cms?.formTables?.table2Rows ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category || 'Portal Link',
    deadline: r.deadline || 'Active',
    url: r.url || candidateUrl(candidatePortal, { site: siteSlug }),
    actionLabel: 'Open Link',
  }));
  const table2Rows: NgoTableRow[] = [...builtInTable2, ...importantLinkRows, ...customTable2Rows];

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      else if (e.key === 'ArrowRight') setLightboxIndex((i) => (i === null ? null : (i + 1) % data.media.gallery.length));
      else if (e.key === 'ArrowLeft') setLightboxIndex((i) => (i === null ? null : (i - 1 + data.media.gallery.length) % data.media.gallery.length));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, data.media.gallery.length]);

  const handleNavClick = (tab: { id: string; href: string }) => (event: React.MouseEvent) => {
    if (/^https?:\/\//i.test(tab.href)) return;
    event.preventDefault();
    const mapped = mapHrefToPage(tab.href, tab.id);
    if (mapped) {
      navigatePage(mapped);
    } else if (tab.href.startsWith('#')) {
      setActivePage('home');
      setMobileNavOpen(false);
      window.setTimeout(() => document.getElementById(tab.href.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  };

  return (
    <div id="ngo-top" className="min-h-screen bg-[#F5F6FA] text-slate-900 antialiased">
      {preview && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-amber-950">
          Live Preview (NGO Portal Template · ET-002) —{' '}
          {brandingRemoved
            ? 'White-Label active (ELTNOY branding removed).'
            : 'Default ELTNOY Technology Pvt Ltd branding active (removable via ₹20,000 White-Label).'}
        </div>
      )}

      {/* 1. Top Deep Purple Utility Bar */}
      <div className="bg-[#240B52] px-4 py-1.5 text-[11px] text-purple-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> Registered NGO
            </span>
            <span className="opacity-40">|</span>
            <span>{focusAreas.slice(0, 4).join('  |  ')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {contactEmail && (
              <a href={`mailto:${contactEmail}`} className="inline-flex items-center gap-1 hover:text-white">
                <Mail className="h-3.5 w-3.5 text-purple-300" /> {contactEmail}
              </a>
            )}
            {data.institute?.website && (
              <a href={data.institute.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-white">
                <Globe className="h-3.5 w-3.5 text-purple-300" /> {data.institute.website.replace(/^https?:\/\//, '')}
              </a>
            )}
            {socialEntries.length > 0 && (
              <div className="flex items-center gap-2">
                {socialEntries.map(([k, url]) => (
                  <a key={k} href={url} target="_blank" rel="noopener noreferrer" className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold uppercase hover:bg-white/25">
                    {k === 'x' ? 'X' : k.slice(0, 2)}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. White Institutional Banner Strip (Org Logo + ELTNOY Technology Pvt Ltd + Trust Badges) */}
      <div className="border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <button type="button" onClick={() => navigatePage('home')} className="flex min-w-0 items-center gap-3 text-left">
            {data.media.logo ? (
              <img src={mediaUrl(data.media.logo)} alt={`${name} logo`} className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-0.5" />
            ) : (
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#166534] to-[#240B52] text-lg font-black text-white">
                {initials(name)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-lg font-black leading-tight text-[#1E1B4B] sm:text-xl">{title}</p>
              <p className="mt-0.5 truncate text-xs font-bold text-[#15803D]">{tagline}</p>
            </div>
          </button>

          {!brandingRemoved && (
            <div className="hidden items-center gap-2 border-x border-slate-200 px-5 lg:flex">
              <img src="/assets/eltnoy-logo.png" alt="ELTNOY" className="h-9 w-auto object-contain" />
              <div>
                <p className="text-lg font-black leading-none tracking-tight text-[#240B52]">ELTNOY</p>
                <span className="mt-1 inline-block rounded-full bg-[#3B1E8C] px-2.5 py-0.5 text-[10px] font-bold text-white">
                  Powered by {companyName}
                </span>
              </div>
            </div>
          )}

          {trustBadges.length > 0 && (
            <div className="hidden flex-wrap items-center gap-3 md:flex">
              {trustBadges.slice(0, 3).map((b) => (
                <div key={b.id} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-left">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-[#15803D]" />
                  <div>
                    <p className="text-[11px] font-extrabold leading-tight text-[#1E1B4B]">{b.title}</p>
                    {b.subtitle && <p className="font-mono text-[10px] font-semibold text-slate-600">{b.subtitle}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. Deep Purple Navigation Bar (Colorful Buttons + Donate + Login) */}
      <header className="sticky top-0 z-30 bg-[#2E1065] text-white shadow-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2">
          <nav aria-label="Primary navigation" className="hidden flex-wrap items-center gap-1 lg:flex">
            {navTabs.map((tab) => {
              const targetPage = mapHrefToPage(tab.href, tab.id);
              const isCurrent = targetPage ? activePage === targetPage : false;
              return (
                <a
                  key={tab.id}
                  href={tab.href}
                  onClick={handleNavClick(tab)}
                  target={/^https?:\/\//i.test(tab.href) ? '_blank' : undefined}
                  rel={/^https?:\/\//i.test(tab.href) ? 'noopener noreferrer' : undefined}
                  className={isCurrent
                    ? 'inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1.5 text-xs font-extrabold text-[#2E1065] shadow-xs transition'
                    : 'inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-purple-100 transition hover:bg-white/12 hover:text-white'}
                >
                  {targetPage === 'home' && <Home className="h-3.5 w-3.5" />}
                  {tab.label}
                </a>
              );
            })}
          </nav>

          {/* Action Controls: Donate Now + Login / Register Dropdown */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigatePage('donate')}
              className={activePage === 'donate'
                ? 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs ring-2 ring-white/80'
                : 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-rose-700'}
            >
              <Heart className="h-3.5 w-3.5" /> Donate Now
            </button>

            <div className="relative" ref={loginMenuRef}>
              <button
                type="button"
                onClick={() => setLoginMenuOpen((v) => !v)}
                aria-expanded={loginMenuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#15803D] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#166534]"
              >
                <LogIn className="h-3.5 w-3.5" /> Login <ChevronDown className={`h-3.5 w-3.5 transition ${loginMenuOpen ? 'rotate-180' : ''}`} />
              </button>
              {loginMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 text-slate-800 shadow-xl"
                >
                  <a
                    role="menuitem"
                    href={studentLoginHref}
                    {...applyTargetProps}
                    onClick={() => setLoginMenuOpen(false)}
                    className="flex items-start gap-2.5 px-3.5 py-2.5 transition hover:bg-purple-50"
                  >
                    <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-[#5B21B6]" />
                    <span>
                      <span className="block text-xs font-extrabold text-slate-900">Student / Member Login</span>
                      <span className="block text-[11px] text-slate-500">Dashboard, admit cards &amp; results</span>
                    </span>
                  </a>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setLoginMenuOpen(false);
                      setDirectApplyTarget({
                        kind: 'program',
                        programType: 'scholarship',
                        title: `${name} — Student One Time Registration (OTR)`,
                      });
                    }}
                    className="flex w-full items-start gap-2.5 border-t border-slate-100 px-3.5 py-2.5 text-left transition hover:bg-purple-50"
                  >
                    <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-[#7E22CE]" />
                    <span>
                      <span className="block text-xs font-extrabold text-slate-900">New Registration (OTR)</span>
                      <span className="block text-[11px] text-slate-500">One-time registration for all forms</span>
                    </span>
                  </button>
                  <a
                    role="menuitem"
                    href={volunteerPortalHref}
                    onClick={() => setLoginMenuOpen(false)}
                    className="flex items-start gap-2.5 border-t border-slate-100 px-3.5 py-2.5 transition hover:bg-emerald-50"
                  >
                    <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                    <span>
                      <span className="block text-xs font-extrabold text-slate-900">Volunteer Portal Login</span>
                      <span className="block text-[11px] text-slate-500">Assignments &amp; volunteer certificates</span>
                    </span>
                  </a>
                </div>
              )}
            </div>

            <button type="button" onClick={() => setMobileNavOpen((v) => !v)} aria-label="Toggle menu" className="inline-flex rounded-lg border border-white/20 p-1.5 text-white lg:hidden">
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="border-t border-white/15 bg-[#240B52] px-4 py-3 lg:hidden">
            <div className="flex flex-wrap gap-2">
              {navTabs.map((tab) => {
                const targetPage = mapHrefToPage(tab.href, tab.id);
                const isCurrent = targetPage ? activePage === targetPage : false;
                return (
                  <a
                    key={tab.id}
                    href={tab.href}
                    onClick={handleNavClick(tab)}
                    className={isCurrent
                      ? 'inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-extrabold text-[#2E1065] shadow-xs'
                      : 'inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-purple-100 hover:bg-white/20 hover:text-white'}
                  >
                    {targetPage === 'home' && <Home className="h-3.5 w-3.5" />}
                    {tab.label}
                  </a>
                );
              })}
              <button type="button" onClick={() => navigatePage('donate')} className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-extrabold text-white">Donate Now</button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setDirectApplyTarget({ kind: 'program', programType: 'scholarship', title: `${name} — Student One Time Registration (OTR)` });
                }}
                className="rounded-lg bg-[#7E22CE] px-3 py-1.5 text-xs font-extrabold text-white"
              >
                New Registration (OTR)
              </button>
              <a href={studentLoginHref} {...applyTargetProps} className="rounded-lg bg-[#5B21B6] px-3 py-1.5 text-xs font-extrabold text-white">Student Login</a>
              <a href={volunteerPortalHref} className="rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-extrabold text-white">Volunteer Login</a>
            </div>
          </div>
        )}
      </header>

      {/* Main Content Wrapper */}
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-5">
        {activePage !== 'home' ? (
          <NgoSubPages
            page={activePage}
            data={data}
            name={name}
            tagline={tagline}
            aboutText={aboutText}
            missionText={missionText}
            visionText={visionText}
            contactEmail={contactEmail}
            contactPhone={contactPhone}
            whatsappRaw={whatsappRaw}
            address={address}
            siteSlug={siteSlug}
            mediaUrl={mediaUrl}
            applyScholarshipHref={applyScholarshipHref}
            applyFreeEducationHref={applyFreeEducationHref}
            applyJobHref={applyJobHref}
            becomeMemberHref={becomeMemberHref}
            volunteerPortalHref={volunteerPortalHref}
            applyTargetProps={applyTargetProps}
            projects={projects}
            staffMembers={staffMembers}
            impactMetrics={impactMetrics}
            verifiedStats={verifiedStats}
            paymentGateway={paymentGateway}
            onNavigatePage={navigatePage}
            onOpenLightbox={setLightboxIndex}
            onOpenDirectApply={setDirectApplyTarget}
          />
        ) : (
          <>
            {/* 4. Hero Split + Right News & Notice + 3 Direct Action Buttons */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-8">
                <img src={heroImageSrc} alt={`${name} hero`} className="absolute inset-0 h-full w-full object-cover object-right" />
                <div className="absolute inset-0 bg-gradient-to-r from-white via-white/92 to-white/10" aria-hidden="true" />
                <div className="relative z-10 flex h-full min-h-[300px] flex-col justify-center p-6 sm:p-10">
                  <div className="max-w-md">
                    <h1 className="text-3xl font-black leading-[1.1] tracking-tight sm:text-4xl">
                      <span className="block text-[#1E1B4B]">{heroHeading}</span>
                      <span className="block text-[#15803D]">{heroHighlight}</span>
                    </h1>
                    <p className="mt-3 border-l-4 border-[#15803D] pl-3 text-sm font-medium leading-6 text-slate-700">
                      {heroDesc}
                    </p>
                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <button type="button" onClick={() => navigatePage('projects')} className="inline-flex items-center gap-2 rounded-full bg-[#15803D] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#166534]">
                        {hero?.primaryCtaLabel?.trim() || 'Our Projects'} <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigatePage('donate')}
                        className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#1E1B4B] bg-white px-5 py-2 text-xs font-extrabold text-[#1E1B4B] transition hover:border-rose-600 hover:bg-rose-50"
                      >
                        Donate Now <Heart className="h-3.5 w-3.5 text-rose-600" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 lg:col-span-4">
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex items-center justify-between bg-[#1E1B4B] px-4 py-2.5 text-white">
                    <h2 className="flex items-center gap-2 text-sm font-extrabold">
                      <Megaphone className="h-4 w-4 text-amber-300" /> News &amp; Notice
                    </h2>
                    <button type="button" onClick={() => navigatePage('notices')} className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-black uppercase hover:bg-rose-700">
                      New
                    </button>
                  </div>
                  <div className="p-3.5">
                    {data.notices.length > 0 ? (
                      <ul className="divide-y divide-slate-100 text-xs">
                        {data.notices.slice(0, 4).map((n, idx) => (
                          <li key={n.id} className="flex items-start gap-2 py-2 first:pt-0 last:pb-0">
                            <span className="mt-1 text-[10px] text-rose-600" aria-hidden="true">▶</span>
                            <div className="min-w-0 flex-1">
                              <button type="button" onClick={() => navigatePage('notices')} className="text-left font-bold text-slate-800 hover:text-[#3B1E8C]">
                                {n.title}
                              </button>
                              {idx === 0 && <span className="ml-1.5 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-black text-white">NEW</span>}
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="py-3 text-xs text-slate-500">Official notices published from Website Management appear here.</p>
                    )}
                  </div>
                </div>

                {/* 3 Prominent Action Cards */}
                <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  <button type="button" onClick={() => navigatePage('scholarship')} className="flex w-full items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-left transition hover:bg-emerald-100">
                    <span className="flex items-center gap-2.5">
                      <GraduationCap className="h-5 w-5 shrink-0 text-[#15803D]" />
                      <span>
                        <span className="block text-sm font-extrabold text-[#14532D]">Apply Scholarship</span>
                        <span className="block text-[11px] font-medium text-emerald-800/80">Scholarship Portal &amp; Student OTR</span>
                      </span>
                    </span>
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#15803D] text-white"><ChevronRight className="h-4 w-4" /></span>
                  </button>
                  <button type="button" onClick={() => navigatePage('apply-job')} className="flex w-full items-center justify-between rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-left transition hover:bg-sky-100">
                    <span className="flex items-center gap-2.5">
                      <Briefcase className="h-5 w-5 shrink-0 text-[#0284C7]" />
                      <span>
                        <span className="block text-sm font-extrabold text-[#0C4A6E]">Apply Job</span>
                        <span className="block text-[11px] font-medium text-sky-900/80">Educator &amp; coordinator openings</span>
                      </span>
                    </span>
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#0284C7] text-white"><ChevronRight className="h-4 w-4" /></span>
                  </button>
                  <button type="button" onClick={() => navigatePage('become-member')} className="flex w-full items-center justify-between rounded-xl border border-purple-200 bg-purple-50/70 px-4 py-2.5 text-left transition hover:bg-purple-100">
                    <span className="flex items-center gap-2.5">
                      <UserPlus className="h-5 w-5 shrink-0 text-[#7E22CE]" />
                      <span>
                        <span className="block text-sm font-extrabold text-[#3B0764]">Become Member</span>
                        <span className="block text-[11px] font-medium text-purple-900/80">Get official Membership ID &amp; certificate</span>
                      </span>
                    </span>
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#7E22CE] text-white"><ChevronRight className="h-4 w-4" /></span>
                  </button>
                </div>
              </div>
            </section>

            {/* 5. 8-Item Focus Area Icon Strip */}
            <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                {focusAreas.slice(0, 8).map((label, idx) => (
                  <div key={`${label}-${idx}`} className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-2.5 py-2 text-[11px] font-bold text-[#1E1B4B]">
                    <span className="shrink-0 text-[#15803D]"><FocusIcon idx={idx} /></span>
                    <span className="leading-tight">{label}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* 6. Our Mission + Our Impact Row */}
            <section id="ngo-mission" className="scroll-mt-20 grid grid-cols-1 items-center gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:grid-cols-12">
              <div className="lg:col-span-3">
                <img src={missionImageSrc} alt={`${name} mission`} loading="lazy" className="aspect-[16/10] w-full rounded-xl object-cover shadow-xs" />
              </div>
              <div className={impactMetrics.length > 0 ? 'lg:col-span-4' : 'lg:col-span-9'}>
                <h2 className="flex items-center gap-2 text-xl font-black text-[#2E1065]">
                  <Target className="h-5 w-5 text-[#15803D]" /> Our Mission
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-700">{missionText}</p>
              </div>
              {impactMetrics.length > 0 && (
                <div className="border-t border-slate-100 pt-4 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
                  <h2 className="flex items-center gap-2 text-xl font-black text-[#2E1065]">
                    <BarChart3 className="h-5 w-5 text-[#15803D]" /> Our Impact
                  </h2>
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {impactMetrics.slice(0, 4).map((m, idx) => (
                      <div key={`${m.label}-${idx}`} className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3 text-center">
                        <span className="mx-auto grid h-7 w-7 place-items-center rounded-lg bg-emerald-50 text-[#15803D]">
                          {idx % 2 === 0 ? <Users className="h-4 w-4" /> : <Award className="h-4 w-4" />}
                        </span>
                        <p className="mt-1.5 text-base font-black text-[#1E1B4B]">{m.value}</p>
                        <p className="text-[10px] font-semibold leading-tight text-slate-600">{m.label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* 7. Two Responsive Form-Link Tables (Student Login + Separate Volunteer Portal) */}
            <section id="ngo-forms" className="scroll-mt-20 grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="flex items-center justify-between bg-[#2E1065] px-4 py-3 text-white">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold">
                    <FileText className="h-4 w-4 text-emerald-400" /> {table1Title}
                  </h2>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">{table1Rows.length}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Form / Scholarship Name</th>
                        <th className="px-4 py-2.5 font-bold">Last Date</th>
                        <th className="px-4 py-2.5 text-right font-bold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {table1Rows.length > 0 ? table1Rows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5">
                            <p className="font-bold text-[#1E1B4B]">{row.name}</p>
                            <p className="text-[11px] text-slate-500">{row.category}</p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 font-medium text-slate-600">{row.deadline}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right">
                            {row.directTarget ? (
                              <button
                                type="button"
                                onClick={() => setDirectApplyTarget(row.directTarget!)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#15803D] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#166534]"
                              >
                                {row.actionLabel} <ArrowRight className="h-3 w-3" />
                              </button>
                            ) : (
                              <a href={row.url} {...applyTargetProps} className="inline-flex items-center gap-1 rounded-lg bg-[#15803D] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#166534]">
                                {row.actionLabel} <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </td>
                        </tr>
                      )) : (
                        <tr>
                          <td colSpan={3} className="px-4 py-6 text-center">
                            <p className="text-xs font-semibold text-slate-600">Complete your One Time Registration (OTR) to apply for upcoming scholarships &amp; exams.</p>
                            <button
                              type="button"
                              onClick={() => setDirectApplyTarget({ kind: 'program', programType: 'scholarship', title: `${name} — Student One Time Registration (OTR)` })}
                              className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#166534]"
                            >
                              <UserPlus className="h-3.5 w-3.5" /> Start OTR Registration
                            </button>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="flex items-center justify-between bg-[#15803D] px-4 py-3 text-white">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold">
                    <GraduationCap className="h-4 w-4 text-white" /> {table2Title}
                  </h2>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">{table2Rows.length}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Portal / Service Link</th>
                        <th className="px-4 py-2.5 font-bold">Category</th>
                        <th className="px-4 py-2.5 text-right font-bold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {table2Rows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-bold text-[#1E1B4B]">{row.name}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{row.category}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right">
                            {row.directTarget ? (
                              <button
                                type="button"
                                onClick={() => setDirectApplyTarget(row.directTarget!)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#2E1065] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#3B1E8C]"
                              >
                                {row.actionLabel} <ArrowRight className="h-3 w-3" />
                              </button>
                            ) : (
                              <a href={row.url} {...(row.url === volunteerPortalHref ? {} : applyTargetProps)} className="inline-flex items-center gap-1 rounded-lg bg-[#2E1065] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#3B1E8C]">
                                {row.actionLabel} <ArrowRight className="h-3 w-3" />
                              </a>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* 8. Our Major Projects Section + Floating WhatsApp / Chat Actions */}
            {(projects.length > 0 || preview) && (
              <section id="ngo-projects" className="scroll-mt-20 space-y-4">
                <div className="flex items-center justify-center">
                  <span className="rounded-full bg-[#2E1065] px-7 py-2 text-sm font-black tracking-wide text-white shadow-sm">
                    Our Major Projects
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className={whatsappRaw || contactEmail ? 'lg:col-span-10' : 'lg:col-span-12'}>
                    {projects.length > 0 ? (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {projects.slice(0, 6).map((proj, idx) => (
                          <article key={proj.id} className="flex items-center justify-between gap-3 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs transition hover:shadow-md">
                            <div className="flex min-w-0 flex-1 flex-col justify-between">
                              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-[#15803D]">
                                <FocusIcon idx={idx} />
                              </span>
                              <h3 className="mt-2 text-sm font-extrabold leading-snug text-[#1E1B4B]">{proj.title}</h3>
                              {proj.description && <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{proj.description}</p>}
                              <button
                                type="button"
                                onClick={() => navigatePage('projects')}
                                className="mt-2.5 inline-flex w-fit items-center gap-1 rounded-full border border-emerald-600 px-3 py-1 text-[11px] font-bold text-[#15803D] transition hover:bg-[#15803D] hover:text-white"
                              >
                                Know More <ArrowRight className="h-3 w-3" />
                              </button>
                            </div>
                            <img
                              src={proj.imageId ? mediaUrl(proj.imageId) : '/assets/eltnoy-hero-campus.jpg'}
                              alt={proj.title}
                              loading="lazy"
                              className="h-28 w-24 shrink-0 rounded-xl object-cover"
                            />
                          </article>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
                        Add your major projects in Website Management → Visual Website Editor → Projects.
                      </p>
                    )}
                  </div>

                  {(whatsappRaw || contactEmail) && (
                    <div className="flex flex-row gap-2.5 lg:col-span-2 lg:flex-col lg:justify-center">
                      {whatsappRaw && (
                        <a
                          href={`https://wa.me/${whatsappRaw.length === 10 ? `91${whatsappRaw}` : whatsappRaw}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#22C55E] px-4 py-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#16A34A] lg:flex-none"
                        >
                          <MessageCircle className="h-4 w-4" /> WhatsApp
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => navigatePage('contact')}
                        className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#6D28D9] px-4 py-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#5B21B6] lg:flex-none"
                      >
                        <Mail className="h-4 w-4" /> Chat with Us
                      </button>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* 9. Our Staff & Members Horizontal Strip */}
            {(staffMembers.length > 0 || preview) && (
              <section id="ngo-staff" className="scroll-mt-20 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="flex flex-col items-stretch sm:flex-row">
                  <div className="flex shrink-0 items-center gap-2.5 bg-[#5B21B6] px-5 py-4 text-white sm:w-48">
                    <Users className="h-6 w-6 shrink-0 text-purple-200" />
                    <h2 className="text-sm font-black leading-tight">Our Staff &amp; Members</h2>
                  </div>
                  <div className="flex flex-1 items-center gap-4 overflow-x-auto px-4 py-3">
                    {staffMembers.length > 0 ? staffMembers.map((member) => (
                      <div key={member.id} className="flex shrink-0 items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2">
                        {member.imageId ? (
                          <img src={mediaUrl(member.imageId)} alt={member.name} loading="lazy" className="h-11 w-11 rounded-full border-2 border-purple-200 object-cover" />
                        ) : (
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-purple-100 text-xs font-black text-[#3B1E8C]">
                            {initials(member.name)}
                          </span>
                        )}
                        <div>
                          <p className="text-xs font-extrabold text-[#1E1B4B]">{member.name}</p>
                          {member.role && <p className="text-[11px] font-medium text-slate-500">{member.role}</p>}
                        </div>
                      </div>
                    )) : (
                      <p className="text-xs text-slate-500">Add staff &amp; committee members in Website Management → Staff &amp; Members.</p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* 10. Live Website Counter Strip (Real Verified DB Counts Only) */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="flex flex-col items-stretch sm:flex-row">
                <div className="flex shrink-0 items-center gap-2 bg-[#15803D] px-5 py-3.5 text-white sm:w-48">
                  <BarChart3 className="h-5 w-5" />
                  <span className="text-sm font-black">Website Counter</span>
                </div>
                <div className="grid flex-1 grid-cols-2 divide-x divide-slate-100 sm:grid-cols-4">
                  <div className="flex items-center gap-2.5 px-4 py-3">
                    <FileText className="h-5 w-5 text-[#15803D]" />
                    <div><p className="text-[10px] font-semibold text-slate-500">Active Forms</p><p className="text-sm font-black text-[#1E1B4B]">{table1Rows.length}</p></div>
                  </div>
                  <div className="flex items-center gap-2.5 px-4 py-3">
                    <Users className="h-5 w-5 text-[#15803D]" />
                    <div><p className="text-[10px] font-semibold text-slate-500">Verified Volunteers</p><p className="text-sm font-black text-[#1E1B4B]">{verifiedStats?.verifiedVolunteers ?? 0}</p></div>
                  </div>
                  <div className="flex items-center gap-2.5 px-4 py-3">
                    <BookOpen className="h-5 w-5 text-[#15803D]" />
                    <div><p className="text-[10px] font-semibold text-slate-500">Projects</p><p className="text-sm font-black text-[#1E1B4B]">{projects.length}</p></div>
                  </div>
                  <div className="flex items-center gap-2.5 px-4 py-3">
                    <Eye className="h-5 w-5 text-[#15803D]" />
                    <div><p className="text-[10px] font-semibold text-slate-500">Published Notices</p><p className="text-sm font-black text-[#1E1B4B]">{verifiedStats?.publishedNotices ?? data.notices.length}</p></div>
                  </div>
                </div>
              </div>
            </section>

            {/* 11. Gallery Preview */}
            {data.media.gallery.length > 0 && (
              <section id="ngo-gallery" className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-black text-[#2E1065]">
                    <ImageIcon className="h-5 w-5 text-[#15803D]" /> Photo Gallery
                  </h2>
                  <button type="button" onClick={() => navigatePage('gallery')} className="text-xs font-bold text-[#5B21B6] hover:underline">
                    View All ({data.media.gallery.length})
                  </button>
                </div>
                <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {data.media.gallery.slice(0, 8).map((id, idx) => (
                    <li key={id}>
                      <button type="button" onClick={() => setLightboxIndex(idx)} className="group block w-full overflow-hidden rounded-xl border border-slate-200">
                        <img src={mediaUrl(id)} alt={`${name} gallery ${idx + 1}`} loading="lazy" className="aspect-[4/3] w-full object-cover transition group-hover:scale-105" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>

      {/* 12. Deep Purple/Navy Multi-Column Footer */}
      <footer id="ngo-contact" className="scroll-mt-20 bg-[#240B52] text-purple-100">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-8 sm:grid-cols-2 lg:grid-cols-5">
          <div className="flex items-start gap-2.5">
            {data.media.logo ? (
              <img src={mediaUrl(data.media.logo)} alt={`${name} logo`} className="h-10 w-10 shrink-0 rounded-lg bg-white object-contain p-0.5" />
            ) : (
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/15 text-xs font-black text-emerald-400">{initials(name)}</span>
            )}
            <div>
              <p className="text-sm font-black text-white">{name}</p>
              <p className="mt-0.5 text-[11px] text-purple-200">{tagline}</p>
            </div>
          </div>

          <div className="text-xs">
            <h3 className="font-extrabold text-white">Registered Office</h3>
            <p className="mt-2 flex items-start gap-1.5 leading-5 text-purple-200">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>{address || 'Address updated via organization profile.'}</span>
            </p>
          </div>

          <div className="space-y-1.5 text-xs">
            <h3 className="font-extrabold text-white">Contact</h3>
            {contactPhone && <p className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-emerald-400" /><a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="hover:text-white">{contactPhone}</a></p>}
            {contactEmail && <p className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-emerald-400" /><a href={`mailto:${contactEmail}`} className="break-all hover:text-white">{contactEmail}</a></p>}
            {data.institute?.website && <p className="flex items-center gap-1.5"><Globe className="h-3.5 w-3.5 text-emerald-400" /><a href={data.institute.website} target="_blank" rel="noopener noreferrer" className="break-all hover:text-white">{data.institute.website}</a></p>}
          </div>

          <div className="text-xs">
            <h3 className="font-extrabold text-white">Quick Links</h3>
            <ul className="mt-2 space-y-1.5 text-purple-200">
              <li><button type="button" onClick={() => navigatePage('about')} className="hover:text-white">› About Us</button></li>
              <li><button type="button" onClick={() => navigatePage('free-education')} className="hover:text-white">› Free Education</button></li>
              <li><button type="button" onClick={() => navigatePage('scholarship')} className="hover:text-white">› Scholarship</button></li>
              <li><button type="button" onClick={() => navigatePage('become-member')} className="hover:text-white">› Become a Member</button></li>
              <li><button type="button" onClick={() => navigatePage('donate')} className="hover:text-white">› Donate Now</button></li>
              <li><a href={studentLoginHref} {...applyTargetProps} className="hover:text-white">› Student Login</a></li>
              <li><a href={volunteerPortalHref} className="hover:text-white">› Volunteer Login</a></li>
            </ul>
          </div>

          <div className="text-xs">
            <h3 className="font-extrabold text-white">Important &amp; Policies</h3>
            <ul className="mt-2 space-y-1.5 text-purple-200">
              <li><button type="button" onClick={() => navigatePage('privacy')} className="hover:text-white">› Privacy Policy</button></li>
              <li><button type="button" onClick={() => navigatePage('terms')} className="hover:text-white">› Terms &amp; Refund Policy</button></li>
              <li><button type="button" onClick={() => navigatePage('terms')} className="hover:text-white">› Certificate Verification</button></li>
              <li><button type="button" onClick={() => navigatePage('contact')} className="hover:text-white">› Contact Us</button></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 px-4 py-3 text-xs">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 sm:flex-row">
            <p>© {new Date().getFullYear()} {name}. All Rights Reserved.</p>
            {!brandingRemoved && (
              <div className="inline-flex items-center gap-2 font-bold text-white">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                <span>Powered by <strong>{companyName}</strong></span>
              </div>
            )}
          </div>
        </div>
      </footer>

      <PublicDirectApplyModal
        target={directApplyTarget}
        siteSlug={siteSlug}
        preview={preview}
        organizationName={name}
        organizationLogoUrl={data.media.logo ? mediaUrl(data.media.logo) : null}
        organizationTagline={tagline}
        organizationAddress={address}
        organizationRegCode={data.institute?.registrationNumber}
        brandingRemoved={brandingRemoved}
        paymentGateway={paymentGateway}
        studentLoginHref={studentLoginHref}
        onClose={() => setDirectApplyTarget(null)}
      />

      {lightboxIndex !== null && data.media.gallery[lightboxIndex] && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4" onClick={() => setLightboxIndex(null)}>
          <button type="button" onClick={() => setLightboxIndex(null)} aria-label="Close" className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white"><X className="h-5 w-5" /></button>
          {data.media.gallery.length > 1 && (
            <>
              <button type="button" onClick={(e) => { e.stopPropagation(); setLightboxIndex((lightboxIndex - 1 + data.media.gallery.length) % data.media.gallery.length); }} aria-label="Previous" className="absolute left-4 rounded-full bg-white/15 p-2.5 text-white"><ChevronLeft className="h-6 w-6" /></button>
              <button type="button" onClick={(e) => { e.stopPropagation(); setLightboxIndex((lightboxIndex + 1) % data.media.gallery.length); }} aria-label="Next" className="absolute right-4 rounded-full bg-white/15 p-2.5 text-white"><ChevronRight className="h-6 w-6" /></button>
            </>
          )}
          <img src={mediaUrl(data.media.gallery[lightboxIndex])} alt={`${name} photo ${lightboxIndex + 1}`} className="max-h-[85vh] max-w-[90vw] rounded-xl object-contain" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
};

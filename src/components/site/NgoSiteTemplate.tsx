// Dedicated NGO / Social Welfare Foundation Website Template (ET-002 / siteTemplate === 'ngo').
// Editorial sanctuary design inspired by Gau Seva Dham (warm ivory, saffron-terracotta, forest green,
// deep espresso charcoal, serif display typography) integrated with ELTNOY multi-page NGO workflows:
// Home, About, Projects, Impact, Free Education, Scholarship, Become a Member, Volunteer,
// Apply for Job, Donate, Gallery, Notices, Contact, Privacy Policy, and Terms & Refund Policy.
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, Award, BarChart3, BookOpen, Briefcase, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  ExternalLink, Eye, FileText, Globe, GraduationCap, Heart, HeartHandshake, Home, Image as ImageIcon,
  Leaf, LogIn, Mail, MapPin, Megaphone, Menu, MessageCircle, Phone, Quote, ShieldCheck, Sparkles, Sprout,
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
  const missionText = cms?.mission?.trim() || aboutText || 'To provide quality education, equal opportunities, and compassionate social support to every section of society.';
  const visionText = cms?.vision?.trim() || 'A society where every student and family lives with dignity, opportunity, and lifelong support.';
  const contactEmail = cms?.contactEmail?.trim() || data.institute?.email || '';
  const contactPhone = cms?.contactPhone?.trim() || data.institute?.phone || '';
  const whatsappRaw = (cms?.whatsappNumber?.trim() || contactPhone || '').replace(/[^0-9]/g, '');
  const address = cms?.address?.trim() || [
    data.institute?.address,
    data.institute?.district,
    data.institute?.state,
    data.institute?.pinCode,
  ].filter(Boolean).join(', ');
  const locationBadge = [data.institute?.district, data.institute?.state].filter(Boolean).join(', ');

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

  const defaultNavTabs = [
    { id: 'home', label: 'Home', href: '#ngo-top', visible: true },
    { id: 'about', label: 'About Us', href: '#ngo-about', visible: true },
    { id: 'projects', label: 'Campaigns', href: '#ngo-projects', visible: true },
    { id: 'impact', label: 'Impact', href: '#ngo-impact', visible: true },
    { id: 'scholarship', label: 'Scholarship', href: '#ngo-scholarship', visible: true },
    { id: 'free-education', label: 'Free Education', href: '#ngo-free-education', visible: true },
    { id: 'volunteer', label: 'Volunteer', href: '#ngo-volunteer', visible: true },
    { id: 'gallery', label: 'Gallery', href: '#ngo-gallery', visible: true },
    { id: 'notices', label: 'Notices', href: '#ngo-notices', visible: true },
    { id: 'contact', label: 'Contact', href: '#ngo-contact', visible: true },
  ];
  const navTabs = (cms?.navTabs && cms.navTabs.length > 0 ? cms.navTabs : defaultNavTabs).filter((t) => t.visible !== false);

  const navigatePage = (nextPage: NgoPageId) => {
    setActivePage(nextPage);
    setMobileNavOpen(false);
    setLoginMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const trustBadges = (cms?.trustBadges && cms.trustBadges.length > 0)
    ? cms.trustBadges
    : [
      ...(data.institute?.registrationNumber ? [{ id: 'reg', title: 'Registration Code', subtitle: data.institute.registrationNumber }] : []),
      ...(data.institute?.affiliation ? [{ id: 'aff', title: 'Recognition', subtitle: data.institute.affiliation }] : []),
    ];

  const hero = cms?.hero;
  const heroHeading = hero?.heading?.trim() || 'A Sanctuary of Seva,';
  const heroHighlight = hero?.highlightWord?.trim() || 'Education & Lifelong Empowerment';
  const heroDesc = hero?.description?.trim()
    || (aboutText ? (aboutText.length > 180 ? `${aboutText.slice(0, 177).trim()}…` : aboutText) : 'A registered non-profit foundation dedicated to free education, scholarships, women empowerment, child welfare, and compassionate community seva.');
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

  // Two Strict Form-Link Tables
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
      feePaise: exam.feeRupees * 100,
      upiId: paymentGateway.upiId,
      upiPayeeName: paymentGateway.upiPayeeName,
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

  // Hero floating stat strip (Gau Seva Dham 4-metric bar)
  const heroStats = impactMetrics.length >= 2
    ? impactMetrics.slice(0, 4)
    : [
      { value: String(table1Rows.length || 1), label: 'Active Initiatives' },
      { value: String(verifiedStats?.approvedScholarships ?? 0), label: 'Scholarships Approved' },
      { value: String(verifiedStats?.verifiedVolunteers ?? 0), label: 'Verified Volunteers' },
      { value: String(projects.length || focusAreas.length), label: 'Seva Programmes' },
    ];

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

  const featuredProject = projects[0] ?? null;
  const secondaryProjects = projects.slice(1, 5);

  return (
    <div id="ngo-top" className="min-h-screen bg-[#FAF6F0] text-[#231A14] antialiased">
      {preview && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-amber-950">
          Live Preview (NGO Sanctuary Template · ET-002) —{' '}
          {brandingRemoved
            ? 'White-Label active (ELTNOY branding removed).'
            : 'Default ELTNOY Technology Pvt Ltd branding active (removable via ₹20,000 White-Label).'}
        </div>
      )}

      {/* 1. Slim Warm Espresso Utility Bar */}
      <div className="bg-[#1B140F] px-4 py-1.5 text-[11px] text-[#E7DCCE]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 font-medium">
            <span className="inline-flex items-center gap-1 font-semibold text-[#E6B86A]">
              <CheckCircle2 className="h-3.5 w-3.5" /> Registered NGO
            </span>
            {locationBadge && (
              <>
                <span className="opacity-35">·</span>
                <span>{locationBadge}</span>
              </>
            )}
            {!brandingRemoved && (
              <>
                <span className="hidden opacity-35 sm:inline">·</span>
                <span className="hidden text-[#C7B8A5] sm:inline">Powered by {companyName}</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {contactPhone && (
              <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="inline-flex items-center gap-1 hover:text-white">
                <Phone className="h-3 w-3 text-[#E6B86A]" /> {contactPhone}
              </a>
            )}
            {contactEmail && (
              <a href={`mailto:${contactEmail}`} className="inline-flex items-center gap-1 hover:text-white">
                <Mail className="h-3 w-3 text-[#E6B86A]" /> {contactEmail}
              </a>
            )}
            {socialEntries.length > 0 && (
              <div className="flex items-center gap-1.5">
                {socialEntries.map(([k, url]) => (
                  <a key={k} href={url} target="_blank" rel="noopener noreferrer" className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-[#F4E9DA] hover:bg-[#C2521A] hover:text-white">
                    {k === 'x' ? 'X' : k.slice(0, 2)}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Clean Sticky Sanctuary Header (Gau Seva Dham inspired) */}
      <header className="sticky top-0 z-30 border-b border-[#E8DEC8] bg-[#FFFDF9]/95 shadow-2xs backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          {/* Brand Identity */}
          <button type="button" onClick={() => navigatePage('home')} className="flex min-w-0 items-center gap-3 text-left">
            {data.media.logo ? (
              <img src={mediaUrl(data.media.logo)} alt={`${name} logo`} className="h-12 w-12 shrink-0 rounded-full border border-[#E5D7C3] bg-white object-contain p-0.5 shadow-2xs" />
            ) : (
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#C2521A] to-[#8C340B] font-serif text-base font-black text-white shadow-xs">
                {initials(name)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate font-serif text-base font-bold leading-tight text-[#1E1610] sm:text-lg">{title}</p>
              <p className="mt-0.5 truncate text-[11px] font-semibold tracking-wide text-[#1E513B]">{tagline}</p>
            </div>
          </button>

          {/* Primary Navigation */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-0.5 xl:flex">
            {navTabs.slice(0, 8).map((tab) => {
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
                    ? 'inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#F4E6D6] px-3 py-1.5 text-xs font-bold text-[#A54010] transition'
                    : 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-[#4B3D32] transition hover:bg-[#F5EFE6] hover:text-[#1E1610]'}
                >
                  {targetPage === 'home' && <Home className="h-3.5 w-3.5" />}
                  {tab.label}
                </a>
              );
            })}
          </nav>

          {/* Right Pill CTAs: Donate Now (Saffron) + Login Dropdown (Forest Green) */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigatePage('donate')}
              className={activePage === 'donate'
                ? 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#A54010] px-4 py-2 text-xs font-extrabold text-white shadow-sm ring-2 ring-[#E6B86A]'
                : 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#C2521A] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#A54010]'}
            >
              <Heart className="h-3.5 w-3.5" /> Donate Now
            </button>

            <div className="relative" ref={loginMenuRef}>
              <button
                type="button"
                onClick={() => setLoginMenuOpen((v) => !v)}
                aria-expanded={loginMenuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#1E513B] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#163D2C]"
              >
                <LogIn className="h-3.5 w-3.5" /> Login <ChevronDown className={`h-3.5 w-3.5 transition ${loginMenuOpen ? 'rotate-180' : ''}`} />
              </button>
              {loginMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-[#E5D9C8] bg-[#FFFDF9] py-1.5 text-[#231A14] shadow-xl"
                >
                  <a
                    role="menuitem"
                    href={studentLoginHref}
                    {...applyTargetProps}
                    onClick={() => setLoginMenuOpen(false)}
                    className="flex items-start gap-2.5 px-4 py-2.5 transition hover:bg-[#FAF1E6]"
                  >
                    <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-[#C2521A]" />
                    <span>
                      <span className="block text-xs font-extrabold text-[#1E1610]">Student / Member Login</span>
                      <span className="block text-[11px] text-[#6E5D4F]">Dashboard, admit cards &amp; results</span>
                    </span>
                  </a>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setLoginMenuOpen(false);
                      setDirectApplyTarget({
                        kind: 'otr',
                        title: `${name} — Student One Time Registration (OTR)`,
                      });
                    }}
                    className="flex w-full items-start gap-2.5 border-t border-[#EFE6D8] px-4 py-2.5 text-left transition hover:bg-[#FAF1E6]"
                  >
                    <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-[#A54010]" />
                    <span>
                      <span className="block text-xs font-extrabold text-[#1E1610]">New Registration (OTR)</span>
                      <span className="block text-[11px] text-[#6E5D4F]">One-time registration for all forms</span>
                    </span>
                  </button>
                  <a
                    role="menuitem"
                    href={volunteerPortalHref}
                    onClick={() => setLoginMenuOpen(false)}
                    className="flex items-start gap-2.5 border-t border-[#EFE6D8] px-4 py-2.5 transition hover:bg-[#EEF6F1]"
                  >
                    <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-[#1E513B]" />
                    <span>
                      <span className="block text-xs font-extrabold text-[#1E1610]">Volunteer Portal Login</span>
                      <span className="block text-[11px] text-[#6E5D4F]">Assignments &amp; volunteer certificates</span>
                    </span>
                  </a>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle menu"
              className="inline-flex rounded-full border border-[#DFD2BF] bg-[#FAF6F0] p-2 text-[#231A14] xl:hidden"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileNavOpen && (
          <div className="border-t border-[#E8DEC8] bg-[#FAF6F0] px-4 py-3 xl:hidden">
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
                      ? 'inline-flex items-center gap-1 rounded-full bg-[#C2521A] px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs'
                      : 'inline-flex items-center gap-1 rounded-full border border-[#E2D6C5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#3C2F26] hover:border-[#C2521A]'}
                  >
                    {targetPage === 'home' && <Home className="h-3.5 w-3.5" />}
                    {tab.label}
                  </a>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setDirectApplyTarget({ kind: 'otr', title: `${name} — Student One Time Registration (OTR)` });
                }}
                className="rounded-full bg-[#1B140F] px-3.5 py-1.5 text-xs font-bold text-[#F5E6D3]"
              >
                New Registration (OTR)
              </button>
              <a href={studentLoginHref} {...applyTargetProps} className="rounded-full bg-[#1E513B] px-3.5 py-1.5 text-xs font-bold text-white">Student Login</a>
              <a href={volunteerPortalHref} className="rounded-full border border-[#1E513B] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1E513B]">Volunteer Login</a>
            </div>
          </div>
        )}
      </header>

      {/* Main Content Wrapper */}
      <div className="mx-auto max-w-7xl space-y-10 px-4 py-6 sm:py-8">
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
            {/* 3. Full-Bleed Sanctuary Hero + Overlapping 4-Stat Impact Bar (Gau Seva Dham signature) */}
            <section className="relative">
              <div className="relative overflow-hidden rounded-3xl bg-[#1A120C] shadow-xl">
                <img
                  src={heroImageSrc}
                  alt={`${name} sanctuary hero`}
                  className="absolute inset-0 h-full w-full object-cover object-center opacity-70"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-r from-[#17100B]/95 via-[#1C140E]/75 to-[#1A120C]/35"
                  aria-hidden="true"
                />
                <div className="relative z-10 flex min-h-[380px] flex-col justify-center px-6 py-12 sm:min-h-[440px] sm:px-12 lg:px-16">
                  <div className="max-w-2xl">
                    <span className="inline-flex items-center gap-2 rounded-full border border-[#E6B86A]/40 bg-[#1B140F]/70 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#E6B86A] backdrop-blur-xs">
                      <Sparkles className="h-3.5 w-3.5" />
                      {locationBadge ? `${name} · ${locationBadge}` : name}
                    </span>
                    <h1 className="mt-4 font-serif text-3xl font-bold leading-[1.12] tracking-tight text-[#FFFDF9] sm:text-5xl">
                      <span className="block">{heroHeading}</span>
                      <span className="mt-1 block text-[#F3B562]">{heroHighlight}</span>
                    </h1>
                    <p className="mt-4 max-w-xl text-sm leading-7 text-[#EAE0D5] sm:text-base">
                      {heroDesc}
                    </p>
                    <div className="mt-7 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => navigatePage('donate')}
                        className="inline-flex items-center gap-2 rounded-full bg-[#C2521A] px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:bg-[#A54010]"
                      >
                        <Heart className="h-4 w-4" /> Donate Now
                      </button>
                      <button
                        type="button"
                        onClick={() => navigatePage('projects')}
                        className="inline-flex items-center gap-2 rounded-full border border-[#F3E5D4]/40 bg-white/10 px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white backdrop-blur-xs transition hover:bg-white/20"
                      >
                        {hero?.primaryCtaLabel?.trim() || 'Explore Seva'} <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigatePage('scholarship')}
                        className="inline-flex items-center gap-2 rounded-full bg-[#1E513B] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-[#163D2C]"
                      >
                        <GraduationCap className="h-4 w-4" /> Scholarship Portal
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Overlapping Warm Ivory 4-Stat Strip */}
              <div className="relative z-20 mx-auto -mt-7 max-w-5xl px-3 sm:px-6">
                <div className="grid grid-cols-2 divide-y divide-[#EFE5D7] rounded-2xl border border-[#E5D7C3] bg-[#FFFDF9] shadow-lg sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  {heroStats.map((metric, idx) => (
                    <div key={`${metric.label}-${idx}`} className="px-4 py-4 text-center sm:px-5 sm:py-5">
                      <p className="font-serif text-2xl font-bold text-[#C2521A] sm:text-3xl">{metric.value}</p>
                      <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-[#5A4B3E]">{metric.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 4. Who We Are / Our Mission Editorial Split + 4 Core Pillars */}
            <section id="ngo-mission" className="scroll-mt-24 grid grid-cols-1 items-center gap-8 rounded-3xl border border-[#E8DEC8] bg-[#FFFDF9] p-6 shadow-xs sm:p-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <div className="relative overflow-hidden rounded-2xl border border-[#E6DAC8] shadow-md">
                  <img src={missionImageSrc} alt={`${name} mission`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1B140F]/85 via-[#1B140F]/40 to-transparent px-4 py-3 text-white">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-[#E6B86A]">{tagline}</p>
                  </div>
                </div>
                {trustBadges.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    {trustBadges.slice(0, 3).map((b) => (
                      <div key={b.id} className="flex items-center gap-2 rounded-xl border border-[#E6DAC8] bg-[#FAF6F0] px-3 py-2">
                        <ShieldCheck className="h-4 w-4 shrink-0 text-[#1E513B]" />
                        <div>
                          <p className="text-[11px] font-extrabold text-[#1E1610]">{b.title}</p>
                          {b.subtitle && <p className="font-mono text-[10px] text-[#6B5B4D]">{b.subtitle}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-7">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#C2521A]">
                  Devotion &amp; Service
                </p>
                <h2 className="mt-1.5 flex items-center gap-2.5 font-serif text-2xl font-bold text-[#1E1610] sm:text-3xl">
                  <Target className="h-6 w-6 text-[#1E513B]" /> Our Mission
                </h2>
                <p className="mt-3 text-sm leading-7 text-[#4D3F35] sm:text-base">{missionText}</p>

                {/* Gau Seva Dham 4-Pillar Grid: Vision, Mission, Promise, Belief */}
                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    { title: 'Vision', text: visionText },
                    { title: 'Promise', text: 'Every student, beneficiary, and donor is served with dignity, transparency, and accountability.' },
                    { title: 'Seva Approach', text: 'Combining free education, scholarships, and grassroots outreach for lasting social upliftment.' },
                    { title: 'Belief', text: 'True service is worship when done with a selfless heart and measurable community impact.' },
                  ].map((pillar) => (
                    <div key={pillar.title} className="rounded-2xl border border-[#EDE3D5] bg-[#FAF6F0] p-4">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#1E513B]">{pillar.title}</p>
                      <p className="mt-1 text-xs leading-5 text-[#58493E]">{pillar.text}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => navigatePage('about')}
                    className="inline-flex items-center gap-2 rounded-full bg-[#1B140F] px-5 py-2.5 text-xs font-extrabold text-[#FFFDF9] transition hover:bg-[#33261D]"
                  >
                    Know More About Us <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePage('impact')}
                    className="inline-flex items-center gap-2 rounded-full border border-[#D8C9B5] bg-white px-5 py-2.5 text-xs font-extrabold text-[#2E231B] transition hover:border-[#C2521A] hover:text-[#C2521A]"
                  >
                    View Social Impact <BarChart3 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </section>

            {/* 5. What We Do — Complete Care & Focus Areas */}
            <section className="space-y-5">
              <div className="mx-auto max-w-2xl text-center">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#C2521A]">What We Do</p>
                <h2 className="mt-1 font-serif text-2xl font-bold text-[#1E1610] sm:text-3xl">
                  Complete Care. Lifelong Commitment.
                </h2>
                <p className="mt-2 text-sm text-[#635347]">
                  Dedicated grassroots initiatives spanning education, scholarships, livelihood skills, and community welfare.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {focusAreas.slice(0, 8).map((label, idx) => (
                  <div
                    key={`${label}-${idx}`}
                    className="group flex items-center gap-3 rounded-2xl border border-[#E8DEC8] bg-[#FFFDF9] p-4 shadow-2xs transition hover:-translate-y-0.5 hover:border-[#C2521A]/50 hover:shadow-md"
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FAF0E4] text-[#C2521A] transition group-hover:bg-[#C2521A] group-hover:text-white">
                      <FocusIcon idx={idx} className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-bold leading-snug text-[#231A14] sm:text-sm">{label}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* 6. Our Major Projects / Featured Campaigns (Gau Seva Dham Campaigns section) */}
            {(projects.length > 0 || preview) && (
              <section id="ngo-projects" className="scroll-mt-24 space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#C2521A]">Our Campaigns</p>
                    <h2 className="mt-1 font-serif text-2xl font-bold text-[#1E1610] sm:text-3xl">
                      Our Major Projects
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigatePage('projects')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D8C9B5] bg-white px-4 py-2 text-xs font-extrabold text-[#231A14] hover:border-[#C2521A] hover:text-[#C2521A]"
                  >
                    View All Campaigns <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {featuredProject ? (
                  <div className="space-y-5">
                    {/* Featured Campaign Horizontal Spotlight */}
                    <article className="grid grid-cols-1 overflow-hidden rounded-3xl border border-[#E5D7C3] bg-[#FFFDF9] shadow-sm lg:grid-cols-12">
                      <div className="relative lg:col-span-5">
                        <img
                          src={featuredProject.imageId ? mediaUrl(featuredProject.imageId) : '/assets/eltnoy-hero-campus.jpg'}
                          alt={featuredProject.title}
                          loading="lazy"
                          className="h-64 w-full object-cover lg:h-full"
                        />
                        <span className="absolute left-4 top-4 rounded-full bg-[#C2521A] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
                          Featured Campaign
                        </span>
                      </div>
                      <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
                        <div>
                          <h3 className="font-serif text-2xl font-bold text-[#1E1610]">{featuredProject.title}</h3>
                          <p className="mt-2.5 text-sm leading-7 text-[#58493E]">
                            {featuredProject.description || 'Sustaining education, community support, and transparent welfare outreach for deserving beneficiaries.'}
                          </p>
                        </div>
                        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#EFE5D7] pt-5">
                          <button
                            type="button"
                            onClick={() => navigatePage('donate')}
                            className="inline-flex items-center gap-2 rounded-full bg-[#C2521A] px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#A54010]"
                          >
                            Support This Campaign <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigatePage('projects')}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#D8C9B5] bg-[#FAF6F0] px-5 py-2.5 text-xs font-extrabold text-[#231A14] hover:border-[#1E513B] hover:text-[#1E513B]"
                          >
                            Know More
                          </button>
                        </div>
                      </div>
                    </article>

                    {/* Secondary Campaigns Grid */}
                    {secondaryProjects.length > 0 && (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {secondaryProjects.map((proj, idx) => (
                          <article
                            key={proj.id}
                            className="flex flex-col overflow-hidden rounded-2xl border border-[#E8DEC8] bg-[#FFFDF9] shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
                          >
                            <img
                              src={proj.imageId ? mediaUrl(proj.imageId) : '/assets/eltnoy-hero-campus.jpg'}
                              alt={proj.title}
                              loading="lazy"
                              className="aspect-[16/10] w-full object-cover"
                            />
                            <div className="flex flex-1 flex-col justify-between p-4">
                              <div>
                                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#EEF6F1] text-[#1E513B]">
                                  <FocusIcon idx={idx + 1} />
                                </span>
                                <h3 className="mt-2 font-serif text-base font-bold leading-snug text-[#1E1610]">{proj.title}</h3>
                                {proj.description && <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[#635347]">{proj.description}</p>}
                              </div>
                              <button
                                type="button"
                                onClick={() => navigatePage('projects')}
                                className="mt-4 inline-flex w-fit items-center gap-1 text-xs font-extrabold text-[#C2521A] hover:underline"
                              >
                                Know More <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="rounded-2xl border border-dashed border-[#D8C9B5] bg-[#FFFDF9] p-6 text-center text-sm text-[#6E5D4F]">
                    Add your major projects in Website Management → Visual Website Editor → Projects.
                  </p>
                )}
              </section>
            )}

            {/* 7. Quick Participation Cards + Latest Notices (Warm Editorial 2-Column Split) */}
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#C2521A]">Get Involved</p>
                <h2 className="font-serif text-2xl font-bold text-[#1E1610]">Join Our Mission &amp; Programmes</h2>
                <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => navigatePage('scholarship')}
                    className="group flex flex-col justify-between rounded-2xl border border-[#DFD2BF] bg-[#FFFDF9] p-4 text-left shadow-2xs transition hover:border-[#1E513B] hover:shadow-md"
                  >
                    <div>
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#EEF6F1] text-[#1E513B]">
                        <GraduationCap className="h-5 w-5" />
                      </span>
                      <p className="mt-3 font-serif text-base font-bold text-[#1E1610]">Apply Scholarship</p>
                      <p className="mt-1 text-xs leading-5 text-[#635347]">Scholarship portal &amp; Student OTR registration.</p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-[#1E513B] group-hover:underline">
                      Open Portal <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigatePage('apply-job')}
                    className="group flex flex-col justify-between rounded-2xl border border-[#DFD2BF] bg-[#FFFDF9] p-4 text-left shadow-2xs transition hover:border-[#C2521A] hover:shadow-md"
                  >
                    <div>
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#FAF0E4] text-[#C2521A]">
                        <Briefcase className="h-5 w-5" />
                      </span>
                      <p className="mt-3 font-serif text-base font-bold text-[#1E1610]">Apply Job</p>
                      <p className="mt-1 text-xs leading-5 text-[#635347]">Educator, trainer &amp; field coordinator openings.</p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-[#C2521A] group-hover:underline">
                      Explore Roles <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigatePage('become-member')}
                    className="group flex flex-col justify-between rounded-2xl border border-[#DFD2BF] bg-[#FFFDF9] p-4 text-left shadow-2xs transition hover:border-[#1B140F] hover:shadow-md"
                  >
                    <div>
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#F3ECE2] text-[#2E231B]">
                        <UserPlus className="h-5 w-5" />
                      </span>
                      <p className="mt-3 font-serif text-base font-bold text-[#1E1610]">Become Member</p>
                      <p className="mt-1 text-xs leading-5 text-[#635347]">Receive official Membership ID &amp; certificate.</p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-[#2E231B] group-hover:underline">
                      Join Now <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                </div>
              </div>

              {/* Latest News & Notices */}
              <div className="overflow-hidden rounded-2xl border border-[#E5D7C3] bg-[#FFFDF9] shadow-xs lg:col-span-5">
                <div className="flex items-center justify-between border-b border-[#EFE5D7] bg-[#1B140F] px-5 py-3.5 text-white">
                  <h2 className="flex items-center gap-2 font-serif text-base font-bold">
                    <Megaphone className="h-4 w-4 text-[#E6B86A]" /> Latest News &amp; Notices
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigatePage('notices')}
                    className="rounded-full bg-[#C2521A] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white hover:bg-[#A54010]"
                  >
                    View All
                  </button>
                </div>
                <div className="p-4">
                  {data.notices.length > 0 ? (
                    <ul className="divide-y divide-[#F0E7DA] text-xs">
                      {data.notices.slice(0, 4).map((n, idx) => (
                        <li key={n.id} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C2521A]" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => navigatePage('notices')}
                              className="text-left font-bold leading-snug text-[#231A14] hover:text-[#C2521A]"
                            >
                              {n.title}
                            </button>
                            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[#7D6B5D]">
                              <span>{dateText(n.publishedAt)}</span>
                              {idx === 0 && (
                                <span className="rounded-full bg-[#C2521A] px-1.5 py-0.5 text-[9px] font-extrabold text-white">NEW</span>
                              )}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="py-4 text-xs text-[#6E5D4F]">Official notices published from Website Management appear here.</p>
                  )}
                </div>
              </div>
            </section>

            {/* 8. Two Responsive Form-Link Tables (Student Login + Separate Volunteer Portal) */}
            <section id="ngo-forms" className="scroll-mt-24 grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="overflow-hidden rounded-2xl border border-[#E5D7C3] bg-[#FFFDF9] shadow-xs">
                <div className="flex items-center justify-between bg-[#1B140F] px-5 py-3.5 text-white">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold">
                    <FileText className="h-4 w-4 text-[#E6B86A]" /> {table1Title}
                  </h2>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">{table1Rows.length}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#EFE5D7] bg-[#FAF6F0] text-[11px] uppercase tracking-wider text-[#6E5D4F]">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Form / Scholarship Name</th>
                        <th className="px-4 py-2.5 font-bold">Last Date</th>
                        <th className="px-4 py-2.5 text-right font-bold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2E9DC]">
                      {table1Rows.length > 0 ? table1Rows.map((row) => (
                        <tr key={row.id} className="hover:bg-[#FAF6F0]">
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#1E1610]">{row.name}</p>
                            <p className="text-[11px] text-[#7D6B5D]">{row.category}</p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-[#5A4B3E]">{row.deadline}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {row.directTarget ? (
                              <button
                                type="button"
                                onClick={() => setDirectApplyTarget(row.directTarget!)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#C2521A] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#A54010]"
                              >
                                {row.actionLabel} <ArrowRight className="h-3 w-3" />
                              </button>
                            ) : (
                              <a href={row.url} {...applyTargetProps} className="inline-flex items-center gap-1 rounded-full bg-[#C2521A] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#A54010]">
                                {row.actionLabel} <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </td>
                        </tr>
                      )) : (
                        <tr>
                          <td colSpan={3} className="px-4 py-6 text-center">
                            <p className="text-xs font-semibold text-[#5A4B3E]">Complete your One Time Registration (OTR) to apply for upcoming scholarships &amp; exams.</p>
                            <button
                              type="button"
                              onClick={() => setDirectApplyTarget({ kind: 'otr', title: `${name} — Student One Time Registration (OTR)` })}
                              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#C2521A] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#A54010]"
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

              <div className="overflow-hidden rounded-2xl border border-[#E5D7C3] bg-[#FFFDF9] shadow-xs">
                <div className="flex items-center justify-between bg-[#1E513B] px-5 py-3.5 text-white">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold">
                    <GraduationCap className="h-4 w-4 text-[#E6B86A]" /> {table2Title}
                  </h2>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">{table2Rows.length}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#EFE5D7] bg-[#FAF6F0] text-[11px] uppercase tracking-wider text-[#6E5D4F]">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Portal / Service Link</th>
                        <th className="px-4 py-2.5 font-bold">Category</th>
                        <th className="px-4 py-2.5 text-right font-bold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2E9DC]">
                      {table2Rows.map((row) => (
                        <tr key={row.id} className="hover:bg-[#FAF6F0]">
                          <td className="px-4 py-3 font-bold text-[#1E1610]">{row.name}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-[#5A4B3E]">{row.category}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {row.directTarget ? (
                              <button
                                type="button"
                                onClick={() => setDirectApplyTarget(row.directTarget!)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#1E513B] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#163D2C]"
                              >
                                {row.actionLabel} <ArrowRight className="h-3 w-3" />
                              </button>
                            ) : (
                              <a href={row.url} {...(row.url === volunteerPortalHref ? {} : applyTargetProps)} className="inline-flex items-center gap-1 rounded-full bg-[#1E513B] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#163D2C]">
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

            {/* 9. Our Guiding Light / Leadership Quote & Staff Strip (Gau Seva Dham Founder Spotlight) */}
            {(staffMembers.length > 0 || data.institute?.head || preview) && (
              <section id="ngo-staff" className="scroll-mt-24 rounded-3xl border border-[#E5D7C3] bg-[#F4ECE0] p-6 sm:p-8">
                <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-5">
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#C2521A]">Our Guiding Light</p>
                    <h2 className="mt-1 font-serif text-2xl font-bold text-[#1E1610]">
                      {data.institute?.head?.name || 'Leadership & Seva Team'}
                    </h2>
                    {data.institute?.head?.designation && (
                      <p className="text-xs font-bold text-[#1E513B]">{data.institute.head.designation}</p>
                    )}
                    <blockquote className="mt-4 rounded-2xl border border-[#E5D7C3] bg-[#FFFDF9] p-4 text-sm italic leading-6 text-[#3D3027] shadow-2xs">
                      <Quote className="mb-1.5 h-5 w-5 text-[#C2521A]" />
                      “Serving with compassion and educating every deserving mind is not charity — it is our shared dharma and responsibility.”
                    </blockquote>
                  </div>

                  <div className="lg:col-span-7">
                    <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-[#5A4B3E]">
                      Our Staff &amp; Committee Members
                    </p>
                    {staffMembers.length > 0 ? (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {staffMembers.slice(0, 6).map((member) => (
                          <div key={member.id} className="flex items-center gap-3 rounded-2xl border border-[#E5D7C3] bg-[#FFFDF9] p-3 shadow-2xs">
                            {member.imageId ? (
                              <img src={mediaUrl(member.imageId)} alt={member.name} loading="lazy" className="h-12 w-12 rounded-full border-2 border-[#E6B86A] object-cover" />
                            ) : (
                              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#FAF0E4] font-serif text-sm font-bold text-[#C2521A]">
                                {initials(member.name)}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-extrabold text-[#1E1610]">{member.name}</p>
                              {member.role && <p className="truncate text-xs font-medium text-[#6E5D4F]">{member.role}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-2xl border border-dashed border-[#D5C5B0] bg-[#FFFDF9] p-4 text-xs text-[#6E5D4F]">
                        Add staff &amp; committee members in Website Management → Staff &amp; Members.
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* 10. Live Website Counter Strip */}
            <section className="overflow-hidden rounded-2xl border border-[#E5D7C3] bg-[#FFFDF9] shadow-xs">
              <div className="flex flex-col items-stretch sm:flex-row">
                <div className="flex shrink-0 items-center gap-2.5 bg-[#1E513B] px-5 py-4 text-white sm:w-52">
                  <BarChart3 className="h-5 w-5 text-[#E6B86A]" />
                  <span className="font-serif text-base font-bold">Website Counter</span>
                </div>
                <div className="grid flex-1 grid-cols-2 divide-x divide-[#F0E7DA] sm:grid-cols-4">
                  <div className="flex items-center gap-2.5 px-4 py-3.5">
                    <FileText className="h-5 w-5 text-[#C2521A]" />
                    <div><p className="text-[10px] font-bold uppercase text-[#7D6B5D]">Active Forms</p><p className="font-serif text-lg font-bold text-[#1E1610]">{table1Rows.length}</p></div>
                  </div>
                  <div className="flex items-center gap-2.5 px-4 py-3.5">
                    <Users className="h-5 w-5 text-[#1E513B]" />
                    <div><p className="text-[10px] font-bold uppercase text-[#7D6B5D]">Verified Volunteers</p><p className="font-serif text-lg font-bold text-[#1E1610]">{verifiedStats?.verifiedVolunteers ?? 0}</p></div>
                  </div>
                  <div className="flex items-center gap-2.5 px-4 py-3.5">
                    <BookOpen className="h-5 w-5 text-[#C2521A]" />
                    <div><p className="text-[10px] font-bold uppercase text-[#7D6B5D]">Projects</p><p className="font-serif text-lg font-bold text-[#1E1610]">{projects.length}</p></div>
                  </div>
                  <div className="flex items-center gap-2.5 px-4 py-3.5">
                    <Eye className="h-5 w-5 text-[#1E513B]" />
                    <div><p className="text-[10px] font-bold uppercase text-[#7D6B5D]">Published Notices</p><p className="font-serif text-lg font-bold text-[#1E1610]">{verifiedStats?.publishedNotices ?? data.notices.length}</p></div>
                  </div>
                </div>
              </div>
            </section>

            {/* 11. Photo Gallery Mosaic */}
            {data.media.gallery.length > 0 && (
              <section id="ngo-gallery" className="scroll-mt-24 space-y-4">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#C2521A]">Seva in Action</p>
                    <h2 className="mt-1 flex items-center gap-2 font-serif text-2xl font-bold text-[#1E1610]">
                      <ImageIcon className="h-5 w-5 text-[#1E513B]" /> Photo Gallery
                    </h2>
                  </div>
                  <button type="button" onClick={() => navigatePage('gallery')} className="text-xs font-extrabold text-[#C2521A] hover:underline">
                    View All ({data.media.gallery.length}) →
                  </button>
                </div>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {data.media.gallery.slice(0, 8).map((id, idx) => (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="group block w-full overflow-hidden rounded-2xl border border-[#E5D7C3] bg-white shadow-2xs"
                      >
                        <img
                          src={mediaUrl(id)}
                          alt={`${name} gallery ${idx + 1}`}
                          loading="lazy"
                          className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* 12. Warm Sanctuary Donation CTA Band (Gau Seva Dham "Your Donation. Their Second Chance.") */}
            <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#1E140E] via-[#3A2012] to-[#1E513B] px-6 py-10 text-center text-white shadow-lg sm:px-12">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-[#E6B86A]">
                Seva Paramo Dharmah
              </p>
              <h2 className="mt-2 font-serif text-2xl font-bold sm:text-4xl">
                Your Contribution. Their Brighter Tomorrow.
              </h2>
              <p className="mx-auto mt-2.5 max-w-2xl text-sm text-[#EADFD1]">
                Every contribution strengthens free education, scholarships, and compassionate community outreach at {name}.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => navigatePage('donate')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#C2521A] px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:bg-[#A54010]"
                >
                  <Heart className="h-4 w-4" /> Donate Now
                </button>
                <a
                  href={volunteerPortalHref}
                  className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white backdrop-blur-xs transition hover:bg-white/20"
                >
                  <HeartHandshake className="h-4 w-4" /> Volunteer With Us
                </a>
                {whatsappRaw && (
                  <a
                    href={`https://wa.me/${whatsappRaw.length === 10 ? `91${whatsappRaw}` : whatsappRaw}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full bg-[#1E513B] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-[#163D2C]"
                  >
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                )}
              </div>
            </section>
          </>
        )}
      </div>

      {/* 13. Dark Sanctuary Multi-Column Footer (Gau Seva Dham inspired) */}
      <footer id="ngo-contact" className="mt-10 scroll-mt-20 bg-[#19120D] text-[#DDD1C2]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <div className="flex items-start gap-3">
              {data.media.logo ? (
                <img src={mediaUrl(data.media.logo)} alt={`${name} logo`} className="h-12 w-12 shrink-0 rounded-full bg-white object-contain p-0.5" />
              ) : (
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#C2521A] font-serif text-base font-bold text-white">{initials(name)}</span>
              )}
              <div>
                <p className="font-serif text-lg font-bold text-white">{name}</p>
                <p className="mt-0.5 text-xs font-semibold text-[#E6B86A]">{tagline}</p>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-xs leading-6 text-[#C4B5A3]">
              {aboutText ? (aboutText.length > 180 ? `${aboutText.slice(0, 177).trim()}…` : aboutText) : missionText}
            </p>
            <div className="mt-4 space-y-1.5 text-xs text-[#D6C8B7]">
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#E6B86A]" />
                <span>{address || 'Address updated via organization profile.'}</span>
              </p>
              {contactPhone && (
                <p className="flex items-center gap-2">
                  <Phone className="h-4 w-4 shrink-0 text-[#E6B86A]" />
                  <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="hover:text-white">{contactPhone}</a>
                </p>
              )}
              {contactEmail && (
                <p className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0 text-[#E6B86A]" />
                  <a href={`mailto:${contactEmail}`} className="break-all hover:text-white">{contactEmail}</a>
                </p>
              )}
            </div>
          </div>

          <div className="text-xs">
            <h3 className="font-serif text-sm font-bold text-white">Quick Links</h3>
            <ul className="mt-3 space-y-2 text-[#C8B9A6]">
              <li><button type="button" onClick={() => navigatePage('about')} className="hover:text-[#E6B86A]">▸ About Us</button></li>
              <li><button type="button" onClick={() => navigatePage('projects')} className="hover:text-[#E6B86A]">▸ Our Campaigns</button></li>
              <li><button type="button" onClick={() => navigatePage('free-education')} className="hover:text-[#E6B86A]">▸ Free Education</button></li>
              <li><button type="button" onClick={() => navigatePage('scholarship')} className="hover:text-[#E6B86A]">▸ Scholarship</button></li>
              <li><button type="button" onClick={() => navigatePage('become-member')} className="hover:text-[#E6B86A]">▸ Become a Member</button></li>
              <li><button type="button" onClick={() => navigatePage('gallery')} className="hover:text-[#E6B86A]">▸ Photo Gallery</button></li>
            </ul>
          </div>

          <div className="text-xs">
            <h3 className="font-serif text-sm font-bold text-white">Portals &amp; Policies</h3>
            <ul className="mt-3 space-y-2 text-[#C8B9A6]">
              <li><a href={studentLoginHref} {...applyTargetProps} className="hover:text-[#E6B86A]">▸ Student Login</a></li>
              <li><a href={volunteerPortalHref} className="hover:text-[#E6B86A]">▸ Volunteer Portal</a></li>
              <li><button type="button" onClick={() => navigatePage('privacy')} className="hover:text-[#E6B86A]">▸ Privacy Policy</button></li>
              <li><button type="button" onClick={() => navigatePage('terms')} className="hover:text-[#E6B86A]">▸ Terms &amp; Refund Policy</button></li>
              <li><button type="button" onClick={() => navigatePage('terms')} className="hover:text-[#E6B86A]">▸ Verify Certificate</button></li>
              <li><button type="button" onClick={() => navigatePage('contact')} className="hover:text-[#E6B86A]">▸ Contact Us</button></li>
            </ul>
          </div>

          <div className="text-xs">
            <h3 className="font-serif text-sm font-bold text-white">Support Our Cause</h3>
            <p className="mt-3 leading-5 text-[#C8B9A6]">
              Contribute securely via verified UPI QR gateway to directly support our educational and welfare initiatives.
            </p>
            <button
              type="button"
              onClick={() => navigatePage('donate')}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#C2521A] px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#A54010]"
            >
              <Heart className="h-3.5 w-3.5" /> Donate Now
            </button>
            {data.institute?.registrationNumber && (
              <p className="mt-3 font-mono text-[10px] text-[#A89784]">
                Reg: {data.institute.registrationNumber}
              </p>
            )}
          </div>
        </div>

        <div className="border-t border-white/10 px-4 py-4 text-xs text-[#B5A593]">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 sm:flex-row">
            <p>© {new Date().getFullYear()} {name}. All Rights Reserved.</p>
            <p className="font-serif text-xs tracking-wide text-[#E6B86A]">|| सेवा परमो धर्मः ||</p>
            {!brandingRemoved && (
              <div className="inline-flex items-center gap-2 font-semibold text-[#EADFD1]">
                <Award className="h-3.5 w-3.5 text-[#E6B86A]" />
                <span>Powered by <strong className="text-white">{companyName}</strong></span>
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
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-[#140E0A]/92 p-4" onClick={() => setLightboxIndex(null)}>
          <button type="button" onClick={() => setLightboxIndex(null)} aria-label="Close" className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white"><X className="h-5 w-5" /></button>
          {data.media.gallery.length > 1 && (
            <>
              <button type="button" onClick={(e) => { e.stopPropagation(); setLightboxIndex((lightboxIndex - 1 + data.media.gallery.length) % data.media.gallery.length); }} aria-label="Previous" className="absolute left-4 rounded-full bg-white/15 p-2.5 text-white"><ChevronLeft className="h-6 w-6" /></button>
              <button type="button" onClick={(e) => { e.stopPropagation(); setLightboxIndex((lightboxIndex + 1) % data.media.gallery.length); }} aria-label="Next" className="absolute right-4 rounded-full bg-white/15 p-2.5 text-white"><ChevronRight className="h-6 w-6" /></button>
            </>
          )}
          <img src={mediaUrl(data.media.gallery[lightboxIndex])} alt={`${name} photo ${lightboxIndex + 1}`} className="max-h-[85vh] max-w-[90vw] rounded-2xl object-contain" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
};

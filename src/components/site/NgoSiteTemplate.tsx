// Dedicated NGO / Social Welfare Foundation Website Template (ET-002 / siteTemplate === 'ngo').
// Modern institutional non-profit design inspired by UDGI Foundation (udgifoundation.org/donate)
// with default ELTNOY brand palette (Primary #351078, Secondary #5126A5, Accent Green #15945B)
// dynamically customizable via Website Management -> Theme & Photos (--ngo-primary, --ngo-secondary, --ngo-accent).
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, Award, BarChart3, BookOpen, Briefcase, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  ExternalLink, Eye, FileText, GraduationCap, Heart, HeartHandshake, Home, Image as ImageIcon,
  Leaf, LogIn, Mail, MapPin, Megaphone, Menu, MessageCircle, Phone, Quote, ShieldCheck, Sparkles, Sprout,
  Target, UserPlus, Users, Wrench, X,
} from 'lucide-react';
import type { SiteData } from './InstituteSite';
import { dateText } from '../../utils/settingsView';
import { resolveWebsiteTheme } from '../../utils/websiteBuilder';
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

const QUICK_DONATE_TIERS = [
  { amount: '500', label: '₹500', impact: 'Provides notebooks & learning kit for 1 student' },
  { amount: '1000', label: '₹1,000', impact: 'Supports 1 month of digital & tuition learning' },
  { amount: '2500', label: '₹2,500', impact: 'Sponsors a deserving student scholarship exam' },
  { amount: '5000', label: '₹5,000', impact: 'Funds community education & skill workshop' },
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
  const [quickDonateAmount, setQuickDonateAmount] = useState<string>('1000');
  const [initialDonateAmount, setInitialDonateAmount] = useState<string>('');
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
  const theme = resolveWebsiteTheme(cms?.theme);
  const themeVars = {
    '--ngo-primary': theme.primaryColor,
    '--ngo-secondary': theme.secondaryColor,
    '--ngo-accent': theme.accentColor,
  } as React.CSSProperties;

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
  const tagline = cms?.tagline?.trim() || data.site.tagline || 'Education • Empowerment • Innovation';
  const aboutText = cms?.about?.trim() || data.site.about || '';
  const missionText = cms?.mission?.trim() || aboutText || 'To provide quality education, equal opportunities, and compassionate social support to every section of society.';
  const visionText = cms?.vision?.trim() || 'An inclusive society where every deserving student and family thrives with education, skills, and dignity.';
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

  const navigatePage = (nextPage: NgoPageId, presetDonate?: string) => {
    if (presetDonate !== undefined) {
      setInitialDonateAmount(presetDonate);
    }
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
  const heroHeading = hero?.heading?.trim() || 'Empowering Communities Through';
  const heroHighlight = hero?.highlightWord?.trim() || 'Education, Innovation & Impact';
  const heroDesc = hero?.description?.trim()
    || (aboutText ? (aboutText.length > 190 ? `${aboutText.slice(0, 187).trim()}…` : aboutText) : 'A registered non-profit foundation building transparent pathways for free education, scholarships, women empowerment, and sustainable community upliftment.');
  const heroImageSrc = hero?.imageId
    ? mediaUrl(hero.imageId)
    : data.media.banner
      ? mediaUrl(data.media.banner)
      : '/assets/mission-students.png';

  const missionImageSrc = theme.missionImageId
    ? mediaUrl(theme.missionImageId)
    : data.media.gallery[0]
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

  const heroStats = impactMetrics.length >= 2
    ? impactMetrics.slice(0, 4)
    : [
      { value: String(table1Rows.length || 1), label: 'Active Initiatives' },
      { value: String(verifiedStats?.approvedScholarships ?? 0), label: 'Scholarships Approved' },
      { value: String(verifiedStats?.verifiedVolunteers ?? 0), label: 'Verified Volunteers' },
      { value: String(projects.length || focusAreas.length), label: 'Core Programmes' },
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
  const selectedQuickTier = QUICK_DONATE_TIERS.find((t) => t.amount === quickDonateAmount) ?? QUICK_DONATE_TIERS[1];

  return (
    <div id="ngo-top" style={themeVars} className="min-h-screen bg-[#F7F8FC] text-[#201A3B] antialiased">
      {preview && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-amber-950">
          Live Preview (ELTNOY Institutional NGO Design · ET-002) —{' '}
          {brandingRemoved
            ? 'White-Label active (ELTNOY branding removed).'
            : 'Default ELTNOY Technology Pvt Ltd branding active (removable via ₹20,000 White-Label).'}
        </div>
      )}

      {/* 1. Institutional Statutory & Contact Utility Bar (UDGI Foundation inspired) */}
      <div
        className="px-4 py-2 text-[11px] text-white/90"
        style={{ background: 'linear-gradient(90deg, var(--ngo-primary), var(--ngo-secondary))' }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
              <ShieldCheck className="h-3 w-3 text-emerald-300" /> Registered Non-Profit
            </span>
            {data.institute?.registrationNumber && (
              <span className="hidden rounded-full border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-[10px] text-white/95 sm:inline">
                Reg: {data.institute.registrationNumber}
              </span>
            )}
            {locationBadge && (
              <span className="hidden items-center gap-1 text-white/80 md:inline-flex">
                <MapPin className="h-3 w-3" /> {locationBadge}
              </span>
            )}
            {!brandingRemoved && (
              <span className="hidden text-white/75 lg:inline">· Powered by {companyName}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {contactPhone && (
              <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="inline-flex items-center gap-1 font-semibold hover:text-white">
                <Phone className="h-3 w-3 text-emerald-300" /> {contactPhone}
              </a>
            )}
            {contactEmail && (
              <a href={`mailto:${contactEmail}`} className="hidden items-center gap-1 font-semibold hover:text-white sm:inline-flex">
                <Mail className="h-3 w-3 text-emerald-300" /> {contactEmail}
              </a>
            )}
            <button
              type="button"
              onClick={() => navigatePage('terms')}
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-extrabold text-white transition hover:bg-white/25"
            >
              <CheckCircle2 className="h-3 w-3 text-emerald-300" /> Verify Certificate
            </button>
            {socialEntries.length > 0 && (
              <div className="hidden items-center gap-1 sm:flex">
                {socialEntries.map(([k, url]) => (
                  <a key={k} href={url} target="_blank" rel="noopener noreferrer" className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase text-white hover:bg-white/30">
                    {k === 'x' ? 'X' : k.slice(0, 2)}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Clean Sticky Institutional Header */}
      <header className="sticky top-0 z-30 border-b border-[#E4E1EF] bg-white/95 shadow-2xs backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          {/* Brand Identity */}
          <button type="button" onClick={() => navigatePage('home')} className="flex min-w-0 items-center gap-3 text-left">
            {data.media.logo ? (
              <img src={mediaUrl(data.media.logo)} alt={`${name} logo`} className="h-12 w-12 shrink-0 rounded-xl border border-[#E4E1EF] bg-white object-contain p-1 shadow-2xs" />
            ) : (
              <span
                className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-base font-black text-white shadow-xs"
                style={{ background: 'linear-gradient(135deg, var(--ngo-primary), var(--ngo-secondary))' }}
              >
                {initials(name)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold leading-tight tracking-tight text-[#201A3B] sm:text-lg">{title}</p>
              <p className="mt-0.5 truncate text-[11px] font-bold tracking-wide" style={{ color: 'var(--ngo-accent)' }}>{tagline}</p>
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
                  style={isCurrent ? { color: 'var(--ngo-primary)', backgroundColor: 'rgba(53, 16, 120, 0.08)' } : undefined}
                  className={isCurrent
                    ? 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-extrabold transition'
                    : 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-[#201A3B]'}
                >
                  {targetPage === 'home' && <Home className="h-3.5 w-3.5" />}
                  {tab.label}
                </a>
              );
            })}
          </nav>

          {/* Right Pill CTAs: Donate Now (Accent Green) + Login Dropdown (Primary Purple) */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigatePage('donate')}
              style={{ backgroundColor: 'var(--ngo-accent)' }}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110 ${activePage === 'donate' ? 'ring-2 ring-emerald-300 ring-offset-1' : ''}`}
            >
              <Heart className="h-3.5 w-3.5" /> Donate Now
            </button>

            <div className="relative" ref={loginMenuRef}>
              <button
                type="button"
                onClick={() => setLoginMenuOpen((v) => !v)}
                aria-expanded={loginMenuOpen}
                aria-haspopup="menu"
                style={{ backgroundColor: 'var(--ngo-primary)' }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110"
              >
                <LogIn className="h-3.5 w-3.5" /> Login <ChevronDown className={`h-3.5 w-3.5 transition ${loginMenuOpen ? 'rotate-180' : ''}`} />
              </button>
              {loginMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-[#E4E1EF] bg-white py-1.5 text-[#201A3B] shadow-xl"
                >
                  <a
                    role="menuitem"
                    href={studentLoginHref}
                    {...applyTargetProps}
                    onClick={() => setLoginMenuOpen(false)}
                    className="flex items-start gap-2.5 px-4 py-2.5 transition hover:bg-[#F7F8FC]"
                  >
                    <GraduationCap className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--ngo-primary)' }} />
                    <span>
                      <span className="block text-xs font-extrabold text-[#201A3B]">Student / Member Login</span>
                      <span className="block text-[11px] text-slate-500">Dashboard, admit cards &amp; results</span>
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
                    className="flex w-full items-start gap-2.5 border-t border-slate-100 px-4 py-2.5 text-left transition hover:bg-[#F7F8FC]"
                  >
                    <UserPlus className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--ngo-secondary)' }} />
                    <span>
                      <span className="block text-xs font-extrabold text-[#201A3B]">New Registration (OTR)</span>
                      <span className="block text-[11px] text-slate-500">One-time registration for all forms</span>
                    </span>
                  </button>
                  <a
                    role="menuitem"
                    href={volunteerPortalHref}
                    onClick={() => setLoginMenuOpen(false)}
                    className="flex items-start gap-2.5 border-t border-slate-100 px-4 py-2.5 transition hover:bg-emerald-50/70"
                  >
                    <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--ngo-accent)' }} />
                    <span>
                      <span className="block text-xs font-extrabold text-[#201A3B]">Volunteer Portal Login</span>
                      <span className="block text-[11px] text-slate-500">Assignments &amp; volunteer certificates</span>
                    </span>
                  </a>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle menu"
              className="inline-flex rounded-xl border border-[#E4E1EF] bg-[#F7F8FC] p-2 text-[#201A3B] xl:hidden"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileNavOpen && (
          <div className="border-t border-[#E4E1EF] bg-[#F7F8FC] px-4 py-3 xl:hidden">
            <div className="flex flex-wrap gap-2">
              {navTabs.map((tab) => {
                const targetPage = mapHrefToPage(tab.href, tab.id);
                const isCurrent = targetPage ? activePage === targetPage : false;
                return (
                  <a
                    key={tab.id}
                    href={tab.href}
                    onClick={handleNavClick(tab)}
                    style={isCurrent ? { backgroundColor: 'var(--ngo-primary)' } : undefined}
                    className={isCurrent
                      ? 'inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs'
                      : 'inline-flex items-center gap-1 rounded-full border border-[#E4E1EF] bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-300'}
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
                style={{ backgroundColor: 'var(--ngo-secondary)' }}
                className="rounded-full px-3.5 py-1.5 text-xs font-bold text-white"
              >
                New Registration (OTR)
              </button>
              <a href={studentLoginHref} {...applyTargetProps} style={{ backgroundColor: 'var(--ngo-primary)' }} className="rounded-full px-3.5 py-1.5 text-xs font-bold text-white">Student Login</a>
              <a href={volunteerPortalHref} style={{ borderColor: 'var(--ngo-accent)', color: 'var(--ngo-accent)' }} className="rounded-full border bg-white px-3.5 py-1.5 text-xs font-bold">Volunteer Login</a>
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
            initialDonateAmount={initialDonateAmount}
            onNavigatePage={navigatePage}
            onOpenLightbox={setLightboxIndex}
            onOpenDirectApply={setDirectApplyTarget}
          />
        ) : (
          <>
            {/* 3. UDGI Foundation Inspired Institutional Split Hero + Embedded Quick Donate Card */}
            <section className="space-y-5">
              <div
                className="relative overflow-hidden rounded-3xl shadow-xl"
                style={{ background: 'linear-gradient(135deg, var(--ngo-primary) 0%, var(--ngo-secondary) 65%, #1A103D 100%)' }}
              >
                {/* Soft Background Texture Photo */}
                <img
                  src={heroImageSrc}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-15 mix-blend-luminosity"
                />
                <div className="relative z-10 grid grid-cols-1 items-center gap-8 px-6 py-10 sm:px-10 lg:grid-cols-12 lg:px-12 lg:py-12">
                  {/* Left: Institutional Headline & CTAs */}
                  <div className="space-y-5 lg:col-span-7">
                    <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white backdrop-blur-xs">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                      <span>{locationBadge ? `${name} · ${locationBadge}` : name}</span>
                    </div>

                    <h1 className="text-3xl font-black leading-[1.12] tracking-tight text-white sm:text-5xl">
                      <span className="block">{heroHeading}</span>
                      <span className="mt-1.5 block text-emerald-300">{heroHighlight}</span>
                    </h1>

                    <p className="max-w-xl text-sm leading-7 text-white/85 sm:text-base">
                      {heroDesc}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => navigatePage('donate', quickDonateAmount)}
                        style={{ backgroundColor: 'var(--ngo-accent)' }}
                        className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-lg transition hover:brightness-110"
                      >
                        <Heart className="h-4 w-4" /> Support Our Mission
                      </button>
                      <button
                        type="button"
                        onClick={() => navigatePage('projects')}
                        className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white backdrop-blur-xs transition hover:bg-white/20"
                      >
                        {hero?.primaryCtaLabel?.trim() || 'Explore Programs'} <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigatePage('scholarship')}
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-extrabold uppercase tracking-wider shadow-sm transition hover:bg-slate-100"
                        style={{ color: 'var(--ngo-primary)' }}
                      >
                        <GraduationCap className="h-4 w-4" /> Scholarship Portal
                      </button>
                    </div>

                    {/* Compliance & Transparency Strip */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-[11px] font-bold text-white/80">
                      <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> Verified Non-Profit</span>
                      <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-300" /> Direct UPI Wallet Credit</span>
                      <span className="inline-flex items-center gap-1.5"><Award className="h-3.5 w-3.5 text-emerald-300" /> Transparent Impact Ledger</span>
                    </div>
                  </div>

                  {/* Right: UDGI-Style Quick Donate & Impact Card */}
                  <div className="lg:col-span-5">
                    <div className="overflow-hidden rounded-2xl border border-white/20 bg-white text-[#201A3B] shadow-2xl">
                      <div className="relative h-40 w-full overflow-hidden">
                        <img src={heroImageSrc} alt={`${name} community impact`} className="h-full w-full object-cover" />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#201A3B]/80 via-[#201A3B]/20 to-transparent" />
                        <div className="absolute inset-x-4 bottom-3 flex items-center justify-between text-white">
                          <span className="text-xs font-extrabold tracking-wide">Make an Instant Impact</span>
                          <span className="rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase text-white" style={{ backgroundColor: 'var(--ngo-accent)' }}>
                            100% Direct
                          </span>
                        </div>
                      </div>
                      <div className="space-y-4 p-5">
                        <div>
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Select Contribution Amount</p>
                          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {QUICK_DONATE_TIERS.map((tier) => {
                              const active = quickDonateAmount === tier.amount;
                              return (
                                <button
                                  key={tier.amount}
                                  type="button"
                                  onClick={() => setQuickDonateAmount(tier.amount)}
                                  style={active ? { borderColor: 'var(--ngo-accent)', backgroundColor: 'rgba(21, 148, 91, 0.08)', color: 'var(--ngo-accent)' } : undefined}
                                  className={active
                                    ? 'rounded-xl border-2 py-2 text-xs font-black shadow-2xs transition'
                                    : 'rounded-xl border border-[#E4E1EF] bg-[#F7F8FC] py-2 text-xs font-bold text-slate-700 hover:border-slate-300'}
                                >
                                  {tier.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="rounded-xl border border-[#E4E1EF] bg-[#F7F8FC] px-3.5 py-2.5 text-xs text-slate-700">
                          <span className="font-extrabold" style={{ color: 'var(--ngo-primary)' }}>Impact: </span>
                          {selectedQuickTier.impact}
                        </div>

                        <button
                          type="button"
                          onClick={() => navigatePage('donate', quickDonateAmount)}
                          style={{ backgroundColor: 'var(--ngo-accent)' }}
                          className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-xs font-black uppercase tracking-wider text-white shadow-md transition hover:brightness-110"
                        >
                          <Heart className="h-4 w-4" /> Donate ₹{Number(quickDonateAmount).toLocaleString('en-IN')} Now <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4-Column Institutional Impact Metrics Bar */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {heroStats.map((metric, idx) => (
                  <div
                    key={`${metric.label}-${idx}`}
                    className="rounded-2xl border border-[#E4E1EF] bg-white px-5 py-4 text-center shadow-2xs transition hover:shadow-md"
                  >
                    <p
                      className="text-2xl font-black tracking-tight sm:text-3xl"
                      style={{ color: idx % 2 === 0 ? 'var(--ngo-primary)' : 'var(--ngo-accent)' }}
                    >
                      {metric.value}
                    </p>
                    <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">{metric.label}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 4. Institutional Profile & Pillars (Our Mission) */}
            <section id="ngo-mission" className="scroll-mt-24 grid grid-cols-1 items-center gap-8 rounded-3xl border border-[#E4E1EF] bg-white p-6 shadow-xs sm:p-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <div className="relative overflow-hidden rounded-2xl border border-[#E4E1EF] shadow-md">
                  <img src={missionImageSrc} alt={`${name} mission`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#150D2E]/90 via-[#150D2E]/40 to-transparent px-4 py-3 text-white">
                    <p className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-300">{tagline}</p>
                  </div>
                </div>
                {trustBadges.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    {trustBadges.slice(0, 3).map((b) => (
                      <div key={b.id} className="flex items-center gap-2 rounded-xl border border-[#E4E1EF] bg-[#F7F8FC] px-3 py-2">
                        <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--ngo-accent)' }} />
                        <div>
                          <p className="text-[11px] font-extrabold text-[#201A3B]">{b.title}</p>
                          {b.subtitle && <p className="font-mono text-[10px] text-slate-500">{b.subtitle}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-7">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.2em]" style={{ color: 'var(--ngo-accent)' }}>
                  Institutional Profile
                </p>
                <h2 className="mt-1.5 flex items-center gap-2.5 text-2xl font-black tracking-tight text-[#201A3B] sm:text-3xl">
                  <Target className="h-6 w-6" style={{ color: 'var(--ngo-primary)' }} /> Our Mission
                </h2>
                <p className="mt-3 text-sm leading-7 text-slate-600 sm:text-base">{missionText}</p>

                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    { title: 'Vision', text: visionText },
                    { title: 'Strategic Approach', text: 'Combining free education, merit scholarships, and structured grassroots outreach for measurable upliftment.' },
                    { title: 'Governance & Transparency', text: 'Verified digital records for every beneficiary, volunteer certificate, and donor contribution.' },
                    { title: 'Community Promise', text: 'Every student and family is served with dignity, equal opportunity, and lifelong guidance.' },
                  ].map((pillar) => (
                    <div key={pillar.title} className="rounded-2xl border border-[#E4E1EF] bg-[#F7F8FC] p-4">
                      <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--ngo-primary)' }}>{pillar.title}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-600">{pillar.text}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => navigatePage('about')}
                    style={{ backgroundColor: 'var(--ngo-primary)' }}
                    className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:brightness-110"
                  >
                    Read Our Story <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePage('impact')}
                    className="inline-flex items-center gap-2 rounded-full border border-[#E4E1EF] bg-white px-5 py-2.5 text-xs font-extrabold text-[#201A3B] transition hover:bg-[#F7F8FC]"
                  >
                    View Impact Report <BarChart3 className="h-3.5 w-3.5" style={{ color: 'var(--ngo-accent)' }} />
                  </button>
                </div>
              </div>
            </section>

            {/* 5. Focus Areas — 8-Card Modern Grid */}
            <section className="space-y-5">
              <div className="mx-auto max-w-2xl text-center">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.2em]" style={{ color: 'var(--ngo-accent)' }}>Our Program Areas</p>
                <h2 className="mt-1 text-2xl font-black tracking-tight text-[#201A3B] sm:text-3xl">
                  Structured Impact Across Core Initiatives
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  Focused grassroots programs spanning education, scholarships, livelihood skills, and community welfare.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {focusAreas.slice(0, 8).map((label, idx) => (
                  <div
                    key={`${label}-${idx}`}
                    className="group flex items-center gap-3 rounded-2xl border border-[#E4E1EF] bg-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <span
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white shadow-2xs transition group-hover:scale-105"
                      style={{ backgroundColor: idx % 2 === 0 ? 'var(--ngo-primary)' : 'var(--ngo-accent)' }}
                    >
                      <FocusIcon idx={idx} className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-bold leading-snug text-[#201A3B] sm:text-sm">{label}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* 6. Our Major Projects / Featured Campaigns */}
            {(projects.length > 0 || preview) && (
              <section id="ngo-projects" className="scroll-mt-24 space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.2em]" style={{ color: 'var(--ngo-accent)' }}>Active Campaigns</p>
                    <h2 className="mt-1 text-2xl font-black tracking-tight text-[#201A3B] sm:text-3xl">
                      Our Major Projects
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigatePage('projects')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E1EF] bg-white px-4 py-2 text-xs font-extrabold text-[#201A3B] hover:bg-[#F7F8FC]"
                  >
                    View All Campaigns <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {featuredProject ? (
                  <div className="space-y-5">
                    {/* Featured Campaign Spotlight */}
                    <article className="grid grid-cols-1 overflow-hidden rounded-3xl border border-[#E4E1EF] bg-white shadow-sm lg:grid-cols-12">
                      <div className="relative lg:col-span-5">
                        <img
                          src={featuredProject.imageId ? mediaUrl(featuredProject.imageId) : '/assets/eltnoy-hero-campus.jpg'}
                          alt={featuredProject.title}
                          loading="lazy"
                          className="h-64 w-full object-cover lg:h-full"
                        />
                        <span
                          className="absolute left-4 top-4 rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm"
                          style={{ backgroundColor: 'var(--ngo-accent)' }}
                        >
                          Featured Campaign
                        </span>
                      </div>
                      <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
                        <div>
                          <h3 className="text-2xl font-black text-[#201A3B]">{featuredProject.title}</h3>
                          <p className="mt-2.5 text-sm leading-7 text-slate-600">
                            {featuredProject.description || 'Sustaining education, community support, and transparent welfare outreach for deserving beneficiaries.'}
                          </p>
                        </div>
                        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                          <button
                            type="button"
                            onClick={() => navigatePage('donate')}
                            style={{ backgroundColor: 'var(--ngo-accent)' }}
                            className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:brightness-110"
                          >
                            Support This Campaign <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigatePage('projects')}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E1EF] bg-[#F7F8FC] px-5 py-2.5 text-xs font-extrabold text-[#201A3B] hover:bg-slate-100"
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
                            className="flex flex-col overflow-hidden rounded-2xl border border-[#E4E1EF] bg-white shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
                          >
                            <img
                              src={proj.imageId ? mediaUrl(proj.imageId) : '/assets/eltnoy-hero-campus.jpg'}
                              alt={proj.title}
                              loading="lazy"
                              className="aspect-[16/10] w-full object-cover"
                            />
                            <div className="flex flex-1 flex-col justify-between p-4">
                              <div>
                                <span
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-white"
                                  style={{ backgroundColor: 'var(--ngo-primary)' }}
                                >
                                  <FocusIcon idx={idx + 1} />
                                </span>
                                <h3 className="mt-2 text-base font-extrabold leading-snug text-[#201A3B]">{proj.title}</h3>
                                {proj.description && <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-slate-600">{proj.description}</p>}
                              </div>
                              <button
                                type="button"
                                onClick={() => navigatePage('projects')}
                                style={{ color: 'var(--ngo-primary)' }}
                                className="mt-4 inline-flex w-fit items-center gap-1 text-xs font-extrabold hover:underline"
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
                  <p className="rounded-2xl border border-dashed border-[#E4E1EF] bg-white p-6 text-center text-sm text-slate-500">
                    Add your major projects in Website Management → Visual Website Editor → Projects.
                  </p>
                )}
              </section>
            )}

            {/* 7. Get Involved Cards + Latest Notices */}
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.2em]" style={{ color: 'var(--ngo-accent)' }}>Get Involved</p>
                <h2 className="text-2xl font-black text-[#201A3B]">Join Our Mission &amp; Programmes</h2>
                <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => navigatePage('scholarship')}
                    className="group flex flex-col justify-between rounded-2xl border border-[#E4E1EF] bg-white p-4 text-left shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div>
                      <span className="grid h-10 w-10 place-items-center rounded-xl text-white" style={{ backgroundColor: 'var(--ngo-primary)' }}>
                        <GraduationCap className="h-5 w-5" />
                      </span>
                      <p className="mt-3 text-base font-extrabold text-[#201A3B]">Apply Scholarship</p>
                      <p className="mt-1 text-xs leading-5 text-slate-600">Scholarship portal &amp; Student OTR registration.</p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold group-hover:underline" style={{ color: 'var(--ngo-primary)' }}>
                      Open Portal <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigatePage('apply-job')}
                    className="group flex flex-col justify-between rounded-2xl border border-[#E4E1EF] bg-white p-4 text-left shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div>
                      <span className="grid h-10 w-10 place-items-center rounded-xl text-white" style={{ backgroundColor: 'var(--ngo-accent)' }}>
                        <Briefcase className="h-5 w-5" />
                      </span>
                      <p className="mt-3 text-base font-extrabold text-[#201A3B]">Apply Job</p>
                      <p className="mt-1 text-xs leading-5 text-slate-600">Educator, trainer &amp; field coordinator openings.</p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold group-hover:underline" style={{ color: 'var(--ngo-accent)' }}>
                      Explore Roles <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigatePage('become-member')}
                    className="group flex flex-col justify-between rounded-2xl border border-[#E4E1EF] bg-white p-4 text-left shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div>
                      <span className="grid h-10 w-10 place-items-center rounded-xl text-white" style={{ backgroundColor: 'var(--ngo-secondary)' }}>
                        <UserPlus className="h-5 w-5" />
                      </span>
                      <p className="mt-3 text-base font-extrabold text-[#201A3B]">Become Member</p>
                      <p className="mt-1 text-xs leading-5 text-slate-600">Receive official Membership ID &amp; certificate.</p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold group-hover:underline" style={{ color: 'var(--ngo-secondary)' }}>
                      Join Now <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                </div>
              </div>

              {/* Latest News & Notices */}
              <div className="overflow-hidden rounded-2xl border border-[#E4E1EF] bg-white shadow-xs lg:col-span-5">
                <div
                  className="flex items-center justify-between px-5 py-3.5 text-white"
                  style={{ background: 'linear-gradient(90deg, var(--ngo-primary), var(--ngo-secondary))' }}
                >
                  <h2 className="flex items-center gap-2 text-sm font-extrabold">
                    <Megaphone className="h-4 w-4 text-emerald-300" /> Latest News &amp; Notices
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigatePage('notices')}
                    style={{ backgroundColor: 'var(--ngo-accent)' }}
                    className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white hover:brightness-110"
                  >
                    View All
                  </button>
                </div>
                <div className="p-4">
                  {data.notices.length > 0 ? (
                    <ul className="divide-y divide-slate-100 text-xs">
                      {data.notices.slice(0, 4).map((n, idx) => (
                        <li key={n.id} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: 'var(--ngo-accent)' }} aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => navigatePage('notices')}
                              className="text-left font-bold leading-snug text-[#201A3B] hover:underline"
                            >
                              {n.title}
                            </button>
                            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-500">
                              <span>{dateText(n.publishedAt)}</span>
                              {idx === 0 && (
                                <span className="rounded-full px-1.5 py-0.5 text-[9px] font-extrabold text-white" style={{ backgroundColor: 'var(--ngo-accent)' }}>NEW</span>
                              )}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="py-4 text-xs text-slate-500">Official notices published from Website Management appear here.</p>
                  )}
                </div>
              </div>
            </section>

            {/* 8. Two Responsive Form-Link Tables (Preserving ELTNOY Direct Apply & Volunteer Portal) */}
            <section id="ngo-forms" className="scroll-mt-24 grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="overflow-hidden rounded-2xl border border-[#E4E1EF] bg-white shadow-xs">
                <div
                  className="flex items-center justify-between px-5 py-3.5 text-white"
                  style={{ background: 'linear-gradient(90deg, var(--ngo-primary), var(--ngo-secondary))' }}
                >
                  <h2 className="flex items-center gap-2 text-sm font-extrabold">
                    <FileText className="h-4 w-4 text-emerald-300" /> {table1Title}
                  </h2>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">{table1Rows.length}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E4E1EF] bg-[#F7F8FC] text-[11px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Form / Scholarship Name</th>
                        <th className="px-4 py-2.5 font-bold">Last Date</th>
                        <th className="px-4 py-2.5 text-right font-bold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {table1Rows.length > 0 ? table1Rows.map((row) => (
                        <tr key={row.id} className="hover:bg-[#F7F8FC]">
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#201A3B]">{row.name}</p>
                            <p className="text-[11px] text-slate-500">{row.category}</p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-600">{row.deadline}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {row.directTarget ? (
                              <button
                                type="button"
                                onClick={() => setDirectApplyTarget(row.directTarget!)}
                                style={{ backgroundColor: 'var(--ngo-primary)' }}
                                className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-bold text-white hover:brightness-110"
                              >
                                {row.actionLabel} <ArrowRight className="h-3 w-3" />
                              </button>
                            ) : (
                              <a href={row.url} {...applyTargetProps} style={{ backgroundColor: 'var(--ngo-primary)' }} className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-bold text-white hover:brightness-110">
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
                              onClick={() => setDirectApplyTarget({ kind: 'otr', title: `${name} — Student One Time Registration (OTR)` })}
                              style={{ backgroundColor: 'var(--ngo-primary)' }}
                              className="mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:brightness-110"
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

              <div className="overflow-hidden rounded-2xl border border-[#E4E1EF] bg-white shadow-xs">
                <div
                  className="flex items-center justify-between px-5 py-3.5 text-white"
                  style={{ backgroundColor: 'var(--ngo-accent)' }}
                >
                  <h2 className="flex items-center gap-2 text-sm font-extrabold">
                    <GraduationCap className="h-4 w-4 text-white" /> {table2Title}
                  </h2>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">{table2Rows.length}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E4E1EF] bg-[#F7F8FC] text-[11px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Portal / Service Link</th>
                        <th className="px-4 py-2.5 font-bold">Category</th>
                        <th className="px-4 py-2.5 text-right font-bold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {table2Rows.map((row) => (
                        <tr key={row.id} className="hover:bg-[#F7F8FC]">
                          <td className="px-4 py-3 font-bold text-[#201A3B]">{row.name}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">{row.category}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {row.directTarget ? (
                              <button
                                type="button"
                                onClick={() => setDirectApplyTarget(row.directTarget!)}
                                style={{ backgroundColor: 'var(--ngo-accent)' }}
                                className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-bold text-white hover:brightness-110"
                              >
                                {row.actionLabel} <ArrowRight className="h-3 w-3" />
                              </button>
                            ) : (
                              <a href={row.url} {...(row.url === volunteerPortalHref ? {} : applyTargetProps)} style={{ backgroundColor: 'var(--ngo-accent)' }} className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-bold text-white hover:brightness-110">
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

            {/* 9. Leadership & Committee Members */}
            {(staffMembers.length > 0 || data.institute?.head || preview) && (
              <section id="ngo-staff" className="scroll-mt-24 rounded-3xl border border-[#E4E1EF] bg-white p-6 shadow-xs sm:p-8">
                <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-5">
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.2em]" style={{ color: 'var(--ngo-accent)' }}>Leadership</p>
                    <h2 className="mt-1 text-2xl font-black text-[#201A3B]">
                      {data.institute?.head?.name || 'Leadership & Governance Team'}
                    </h2>
                    {data.institute?.head?.designation && (
                      <p className="text-xs font-bold" style={{ color: 'var(--ngo-primary)' }}>{data.institute.head.designation}</p>
                    )}
                    <blockquote className="mt-4 rounded-2xl border border-[#E4E1EF] bg-[#F7F8FC] p-4 text-sm italic leading-6 text-slate-700">
                      <Quote className="mb-1.5 h-5 w-5" style={{ color: 'var(--ngo-primary)' }} />
                      “Transparent governance and accessible education create generational impact for every family we serve.”
                    </blockquote>
                  </div>

                  <div className="lg:col-span-7">
                    <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Our Staff &amp; Committee Members
                    </p>
                    {staffMembers.length > 0 ? (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {staffMembers.slice(0, 6).map((member) => (
                          <div key={member.id} className="flex items-center gap-3 rounded-2xl border border-[#E4E1EF] bg-[#F7F8FC] p-3">
                            {member.imageId ? (
                              <img src={mediaUrl(member.imageId)} alt={member.name} loading="lazy" className="h-12 w-12 rounded-full border-2 border-white object-cover shadow-xs" />
                            ) : (
                              <span
                                className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-sm font-extrabold text-white"
                                style={{ backgroundColor: 'var(--ngo-primary)' }}
                              >
                                {initials(member.name)}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-extrabold text-[#201A3B]">{member.name}</p>
                              {member.role && <p className="truncate text-xs font-medium text-slate-500">{member.role}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-2xl border border-dashed border-[#E4E1EF] bg-[#F7F8FC] p-4 text-xs text-slate-500">
                        Add staff &amp; committee members in Website Management → Staff &amp; Members.
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* 10. Live Website Counter Strip */}
            <section className="overflow-hidden rounded-2xl border border-[#E4E1EF] bg-white shadow-xs">
              <div className="flex flex-col items-stretch sm:flex-row">
                <div
                  className="flex shrink-0 items-center gap-2.5 px-5 py-4 text-white sm:w-52"
                  style={{ background: 'linear-gradient(135deg, var(--ngo-primary), var(--ngo-secondary))' }}
                >
                  <BarChart3 className="h-5 w-5 text-emerald-300" />
                  <span className="text-base font-extrabold">Website Counter</span>
                </div>
                <div className="grid flex-1 grid-cols-2 divide-x divide-slate-100 sm:grid-cols-4">
                  <div className="flex items-center gap-2.5 px-4 py-3.5">
                    <FileText className="h-5 w-5" style={{ color: 'var(--ngo-primary)' }} />
                    <div><p className="text-[10px] font-bold uppercase text-slate-500">Active Forms</p><p className="text-lg font-black text-[#201A3B]">{table1Rows.length}</p></div>
                  </div>
                  <div className="flex items-center gap-2.5 px-4 py-3.5">
                    <Users className="h-5 w-5" style={{ color: 'var(--ngo-accent)' }} />
                    <div><p className="text-[10px] font-bold uppercase text-slate-500">Verified Volunteers</p><p className="text-lg font-black text-[#201A3B]">{verifiedStats?.verifiedVolunteers ?? 0}</p></div>
                  </div>
                  <div className="flex items-center gap-2.5 px-4 py-3.5">
                    <BookOpen className="h-5 w-5" style={{ color: 'var(--ngo-secondary)' }} />
                    <div><p className="text-[10px] font-bold uppercase text-slate-500">Projects</p><p className="text-lg font-black text-[#201A3B]">{projects.length}</p></div>
                  </div>
                  <div className="flex items-center gap-2.5 px-4 py-3.5">
                    <Eye className="h-5 w-5" style={{ color: 'var(--ngo-accent)' }} />
                    <div><p className="text-[10px] font-bold uppercase text-slate-500">Published Notices</p><p className="text-lg font-black text-[#201A3B]">{verifiedStats?.publishedNotices ?? data.notices.length}</p></div>
                  </div>
                </div>
              </div>
            </section>

            {/* 11. Photo Gallery Mosaic */}
            {data.media.gallery.length > 0 && (
              <section id="ngo-gallery" className="scroll-mt-24 space-y-4">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.2em]" style={{ color: 'var(--ngo-accent)' }}>Field Impact</p>
                    <h2 className="mt-1 flex items-center gap-2 text-2xl font-black text-[#201A3B]">
                      <ImageIcon className="h-5 w-5" style={{ color: 'var(--ngo-primary)' }} /> Photo Gallery
                    </h2>
                  </div>
                  <button type="button" onClick={() => navigatePage('gallery')} style={{ color: 'var(--ngo-primary)' }} className="text-xs font-extrabold hover:underline">
                    View All ({data.media.gallery.length}) →
                  </button>
                </div>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {data.media.gallery.slice(0, 8).map((id, idx) => (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="group block w-full overflow-hidden rounded-2xl border border-[#E4E1EF] bg-white shadow-2xs"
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

            {/* 12. Join the Movement CTA Band */}
            <section
              className="relative overflow-hidden rounded-3xl px-6 py-10 text-center text-white shadow-lg sm:px-12"
              style={{ background: 'linear-gradient(120deg, var(--ngo-primary), var(--ngo-secondary), var(--ngo-accent))' }}
            >
              <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-emerald-200">
                Join The Movement
              </p>
              <h2 className="mt-2 text-2xl font-black sm:text-4xl">
                Your Contribution. Their Brighter Tomorrow.
              </h2>
              <p className="mx-auto mt-2.5 max-w-2xl text-sm text-white/90">
                Every contribution strengthens free education, scholarships, and transparent grassroots impact at {name}.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => navigatePage('donate')}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-extrabold uppercase tracking-wider shadow-md transition hover:bg-slate-100"
                  style={{ color: 'var(--ngo-primary)' }}
                >
                  <Heart className="h-4 w-4" style={{ color: 'var(--ngo-accent)' }} /> Donate Now
                </button>
                <a
                  href={volunteerPortalHref}
                  className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-white/10 px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white backdrop-blur-xs transition hover:bg-white/20"
                >
                  <HeartHandshake className="h-4 w-4" /> Volunteer With Us
                </a>
                {whatsappRaw && (
                  <a
                    href={`https://wa.me/${whatsappRaw.length === 10 ? `91${whatsappRaw}` : whatsappRaw}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ backgroundColor: 'var(--ngo-accent)' }}
                    className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:brightness-110"
                  >
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                )}
              </div>
            </section>
          </>
        )}
      </div>

      {/* 13. Dark Indigo Institutional Footer */}
      <footer id="ngo-contact" className="mt-10 scroll-mt-20 bg-[#150D2E] text-slate-300">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <div className="flex items-start gap-3">
              {data.media.logo ? (
                <img src={mediaUrl(data.media.logo)} alt={`${name} logo`} className="h-12 w-12 shrink-0 rounded-xl bg-white object-contain p-1" />
              ) : (
                <span
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-base font-black text-white"
                  style={{ backgroundColor: 'var(--ngo-accent)' }}
                >
                  {initials(name)}
                </span>
              )}
              <div>
                <p className="text-lg font-extrabold text-white">{name}</p>
                <p className="mt-0.5 text-xs font-semibold text-emerald-300">{tagline}</p>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-xs leading-6 text-slate-300/90">
              {aboutText ? (aboutText.length > 180 ? `${aboutText.slice(0, 177).trim()}…` : aboutText) : missionText}
            </p>
            <div className="mt-4 space-y-1.5 text-xs text-slate-300">
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{address || 'Address updated via organization profile.'}</span>
              </p>
              {contactPhone && (
                <p className="flex items-center gap-2">
                  <Phone className="h-4 w-4 shrink-0 text-emerald-400" />
                  <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="hover:text-white">{contactPhone}</a>
                </p>
              )}
              {contactEmail && (
                <p className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0 text-emerald-400" />
                  <a href={`mailto:${contactEmail}`} className="break-all hover:text-white">{contactEmail}</a>
                </p>
              )}
            </div>
          </div>

          <div className="text-xs">
            <h3 className="text-sm font-extrabold text-white">Quick Links</h3>
            <ul className="mt-3 space-y-2 text-slate-300">
              <li><button type="button" onClick={() => navigatePage('about')} className="hover:text-emerald-300">▸ About Us</button></li>
              <li><button type="button" onClick={() => navigatePage('projects')} className="hover:text-emerald-300">▸ Our Campaigns</button></li>
              <li><button type="button" onClick={() => navigatePage('free-education')} className="hover:text-emerald-300">▸ Free Education</button></li>
              <li><button type="button" onClick={() => navigatePage('scholarship')} className="hover:text-emerald-300">▸ Scholarship</button></li>
              <li><button type="button" onClick={() => navigatePage('become-member')} className="hover:text-emerald-300">▸ Become a Member</button></li>
              <li><button type="button" onClick={() => navigatePage('gallery')} className="hover:text-emerald-300">▸ Photo Gallery</button></li>
            </ul>
          </div>

          <div className="text-xs">
            <h3 className="text-sm font-extrabold text-white">Portals &amp; Governance</h3>
            <ul className="mt-3 space-y-2 text-slate-300">
              <li><a href={studentLoginHref} {...applyTargetProps} className="hover:text-emerald-300">▸ Student Login</a></li>
              <li><a href={volunteerPortalHref} className="hover:text-emerald-300">▸ Volunteer Portal</a></li>
              <li><button type="button" onClick={() => navigatePage('privacy')} className="hover:text-emerald-300">▸ Privacy Policy</button></li>
              <li><button type="button" onClick={() => navigatePage('terms')} className="hover:text-emerald-300">▸ Terms &amp; Refund Policy</button></li>
              <li><button type="button" onClick={() => navigatePage('terms')} className="hover:text-emerald-300">▸ Verify Certificate</button></li>
              <li><button type="button" onClick={() => navigatePage('contact')} className="hover:text-emerald-300">▸ Contact Us</button></li>
            </ul>
          </div>

          <div className="text-xs">
            <h3 className="text-sm font-extrabold text-white">Support Our Cause</h3>
            <p className="mt-3 leading-5 text-slate-300">
              Contribute securely via verified UPI QR gateway to directly support our educational and welfare initiatives.
            </p>
            <button
              type="button"
              onClick={() => navigatePage('donate')}
              style={{ backgroundColor: 'var(--ngo-accent)' }}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-extrabold text-white transition hover:brightness-110"
            >
              <Heart className="h-3.5 w-3.5" /> Donate Now
            </button>
            {data.institute?.registrationNumber && (
              <p className="mt-3 font-mono text-[10px] text-slate-400">
                Reg: {data.institute.registrationNumber}
              </p>
            )}
          </div>
        </div>

        <div className="border-t border-white/10 px-4 py-4 text-xs text-slate-400">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 sm:flex-row">
            <p>© {new Date().getFullYear()} {name}. All Rights Reserved.</p>
            <p className="text-[11px] font-semibold text-emerald-300">Education • Empowerment • Transparency</p>
            {!brandingRemoved && (
              <div className="inline-flex items-center gap-2 font-semibold text-slate-200">
                <Award className="h-3.5 w-3.5 text-emerald-400" />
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
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F0921]/92 p-4" onClick={() => setLightboxIndex(null)}>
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

// Dedicated NGO / Social Welfare Foundation Public Website Template (ET-002 / siteTemplate === 'ngo').
// Styled in Deep Navy Blue (#0B3578) and Impact Green (#1E944D) on crisp white/off-white surfaces,
// dynamically driven by organization DB records + Visual Website Builder draft/published JSON,
// preserving the two Form-Link Tables, direct student login, and DB-enforced ₹20,000 white-label control.
import React, { useEffect, useState } from 'react';
import {
  ArrowRight, Award, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock,
  ExternalLink, Globe, Heart, HeartHandshake, Image as ImageIcon, Mail, MapPin,
  Menu, Phone, Send, Sparkles, Users, X,
} from 'lucide-react';
import type { SiteData } from './InstituteSite';
import { dateText } from '../../utils/settingsView';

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

function eventDateParts(raw: string): { day: string; month: string } {
  if (!raw) return { day: '--', month: 'EVENT' };
  const parsed = new Date(raw);
  if (Number.isFinite(parsed.getTime())) {
    return {
      day: String(parsed.getDate()).padStart(2, '0'),
      month: parsed.toLocaleString('en-IN', { month: 'short' }).toUpperCase(),
    };
  }
  const parts = raw.trim().split(/\s+/);
  return { day: parts[0]?.slice(0, 4) || '--', month: parts[1]?.slice(0, 4).toUpperCase() || 'DATE' };
}

export const NgoSiteTemplate: React.FC<{
  data: SiteData;
  mediaUrl: (id: string) => string;
  candidatePortal: string;
  preview?: boolean;
}> = ({ data, mediaUrl, candidatePortal, preview = false }) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [selectedAmount, setSelectedAmount] = useState<string>('');
  const [volunteerForm, setVolunteerForm] = useState({ name: '', email: '', phone: '', role: 'Education Support' });
  const [volunteerSent, setVolunteerSent] = useState(false);
  const [activeArticle, setActiveArticle] = useState<{ title: string; date: string; content: string; image?: string } | null>(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterDone, setNewsletterDone] = useState(false);

  const cms = data.site.builderContent ?? null;
  const brandingRemoved = Boolean(data.site.brandingRemoved);
  const companyName = data.site.brandingCompany?.name || 'ELTNOY Pvt Ltd';
  const companyEmail = data.site.brandingCompany?.email || 'support@eltnoy.com';
  const siteSlug = data.site.username && data.site.username !== 'preview' ? data.site.username : undefined;
  const applyTargetProps = preview ? { target: '_blank', rel: 'noopener noreferrer' } : {};

  const name = cms?.instituteName?.trim() || data.institute?.name || data.site.title || 'Organization';
  const title = data.site.title || name;
  const tagline = cms?.tagline?.trim() || data.site.tagline || 'Together We Can Make a Difference';
  const aboutText = cms?.about?.trim() || data.site.about || '';
  const missionText = cms?.mission?.trim() || aboutText || 'Empowering communities through education, social welfare, and equitable opportunities.';
  const contactEmail = cms?.contactEmail?.trim() || data.institute?.email || '';
  const contactPhone = cms?.contactPhone?.trim() || data.institute?.phone || '';
  const address = cms?.address?.trim() || [
    data.institute?.address,
    data.institute?.district,
    data.institute?.state,
    data.institute?.pinCode,
  ].filter(Boolean).join(', ');

  const hero = cms?.hero;
  const heroEyebrow = hero?.eyebrow?.trim() || 'TOGETHER WE CAN';
  const heroHeading = hero?.heading?.trim() || 'Build A Better';
  const heroHighlight = hero?.highlightWord?.trim() || 'Tomorrow';
  const heroDesc = hero?.description?.trim()
    || (aboutText ? (aboutText.length > 165 ? `${aboutText.slice(0, 162).trim()}…` : aboutText) : `We are a non-profit organization working for the development and better future of communities.`);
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

  const missionBullets = (cms?.missionBullets && cms.missionBullets.length > 0)
    ? cms.missionBullets
    : [
      'Quality Education & Scholarships',
      'Community Welfare & Empowerment',
      'Transparent Institutional Programs',
    ];

  const impactMetrics = Array.isArray(cms?.impactMetrics) ? cms.impactMetrics.filter((m) => m.value?.trim() && m.label?.trim()) : [];
  const donation = cms?.donation;
  const donationEnabled = Boolean(donation?.enabled);
  const donationAmounts = donation?.amounts?.length ? donation.amounts : ['₹500', '₹1,000', '₹2,500', '₹5,000'];
  const volunteer = cms?.volunteer;
  const volunteerEnabled = volunteer?.enabled !== false;

  const projects = Array.isArray(cms?.projects) && cms.projects.length > 0
    ? cms.projects
    : (cms?.services ?? []).map((s, idx) => ({
      id: `svc-${idx}`,
      title: s.title,
      description: s.description,
      imageId: data.media.gallery[idx] ?? '',
      linkUrl: '',
    }));

  const testimonials = Array.isArray(cms?.testimonials) ? cms.testimonials.filter((t) => t.quote?.trim()) : [];
  const events = Array.isArray(cms?.events) ? cms.events.filter((e) => e.title?.trim()) : [];
  const publishedArticles = Array.isArray(cms?.articles)
    ? cms.articles.filter((a) => a.published !== false && a.title?.trim())
    : [];
  const newsletterEnabled = Boolean(cms?.newsletter?.enabled);

  // Two Strict Form-Link Tables (auto-populated with live DB exams, listings, Admit Card, Results, and importantLinks + custom rows)
  const table1Title = cms?.formTables?.table1Title?.trim() || 'Active Application, Scholarship & Examination Forms';
  const liveExamTableRows = data.examinations.map((exam) => ({
    id: `exam-${exam.id}`,
    name: exam.title,
    category: `${exam.code} · ${exam.category}`,
    deadline: exam.applicationCloses ? dateText(exam.applicationCloses) : (exam.examDate ? dateText(exam.examDate) : 'Open'),
    url: exam.status === 'registration_open'
      ? candidateUrl(candidatePortal, { exam: exam.code, site: siteSlug })
      : candidateUrl(candidatePortal, { site: siteSlug }),
    actionLabel: exam.status === 'registration_open' ? 'Apply Online' : 'Student Portal',
    external: false,
  }));
  const liveListingTableRows = data.listings.map((l) => ({
    id: `listing-${l.id}`,
    name: l.title,
    category: l.type.replace(/_/g, ' '),
    deadline: l.deadline ? dateText(l.deadline) : 'Open',
    url: l.applyUrl || (contactEmail ? `mailto:${contactEmail}` : '#ngo-contact'),
    actionLabel: 'Open Form',
    external: Boolean(l.applyUrl),
  }));
  const customTable1Rows = (cms?.formTables?.table1Rows ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category || 'Application Form',
    deadline: r.deadline || 'Open',
    url: r.url || candidateUrl(candidatePortal, { site: siteSlug }),
    actionLabel: 'Open Link',
    external: /^https?:\/\//i.test(r.url),
  }));
  const table1Rows = [...liveExamTableRows, ...liveListingTableRows, ...customTable1Rows];

  const table2Title = cms?.formTables?.table2Title?.trim() || 'Important Portal, Admit Card & Result Links';
  const builtInPortalRows = [
    {
      id: 'builtin-apply',
      name: 'Student Online Application Portal',
      category: 'Student Services',
      deadline: 'Active',
      url: candidateUrl(candidatePortal, { site: siteSlug }),
      actionLabel: 'Apply Online',
      external: false,
    },
    {
      id: 'builtin-admit',
      name: 'Download Admit Card / Hall Ticket',
      category: 'Examination',
      deadline: 'Active',
      url: candidateUrl(candidatePortal, { service: 'admit-card', site: siteSlug }),
      actionLabel: 'Admit Card',
      external: false,
    },
    {
      id: 'builtin-result',
      name: 'Check Examination / Scholarship Result',
      category: 'Results',
      deadline: 'Active',
      url: candidateUrl(candidatePortal, { service: 'results', site: siteSlug }),
      actionLabel: 'Check Result',
      external: false,
    },
  ];
  const importantLinkRows = (data.site.importantLinks ?? []).map((l, idx) => ({
    id: `implink-${idx}`,
    name: l.label,
    category: 'Official Link',
    deadline: 'Active',
    url: l.url,
    actionLabel: 'Open Link',
    external: true,
  }));
  const customTable2Rows = (cms?.formTables?.table2Rows ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category || 'Portal Link',
    deadline: r.deadline || 'Active',
    url: r.url || '#ngo-contact',
    actionLabel: 'Open Link',
    external: /^https?:\/\//i.test(r.url),
  }));
  const table2Rows = [...builtInPortalRows, ...importantLinkRows, ...customTable2Rows];

  const isSectionEnabled = (key: string) => cms?.enabledSections?.[key] !== false;
  const socialEntries = Object.entries(data.site.socialLinks || {}).filter(([, url]) => Boolean(url));

  useEffect(() => {
    if (lightboxIndex === null && activeArticle === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxIndex(null);
        setActiveArticle(null);
      } else if (lightboxIndex !== null && event.key === 'ArrowRight') {
        setLightboxIndex((i) => (i === null ? null : (i + 1) % data.media.gallery.length));
      } else if (lightboxIndex !== null && event.key === 'ArrowLeft') {
        setLightboxIndex((i) => (i === null ? null : (i - 1 + data.media.gallery.length) % data.media.gallery.length));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, activeArticle, data.media.gallery.length]);

  const go = (id: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    setMobileNavOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const navItems: Array<[string, string]> = [
    ['Home', 'ngo-top'],
    ['About Us', 'ngo-mission'],
    ['Forms', 'ngo-forms'],
    ...(projects.length > 0 || preview ? [['Projects', 'ngo-projects'] as [string, string]] : []),
    ...(events.length > 0 || preview ? [['Events', 'ngo-events'] as [string, string]] : []),
    ...(volunteerEnabled ? [['Volunteer', 'ngo-action-split'] as [string, string]] : []),
    ...(publishedArticles.length > 0 || data.notices.length > 0 ? [['News & Notices', 'ngo-news'] as [string, string]] : []),
    ['Contact', 'ngo-contact'],
  ];

  const handleVolunteerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (volunteer?.contactLink && /^https?:\/\//i.test(volunteer.contactLink)) {
      window.open(volunteer.contactLink, '_blank', 'noopener,noreferrer');
      return;
    }
    if (contactEmail) {
      const subject = encodeURIComponent(`Volunteer Application - ${name}`);
      const body = encodeURIComponent(
        `Name: ${volunteerForm.name}\nEmail: ${volunteerForm.email}\nPhone: ${volunteerForm.phone}\nPreferred Role: ${volunteerForm.role}`,
      );
      window.location.href = `mailto:${contactEmail}?subject=${subject}&body=${body}`;
    }
    setVolunteerSent(true);
  };

  const primaryCtaHref = hero?.primaryCtaHref?.trim()
    || (donationEnabled ? '#ngo-action-split' : candidateUrl(candidatePortal, { site: siteSlug }));
  const primaryCtaLabel = hero?.primaryCtaLabel?.trim()
    || (donationEnabled ? (donation?.buttonLabel || 'Donate Now') : 'Apply Online');
  const secondaryCtaHref = hero?.secondaryCtaHref?.trim() || '#ngo-mission';
  const secondaryCtaLabel = hero?.secondaryCtaLabel?.trim() || 'Learn More';

  return (
    <div id="ngo-top" className="min-h-screen bg-[#F7F9FC] text-slate-900 antialiased">
      {preview && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-amber-950">
          Live Preview (NGO / Foundation Template · ET-002) —{' '}
          {brandingRemoved
            ? 'White-Label active (ELTNOY Pvt Ltd watermark removed).'
            : 'Default ELTNOY Pvt Ltd branding active (removable via ₹20,000 White-Label upgrade).'}
        </div>
      )}

      {/* Subtle Top Utility Bar */}
      {(!brandingRemoved || contactEmail || contactPhone) && (
        <div className="bg-[#0A2656] px-4 py-1.5 text-[11px] text-blue-100">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {!brandingRemoved && <span className="font-bold text-white">{companyName}</span>}
              {contactEmail && (
                <a href={`mailto:${contactEmail}`} className="inline-flex items-center gap-1 hover:text-white">
                  <Mail className="h-3 w-3 text-emerald-400" /> {contactEmail}
                </a>
              )}
              {contactPhone && (
                <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="inline-flex items-center gap-1 hover:text-white">
                  <Phone className="h-3 w-3 text-emerald-400" /> {contactPhone}
                </a>
              )}
            </div>
            {socialEntries.length > 0 && (
              <div className="flex items-center gap-3">
                {socialEntries.map(([key, url]) => (
                  <a key={key} href={url} target="_blank" rel="noopener noreferrer" className="font-semibold uppercase tracking-wider text-blue-200 hover:text-white">
                    {key === 'x' ? 'X' : key}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 1. Professional NGO Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-2xs backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <a href="#ngo-top" onClick={go('ngo-top')} className="flex min-w-0 items-center gap-3">
            {data.media.logo ? (
              <img src={mediaUrl(data.media.logo)} alt={`${name} logo`} className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5" />
            ) : (
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#0B3578] text-sm font-black text-emerald-400" aria-hidden="true">
                {initials(name)}
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-base font-black tracking-tight text-[#0A2656]">{title}</span>
              <span className="block truncate text-[11px] font-medium text-slate-500">{tagline}</span>
            </span>
          </a>

          <nav aria-label="NGO website navigation" className="hidden items-center gap-5 lg:flex">
            {navItems.map(([label, id], idx) => (
              <a
                key={id}
                href={`#${id}`}
                onClick={go(id)}
                className={idx === 0
                  ? 'border-b-2 border-[#1E944D] pb-1 text-sm font-bold text-[#1E944D]'
                  : 'border-b-2 border-transparent pb-1 text-sm font-medium text-slate-700 transition hover:text-[#0B3578]'}
              >
                {label}
              </a>
            ))}
            {donationEnabled && (
              <a
                href={donation?.paymentUrl || '#ngo-action-split'}
                onClick={!donation?.paymentUrl ? go('ngo-action-split') : undefined}
                target={donation?.paymentUrl ? '_blank' : undefined}
                rel={donation?.paymentUrl ? 'noopener noreferrer' : undefined}
                className="rounded-lg bg-[#0B3578] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#082659]"
              >
                {donation?.buttonLabel || 'Donate Now'}
              </a>
            )}
          </nav>

          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-label="Toggle menu"
            className="inline-flex rounded-lg border border-slate-200 p-2 text-[#0A2656] lg:hidden"
          >
            {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileNavOpen && (
          <nav aria-label="Mobile menu" className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
            <div className="flex flex-wrap gap-2">
              {navItems.map(([label, id], idx) => (
                <a
                  key={id}
                  href={`#${id}`}
                  onClick={go(id)}
                  className={idx === 0
                    ? 'rounded-lg bg-[#1E944D] px-3.5 py-1.5 text-xs font-bold text-white'
                    : 'rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700'}
                >
                  {label}
                </a>
              ))}
            </div>
          </nav>
        )}
      </header>

      {/* 2. Hero Section (Full-Bleed Photo + Deep Dark Readable Left Overlay) */}
      {isSectionEnabled('Home') && (
        <section className="relative overflow-hidden bg-[#0A192F] text-white">
          <img
            src={heroImageSrc}
            alt={`${name} community impact`}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#07152B]/95 via-[#0A2142]/75 to-[#07152B]/20"
            aria-hidden="true"
          />
          <div className="relative mx-auto max-w-7xl px-4 py-20 sm:py-28">
            <div className="max-w-xl">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-200">{heroEyebrow}</p>
              <h1 className="mt-3 text-4xl font-black leading-[1.08] tracking-tight sm:text-6xl">
                <span className="block text-white">{heroHeading}</span>
                <span className="block text-[#2ECC71]">{heroHighlight}</span>
              </h1>
              <p className="mt-5 text-sm leading-7 text-slate-200 sm:text-base">{heroDesc}</p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href={primaryCtaHref}
                  onClick={primaryCtaHref.startsWith('#') ? go(primaryCtaHref.slice(1)) : undefined}
                  {...(!primaryCtaHref.startsWith('#') ? applyTargetProps : {})}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#229954] px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[#1E8449]"
                >
                  {primaryCtaLabel} <Heart className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href={secondaryCtaHref}
                  onClick={secondaryCtaHref.startsWith('#') ? go(secondaryCtaHref.slice(1)) : undefined}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/50 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
                >
                  {secondaryCtaLabel} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. Mission & Impact Section */}
      {isSectionEnabled('Our Mission') && (
        <section id="ngo-mission" className="scroll-mt-20 bg-white py-14">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <div className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
                <img
                  src={missionImageSrc}
                  alt={`${name} mission`}
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover object-center"
                />
              </div>
            </div>

            <div className={impactMetrics.length > 0 ? 'lg:col-span-4' : 'lg:col-span-8'}>
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#1E944D]">Our Mission</p>
              <h2 className="mt-2 text-2xl font-black leading-tight text-[#0A2656] sm:text-3xl">
                {name}
              </h2>
              <div className="mt-3 h-1 w-12 rounded-full bg-[#229954]" aria-hidden="true" />
              <p className="mt-4 text-sm leading-6 text-slate-600">{missionText}</p>
              <ul className="mt-4 space-y-2.5">
                {missionBullets.map((bullet, idx) => (
                  <li key={`${bullet}-${idx}`} className="flex items-start gap-2.5 text-sm font-semibold text-slate-800">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#229954]" aria-hidden="true" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>

            {impactMetrics.length > 0 && (
              <div className="lg:col-span-4">
                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200/80 bg-[#F7F9FC] p-4">
                  {impactMetrics.slice(0, 4).map((metric, idx) => (
                    <div key={`${metric.label}-${idx}`} className="rounded-xl bg-white p-4 text-center shadow-2xs">
                      <span className="mx-auto grid h-9 w-9 place-items-center rounded-lg bg-[#EBF5FB] text-[#0B3578]">
                        {idx % 2 === 0 ? <Users className="h-4 w-4" /> : <Award className="h-4 w-4" />}
                      </span>
                      <p className="mt-2.5 text-2xl font-black text-[#1E944D]">{metric.value}</p>
                      <p className="mt-0.5 text-xs font-semibold text-slate-600">{metric.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 4. Split Donation (Deep Blue) & Volunteer (Impact Green) Section */}
      {(donationEnabled || volunteerEnabled) && (
        <section id="ngo-action-split" className="scroll-mt-20">
          <div className={`grid grid-cols-1 ${donationEnabled && volunteerEnabled ? 'lg:grid-cols-2' : ''}`}>
            {donationEnabled && (
              <div className="bg-[#0B3D8C] px-6 py-12 text-white sm:px-12">
                <div className="mx-auto max-w-lg">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-200">Make An Impact</p>
                  <h2 className="mt-2 text-3xl font-black leading-tight">
                    {donation?.heading || 'Your Donation Can Change Lives'}
                  </h2>
                  <p className="mt-3 text-sm leading-6 text-blue-100">
                    {donation?.description || 'Every contribution helps bring hope and create lasting change in communities.'}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-2">
                    {donationAmounts.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setSelectedAmount(amt)}
                        className={`rounded-lg border px-4 py-2 text-xs font-bold transition ${selectedAmount === amt ? 'border-[#2ECC71] bg-[#229954] text-white' : 'border-white/30 bg-white/10 text-white hover:bg-white/20'}`}
                      >
                        {amt}
                      </button>
                    ))}
                  </div>
                  <div className="mt-6">
                    {donation?.paymentUrl ? (
                      <a
                        href={donation.paymentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg bg-[#229954] px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[#1E8449]"
                      >
                        {donation.buttonLabel || 'Donate Now'} <Heart className="h-4 w-4" />
                      </a>
                    ) : (
                      <a
                        href={contactEmail ? `mailto:${contactEmail}?subject=${encodeURIComponent(`Donation Inquiry (${selectedAmount || 'Support'}) - ${name}`)}` : '#ngo-contact'}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#229954] px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[#1E8449]"
                      >
                        {donation?.buttonLabel || 'Donate Now'} <Heart className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}

            {volunteerEnabled && (
              <div className="bg-[#1E944D] px-6 py-12 text-white sm:px-12">
                <div className="mx-auto max-w-lg">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-100">Join Our Mission</p>
                  <h2 className="mt-2 text-3xl font-black leading-tight">
                    {volunteer?.heading || 'Become A Volunteer'}
                  </h2>
                  <p className="mt-3 text-sm leading-6 text-emerald-50">
                    {volunteer?.description || 'Join our team of dedicated volunteers and help us make a bigger impact.'}
                  </p>
                  <form onSubmit={handleVolunteerSubmit} className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      required
                      placeholder="Full Name"
                      value={volunteerForm.name}
                      onChange={(e) => setVolunteerForm({ ...volunteerForm, name: e.target.value })}
                      className="rounded-lg bg-white px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-white/60"
                    />
                    <input
                      required
                      type="email"
                      placeholder="Email Address"
                      value={volunteerForm.email}
                      onChange={(e) => setVolunteerForm({ ...volunteerForm, email: e.target.value })}
                      className="rounded-lg bg-white px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-white/60"
                    />
                    <input
                      placeholder="Phone Number"
                      value={volunteerForm.phone}
                      onChange={(e) => setVolunteerForm({ ...volunteerForm, phone: e.target.value })}
                      className="rounded-lg bg-white px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-white/60"
                    />
                    <select
                      value={volunteerForm.role}
                      onChange={(e) => setVolunteerForm({ ...volunteerForm, role: e.target.value })}
                      className="rounded-lg bg-white px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-white/60"
                    >
                      <option>Education Support</option>
                      <option>Community Outreach</option>
                      <option>Health &amp; Welfare Drive</option>
                      <option>Event Volunteer</option>
                    </select>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-xs font-extrabold text-[#1E944D] shadow-sm transition hover:bg-emerald-50"
                      >
                        {volunteer?.buttonLabel || 'Submit Application'} <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      {volunteerSent && (
                        <span className="ml-3 text-xs font-semibold text-emerald-50">
                          Thank you! Your volunteer inquiry is ready to send.
                        </span>
                      )}
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 5. STRICT CLIENT REQUIREMENT: Two Responsive Form-Link Tables */}
      <section id="ngo-forms" className="scroll-mt-20 py-14">
        <div className="mx-auto max-w-7xl px-4">
          <div className="text-center">
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#1E944D]">Online Applications &amp; Links</p>
            <h2 className="mt-1.5 text-2xl font-black text-[#0A2656] sm:text-3xl">Official Form Links &amp; Candidate Portal</h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Table 1: Active Application, Scholarship & Examination Forms */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between bg-[#0B3578] px-5 py-3.5 text-white">
                <h3 className="text-sm font-extrabold">{table1Title}</h3>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">{table1Rows.length}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Form / Program Name</th>
                      <th className="px-4 py-3 font-bold">Date / Status</th>
                      <th className="px-4 py-3 text-right font-bold">Link</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {table1Rows.length > 0 ? table1Rows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#0A2656]">{row.name}</p>
                          {row.category && <p className="text-[11px] text-slate-500">{row.category}</p>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-600">{row.deadline}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <a
                            href={row.url}
                            target={row.external || preview ? '_blank' : undefined}
                            rel={row.external || preview ? 'noopener noreferrer' : undefined}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#1E944D] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#177A3E]"
                          >
                            {row.actionLabel} <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                      </tr>
                    )) : (
                      <tr>
                        <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                          No active application forms listed yet. Add rows in Website Management.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 2: Important Portal, Admit Card & Result Links */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between bg-[#1E944D] px-5 py-3.5 text-white">
                <h3 className="text-sm font-extrabold">{table2Title}</h3>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">{table2Rows.length}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Portal / Download Link</th>
                      <th className="px-4 py-3 font-bold">Category</th>
                      <th className="px-4 py-3 text-right font-bold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {table2Rows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-bold text-[#0A2656]">{row.name}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{row.category}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <a
                            href={row.url}
                            target={row.external || preview ? '_blank' : undefined}
                            rel={row.external || preview ? 'noopener noreferrer' : undefined}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0B3578] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#082659]"
                          >
                            {row.actionLabel} <ArrowRight className="h-3 w-3" />
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Our Projects Section */}
      {isSectionEnabled('Projects') && (projects.length > 0 || preview) && (
        <section id="ngo-projects" className="scroll-mt-20 bg-white py-14">
          <div className="mx-auto max-w-7xl px-4">
            <div className="text-center">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#1E944D]">Our Projects</p>
              <h2 className="mt-1.5 text-2xl font-black text-[#0A2656] sm:text-3xl">Projects That Create Real Change</h2>
            </div>

            {projects.length > 0 ? (
              <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {projects.map((proj) => (
                  <article key={proj.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:shadow-md">
                    <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
                      <img
                        src={proj.imageId ? mediaUrl(proj.imageId) : '/assets/eltnoy-hero-campus.jpg'}
                        alt={proj.title}
                        loading="lazy"
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <h3 className="text-base font-extrabold text-[#0A2656]">{proj.title}</h3>
                        {proj.description && <p className="mt-2 text-xs leading-5 text-slate-600">{proj.description}</p>}
                      </div>
                      <div className="mt-4">
                        <a
                          href={proj.linkUrl || '#ngo-contact'}
                          onClick={!proj.linkUrl ? go('ngo-contact') : undefined}
                          target={proj.linkUrl && /^https?:\/\//i.test(proj.linkUrl) ? '_blank' : undefined}
                          rel={proj.linkUrl && /^https?:\/\//i.test(proj.linkUrl) ? 'noopener noreferrer' : undefined}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#0B3578] hover:text-[#1E944D]"
                        >
                          Learn More <ArrowRight className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-6 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                Add your organization projects in Website Management → Visual Editor → Projects.
              </p>
            )}
          </div>
        </section>
      )}

      {/* 7. Testimonials Section */}
      {testimonials.length > 0 && (
        <section className="bg-[#F4F7FA] py-14">
          <div className="mx-auto max-w-7xl px-4">
            <div className="text-center">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#1E944D]">What People Say</p>
              <h2 className="mt-1.5 text-2xl font-black text-[#0A2656] sm:text-3xl">Stories of Hope and Change</h2>
            </div>
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
              {testimonials.map((t) => (
                <article key={t.id} className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
                  <div>
                    <span className="font-serif text-4xl font-black leading-none text-[#229954]" aria-hidden="true">“</span>
                    <p className="mt-2 text-sm leading-6 text-slate-700">{t.quote}</p>
                  </div>
                  <div className="mt-5 flex items-center gap-3 border-t border-slate-100 pt-4">
                    {t.imageId ? (
                      <img src={mediaUrl(t.imageId)} alt={t.name} loading="lazy" className="h-10 w-10 rounded-full object-cover" />
                    ) : (
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#EBF5FB] text-xs font-bold text-[#0B3578]">
                        {initials(t.name)}
                      </span>
                    )}
                    <div>
                      <p className="text-sm font-extrabold text-[#0A2656]">{t.name}</p>
                      {t.designation && <p className="text-xs text-slate-500">{t.designation}</p>}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8. Split Upcoming Events + Latest News & Notices */}
      {(events.length > 0 || publishedArticles.length > 0 || data.notices.length > 0 || preview) && (
        <section id="ngo-news" className="scroll-mt-20 bg-white py-14">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 lg:grid-cols-12">
            {/* Left: Upcoming Events */}
            <div id="ngo-events" className="scroll-mt-20 lg:col-span-4">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#1E944D]">Upcoming Events</p>
              <h2 className="mt-1 text-2xl font-black text-[#0A2656]">Join Us At Our Events</h2>
              {events.length > 0 ? (
                <ul className="mt-5 space-y-3">
                  {events.map((ev) => {
                    const dp = eventDateParts(ev.date);
                    return (
                      <li key={ev.id} className="flex items-start gap-3.5 rounded-xl border border-slate-200/80 bg-[#F7F9FC] p-3.5">
                        <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-[#E9F7EF] leading-none text-[#1E8449]">
                          <span className="text-sm font-black">{dp.day}</span>
                          <span className="mt-0.5 text-[10px] font-bold">{dp.month}</span>
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-extrabold text-[#0A2656]">{ev.title}</h3>
                          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                            {ev.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3 text-[#1E944D]" /> {ev.location}</span>}
                            {ev.time && <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3 text-[#0B3578]" /> {ev.time}</span>}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                  Upcoming drives &amp; events added in Website Management will appear here.
                </p>
              )}
            </div>

            {/* Right: Latest News, Blog & Official Notices */}
            <div className="lg:col-span-8">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#1E944D]">From Our Blog &amp; Notices</p>
              <h2 className="mt-1 text-2xl font-black text-[#0A2656]">Latest News &amp; Updates</h2>

              {publishedArticles.length > 0 && (
                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {publishedArticles.slice(0, 3).map((art) => (
                    <article key={art.id} className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
                      <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
                        <img
                          src={art.imageId ? mediaUrl(art.imageId) : '/assets/eltnoy-institutions.jpg'}
                          alt={art.title}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          {art.date && <p className="text-[11px] font-semibold text-slate-500">{art.date}</p>}
                          <h3 className="mt-1 text-sm font-extrabold text-[#0A2656]">{art.title}</h3>
                          {art.excerpt && <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-slate-600">{art.excerpt}</p>}
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveArticle({
                            title: art.title,
                            date: art.date,
                            content: art.content || art.excerpt,
                            image: art.imageId ? mediaUrl(art.imageId) : undefined,
                          })}
                          className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#0B3578] hover:text-[#1E944D]"
                        >
                          Read More <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {data.notices.length > 0 && (
                <div className="mt-5 rounded-xl border border-slate-200 bg-[#F7F9FC] p-4">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B3578]">Official Notices</p>
                  <ul className="mt-2.5 divide-y divide-slate-200/80">
                    {data.notices.slice(0, 5).map((n) => (
                      <li key={n.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0A2656]">{n.title}</p>
                          {n.body && <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>}
                          {n.linkUrl && (
                            <a href={n.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#1E944D] hover:underline">
                              Open Link <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-slate-500">{dateText(n.publishedAt)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 9. Actual Uploaded Organization Photo Gallery */}
      {data.media.gallery.length > 0 && (
        <section id="ngo-gallery" className="scroll-mt-20 bg-[#F7F9FC] py-14">
          <div className="mx-auto max-w-7xl px-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#1E944D]">Photo Gallery</p>
                <h2 className="mt-1 text-2xl font-black text-[#0A2656]">Our Organization In Action</h2>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIndex(0)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0B3578] hover:text-[#1E944D]"
              >
                <ImageIcon className="h-4 w-4" /> View All ({data.media.gallery.length})
              </button>
            </div>
            <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {data.media.gallery.slice(0, 8).map((id, idx) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="group block w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
                  >
                    <img
                      src={mediaUrl(id)}
                      alt={`${name} gallery ${idx + 1}`}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover transition duration-200 group-hover:scale-105"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* 10. Newsletter Strip (Only When Enabled in Website Management) */}
      {newsletterEnabled && (
        <section className="bg-gradient-to-r from-[#0B3578] via-[#125A6D] to-[#1E944D] px-4 py-10 text-white">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 lg:flex-row">
            <div className="flex items-center gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/15">
                <Send className="h-5 w-5 text-white" />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-200">Stay Connected</p>
                <h2 className="text-xl font-black sm:text-2xl">{cms?.newsletter?.heading || 'Subscribe To Our Newsletter'}</h2>
                <p className="text-xs text-blue-100">{cms?.newsletter?.description || 'Stay updated with our latest activities, events and success stories.'}</p>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newsletterEmail.trim()) {
                  setNewsletterDone(true);
                  setNewsletterEmail('');
                }
              }}
              className="flex w-full max-w-md overflow-hidden rounded-lg bg-white shadow-md"
            >
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Enter your email address"
                className="flex-1 px-4 py-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button type="submit" className="bg-[#0A2656] px-5 py-3 text-xs font-bold text-white transition hover:bg-[#071A3C]">
                {newsletterDone ? 'Subscribed' : 'Subscribe Now'}
              </button>
            </form>
          </div>
        </section>
      )}

      {/* 11. Deep Navy Multi-Column Footer + ELTNOY Watermark */}
      <footer id="ngo-contact" className="scroll-mt-20 bg-[#081F44] text-blue-100">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2.5">
              {data.media.logo ? (
                <img src={mediaUrl(data.media.logo)} alt={`${name} logo`} className="h-9 w-9 rounded-lg bg-white object-contain p-0.5" />
              ) : (
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-xs font-black text-emerald-400">
                  {initials(name)}
                </span>
              )}
              <span className="text-base font-black text-white">{name}</span>
            </div>
            <p className="mt-3 text-xs leading-5 text-blue-200">
              {aboutText ? (aboutText.length > 150 ? `${aboutText.slice(0, 147).trim()}…` : aboutText) : tagline}
            </p>
            {data.institute?.registrationNumber && (
              <p className="mt-2 text-[11px] font-semibold text-emerald-300">Reg. No.: {data.institute.registrationNumber}</p>
            )}
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">Quick Links</h3>
            <ul className="mt-3 space-y-2 text-xs text-blue-200">
              <li><a href="#ngo-mission" onClick={go('ngo-mission')} className="hover:text-white">About Us &amp; Mission</a></li>
              <li><a href="#ngo-forms" onClick={go('ngo-forms')} className="hover:text-white">Application Forms</a></li>
              {projects.length > 0 && <li><a href="#ngo-projects" onClick={go('ngo-projects')} className="hover:text-white">Our Projects</a></li>}
              {events.length > 0 && <li><a href="#ngo-events" onClick={go('ngo-events')} className="hover:text-white">Events</a></li>}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">Student &amp; Community</h3>
            <ul className="mt-3 space-y-2 text-xs text-blue-200">
              <li><a href={candidateUrl(candidatePortal, { site: siteSlug })} {...applyTargetProps} className="hover:text-white">Apply Online</a></li>
              <li><a href={candidateUrl(candidatePortal, { service: 'admit-card', site: siteSlug })} {...applyTargetProps} className="hover:text-white">Admit Card</a></li>
              <li><a href={candidateUrl(candidatePortal, { service: 'results', site: siteSlug })} {...applyTargetProps} className="hover:text-white">Check Result</a></li>
              {volunteerEnabled && <li><a href="#ngo-action-split" onClick={go('ngo-action-split')} className="hover:text-white">Become a Volunteer</a></li>}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">Contact Us</h3>
            <ul className="mt-3 space-y-2.5 text-xs text-blue-200">
              {address && <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" /><span>{address}</span></li>}
              {contactPhone && <li className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 shrink-0 text-emerald-400" /><a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="hover:text-white">{contactPhone}</a></li>}
              {contactEmail && <li className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 shrink-0 text-emerald-400" /><a href={`mailto:${contactEmail}`} className="break-all hover:text-white">{contactEmail}</a></li>}
              {data.institute?.website && <li className="flex items-center gap-2"><Globe className="h-3.5 w-3.5 shrink-0 text-emerald-400" /><a href={data.institute.website} target="_blank" rel="noopener noreferrer" className="break-all hover:text-white">{data.institute.website}</a></li>}
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 px-4 py-4 text-xs">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 sm:flex-row">
            <p>© {new Date().getFullYear()} {name}. All rights reserved.</p>
            {!brandingRemoved && (
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold text-white">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>Powered by <strong>{companyName}</strong></span>
              </div>
            )}
          </div>
        </div>
      </footer>

      {/* Lightbox Viewer */}
      {lightboxIndex !== null && data.media.gallery[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Gallery viewer"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-xs"
          onClick={() => setLightboxIndex(null)}
        >
          <button type="button" onClick={() => setLightboxIndex(null)} aria-label="Close" className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"><X className="h-5 w-5" /></button>
          {data.media.gallery.length > 1 && (
            <>
              <button type="button" onClick={(e) => { e.stopPropagation(); setLightboxIndex((lightboxIndex - 1 + data.media.gallery.length) % data.media.gallery.length); }} aria-label="Previous" className="absolute left-4 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"><ChevronLeft className="h-6 w-6" /></button>
              <button type="button" onClick={(e) => { e.stopPropagation(); setLightboxIndex((lightboxIndex + 1) % data.media.gallery.length); }} aria-label="Next" className="absolute right-4 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"><ChevronRight className="h-6 w-6" /></button>
            </>
          )}
          <img src={mediaUrl(data.media.gallery[lightboxIndex])} alt={`${name} photo ${lightboxIndex + 1}`} className="max-h-[85vh] max-w-[90vw] rounded-xl object-contain" onClick={(e) => e.stopPropagation()} />
        </div>
      )}

      {/* Article Reader Modal */}
      {activeArticle && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4" onClick={() => setActiveArticle(null)}>
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                {activeArticle.date && <p className="text-xs font-semibold text-slate-500">{activeArticle.date}</p>}
                <h3 className="mt-1 text-xl font-black text-[#0A2656]">{activeArticle.title}</h3>
              </div>
              <button type="button" onClick={() => setActiveArticle(null)} aria-label="Close" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            {activeArticle.image && <img src={activeArticle.image} alt={activeArticle.title} className="mt-4 aspect-video w-full rounded-xl object-cover" />}
            <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-700">{activeArticle.content}</p>
          </div>
        </div>
      )}
    </div>
  );
};

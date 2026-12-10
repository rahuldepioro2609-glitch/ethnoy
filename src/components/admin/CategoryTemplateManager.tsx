import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Globe,
  Layers,
  LayoutTemplate,
  Monitor,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ORGANIZATION_TYPES,
  ORG_TYPE_BY_CODE,
  TEMPLATE_BY_KEY,
  WEBSITE_TEMPLATES,
  WEBSITE_THEME_PRESETS,
  type OrgTypeCode,
  type TemplateFamily,
} from '../../utils/websiteBuilder';
import { SECTION_KEYS, siteUrl, subdomainUrl, type SiteTemplate, type WebsiteStatus } from '../../utils/instituteWebsite';
import { InstituteSite, type SiteData } from '../site/InstituteSite';

export interface CategoryQueueSummaryRow {
  instituteId: string;
  instituteCode: string | null;
  instituteName: string;
  organizationTypeCode: string;
  username: string | null;
  requestedUsername: string | null;
  templateFamily: string;
  siteTemplate: SiteTemplate;
  status: WebsiteStatus;
  publishStatus: string;
  completionPercent: number;
}

export interface CategoryTemplateBlueprint {
  orgTypeCode: OrgTypeCode;
  templateFamily: TemplateFamily;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  heroEyebrow: string;
  heroHeading: string;
  tagline: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  sections: Array<{ name: string; enabled: boolean }>;
  updatedAt?: string;
}

const STORAGE_KEY = 'eltnoy_super_admin_category_templates_v1';

const DEFAULT_BLUEPRINTS: Record<OrgTypeCode, Omit<CategoryTemplateBlueprint, 'sections'>> = {
  'ET-001': {
    orgTypeCode: 'ET-001',
    templateFamily: 'education_hub',
    primaryColor: '#1E3A8A',
    secondaryColor: '#2563EB',
    accentColor: '#059669',
    heroEyebrow: 'EXCELLENCE IN SCHOOL EDUCATION',
    heroHeading: 'Shaping Tomorrow’s Leaders with Modern Learning',
    tagline: 'CBSE / State Board Affiliated · Smart Classrooms · Holistic Growth',
    primaryCtaLabel: 'Apply for Admission',
    secondaryCtaLabel: 'Download Prospectus',
  },
  'ET-002': {
    orgTypeCode: 'ET-002',
    templateFamily: 'creative_visual',
    primaryColor: '#14532D',
    secondaryColor: '#166534',
    accentColor: '#D97706',
    heroEyebrow: 'TOGETHER FOR SOCIAL IMPACT',
    heroHeading: 'Empowering Communities Through Education & Welfare',
    tagline: 'Registered Non-Profit · 12A & 80G Compliant · Volunteer Driven',
    primaryCtaLabel: 'Donate Now',
    secondaryCtaLabel: 'Join as Volunteer',
  },
  'ET-003': {
    orgTypeCode: 'ET-003',
    templateFamily: 'corporate_professional',
    primaryColor: '#0F766E',
    secondaryColor: '#0284C7',
    accentColor: '#E11D48',
    heroEyebrow: '24×7 MULTI-SPECIALTY HEALTHCARE',
    heroHeading: 'Compassionate Care Backed by Modern Diagnostics',
    tagline: 'OPD & Emergency · ICU & Modular OT · Cashless TPA & Ayushman',
    primaryCtaLabel: 'Book OPD Appointment',
    secondaryCtaLabel: 'Emergency Helpline',
  },
  'ET-004': {
    orgTypeCode: 'ET-004',
    templateFamily: 'education_hub',
    primaryColor: '#351078',
    secondaryColor: '#5126A5',
    accentColor: '#15945B',
    heroEyebrow: 'HIGHER EDUCATION & RESEARCH',
    heroHeading: 'Academic Excellence, Innovation & Global Placements',
    tagline: 'UGC / AICTE Recognized · UG & PG Programs · Industry Collaborations',
    primaryCtaLabel: 'Admissions 2026–27',
    secondaryCtaLabel: 'Explore Departments',
  },
  'ET-005': {
    orgTypeCode: 'ET-005',
    templateFamily: 'premium_modern',
    primaryColor: '#351078',
    secondaryColor: '#4338CA',
    accentColor: '#EA580C',
    heroEyebrow: 'TARGET COMPETITIVE SUCCESS',
    heroHeading: 'Structured Batches, Live CBT Tests & Top Rankers',
    tagline: 'Classroom & Online Hybrid Batches · Daily DPP · All-India Test Series',
    primaryCtaLabel: 'Enroll in New Batch',
    secondaryCtaLabel: 'Take Free Mock Test',
  },
  'ET-006': {
    orgTypeCode: 'ET-006',
    templateFamily: 'corporate_professional',
    primaryColor: '#1E293B',
    secondaryColor: '#334155',
    accentColor: '#D97706',
    heroEyebrow: 'ISO CERTIFIED MANUFACTURING & ENTERPRISE',
    heroHeading: 'Precision Engineering & Reliable Industrial Solutions',
    tagline: 'ISO 9001:2015 Certified · Pan-India Supply Chain · B2B Excellence',
    primaryCtaLabel: 'Request Quote',
    secondaryCtaLabel: 'Product Catalog',
  },
  'ET-007': {
    orgTypeCode: 'ET-007',
    templateFamily: 'minimal_premium',
    primaryColor: '#1E3A8A',
    secondaryColor: '#1D4ED8',
    accentColor: '#059669',
    heroEyebrow: 'OFFICIAL PUBLIC PORTAL',
    heroHeading: 'Transparent Governance & Citizen-First Digital Services',
    tagline: 'Public Welfare Schemes · Official Circulars · Online Grievance Redressal',
    primaryCtaLabel: 'Citizen Services',
    secondaryCtaLabel: 'Latest Circulars',
  },
  'ET-008': {
    orgTypeCode: 'ET-008',
    templateFamily: 'corporate_professional',
    primaryColor: '#0F172A',
    secondaryColor: '#0F766E',
    accentColor: '#2563EB',
    heroEyebrow: 'PUBLIC SECTOR UNDERTAKING',
    heroHeading: 'Building National Infrastructure with Integrity & Scale',
    tagline: 'E-Procurement Tenders · Major Projects · Recruitment & Vigilance',
    primaryCtaLabel: 'Active Tenders',
    secondaryCtaLabel: 'Careers & Recruitment',
  },
};

function buildDefaultBlueprint(code: OrgTypeCode): CategoryTemplateBlueprint {
  const org = ORG_TYPE_BY_CODE[code] ?? ORG_TYPE_BY_CODE['ET-001'];
  const base = DEFAULT_BLUEPRINTS[code] ?? DEFAULT_BLUEPRINTS['ET-001'];
  return {
    ...base,
    sections: org.defaultSections.map((name) => ({ name, enabled: true })),
  };
}

function loadBlueprints(): Record<OrgTypeCode, CategoryTemplateBlueprint> {
  const initial = Object.fromEntries(
    ORGANIZATION_TYPES.map((org) => [org.code, buildDefaultBlueprint(org.code)]),
  ) as Record<OrgTypeCode, CategoryTemplateBlueprint>;
  if (typeof window === 'undefined') return initial;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return initial;
    const parsed = JSON.parse(raw) as Partial<Record<OrgTypeCode, CategoryTemplateBlueprint>>;
    for (const org of ORGANIZATION_TYPES) {
      const saved = parsed[org.code];
      if (saved && saved.orgTypeCode === org.code) {
        initial[org.code] = {
          ...initial[org.code],
          ...saved,
          sections: Array.isArray(saved.sections) && saved.sections.length > 0 ? saved.sections : initial[org.code].sections,
        };
      }
    }
  } catch {
    // Ignore storage read errors.
  }
  return initial;
}

function buildCategoryPreviewSiteData(bp: CategoryTemplateBlueprint): SiteData {
  const org = ORG_TYPE_BY_CODE[bp.orgTypeCode];
  const siteTemplate: SiteTemplate = bp.orgTypeCode === 'ET-002'
    ? 'ngo'
    : bp.orgTypeCode === 'ET-003'
      ? 'hospital'
      : 'institute';

  const sampleServicesByCategory: Record<OrgTypeCode, Array<{ title: string; description: string }>> = {
    'ET-001': [
      { title: 'Smart Classrooms & Labs', description: 'Digital boards, STEM robotics lab, and modern science laboratories.' },
      { title: 'Sports & Co-Curriculars', description: 'Dedicated athletics ground, music, art, and Olympiad preparation.' },
      { title: 'Safe GPS School Transport', description: 'CCTV-monitored bus routes covering all major city sectors.' },
    ],
    'ET-002': [
      { title: 'Free Education & Scholarships', description: 'Merit scholarships, books, and digital learning centers for underserved youth.' },
      { title: 'Rural Healthcare Camps', description: 'Monthly free check-up camps, eye care, and maternal nutrition drives.' },
      { title: 'Women Skill & Livelihood', description: 'Self-help groups, vocational training, and micro-enterprise support.' },
    ],
    'ET-003': [
      { title: '24×7 Emergency & Trauma Care', description: 'Dedicated ambulance fleet, rapid triage, and critical care ICU specialists.' },
      { title: 'Cardiology & Orthopedics', description: 'Advanced cath lab, joint replacement, and physiotherapy rehabilitation.' },
      { title: 'NABL Pathology & Radiology', description: 'Same-day digital lab reports, 3T MRI, CT scan, and ultrasound diagnostics.' },
    ],
    'ET-004': [
      { title: 'UG & PG Degree Programs', description: 'Industry-aligned curricula across Engineering, Management, and Sciences.' },
      { title: 'Campus Placement Cell', description: 'Dedicated training, mock interviews, and 100+ annual campus recruiters.' },
      { title: 'Research & Innovation Hub', description: 'Funded student startups, patent cell, and IEEE digital library access.' },
    ],
    'ET-005': [
      { title: 'Live Hybrid Batches', description: 'Interactive classroom & live online lectures with recorded revision access.' },
      { title: 'All-India CBT Test Series', description: 'Real exam-pattern online mocks with instant percentile & rank analytics.' },
      { title: '1-on-1 Doubt Mentorship', description: 'Daily practice papers (DPPs) and personal strategy sessions with rankers.' },
    ],
    'ET-006': [
      { title: 'Precision Manufacturing', description: 'Automated CNC lines with strict ISO 9001:2015 quality assurance.' },
      { title: 'Enterprise B2B Supply', description: 'On-time bulk fulfillment and custom OEM engineering across India.' },
      { title: 'After-Sales & AMC Support', description: 'Dedicated field engineers and rapid spares availability.' },
    ],
    'ET-007': [
      { title: 'Direct Benefit Schemes', description: 'Transparent online application and real-time status tracking for citizens.' },
      { title: 'Official Circulars & GOs', description: 'Verified downloadable government orders, gazettes, and notifications.' },
      { title: 'Citizen Grievance Portal', description: 'Time-bound SLA tracking with block and district nodal officers.' },
    ],
    'ET-008': [
      { title: 'National Infrastructure Projects', description: 'Large-scale power, transport, and energy execution with live milestones.' },
      { title: 'E-Procurement & Tenders', description: 'Transparent NIT publications, vendor registration, and bid schedules.' },
      { title: 'Recruitment & Apprenticeships', description: 'Official GATE, Management Trainee, and technical recruitment drives.' },
    ],
  };

  return {
    site: {
      username: `sample-${org.slug}`,
      title: `Model ${org.name} — Template Preview`,
      tagline: bp.tagline,
      about: `${org.description} This live preview shows how the ${TEMPLATE_BY_KEY[bp.templateFamily].name} template renders for ${org.name} (${org.code}) organizations on ELTNOY.`,
      siteTemplate,
      organizationTypeCode: bp.orgTypeCode,
      templateFamily: bp.templateFamily,
      instituteCode: org.idExample,
      brandingRemoved: false,
      brandingCompany: { name: 'ELTNOY Pvt Ltd', email: 'eltnoyofficial@gmail.com' },
      socialLinks: {},
      importantLinks: [
        { label: bp.primaryCtaLabel || 'Apply Now', url: '#contact' },
        { label: bp.secondaryCtaLabel || 'Learn More', url: '#about' },
      ],
      showSections: Object.fromEntries(SECTION_KEYS.map((k) => [k, true])),
      builderContent: {
        instituteName: `Model ${org.name}`,
        tagline: bp.tagline,
        about: org.description,
        mission: `Delivering world-class ${org.name.toLowerCase()} services with transparency, accessibility, and digital excellence.`,
        vision: `Empowering every stakeholder through modern ELTNOY digital infrastructure.`,
        theme: {
          primaryColor: bp.primaryColor,
          secondaryColor: bp.secondaryColor,
          accentColor: bp.accentColor,
        },
        hero: {
          eyebrow: bp.heroEyebrow,
          heading: bp.heroHeading,
          highlightWord: org.name,
          description: bp.tagline,
          primaryCtaLabel: bp.primaryCtaLabel,
          primaryCtaHref: '#contact',
          secondaryCtaLabel: bp.secondaryCtaLabel,
          secondaryCtaHref: '#about',
          imageId: '',
        },
        services: sampleServicesByCategory[bp.orgTypeCode],
        facilities: bp.sections.filter((s) => s.enabled).map((s) => s.name),
        courses: bp.orgTypeCode === 'ET-005' || bp.orgTypeCode === 'ET-004' || bp.orgTypeCode === 'ET-001'
          ? [
              { title: 'Foundation & Core Program', detail: 'Structured curriculum with weekly assessments & mentorship.' },
              { title: 'Advanced Merit Track', detail: 'Intensive exam & skill preparation with live analytics.' },
            ]
          : [],
        doctors: bp.orgTypeCode === 'ET-003'
          ? [
              { name: 'Dr. Ananya Sharma', specialty: 'Cardiology', qualification: 'MD, DM (AIIMS)' },
              { name: 'Dr. Vikram Patel', specialty: 'Orthopedics', qualification: 'MS (Ortho)' },
              { name: 'Dr. Meera Joshi', specialty: 'General Medicine', qualification: 'MD (Medicine)' },
            ]
          : [],
        emergencyPhone: bp.orgTypeCode === 'ET-003' ? '08062180615 (24×7 ER)' : '',
        appointmentHours: bp.orgTypeCode === 'ET-003' ? 'Mon–Sat · 9:00 AM – 8:00 PM' : '',
        announcements: [
          { title: `${org.name} 2026–27 Digital Portal Live`, date: '10 Dec 2026', body: `Configured using Super Admin ${TEMPLATE_BY_KEY[bp.templateFamily].name} blueprint.` },
        ],
        contactEmail: 'eltnoyofficial@gmail.com',
        contactPhone: '08062180615',
        address: 'Indore, Madhya Pradesh, India',
        mapEmbedUrl: '',
        footerText: `Official ${org.name} Portal · Powered by ELTNOY Technology`,
        sectionOrder: bp.sections.filter((s) => s.enabled).map((s) => s.name),
        enabledSections: Object.fromEntries(bp.sections.map((s) => [s.name, s.enabled])),
      },
    },
    institute: {
      name: `Model ${org.name}`,
      type: org.name,
      registrationNumber: org.idExample,
      affiliation: org.shortLabel,
      address: 'Indore, Madhya Pradesh',
      state: 'Madhya Pradesh',
      district: 'Indore',
      pinCode: '452001',
      email: 'eltnoyofficial@gmail.com',
      phone: '08062180615',
      website: `https://sample-${org.slug}.eltnoy.com`,
      head: { name: 'Authorized Director', designation: 'Head of Institution' },
    },
    media: { logo: null, banner: null, gallery: [], videos: [] },
    notices: [
      { id: 'preview-n1', title: `New ${org.name} Announcement & Schedule`, body: `Sample official notice rendered inside the ${org.name} website template.`, linkUrl: '', publishedAt: '2026-12-10T06:00:00Z' },
    ],
    examinations: [],
    listings: [],
  };
}

interface CategoryTemplateManagerProps {
  websites: CategoryQueueSummaryRow[];
  publicHost: string;
  onFilterQueueByCategory: (code: OrgTypeCode) => void;
  onOpenAdminEditor: (instituteId: string) => void;
  onOpenAdminPreview: (instituteId: string) => void;
}

export const CategoryTemplateManager: React.FC<CategoryTemplateManagerProps> = ({
  websites,
  publicHost,
  onFilterQueueByCategory,
  onOpenAdminEditor,
  onOpenAdminPreview,
}) => {
  const [selectedCode, setSelectedCode] = useState<OrgTypeCode>('ET-001');
  const [blueprints, setBlueprints] = useState<Record<OrgTypeCode, CategoryTemplateBlueprint>>(loadBlueprints);
  const [newSectionName, setNewSectionName] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');

  const currentOrg = ORG_TYPE_BY_CODE[selectedCode];
  const currentBp = blueprints[selectedCode];

  const countsByCategory = useMemo(() => {
    const map: Record<string, { total: number; published: number }> = {};
    for (const org of ORGANIZATION_TYPES) map[org.code] = { total: 0, published: 0 };
    for (const w of websites) {
      const key = w.organizationTypeCode in map ? w.organizationTypeCode : 'ET-001';
      map[key].total += 1;
      if (w.status === 'active' || w.publishStatus === 'published') map[key].published += 1;
    }
    return map;
  }, [websites]);

  const categoryWebsites = useMemo(
    () => websites.filter((w) => (w.organizationTypeCode || 'ET-001') === selectedCode),
    [websites, selectedCode],
  );

  const updateCurrent = (patch: Partial<CategoryTemplateBlueprint>) => {
    setBlueprints((prev) => ({
      ...prev,
      [selectedCode]: { ...prev[selectedCode], ...patch },
    }));
  };

  const saveBlueprints = () => {
    const stamped: Record<OrgTypeCode, CategoryTemplateBlueprint> = {
      ...blueprints,
      [selectedCode]: { ...blueprints[selectedCode], updatedAt: new Date().toISOString() },
    };
    setBlueprints(stamped);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stamped));
      } catch {
        // Ignore storage errors.
      }
    }
    setStatusMsg(`${currentOrg.name} (${currentOrg.code}) template blueprint saved (${TEMPLATE_BY_KEY[stamped[selectedCode].templateFamily].name}).`);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => setStatusMsg(null), 3500);
    }
  };

  const resetCurrent = () => {
    const fresh = buildDefaultBlueprint(selectedCode);
    setBlueprints((prev) => ({ ...prev, [selectedCode]: fresh }));
    setStatusMsg(`${currentOrg.name} blueprint reset to default.`);
  };

  const toggleSection = (index: number) => {
    const nextSections = currentBp.sections.map((sec, i) => (i === index ? { ...sec, enabled: !sec.enabled } : sec));
    updateCurrent({ sections: nextSections });
  };

  const addCustomSection = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSectionName.trim();
    if (!trimmed) return;
    if (currentBp.sections.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      setNewSectionName('');
      return;
    }
    updateCurrent({ sections: [...currentBp.sections, { name: trimmed, enabled: true }] });
    setNewSectionName('');
  };

  const removeSection = (index: number) => {
    updateCurrent({ sections: currentBp.sections.filter((_, i) => i !== index) });
  };

  return (
    <div className="space-y-5">
      {/* 8-Category Selector Grid */}
      <div>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-eltnoy-navy-800">Select Organization Category (8 Categories)</h3>
            <p className="text-xs text-slate-500">Har category ka apna website template, color theme, sections aur hero copy setup karein.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold text-brand-800">
            <Sparkles className="h-3.5 w-3.5" /> Category-Wise Website Setup
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {ORGANIZATION_TYPES.map((org) => {
            const active = selectedCode === org.code;
            const stats = countsByCategory[org.code] ?? { total: 0, published: 0 };
            const bp = blueprints[org.code];
            const tpl = TEMPLATE_BY_KEY[bp.templateFamily];
            return (
              <button
                key={org.code}
                type="button"
                onClick={() => { setSelectedCode(org.code); setStatusMsg(null); }}
                className={`rounded-2xl border-2 p-3.5 text-left transition ${
                  active
                    ? 'border-brand-600 bg-brand-50/70 shadow-sm ring-2 ring-brand-600/15'
                    : 'border-slate-200 bg-white hover:border-brand-300 hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] font-extrabold ${org.badgeClass}`}>
                    {org.code}
                  </span>
                  <span className="text-[11px] font-bold text-slate-600">
                    {stats.total} site{stats.total === 1 ? '' : 's'}
                  </span>
                </div>
                <p className="mt-2 text-sm font-black text-eltnoy-navy-800">{org.name}</p>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-500">{tpl.name} · {bp.sections.filter((s) => s.enabled).length} sections</p>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <span className="h-3.5 w-3.5 rounded-full border border-white shadow-xs" style={{ backgroundColor: bp.primaryColor }} />
                    <span className="h-3.5 w-3.5 rounded-full border border-white shadow-xs" style={{ backgroundColor: bp.secondaryColor }} />
                    <span className="h-3.5 w-3.5 rounded-full border border-white shadow-xs" style={{ backgroundColor: bp.accentColor }} />
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700">{stats.published} Live</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {statusMsg && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Selected Category Blueprint Studio */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Category Header Banner */}
        <div
          className="p-5 text-white flex flex-wrap items-center justify-between gap-4"
          style={{ background: `linear-gradient(135deg, ${currentBp.primaryColor}, ${currentBp.secondaryColor})` }}
        >
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/85">
              <LayoutTemplate className="h-4 w-4" />
              <span>{currentOrg.name} Website Blueprint</span>
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-[10px] text-white">{currentOrg.code} · {currentOrg.idPrefix}</span>
            </div>
            <h3 className="mt-1.5 text-xl font-black tracking-tight">{currentOrg.name} — {TEMPLATE_BY_KEY[currentBp.templateFamily].name}</h3>
            <p className="mt-1 text-xs text-white/85">{currentOrg.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => { setPreviewViewport('desktop'); setPreviewOpen(true); }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-slate-900 shadow-sm hover:bg-slate-100"
            >
              <Eye className="h-4 w-4" /> Live Template Preview
            </button>
            <button
              type="button"
              onClick={() => onFilterQueueByCategory(selectedCode)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-white/25"
            >
              <Globe className="h-4 w-4" /> View {currentOrg.name} Sites ({categoryWebsites.length})
            </button>
            <button
              type="button"
              onClick={saveBlueprints}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-400"
            >
              <Save className="h-4 w-4" /> Save Setup
            </button>
          </div>
        </div>

        <div className="p-5 space-y-6">
          {/* 1. Template Family Selector (5 Designs) */}
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h4 className="flex items-center gap-2 text-sm font-extrabold text-eltnoy-navy-800">
                <LayoutTemplate className="h-4 w-4 text-brand-700" />
                1. Choose {currentOrg.name} Template Design (5 Layouts)
              </h4>
              <button
                type="button"
                onClick={resetCurrent}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {WEBSITE_TEMPLATES.map((tpl) => {
                const active = currentBp.templateFamily === tpl.key;
                return (
                  <button
                    key={tpl.key}
                    type="button"
                    onClick={() => updateCurrent({ templateFamily: tpl.key })}
                    className={`overflow-hidden rounded-xl border-2 text-left transition ${
                      active ? 'border-brand-600 bg-brand-50/40 shadow-sm ring-2 ring-brand-600/15' : 'border-slate-200 bg-white hover:border-brand-300'
                    }`}
                  >
                    <div className={`flex h-16 flex-col justify-between bg-gradient-to-r ${tpl.heroGradient} p-2.5 text-white`}>
                      <div className="flex items-center justify-between">
                        <span className="rounded bg-white/20 px-1.5 py-0.5 text-[9px] font-extrabold">{tpl.shortTag}</span>
                        {active && <CheckCircle2 className="h-4 w-4 text-white" />}
                      </div>
                      <div className="space-y-1 opacity-80">
                        <div className="h-1 w-3/4 rounded-full bg-white" />
                        <div className="h-1 w-1/2 rounded-full bg-white/70" />
                      </div>
                    </div>
                    <div className="p-2.5">
                      <p className="truncate text-xs font-extrabold text-eltnoy-navy-800">{tpl.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-[10px] leading-3.5 text-slate-500">{tpl.highlights.slice(0, 2).join(' · ')}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Theme Color Palette & Presets */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
              <h4 className="flex items-center gap-2 text-sm font-extrabold text-eltnoy-navy-800">
                <Palette className="h-4 w-4 text-brand-700" />
                2. Color Theme &amp; Brand Palette
              </h4>
              <div className="grid gap-2 sm:grid-cols-2">
                {WEBSITE_THEME_PRESETS.map((preset) => {
                  const active = currentBp.primaryColor === preset.primaryColor && currentBp.accentColor === preset.accentColor;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateCurrent({
                        primaryColor: preset.primaryColor,
                        secondaryColor: preset.secondaryColor,
                        accentColor: preset.accentColor,
                      })}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                        active ? 'border-brand-600 bg-white font-extrabold text-eltnoy-navy-800 shadow-xs' : 'border-slate-200 bg-white/80 font-semibold text-slate-700 hover:border-brand-300'
                      }`}
                    >
                      <span className="truncate">{preset.name}</span>
                      <span className="flex shrink-0 items-center gap-1">
                        <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: preset.primaryColor }} />
                        <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: preset.accentColor }} />
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <label className="text-[11px] font-bold text-slate-600">
                  Primary
                  <input type="color" value={currentBp.primaryColor} onChange={(e) => updateCurrent({ primaryColor: e.target.value })} className="mt-1 h-8 w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5" />
                </label>
                <label className="text-[11px] font-bold text-slate-600">
                  Secondary
                  <input type="color" value={currentBp.secondaryColor} onChange={(e) => updateCurrent({ secondaryColor: e.target.value })} className="mt-1 h-8 w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5" />
                </label>
                <label className="text-[11px] font-bold text-slate-600">
                  Accent / CTA
                  <input type="color" value={currentBp.accentColor} onChange={(e) => updateCurrent({ accentColor: e.target.value })} className="mt-1 h-8 w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5" />
                </label>
              </div>
            </div>

            {/* 3. Category Sections Setup */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-sm font-extrabold text-eltnoy-navy-800">
                  <Layers className="h-4 w-4 text-brand-700" />
                  3. {currentOrg.name} Website Sections ({currentBp.sections.filter((s) => s.enabled).length}/{currentBp.sections.length})
                </h4>
              </div>
              <div className="flex flex-wrap gap-2">
                {currentBp.sections.map((sec, idx) => (
                  <div
                    key={`${sec.name}-${idx}`}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                      sec.enabled ? 'border-brand-300 bg-white text-eltnoy-navy-800 shadow-2xs' : 'border-slate-200 bg-slate-100 text-slate-400 line-through'
                    }`}
                  >
                    <button type="button" onClick={() => toggleSection(idx)} className="inline-flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${sec.enabled ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                      {sec.name}
                    </button>
                    {idx >= currentOrg.defaultSections.length && (
                      <button type="button" onClick={() => removeSection(idx)} aria-label={`Remove ${sec.name}`} className="text-slate-400 hover:text-rose-600">
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <form onSubmit={addCustomSection} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newSectionName}
                  onChange={(e) => setNewSectionName(e.target.value)}
                  placeholder={`Add custom section for ${currentOrg.name} (e.g. Live Meet, Downloads)`}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-brand-600"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-600"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </form>
            </div>
          </div>

          {/* 4. Default Hero & CTA Content */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            <h4 className="text-sm font-extrabold text-eltnoy-navy-800">4. Default Hero Banner &amp; CTA Text ({currentOrg.name})</h4>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs font-bold text-slate-700">
                Hero Eyebrow
                <input
                  type="text"
                  value={currentBp.heroEyebrow}
                  onChange={(e) => updateCurrent({ heroEyebrow: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                Hero Heading
                <input
                  type="text"
                  value={currentBp.heroHeading}
                  onChange={(e) => updateCurrent({ heroHeading: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700 sm:col-span-2 lg:col-span-1">
                Tagline / Subtitle
                <input
                  type="text"
                  value={currentBp.tagline}
                  onChange={(e) => updateCurrent({ tagline: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Primary Button Label
                <input
                  type="text"
                  value={currentBp.primaryCtaLabel}
                  onChange={(e) => updateCurrent({ primaryCtaLabel: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Secondary Button Label
                <input
                  type="text"
                  value={currentBp.secondaryCtaLabel}
                  onChange={(e) => updateCurrent({ secondaryCtaLabel: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </label>
            </div>
          </div>

          {/* 5. Websites Registered Under This Category */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold text-eltnoy-navy-800">
                Registered {currentOrg.name} Websites ({categoryWebsites.length})
              </h4>
              {categoryWebsites.length > 0 && (
                <button
                  type="button"
                  onClick={() => onFilterQueueByCategory(selectedCode)}
                  className="text-xs font-extrabold text-brand-700 hover:underline"
                >
                  Open in Approval Queue →
                </button>
              )}
            </div>
            {categoryWebsites.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
                No {currentOrg.name} websites registered yet. Jab bhi koi {currentOrg.name} register karega, uska website yahan aur Approval Queue me show hoga.
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {categoryWebsites.slice(0, 6).map((site) => {
                  const slug = site.username ?? site.requestedUsername;
                  return (
                    <div key={site.instituteId} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col justify-between gap-2">
                      <div>
                        <p className="truncate text-xs font-extrabold text-eltnoy-navy-800">{site.instituteName}</p>
                        <p className="font-mono text-[11px] font-bold text-brand-700">{slug ? subdomainUrl(slug) : 'No subdomain'}</p>
                        <p className="mt-0.5 text-[10px] text-slate-500">
                          {TEMPLATE_BY_KEY[site.templateFamily as TemplateFamily]?.name ?? 'Premium Modern'} · {site.completionPercent}% complete
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenAdminEditor(site.instituteId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-brand-600"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenAdminPreview(site.instituteId)}
                          className="rounded-lg border border-brand-200 bg-white px-2.5 py-1 text-[11px] font-bold text-brand-800 hover:bg-brand-50"
                        >
                          Preview
                        </button>
                        {site.status === 'active' && site.username && (
                          <a
                            href={siteUrl(site.username, publicHost)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                          >
                            Live
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Live Category Template Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" aria-label={`Live template preview for ${currentOrg.name}`}>
          <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3">
              <div>
                <h3 className="text-sm font-extrabold text-eltnoy-navy-800">
                  Live Blueprint Preview — {currentOrg.name} ({currentOrg.code}) · {TEMPLATE_BY_KEY[currentBp.templateFamily].name}
                </h3>
                <p className="text-xs text-slate-500">Previewing configured template, theme colors, hero text, and category sections.</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-bold">
                  <button type="button" onClick={() => setPreviewViewport('desktop')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${previewViewport === 'desktop' ? 'bg-brand-50 text-brand-800' : 'text-slate-600'}`}><Monitor className="h-3.5 w-3.5" /> Desktop</button>
                  <button type="button" onClick={() => setPreviewViewport('mobile')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${previewViewport === 'mobile' ? 'bg-brand-50 text-brand-800' : 'text-slate-600'}`}><Smartphone className="h-3.5 w-3.5" /> Mobile</button>
                </div>
                <button type="button" onClick={() => setPreviewOpen(false)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100">Close</button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto bg-slate-100 p-3">
              <div className={`mx-auto overflow-hidden rounded-xl border border-brand-200 bg-white shadow-sm transition-all ${previewViewport === 'mobile' ? 'max-w-[400px]' : 'w-full'}`}>
                <InstituteSite
                  preview
                  data={buildCategoryPreviewSiteData(currentBp)}
                  candidatePortal={`https://${publicHost}/login/candidate`}
                  mediaUrl={(id) => id}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

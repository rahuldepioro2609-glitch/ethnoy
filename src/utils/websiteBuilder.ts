/**
 * Shared Multi-Organization Website Builder domain model (No React).
 * Used by both frontend (registration wizard, institute CMS, publish request, Super Admin, public site)
 * and backend (API validation, auto Institute ID formatting, completion scoring, domain helpers).
 */
import { z } from 'zod';

export const ORG_TYPE_CODES = [
  'ET-001',
  'ET-002',
  'ET-003',
  'ET-004',
  'ET-005',
  'ET-006',
  'ET-007',
  'ET-008',
] as const;
export type OrgTypeCode = typeof ORG_TYPE_CODES[number];

export const ORG_TYPE_SLUGS = [
  'school',
  'ngo',
  'hospital',
  'college',
  'academy',
  'industry',
  'government',
  'psu',
] as const;
export type OrgTypeSlug = typeof ORG_TYPE_SLUGS[number];

export interface OrganizationTypeMeta {
  code: OrgTypeCode;
  slug: OrgTypeSlug;
  name: string;
  shortLabel: string;
  idPrefix: string;
  idDigits: number;
  idExample: string;
  description: string;
  accentHex: string;
  badgeClass: string;
  defaultSections: readonly string[];
  recommendedFields: readonly string[];
}

export const ORGANIZATION_TYPES: readonly OrganizationTypeMeta[] = Object.freeze([
  {
    code: 'ET-001',
    slug: 'school',
    name: 'School',
    shortLabel: 'K-12 School',
    idPrefix: 'EL-001-S',
    idDigits: 9,
    idExample: 'EL-001-S000000001',
    description: 'Primary, secondary, and senior secondary schools with admissions, academics, exams, results & gallery.',
    accentHex: '#4F46E5',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    defaultSections: ['Home', 'About School', 'Academics', 'Admissions', 'Examinations', 'Results', 'Notices', 'Gallery', 'Contact'],
    recommendedFields: ['Affiliation Board (CBSE/ICSE/State)', 'UDISE / School Code', 'Classes Offered'],
  },
  {
    code: 'ET-002',
    slug: 'ngo',
    name: 'NGO',
    shortLabel: 'NGO / Trust',
    idPrefix: 'EL-001-NGO',
    idDigits: 6,
    idExample: 'EL-001-NGO000001',
    description: 'Non-profits, trusts, and foundations showcasing missions, social projects, campaigns, donations & reports.',
    accentHex: '#059669',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    defaultSections: ['Home', 'About Us', 'Our Mission', 'Projects', 'Campaigns', 'Donations', 'Gallery', 'Reports', 'Contact'],
    recommendedFields: ['NGO Darpan / 12A / 80G Number', 'Focus Areas', 'Operational States'],
  },
  {
    code: 'ET-003',
    slug: 'hospital',
    name: 'Hospital',
    shortLabel: 'Hospital & Clinic',
    idPrefix: 'EL-001-HOS',
    idDigits: 6,
    idExample: 'EL-001-HOS000001',
    description: 'Hospitals and healthcare centers featuring departments, doctors, services, facilities, appointments & health notices.',
    accentHex: '#0284C7',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    defaultSections: ['Home', 'About Hospital', 'Departments', 'Doctors', 'Services', 'Facilities', 'Appointments', 'Health Notices', 'Contact'],
    recommendedFields: ['NABH / Clinical Reg. No.', 'Bed Capacity', 'Emergency / OPD Hours'],
  },
  {
    code: 'ET-004',
    slug: 'college',
    name: 'College',
    shortLabel: 'College / University',
    idPrefix: 'EL-001-COL',
    idDigits: 6,
    idExample: 'EL-001-COL000001',
    description: 'Higher education colleges with departments, courses, admissions, faculty, exams, results & placements.',
    accentHex: '#6D28D9',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    defaultSections: ['Home', 'About College', 'Departments', 'Courses', 'Admissions', 'Faculty', 'Examinations', 'Results', 'Placements', 'Contact'],
    recommendedFields: ['Affiliating University / AICTE / UGC', 'AISHE Code', 'Degree Streams'],
  },
  {
    code: 'ET-005',
    slug: 'academy',
    name: 'Kids Academy',
    shortLabel: 'Kids Academy / Coaching',
    idPrefix: 'EL-001-ACA',
    idDigits: 6,
    idExample: 'EL-001-ACA000001',
    description: 'Kids Academies & entrance exam coaching (RMS, Sainik School, RIMC Dehradun) with Live Study Room, Purchase Notes, Prospectus & forms.',
    accentHex: '#D97706',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    defaultSections: ['Home', 'Courses', 'Forms & Jobs', 'Purchase Notes', 'Live Study Room', 'Prospectus', 'Results', 'Faculty', 'Contact'],
    recommendedFields: ['Target Competitive Exams (RMS/Sainik/RIMC)', 'Admission Fee', 'Batch Mode (Online/Offline)'],
  },
  {
    code: 'ET-006',
    slug: 'industry',
    name: 'Industry',
    shortLabel: 'Industry / Enterprise',
    idPrefix: 'EL-001-IND',
    idDigits: 6,
    idExample: 'EL-001-IND000001',
    description: 'Manufacturing and corporate enterprises showcasing products, services, certifications, careers & contact.',
    accentHex: '#334155',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    defaultSections: ['Home', 'About Company', 'Products', 'Services', 'Manufacturing', 'Certifications', 'Careers', 'Contact'],
    recommendedFields: ['CIN / MSME / Udyam Number', 'Industry Sector', 'ISO Certifications'],
  },
  {
    code: 'ET-007',
    slug: 'government',
    name: 'Government Sector',
    shortLabel: 'Government Dept.',
    idPrefix: 'EL-001-GOV',
    idDigits: 6,
    idExample: 'EL-001-GOV000001',
    description: 'Government departments and public bodies publishing department profiles, schemes, citizen services, notices & circulars.',
    accentHex: '#1D4ED8',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    defaultSections: ['Home', 'Department Profile', 'Schemes', 'Citizen Services', 'Notices', 'Circulars', 'Documents', 'Contact'],
    recommendedFields: ['Ministry / State Department', 'Jurisdiction', 'Official Gazette Code'],
  },
  {
    code: 'ET-008',
    slug: 'psu',
    name: 'PSUs',
    shortLabel: 'Public Sector Undertaking',
    idPrefix: 'EL-001-PSU',
    idDigits: 6,
    idExample: 'EL-001-PSU000001',
    description: 'Public Sector Undertakings highlighting operations, projects, tenders, careers, notices & annual reports.',
    accentHex: '#0F766E',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    defaultSections: ['Home', 'About PSU', 'Operations', 'Projects', 'Tenders', 'Careers', 'Notices', 'Reports', 'Contact'],
    recommendedFields: ['PSU Category (Maharatna/Navratna/State)', 'Administrative Ministry', 'Tender Portal Reference'],
  },
]);

export const ORG_TYPE_BY_CODE: Readonly<Record<OrgTypeCode, OrganizationTypeMeta>> = Object.freeze(
  Object.fromEntries(ORGANIZATION_TYPES.map((t) => [t.code, t])) as Record<OrgTypeCode, OrganizationTypeMeta>,
);

export const ORG_TYPE_BY_SLUG: Readonly<Record<OrgTypeSlug, OrganizationTypeMeta>> = Object.freeze(
  Object.fromEntries(ORGANIZATION_TYPES.map((t) => [t.slug, t])) as Record<OrgTypeSlug, OrganizationTypeMeta>,
);

export function formatInstituteId(code: OrgTypeCode, sequenceNumber: number): string {
  const meta = ORG_TYPE_BY_CODE[code];
  const padded = String(Math.max(1, Math.trunc(sequenceNumber))).padStart(meta.idDigits, '0');
  return `${meta.idPrefix}${padded}`;
}

export const TEMPLATE_FAMILIES = [
  'premium_modern',
  'corporate_professional',
  'education_hub',
  'creative_visual',
  'minimal_premium',
] as const;
export type TemplateFamily = typeof TEMPLATE_FAMILIES[number];

export interface WebsiteTemplateMeta {
  key: TemplateFamily;
  designNumber: 1 | 2 | 3 | 4 | 5;
  name: string;
  shortTag: string;
  description: string;
  highlights: readonly string[];
  heroGradient: string;
  cardAccent: string;
}

export const WEBSITE_TEMPLATES: readonly WebsiteTemplateMeta[] = Object.freeze([
  {
    key: 'premium_modern',
    designNumber: 1,
    name: 'Premium Modern',
    shortTag: 'Design 1',
    description: 'Large hero banner, bold navigation, full-width organization photography, modern cards, stats & premium footer.',
    highlights: ['Large Hero Banner', 'Modern KPI Stats', 'Card Grid Highlights', 'Premium Footer'],
    heroGradient: 'from-[#1E1450] via-[#4C1D95] to-[#6D28D9]',
    cardAccent: '#6D28D9',
  },
  {
    key: 'corporate_professional',
    designNumber: 2,
    name: 'Corporate Professional',
    shortTag: 'Design 2',
    description: 'Clean executive layout with structured typography, leadership desk, services/facilities matrix & corporate palette.',
    highlights: ['Executive Header', 'Leadership Desk', 'Structured Services', 'Corporate Palette'],
    heroGradient: 'from-[#0F172A] via-[#1E3A5F] to-[#1D4ED8]',
    cardAccent: '#1E3A5F',
  },
  {
    key: 'education_hub',
    designNumber: 3,
    name: 'Education / Organisation Hub',
    shortTag: 'Design 3',
    description: 'Dynamic portal built for programs, courses, examination notices, admissions, results & live announcements.',
    highlights: ['Programs & Courses', 'Exam & Notice Hub', 'Admissions & Results', 'Events Ticker'],
    heroGradient: 'from-[#1E1B4B] via-[#3730A3] to-[#4F46E5]',
    cardAccent: '#4338CA',
  },
  {
    key: 'creative_visual',
    designNumber: 4,
    name: 'Creative Visual',
    shortTag: 'Design 4',
    description: 'Large immersive photography, vibrant visual sections, rich media gallery, testimonials & highlighted services.',
    highlights: ['Visual Storytelling', 'Photo & Video Gallery', 'Testimonials Strip', 'Bold CTAs'],
    heroGradient: 'from-[#064E3B] via-[#0F766E] to-[#0284C7]',
    cardAccent: '#0F766E',
  },
  {
    key: 'minimal_premium',
    designNumber: 5,
    name: 'Minimal Premium',
    shortTag: 'Design 5',
    description: 'Ultra-clean editorial layout with refined typography, fast loading, accessible spacing & distraction-free reading.',
    highlights: ['Minimal Editorial', 'Fast & Accessible', 'Clean Typography', 'Focused Navigation'],
    heroGradient: 'from-[#18181B] via-[#27272A] to-[#3F3F46]',
    cardAccent: '#27272A',
  },
]);

export const TEMPLATE_BY_KEY: Readonly<Record<TemplateFamily, WebsiteTemplateMeta>> = Object.freeze(
  Object.fromEntries(WEBSITE_TEMPLATES.map((t) => [t.key, t])) as Record<TemplateFamily, WebsiteTemplateMeta>,
);

export const PUBLISH_STATUSES = [
  'draft',
  'incomplete',
  'ready_for_submission',
  'pending_approval',
  'under_review',
  'changes_requested',
  'approved',
  'published',
  'suspended',
] as const;
export type PublishStatus = typeof PUBLISH_STATUSES[number];

export const PUBLISH_STATUS_META: Readonly<Record<PublishStatus, { label: string; tone: 'slate' | 'amber' | 'green' | 'red' }>> = Object.freeze({
  draft: { label: 'Draft', tone: 'slate' },
  incomplete: { label: 'Incomplete', tone: 'amber' },
  ready_for_submission: { label: 'Ready for Submission', tone: 'green' },
  pending_approval: { label: 'Pending Approval', tone: 'amber' },
  under_review: { label: 'Under Review', tone: 'amber' },
  changes_requested: { label: 'Changes Requested', tone: 'red' },
  approved: { label: 'Approved', tone: 'green' },
  published: { label: 'Published', tone: 'green' },
  suspended: { label: 'Suspended', tone: 'red' },
});

/** Suggest a clean lowercase URL username from an organization name. */
export function suggestUsernameFromName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 26);
  if (cleaned.length >= 3) return cleaned;
  return `${cleaned || 'org'}portal`;
}

export interface BuilderDoctorItem {
  name: string;
  specialty: string;
  qualification: string;
}

export interface BuilderHeroConfig {
  eyebrow: string;
  heading: string;
  highlightWord: string;
  description: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  imageId: string;
}

export interface BuilderImpactMetric {
  value: string;
  label: string;
}

export interface BuilderDonationConfig {
  enabled: boolean;
  heading: string;
  description: string;
  amounts: string[];
  buttonLabel: string;
  paymentUrl: string;
}

export interface BuilderVolunteerConfig {
  enabled: boolean;
  heading: string;
  description: string;
  buttonLabel: string;
  contactLink: string;
}

export interface BuilderProjectItem {
  id: string;
  title: string;
  description: string;
  imageId: string;
  linkUrl: string;
}

export interface BuilderTestimonialItem {
  id: string;
  name: string;
  designation: string;
  quote: string;
  imageId: string;
}

export interface BuilderEventItem {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  description: string;
  imageId: string;
}

export interface BuilderArticleItem {
  id: string;
  title: string;
  date: string;
  excerpt: string;
  content: string;
  imageId: string;
  published: boolean;
}

export interface BuilderNewsletterConfig {
  enabled: boolean;
  heading: string;
  description: string;
}

export interface BuilderFormLinkRow {
  id: string;
  name: string;
  category: string;
  deadline: string;
  url: string;
}

export interface BuilderFormTablesConfig {
  table1Title: string;
  table1Rows: BuilderFormLinkRow[];
  table2Title: string;
  table2Rows: BuilderFormLinkRow[];
}

export interface BuilderNavTab {
  id: string;
  label: string;
  href: string;
  visible: boolean;
}

export interface BuilderTrustBadge {
  id: string;
  title: string;
  subtitle: string;
}

export interface BuilderStaffMember {
  id: string;
  name: string;
  role: string;
  imageId: string;
  photoUrl?: string;
  bio?: string;
}

export interface BuilderThemeConfig {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  missionImageId?: string;
}

export interface WebsiteThemePreset {
  id: string;
  name: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export const DEFAULT_WEBSITE_THEME: Readonly<Required<BuilderThemeConfig>> = Object.freeze({
  primaryColor: '#351078',
  secondaryColor: '#5126A5',
  accentColor: '#15945B',
  missionImageId: '',
});

export const WEBSITE_THEME_PRESETS: readonly WebsiteThemePreset[] = Object.freeze([
  {
    id: 'eltnoy-official',
    name: 'ELTNOY Purple & Green',
    description: 'Default ELTNOY organisational purple with emerald green CTAs',
    primaryColor: '#351078',
    secondaryColor: '#5126A5',
    accentColor: '#15945B',
  },
  {
    id: 'royal-emerald',
    name: 'Royal Navy & Emerald',
    description: 'Executive navy blue paired with vibrant emerald green',
    primaryColor: '#1E3A8A',
    secondaryColor: '#2563EB',
    accentColor: '#059669',
  },
  {
    id: 'forest-gold',
    name: 'Forest Green & Amber',
    description: 'Nature & rural welfare green with warm gold accents',
    primaryColor: '#14532D',
    secondaryColor: '#166534',
    accentColor: '#D97706',
  },
  {
    id: 'teal-coral',
    name: 'Deep Teal & Saffron',
    description: 'Modern social-impact teal with energetic saffron CTAs',
    primaryColor: '#0F766E',
    secondaryColor: '#0D9488',
    accentColor: '#EA580C',
  },
  {
    id: 'heritage-saffron',
    name: 'Saffron Heritage & Forest',
    description: 'Traditional Indian seva palette in terracotta & forest green',
    primaryColor: '#9A3412',
    secondaryColor: '#C2521A',
    accentColor: '#1E513B',
  },
  {
    id: 'slate-violet',
    name: 'Midnight Slate & Violet',
    description: 'Crisp corporate dark slate with violet & mint accents',
    primaryColor: '#1E293B',
    secondaryColor: '#4338CA',
    accentColor: '#10B981',
  },
]);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function resolveWebsiteTheme(theme?: Partial<BuilderThemeConfig> | null): Required<BuilderThemeConfig> {
  return {
    primaryColor: theme?.primaryColor && HEX_COLOR_RE.test(theme.primaryColor) ? theme.primaryColor : DEFAULT_WEBSITE_THEME.primaryColor,
    secondaryColor: theme?.secondaryColor && HEX_COLOR_RE.test(theme.secondaryColor) ? theme.secondaryColor : DEFAULT_WEBSITE_THEME.secondaryColor,
    accentColor: theme?.accentColor && HEX_COLOR_RE.test(theme.accentColor) ? theme.accentColor : DEFAULT_WEBSITE_THEME.accentColor,
    missionImageId: typeof theme?.missionImageId === 'string' ? theme.missionImageId.trim() : '',
  };
}

export interface BuilderPortalFormToggles {
  scholarship: boolean;
  freeEducation: boolean;
  membership: boolean;
  volunteer: boolean;
  job: boolean;
  internship: boolean;
  partnership: boolean;
  donation: boolean;
}

export interface BuilderPortalFeesConfig {
  scholarshipFeeInr?: number | null;
  membershipFeeInr?: number | null;
  volunteerFeeInr?: number | null;
  partnershipFeeInr?: number | null;
  collaborationFeeInr?: number | null;
  jobFeeInr?: number | null;
}

export interface BuilderPortalFormLimitRule {
  maxApplications?: number | null;
  deadline?: string | null;
  onePerApplicant?: boolean;
}

export type ProgramLimitFormKey = 'scholarship' | 'job' | 'freeEducation';

export interface BuilderPortalFormLimits {
  scholarship?: BuilderPortalFormLimitRule;
  job?: BuilderPortalFormLimitRule;
  freeEducation?: BuilderPortalFormLimitRule;
}

export interface ProgramApplicationCounts {
  scholarship: number;
  job: number;
  freeEducation: number;
}

export interface BuilderPortalControls {
  forms: BuilderPortalFormToggles;
  fees: BuilderPortalFeesConfig;
  limits?: BuilderPortalFormLimits;
  closedNotice?: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeLimitRule(rule?: BuilderPortalFormLimitRule | null): BuilderPortalFormLimitRule {
  if (!rule || typeof rule !== 'object') return {};
  const out: BuilderPortalFormLimitRule = {};
  if (typeof rule.maxApplications === 'number' && Number.isFinite(rule.maxApplications) && rule.maxApplications > 0) {
    out.maxApplications = Math.floor(rule.maxApplications);
  }
  if (typeof rule.deadline === 'string' && ISO_DATE_RE.test(rule.deadline.trim())) {
    out.deadline = rule.deadline.trim();
  }
  if (rule.onePerApplicant === true) {
    out.onePerApplicant = true;
  }
  return out;
}

export const DEFAULT_PORTAL_CONTROLS: Readonly<Required<BuilderPortalControls>> = Object.freeze({
  forms: Object.freeze({
    scholarship: true,
    freeEducation: true,
    membership: true,
    volunteer: true,
    job: true,
    internship: true,
    partnership: true,
    donation: true,
  }),
  fees: Object.freeze({}),
  limits: Object.freeze({
    scholarship: Object.freeze({}),
    job: Object.freeze({}),
    freeEducation: Object.freeze({}),
  }),
  closedNotice: 'This form is currently closed by the organization. Please check back later or contact us for assistance.',
});

export function resolvePortalControls(cms?: Partial<BuilderContentPayload> | null): Required<BuilderPortalControls> {
  const raw = cms?.portalControls;
  return {
    forms: {
      scholarship: raw?.forms?.scholarship !== false,
      freeEducation: raw?.forms?.freeEducation !== false,
      membership: raw?.forms?.membership !== false,
      volunteer: raw?.forms?.volunteer !== false,
      job: raw?.forms?.job !== false,
      internship: raw?.forms?.internship !== false,
      partnership: raw?.forms?.partnership !== false,
      donation: raw?.forms?.donation !== false,
    },
    fees: {
      ...(typeof raw?.fees?.scholarshipFeeInr === 'number' ? { scholarshipFeeInr: raw.fees.scholarshipFeeInr } : {}),
      ...(typeof raw?.fees?.membershipFeeInr === 'number' ? { membershipFeeInr: raw.fees.membershipFeeInr } : {}),
      ...(typeof raw?.fees?.volunteerFeeInr === 'number' ? { volunteerFeeInr: raw.fees.volunteerFeeInr } : {}),
      ...(typeof raw?.fees?.partnershipFeeInr === 'number' ? { partnershipFeeInr: raw.fees.partnershipFeeInr } : {}),
      ...(typeof raw?.fees?.collaborationFeeInr === 'number' ? { collaborationFeeInr: raw.fees.collaborationFeeInr } : {}),
      ...(typeof raw?.fees?.jobFeeInr === 'number' ? { jobFeeInr: raw.fees.jobFeeInr } : {}),
    },
    limits: {
      scholarship: sanitizeLimitRule(raw?.limits?.scholarship),
      job: sanitizeLimitRule(raw?.limits?.job),
      freeEducation: sanitizeLimitRule(raw?.limits?.freeEducation),
    },
    closedNotice:
      typeof raw?.closedNotice === 'string' && raw.closedNotice.trim()
        ? raw.closedNotice.trim()
        : DEFAULT_PORTAL_CONTROLS.closedNotice,
  };
}

export interface FormLimitEvaluation {
  open: boolean;
  usedCount: number;
  maxApplications: number | null;
  remaining: number | null;
  deadline: string | null;
  onePerApplicant: boolean;
  limitReached: boolean;
  deadlinePassed: boolean;
  badgeLabel: string | null;
  reason: string | null;
}

export function getTodayIstDateString(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC+5:30 offset calculation if ICU timeZone is unavailable
  }
  const istMs = now.getTime() + 330 * 60_000;
  return new Date(istMs).toISOString().slice(0, 10);
}

export function evaluateFormLimitStatus(
  rule: BuilderPortalFormLimitRule | undefined,
  usedCount: number,
  todayIst: string = getTodayIstDateString(),
): FormLimitEvaluation {
  const cleanUsed = Math.max(0, Math.floor(Number.isFinite(usedCount) ? usedCount : 0));
  const max = typeof rule?.maxApplications === 'number' && Number.isFinite(rule.maxApplications) && rule.maxApplications > 0
    ? Math.floor(rule.maxApplications)
    : null;
  const deadline = typeof rule?.deadline === 'string' && ISO_DATE_RE.test(rule.deadline.trim())
    ? rule.deadline.trim()
    : null;
  const onePerApplicant = rule?.onePerApplicant === true;
  const deadlinePassed = Boolean(deadline && todayIst > deadline);
  const limitReached = Boolean(max !== null && cleanUsed >= max);
  const remaining = max !== null ? Math.max(0, max - cleanUsed) : null;
  let badgeLabel: string | null = null;
  let reason: string | null = null;
  if (deadlinePassed) {
    badgeLabel = 'Deadline Passed';
    reason = `Applications closed after the last date (${deadline}).`;
  } else if (limitReached) {
    badgeLabel = 'Applications Full';
    reason = `Maximum application limit (${max}) has been reached. No seats remaining.`;
  }
  return {
    open: !deadlinePassed && !limitReached,
    usedCount: cleanUsed,
    maxApplications: max,
    remaining,
    deadline,
    onePerApplicant,
    limitReached,
    deadlinePassed,
    badgeLabel,
    reason,
  };
}

export interface BuilderContentPayload {
  instituteName: string;
  tagline: string;
  about: string;
  mission: string;
  vision: string;
  theme?: BuilderThemeConfig;
  portalControls?: BuilderPortalControls;
  missionBullets?: string[];
  hero?: BuilderHeroConfig;
  impactMetrics?: BuilderImpactMetric[];
  donation?: BuilderDonationConfig;
  volunteer?: BuilderVolunteerConfig;
  projects?: BuilderProjectItem[];
  testimonials?: BuilderTestimonialItem[];
  events?: BuilderEventItem[];
  articles?: BuilderArticleItem[];
  newsletter?: BuilderNewsletterConfig;
  formTables?: BuilderFormTablesConfig;
  navTabs?: BuilderNavTab[];
  trustBadges?: BuilderTrustBadge[];
  focusAreas?: string[];
  staffMembers?: BuilderStaffMember[];
  whatsappNumber?: string;
  facilities: string[];
  services: Array<{ title: string; description: string }>;
  courses: Array<{ title: string; detail: string }>;
  announcements: Array<{ title: string; date: string; body: string }>;
  doctors?: BuilderDoctorItem[];
  emergencyPhone?: string;
  appointmentHours?: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  mapEmbedUrl: string;
  footerText: string;
  sectionOrder: string[];
  enabledSections: Record<string, boolean>;
}

export const defaultBuilderContent = (orgTypeCode: OrgTypeCode = 'ET-001', instituteName = ''): BuilderContentPayload => {
  const meta = ORG_TYPE_BY_CODE[orgTypeCode] ?? ORG_TYPE_BY_CODE['ET-001'];
  return {
    instituteName,
    tagline: '',
    about: '',
    mission: '',
    vision: '',
    theme: { ...DEFAULT_WEBSITE_THEME },
    portalControls: {
      forms: { ...DEFAULT_PORTAL_CONTROLS.forms },
      fees: {},
      limits: { scholarship: {}, job: {}, freeEducation: {} },
      closedNotice: DEFAULT_PORTAL_CONTROLS.closedNotice,
    },
    missionBullets: [],
    hero: {
      eyebrow: orgTypeCode === 'ET-002' ? 'TOGETHER WE CAN' : '',
      heading: '',
      highlightWord: '',
      description: '',
      primaryCtaLabel: '',
      primaryCtaHref: '',
      secondaryCtaLabel: '',
      secondaryCtaHref: '',
      imageId: '',
    },
    impactMetrics: [],
    donation: {
      enabled: false,
      heading: 'Your Donation Can Change Lives',
      description: 'Every contribution helps bring hope and create lasting change in communities.',
      amounts: ['₹500', '₹1,000', '₹2,500', '₹5,000'],
      buttonLabel: 'Donate Now',
      paymentUrl: '',
    },
    volunteer: {
      enabled: true,
      heading: 'Become A Volunteer',
      description: 'Join our team of dedicated volunteers and help us make a bigger impact.',
      buttonLabel: 'Join As Volunteer',
      contactLink: '',
    },
    projects: [],
    testimonials: [],
    events: [],
    articles: [],
    newsletter: {
      enabled: false,
      heading: 'Subscribe To Our Newsletter',
      description: 'Stay updated with our latest activities, events and success stories.',
    },
    formTables: {
      table1Title: 'Active Application & Scholarship Forms',
      table1Rows: [],
      table2Title: 'Important Portal & Download Links',
      table2Rows: [],
    },
    navTabs: [],
    trustBadges: [],
    focusAreas: [],
    staffMembers: [],
    whatsappNumber: '',
    facilities: [],
    services: [],
    courses: [],
    announcements: [],
    doctors: [],
    emergencyPhone: '',
    appointmentHours: '',
    contactEmail: '',
    contactPhone: '',
    address: '',
    mapEmbedUrl: '',
    footerText: '',
    sectionOrder: [...meta.defaultSections],
    enabledSections: Object.fromEntries(meta.defaultSections.map((s) => [s, true])),
  };
};

export interface CompletionAssessment {
  percent: number;
  missingItems: string[];
  readyForSubmission: boolean;
}

export function evaluateWebsiteCompletion(input: {
  username?: string | null;
  instituteName?: string | null;
  about?: string | null;
  mission?: string | null;
  contactEmail?: string | null;
  address?: string | null;
  hasLogo: boolean;
  hasBanner: boolean;
  photoCount: number;
}): CompletionAssessment {
  const checks: Array<{ label: string; ok: boolean; weight: number }> = [
    { label: 'Website username reserved', ok: Boolean(input.username && input.username.trim().length >= 3), weight: 15 },
    { label: 'Organization name', ok: Boolean(input.instituteName && input.instituteName.trim().length >= 2), weight: 10 },
    { label: 'About organization (min 20 chars)', ok: Boolean(input.about && input.about.trim().length >= 20), weight: 15 },
    { label: 'Mission / Vision details', ok: Boolean(input.mission && input.mission.trim().length >= 10), weight: 10 },
    { label: 'Contact email & address', ok: Boolean(input.contactEmail?.trim() && input.address?.trim()), weight: 10 },
    { label: 'Organization logo uploaded', ok: input.hasLogo, weight: 15 },
    { label: 'Hero banner uploaded', ok: input.hasBanner, weight: 15 },
    { label: 'Organization photographs (at least 1)', ok: input.photoCount >= 1, weight: 10 },
  ];
  let percent = 0;
  const missingItems: string[] = [];
  for (const c of checks) {
    if (c.ok) percent += c.weight;
    else missingItems.push(c.label);
  }
  return {
    percent: Math.min(100, percent),
    missingItems,
    // Allow submission once core identity & about are filled (>= 50%); photos can be uploaded if storage enabled.
    readyForSubmission: Boolean(input.username && input.instituteName?.trim() && input.about && input.about.trim().length >= 20),
  };
}

const safeLinkSchema = z.string().trim().max(500).refine(
  (v) => v === '' || /^(https?:\/\/|\/|#|mailto:|tel:)/i.test(v),
  'Link must start with https://, /, #, mailto:, or tel:',
);

const formLinkRowSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().max(80).default(''),
  deadline: z.string().trim().max(40).default(''),
  url: safeLinkSchema.default(''),
}).strict();

export const builderDraftSchema = z.object({
  organizationTypeCode: z.enum(ORG_TYPE_CODES).optional(),
  templateFamily: z.enum(TEMPLATE_FAMILIES),
  instituteName: z.string().trim().max(160).default(''),
  tagline: z.string().trim().max(220).default(''),
  about: z.string().trim().max(5000).default(''),
  mission: z.string().trim().max(2000).default(''),
  vision: z.string().trim().max(2000).default(''),
  theme: z.object({
    primaryColor: z.string().trim().regex(HEX_COLOR_RE, 'Use a valid 6-digit hex color like #351078').default(DEFAULT_WEBSITE_THEME.primaryColor),
    secondaryColor: z.string().trim().regex(HEX_COLOR_RE, 'Use a valid 6-digit hex color like #5126A5').default(DEFAULT_WEBSITE_THEME.secondaryColor),
    accentColor: z.string().trim().regex(HEX_COLOR_RE, 'Use a valid 6-digit hex color like #15945B').default(DEFAULT_WEBSITE_THEME.accentColor),
    missionImageId: z.string().trim().max(80).default(''),
  }).strict().optional(),
  portalControls: z.object({
    forms: z.object({
      scholarship: z.boolean().default(true),
      freeEducation: z.boolean().default(true),
      membership: z.boolean().default(true),
      volunteer: z.boolean().default(true),
      job: z.boolean().default(true),
      internship: z.boolean().default(true),
      partnership: z.boolean().default(true),
      donation: z.boolean().default(true),
    }).strict().default({ ...DEFAULT_PORTAL_CONTROLS.forms }),
    fees: z.object({
      scholarshipFeeInr: z.number().min(0).max(500000).nullable().optional(),
      membershipFeeInr: z.number().min(0).max(500000).nullable().optional(),
      volunteerFeeInr: z.number().min(0).max(500000).nullable().optional(),
      partnershipFeeInr: z.number().min(0).max(500000).nullable().optional(),
      collaborationFeeInr: z.number().min(0).max(500000).nullable().optional(),
      jobFeeInr: z.number().min(0).max(500000).nullable().optional(),
    }).strict().default({}),
    limits: z.object({
      scholarship: z.object({
        maxApplications: z.number().int().min(1).max(1_000_000).nullable().optional(),
        deadline: z.string().trim().regex(ISO_DATE_RE, 'Use YYYY-MM-DD date format').nullable().optional(),
        onePerApplicant: z.boolean().optional(),
      }).strict().optional(),
      job: z.object({
        maxApplications: z.number().int().min(1).max(1_000_000).nullable().optional(),
        deadline: z.string().trim().regex(ISO_DATE_RE, 'Use YYYY-MM-DD date format').nullable().optional(),
        onePerApplicant: z.boolean().optional(),
      }).strict().optional(),
      freeEducation: z.object({
        maxApplications: z.number().int().min(1).max(1_000_000).nullable().optional(),
        deadline: z.string().trim().regex(ISO_DATE_RE, 'Use YYYY-MM-DD date format').nullable().optional(),
        onePerApplicant: z.boolean().optional(),
      }).strict().optional(),
    }).strict().optional(),
    closedNotice: z.string().trim().max(400).default(DEFAULT_PORTAL_CONTROLS.closedNotice),
  }).strict().optional(),
  missionBullets: z.array(z.string().trim().min(1).max(180)).max(8).default([]),
  hero: z.object({
    eyebrow: z.string().trim().max(100).default(''),
    heading: z.string().trim().max(160).default(''),
    highlightWord: z.string().trim().max(80).default(''),
    description: z.string().trim().max(600).default(''),
    primaryCtaLabel: z.string().trim().max(60).default(''),
    primaryCtaHref: safeLinkSchema.default(''),
    secondaryCtaLabel: z.string().trim().max(60).default(''),
    secondaryCtaHref: safeLinkSchema.default(''),
    imageId: z.string().trim().max(80).default(''),
  }).strict().optional(),
  impactMetrics: z.array(z.object({
    value: z.string().trim().min(1).max(40),
    label: z.string().trim().min(1).max(80),
  }).strict()).max(8).default([]),
  donation: z.object({
    enabled: z.boolean().default(false),
    heading: z.string().trim().max(140).default(''),
    description: z.string().trim().max(500).default(''),
    amounts: z.array(z.string().trim().min(1).max(24)).max(6).default([]),
    buttonLabel: z.string().trim().max(50).default('Donate Now'),
    paymentUrl: safeLinkSchema.default(''),
  }).strict().optional(),
  volunteer: z.object({
    enabled: z.boolean().default(true),
    heading: z.string().trim().max(140).default(''),
    description: z.string().trim().max(500).default(''),
    buttonLabel: z.string().trim().max(50).default('Join As Volunteer'),
    contactLink: safeLinkSchema.default(''),
  }).strict().optional(),
  projects: z.array(z.object({
    id: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(140),
    description: z.string().trim().max(600).default(''),
    imageId: z.string().trim().max(80).default(''),
    linkUrl: safeLinkSchema.default(''),
  }).strict()).max(20).default([]),
  testimonials: z.array(z.object({
    id: z.string().trim().min(1).max(80),
    name: z.string().trim().min(1).max(100),
    designation: z.string().trim().max(100).default(''),
    quote: z.string().trim().min(1).max(600),
    imageId: z.string().trim().max(80).default(''),
  }).strict()).max(12).default([]),
  events: z.array(z.object({
    id: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(140),
    date: z.string().trim().max(40).default(''),
    time: z.string().trim().max(60).default(''),
    location: z.string().trim().max(140).default(''),
    description: z.string().trim().max(500).default(''),
    imageId: z.string().trim().max(80).default(''),
  }).strict()).max(20).default([]),
  articles: z.array(z.object({
    id: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(160),
    date: z.string().trim().max(40).default(''),
    excerpt: z.string().trim().max(400).default(''),
    content: z.string().trim().max(4000).default(''),
    imageId: z.string().trim().max(80).default(''),
    published: z.boolean().default(true),
  }).strict()).max(20).default([]),
  newsletter: z.object({
    enabled: z.boolean().default(false),
    heading: z.string().trim().max(140).default(''),
    description: z.string().trim().max(300).default(''),
  }).strict().optional(),
  formTables: z.object({
    table1Title: z.string().trim().max(120).default('Active Application & Scholarship Forms'),
    table1Rows: z.array(formLinkRowSchema).max(30).default([]),
    table2Title: z.string().trim().max(120).default('Important Portal & Download Links'),
    table2Rows: z.array(formLinkRowSchema).max(30).default([]),
  }).strict().optional(),
  navTabs: z.array(z.object({
    id: z.string().trim().min(1).max(60),
    label: z.string().trim().min(1).max(60),
    href: safeLinkSchema.default('#ngo-top'),
    visible: z.boolean().default(true),
  }).strict()).max(16).default([]),
  trustBadges: z.array(z.object({
    id: z.string().trim().min(1).max(60),
    title: z.string().trim().min(1).max(80),
    subtitle: z.string().trim().max(100).default(''),
  }).strict()).max(6).default([]),
  focusAreas: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  staffMembers: z.array(z.object({
    id: z.string().trim().min(1).max(60),
    name: z.string().trim().min(1).max(100),
    role: z.string().trim().max(100).default(''),
    imageId: z.string().trim().max(80).default(''),
    photoUrl: safeLinkSchema.default(''),
    bio: z.string().trim().max(1000).default(''),
  }).strict()).max(30).default([]),
  whatsappNumber: z.string().trim().max(30).default(''),
  facilities: z.array(z.string().trim().min(1).max(160)).max(24).default([]),
  services: z.array(z.object({ title: z.string().trim().min(1).max(120), description: z.string().trim().max(500).default('') }).strict()).max(20).default([]),
  courses: z.array(z.object({ title: z.string().trim().min(1).max(140), detail: z.string().trim().max(500).default('') }).strict()).max(30).default([]),
  announcements: z.array(z.object({ title: z.string().trim().min(1).max(160), date: z.string().trim().max(30).default(''), body: z.string().trim().max(1500).default('') }).strict()).max(20).default([]),
  doctors: z.array(z.object({
    name: z.string().trim().min(1).max(120),
    specialty: z.string().trim().max(120).default(''),
    qualification: z.string().trim().max(160).default(''),
  }).strict()).max(30).default([]),
  emergencyPhone: z.string().trim().max(40).default(''),
  appointmentHours: z.string().trim().max(160).default(''),
  contactEmail: z.string().trim().max(254).default(''),
  contactPhone: z.string().trim().max(40).default(''),
  address: z.string().trim().max(500).default(''),
  mapEmbedUrl: z.string().trim().max(600).refine((v) => v === '' || /^https:\/\//i.test(v), 'Map URL must start with https://').default(''),
  footerText: z.string().trim().max(400).default(''),
  sectionOrder: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  enabledSections: z.record(z.string(), z.boolean()).default({}),
}).strict();

export const adminBuilderContentSchema = builderDraftSchema.extend({
  publishNow: z.boolean().default(true),
}).strict();

export const adminBuilderDecisionSchema = z.object({
  action: z.enum(['under_review', 'changes_requested', 'approved', 'published', 'suspended', 'reactivated']),
  reason: z.string().trim().max(600).optional(),
}).strict();

// My Website: shared rules for the Institute public website (username, templates, domains, branding, links, sections). No React.
import { z } from 'zod';

/** 3–30 characters: lowercase letters, digits and single hyphens; starts and ends with a letter or digit. */
export const USERNAME_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/;
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  'about', 'account', 'accounts', 'admin', 'administrator', 'api', 'app', 'assets', 'auth', 'billing', 'blog', 'cdn', 'contact',
  'dashboard', 'demo', 'dev', 'docs', 'eltnoy', 'exam', 'exams', 'ftp', 'help', 'helpdesk', 'home', 'i', 'institute', 'institution',
  'institutions', 'login', 'logout', 'mail', 'news', 'notices', 'official', 'pay', 'payment', 'payments', 'portal', 'register',
  'root', 'secure', 'signin', 'signup', 'smtp', 'staff', 'staging', 'static', 'status', 'student', 'super-admin', 'superadmin',
  'support', 'system', 'test', 'verify', 'verify-certificate', 'wallet', 'webmail', 'www',
]);

export type UsernameCheck = { ok: true; username: string } | { ok: false; reason: string };
/** Normalises (trim, lowercase) and checks format and reserved names; availability is checked by the server. */
export function checkUsername(input: string): UsernameCheck {
  const username = input.trim().toLowerCase();
  if (username.length < 3) return { ok: false, reason: 'At least 3 characters.' };
  if (username.length > 30) return { ok: false, reason: 'At most 30 characters.' };
  if (!USERNAME_PATTERN.test(username)) return { ok: false, reason: 'Use lowercase letters, numbers and hyphens; start and end with a letter or number.' };
  if (username.includes('--')) return { ok: false, reason: 'Do not use two hyphens in a row.' };
  if (RESERVED_USERNAMES.has(username)) return { ok: false, reason: 'This name is reserved by ELTNOY.' };
  return { ok: true, username };
}

/** Path-based public address used alongside subdomain addressing. */
export const sitePath = (username: string) => `/i/${encodeURIComponent(username)}`;
export function siteUrl(username: string, marketingHost = 'eltnoy.com'): string {
  const host = /^[a-z0-9.-]+(:\d+)?$/i.test(marketingHost) ? marketingHost : 'eltnoy.com';
  return `https://${host}${sitePath(username)}`;
}
/** Branded starter subdomain format: www.<username>.eltnoy.com */
export function subdomainUrl(username: string, rootDomain = 'eltnoy.com'): string {
  const cleanRoot = /^[a-z0-9.-]+$/i.test(rootDomain) ? rootDomain.replace(/^www\./i, '') : 'eltnoy.com';
  return `https://www.${username}.${cleanRoot}`;
}

export const SITE_TEMPLATES = ['institute', 'school', 'ngo', 'hospital', 'academy'] as const;
export type SiteTemplate = typeof SITE_TEMPLATES[number];
export function siteTemplateForOrgCode(code?: string | null): SiteTemplate {
  const normalized = (code ?? '').trim().toUpperCase();
  if (normalized === 'ET-001') return 'school';
  if (normalized === 'ET-002') return 'ngo';
  if (normalized === 'ET-003') return 'hospital';
  if (normalized === 'ET-005') return 'academy';
  return 'institute';
}
export const SITE_TEMPLATE_META: Readonly<Record<SiteTemplate, { label: string; badge: string; summary: string }>> = Object.freeze({
  school: {
    label: 'School Website',
    badge: 'K-12 & Academy',
    summary: 'Complete school portal with admissions, principal desk, academics, facilities, notice board & campus gallery.',
  },
  ngo: {
    label: 'NGO / Trust Website',
    badge: 'Social Impact',
    summary: 'Mission-driven NGO portal with social programs, impact highlights, volunteer/recruitment drives & updates.',
  },
  hospital: {
    label: 'Hospital / Healthcare Website',
    badge: 'Medical & Clinical',
    summary: 'Clean clinical portal with medical departments, patient services, health camps, staff recruitment & notices.',
  },
  academy: {
    label: 'Kids Academy / Coaching Website',
    badge: 'Kids Academy',
    summary: 'RMS, Sainik School & RIMC Dehradun coaching portal with Live Study Room (no recording), Purchase Notes store, Prospectus & all forms.',
  },
  institute: {
    label: 'Organisation / Coaching / College',
    badge: 'Examination Portal',
    summary: 'Full examination & academic portal with online exams, admit cards, results, scholarships & campus media.',
  },
});

/** White-label branding removal charge (Rs. 20,000) & custom domain mapping charge (Rs. 1,500). */
export const BRANDING_REMOVAL_FEE_PAISE = 2_000_000;
export const CUSTOM_DOMAIN_FEE_PAISE = 150_000;

export const WEBSITE_STATUSES = ['draft', 'pending_approval', 'active', 'rejected', 'suspended'] as const;
export type WebsiteStatus = typeof WEBSITE_STATUSES[number];
export const WEBSITE_STATUS_LABEL: Readonly<Record<WebsiteStatus, string>> = Object.freeze({
  draft: 'Not published', pending_approval: 'Awaiting ELTNOY approval', active: 'Live', rejected: 'Not approved', suspended: 'Suspended by ELTNOY',
});

export const SOCIAL_KEYS = ['facebook', 'instagram', 'youtube', 'x', 'linkedin'] as const;
export const SECTION_KEYS = ['examinations', 'admissions', 'recruitment', 'scholarships', 'notices', 'gallery', 'videos', 'about', 'contact'] as const;
export type SectionKey = typeof SECTION_KEYS[number];
export const SECTION_LABEL: Readonly<Record<SectionKey, string>> = Object.freeze({
  examinations: 'Examinations', admissions: 'Admissions', recruitment: 'Recruitment', scholarships: 'Scholarships',
  notices: 'Latest notices', gallery: 'Gallery', videos: 'Campus videos', about: 'About the organization', contact: 'Contact information',
});

const https = z.string().trim().max(300).refine((v) => v === '' || /^https:\/\/[^\s/]+\.[^\s]+$/.test(v), 'Links must start with https://');
export const websiteContentSchema = z.object({
  title: z.string().trim().max(120),
  tagline: z.string().trim().max(200),
  about: z.string().trim().max(5000),
  siteTemplate: z.enum(SITE_TEMPLATES).optional(),
  socialLinks: z.object(Object.fromEntries(SOCIAL_KEYS.map((k) => [k, https.optional()])) as Record<(typeof SOCIAL_KEYS)[number], z.ZodOptional<typeof https>>).strict(),
  importantLinks: z.array(z.object({ label: z.string().trim().min(2).max(80), url: https.refine((v) => v !== '', 'Enter a link.') }).strict()).max(10),
  showSections: z.object(Object.fromEntries(SECTION_KEYS.map((k) => [k, z.boolean().optional()])) as Record<SectionKey, z.ZodOptional<z.ZodBoolean>>).strict(),
  version: z.number().int().positive(),
}).strict();
export type WebsiteContent = z.infer<typeof websiteContentSchema>;

export const customDomainRequestSchema = z.object({
  customDomain: z.string().trim().toLowerCase()
    .min(4, 'Enter a valid domain name such as www.yourschool.org.')
    .max(120)
    .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/, 'Enter a valid domain name without https:// (e.g. www.cvgschool.org).'),
  utrNumber: z.string().trim().min(6, 'Enter the UPI/bank payment UTR reference.').max(40),
}).strict();

export const brandingRemovalRequestSchema = z.object({
  utrNumber: z.string().trim().min(6, 'Enter the UPI/bank payment UTR reference for Rs. 20,000.').max(40),
  payerName: z.string().trim().min(2, 'Enter the payer name.').max(120),
  paymentDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the payment date.'),
}).strict();

export const noticeSchema = z.object({
  title: z.string().trim().min(4).max(160),
  body: z.string().trim().max(3000),
  linkUrl: https,
  publish: z.boolean().default(false),
}).strict();

/** Which institute examination category feeds which public section (examinations takes the rest). */
export const CATEGORY_SECTION: Readonly<Record<string, SectionKey>> = Object.freeze({
  Admission: 'admissions', Recruitment: 'recruitment', Scholarship: 'scholarships',
});
export const sectionVisible = (show: Partial<Record<SectionKey, boolean>> | null | undefined, key: SectionKey) => show?.[key] !== false;

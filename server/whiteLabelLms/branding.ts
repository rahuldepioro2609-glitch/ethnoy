import { z } from 'zod';

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex value like #155EEF.');

const safeUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (value) => value === '' || value.startsWith('/') || /^https?:\/\//i.test(value),
    'URL must be an https/http URL or a relative path.',
  );

export const socialLinksSchema = z
  .object({
    youtube: safeUrlSchema.optional(),
    facebook: safeUrlSchema.optional(),
    instagram: safeUrlSchema.optional(),
    telegram: safeUrlSchema.optional(),
    linkedin: safeUrlSchema.optional(),
    x: safeUrlSchema.optional(),
  })
  .strict();

export const institutionBrandingPatchSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(3)
      .max(80)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must use lowercase letters, numbers, and hyphens.')
      .optional(),
    instituteName: z.string().trim().min(2).max(120).optional(),
    shortName: z.string().trim().max(40).optional(),
    tagline: z.string().trim().max(120).optional(),
    logoUrl: safeUrlSchema.nullable().optional(),
    faviconUrl: safeUrlSchema.nullable().optional(),
    buildingImageUrl: safeUrlSchema.nullable().optional(),
    loginBackgroundUrl: safeUrlSchema.nullable().optional(),
    primaryColor: hexColorSchema.optional(),
    navyColor: hexColorSchema.optional(),
    secondaryColor: hexColorSchema.optional(),
    accentColor: hexColorSchema.optional(),
    backgroundColor: hexColorSchema.optional(),
    supportEmail: z.string().trim().email().max(160).nullable().optional(),
    supportPhone: z.string().trim().max(32).nullable().optional(),
    websiteUrl: safeUrlSchema.nullable().optional(),
    socialLinks: socialLinksSchema.optional(),
    studentIdPrefix: z
      .string()
      .trim()
      .min(2)
      .max(12)
      .regex(/^[A-Z0-9]+$/, 'Student ID prefix must be uppercase letters or numbers.')
      .optional(),
    studentIdFormat: z.string().trim().min(4).max(40).optional(),
    footerText: z.string().trim().max(240).nullable().optional(),
    privacyPolicyUrl: safeUrlSchema.nullable().optional(),
    termsUrl: safeUrlSchema.nullable().optional(),
    customDomain: z
      .string()
      .trim()
      .toLowerCase()
      .max(180)
      .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Enter a valid domain name.')
      .nullable()
      .optional(),
    rewardsEnabled: z.boolean().optional(),
    referralCreditInr: z.number().int().min(0).max(500).optional(),
    couponThresholdCredits: z.number().int().min(10).max(100000).optional(),
    couponValueInr: z.number().int().min(10).max(50000).optional(),
    rewardsTermsText: z.string().trim().max(2000).nullable().optional(),
    defaultLanguage: z.enum(['en', 'hi']).optional(),
  })
  .strict();

export interface WhiteLabelBrandingDto {
  instituteId: string;
  slug: string;
  instituteName: string;
  shortName: string;
  tagline: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  buildingImageUrl: string | null;
  loginBackgroundUrl: string | null;
  colors: {
    primary: string;
    navy: string;
    secondary: string;
    accent: string;
    background: string;
  };
  supportEmail: string | null;
  supportPhone: string | null;
  websiteUrl: string | null;
  socialLinks: Record<string, string>;
  studentIdPrefix: string;
  studentIdFormat: string;
  footerText: string | null;
  privacyPolicyUrl: string | null;
  termsUrl: string | null;
  customDomain: string | null;
  rewards: {
    enabled: boolean;
    referralCreditInr: number;
    couponThresholdCredits: number;
    couponValueInr: number;
    termsText: string | null;
  };
  defaultLanguage: 'en' | 'hi';
  updatedAt: string;
}

export const DEFAULT_WHITE_LABEL_COLORS = Object.freeze({
  primary: '#155EEF',
  navy: '#071B50',
  secondary: '#0B2A6F',
  accent: '#FACC15',
  background: '#F5F7FC',
});

/**
 * Strips any accidental platform-provider branding references from student-facing
 * display text so the authenticated institute stays strictly white-label.
 */
export function sanitizeStudentFacingText(value: string | null | undefined, instituteName: string): string {
  if (!value) return '';
  return value.replace(/\beltnoy\b/gi, instituteName).trim();
}

export function normalizeBrandingSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned.length >= 3 ? cleaned : `institute-${cleaned || 'portal'}`;
}

export interface BrandingRow {
  institute_id: string;
  slug: string;
  institute_name: string;
  short_name: string;
  tagline: string;
  logo_url: string | null;
  favicon_url: string | null;
  building_image_url: string | null;
  login_background_url: string | null;
  primary_color: string;
  navy_color: string;
  secondary_color: string;
  accent_color: string;
  background_color: string;
  support_email: string | null;
  support_phone: string | null;
  website_url: string | null;
  social_links_json: Record<string, string> | null;
  student_id_prefix: string;
  student_id_format: string;
  footer_text: string | null;
  privacy_policy_url: string | null;
  terms_url: string | null;
  custom_domain: string | null;
  rewards_enabled: boolean;
  referral_credit_inr: number;
  coupon_threshold_credits: number;
  coupon_value_inr: number;
  rewards_terms_text: string | null;
  default_language: string;
  updated_at: string | Date;
}

export function mapBrandingRow(row: BrandingRow): WhiteLabelBrandingDto {
  const safeName = row.institute_name.trim() || 'Student Academy';
  const rawLinks = row.social_links_json && typeof row.social_links_json === 'object'
    ? row.social_links_json
    : {};
  const socialLinks: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawLinks)) {
    if (typeof v === 'string' && v.trim()) {
      socialLinks[k] = v.trim();
    }
  }
  return {
    instituteId: row.institute_id,
    slug: row.slug,
    instituteName: safeName,
    shortName: row.short_name?.trim() || safeName.slice(0, 12),
    tagline: sanitizeStudentFacingText(row.tagline || 'Learn · Practice · Achieve', safeName),
    logoUrl: row.logo_url || null,
    faviconUrl: row.favicon_url || null,
    buildingImageUrl: row.building_image_url || null,
    loginBackgroundUrl: row.login_background_url || null,
    colors: {
      primary: row.primary_color || DEFAULT_WHITE_LABEL_COLORS.primary,
      navy: row.navy_color || DEFAULT_WHITE_LABEL_COLORS.navy,
      secondary: row.secondary_color || DEFAULT_WHITE_LABEL_COLORS.secondary,
      accent: row.accent_color || DEFAULT_WHITE_LABEL_COLORS.accent,
      background: row.background_color || DEFAULT_WHITE_LABEL_COLORS.background,
    },
    supportEmail: row.support_email || null,
    supportPhone: row.support_phone || null,
    websiteUrl: row.website_url || null,
    socialLinks,
    studentIdPrefix: row.student_id_prefix || 'STU',
    studentIdFormat: row.student_id_format || '{PREFIX}{YY}{SEQ}',
    footerText: row.footer_text ? sanitizeStudentFacingText(row.footer_text, safeName) : null,
    privacyPolicyUrl: row.privacy_policy_url || null,
    termsUrl: row.terms_url || null,
    customDomain: row.custom_domain || null,
    rewards: {
      enabled: Boolean(row.rewards_enabled),
      referralCreditInr: Number(row.referral_credit_inr ?? 10),
      couponThresholdCredits: Number(row.coupon_threshold_credits ?? 1000),
      couponValueInr: Number(row.coupon_value_inr ?? 500),
      termsText: row.rewards_terms_text
        ? sanitizeStudentFacingText(row.rewards_terms_text, safeName)
        : null,
    },
    defaultLanguage: row.default_language === 'hi' ? 'hi' : 'en',
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

export function buildDefaultBrandingDto(
  instituteId: string,
  instituteName: string,
  slugHint?: string,
): WhiteLabelBrandingDto {
  const safeName = instituteName.trim() || 'Student Academy';
  const slug = normalizeBrandingSlug(slugHint || safeName);
  const prefix = safeName
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() || '')
    .join('')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6) || 'STU';

  return {
    instituteId,
    slug,
    instituteName: safeName,
    shortName: safeName.split(/\s+/).slice(0, 2).join(' '),
    tagline: 'Learn · Practice · Achieve',
    logoUrl: null,
    faviconUrl: null,
    buildingImageUrl: null,
    loginBackgroundUrl: null,
    colors: { ...DEFAULT_WHITE_LABEL_COLORS },
    supportEmail: null,
    supportPhone: null,
    websiteUrl: null,
    socialLinks: {},
    studentIdPrefix: prefix,
    studentIdFormat: '{PREFIX}{YY}{SEQ}',
    footerText: `© ${new Date().getFullYear()} ${safeName}. All rights reserved.`,
    privacyPolicyUrl: null,
    termsUrl: null,
    customDomain: null,
    rewards: {
      enabled: false,
      referralCreditInr: 10,
      couponThresholdCredits: 1000,
      couponValueInr: 500,
      termsText: null,
    },
    defaultLanguage: 'en',
    updatedAt: new Date().toISOString(),
  };
}

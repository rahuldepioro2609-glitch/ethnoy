export type NgoMembershipCategoryId =
  | 'student'
  | 'general'
  | 'professional'
  | 'institutional'
  | 'lifetime';

export interface NgoMembershipCategoryConfig {
  id: NgoMembershipCategoryId;
  label: string;
  shortLabel: string;
  validityLabel: string;
  validityMonths: number | null;
  isLifetime: boolean;
  feeInr: number;
  feePaise: number;
  description: string;
  badgeColor: string;
}

export const NGO_MEMBERSHIP_CATEGORIES: readonly NgoMembershipCategoryConfig[] = [
  {
    id: 'student',
    label: 'Student Member',
    shortLabel: 'Student',
    validityLabel: '6 Months',
    validityMonths: 6,
    isLifetime: false,
    feeInr: 250,
    feePaise: 25000,
    description: 'For school and college students participating in education & youth drives.',
    badgeColor: 'text-emerald-700 border-emerald-200 bg-emerald-50/70',
  },
  {
    id: 'general',
    label: 'General Member',
    shortLabel: 'General',
    validityLabel: '1 Year',
    validityMonths: 12,
    isLifetime: false,
    feeInr: 500,
    feePaise: 50000,
    description: 'For individuals committed to social welfare, education & community upliftment.',
    badgeColor: 'text-blue-700 border-blue-200 bg-blue-50/70',
  },
  {
    id: 'professional',
    label: 'Professional Member',
    shortLabel: 'Professional',
    validityLabel: '2 Years',
    validityMonths: 24,
    isLifetime: false,
    feeInr: 1500,
    feePaise: 150000,
    description: 'For educators, doctors, lawyers, corporate professionals & domain mentors.',
    badgeColor: 'text-purple-700 border-purple-200 bg-purple-50/70',
  },
  {
    id: 'institutional',
    label: 'Institutional Member',
    shortLabel: 'Institutional',
    validityLabel: '3 Years',
    validityMonths: 36,
    isLifetime: false,
    feeInr: 5000,
    feePaise: 500000,
    description: 'For schools, colleges, coaching institutes, NGOs & social organizations.',
    badgeColor: 'text-amber-700 border-amber-200 bg-amber-50/70',
  },
  {
    id: 'lifetime',
    label: 'Lifetime Patron Member',
    shortLabel: 'Lifetime',
    validityLabel: 'Lifetime',
    validityMonths: null,
    isLifetime: true,
    feeInr: 11000,
    feePaise: 1100000,
    description: 'Permanent patron membership with lifelong recognition & priority advisory access.',
    badgeColor: 'text-rose-700 border-rose-200 bg-rose-50/70',
  },
] as const;

export function getMembershipCategory(id: string | null | undefined): NgoMembershipCategoryConfig {
  const normalized = String(id || '').trim().toLowerCase();
  return (
    NGO_MEMBERSHIP_CATEGORIES.find((cat) => cat.id === normalized) ||
    NGO_MEMBERSHIP_CATEGORIES[1]
  );
}

export function computeMembershipValidity(
  categoryId: string,
  issuedAtInput: Date | string = new Date(),
): {
  category: NgoMembershipCategoryConfig;
  issuedAtIso: string;
  expiresAtIso: string | null;
  isLifetime: boolean;
  validityLabel: string;
} {
  const category = getMembershipCategory(categoryId);
  const issuedDate = issuedAtInput instanceof Date ? new Date(issuedAtInput.getTime()) : new Date(issuedAtInput);
  const safeIssued = Number.isNaN(issuedDate.getTime()) ? new Date() : issuedDate;

  if (category.isLifetime || !category.validityMonths) {
    return {
      category,
      issuedAtIso: safeIssued.toISOString(),
      expiresAtIso: null,
      isLifetime: true,
      validityLabel: category.validityLabel,
    };
  }

  const expiry = new Date(safeIssued.getTime());
  expiry.setUTCMonth(expiry.getUTCMonth() + category.validityMonths);
  expiry.setUTCDate(expiry.getUTCDate() - 1);

  return {
    category,
    issuedAtIso: safeIssued.toISOString(),
    expiresAtIso: expiry.toISOString(),
    isLifetime: false,
    validityLabel: category.validityLabel,
  };
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMembershipDate(input: string | Date | null | undefined): string {
  if (!input) return '—';
  const raw = typeof input === 'string' ? input.trim() : input.toISOString();
  if (!raw) return '—';
  // If already human formatted like "05 Nov 1989", return as is
  if (/^\d{1,2}\s+[A-Za-z]{3}\s+\d{4}$/.test(raw)) return raw;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const day = String(d.getDate()).padStart(2, '0');
  const month = SHORT_MONTHS[d.getMonth()] || 'Jan';
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

export function buildMemberVerifyUrl(
  siteSlug: string,
  membershipCode: string,
  originOverride?: string,
): string {
  const code = encodeURIComponent(membershipCode.trim());
  if (typeof window !== 'undefined' && !originOverride) {
    const origin = window.location.origin;
    const pathname = window.location.pathname || '/';
    if (pathname.startsWith('/i/')) {
      const slugPath = pathname.split('/').slice(0, 3).join('/');
      return `${origin}${slugPath}?page=verify-member&id=${code}`;
    }
    return `${origin}/?page=verify-member&id=${code}`;
  }
  const baseOrigin = (originOverride || 'https://eltnoy.com').replace(/\/+$/, '');
  const cleanSlug = encodeURIComponent(siteSlug || 'growindia');
  return `${baseOrigin}/i/${cleanSlug}?page=verify-member&id=${code}`;
}

export interface NgoMemberRecord {
  id: string;
  membershipCode: string;
  category: NgoMembershipCategoryId;
  categoryLabel: string;
  validityLabel: string;
  applicantName: string;
  mobile: string;
  email: string;
  dateOfBirth?: string | null;
  photoDataUrl?: string | null;
  address?: string;
  city?: string;
  state?: string;
  status: 'pending' | 'under_review' | 'approved' | 'rejected';
  feePaise: number;
  utrNumber?: string | null;
  issuedAt: string;
  expiresAt: string | null;
  isLifetime: boolean;
  isExpired?: boolean;
  createdAt?: string;
  organizationName?: string;
  registrationNumber?: string;
  contactEmail?: string;
  contactPhone?: string;
  orgAddress?: string;
  orgWebsite?: string;
  managerName?: string;
}

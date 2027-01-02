export type NgoMembershipCategoryId =
  | 'basic'
  | 'general'
  | 'active'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'lifetime';

export interface NgoMembershipCardTheme {
  colorLabel: string;
  colorLabelHi: string;
  outerBorder: string;
  innerBorder: string;
  headerGradient: string;
  pillBg: string;
  pillText: string;
  accentText: string;
  softBg: string;
  photoBorder: string;
  dotHex: string;
}

export interface NgoMembershipCategoryConfig {
  id: NgoMembershipCategoryId;
  label: string;
  shortLabel: string;
  validityLabel: string;
  validityMonths: number | null;
  isLifetime: boolean;
  feeInr: number;
  feePaise: number;
  feeDisplay: string;
  description: string;
  cardTheme: NgoMembershipCardTheme;
}

export const NGO_MEMBERSHIP_CATEGORIES: readonly NgoMembershipCategoryConfig[] = [
  {
    id: 'basic',
    label: 'Basic Member',
    shortLabel: 'Basic',
    validityLabel: '3 Months',
    validityMonths: 3,
    isLifetime: false,
    feeInr: 0,
    feePaise: 0,
    feeDisplay: 'Free (निःशुल्क)',
    description: 'Introductory free membership for new supporters and community volunteers.',
    cardTheme: {
      colorLabel: 'Grey',
      colorLabelHi: 'ग्रे',
      outerBorder: '#4B5563',
      innerBorder: '#9CA3AF',
      headerGradient: 'linear-gradient(90deg, #374151 0%, #4B5563 50%, #6B7280 100%)',
      pillBg: '#4B5563',
      pillText: '#FFFFFF',
      accentText: '#374151',
      softBg: '#F3F4F6',
      photoBorder: '#9CA3AF',
      dotHex: '#6B7280',
    },
  },
  {
    id: 'general',
    label: 'General Member',
    shortLabel: 'General',
    validityLabel: '1 Year',
    validityMonths: 12,
    isLifetime: false,
    feeInr: 200,
    feePaise: 20000,
    feeDisplay: '₹200',
    description: 'Annual membership for individuals supporting education and social welfare.',
    cardTheme: {
      colorLabel: 'Green',
      colorLabelHi: 'ग्रीन',
      outerBorder: '#0D6E2E',
      innerBorder: '#D4AF37',
      headerGradient: 'linear-gradient(90deg, #095323 0%, #0D6E2E 50%, #15803D 100%)',
      pillBg: '#0D6E2E',
      pillText: '#FFFFFF',
      accentText: '#0D6E2E',
      softBg: '#ECFDF5',
      photoBorder: '#15803D',
      dotHex: '#15803D',
    },
  },
  {
    id: 'active',
    label: 'Active Member',
    shortLabel: 'Active',
    validityLabel: '2 Years',
    validityMonths: 24,
    isLifetime: false,
    feeInr: 300,
    feePaise: 30000,
    feeDisplay: '₹300',
    description: 'Two-year active membership for field contributors and campaign supporters.',
    cardTheme: {
      colorLabel: 'Blue',
      colorLabelHi: 'ब्लू',
      outerBorder: '#1E40AF',
      innerBorder: '#3B82F6',
      headerGradient: 'linear-gradient(90deg, #1E3A8A 0%, #1E40AF 50%, #2563EB 100%)',
      pillBg: '#1E40AF',
      pillText: '#FFFFFF',
      accentText: '#1E40AF',
      softBg: '#EFF6FF',
      photoBorder: '#2563EB',
      dotHex: '#2563EB',
    },
  },
  {
    id: 'silver',
    label: 'Silver Member',
    shortLabel: 'Silver',
    validityLabel: '3 Years',
    validityMonths: 36,
    isLifetime: false,
    feeInr: 500,
    feePaise: 50000,
    feeDisplay: '₹500',
    description: 'Three-year silver tier for dedicated contributors and social ambassadors.',
    cardTheme: {
      colorLabel: 'Silver',
      colorLabelHi: 'सिल्वर',
      outerBorder: '#64748B',
      innerBorder: '#CBD5E1',
      headerGradient: 'linear-gradient(90deg, #475569 0%, #64748B 50%, #94A3B8 100%)',
      pillBg: '#475569',
      pillText: '#FFFFFF',
      accentText: '#475569',
      softBg: '#F1F5F9',
      photoBorder: '#94A3B8',
      dotHex: '#94A3B8',
    },
  },
  {
    id: 'gold',
    label: 'Gold Member',
    shortLabel: 'Gold',
    validityLabel: '5 Years',
    validityMonths: 60,
    isLifetime: false,
    feeInr: 1000,
    feePaise: 100000,
    feeDisplay: '₹1,000',
    description: 'Five-year gold membership with priority recognition in NGO initiatives.',
    cardTheme: {
      colorLabel: 'Gold',
      colorLabelHi: 'गोल्ड',
      outerBorder: '#B45309',
      innerBorder: '#F59E0B',
      headerGradient: 'linear-gradient(90deg, #92400E 0%, #B45309 50%, #D97706 100%)',
      pillBg: '#B45309',
      pillText: '#FFFBEB',
      accentText: '#B45309',
      softBg: '#FFFBEB',
      photoBorder: '#F59E0B',
      dotHex: '#D97706',
    },
  },
  {
    id: 'platinum',
    label: 'Platinum Member',
    shortLabel: 'Platinum',
    validityLabel: '10 Years',
    validityMonths: 120,
    isLifetime: false,
    feeInr: 2500,
    feePaise: 250000,
    feeDisplay: '₹2,500',
    description: 'Ten-year platinum membership for senior patrons and organisational partners.',
    cardTheme: {
      colorLabel: 'Purple',
      colorLabelHi: 'पर्पल',
      outerBorder: '#6B21A8',
      innerBorder: '#A855F7',
      headerGradient: 'linear-gradient(90deg, #4C1D95 0%, #6B21A8 50%, #7E22CE 100%)',
      pillBg: '#6B21A8',
      pillText: '#FFFFFF',
      accentText: '#6B21A8',
      softBg: '#FAF5FF',
      photoBorder: '#9333EA',
      dotHex: '#7E22CE',
    },
  },
  {
    id: 'lifetime',
    label: 'Lifetime Member',
    shortLabel: 'Lifetime',
    validityLabel: 'Lifetime',
    validityMonths: null,
    isLifetime: true,
    feeInr: 5000,
    feePaise: 500000,
    feeDisplay: '₹5,000',
    description: 'Permanent lifetime patron membership with Gold & Black royal identity.',
    cardTheme: {
      colorLabel: 'Gold & Black',
      colorLabelHi: 'गोल्ड एवं ब्लैक',
      outerBorder: '#111827',
      innerBorder: '#D4AF37',
      headerGradient: 'linear-gradient(90deg, #09090B 0%, #1F2937 50%, #111827 100%)',
      pillBg: '#111827',
      pillText: '#FDE047',
      accentText: '#111827',
      softBg: '#FEFCE8',
      photoBorder: '#D4AF37',
      dotHex: '#111827',
    },
  },
] as const;

export function getMembershipCategory(id: string | null | undefined): NgoMembershipCategoryConfig {
  const normalized = String(id || '').trim().toLowerCase();
  const direct = NGO_MEMBERSHIP_CATEGORIES.find((cat) => cat.id === normalized);
  if (direct) return direct;
  const byLabel = NGO_MEMBERSHIP_CATEGORIES.find(
    (cat) =>
      cat.label.toLowerCase() === normalized
      || cat.shortLabel.toLowerCase() === normalized
      || normalized.startsWith(`${cat.id} `)
      || normalized.startsWith(`${cat.id}_`)
      || normalized.startsWith(`${cat.id}-`),
  );
  if (byLabel) return byLabel;
  // Backward compatibility for legacy records
  if (normalized === 'student') return NGO_MEMBERSHIP_CATEGORIES[0];
  if (normalized === 'professional') return NGO_MEMBERSHIP_CATEGORIES[2];
  if (normalized === 'institutional') return NGO_MEMBERSHIP_CATEGORIES[3];
  return NGO_MEMBERSHIP_CATEGORIES[1];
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
  if (/^\d{1,2}\s+[A-Za-z]{3}\s+\d{4}$/.test(raw)) return raw;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const day = String(d.getDate()).padStart(2, '0');
  const month = SHORT_MONTHS[d.getMonth()] || 'Jan';
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

export const NGO_CERTIFICATE_LEGAL_LINE =
  '[Pursuant to sub-section (2) of section 7 and sub-section (1) of section 8 of the Companies Act, 2013 (18 of 2013) and rule 18 of the Companies (Incorporation) Rules, 2014]';
export const NGO_CERTIFICATE_CIN = 'U85500MP2026NPL082938';
export const NGO_CERTIFICATE_ADDRESS =
  'Chhorpura Konda, Kailaras, District Morena, Madhya Pradesh - 476228';

export function formatCertificateId(
  code: string | null | undefined,
  issuedAt?: string | Date | null,
): string {
  const raw = String(code || '').trim().toUpperCase();
  const resolveYear = (): string | null => {
    if (!issuedAt) return null;
    const d = issuedAt instanceof Date ? issuedAt : new Date(issuedAt);
    if (Number.isNaN(d.getTime())) return null;
    try {
      const y = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric' }).format(d);
      if (/^20\d{2}$/.test(y)) return y;
    } catch {
      // Fallback to UTC year
    }
    return String(d.getUTCFullYear());
  };

  if (!raw) {
    const yr = resolveYear();
    return yr ? `SWF/CRT/GIESWF-${yr}-01` : 'SWF/CRT/GIESWF-001';
  }
  if (/^SWF\/CRT\/GIESWF-(?:20\d{2}-)?\d+$/.test(raw)) return raw;

  const yearSeqMatch = raw.match(/(?:^|[-/])(20\d{2})[-/](\d+)$/);
  if (yearSeqMatch) {
    const year = yearSeqMatch[1];
    const seq = Number.parseInt(yearSeqMatch[2], 10);
    if (Number.isFinite(seq) && seq > 0) {
      return `SWF/CRT/GIESWF-${year}-${String(seq).padStart(2, '0')}`;
    }
  }

  const trailingDigits = raw.match(/(\d+)$/);
  if (trailingDigits) {
    const seq = Number.parseInt(trailingDigits[1], 10);
    if (Number.isFinite(seq) && seq > 0) {
      const yr = resolveYear();
      return yr
        ? `SWF/CRT/GIESWF-${yr}-${String(seq).padStart(2, '0')}`
        : `SWF/CRT/GIESWF-${String(seq).padStart(3, '0')}`;
    }
  }

  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) % 999;
  }
  const fallbackSeq = (hash % 999) + 1;
  const yr = resolveYear();
  return yr
    ? `SWF/CRT/GIESWF-${yr}-${String(fallbackSeq).padStart(2, '0')}`
    : `SWF/CRT/GIESWF-${String(fallbackSeq).padStart(3, '0')}`;
}

export function buildMemberVerifyUrl(
  siteSlug: string,
  membershipCode: string,
  originOverride?: string,
): string {
  const code = encodeURIComponent(membershipCode.trim());
  const cleanSlug = encodeURIComponent((siteSlug || '').trim());
  if (typeof window !== 'undefined' && !originOverride) {
    const origin = window.location.origin;
    const hostname = (window.location.hostname || '').toLowerCase();
    const pathname = window.location.pathname || '/';
    if (pathname.startsWith('/i/')) {
      const slugPath = pathname.split('/').slice(0, 3).join('/');
      return `${origin}${slugPath}?page=verify-member&id=${code}`;
    }
    const isSharedPlatformHost =
      hostname === 'eltnoy.com'
      || hostname === 'www.eltnoy.com'
      || hostname === 'localhost'
      || hostname === '127.0.0.1'
      || /^\d+\.\d+\.\d+\.\d+$/.test(hostname);
    if (isSharedPlatformHost && cleanSlug) {
      return `${origin}/i/${cleanSlug}?page=verify-member&id=${code}`;
    }
    return `${origin}/?page=verify-member&id=${code}`;
  }
  const baseOrigin = (originOverride || 'https://eltnoy.com').replace(/\/+$/, '');
  if (/growindiango\.org$/i.test(baseOrigin)) {
    return `${baseOrigin}/?page=verify-member&id=${code}`;
  }
  return cleanSlug
    ? `${baseOrigin}/i/${cleanSlug}?page=verify-member&id=${code}`
    : `${baseOrigin}/?page=verify-member&id=${code}`;
}

export interface NgoMemberRecord {
  id: string;
  membershipCode: string;
  category: NgoMembershipCategoryId;
  categoryLabel: string;
  validityLabel: string;
  applicantName: string;
  fatherName?: string;
  gender?: string;
  bloodGroup?: string;
  occupation?: string;
  qualification?: string;
  qualificationDocuments?: QualificationDocEntry[];
  mobile: string;
  email: string;
  dateOfBirth?: string | null;
  photoDataUrl?: string | null;
  address?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  paymentMode?: string;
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
  managerDesignation?: string;
  logoUrl?: string;
  tagline?: string;
  siteSlug?: string;
  renewalCount?: number;
  lastRenewedAt?: string | null;
}

export const MAX_MEMBER_DOC_BYTES = 200 * 1024; // 200 KB strict limit

export interface QualificationDocEntry {
  docKey: string;
  docLabel: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

export interface QualificationDocRequirement {
  key: string;
  label: string;
  hint: string;
}

export const NGO_QUALIFICATION_OPTIONS = [
  '10th Pass',
  '12th Pass',
  'Diploma',
  'ITI / Technical Certificate',
  'Graduation (UG)',
  'Post Graduation (PG)',
  'Other / Professional',
] as const;

export function getRequiredQualificationDocs(qualification: string): QualificationDocRequirement[] {
  switch (qualification) {
    case '10th Pass':
      return [
        { key: '10th_marksheet', label: '10th Marksheet / Certificate', hint: 'JPG, PNG or PDF · Max 200 KB' },
      ];
    case '12th Pass':
      return [
        { key: '10th_marksheet', label: '10th Marksheet', hint: 'JPG, PNG or PDF · Max 200 KB' },
        { key: '12th_marksheet', label: '12th Marksheet / Certificate', hint: 'JPG, PNG or PDF · Max 200 KB' },
      ];
    case 'Diploma':
      return [
        { key: 'diploma_certificate', label: 'Diploma Marksheet / Certificate', hint: 'JPG, PNG or PDF · Max 200 KB' },
        { key: '10th_marksheet', label: '10th Marksheet', hint: 'JPG, PNG or PDF · Max 200 KB' },
      ];
    case 'ITI / Technical Certificate':
      return [
        { key: 'iti_certificate', label: 'ITI / Technical Certificate & Marksheet', hint: 'JPG, PNG or PDF · Max 200 KB' },
        { key: '10th_marksheet', label: '10th Marksheet', hint: 'JPG, PNG or PDF · Max 200 KB' },
      ];
    case 'Graduation (UG)':
      return [
        { key: 'graduation_marksheet', label: 'Graduation Marksheet / Degree', hint: 'JPG, PNG or PDF · Max 200 KB' },
        { key: '12th_marksheet', label: '12th Marksheet', hint: 'JPG, PNG or PDF · Max 200 KB' },
      ];
    case 'Post Graduation (PG)':
      return [
        { key: 'pg_marksheet', label: 'Post Graduation Marksheet / Degree', hint: 'JPG, PNG or PDF · Max 200 KB' },
        { key: 'graduation_marksheet', label: 'Graduation Marksheet / Degree', hint: 'JPG, PNG or PDF · Max 200 KB' },
      ];
    case 'Other / Professional':
      return [
        { key: 'qualification_document', label: 'Highest Qualification Certificate / Marksheet', hint: 'JPG, PNG or PDF · Max 200 KB' },
      ];
    default:
      return [];
  }
}

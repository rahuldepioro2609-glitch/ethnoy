export type ImpactLedgerCategory =
  | 'education'
  | 'healthcare'
  | 'nutrition'
  | 'livelihood'
  | 'disaster_relief'
  | 'environment'
  | 'operations'
  | 'other';

export interface ImpactLedgerEntry {
  id: string;
  proofCode: string;
  title: string;
  category: ImpactLedgerCategory;
  amountPaise: number;
  beneficiariesCount: number;
  location: string;
  spentDate: string; // YYYY-MM-DD
  voucherRef: string;
  proofNotes: string;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PeerFundraiserStatus = 'active' | 'paused' | 'completed';

export interface PeerFundraiser {
  id: string;
  fundraiserCode: string;
  championName: string;
  championRole: string;
  title: string;
  story: string;
  linkedCause: string;
  goalPaise: number;
  raisedPaise: number;
  supportersCount: number;
  status: PeerFundraiserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CsrPitchDefaults {
  focusAreas: string[];
  csr1Number: string;
  darpanId: string;
  has80G: boolean;
  has12A: boolean;
  contactPerson: string;
  contactPhone: string;
}

export interface NgoFundingEngineState {
  ledgerEntries: ImpactLedgerEntry[];
  peerFundraisers: PeerFundraiser[];
  csrDefaults: CsrPitchDefaults;
}

export interface NgoFundingLiveMetrics {
  ngoName: string;
  slug: string;
  registrationNumber: string;
  contactEmail: string;
  registeredAddress: string;
  verifiedDonationsPaise: number;
  verifiedDonationsCount: number;
  utilizedFundsPaise: number;
  publishedUtilizedFundsPaise: number;
  utilizationPercent: number;
  totalBeneficiariesReached: number;
  activeCampaignsCount: number;
  campaignsGoalPaise: number;
  campaignsRaisedPaise: number;
  verifiedStudentsCount: number;
  verifiedVolunteersCount: number;
  approvedMembersCount: number;
  activePeerFundraisersCount: number;
  peerRaisedPaise: number;
  peerGoalPaise: number;
}

export const IMPACT_LEDGER_CATEGORIES: Array<{ value: ImpactLedgerCategory; label: string }> = [
  { value: 'education', label: 'Education & Scholarships' },
  { value: 'healthcare', label: 'Healthcare & Medical Camps' },
  { value: 'nutrition', label: 'Food & Nutrition Drives' },
  { value: 'livelihood', label: 'Skill & Livelihood Training' },
  { value: 'disaster_relief', label: 'Disaster & Emergency Relief' },
  { value: 'environment', label: 'Environment & Plantation' },
  { value: 'operations', label: 'Field Operations & Logistics' },
  { value: 'other', label: 'Other Verified Impact' },
];

export const VALID_IMPACT_CATEGORIES = new Set<ImpactLedgerCategory>(
  IMPACT_LEDGER_CATEGORIES.map((c) => c.value),
);

export const VALID_P2P_STATUSES = new Set<PeerFundraiserStatus>([
  'active',
  'paused',
  'completed',
]);

export function defaultNgoFundingEngineState(): NgoFundingEngineState {
  return {
    ledgerEntries: [],
    peerFundraisers: [],
    csrDefaults: {
      focusAreas: ['Education & Scholarships', 'Community Welfare'],
      csr1Number: '',
      darpanId: '',
      has80G: false,
      has12A: false,
      contactPerson: '',
      contactPhone: '',
    },
  };
}

function asNonEmptyString(value: unknown, maxLen = 240): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function asNonNegativeInt(value: unknown, max = 10_000_000_000): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.round(n), max);
}

export function normalizeNgoFundingEngineState(raw: unknown): NgoFundingEngineState {
  const fallback = defaultNgoFundingEngineState();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const ledgerRaw = Array.isArray(obj.ledgerEntries) ? obj.ledgerEntries : [];
  const ledgerEntries: ImpactLedgerEntry[] = ledgerRaw
    .map((item): ImpactLedgerEntry | null => {
      if (!item || typeof item !== 'object') return null;
      const r = item as Record<string, unknown>;
      const id = asNonEmptyString(r.id, 64);
      const proofCode = asNonEmptyString(r.proofCode, 48);
      const title = asNonEmptyString(r.title, 180);
      if (!id || !proofCode || !title) return null;
      const rawCat = asNonEmptyString(r.category, 40) as ImpactLedgerCategory;
      const category: ImpactLedgerCategory = VALID_IMPACT_CATEGORIES.has(rawCat)
        ? rawCat
        : 'other';
      return {
        id,
        proofCode,
        title,
        category,
        amountPaise: asNonNegativeInt(r.amountPaise),
        beneficiariesCount: asNonNegativeInt(r.beneficiariesCount, 10_000_000),
        location: asNonEmptyString(r.location, 140),
        spentDate: asNonEmptyString(r.spentDate, 20),
        voucherRef: asNonEmptyString(r.voucherRef, 80),
        proofNotes: asNonEmptyString(r.proofNotes, 600),
        isPublished: r.isPublished !== false,
        createdAt: asNonEmptyString(r.createdAt, 40) || new Date().toISOString(),
        updatedAt: asNonEmptyString(r.updatedAt, 40) || new Date().toISOString(),
      };
    })
    .filter((entry): entry is ImpactLedgerEntry => entry !== null);

  const p2pRaw = Array.isArray(obj.peerFundraisers) ? obj.peerFundraisers : [];
  const peerFundraisers: PeerFundraiser[] = p2pRaw
    .map((item): PeerFundraiser | null => {
      if (!item || typeof item !== 'object') return null;
      const r = item as Record<string, unknown>;
      const id = asNonEmptyString(r.id, 64);
      const fundraiserCode = asNonEmptyString(r.fundraiserCode, 48);
      const championName = asNonEmptyString(r.championName, 120);
      const title = asNonEmptyString(r.title, 180);
      if (!id || !fundraiserCode || !championName || !title) return null;
      const rawStatus = asNonEmptyString(r.status, 24) as PeerFundraiserStatus;
      const status: PeerFundraiserStatus = VALID_P2P_STATUSES.has(rawStatus)
        ? rawStatus
        : 'active';
      return {
        id,
        fundraiserCode,
        championName,
        championRole: asNonEmptyString(r.championRole, 80) || 'Community Champion',
        title,
        story: asNonEmptyString(r.story, 600),
        linkedCause: asNonEmptyString(r.linkedCause, 140) || 'General NGO Impact Fund',
        goalPaise: Math.max(100, asNonNegativeInt(r.goalPaise)),
        raisedPaise: asNonNegativeInt(r.raisedPaise),
        supportersCount: asNonNegativeInt(r.supportersCount, 1_000_000),
        status,
        createdAt: asNonEmptyString(r.createdAt, 40) || new Date().toISOString(),
        updatedAt: asNonEmptyString(r.updatedAt, 40) || new Date().toISOString(),
      };
    })
    .filter((item): item is PeerFundraiser => item !== null);

  const csrRaw =
    obj.csrDefaults && typeof obj.csrDefaults === 'object'
      ? (obj.csrDefaults as Record<string, unknown>)
      : {};
  const focusAreasRaw = Array.isArray(csrRaw.focusAreas)
    ? csrRaw.focusAreas
        .map((v) => asNonEmptyString(v, 80))
        .filter(Boolean)
        .slice(0, 8)
    : fallback.csrDefaults.focusAreas;

  return {
    ledgerEntries,
    peerFundraisers,
    csrDefaults: {
      focusAreas: focusAreasRaw.length > 0 ? focusAreasRaw : fallback.csrDefaults.focusAreas,
      csr1Number: asNonEmptyString(csrRaw.csr1Number, 60),
      darpanId: asNonEmptyString(csrRaw.darpanId, 60),
      has80G: Boolean(csrRaw.has80G),
      has12A: Boolean(csrRaw.has12A),
      contactPerson: asNonEmptyString(csrRaw.contactPerson, 120),
      contactPhone: asNonEmptyString(csrRaw.contactPhone, 30),
    },
  };
}

export function formatRupeesFromPaise(paise: number): string {
  const rupees = Math.round(Math.max(0, paise) / 100);
  return `Rs. ${rupees.toLocaleString('en-IN')}`;
}

export function buildPublicImpactLedgerUrl(
  origin: string,
  slug: string,
  proofCode?: string,
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanSlug = encodeURIComponent(slug.trim());
  const base = `${cleanOrigin}/api/public/sites/${cleanSlug}/impact-ledger`;
  return proofCode ? `${base}?proof=${encodeURIComponent(proofCode)}` : base;
}

export function buildPeerFundraiserShareUrl(
  origin: string,
  slug: string,
  fundraiserCode: string,
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanSlug = encodeURIComponent(slug.trim());
  return `${cleanOrigin}/s/${cleanSlug}?cause=${encodeURIComponent(fundraiserCode)}`;
}

export function computeUtilizationPercent(
  verifiedDonationsPaise: number,
  utilizedFundsPaise: number,
): number {
  if (verifiedDonationsPaise <= 0) {
    return utilizedFundsPaise > 0 ? 100 : 0;
  }
  return Math.min(100, Math.round((utilizedFundsPaise / verifiedDonationsPaise) * 100));
}

export function buildCsrPitchPdfBlocks(params: {
  metrics: NgoFundingLiveMetrics;
  state: NgoFundingEngineState;
  targetCompany: string;
  csrFocusArea: string;
  proposedAskPaise: number;
  projectTimeline: string;
  customExecutiveNote: string;
  generatedDateIso: string;
  publicLedgerUrl: string;
}): Array<{ text: string; heading: boolean }> {
  const {
    metrics,
    state,
    targetCompany,
    csrFocusArea,
    proposedAskPaise,
    projectTimeline,
    customExecutiveNote,
    generatedDateIso,
    publicLedgerUrl,
  } = params;

  const dateLabel = generatedDateIso.slice(0, 10);
  const blocks: Array<{ text: string; heading: boolean }> = [
    { text: `CSR PARTNERSHIP & IMPACT UTILIZATION DOSSIER`, heading: true },
    {
      text: `Prepared by ${metrics.ngoName} for ${targetCompany || 'Corporate CSR Committee'} | Date: ${dateLabel}`,
      heading: false,
    },
    { text: `1. EXECUTIVE PROPOSAL SUMMARY`, heading: true },
    {
      text: `Proposed CSR Grant Ask: ${formatRupeesFromPaise(proposedAskPaise)} | Focus Area: ${csrFocusArea || 'Education & Community Welfare'} | Timeline: ${projectTimeline || '12 Months'}`,
      heading: false,
    },
  ];

  if (customExecutiveNote.trim()) {
    blocks.push({ text: customExecutiveNote.trim(), heading: false });
  } else {
    blocks.push({
      text: `${metrics.ngoName} seeks a transparent, milestone-verified CSR partnership with ${targetCompany || 'your organization'} under Schedule VII of the Companies Act, 2013. Every rupee disbursed is tracked on our live Proof-of-Impact Transparency Ledger with scannable QR verification.`,
      heading: false,
    });
  }

  blocks.push({ text: `2. ORGANIZATION PROFILE & COMPLIANCE READINESS`, heading: true });
  blocks.push({
    text: `Organization: ${metrics.ngoName} | Reg No: ${metrics.registrationNumber || 'Registered NGO'} | Email: ${metrics.contactEmail || 'On file'}`,
    heading: false,
  });
  if (metrics.registeredAddress) {
    blocks.push({ text: `Registered Office: ${metrics.registeredAddress}`, heading: false });
  }
  const complianceBadges: string[] = [];
  if (state.csrDefaults.csr1Number) complianceBadges.push(`CSR-1: ${state.csrDefaults.csr1Number}`);
  if (state.csrDefaults.darpanId) complianceBadges.push(`NITI Darpan: ${state.csrDefaults.darpanId}`);
  if (state.csrDefaults.has12A) complianceBadges.push('12A Certified');
  if (state.csrDefaults.has80G) complianceBadges.push('80G Tax-Exempt');
  blocks.push({
    text:
      complianceBadges.length > 0
        ? `Compliance Credentials: ${complianceBadges.join(' | ')}`
        : 'Compliance Credentials: Registration & statutory filings available on request.',
    heading: false,
  });

  blocks.push({ text: `3. LIVE VERIFIED IMPACT METRICS (ELTNOY PLATFORM DATA)`, heading: true });
  blocks.push({
    text: `- Verified Donations Received: ${formatRupeesFromPaise(metrics.verifiedDonationsPaise)} across ${metrics.verifiedDonationsCount} verified contributions`,
    heading: false,
  });
  blocks.push({
    text: `- Logged Proof-of-Impact Utilization: ${formatRupeesFromPaise(metrics.utilizedFundsPaise)} (${metrics.utilizationPercent}% utilization rate)`,
    heading: false,
  });
  blocks.push({
    text: `- Direct Beneficiaries Documented: ${metrics.totalBeneficiariesReached.toLocaleString('en-IN')} individuals`,
    heading: false,
  });
  blocks.push({
    text: `- Active Field Force & Ecosystem: ${metrics.verifiedStudentsCount} verified students, ${metrics.verifiedVolunteersCount} verified volunteers, ${metrics.approvedMembersCount} approved NGO members`,
    heading: false,
  });
  blocks.push({
    text: `- Crowdfunding & Peer-to-Peer Momentum: ${metrics.activeCampaignsCount} active campaigns (${formatRupeesFromPaise(metrics.campaignsRaisedPaise)} raised) + ${metrics.activePeerFundraisersCount} peer champions (${formatRupeesFromPaise(metrics.peerRaisedPaise)} raised)`,
    heading: false,
  });

  blocks.push({ text: `4. RECENT PROOF-OF-IMPACT UTILIZATION LEDGER`, heading: true });
  const publishedEntries = state.ledgerEntries.filter((e) => e.isPublished).slice(0, 12);
  if (publishedEntries.length === 0) {
    blocks.push({
      text: 'Impact utilization milestones will appear here as soon as field vouchers are published to the live ledger.',
      heading: false,
    });
  } else {
    for (const entry of publishedEntries) {
      const voucher = entry.voucherRef ? ` | Ref: ${entry.voucherRef}` : '';
      const loc = entry.location ? ` | ${entry.location}` : '';
      blocks.push({
        text: `[${entry.proofCode}] ${entry.title} (${entry.spentDate || dateLabel}) - ${formatRupeesFromPaise(entry.amountPaise)} | ${entry.beneficiariesCount} beneficiaries${loc}${voucher}`,
        heading: false,
      });
      if (entry.proofNotes) {
        blocks.push({ text: `   Notes: ${entry.proofNotes}`, heading: false });
      }
    }
  }

  blocks.push({ text: `5. DONOR & AUDITOR VERIFICATION`, heading: true });
  blocks.push({
    text: `Live Public Proof-of-Impact Ledger API: ${publicLedgerUrl}`,
    heading: false,
  });
  if (state.csrDefaults.contactPerson || state.csrDefaults.contactPhone) {
    blocks.push({
      text: `CSR Partnership Desk: ${state.csrDefaults.contactPerson || metrics.ngoName} ${state.csrDefaults.contactPhone ? `| Phone: ${state.csrDefaults.contactPhone}` : ''}`.trim(),
      heading: false,
    });
  }

  return blocks;
}

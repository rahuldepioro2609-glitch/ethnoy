// Shared pure types, plans, templates, and normalizers
// for Phase 4: Paid Social Media Manager inside the NGO Dashboard.

export type SocialPlatformId = 'instagram' | 'facebook' | 'whatsapp' | 'x' | 'linkedin' | 'youtube';
export type SocialPostStatus = 'draft' | 'scheduled' | 'published' | 'archived';
export type SocialPlanId = 'monthly' | 'annual';
export type SocialPackStatus = 'inactive' | 'pending_verification' | 'active' | 'rejected' | 'expired' | 'revoked';

export interface SocialPlanMeta {
  id: SocialPlanId;
  label: string;
  feePaise: number;
  feeInr: number;
  durationDays: number;
  badge: string;
  subtitle: string;
}

export const SOCIAL_MANAGER_PLANS: Readonly<Record<SocialPlanId, SocialPlanMeta>> = Object.freeze({
  monthly: {
    id: 'monthly',
    label: 'Monthly Starter',
    feePaise: 29900,
    feeInr: 299,
    durationDays: 30,
    badge: '30 Days',
    subtitle: 'Full multi-platform scheduler, NGO caption templates & poster studio.',
  },
  annual: {
    id: 'annual',
    label: 'Annual Pro Pack',
    feePaise: 199900,
    feeInr: 1999,
    durationDays: 365,
    badge: 'Best Value · Save 44%',
    subtitle: '365 days unlimited posts, branded 1080x1080 posters & campaign analytics.',
  },
});

export interface SocialPlatformMeta {
  id: SocialPlatformId;
  label: string;
  shortLabel: string;
  maxChars: number;
  placeholderHandle: string;
  accentHex: string;
}

export const SOCIAL_PLATFORMS: readonly SocialPlatformMeta[] = Object.freeze([
  { id: 'instagram', label: 'Instagram', shortLabel: 'IG', maxChars: 2200, placeholderHandle: '@yourngo', accentHex: '#E1306C' },
  { id: 'facebook', label: 'Facebook Page', shortLabel: 'FB', maxChars: 5000, placeholderHandle: 'Page URL or @handle', accentHex: '#1877F2' },
  { id: 'whatsapp', label: 'WhatsApp Channel', shortLabel: 'WA', maxChars: 1024, placeholderHandle: 'Channel invite link', accentHex: '#25D366' },
  { id: 'x', label: 'X (Twitter)', shortLabel: 'X', maxChars: 280, placeholderHandle: '@yourngo', accentHex: '#0F172A' },
  { id: 'linkedin', label: 'LinkedIn Page', shortLabel: 'IN', maxChars: 3000, placeholderHandle: 'Company page URL', accentHex: '#0A66C2' },
  { id: 'youtube', label: 'YouTube Community', shortLabel: 'YT', maxChars: 2000, placeholderHandle: '@yourngo', accentHex: '#FF0000' },
]);

export const VALID_SOCIAL_PLATFORMS = new Set<SocialPlatformId>(SOCIAL_PLATFORMS.map((p) => p.id));
export const VALID_SOCIAL_POST_STATUSES = new Set<SocialPostStatus>(['draft', 'scheduled', 'published', 'archived']);
export const VALID_SOCIAL_PLANS = new Set<SocialPlanId>(['monthly', 'annual']);

export interface SocialSubscriptionRecord {
  status: SocialPackStatus;
  planId: SocialPlanId;
  feePaise: number;
  utrNumber: string;
  payerName: string;
  paymentDate: string;
  requestedAt: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  decisionNote: string;
}

export interface ResolvedSocialSubscription extends SocialSubscriptionRecord {
  isActive: boolean;
  daysRemaining: number;
}

export interface SocialChannelsConfig {
  instagram: string;
  facebook: string;
  whatsapp: string;
  x: string;
  linkedin: string;
  youtube: string;
  defaultHashtags: string;
  defaultCtaUrl: string;
  brandColorHex: string;
}

export interface SocialPostMetrics {
  reach: number;
  likes: number;
  shares: number;
  clicks: number;
}

export interface SocialPostRecord {
  id: string;
  postCode: string;
  title: string;
  caption: string;
  hashtags: string;
  ctaUrl: string;
  mediaUrl: string;
  posterHeadline: string;
  posterSubtext: string;
  posterBadge: string;
  platforms: SocialPlatformId[];
  status: SocialPostStatus;
  scheduledFor: string | null;
  publishedAt: string | null;
  livePostUrl: string;
  campaignTag: string;
  metrics: SocialPostMetrics;
  createdAt: string;
  updatedAt: string;
}

export interface NgoSocialManagerState {
  subscription: SocialSubscriptionRecord;
  channels: SocialChannelsConfig;
  posts: SocialPostRecord[];
}

export function defaultSocialSubscription(): SocialSubscriptionRecord {
  return {
    status: 'inactive',
    planId: 'annual',
    feePaise: SOCIAL_MANAGER_PLANS.annual.feePaise,
    utrNumber: '',
    payerName: '',
    paymentDate: '',
    requestedAt: null,
    activatedAt: null,
    expiresAt: null,
    decisionNote: '',
  };
}

export function defaultSocialChannels(): SocialChannelsConfig {
  return {
    instagram: '',
    facebook: '',
    whatsapp: '',
    x: '',
    linkedin: '',
    youtube: '',
    defaultHashtags: '#NGOIndia #SocialImpact #DonateForGood #EducationForAll',
    defaultCtaUrl: '',
    brandColorHex: '#0F4C81',
  };
}

export function defaultNgoSocialManagerState(): NgoSocialManagerState {
  return {
    subscription: defaultSocialSubscription(),
    channels: defaultSocialChannels(),
    posts: [],
  };
}

function cleanStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanNonNegInt(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(1_000_000_000, Math.round(n));
}

function cleanHex(value: unknown, fallback = '#0F4C81'): string {
  const raw = cleanStr(value, 16);
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toUpperCase() : fallback;
}

export function resolveSocialSubscription(
  sub: SocialSubscriptionRecord,
  nowMs: number = Date.now(),
): ResolvedSocialSubscription {
  if (sub.status === 'active' && sub.expiresAt) {
    const expMs = Date.parse(sub.expiresAt);
    if (Number.isFinite(expMs)) {
      if (expMs <= nowMs) {
        return { ...sub, status: 'expired', isActive: false, daysRemaining: 0 };
      }
      const daysRemaining = Math.max(1, Math.ceil((expMs - nowMs) / (24 * 60 * 60 * 1000)));
      return { ...sub, isActive: true, daysRemaining };
    }
  }
  return { ...sub, isActive: false, daysRemaining: 0 };
}

export function normalizeNgoSocialManagerState(raw: unknown): NgoSocialManagerState {
  const fallback = defaultNgoSocialManagerState();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const rawSub = (obj.subscription && typeof obj.subscription === 'object' ? obj.subscription : {}) as Record<string, unknown>;
  const planId: SocialPlanId = VALID_SOCIAL_PLANS.has(rawSub.planId as SocialPlanId) ? (rawSub.planId as SocialPlanId) : 'annual';
  const validStatuses = new Set<SocialPackStatus>(['inactive', 'pending_verification', 'active', 'rejected', 'expired', 'revoked']);
  const status: SocialPackStatus = validStatuses.has(rawSub.status as SocialPackStatus) ? (rawSub.status as SocialPackStatus) : 'inactive';

  const subscription: SocialSubscriptionRecord = {
    status,
    planId,
    feePaise: cleanNonNegInt(rawSub.feePaise) || SOCIAL_MANAGER_PLANS[planId].feePaise,
    utrNumber: cleanStr(rawSub.utrNumber, 64),
    payerName: cleanStr(rawSub.payerName, 120),
    paymentDate: cleanStr(rawSub.paymentDate, 32),
    requestedAt: cleanStr(rawSub.requestedAt, 64) || null,
    activatedAt: cleanStr(rawSub.activatedAt, 64) || null,
    expiresAt: cleanStr(rawSub.expiresAt, 64) || null,
    decisionNote: cleanStr(rawSub.decisionNote, 300),
  };

  const rawCh = (obj.channels && typeof obj.channels === 'object' ? obj.channels : {}) as Record<string, unknown>;
  const channels: SocialChannelsConfig = {
    instagram: cleanStr(rawCh.instagram, 260),
    facebook: cleanStr(rawCh.facebook, 260),
    whatsapp: cleanStr(rawCh.whatsapp, 260),
    x: cleanStr(rawCh.x, 260),
    linkedin: cleanStr(rawCh.linkedin, 260),
    youtube: cleanStr(rawCh.youtube, 260),
    defaultHashtags: cleanStr(rawCh.defaultHashtags, 400) || fallback.channels.defaultHashtags,
    defaultCtaUrl: cleanStr(rawCh.defaultCtaUrl, 300),
    brandColorHex: cleanHex(rawCh.brandColorHex, fallback.channels.brandColorHex),
  };

  const rawPosts = Array.isArray(obj.posts) ? obj.posts : [];
  const posts: SocialPostRecord[] = rawPosts
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 200)
    .map((p, idx) => {
      const platformsRaw = Array.isArray(p.platforms) ? p.platforms : [];
      const platforms = platformsRaw.filter((pl): pl is SocialPlatformId => VALID_SOCIAL_PLATFORMS.has(pl as SocialPlatformId));
      const rawMetrics = (p.metrics && typeof p.metrics === 'object' ? p.metrics : {}) as Record<string, unknown>;
      const postStatus: SocialPostStatus = VALID_SOCIAL_POST_STATUSES.has(p.status as SocialPostStatus) ? (p.status as SocialPostStatus) : 'draft';
      return {
        id: cleanStr(p.id, 64) || `post-${idx + 1}`,
        postCode: cleanStr(p.postCode, 32) || `SM-${idx + 1}`,
        title: cleanStr(p.title, 140) || 'Untitled Post',
        caption: cleanStr(p.caption, 4000),
        hashtags: cleanStr(p.hashtags, 400),
        ctaUrl: cleanStr(p.ctaUrl, 300),
        mediaUrl: cleanStr(p.mediaUrl, 400),
        posterHeadline: cleanStr(p.posterHeadline, 120),
        posterSubtext: cleanStr(p.posterSubtext, 220),
        posterBadge: cleanStr(p.posterBadge, 60),
        platforms: platforms.length > 0 ? platforms : ['instagram'],
        status: postStatus,
        scheduledFor: cleanStr(p.scheduledFor, 64) || null,
        publishedAt: cleanStr(p.publishedAt, 64) || null,
        livePostUrl: cleanStr(p.livePostUrl, 400),
        campaignTag: cleanStr(p.campaignTag, 64),
        metrics: {
          reach: cleanNonNegInt(rawMetrics.reach),
          likes: cleanNonNegInt(rawMetrics.likes),
          shares: cleanNonNegInt(rawMetrics.shares),
          clicks: cleanNonNegInt(rawMetrics.clicks),
        },
        createdAt: cleanStr(p.createdAt, 64) || new Date().toISOString(),
        updatedAt: cleanStr(p.updatedAt, 64) || new Date().toISOString(),
      };
    });

  return { subscription, channels, posts };
}

export interface SocialCaptionTemplate {
  id: string;
  label: string;
  campaignTag: string;
  badge: string;
  recommendedPlatforms: SocialPlatformId[];
  build: (ctx: { ngoName: string; ctaUrl: string; defaultHashtags: string }) => {
    title: string;
    caption: string;
    hashtags: string;
    posterHeadline: string;
    posterSubtext: string;
    posterBadge: string;
  };
}

export const NGO_SOCIAL_TEMPLATES: readonly SocialCaptionTemplate[] = Object.freeze([
  {
    id: 'donation-appeal',
    label: 'Donation Appeal (80G)',
    campaignTag: 'Fundraising',
    badge: 'DONATE NOW · 80G',
    recommendedPlatforms: ['instagram', 'facebook', 'whatsapp'],
    build: ({ ngoName, ctaUrl, defaultHashtags }) => ({
      title: 'Support Our Monthly Relief & Education Drive',
      caption: `Every small contribution creates a lifelong impact.\n\n${ngoName} is raising funds to support underserved students and families this month. Every rupee is tracked on our public Proof-of-Impact Ledger with verified 80G tax-exemption receipts.\n\nContribute today: ${ctaUrl || 'Visit our official website'}`,
      hashtags: `${defaultHashtags} #80GDonation #GiveBack #SupportNGO`,
      posterHeadline: 'Your ₹500 Can Educate a Child This Month',
      posterSubtext: '100% transparent utilization with instant 80G receipt & QR impact proof.',
      posterBadge: 'DONATE NOW · 80G VERIFIED',
    }),
  },
  {
    id: 'impact-milestone',
    label: 'Impact Milestone Update',
    campaignTag: 'Impact Proof',
    badge: 'IMPACT REPORT',
    recommendedPlatforms: ['instagram', 'linkedin', 'facebook', 'x'],
    build: ({ ngoName, ctaUrl, defaultHashtags }) => ({
      title: 'Impact Milestone Achieved — Thank You Supporters!',
      caption: `We did it together!\n\nThanks to our donors and ground volunteers, ${ngoName} has successfully completed our latest community distribution milestone. Scan our Proof-of-Impact QR or visit our transparency ledger to see verified field outcomes.\n\nView full report: ${ctaUrl || 'Visit our website'}`,
      hashtags: `${defaultHashtags} #ProofOfImpact #Transparency #CSRIndia`,
      posterHeadline: '150+ Families Reached This Week!',
      posterSubtext: 'Verified field delivery logged on our live Transparency Ledger.',
      posterBadge: 'IMPACT MILESTONE',
    }),
  },
  {
    id: 'volunteer-drive',
    label: 'Volunteer Recruitment',
    campaignTag: 'Volunteers',
    badge: 'JOIN AS VOLUNTEER',
    recommendedPlatforms: ['instagram', 'whatsapp', 'linkedin'],
    build: ({ ngoName, ctaUrl, defaultHashtags }) => ({
      title: 'Join Our Weekend Volunteer Corps',
      caption: `Want to make your weekends meaningful?\n\n${ngoName} is inviting passionate students, educators, and professionals to join our volunteer network. Get official volunteer ID cards, field assignments, and verified impact certificates.\n\nRegister in 2 minutes: ${ctaUrl || 'Apply on our portal'}`,
      hashtags: `${defaultHashtags} #VolunteerIndia #YouthForChange #CommunityService`,
      posterHeadline: 'Be the Change — Join Our Volunteer Team',
      posterSubtext: 'Official Volunteer ID + Verified Certificate of Appreciation.',
      posterBadge: 'VOLUNTEER DRIVE OPEN',
    }),
  },
  {
    id: 'scholarship-notice',
    label: 'Scholarship / Free Education',
    campaignTag: 'Scholarship',
    badge: 'APPLICATIONS OPEN',
    recommendedPlatforms: ['whatsapp', 'facebook', 'instagram'],
    build: ({ ngoName, ctaUrl, defaultHashtags }) => ({
      title: 'Scholarship & Free Education Forms Open Now',
      caption: `Important Announcement for Students!\n\n${ngoName} has opened online applications for our Scholarship & Free Education program. Limited seats available — apply before the seat cap fills up.\n\nApply online here: ${ctaUrl || 'Visit our official portal'}`,
      hashtags: `${defaultHashtags} #ScholarshipAlert #FreeEducation #StudentSupport`,
      posterHeadline: 'Scholarship Applications Are Now Open',
      posterSubtext: 'Limited seats · Apply online directly through our official portal.',
      posterBadge: 'SCHOLARSHIP ALERT',
    }),
  },
  {
    id: 'live-meet-invite',
    label: 'Live Meet / Townhall Invite',
    campaignTag: 'Live Event',
    badge: 'JOIN LIVE',
    recommendedPlatforms: ['whatsapp', 'x', 'facebook', 'youtube'],
    build: ({ ngoName, ctaUrl, defaultHashtags }) => ({
      title: 'Join Our Interactive Live Donor & Community Townhall',
      caption: `We are going LIVE!\n\nJoin ${ngoName} for an interactive townhall covering our upcoming grassroots initiatives, Q&A with ground coordinators, and live fund utilization walkthrough.\n\nJoin the Live Room: ${ctaUrl || 'Open Live Meet on our site'}`,
      hashtags: `${defaultHashtags} #LiveTownhall #CommunityFirst #OpenNGO`,
      posterHeadline: 'Live Community & Donor Townhall',
      posterSubtext: 'Meet our ground team, ask questions & see real impact live.',
      posterBadge: 'GOING LIVE SOON',
    }),
  },
  {
    id: 'hinglish-gratitude',
    label: 'Hinglish Gratitude & Appeal',
    campaignTag: 'Community',
    badge: 'SHUKRIYA INDIA',
    recommendedPlatforms: ['whatsapp', 'instagram', 'facebook'],
    build: ({ ngoName, ctaUrl, defaultHashtags }) => ({
      title: 'Aapke Sahyog Se Badal Rahi Hai Zindagiyan',
      caption: `Aapke ek chhote se kadam se kisi ke sapne poore ho sakte hain.\n\n${ngoName} ke saath judne aur hume support karne ke liye sabhi donors aur volunteers ka dil se dhanyawad. Aaj hi humare mission ka hissa banein!\n\nLink: ${ctaUrl || 'Visit our website'}`,
      hashtags: `${defaultHashtags} #Seva #Bharat #HelpingHands`,
      posterHeadline: 'Ek Chhota Sahyog, Bada Badlav',
      posterSubtext: 'Aapke saath se har zarooratmand tak pahunch rahi hai madad.',
      posterBadge: 'MISSION SEVA',
    }),
  },
]);

export function wrapPosterLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxCharsPerLine) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word.slice(0, maxCharsPerLine);
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.slice(0, maxLines);
}

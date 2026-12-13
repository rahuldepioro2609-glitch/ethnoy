export type MarketingChannelId =
  | 'instagram'
  | 'facebook'
  | 'whatsapp'
  | 'fb_whatsapp'
  | 'youtube'
  | 'google_ads';

export interface MarketingChannelConfig {
  id: MarketingChannelId;
  label: string;
  shortLabel: string;
  tagline: string;
  accountPlaceholder: string;
  minBudget: number;
  feePct: number;
  accent: string;
}

export const MARKETING_CHANNELS: MarketingChannelConfig[] = [
  {
    id: 'instagram',
    label: 'Instagram Services & Ads',
    shortLabel: 'Instagram Ads',
    tagline: 'Reels Boost, Donor Awareness, Volunteer Signups & Story Ads',
    accountPlaceholder: '@your_ngo_handle or Meta Ad Account ID',
    minBudget: 1000,
    feePct: 25,
    accent: 'from-pink-600 to-rose-600',
  },
  {
    id: 'facebook',
    label: 'Facebook Ads & Page Growth',
    shortLabel: 'Facebook Ads',
    tagline: 'Targeted District Campaigns, Donation Lead Forms & Event Reach',
    accountPlaceholder: 'Facebook Page Name / URL or Ad Account ID',
    minBudget: 1000,
    feePct: 25,
    accent: 'from-blue-600 to-indigo-600',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp Bulk & Broadcast Ads',
    shortLabel: 'WhatsApp Ads',
    tagline: 'Official Click-to-WhatsApp Campaigns, Camp Invites & Donor Alerts',
    accountPlaceholder: 'WhatsApp Business Number (e.g. +91-98XXXXXXXX)',
    minBudget: 1500,
    feePct: 25,
    accent: 'from-emerald-600 to-teal-600',
  },
  {
    id: 'fb_whatsapp',
    label: 'Facebook + WhatsApp Combo',
    shortLabel: 'FB + WhatsApp',
    tagline: 'Dual Meta Funnel: Facebook Lead Ad directly into WhatsApp Chat',
    accountPlaceholder: 'Meta Business Suite Page + Linked WhatsApp Number',
    minBudget: 2000,
    feePct: 22,
    accent: 'from-indigo-600 to-emerald-600',
  },
  {
    id: 'youtube',
    label: 'YouTube Promotion & Video Ads',
    shortLabel: 'YouTube Ads',
    tagline: 'In-Stream Video Ads, NGO Documentary Promotion & Channel Growth',
    accountPlaceholder: 'YouTube Channel Handle (@your_ngo) or Google Ads ID',
    minBudget: 2500,
    feePct: 25,
    accent: 'from-red-600 to-rose-700',
  },
  {
    id: 'google_ads',
    label: 'Google Ads & AdSense',
    shortLabel: 'Google Ads / AdSense',
    tagline: 'Search Ads for NGO Donations, Scholarship Drives & AdSense Setup',
    accountPlaceholder: 'Google Ads Customer ID (XXX-XXX-XXXX) or Website Domain',
    minBudget: 3000,
    feePct: 25,
    accent: 'from-amber-500 to-orange-600',
  },
];

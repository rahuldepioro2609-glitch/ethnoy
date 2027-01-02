// Dedicated NGO / Social Welfare Foundation Website Template (ET-002 / siteTemplate === 'ngo').
// Complete GROW INDIA — Education and Social Welfare Foundation 17-section responsive homepage
// powered by live PostgreSQL CMS feeds (/api/ngo/:username/homepage-feed & /statistics),
// Razorpay + UPI QR donation checkout, and all preserved ELTNOY institutional portals.
import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowDown, ArrowRight, ArrowUp, Award, BarChart3, Bell, BookOpen, Briefcase, Building2, Calendar, CheckCircle2, ChevronDown,
  ChevronLeft, ChevronRight, ClipboardCheck, CreditCard, Download, ExternalLink, Eye, FileText, Gavel,
  Globe, GraduationCap, Headphones, Heart, HeartHandshake, Home, Image as ImageIcon, Leaf, LifeBuoy,
  ListChecks, LogIn, Mail, MapPin, Megaphone, Menu, MessageCircle, MessageSquare, Network, Pause, Phone, Play,
  Search, Sparkles, Sprout, Star, Stethoscope, Target, Trophy, User, UserPlus, Users, Utensils, Video,
  Wrench, X,
} from 'lucide-react';
import type { SiteData } from './InstituteSite';
import { dateText } from '../../utils/settingsView';
import { evaluateFormLimitStatus, resolvePortalControls, resolveWebsiteTheme } from '../../utils/websiteBuilder';
import {
  getStoredNgoLang,
  NgoLangContext,
  setStoredNgoLang,
  tNgo,
  type NgoLang,
} from '../../utils/ngoI18n';
import { isGrowIndiaSlug as checkGrowIndiaSlug } from '../../utils/razorpayCheckout';
import type {
  NgoPageId,
  NgoPaymentGatewayConfig,
  NgoRazorpayConfig,
  NgoVerifiedStats,
} from './NgoSubPages';
import type { DirectApplyTarget } from './PublicDirectApplyModal';

const NgoSubPages = lazy(() => import('./NgoSubPages').then((m) => ({ default: m.NgoSubPages })));
const PublicDirectApplyModal = lazy(() =>
  import('./PublicDirectApplyModal').then((m) => ({ default: m.PublicDirectApplyModal })),
);

const VALID_NGO_PAGES = new Set<NgoPageId>([
  'home', 'about', 'our-story', 'vision-mission', 'director-message', 'legal-status', 'board-members',
  'our-mission', 'health-mission', 'women-empowerment', 'child-welfare', 'social-welfare',
  'rural-development', 'skill-development', 'health-camps', 'food-support', 'community-outreach',
  'emergency-relief', 'projects', 'impact', 'free-education', 'scholarship', 'student-login',
  'become-member', 'verify-member', 'member-portal', 'live-meet', 'become-partner', 'apply-partnership',
  'institutional-collaboration', 'volunteer', 'apply-volunteer', 'volunteer-portal', 'internship',
  'apply-job', 'crowdfunding', 'donate', 'downloads', 'policies', 'gallery', 'notices', 'contact',
  'privacy', 'terms', 'apply-hub', 'utility-tools',
]);

interface HomepageTeamMember {
  id: string;
  fullName: string;
  designation: string;
  photoUrl?: string;
  bio?: string;
}

interface HomepageStory {
  id: string;
  title: string;
  summary: string;
  studentName?: string;
  imageUrl?: string;
  videoUrl?: string;
}

interface HomepageUpdate {
  id: string;
  title: string;
  category: string;
  summary?: string;
  badgeText?: string;
  linkUrl?: string;
  publishedDate: string;
}

const LEGACY_PLACEHOLDER_TEAM_NAMES = new Set([
  'Rahul Sharma', 'Priya Verma', 'Amit Gupta', 'Neha Singh', 'Vikas Kumar',
  'Pooja Yadav', 'Sandeep Roy', 'Kavita Mehta', 'Arjun Patel', 'Ritu Sinha',
]);

const DEFAULT_TEAM_MEMBERS: HomepageTeamMember[] = [
  {
    id: 't-1',
    fullName: 'Deevan Singh Dhakad',
    designation: 'National President / मुख्य संरक्षक',
    photoUrl: '/assets/team-deevan.jpg',
    bio: 'When individuals come together with a shared commitment to society, even small efforts can create meaningful and lasting change. I invite you to join us in this journey of service, community support, awareness, and social development. Together, let us build a society where people support one another, opportunities are accessible, and every individual is treated with dignity and respect.',
  },
  {
    id: 't-2',
    fullName: 'Dharmendra Dhakad',
    designation: 'Director · Madhya Pradesh',
    photoUrl: '/assets/team-dharmendra.jpg',
    bio: 'I invite you to join us in this journey of service, community support, awareness, and social development. Together, let us build a society where people support one another, opportunities are accessible, and every individual is treated with dignity and respect.',
  },
  {
    id: 't-3',
    fullName: 'Mahendra Singh Dhakad',
    designation: 'Deputy Director · Madhya Pradesh',
    photoUrl: '/assets/team-mahendra.jpg',
    bio: 'I invite you to join us in this journey of service, community support, awareness, and social development. Together, let us build a society where people support one another, opportunities are accessible, and every individual is treated with dignity and respect.',
  },
  {
    id: 't-4',
    fullName: 'Ankit Dhakad',
    designation: 'Project Manager · Madhya Pradesh',
    photoUrl: '/assets/team-ankit.jpg',
    bio: 'I invite you to join us in this journey of service, community support, awareness, and social development. Together, let us build a society where people support one another, opportunities are accessible, and every individual is treated with dignity and respect.',
  },
  {
    id: 't-5',
    fullName: 'Mrs. Roshni Jaiswal',
    designation: 'Project Head · Madhya Pradesh',
    photoUrl: '/assets/grow-india-logo.svg',
    bio: 'I invite you to join us in this journey of service, community support, awareness, and social development. Together, let us build a society where people support one another, opportunities are accessible, and every individual is treated with dignity and respect.',
  },
];

const DEFAULT_STORIES: HomepageStory[] = [
  {
    id: 'story-1',
    title: 'From a Small Village to a Bright Future',
    summary: 'How a merit scholarship and free mentoring transformed a rural student’s academic journey into a college dream.',
    studentName: 'Ananya Kumari',
    imageUrl: '/assets/mission-students.jpg',
  },
  {
    id: 'story-2',
    title: 'Empowering Young Women Through Digital Skills',
    summary: 'Over 400 rural youth completed vocational and computer literacy training under our Skill Development drive.',
    studentName: 'Meera Devi',
    imageUrl: '/assets/gallery-classroom.jpg',
  },
];

const DEFAULT_UPDATES: HomepageUpdate[] = [
  { id: 'u-2', title: 'शौर्य प्रतिभा परीक्षा (Feb 2027) – Official Scholarship Notification · Exam: 7 Feb 2027', category: 'Scholarship', badgeText: 'New', publishedDate: '2026-12-15' },
  { id: 'u-3', title: 'Admit Card & Exam Bulletin – शौर्य प्रतिभा परीक्षा {Feb - 2027} (PDF)', category: 'Scholarship', badgeText: 'PDF', publishedDate: '2026-12-15' },
  { id: 'u-1', title: 'Job Vacancy – Block Coordinator & District Coordinator (GROW/MP/2026/01)', category: 'Recruitment', badgeText: 'New', publishedDate: '2026-12-09' },
];

const GROW_INDIA_FOCUS_CARDS = [
  { label: 'Education & Learning', bg: 'bg-[#E9F7F1]', circle: 'bg-[#087A35]', icon: 'edu' },
  { label: 'Health & Wellness', bg: 'bg-[#FDEFEF]', circle: 'bg-[#E11D48]', icon: 'health' },
  { label: 'Women Empowerment', bg: 'bg-[#FDF0FA]', circle: 'bg-[#C026D3]', icon: 'women' },
  { label: 'Child Welfare', bg: 'bg-[#EAF8EE]', circle: 'bg-[#16A34A]', icon: 'child' },
  { label: 'Skill Development', bg: 'bg-[#ECF4FE]', circle: 'bg-[#0284C7]', icon: 'skill' },
  { label: 'Livelihood Support', bg: 'bg-[#FEF6E7]', circle: 'bg-[#EA580C]', icon: 'livelihood' },
  { label: 'Community Development', bg: 'bg-[#FFF3E6]', circle: 'bg-[#FF8A00]', icon: 'community' },
  { label: 'Relief & Emergency Aid', bg: 'bg-[#FEEEEE]', circle: 'bg-[#DC2626]', icon: 'relief' },
] as const;



const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'G';

function candidateUrl(base: string, params: Record<string, string | undefined>): string {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v && v.trim()) clean[k] = v.trim();
  }
  const sep = base.includes('?') ? '&' : '?';
  const query = new URLSearchParams(clean).toString();
  return query ? `${base}${sep}${query}` : base;
}

function formatDayMonth(isoDate: string): { day: string; month: string } {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return { day: '09', month: 'Dec' };
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = parsed.toLocaleString('en-US', { month: 'short' });
  return { day, month };
}

export function mapHrefToPage(href: string, id: string): NgoPageId | null {
  const key = `${id} ${href}`.trim().toLowerCase();
  if (!key) return null;
  if (
    key.includes('utility-tools') ||
    key.includes('utility') ||
    key.includes('tool') ||
    key.includes('photo resizer') ||
    key.includes('resizer') ||
    key.includes('signature') ||
    key.includes('cgpa') ||
    key.includes('age calc') ||
    key.includes('pdf')
  ) return 'utility-tools';
  if (key.includes('80g') || key.includes('tax')) return 'donate';
  if (key.includes('apply-hub') || key.includes('apply hub') || key.includes('all forms') || key.includes('chart')) return 'apply-hub';
  if (key.includes('intern')) return 'internship';
  if (key.includes('download') || key.includes('brochure') || key.includes('prospectus')) return 'downloads';
  if (key.includes('polic') || key.includes('guideline') || key.includes('governance')) return 'policies';
  if (key.includes('health camp') || key.includes('medical camp')) return 'health-camps';
  if (key.includes('health')) return 'health-mission';
  if (key.includes('skill') || key.includes('vocational')) return 'skill-development';
  if (key.includes('women')) return 'women-empowerment';
  if (key.includes('child')) return 'child-welfare';
  if (key.includes('rural')) return 'rural-development';
  if (key.includes('food') || key.includes('nutrition')) return 'food-support';
  if (key.includes('emergency') || key.includes('disaster') || key.includes('relief')) return 'emergency-relief';
  if (key.includes('outreach')) return 'community-outreach';
  if (key.includes('free-education') || key.includes('free_education') || key.includes('free edu')) return 'free-education';
  if (key.includes('student-login') || key.includes('admit-card') || key.includes('admit card') || key.includes('result')) return 'student-login';
  if (key.includes('scholarship') || key.includes('shorya') || key.includes('exam')) return 'scholarship';
  if (key.includes('live-meet') || key.includes('live_meet') || key.includes('livemeet') || key.includes('meeting')) return 'live-meet';
  if (key.includes('institutional')) return 'institutional-collaboration';
  if (key.includes('partner') || key.includes('collaborat')) return 'become-partner';
  if (key.includes('verify-member') || key.includes('verify_member')) return 'verify-member';
  if (key.includes('member-portal') || key.includes('member-login')) return 'member-portal';
  if (key.includes('member')) return 'become-member';
  if (key.includes('volunteer-portal') || key.includes('volunteer-login')) return 'volunteer-portal';
  if (key.includes('apply-volunteer')) return 'apply-volunteer';
  if (key.includes('volunteer') || key.includes('get-involved')) return 'volunteer';
  if (key.includes('job') || key.includes('recruit') || key.includes('career') || key.includes('vacancy')) return 'apply-job';
  if (key.includes('crowdfund') || key.includes('fundrais')) return 'crowdfunding';
  if (key.includes('story')) return 'our-story';
  if (key.includes('vision')) return 'vision-mission';
  if (key.includes('director') || key.includes('founder')) return 'director-message';
  if (key.includes('legal') || key.includes('12a') || key.includes('darpan')) return 'legal-status';
  if (key.includes('board')) return 'board-members';
  if (key.includes('about')) return 'about';
  if (key.includes('project') || key.includes('program')) return 'projects';
  if (key.includes('impact')) return 'impact';
  if (key.includes('donat')) return 'donate';
  if (key.includes('gallery') || key.includes('photo')) return 'gallery';
  if (key.includes('notice') || key.includes('resource') || key.includes('update')) return 'notices';
  if (key.includes('contact') || key.includes('helpline') || key.includes('support')) return 'contact';
  if (key.includes('privacy')) return 'privacy';
  if (key.includes('term') || key.includes('refund') || key.includes('certificate')) return 'terms';
  if (key.includes('home') || key.includes('mission') || href === '#ngo-top') return 'home';
  return null;
}

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden="true">
    <path d="M16.004 3.2c-7.06 0-12.8 5.74-12.8 12.8 0 2.26.59 4.46 1.71 6.4L3.1 28.8l6.58-1.73a12.76 12.76 0 0 0 6.32 1.67h.01c7.06 0 12.8-5.74 12.8-12.8 0-3.42-1.33-6.64-3.75-9.05A12.72 12.72 0 0 0 16.004 3.2zm0 23.38h-.01a10.6 10.6 0 0 1-5.41-1.48l-.39-.23-3.9 1.02 1.04-3.8-.25-.4a10.58 10.58 0 0 1-1.63-5.69c0-5.85 4.76-10.61 10.62-10.61 2.83 0 5.5 1.1 7.5 3.11a10.54 10.54 0 0 1 3.11 7.5c0 5.86-4.76 10.58-10.68 10.58zm5.82-7.94c-.32-.16-1.89-.93-2.18-1.04-.29-.11-.51-.16-.72.16-.21.32-.82 1.04-1.01 1.25-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.74-.99-2.38-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66 0 1.57 1.15 3.09 1.31 3.3.16.21 2.26 3.45 5.47 4.84.76.33 1.36.53 1.82.67.77.24 1.46.21 2.01.13.61-.09 1.89-.77 2.16-1.52.27-.75.27-1.38.19-1.52-.08-.13-.29-.21-.61-.37z" />
  </svg>
);

const SocialPlatformIcon: React.FC<{ id: 'youtube' | 'facebook' | 'instagram' | 'linkedin' | 'x'; className?: string }> = ({ id, className = 'h-4 w-4' }) => {
  switch (id) {
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.6c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4H7.5v3.2h2.7V22h3.3z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.2c3.2 0 3.6 0 4.9.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1.1.4 2.2.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.9c-.1 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1.1.4-2.2.4-1.3.1-1.6.1-4.9.1s-3.6 0-4.9-.1c-1.2-.1-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1.1-.4-2.2-.1-1.3-.1-1.6-.1-4.9s0-3.6.1-4.9c.1-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1.1-.4 2.2-.4 1.3-.1 1.6-.1 4.9-.1zm0-2.2C8.7 0 8.3 0 7 .1 5.7.1 4.8.3 4 .6c-.8.3-1.5.7-2.2 1.4C1.1 2.7.7 3.4.4 4.2.1 5 0 5.9 0 7.2 0 8.5 0 8.9 0 12s0 3.5.1 4.8c.1 1.3.2 2.2.5 3 .3.8.7 1.5 1.4 2.2.7.7 1.4 1.1 2.2 1.4.8.3 1.7.5 3 .5 1.3.1 1.7.1 4.8.1s3.5 0 4.8-.1c1.3-.1 2.2-.2 3-.5.8-.3 1.5-.7 2.2-1.4.7-.7 1.1-1.4 1.4-2.2.3-.8.5-1.7.5-3 .1-1.3.1-1.7.1-4.8s0-3.5-.1-4.8c-.1-1.3-.2-2.2-.5-3-.3-.8-.7-1.5-1.4-2.2-.7-.7-1.4-1.1-2.2-1.4-.8-.3-1.7-.5-3-.5C15.5 0 15.1 0 12 0zm0 5.8a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4zm0 10.2a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.4-11.9a1.4 1.4 0 1 0 0 2.9 1.4 1.4 0 0 0 0-2.9z" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3V9zm7 0h3.8v1.7h.1c.5-1 1.8-2 3.7-2 4 0 4.7 2.6 4.7 6V21h-4v-5.5c0-1.3 0-3-1.8-3s-2.1 1.4-2.1 2.9V21h-4V9z" />
        </svg>
      );
    case 'x':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
  }
};

const FocusCardIcon: React.FC<{ kind: string }> = ({ kind }) => {
  switch (kind) {
    case 'edu': return <BookOpen className="h-5 w-5" />;
    case 'health': return <Stethoscope className="h-5 w-5" />;
    case 'women': return <Sparkles className="h-5 w-5" />;
    case 'child': return <Users className="h-5 w-5" />;
    case 'skill': return <Wrench className="h-5 w-5" />;
    case 'livelihood': return <Sprout className="h-5 w-5" />;
    case 'community': return <HeartHandshake className="h-5 w-5" />;
    default: return <Heart className="h-5 w-5" />;
  }
};

export const NgoSiteTemplate: React.FC<{
  data: SiteData;
  mediaUrl: (id: string) => string;
  candidatePortal: string;
  preview?: boolean;
}> = ({ data, mediaUrl, candidatePortal, preview = false }) => {
  const resolvePageFromUrl = (): { page: NgoPageId; verifyId: string; unknownRoute: boolean } => {
    if (typeof window === 'undefined') return { page: 'home', verifyId: '', unknownRoute: false };
    const params = new URLSearchParams(window.location.search);
    const pageParam = (params.get('page') || '').trim().toLowerCase();
    const verifyId = (params.get('id') || params.get('verify-member') || params.get('member') || '').trim();
    const verifyReceipt = (params.get('verifyReceipt') || '').trim();
    if (verifyReceipt || pageParam === 'donate') return { page: 'donate', verifyId: '', unknownRoute: false };
    if (pageParam === 'verify-member' || verifyId) return { page: 'verify-member', verifyId, unknownRoute: false };
    if (pageParam === 'student-login' || pageParam === 'admit-card' || pageParam === 'results') {
      return { page: 'student-login', verifyId: '', unknownRoute: false };
    }
    if (!pageParam || pageParam === 'home') return { page: 'home', verifyId: '', unknownRoute: false };
    if (VALID_NGO_PAGES.has(pageParam as NgoPageId)) return { page: pageParam as NgoPageId, verifyId: '', unknownRoute: false };
    return { page: 'home', verifyId: '', unknownRoute: true };
  };

  const initialUrlState = resolvePageFromUrl();
  const [activePage, setActivePage] = useState<NgoPageId>(initialUrlState.page);
  const [routeFallbackNotice, setRouteFallbackNotice] = useState<boolean>(initialUrlState.unknownRoute);
  const [initialDonateAmount, setInitialDonateAmount] = useState<string>('');
  const [donateCampaign, setDonateCampaign] = useState<{ id: string; title: string } | null>(null);
  const [initialMemberVerifyId, setInitialMemberVerifyId] = useState<string>(initialUrlState.verifyId);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const next = resolvePageFromUrl();
      setActivePage(next.page);
      setInitialMemberVerifyId(next.verifyId);
      setRouteFallbackNotice(next.unknownRoute);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [language, setLanguage] = useState<NgoLang>(() => getStoredNgoLang());
  useEffect(() => {
    setStoredNgoLang(language);
  }, [language]);
  const t = (key: string, fallback?: string) => tNgo(language, key, fallback);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFeedback, setSearchFeedback] = useState<string | null>(null);
  const [heroPaused, setHeroPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [openNavDropdown, setOpenNavDropdown] = useState<string | null>(null);
  const [mobileExpandedNav, setMobileExpandedNav] = useState<string | null>(null);
  const [loginMenuOpen, setLoginMenuOpen] = useState(false);
  const loginMenuRef = useRef<HTMLDivElement | null>(null);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const notifMenuRef = useRef<HTMLDivElement | null>(null);
  const [notifFilter, setNotifFilter] = useState<'all' | 'forms' | 'notices'>('all');
  const [applyMenuOpen, setApplyMenuOpen] = useState(false);
  const applyMenuRef = useRef<HTMLDivElement | null>(null);
  const navBarRef = useRef<HTMLElement | null>(null);
  const teamRailRef = useRef<HTMLDivElement | null>(null);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [directApplyTarget, setDirectApplyTarget] = useState<DirectApplyTarget | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('openJobForm') === '1') {
        return { kind: 'program', programType: 'job', title: 'Job & Recruitment Application' };
      }
      const openExamCode = params.get('openExam')?.trim().toUpperCase();
      if (openExamCode) {
        const matched = data.examinations.find((e) => e.code.toUpperCase() === openExamCode);
        if (matched) {
          const isRecruitmentExam =
            matched.section === 'recruitment' ||
            /job|recruit|bharti|coordinator|vacanc/i.test(`${matched.title} ${matched.category}`);
          if (isRecruitmentExam) {
            return {
              kind: 'program',
              programType: 'job',
              title: matched.title,
              deadline: matched.applicationCloses ? dateText(matched.applicationCloses) : undefined,
            };
          }
          return {
            kind: 'exam',
            examCode: matched.code,
            title: matched.title,
            category: matched.category,
            mode: matched.mode,
            deadline: matched.applicationCloses ? dateText(matched.applicationCloses) : '25-01-2027',
            feeRupees: matched.feeRupees,
            feePaise: matched.feeRupees * 100,
          };
        }
      }
    }
    return null;
  });
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [storyModal, setStoryModal] = useState<HomepageStory | null>(null);
  const [selectedTeamMember, setSelectedTeamMember] = useState<HomepageTeamMember | null>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);



  const siteSlug = data.site.username && data.site.username !== 'preview' ? data.site.username : undefined;
  const isGrowIndiaSlug = checkGrowIndiaSlug(siteSlug);
  const [verifiedStats, setVerifiedStats] = useState<NgoVerifiedStats | null>(null);
  const [paymentGateway, setPaymentGateway] = useState<NgoPaymentGatewayConfig>({ upiId: '', upiPayeeName: data.site.title || data.institute?.name || 'Organization' });
  const [razorpayConfig, setRazorpayConfig] = useState<NgoRazorpayConfig>(() => (isGrowIndiaSlug ? { enabled: true, keyId: null } : { enabled: false, keyId: null }));
  const [feedTeam, setFeedTeam] = useState<HomepageTeamMember[]>([]);
  const [feedStories, setFeedStories] = useState<HomepageStory[]>([]);
  const [feedUpdates, setFeedUpdates] = useState<HomepageUpdate[]>([]);
  const [liveETests, setLiveETests] = useState<Array<{ id: string; examCode: string; title: string; category: string; durationMinutes?: number; questionCount?: number }>>([]);
  const [activeLiveMeet, setActiveLiveMeet] = useState<{ id: string; title: string; roomCode: string; attendeeCount?: number } | null>(null);

  useEffect(() => {
    if (!loginMenuOpen && !notifMenuOpen && !applyMenuOpen && !openNavDropdown) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (loginMenuOpen && loginMenuRef.current && !loginMenuRef.current.contains(target)) {
        setLoginMenuOpen(false);
      }
      if (notifMenuOpen && notifMenuRef.current && !notifMenuRef.current.contains(target)) {
        setNotifMenuOpen(false);
      }
      if (applyMenuOpen && applyMenuRef.current && !applyMenuRef.current.contains(target)) {
        setApplyMenuOpen(false);
      }
      if (openNavDropdown && navBarRef.current && !navBarRef.current.contains(target)) {
        setOpenNavDropdown(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLoginMenuOpen(false);
        setNotifMenuOpen(false);
        setApplyMenuOpen(false);
        setOpenNavDropdown(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [loginMenuOpen, notifMenuOpen, applyMenuOpen, openNavDropdown]);

  const cms = data.site.builderContent ?? null;
  const resolvedTheme = resolveWebsiteTheme(cms?.theme);
  const themeVars = {
    '--ngo-primary': cms?.theme?.primaryColor || '#087A35',
    '--ngo-secondary': cms?.theme?.secondaryColor || '#21B34B',
    '--ngo-accent': cms?.theme?.accentColor || '#FF8A00',
  } as React.CSSProperties;

  const brandingRemoved = Boolean(data.site.brandingRemoved) || isGrowIndiaSlug;
  const companyName = data.site.brandingCompany?.name || 'ELTNOY Technology';
  // Keep all NGO registrations and portal links inside the same tab instead of popping out new tabs
  const applyTargetProps: Record<string, string> = {};

  // Fetch live statistics & GROW INDIA homepage CMS feed (team, stories, updates, Razorpay status)
  useEffect(() => {
    if (!siteSlug) return;
    let active = true;
    fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/statistics`, { credentials: 'omit' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { verifiedCounts?: NgoVerifiedStats; paymentGateway?: NgoPaymentGatewayConfig } | null) => {
        if (!active || !payload) return;
        if (payload.verifiedCounts) setVerifiedStats(payload.verifiedCounts);
        if (!isGrowIndiaSlug && payload.paymentGateway?.upiId) setPaymentGateway(payload.paymentGateway);
      })
      .catch(() => undefined);

    fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/live-meets`, { credentials: 'omit' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { meetings?: Array<{ id: string; title: string; roomCode: string; status: string; attendeeCount?: number }> } | null) => {
        if (!active || !payload?.meetings) return;
        const liveNow = payload.meetings.find((m) => m.status === 'live') ?? null;
        setActiveLiveMeet(liveNow ? { id: liveNow.id, title: liveNow.title, roomCode: liveNow.roomCode, attendeeCount: liveNow.attendeeCount } : null);
      })
      .catch(() => undefined);

    fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/homepage-feed`, { credentials: 'omit' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: {
        teamMembers?: Array<{ id: string; fullName?: string; full_name?: string; designation: string; photoUrl?: string; photo_url?: string; bio?: string }>;
        successStories?: Array<{ id: string; title: string; summary: string; studentName?: string; student_name?: string; imageUrl?: string; image_url?: string; videoUrl?: string; video_url?: string }>;
        latestUpdates?: Array<{ id: string; title: string; category: string; summary?: string; badgeText?: string; badge_text?: string; linkUrl?: string; link_url?: string; publishedDate?: string; published_date?: string }>;
        razorpay?: NgoRazorpayConfig;
      } | null) => {
        if (!active || !payload) return;
        if (Array.isArray(payload.teamMembers) && payload.teamMembers.length > 0) {
          setFeedTeam(payload.teamMembers.map((m) => ({
            id: m.id,
            fullName: m.fullName || m.full_name || '',
            designation: m.designation,
            photoUrl: m.photoUrl || m.photo_url,
            bio: m.bio,
          })));
        }
        if (Array.isArray(payload.successStories) && payload.successStories.length > 0) {
          setFeedStories(payload.successStories.map((s) => ({
            id: s.id,
            title: s.title,
            summary: s.summary,
            studentName: s.studentName || s.student_name,
            imageUrl: s.imageUrl || s.image_url,
            videoUrl: s.videoUrl || s.video_url,
          })));
        }
        if (Array.isArray(payload.latestUpdates) && payload.latestUpdates.length > 0) {
          setFeedUpdates(payload.latestUpdates.map((u) => ({
            id: u.id,
            title: u.title,
            category: u.category,
            summary: u.summary,
            badgeText: u.badgeText || u.badge_text,
            linkUrl: u.linkUrl || u.link_url,
            publishedDate: u.publishedDate || u.published_date || new Date().toISOString().slice(0, 10),
          })));
        }
        if (payload.razorpay) {
          setRazorpayConfig(
            isGrowIndiaSlug
              ? { enabled: true, keyId: payload.razorpay.keyId ?? null }
              : payload.razorpay,
          );
        }
      })
      .catch(() => undefined);

    fetch(`/api/public/sites/${encodeURIComponent(siteSlug)}/etests`, { credentials: 'omit' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { exams?: Array<{ id: string; examCode: string; title: string; category: string; durationMinutes?: number; questionCount?: number }> } | null) => {
        if (!active || !payload || !Array.isArray(payload.exams)) return;
        setLiveETests(payload.exams);
      })
      .catch(() => undefined);

    return () => { active = false; };
  }, [siteSlug]);

  const name = cms?.instituteName?.trim() || data.institute?.name || data.site.title || 'GROW INDIA';
  const title = data.site.title || name;
  const tagline = cms?.tagline?.trim() || data.site.tagline || 'Education | Empowerment | Equality | Opportunity';
  const aboutText = cms?.about?.trim() || data.site.about || '';
  const missionText = cms?.mission?.trim() || aboutText || 'Working for Education, Skill Development, Women Empowerment, Child Welfare and Inclusive Social Development across India.';
  const visionText = cms?.vision?.trim() || 'Building an Educated, Skilled and Compassionate India where every deserving student and family thrives with dignity.';
  const normalizeGrowIndiaPhone = (raw?: string | null) => {
    const trimmed = (raw || '').trim();
    if (isGrowIndiaSlug && /6265388460/.test(trimmed)) return '+91-9424487905';
    return trimmed;
  };
  const contactEmail = cms?.contactEmail?.trim() || data.institute?.email || 'growindia.ngo@gmail.com';
  const resolvedInstitutePhone = normalizeGrowIndiaPhone(data.institute?.phone) || (isGrowIndiaSlug ? '+91-9424487905' : '');
  const contactPhone = normalizeGrowIndiaPhone(cms?.contactPhone) || resolvedInstitutePhone || '+91-9424487905';
  const websiteDisplay = data.institute?.website?.trim() || 'www.growindiango.org';
  const whatsappRaw = (normalizeGrowIndiaPhone(cms?.whatsappNumber) || contactPhone || '919424487905').replace(/[^0-9]/g, '');
  const address = cms?.address?.trim() || [
    data.institute?.address,
    data.institute?.district,
    data.institute?.state,
    data.institute?.pinCode,
  ].filter(Boolean).join(', ');
  const regNo = data.institute?.registrationNumber || 'GROW/2024/000487';

  // Direct Student Login & Volunteer Portal destinations
  const openScholarship = data.examinations.find((e) => e.section === 'scholarships' && e.status === 'registration_open');
  const applyScholarshipHref = candidateUrl(candidatePortal, {
    ...(openScholarship ? { exam: openScholarship.code } : { service: 'scholarship' }),
    site: siteSlug,
  });
  const applyFreeEducationHref = candidateUrl(candidatePortal, { service: 'free-education', site: siteSlug });
  const applyJobHref = candidateUrl(candidatePortal, { service: 'job', site: siteSlug });
  const becomeMemberHref = candidateUrl(candidatePortal, { service: 'member', site: siteSlug });
  const studentLoginHref = candidateUrl(candidatePortal, { site: siteSlug });
  const admitCardHref = candidateUrl(candidatePortal, { service: 'admit-card', site: siteSlug });
  const checkResultHref = candidateUrl(candidatePortal, { service: 'results', site: siteSlug });
  const volunteerPortalOrigin = /^https?:\/\//i.test(candidatePortal)
    ? (() => { try { return new URL(candidatePortal).origin; } catch { return ''; } })()
    : '';
  const volunteerPortalHref = `${volunteerPortalOrigin}/ngo/volunteer${siteSlug ? `?site=${encodeURIComponent(siteSlug)}` : ''}`;
  const volunteerLoginHref = `${volunteerPortalOrigin}/ngo/volunteer?mode=login${siteSlug ? `&site=${encodeURIComponent(siteSlug)}` : ''}`;
  const staffPortalHref = `${volunteerPortalOrigin}/ngo/staff${siteSlug ? `?site=${encodeURIComponent(siteSlug)}` : ''}`;

  interface NavSubTab {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    iconColor: string;
    page?: NgoPageId;
    href?: string;
    external?: boolean;
    scrollToId?: string;
    presetDonate?: string;
    highlight?: boolean;
  }

  interface NavMenuItem {
    id: string;
    label: string;
    page: NgoPageId;
    alignRight?: boolean;
    subTabs?: NavSubTab[];
  }

  const navMenuItems: NavMenuItem[] = [
    { id: 'home', label: language === 'hi' ? 'मुख्य पृष्ठ' : 'Home', page: 'home' },
    {
      id: 'about',
      label: language === 'hi' ? 'हमारे बारे में' : 'About Us',
      page: 'about',
      subTabs: [
        { label: 'Our Organisation', icon: Building2, iconColor: 'text-[#087A35]', page: 'about' },
        { label: 'Our Story', icon: BookOpen, iconColor: 'text-[#087A35]', page: 'our-story' },
        { label: 'Vision & Mission', icon: Target, iconColor: 'text-[#087A35]', page: 'vision-mission' },
        { label: "Director's Message", icon: User, iconColor: 'text-[#087A35]', page: 'director-message' },
        { label: 'Legal Status', icon: Gavel, iconColor: 'text-[#087A35]', page: 'legal-status' },
        { label: 'Board Members', icon: Users, iconColor: 'text-[#087A35]', page: 'board-members' },
      ],
    },
    {
      id: 'mission',
      label: language === 'hi' ? 'हमारा मिशन' : 'Our Mission',
      page: 'our-mission',
      subTabs: [
        { label: 'Education Mission', icon: GraduationCap, iconColor: 'text-[#087A35]', page: 'our-mission' },
        { label: 'Health Mission', icon: Heart, iconColor: 'text-[#E11D48]', page: 'health-mission' },
        { label: 'Women Empowerment', icon: Sparkles, iconColor: 'text-[#DB2777]', page: 'women-empowerment' },
        { label: 'Child Welfare', icon: Users, iconColor: 'text-[#EA580C]', page: 'child-welfare' },
        { label: 'Social Welfare', icon: Sprout, iconColor: 'text-[#16A34A]', page: 'social-welfare' },
        { label: 'Rural Development', icon: Home, iconColor: 'text-[#087A35]', page: 'rural-development' },
      ],
    },
    {
      id: 'programs',
      label: language === 'hi' ? 'कार्यक्रम' : 'Programs',
      page: 'projects',
      subTabs: [
        { label: 'Scholarship Program', icon: GraduationCap, iconColor: 'text-[#1D4ED8]', page: 'scholarship' },
        { label: 'Skill Development', icon: Wrench, iconColor: 'text-[#1E40AF]', page: 'skill-development' },
        { label: 'Health Camps', icon: Stethoscope, iconColor: 'text-[#DC2626]', page: 'health-camps' },
        { label: 'Food Support', icon: Utensils, iconColor: 'text-[#EA580C]', page: 'food-support' },
        { label: 'Community Outreach', icon: Users, iconColor: 'text-[#1D4ED8]', page: 'community-outreach' },
        { label: 'Emergency Relief', icon: AlertTriangle, iconColor: 'text-[#DC2626]', page: 'emergency-relief' },
      ],
    },
    {
      id: 'scholarships',
      label: language === 'hi' ? 'छात्रवृत्ति' : 'Scholarships',
      page: 'scholarship',
      subTabs: [
        { label: 'Apply for Scholarship', icon: ClipboardCheck, iconColor: 'text-[#087A35]', page: 'scholarship' },
        { label: 'Admit Card', icon: CreditCard, iconColor: 'text-[#087A35]', page: 'student-login' },
        { label: 'Results', icon: BarChart3, iconColor: 'text-[#087A35]', page: 'student-login' },
      ],
    },
    {
      id: 'involved',
      label: language === 'hi' ? 'जुड़ें' : 'Get Involved',
      page: 'volunteer',
      subTabs: [
        { label: 'Become a Member', icon: UserPlus, iconColor: 'text-[#087A35]', page: 'become-member' },
        { label: 'Member Login & Dashboard', icon: LogIn, iconColor: 'text-[#087A35]', page: 'member-portal' },
        { label: 'Verify Member ID', icon: Search, iconColor: 'text-[#087A35]', page: 'verify-member' },
        { label: 'Volunteer Registration', icon: Users, iconColor: 'text-[#087A35]', page: 'apply-volunteer' },
        { label: 'Volunteer Login & Dashboard', icon: HeartHandshake, iconColor: 'text-[#087A35]', page: 'volunteer-portal' },
        { label: 'Become a Partner', icon: HeartHandshake, iconColor: 'text-[#D97706]', page: 'become-partner' },
        { label: 'Donate Now', icon: Heart, iconColor: 'text-[#EA580C]', page: 'donate', highlight: true },
        { label: 'Internship', icon: Briefcase, iconColor: 'text-[#D97706]', page: 'internship' },
        { label: 'Recruitment', icon: Search, iconColor: 'text-[#D97706]', page: 'apply-job' },
        { label: 'Crowdfunding', icon: Sparkles, iconColor: 'text-[#087A35]', page: 'crowdfunding' },
      ],
    },
    {
      id: 'apply-hub',
      label: language === 'hi' ? 'अप्लाई हब' : 'Apply Hub',
      page: 'apply-hub',
      subTabs: [
        { label: 'All Forms & Live Charts', icon: BarChart3, iconColor: 'text-[#087A35]', page: 'apply-hub', highlight: true },
        { label: 'Free Form Utility Tools', icon: Wrench, iconColor: 'text-[#1D4ED8]', page: 'utility-tools' },
        { label: 'Scholarship Form', icon: GraduationCap, iconColor: 'text-[#087A35]', page: 'scholarship' },
        { label: 'Free Education Form', icon: Award, iconColor: 'text-[#1D4ED8]', page: 'free-education' },
        { label: 'Job & Recruitment Form', icon: Briefcase, iconColor: 'text-[#EA580C]', page: 'apply-job' },
        { label: 'Volunteer Registration', icon: Users, iconColor: 'text-[#7C3AED]', page: 'apply-volunteer' },
        { label: 'Become a Member', icon: UserPlus, iconColor: 'text-[#0369A1]', page: 'become-member' },
      ],
    },
    {
      id: 'resources',
      label: language === 'hi' ? 'संसाधन' : 'Resources',
      page: 'downloads',
      subTabs: [
        { label: 'Free Form Utility Tools', icon: Wrench, iconColor: 'text-[#087A35]', page: 'utility-tools', highlight: true },
        { label: 'All Forms & Charts Hub', icon: BarChart3, iconColor: 'text-[#087A35]', page: 'apply-hub' },
        { label: 'Downloads', icon: Download, iconColor: 'text-[#1E3A8A]', page: 'downloads' },
        { label: 'Notices', icon: Megaphone, iconColor: 'text-[#1E3A8A]', page: 'notices' },
      ],
    },
    {
      id: 'gallery',
      label: language === 'hi' ? 'गैलरी' : 'Gallery',
      page: 'gallery',
      alignRight: true,
      subTabs: [
        { label: 'Photo Gallery', icon: ImageIcon, iconColor: 'text-[#087A35]', page: 'gallery' },
        { label: 'Video Gallery', icon: Video, iconColor: 'text-[#16A34A]', page: 'gallery' },
        { label: 'Events Gallery', icon: Calendar, iconColor: 'text-[#087A35]', page: 'gallery' },
        { label: 'Success Stories', icon: Star, iconColor: 'text-[#16A34A]', page: 'impact' },
      ],
    },
    {
      id: 'contact',
      label: language === 'hi' ? 'संपर्क करें' : 'Contact Us',
      page: 'contact',
      alignRight: true,
      subTabs: [
        { label: 'Contact Details', icon: Phone, iconColor: 'text-[#EA580C]', page: 'contact' },
        { label: 'Office Location', icon: MapPin, iconColor: 'text-[#EA580C]', page: 'contact' },
        { label: 'Help Desk', icon: Headphones, iconColor: 'text-[#EA580C]', page: 'contact' },
        { label: 'Feedback', icon: MessageSquare, iconColor: 'text-[#EA580C]', page: 'contact' },
        { label: 'Support', icon: LifeBuoy, iconColor: 'text-[#EA580C]', page: 'contact' },
      ],
    },
  ];

  const navigatePage = (nextPage: NgoPageId, presetDonate?: string, scrollToId?: string) => {
    const resolvedPage: NgoPageId = VALID_NGO_PAGES.has(nextPage) ? nextPage : 'home';
    if (presetDonate !== undefined) {
      setInitialDonateAmount(presetDonate);
    }
    if (resolvedPage !== 'donate') {
      setDonateCampaign(null);
    }
    setRouteFallbackNotice(false);
    setSearchFeedback(null);
    setActivePage(resolvedPage);
    setMobileNavOpen(false);
    setLoginMenuOpen(false);
    setNotifMenuOpen(false);
    setApplyMenuOpen(false);
    setOpenNavDropdown(null);
    if (typeof window !== 'undefined' && !preview) {
      try {
        const url = new URL(window.location.href);
        if (resolvedPage === 'home') {
          url.searchParams.delete('page');
        } else {
          url.searchParams.set('page', resolvedPage);
        }
        if (resolvedPage !== 'verify-member') {
          url.searchParams.delete('verify-member');
        }
        if (resolvedPage !== 'donate') {
          url.searchParams.delete('verifyReceipt');
        }
        const nextUrl = `${url.pathname}${url.search}${url.hash}`;
        if (nextUrl !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
          window.history.pushState({ ngoPage: resolvedPage }, '', nextUrl);
        }
      } catch {
        // Ignore history API errors in restricted environments
      }
    }
    if (scrollToId) {
      setTimeout(() => {
        document.getElementById(scrollToId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const hero = cms?.hero;
  const customHeroImageSrc = hero?.imageId
    ? mediaUrl(hero.imageId)
    : data.media.banner
      ? mediaUrl(data.media.banner)
      : '';
  const heroImageSrc = customHeroImageSrc || '/assets/hero-education.jpg';
  const defaultHeroSlides = [
    '/assets/hero-education.jpg',
    '/assets/hero-scholarship.jpg',
    '/assets/hero-skill.jpg',
    '/assets/hero-women.jpg',
    '/assets/hero-health.jpg',
    '/assets/hero-environment.jpg',
  ];
  const heroSlides = customHeroImageSrc && !defaultHeroSlides.includes(customHeroImageSrc)
    ? [customHeroImageSrc, ...defaultHeroSlides]
    : defaultHeroSlides;

  const galleryPhotos = [
    { src: '/assets/gallery-books.jpg', caption: 'Free Books & Study Kit Distribution' },
    { src: '/assets/gallery-classroom.jpg', caption: 'Free Classroom Education' },
    { src: '/assets/gallery-plantation.jpg', caption: 'Tree Plantation & Cleanliness Drive' },
    { src: '/assets/gallery-skills.jpg', caption: 'Computer & Skill Development Lab' },
    { src: '/assets/gallery-women.jpg', caption: 'Women Empowerment & Tailoring Workshop' },
    { src: '/assets/gallery-health.jpg', caption: 'Free Health & Medical Camp' },
    ...data.media.gallery.map((id, idx) => ({ src: mediaUrl(id), caption: `${name} photo ${idx + 1}` })),
  ];

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (heroSlides.length <= 1 || heroPaused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveSlideIndex((i) => (i + 1) % heroSlides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [heroSlides.length, heroPaused, prefersReducedMotion]);
  const impactMetrics = Array.isArray(cms?.impactMetrics) ? cms.impactMetrics.filter((m) => m.value?.trim() && m.label?.trim()) : [];
  const projects = Array.isArray(cms?.projects) && cms.projects.length > 0
    ? cms.projects
    : (cms?.services ?? []).map((s, idx) => ({
      id: `svc-${idx}`,
      title: s.title,
      description: s.description,
      imageId: data.media.gallery[idx] ?? '',
      linkUrl: '',
    }));
  const staffMembers = Array.isArray(cms?.staffMembers) ? cms.staffMembers.filter((m) => m.name?.trim()) : [];
  const cmsTeam: HomepageTeamMember[] = staffMembers.map((m) => ({
    id: m.id,
    fullName: m.name.trim(),
    designation: m.role?.trim() || 'Member',
    photoUrl: m.imageId ? mediaUrl(m.imageId) : (m.photoUrl?.trim() || undefined),
    bio: m.bio?.trim() || undefined,
  }));

  // Active Team, Stories, and Latest Updates (Website Builder Team -> real DB feed -> Grow India leadership defaults)
  const resolvedDefaultTeam: HomepageTeamMember[] = DEFAULT_TEAM_MEMBERS.map((m) =>
    m.id === 't-5'
      ? { ...m, photoUrl: data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg' }
      : m,
  );
  const hasCustomFeedTeam = feedTeam.length > 0 && !feedTeam.every((m) => LEGACY_PLACEHOLDER_TEAM_NAMES.has(m.fullName));
  const displayTeam = cmsTeam.length > 0 ? cmsTeam : (hasCustomFeedTeam ? feedTeam : resolvedDefaultTeam);
  const presidentMember =
    displayTeam.find((m) => /president/i.test(m.designation) && !/vice/i.test(m.designation)) ||
    displayTeam[0];
  const displayStories = feedStories.length > 0 ? feedStories : DEFAULT_STORIES;
  const currentStory = displayStories[activeStoryIndex % displayStories.length] ?? DEFAULT_STORIES[0];
  const activeFormUpdates: HomepageUpdate[] = [
    ...data.examinations
      .filter((e) => e.status !== 'closed')
      .map((e) => ({
        id: `form-exam-${e.id}`,
        title: `${e.title} — Online Form Open`,
        category: e.section === 'recruitment' ? 'Job Form' : 'Scholarship / Exam Form',
        badgeText: 'APPLY',
        linkUrl: '',
        publishedDate: e.applicationCloses || e.examDate || new Date().toISOString().slice(0, 10),
      })),
    ...data.listings.map((l) => ({
      id: `form-listing-${l.id}`,
      title: `${l.title} — Registration Open`,
      category: l.type.replace(/_/g, ' '),
      badgeText: 'FORM',
      linkUrl: l.applyUrl || '',
      publishedDate: l.deadline || new Date().toISOString().slice(0, 10),
    })),
  ];
  const mergedWebsiteNotices: HomepageUpdate[] = data.notices.map((n, idx) => ({
    id: `site-notice-${n.id}`,
    title: n.title,
    category: /job|recruit|bharti|coordinator|vacanc/i.test(n.title)
      ? 'Recruitment'
      : /scholarship|shourya|pratibha|शौर्य|प्रतिभा|admit\s*card|exam/i.test(n.title)
        ? 'Scholarship'
        : 'Notice',
    summary: n.body || '',
    badgeText: idx === 0 ? 'New' : '',
    linkUrl: n.linkUrl,
    publishedDate: n.publishedAt || new Date().toISOString().slice(0, 10),
  }));
  const seenNoticeTitles = new Set<string>();
  const combinedLiveNotices: HomepageUpdate[] = [...mergedWebsiteNotices, ...feedUpdates]
    .filter((item) => {
      const key = item.title.trim().toLowerCase();
      if (!key || seenNoticeTitles.has(key)) return false;
      seenNoticeTitles.add(key);
      return true;
    })
    .sort((a, b) => String(b.publishedDate || '').localeCompare(String(a.publishedDate || '')));
  const baseNoticeUpdates: HomepageUpdate[] = combinedLiveNotices.length > 0
    ? combinedLiveNotices
    : DEFAULT_UPDATES;
  const displayUpdates: HomepageUpdate[] = [
    ...activeFormUpdates,
    ...baseNoticeUpdates,
  ].slice(0, 12);

  // Two Strict Form-Link Tables (Preserving ELTNOY Direct Apply & Volunteer Portal)
  const table1Title = cms?.formTables?.table1Title?.trim() || 'Active Application, Scholarship & Job Forms';
  type NgoTableRow = {
    id: string;
    name: string;
    category: string;
    deadline: string;
    url: string;
    actionLabel: string;
    directTarget?: DirectApplyTarget;
    page?: NgoPageId;
  };
  const portalControls = resolvePortalControls(cms);
  const appCounts = data.programApplicationCounts ?? { scholarship: 0, job: 0, freeEducation: 0 };
  const scholarshipLimit = evaluateFormLimitStatus(portalControls.limits.scholarship, appCounts.scholarship);
  const freeEduLimit = evaluateFormLimitStatus(portalControls.limits.freeEducation, appCounts.freeEducation);
  const jobLimit = evaluateFormLimitStatus(portalControls.limits.job, appCounts.job);
  const scholarshipOpen = portalControls.forms.scholarship !== false && scholarshipLimit.open;
  const freeEduOpen = portalControls.forms.freeEducation !== false && freeEduLimit.open;
  const jobOpen = portalControls.forms.job !== false && jobLimit.open;
  const isProgramOpen = (programType: 'job' | 'free_education' | 'scholarship') =>
    programType === 'job' ? jobOpen : programType === 'free_education' ? freeEduOpen : scholarshipOpen;

  const liveExamRows: NgoTableRow[] = data.examinations.map((exam) => {
    const isRecruitmentExam =
      exam.section === 'recruitment' ||
      /job|recruit|bharti|coordinator|vacanc/i.test(`${exam.title} ${exam.category}`);
    const isRowClosed = exam.status === 'closed' || (isRecruitmentExam ? !jobOpen : !scholarshipOpen);
    return {
      id: `exam-${exam.id}`,
      name: exam.title,
      category: `${exam.code} · ${exam.category}`,
      deadline: exam.applicationCloses ? dateText(exam.applicationCloses) : (exam.examDate ? dateText(exam.examDate) : 'Open'),
      url: isRecruitmentExam
        ? candidateUrl(candidatePortal, { service: 'job', site: siteSlug })
        : candidateUrl(candidatePortal, { exam: exam.code, site: siteSlug }),
      actionLabel: isRowClosed ? 'Closed' : 'Apply Now',
      directTarget: isRowClosed ? undefined : (
        isRecruitmentExam
          ? {
              kind: 'program',
              programType: 'job',
              title: exam.title,
              deadline: exam.applicationCloses ? dateText(exam.applicationCloses) : undefined,
            }
          : {
              kind: 'exam',
              examCode: exam.code,
              title: exam.title,
              category: exam.category,
              mode: exam.mode,
              deadline: exam.applicationCloses ? dateText(exam.applicationCloses) : undefined,
              feeRupees: exam.feeRupees,
              feePaise: exam.feeRupees * 100,
              upiId: paymentGateway.upiId,
              upiPayeeName: paymentGateway.upiPayeeName,
            }
      ),
    };
  });
  const liveListingRows: NgoTableRow[] = data.listings.map((l) => {
    const isJobListing =
      l.type === 'teacher_recruitment' ||
      /job|recruit|bharti|coordinator|vacanc/i.test(`${l.title} ${l.type}`);
    const programType: 'job' | 'scholarship' = isJobListing ? 'job' : 'scholarship';
    const isRowOpen = isProgramOpen(programType);
    return {
      id: `listing-${l.id}`,
      name: l.title,
      category: l.type.replace(/_/g, ' '),
      deadline: l.deadline ? dateText(l.deadline) : 'Open',
      url: l.applyUrl || candidateUrl(candidatePortal, { site: siteSlug }),
      actionLabel: isRowOpen ? 'Apply Now' : 'Closed',
      directTarget: l.applyUrl || !isRowOpen ? undefined : {
        kind: 'program',
        programType,
        title: l.title,
        formId: l.id,
        deadline: l.deadline ? dateText(l.deadline) : undefined,
      },
    };
  });
  const customTable1Rows: NgoTableRow[] = (cms?.formTables?.table1Rows ?? []).map((r) => {
    const programType: 'job' | 'free_education' | 'scholarship' = /job|recruit|bharti|coordinator|vacanc/i.test(`${r.name} ${r.category}`)
      ? 'job'
      : /free\s*edu/i.test(`${r.name} ${r.category}`)
        ? 'free_education'
        : 'scholarship';
    const isRowOpen = isProgramOpen(programType);
    return {
      id: r.id,
      name: r.name,
      category: r.category || 'Application Form',
      deadline: r.deadline || 'Open',
      url: r.url || candidateUrl(candidatePortal, { site: siteSlug }),
      actionLabel: isRowOpen ? 'Apply Now' : 'Closed',
      directTarget: r.url || !isRowOpen ? undefined : {
        kind: 'program',
        programType,
        title: r.name,
        deadline: r.deadline || undefined,
      },
    };
  });
  const liveETestRows: NgoTableRow[] = liveETests.map((et) => ({
    id: `etest-${et.id}`,
    name: et.title,
    category: `${et.examCode} · ${et.category || 'Online E-Test'}${et.questionCount ? ` (${et.questionCount} Qs)` : ''}`,
    deadline: et.durationMinutes ? `${et.durationMinutes} min · Live` : 'Live Now',
    url: `/ngo/etest?site=${encodeURIComponent(siteSlug || '')}&exam=${encodeURIComponent(et.examCode)}`,
    actionLabel: 'Start E-Test',
  }));
  const table1Rows: NgoTableRow[] = [...liveExamRows, ...liveETestRows, ...liveListingRows, ...customTable1Rows];
  const formatLimitMeta = (isOpen: boolean, ev: ReturnType<typeof evaluateFormLimitStatus>) => {
    if (!isOpen) return ev.badgeLabel || 'Closed';
    if (ev.badgeLabel) return ev.badgeLabel;
    return 'Active';
  };
  const table2Title = cms?.formTables?.table2Title?.trim() || 'Student Services, Admit Card, Results & Volunteer Portal';
  const builtInTable2: NgoTableRow[] = [
    {
      id: 't2-sch',
      name: 'Apply for Scholarship',
      category: scholarshipLimit.badgeLabel ? `Scholarship · ${scholarshipLimit.badgeLabel}` : 'Scholarship',
      deadline: formatLimitMeta(scholarshipOpen, scholarshipLimit),
      url: applyScholarshipHref,
      actionLabel: scholarshipOpen ? 'Apply Now' : (scholarshipLimit.limitReached ? 'Full' : 'Closed'),
      page: scholarshipOpen ? undefined : 'scholarship',
      directTarget: scholarshipOpen ? { kind: 'program', programType: 'scholarship', title: 'Scholarship Programme Application', deadline: scholarshipLimit.deadline ?? undefined } : undefined,
    },
    {
      id: 't2-edu',
      name: 'Free Education Programme',
      category: freeEduLimit.badgeLabel ? `Free Education · ${freeEduLimit.badgeLabel}` : 'Free Education',
      deadline: formatLimitMeta(freeEduOpen, freeEduLimit),
      url: applyFreeEducationHref,
      actionLabel: freeEduOpen ? 'Apply Now' : (freeEduLimit.limitReached ? 'Full' : 'Closed'),
      page: freeEduOpen ? undefined : 'free-education',
      directTarget: freeEduOpen ? { kind: 'program', programType: 'free_education', title: 'Free Education Programme Application', deadline: freeEduLimit.deadline ?? undefined } : undefined,
    },
    {
      id: 't2-job',
      name: 'Apply for Job / Recruitment',
      category: jobLimit.badgeLabel ? `Recruitment · ${jobLimit.badgeLabel}` : 'Recruitment',
      deadline: formatLimitMeta(jobOpen, jobLimit),
      url: applyJobHref,
      actionLabel: jobOpen ? 'Apply Now' : (jobLimit.limitReached ? 'Full' : 'Closed'),
      page: jobOpen ? undefined : 'apply-job',
      directTarget: jobOpen ? { kind: 'program', programType: 'job', title: 'Job & Recruitment Application', deadline: jobLimit.deadline ?? undefined } : undefined,
    },
    { id: 't2-mem', name: 'Become a Member (Online Registration)', category: 'Membership', deadline: portalControls.forms.membership ? 'Active' : 'Closed', url: becomeMemberHref, actionLabel: portalControls.forms.membership ? 'Register Now' : 'Closed', page: 'become-member' },
    { id: 't2-vol', name: 'Volunteer Registration & Login Portal', category: 'Volunteer', deadline: portalControls.forms.volunteer ? 'Active' : 'Closed', url: volunteerPortalHref, actionLabel: portalControls.forms.volunteer ? 'Volunteer Portal' : 'Closed', page: 'apply-volunteer' },
    { id: 't2-adm', name: 'Download Admit Card / Hall Ticket', category: 'Examination', deadline: 'Active', url: admitCardHref, actionLabel: 'Admit Card', page: 'student-login' },
    { id: 't2-res', name: 'Check Examination / Scholarship Result', category: 'Results', deadline: 'Active', url: checkResultHref, actionLabel: 'Check Result', page: 'student-login' },
  ];
  const importantLinkRows: NgoTableRow[] = (data.site.importantLinks ?? []).map((l, idx) => ({
    id: `imp-${idx}`,
    name: l.label,
    category: 'Official Link',
    deadline: 'Active',
    url: l.url,
    actionLabel: 'Open Link',
  }));
  const customTable2Rows: NgoTableRow[] = (cms?.formTables?.table2Rows ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category || 'Portal Link',
    deadline: r.deadline || 'Active',
    url: r.url || candidateUrl(candidatePortal, { site: siteSlug }),
    actionLabel: 'Open Link',
  }));
  const table2Rows: NgoTableRow[] = [...builtInTable2, ...importantLinkRows, ...customTable2Rows];

  type NgoNotificationItem = {
    id: string;
    title: string;
    subtitle: string;
    kind: 'form' | 'notice';
    badgeText: string;
    badgeTone: 'emerald' | 'amber' | 'sky' | 'rose';
    dateLabel: string;
    publishedDate: string;
    actionLabel: string;
    directTarget?: DirectApplyTarget;
    page?: NgoPageId;
    href?: string;
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const formNotificationItems: NgoNotificationItem[] = [
    ...liveExamRows
      .filter((r) => r.actionLabel !== 'Closed')
      .map((r): NgoNotificationItem => ({
        id: `notif-${r.id}`,
        title: r.name,
        subtitle: r.category,
        kind: 'form',
        badgeText: /recruit|job|bharti|coordinator|vacanc/i.test(`${r.name} ${r.category}`) ? 'JOB FORM' : 'NEW FORM',
        badgeTone: /recruit|job|bharti|coordinator|vacanc/i.test(`${r.name} ${r.category}`) ? 'sky' : 'emerald',
        dateLabel: r.deadline !== 'Open' ? `Last Date: ${r.deadline}` : 'Online Form Open',
        publishedDate: todayIso,
        actionLabel: r.actionLabel,
        directTarget: r.directTarget,
        href: r.url,
      })),
    ...liveETestRows.map((r): NgoNotificationItem => ({
      id: `notif-${r.id}`,
      title: r.name,
      subtitle: r.category,
      kind: 'form',
      badgeText: 'E-TEST LIVE',
      badgeTone: 'amber',
      dateLabel: r.deadline,
      publishedDate: todayIso,
      actionLabel: r.actionLabel,
      href: r.url,
    })),
    ...liveListingRows.map((r): NgoNotificationItem => ({
      id: `notif-${r.id}`,
      title: r.name,
      subtitle: r.category,
      kind: 'form',
      badgeText: 'APPLY OPEN',
      badgeTone: 'emerald',
      dateLabel: r.deadline !== 'Open' ? `Last Date: ${r.deadline}` : 'Registration Open',
      publishedDate: todayIso,
      actionLabel: r.actionLabel,
      directTarget: r.directTarget,
      href: r.url,
    })),
    ...customTable1Rows.map((r): NgoNotificationItem => ({
      id: `notif-cms-${r.id}`,
      title: r.name,
      subtitle: r.category,
      kind: 'form',
      badgeText: 'FORM OPEN',
      badgeTone: 'emerald',
      dateLabel: r.deadline !== 'Open' ? `Last Date: ${r.deadline}` : 'Active Form',
      publishedDate: todayIso,
      actionLabel: r.actionLabel,
      directTarget: r.directTarget,
      href: r.url,
    })),
    ...builtInTable2
      .filter((r) => ['t2-sch', 't2-job', 't2-edu', 't2-mem', 't2-vol'].includes(r.id) && r.actionLabel !== 'Closed' && r.actionLabel !== 'Full')
      .map((r): NgoNotificationItem => ({
        id: `notif-${r.id}`,
        title: r.name,
        subtitle: r.category,
        kind: 'form',
        badgeText: r.id === 't2-job' ? 'RECRUITMENT' : r.id === 't2-sch' ? 'SCHOLARSHIP' : 'OPEN FORM',
        badgeTone: r.id === 't2-job' ? 'sky' : 'emerald',
        dateLabel: r.deadline,
        publishedDate: todayIso,
        actionLabel: r.actionLabel,
        directTarget: r.directTarget,
        page: r.page,
        href: r.url,
      })),
  ];

  const noticeNotificationItems: NgoNotificationItem[] = baseNoticeUpdates.map((item): NgoNotificationItem => {
    const text = `${item.title} ${item.category || ''}`;
    const isScholarshipNotice = /scholarship|shourya|pratibha|शौर्य|प्रतिभा|admit\s*card/i.test(text);
    const isJobNotice = !isScholarshipNotice && /job|vacancy|recruit|bharti|coordinator/i.test(text);
    const targetPage: NgoPageId = isScholarshipNotice ? 'scholarship' : isJobNotice ? 'apply-job' : 'notices';
    return {
      id: `notif-notice-${item.id}`,
      title: item.title,
      subtitle: item.category || 'Official Notice',
      kind: 'notice',
      badgeText: item.badgeText || 'NOTICE',
      badgeTone: isScholarshipNotice ? 'emerald' : isJobNotice ? 'sky' : 'rose',
      dateLabel: item.publishedDate ? dateText(item.publishedDate) : 'Latest Update',
      publishedDate: item.publishedDate || todayIso,
      actionLabel: isScholarshipNotice ? 'View PDF' : 'View',
      page: targetPage,
      href: item.linkUrl && /^https?:\/\//i.test(item.linkUrl) ? item.linkUrl : undefined,
    };
  });

  const allNotificationBoxItems: NgoNotificationItem[] = [
    ...formNotificationItems,
    ...noticeNotificationItems,
  ];

  const filteredNotificationBoxItems = notifFilter === 'forms'
    ? formNotificationItems
    : notifFilter === 'notices'
      ? noticeNotificationItems
      : allNotificationBoxItems;

  const handleNotificationItemClick = (item: NgoNotificationItem) => {
    setNotifMenuOpen(false);
    if (item.directTarget) {
      setDirectApplyTarget(item.directTarget);
      return;
    }
    if (item.href && (/^https?:\/\//i.test(item.href) || item.href.startsWith('/ngo/etest'))) {
      window.open(item.href, '_blank', 'noopener,noreferrer');
      return;
    }
    if (item.page) {
      navigatePage(item.page);
      return;
    }
    navigatePage(item.kind === 'form' ? 'apply-hub' : 'notices');
  };

  const scrollTeam = (dir: -1 | 1) => {
    teamRailRef.current?.scrollBy({ left: dir * 280, behavior: 'smooth' });
  };



  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchFeedback(t('header.noSearchResults'));
      return;
    }
    const mapped = mapHrefToPage(trimmed, trimmed);
    if (mapped) {
      setSearchFeedback(null);
      navigatePage(mapped);
      setSearchOpen(false);
      setSearchQuery('');
    } else {
      setSearchFeedback(t('header.noSearchResults'));
    }
  };

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      else if (e.key === 'ArrowRight') setLightboxIndex((i) => (i === null ? null : (i + 1) % galleryPhotos.length));
      else if (e.key === 'ArrowLeft') setLightboxIndex((i) => (i === null ? null : (i - 1 + galleryPhotos.length) % galleryPhotos.length));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, galleryPhotos.length]);

  useEffect(() => {
    if (!selectedTeamMember && !storyModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedTeamMember) setSelectedTeamMember(null);
        if (storyModal) setStoryModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedTeamMember, storyModal]);

  const whatsappHref = `https://wa.me/${whatsappRaw.length === 10 ? `91${whatsappRaw}` : whatsappRaw || '919424487905'}`;

  return (
    <NgoLangContext.Provider value={language}>
    <div id="ngo-top" style={themeVars} className="min-h-screen bg-[#F5F9F6] text-[#102B55] antialiased">
      {preview && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-amber-950">
          Live Preview (GROW INDIA NGO Portal · ET-002) —{' '}
          {brandingRemoved
            ? 'Custom Branding active (ELTNOY branding removed).'
            : 'Default ELTNOY Technology branding active.'}
        </div>
      )}
      {activeLiveMeet && activePage !== 'live-meet' && (
        <div className="bg-gradient-to-r from-[#B91C1C] via-[#DC2626] to-[#991B1B] px-4 py-2 text-white shadow-sm">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                LIVE NOW
              </span>
              <span>{activeLiveMeet.title}</span>
              {typeof activeLiveMeet.attendeeCount === 'number' && activeLiveMeet.attendeeCount > 0 && (
                <span className="hidden text-rose-100 sm:inline">· {activeLiveMeet.attendeeCount} joined</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && activeLiveMeet?.roomCode) {
                  try {
                    const url = new URL(window.location.href);
                    url.searchParams.set('room', activeLiveMeet.roomCode);
                    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
                  } catch {
                    // ignore
                  }
                }
                navigatePage('live-meet');
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-[11px] font-black text-[#B91C1C] shadow-xs hover:bg-rose-50"
            >
              Join Live Meet →
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          SECTION 1: TOP GOVERNMENT REGISTRATION BAR
          ===================================================================== */}
      <div className="bg-[#0B2545] px-4 py-2 text-[11px] text-white/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span className="text-white">A Registered Non-Profit Organization</span>
            </span>
            <span className="hidden text-white/35 sm:inline">|</span>
            <span className="font-mono text-white/90">Reg. No. : {regNo}</span>
            <span className="hidden text-white/35 md:inline">|</span>
            <span className="hidden md:inline">12A &amp; 80G (Approved)</span>
            <span className="hidden text-white/35 lg:inline">|</span>
            <span className="hidden lg:inline">MSME Registered</span>
            <span className="hidden text-white/35 xl:inline">|</span>
            <span className="hidden xl:inline">NITI Aayog (NGO Darpan)</span>
          </div>

          <div className="flex items-center gap-2">
            {!brandingRemoved && (
              <span className="hidden text-[10px] text-white/70 2xl:inline">Powered by {companyName}</span>
            )}
            <select
              aria-label="Language selector"
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
              className="rounded-full border border-white/25 bg-[#102B55] px-2.5 py-0.5 text-[11px] font-bold text-white outline-hidden"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
            </select>
          </div>
        </div>
      </div>

      {/* =====================================================================
          SECTION 2: MAIN HEADER — BRAND + RESPECTIVE LOGOS + MARQUEE & ACTIONS
          ===================================================================== */}
      <header className="sticky top-0 z-40 border-b border-emerald-100 bg-white shadow-xs">
        {/* Row A: Organization Logo (left) + Trust Emblems with Respective Logos & ELTNOY (right) */}
        <div className="relative z-30 mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          {/* Organization Logo & Brand */}
          <button type="button" onClick={() => navigatePage('home')} className="flex min-w-0 items-center gap-3 text-left">
            <img
              src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
              alt={`${name} logo`}
              onError={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                if (!img.src.endsWith('/assets/grow-india-logo.svg')) {
                  img.src = '/assets/grow-india-logo.svg';
                }
              }}
              className="h-13 w-13 shrink-0 rounded-xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
            />
            <div className="min-w-0">
              <p className="truncate text-lg font-black leading-tight tracking-tight text-[#087A35] sm:text-2xl">{title}</p>
              <p className="truncate text-[10px] font-extrabold uppercase tracking-wider text-[#102B55] sm:text-[11px]">
                EDUCATION AND SOCIAL WELFARE FOUNDATION
              </p>
              <p className="truncate text-[10px] font-bold text-[#087A35]">{tagline}</p>
            </div>
          </button>

          {/* Government of India / NITI Aayog / MSME / NITI DARPAN / ELTNOY Trust Emblems with Logos above names */}
          <div className="hidden items-center divide-x divide-slate-200 rounded-2xl border border-slate-200/80 bg-[#F8FBF9] px-2 py-1.5 shadow-2xs lg:flex">
            {/* Government of India */}
            <div className="flex flex-col items-center px-3 text-center">
              <svg viewBox="0 0 36 36" className="h-7 w-7" aria-hidden="true">
                <circle cx="18" cy="18" r="16" fill="#F1F5F9" stroke="#102B55" strokeWidth="1.5" />
                <path d="M18 7c-2.5 0-4.2 1.8-4.2 4.2 0 1.4.6 2.6 1.5 3.4l-.8 5.4h7l-.8-5.4c.9-.8 1.5-2 1.5-3.4C22.2 8.8 20.5 7 18 7z" fill="#102B55" />
                <rect x="12" y="21" width="12" height="2.2" rx="1" fill="#FF8A00" />
                <circle cx="18" cy="26.5" r="2.4" fill="none" stroke="#087A35" strokeWidth="1.4" />
              </svg>
              <p className="mt-1 whitespace-nowrap text-[9px] font-bold text-slate-700">Government of India</p>
            </div>

            {/* NITI Aayog */}
            <div className="flex flex-col items-center px-3 text-center">
              <svg viewBox="0 0 36 36" className="h-7 w-7" aria-hidden="true">
                <circle cx="18" cy="18" r="16" fill="#FFFBEB" stroke="#D97706" strokeWidth="1.5" />
                <circle cx="18" cy="14" r="5" fill="none" stroke="#D97706" strokeWidth="1.8" />
                <circle cx="18" cy="14" r="1.8" fill="#B45309" />
                <path d="M10 24c2.4-2.8 5.1-4 8-4s5.6 1.2 8 4" fill="none" stroke="#087A35" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <p className="mt-1 whitespace-nowrap text-[9px] font-bold text-slate-700">NITI Aayog</p>
            </div>

            {/* Ministry of MSME */}
            <div className="flex flex-col items-center px-3 text-center">
              <svg viewBox="0 0 42 36" className="h-7 w-9" aria-hidden="true">
                <rect x="2" y="5" width="38" height="26" rx="6" fill="#EEF2FF" stroke="#1E3A8A" strokeWidth="1.5" />
                <text x="21" y="19" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#1E3A8A" fontFamily="sans-serif">MSME</text>
                <rect x="8" y="23" width="26" height="2.5" rx="1.2" fill="#FF8A00" />
              </svg>
              <p className="mt-1 whitespace-nowrap text-[9px] font-bold text-slate-700">Ministry of MSME</p>
            </div>

            {/* NITI DARPAN */}
            <div className="flex flex-col items-center px-3 text-center">
              <svg viewBox="0 0 36 36" className="h-7 w-7" aria-hidden="true">
                <circle cx="18" cy="18" r="15.5" fill="#EA580C" />
                <circle cx="18" cy="18" r="12.5" fill="none" stroke="#FFEDD5" strokeWidth="1.2" />
                <text x="18" y="23" textAnchor="middle" fontSize="14" fontWeight="900" fill="#FFFFFF" fontFamily="sans-serif">N</text>
              </svg>
              <p className="mt-1 whitespace-nowrap text-[9px] font-bold text-slate-700">NITI DARPAN</p>
            </div>

            {!brandingRemoved && (
              <div className="flex flex-col items-center px-3 text-center">
                <img src="/assets/eltnoy-logo.png" alt="ELTNOY logo" className="h-7 w-auto max-w-[64px] object-contain" />
                <p className="mt-1 whitespace-nowrap text-[9px] font-extrabold text-[#102B55]">ELTNOY</p>
              </div>
            )}
          </div>
        </div>

        {/* Row B: Latest Updates Right-to-Left Linkable Marquee (left) + Register/Login/Donate Buttons (right) */}
        <div className="relative z-30 border-t border-emerald-100/80 bg-[#F7FBF8]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 md:flex-nowrap">
            {/* Left: Latest Updates Vector Badge + Right-to-Left Linkable Marquee */}
            <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden rounded-xl border border-emerald-200/80 bg-white py-1 pl-1.5 pr-3 shadow-2xs">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#087A35] to-[#16A34A] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-2xs">
                <Megaphone className="h-3.5 w-3.5 text-amber-300" />
                <span>{language === 'hi' ? 'ताज़ा अपडेट' : 'Latest Updates'}</span>
              </span>
              <div className="min-w-0 flex-1 overflow-hidden pl-2 [mask-image:linear-gradient(to_right,transparent_0%,black_3%,black_97%,transparent_100%)]">
                <div className="portal-news-track flex w-max items-center gap-6 pr-6 whitespace-nowrap">
                  {[...allNotificationBoxItems, ...allNotificationBoxItems].map((item, idx) => (
                    <button
                      key={`${item.id}-hz-${idx}`}
                      type="button"
                      onClick={() => handleNotificationItemClick(item)}
                      className="inline-flex items-center hover:underline"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#102B55] transition hover:text-[#087A35]">
                        <span className={`h-1.5 w-1.5 rounded-full ${item.kind === 'form' ? 'bg-[#087A35]' : 'bg-[#FF8A00]'}`} />
                        <span>{item.title}</span>
                        {item.badgeText && (
                          <span className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase text-white ${item.kind === 'form' ? 'bg-[#087A35]' : 'bg-[#EF4444]'}`}>
                            {item.badgeText}
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Action Buttons: Notification Bell + Live Meet + Member Login + Donate Now */}
            <div className="flex w-full flex-wrap items-center justify-end gap-1.5 sm:ml-auto sm:w-auto sm:shrink-0 sm:flex-nowrap sm:gap-2">
              <div className="relative z-[60]" ref={notifMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setOpenNavDropdown(null);
                    setLoginMenuOpen(false);
                    setNotifMenuOpen((v) => !v);
                  }}
                  aria-expanded={notifMenuOpen}
                  aria-haspopup="dialog"
                  aria-label="Forms Notification Box"
                  className="relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-[#102B55] shadow-xs transition hover:border-[#087A35] hover:bg-emerald-100"
                >
                  <Bell className="h-3.5 w-3.5 text-[#087A35]" />
                  <span className="hidden sm:inline">{language === 'hi' ? 'फॉर्म अलर्ट' : 'Forms'}</span>
                  <span className="inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-black text-white">
                    {formNotificationItems.length}
                  </span>
                </button>
                {notifMenuOpen && (
                  <div
                    role="dialog"
                    aria-label="Live Forms & Notifications"
                    className="absolute right-0 top-full z-[70] mt-2 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-emerald-200 bg-white text-[#102B55] shadow-2xl sm:w-96"
                  >
                    <div className="flex items-center justify-between border-b border-emerald-100 bg-gradient-to-r from-[#102B55] to-[#087A35] px-4 py-3 text-white">
                      <div className="flex items-center gap-2">
                        <Bell className="h-4 w-4 text-amber-300" />
                        <span className="text-xs font-black tracking-wide">Notification Box — Live Forms</span>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-extrabold">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-300 animate-pulse" />
                        {formNotificationItems.length} Open
                      </span>
                    </div>
                    <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                      {allNotificationBoxItems.slice(0, 10).map((item) => (
                        <button
                          key={`hdr-${item.id}`}
                          type="button"
                          onClick={() => handleNotificationItemClick(item)}
                          className="group flex w-full items-start justify-between gap-2.5 px-4 py-2.5 text-left transition hover:bg-[#F5F9F6]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase text-white ${item.badgeTone === 'sky' ? 'bg-[#0284C7]' : item.badgeTone === 'amber' ? 'bg-[#D97706]' : item.badgeTone === 'rose' ? 'bg-[#EF4444]' : 'bg-[#087A35]'}`}>
                                {item.badgeText}
                              </span>
                              <span className="text-[10px] font-semibold text-slate-500">{item.dateLabel}</span>
                            </div>
                            <p className="mt-1 text-xs font-extrabold leading-snug text-[#102B55] group-hover:text-[#087A35]">
                              {item.title}
                            </p>
                            <p className="text-[10px] font-medium text-slate-500">{item.subtitle}</p>
                          </div>
                          <span className="mt-1 shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold text-[#087A35] transition group-hover:bg-[#087A35] group-hover:text-white">
                            {item.actionLabel}
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 bg-[#F5F9F6] px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setNotifMenuOpen(false);
                          navigatePage('notices');
                        }}
                        className="text-[11px] font-bold text-slate-600 hover:text-[#102B55] hover:underline"
                      >
                        All Notices
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifMenuOpen(false);
                          navigatePage('apply-hub');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#087A35] hover:underline"
                      >
                        View All Forms <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => navigatePage('live-meet')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#DC2626] to-[#EA580C] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105"
              >
                <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                <Video className="h-3.5 w-3.5" /> {language === 'hi' ? 'लाइव मीट' : 'Live Meet'}
              </button>

              <div className="relative z-[60]" ref={loginMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setOpenNavDropdown(null);
                    setLoginMenuOpen((v) => !v);
                  }}
                  aria-expanded={loginMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#087A35] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#06622A]"
                >
                  <LogIn className="h-3.5 w-3.5" /> {language === 'hi' ? 'सदस्य लॉगिन' : 'Member Login'} <ChevronDown className={`h-3.5 w-3.5 transition ${loginMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                {loginMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-[70] mt-2 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-emerald-100 bg-white py-1.5 text-[#102B55] shadow-2xl"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setLoginMenuOpen(false);
                        navigatePage('member-portal');
                      }}
                      className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition hover:bg-[#F5F9F6]"
                    >
                      <Award className="mt-0.5 h-4 w-4 shrink-0 text-[#087A35]" />
                      <span>
                        <span className="block text-xs font-extrabold">NGO Member Login</span>
                        <span className="block text-[11px] text-slate-500">Certificate, ID card, profile &amp; password</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setLoginMenuOpen(false);
                        navigatePage('student-login');
                      }}
                      className="flex w-full items-start gap-2.5 border-t border-slate-100 px-4 py-2.5 text-left transition hover:bg-[#F5F9F6]"
                    >
                      <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-[#087A35]" />
                      <span>
                        <span className="block text-xs font-extrabold">Student / Candidate Login</span>
                        <span className="block text-[11px] text-slate-500">Dashboard, admit cards &amp; results</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setLoginMenuOpen(false);
                        setDirectApplyTarget({ kind: 'otr', title: `${name} — Student One Time Registration (OTR)` });
                      }}
                      className="flex w-full items-start gap-2.5 border-t border-slate-100 px-4 py-2.5 text-left transition hover:bg-[#F5F9F6]"
                    >
                      <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-[#FF8A00]" />
                      <span>
                        <span className="block text-xs font-extrabold">New Registration (OTR)</span>
                        <span className="block text-[11px] text-slate-500">One-time registration for all forms</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setLoginMenuOpen(false);
                        navigatePage('volunteer-portal');
                      }}
                      className="flex w-full items-start gap-2.5 border-t border-slate-100 px-4 py-2.5 text-left transition hover:bg-emerald-50/70"
                    >
                      <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-[#087A35]" />
                      <span>
                        <span className="block text-xs font-extrabold">Volunteer Login &amp; Dashboard</span>
                        <span className="block text-[11px] text-slate-500">ID card, tasks, hours &amp; certificates</span>
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <div
                className="relative z-[60] hidden sm:block"
                ref={applyMenuRef}
                onMouseEnter={() => {
                  setLoginMenuOpen(false);
                  setOpenNavDropdown(null);
                  setApplyMenuOpen(true);
                }}
                onMouseLeave={() => setApplyMenuOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => {
                    setLoginMenuOpen(false);
                    setOpenNavDropdown(null);
                    setApplyMenuOpen((v) => !v);
                  }}
                  aria-expanded={applyMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105"
                >
                  <BarChart3 className="h-3.5 w-3.5 text-amber-300" /> {language === 'hi' ? 'अप्लाई हब' : 'Apply Hub'} <ChevronDown className={`h-3.5 w-3.5 transition ${applyMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                {applyMenuOpen && (
                  <div className="absolute right-0 top-full z-[70] pt-2">
                    <div
                      role="menu"
                      className="w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-emerald-100 bg-white py-1.5 text-[#102B55] shadow-2xl"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setApplyMenuOpen(false);
                          navigatePage('apply-hub');
                        }}
                        className="flex w-full items-start gap-2.5 bg-emerald-50/70 px-4 py-2.5 text-left transition hover:bg-emerald-100/70"
                      >
                        <BarChart3 className="mt-0.5 h-4 w-4 shrink-0 text-[#087A35]" />
                        <span>
                          <span className="block text-xs font-extrabold text-[#087A35]">All Forms &amp; Live Charts Hub</span>
                          <span className="block text-[11px] text-slate-600">All NGO forms &amp; live stats in one place</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setApplyMenuOpen(false);
                          navigatePage('scholarship');
                        }}
                        className="flex w-full items-start gap-2.5 border-t border-slate-100 px-4 py-2.5 text-left transition hover:bg-[#F5F9F6]"
                      >
                        <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-[#087A35]" />
                        <span>
                          <span className="block text-xs font-extrabold">Scholarship &amp; Live Exams</span>
                          <span className="block text-[11px] text-slate-500">SHORYA2026 &amp; scholarship applications</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setApplyMenuOpen(false);
                          navigatePage('free-education');
                        }}
                        className="flex w-full items-start gap-2.5 border-t border-slate-100 px-4 py-2.5 text-left transition hover:bg-[#F5F9F6]"
                      >
                        <Award className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                        <span>
                          <span className="block text-xs font-extrabold">Free Education &amp; Skill Form</span>
                          <span className="block text-[11px] text-slate-500">Free coaching &amp; skill development</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setApplyMenuOpen(false);
                          navigatePage('apply-job');
                        }}
                        className="flex w-full items-start gap-2.5 border-t border-slate-100 px-4 py-2.5 text-left transition hover:bg-[#F5F9F6]"
                      >
                        <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                        <span>
                          <span className="block text-xs font-extrabold">Job &amp; Recruitment Form</span>
                          <span className="block text-[11px] text-slate-500">Active vacancies &amp; career portal</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setApplyMenuOpen(false);
                          navigatePage('apply-volunteer');
                        }}
                        className="flex w-full items-start gap-2.5 border-t border-slate-100 px-4 py-2.5 text-left transition hover:bg-[#F5F9F6]"
                      >
                        <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#7C3AED]" />
                        <span>
                          <span className="block text-xs font-extrabold">Volunteer &amp; Member Registration</span>
                          <span className="block text-[11px] text-slate-500">Join as volunteer or official member</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setApplyMenuOpen(false);
                          navigatePage('utility-tools');
                        }}
                        className="flex w-full items-start gap-2.5 border-t border-slate-100 bg-amber-50/50 px-4 py-2.5 text-left transition hover:bg-amber-100/60"
                      >
                        <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                        <span>
                          <span className="block text-xs font-extrabold text-[#B45309]">Free Form Utility Tools</span>
                          <span className="block text-[11px] text-slate-600">Photo/Signature resizer, PDF, Age &amp; CGPA</span>
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => navigatePage('apply-hub')}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl bg-[#087A35] px-2.5 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-[#06632B] sm:hidden"
              >
                <ClipboardCheck className="h-3.5 w-3.5" /> {t('header.applyHub')}
              </button>

              <button
                type="button"
                onClick={() => navigatePage('donate')}
                className="hidden items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-[#FF8A00] bg-[#FFF7ED] px-3 py-1.5 text-xs font-extrabold text-[#C2410C] transition hover:bg-[#FF8A00] hover:text-white sm:inline-flex"
              >
                <Heart className="h-3.5 w-3.5" /> {t('header.donateNow')}
              </button>

              <button
                type="button"
                onClick={() => setMobileNavOpen((v) => !v)}
                aria-label="Toggle menu"
                className="inline-flex rounded-xl border border-emerald-200 bg-[#F5F9F6] p-2 text-[#087A35] xl:hidden"
              >
                {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* ===================================================================
            SECTION 3: HORIZONTAL FOREST-GREEN NAVIGATION MENU WITH SUB-TABS
            =================================================================== */}
        <div className="relative z-10 bg-gradient-to-r from-[#087A35] via-[#0B8A3D] to-[#087A35] text-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-1.5">
            <nav ref={navBarRef} aria-label="Primary navigation" className="hidden items-center gap-1 xl:flex">
              {navMenuItems.map((item) => {
                const isActive = activePage === item.page || (item.id === 'about' && (activePage === 'our-story' || activePage === 'vision-mission' || activePage === 'director-message' || activePage === 'legal-status' || activePage === 'board-members')) || (item.id === 'mission' && (activePage === 'health-mission' || activePage === 'women-empowerment' || activePage === 'child-welfare' || activePage === 'social-welfare' || activePage === 'rural-development')) || (item.id === 'programs' && (activePage === 'skill-development' || activePage === 'health-camps' || activePage === 'food-support' || activePage === 'community-outreach' || activePage === 'emergency-relief')) || (item.id === 'involved' && (activePage === 'become-member' || activePage === 'member-portal' || activePage === 'verify-member' || activePage === 'become-partner' || activePage === 'apply-partnership' || activePage === 'institutional-collaboration' || activePage === 'volunteer' || activePage === 'apply-volunteer' || activePage === 'internship' || activePage === 'apply-job' || activePage === 'crowdfunding' || activePage === 'donate')) || (item.id === 'resources' && (activePage === 'downloads' || activePage === 'policies' || activePage === 'notices'));
                const isOpen = openNavDropdown === item.id;
                const hasSubs = Boolean(item.subTabs && item.subTabs.length > 0);
                return (
                  <div
                    key={item.id}
                    className="relative"
                    onMouseEnter={() => { if (hasSubs && !loginMenuOpen) setOpenNavDropdown(item.id); }}
                    onMouseLeave={() => { if (hasSubs) setOpenNavDropdown((cur) => (cur === item.id ? null : cur)); }}
                  >
                    <button
                      type="button"
                      aria-expanded={hasSubs ? isOpen : undefined}
                      aria-haspopup={hasSubs ? 'menu' : undefined}
                      onClick={() => {
                        setLoginMenuOpen(false);
                        if (!hasSubs) {
                          navigatePage(item.page);
                        } else if (isOpen) {
                          navigatePage(item.page);
                        } else {
                          setOpenNavDropdown(item.id);
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-extrabold transition ${
                        item.id === 'home' && isActive
                          ? 'bg-gradient-to-r from-[#FF8A00] to-[#F97316] text-white shadow-xs'
                          : isOpen || isActive
                            ? 'bg-[#19A343] text-white shadow-xs'
                            : 'text-white/95 hover:bg-white/15'
                      }`}
                    >
                      {item.id === 'home' && <Home className="h-3.5 w-3.5" />}
                      <span>{item.label}</span>
                      {hasSubs && (
                        <ChevronDown className={`h-3 w-3 opacity-85 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                      )}
                    </button>

                    {hasSubs && isOpen && (
                      <div
                        role="menu"
                        className={`absolute top-full z-50 pt-2 ${item.alignRight ? 'right-0' : 'left-0'}`}
                      >
                        <div className="relative w-60 rounded-2xl border border-emerald-100 bg-white p-1.5 text-[#102B55] shadow-2xl">
                          <span
                            aria-hidden="true"
                            className={`absolute -top-1.5 h-3 w-3 rotate-45 border-l border-t border-emerald-100 bg-white ${
                              item.alignRight ? 'right-7' : 'left-7'
                            }`}
                          />
                          <ul className="relative divide-y divide-slate-100/80">
                            {item.subTabs!.map((sub) => {
                              const SubIcon = sub.icon;
                              const rowClass = `flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition ${
                                sub.highlight
                                  ? 'bg-[#FFF1DF] text-[#102B55] hover:bg-[#FFE3BE]'
                                  : 'text-[#102B55] hover:bg-[#F2FAF5]'
                              }`;
                              return (
                                <li key={sub.label} role="none" className="py-0.5 first:pt-0 last:pb-0">
                                  {sub.href ? (
                                    <a
                                      role="menuitem"
                                      href={sub.href}
                                      {...(sub.external ? applyTargetProps : {})}
                                      onClick={() => setOpenNavDropdown(null)}
                                      className={rowClass}
                                    >
                                      <span className="flex items-center gap-2.5">
                                        <SubIcon className={`h-4 w-4 shrink-0 ${sub.iconColor}`} />
                                        <span>{sub.label}</span>
                                      </span>
                                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                    </a>
                                  ) : (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => navigatePage(sub.page || item.page, sub.presetDonate, sub.scrollToId)}
                                      className={rowClass}
                                    >
                                      <span className="flex items-center gap-2.5">
                                        <SubIcon className={`h-4 w-4 shrink-0 ${sub.iconColor}`} />
                                        <span>{sub.label}</span>
                                      </span>
                                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                    </button>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            <div className="flex items-center gap-2.5 xl:ml-auto">
              <button
                type="button"
                onClick={() => navigatePage('projects')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-0 bg-[#FACC15] px-4 py-1.5 text-xs font-extrabold text-[#1E3A8A] shadow-xs transition hover:bg-[#EAB308]"
              >
                <Target className="h-3.5 w-3.5" />
                <span>{language === 'hi' ? 'प्रोजेक्ट्स' : 'Projects'}</span>
              </button>

              <button
                type="button"
                onClick={() => navigatePage('become-partner')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-[#1E40AF] bg-white px-4 py-1.5 text-xs font-extrabold text-[#1E40AF] shadow-xs transition hover:bg-[#EFF6FF]"
              >
                <HeartHandshake className="h-3.5 w-3.5" />
                <span>{language === 'hi' ? 'हमारे साथ जुड़ें' : 'Collaborate With Us'}</span>
              </button>

              {searchOpen ? (
                <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5">
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search scholarship, jobs, donate…"
                    className="w-48 rounded-full bg-white px-3 py-1 text-xs text-[#102B55] outline-hidden"
                  />
                  <button type="submit" className="rounded-full bg-[#FF8A00] px-2.5 py-1 text-[11px] font-bold text-white">Go</button>
                  <button type="button" onClick={() => setSearchOpen(false)} aria-label="Close search" className="text-white/80 hover:text-white"><X className="h-4 w-4" /></button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search portal"
                  className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#087A35] shadow-xs transition hover:bg-[#FFF7ED] hover:text-[#FF8A00]"
                >
                  <Search className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {mobileNavOpen && (
            <div className="border-t border-white/15 bg-[#06622A] px-4 py-3 xl:hidden">
              <div className="space-y-1.5">
                {navMenuItems.map((item) => {
                  const hasSubs = Boolean(item.subTabs && item.subTabs.length > 0);
                  const expanded = mobileExpandedNav === item.id;
                  return (
                    <div key={item.id} className="rounded-xl bg-white/10">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => (hasSubs ? setMobileExpandedNav(expanded ? null : item.id) : navigatePage(item.page))}
                          className="flex flex-1 items-center justify-between px-3.5 py-2 text-xs font-extrabold text-white"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {item.id === 'home' && <Home className="h-3.5 w-3.5" />}
                            {item.label}
                          </span>
                          {hasSubs && <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />}
                        </button>
                      </div>
                      {hasSubs && expanded && (
                        <div className="grid grid-cols-1 gap-1 rounded-b-xl border-t border-white/10 bg-white p-2 text-[#102B55]">
                          {item.subTabs!.map((sub) => {
                            const SubIcon = sub.icon;
                            return sub.href ? (
                              <a
                                key={sub.label}
                                href={sub.href}
                                {...(sub.external ? applyTargetProps : {})}
                                onClick={() => setMobileNavOpen(false)}
                                className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-bold ${
                                  sub.highlight ? 'bg-[#FFF1DF]' : 'hover:bg-[#F2FAF5]'
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <SubIcon className={`h-3.5 w-3.5 ${sub.iconColor}`} />
                                  {sub.label}
                                </span>
                                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                              </a>
                            ) : (
                              <button
                                key={sub.label}
                                type="button"
                                onClick={() => navigatePage(sub.page || item.page, sub.presetDonate, sub.scrollToId)}
                                className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold ${
                                  sub.highlight ? 'bg-[#FFF1DF]' : 'hover:bg-[#F2FAF5]'
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <SubIcon className={`h-3.5 w-3.5 ${sub.iconColor}`} />
                                  {sub.label}
                                </span>
                                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => navigatePage('apply-hub')} className="inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#087A35]">
                  <ClipboardCheck className="h-3.5 w-3.5" /> {t('header.applyHub')}
                </button>
                <button type="button" onClick={() => navigatePage('utility-tools')} className="inline-flex items-center gap-1 rounded-full border border-white/50 bg-white/10 px-3.5 py-1.5 text-xs font-extrabold text-white">
                  <Wrench className="h-3.5 w-3.5" /> {t('header.utilityTools')}
                </button>
                <button type="button" onClick={() => navigatePage('projects')} className="rounded-full border-0 bg-[#FACC15] px-3.5 py-1.5 text-xs font-extrabold text-[#1E3A8A]">
                  {t('header.projects')}
                </button>
                <button type="button" onClick={() => navigatePage('donate')} className="rounded-full bg-[#FF8A00] px-3.5 py-1.5 text-xs font-extrabold text-white">
                  {t('header.donateNow')}
                </button>
                <button type="button" onClick={() => navigatePage('student-login')} className="rounded-full bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#087A35]">{t('header.studentLogin')}</button>
                <button type="button" onClick={() => navigatePage('volunteer-portal')} className="rounded-full border border-white/40 px-3.5 py-1.5 text-xs font-bold text-white">{t('header.volunteerLogin')}</button>
              </div>
            </div>
          )}
        </div>
      </header>

      {routeFallbackNotice && (
        <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              {t('common.routeNotFound')}
            </span>
            <button
              type="button"
              onClick={() => setRouteFallbackNotice(false)}
              aria-label={t('common.close')}
              className="rounded-md p-1 text-amber-800 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {searchFeedback && (
        <div role="status" className="border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-[#102B55]">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <Search className="h-4 w-4 shrink-0 text-[#087A35]" />
              {searchFeedback}
            </span>
            <button
              type="button"
              onClick={() => setSearchFeedback(null)}
              aria-label={t('common.close')}
              className="rounded-md p-1 text-slate-600 hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Body */}
      {activePage !== 'home' ? (
        <div className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
          <Suspense fallback={<div className="py-12 text-center text-sm font-bold text-[#087A35]">{t('common.loading')}</div>}>
          <NgoSubPages
            page={activePage}
            data={data}
            name={name}
            tagline={tagline}
            aboutText={aboutText}
            missionText={missionText}
            visionText={visionText}
            contactEmail={contactEmail}
            contactPhone={contactPhone}
            whatsappRaw={whatsappRaw}
            address={address}
            siteSlug={siteSlug}
            mediaUrl={mediaUrl}
            applyScholarshipHref={applyScholarshipHref}
            applyFreeEducationHref={applyFreeEducationHref}
            applyJobHref={applyJobHref}
            becomeMemberHref={becomeMemberHref}
            volunteerPortalHref={volunteerPortalHref}
            applyTargetProps={applyTargetProps}
            projects={projects}
            staffMembers={displayTeam.map((m) => ({ id: m.id, name: m.fullName, role: m.designation, imageId: '', photoUrl: m.photoUrl, bio: m.bio }))}
            impactMetrics={impactMetrics}
            verifiedStats={verifiedStats}
            brandingRemoved={brandingRemoved}
            paymentGateway={paymentGateway}
            razorpayConfig={razorpayConfig}
            initialDonateAmount={initialDonateAmount}
            donateCampaign={donateCampaign}
            onSelectDonateCampaign={setDonateCampaign}
            initialMemberVerifyId={initialMemberVerifyId}
            liveUpdates={feedUpdates}
            applyHubLiveRows={table1Rows}
            onNavigatePage={navigatePage}
            onOpenLightbox={setLightboxIndex}
            onOpenDirectApply={setDirectApplyTarget}
          />
          </Suspense>
        </div>
      ) : (
        <main className="space-y-8 pb-6">
          {/* =================================================================
              SECTION 4: FULL-WIDTH IMAGE SLIDER BANNER
              ================================================================= */}
          <section
            aria-label="Homepage image slider"
            onMouseEnter={() => setHeroPaused(true)}
            onMouseLeave={() => setHeroPaused(false)}
            onFocus={() => setHeroPaused(true)}
            onBlur={() => setHeroPaused(false)}
            className="relative w-full overflow-hidden bg-white"
          >
            <div className="relative aspect-[1600/533] w-full">
              {heroSlides.map((src, idx) => {
                const isCurrent = idx === activeSlideIndex % heroSlides.length;
                return (
                  <img
                    key={`${src}-${idx}`}
                    src={src}
                    alt={`${name} banner ${idx + 1}`}
                    className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ${isCurrent ? 'z-10 opacity-100' : 'z-0 opacity-0'}`}
                  />
                );
              })}

              {/* 4 Right-Side Floating Category Tabs (Desktop/Tablet) */}
              <div className="absolute right-16 top-1/2 z-20 hidden -translate-y-1/2 flex-col gap-2.5 sm:flex lg:right-20">
                {[
                  { label: t('hero.eduForAll'), icon: GraduationCap, bg: 'bg-[#FF8A00]', page: 'free-education' as NgoPageId },
                  { label: t('hero.skillDev'), icon: Users, bg: 'bg-[#7C3AED]', page: 'skill-development' as NgoPageId },
                  { label: t('hero.womenEmp'), icon: Sparkles, bg: 'bg-[#DB2777]', page: 'women-empowerment' as NgoPageId },
                  { label: t('hero.socialWelfare'), icon: HeartHandshake, bg: 'bg-[#087A35]', page: 'impact' as NgoPageId },
                ].map((pill) => {
                  const PillIcon = pill.icon;
                  return (
                    <button
                      key={pill.label}
                      type="button"
                      onClick={() => navigatePage(pill.page)}
                      className="flex items-center gap-2.5 rounded-full bg-white/95 py-1.5 pl-1.5 pr-4 text-left shadow-lg backdrop-blur-xs transition hover:-translate-x-1 hover:bg-white"
                    >
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-white ${pill.bg}`}>
                        <PillIcon className="h-4 w-4" />
                      </span>
                      <span className="text-xs font-extrabold leading-tight text-[#102B55]">{pill.label}</span>
                    </button>
                  );
                })}
              </div>

              {heroSlides.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous slide"
                    onClick={() => setActiveSlideIndex((i) => (i - 1 + heroSlides.length) % heroSlides.length)}
                    className="absolute left-3 top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#102B55] shadow-lg transition hover:bg-[#087A35] hover:text-white sm:left-5 sm:h-11 sm:w-11"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next slide"
                    onClick={() => setActiveSlideIndex((i) => (i + 1) % heroSlides.length)}
                    className="absolute right-3 top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#102B55] shadow-lg transition hover:bg-[#087A35] hover:text-white sm:right-5 sm:h-11 sm:w-11"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>

                  <div className="absolute bottom-2.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/35 px-3 py-1.5 backdrop-blur-xs sm:bottom-3.5">
                    {heroSlides.map((src, idx) => {
                      const active = idx === activeSlideIndex % heroSlides.length;
                      return (
                        <button
                          key={`dot-${src}-${idx}`}
                          type="button"
                          aria-label={`Go to slide ${idx + 1}`}
                          onClick={() => setActiveSlideIndex(idx)}
                          className={`h-2.5 rounded-full transition-all ${active ? 'w-7 bg-[#FF8A00]' : 'w-2.5 bg-white/75 hover:bg-white'}`}
                        />
                      );
                    })}
                    <button
                      type="button"
                      aria-label={heroPaused ? t('hero.playSlider') : t('hero.pauseSlider')}
                      aria-pressed={heroPaused}
                      onClick={() => setHeroPaused((p) => !p)}
                      className="ml-1 grid h-5 w-5 place-items-center rounded-full bg-white/20 text-white transition hover:bg-white/40"
                    >
                      {heroPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Compact 2x2 Category Tabs on Mobile */}
            <div className="grid grid-cols-2 gap-2 bg-[#0B2545] px-3 py-2.5 sm:hidden">
              {[
                { label: t('hero.eduForAll'), icon: GraduationCap, bg: 'bg-[#FF8A00]', page: 'free-education' as NgoPageId },
                { label: t('hero.skillDev'), icon: Users, bg: 'bg-[#7C3AED]', page: 'skill-development' as NgoPageId },
                { label: t('hero.womenEmp'), icon: Sparkles, bg: 'bg-[#DB2777]', page: 'women-empowerment' as NgoPageId },
                { label: t('hero.socialWelfare'), icon: HeartHandshake, bg: 'bg-[#087A35]', page: 'impact' as NgoPageId },
              ].map((pill) => {
                const PillIcon = pill.icon;
                return (
                  <button
                    key={`m-${pill.label}`}
                    type="button"
                    onClick={() => navigatePage(pill.page)}
                    className="flex items-center gap-2 rounded-full bg-white/95 py-1.5 pl-1.5 pr-3 text-left shadow-sm"
                  >
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-white ${pill.bg}`}>
                      <PillIcon className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[11px] font-extrabold leading-tight text-[#102B55]">{pill.label}</span>
                  </button>
                );
              })}
            </div>

          </section>

          <div className="mx-auto max-w-7xl space-y-10 px-4">
            {/* ===============================================================
                SECTION 5: IMPACT STATISTICS BAR ("Our Impact at a Glance")
                =============================================================== */}
            <section className="-mt-2 relative z-20 rounded-2xl border border-emerald-100 bg-white px-4 py-5 shadow-lg sm:-mt-4">
              <div className="grid grid-cols-2 items-center gap-4 sm:grid-cols-3 lg:grid-cols-7">
                <div className="col-span-2 flex items-center gap-2.5 border-b border-slate-100 pb-3 sm:col-span-3 lg:col-span-1 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-3">
                  <BarChart3 className="h-7 w-7 shrink-0 text-[#FF8A00]" />
                  <div>
                    <p className="text-sm font-black leading-tight text-[#102B55]">{t('impact.title1')}</p>
                    <p className="text-xs font-extrabold text-[#087A35]">{t('impact.title2')}</p>
                    <p className="text-[10px] font-semibold text-slate-500">
                      {language === 'hi' ? 'कुल उपलब्धियाँ' : 'Cumulative Milestones'}
                    </p>
                  </div>
                </div>
                {(impactMetrics.length >= 6
                  ? impactMetrics.slice(0, 6).map((m, idx) => {
                      const fallbackIcons = [GraduationCap, Users, MapPin, HeartHandshake, Users, Trophy];
                      const fallbackColors = ['text-[#087A35]', 'text-[#0284C7]', 'text-[#16A34A]', 'text-[#EA580C]', 'text-[#21B34B]', 'text-[#F59E0B]'];
                      return {
                        value: m.value,
                        label: m.label,
                        icon: fallbackIcons[idx % fallbackIcons.length],
                        color: fallbackColors[idx % fallbackColors.length],
                      };
                    })
                  : [
                      { value: '1,25,000+', label: 'Students Supported', icon: GraduationCap, color: 'text-[#087A35]' },
                      { value: '8,500+', label: 'Beneficiaries', icon: Users, color: 'text-[#0284C7]' },
                      { value: '120+', label: 'Districts Covered', icon: MapPin, color: 'text-[#16A34A]' },
                      { value: '50+', label: 'Active Programs', icon: HeartHandshake, color: 'text-[#EA580C]' },
                      { value: '1,000+', label: 'Volunteers', icon: Users, color: 'text-[#21B34B]' },
                      { value: '25+', label: 'Success Stories', icon: Trophy, color: 'text-[#F59E0B]' },
                    ]
                ).map((stat) => {
                  const StatIcon = stat.icon;
                  return (
                    <div key={stat.label} className="flex items-center gap-2.5">
                      <StatIcon className={`h-6 w-6 shrink-0 ${stat.color}`} />
                      <div>
                        <p className="text-base font-black leading-tight text-[#102B55] sm:text-lg">{stat.value}</p>
                        <p className="text-[11px] font-semibold text-slate-600">{stat.label}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* ===============================================================
                LIVE FORMS & NOTIFICATION BOX (TOP HOMEPAGE BOARD)
                =============================================================== */}
            <section
              id="ngo-notification-box"
              aria-label="Live Forms and Notification Box"
              className="overflow-hidden rounded-3xl border-2 border-emerald-200 bg-white shadow-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#102B55] via-[#133A6E] to-[#087A35] px-5 py-3.5 text-white">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/15">
                    <Bell className="h-5 w-5 text-amber-300" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-black tracking-tight sm:text-lg">
                        {language === 'hi' ? 'नोटिफिकेशन बॉक्स — नए फॉर्म व सूचनाएं' : 'Notification Box — Active Forms & Latest Alerts'}
                      </h2>
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-2.5 py-0.5 text-[10px] font-black uppercase text-white shadow-xs">
                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                        {formNotificationItems.length} {language === 'hi' ? 'फॉर्म खुले हैं' : 'Live Forms'}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-emerald-100">
                      {language === 'hi'
                        ? 'जो भी नया फॉर्म (Scholarship, Job, Exam, E-Test, Membership, Volunteer) निकलेगा, यहीं लाइव शो होगा।'
                        : 'Jo bhi naya form (Scholarship, Job, Exam, E-Test, Membership, Volunteer) niklega, yahan live show hoga.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {([
                    { id: 'all', label: `All (${allNotificationBoxItems.length})` },
                    { id: 'forms', label: `Forms (${formNotificationItems.length})` },
                    { id: 'notices', label: `Notices (${noticeNotificationItems.length})` },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setNotifFilter(tab.id)}
                      className={`rounded-full px-3 py-1 text-[11px] font-extrabold transition ${
                        notifFilter === tab.id
                          ? 'bg-white text-[#102B55] shadow-xs'
                          : 'bg-white/15 text-white hover:bg-white/25'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => navigatePage('apply-hub')}
                    className="ml-1 inline-flex items-center gap-1 rounded-full bg-[#FF8A00] px-3.5 py-1 text-[11px] font-black text-white shadow-xs transition hover:bg-[#EA7600]"
                  >
                    All Forms <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto p-4">
                {filteredNotificationBoxItems.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {filteredNotificationBoxItems.map((item) => (
                      <div
                        key={`box-${item.id}`}
                        className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-[#F8FBF9] p-3 transition hover:border-emerald-300 hover:bg-white hover:shadow-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-black uppercase text-white ${item.badgeTone === 'sky' ? 'bg-[#0284C7]' : item.badgeTone === 'amber' ? 'bg-[#D97706]' : item.badgeTone === 'rose' ? 'bg-[#EF4444]' : 'bg-[#087A35]'}`}>
                              {item.badgeText}
                            </span>
                            <span className="text-[10px] font-bold text-slate-500">{item.dateLabel}</span>
                          </div>
                          <p className="mt-1 truncate text-xs font-extrabold text-[#102B55] group-hover:text-[#087A35] sm:text-sm">
                            {item.title}
                          </p>
                          <p className="truncate text-[11px] font-medium text-slate-500">{item.subtitle}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleNotificationItemClick(item)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition ${
                            item.kind === 'form'
                              ? 'bg-[#087A35] hover:bg-[#06622A]'
                              : 'bg-[#102B55] hover:bg-[#1E3A8A]'
                          }`}
                        >
                          {item.actionLabel} <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-6 text-center text-xs font-semibold text-slate-500">
                    Abhi koi active notification available nahi hai.
                  </p>
                )}
              </div>
            </section>

            {/* ===============================================================
                SECTIONS 6, 7, 8: SCHOLARSHIP, RECRUITMENT & VOLUNTEER CARDS
                (Note: Recruitment uses #0284C7/#0369A1 — never bg-[#1D4ED8])
                =============================================================== */}
            <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {/* Section 6: Scholarship Promotional Card */}
              <div className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#087A35] via-[#159947] to-[#21B34B] p-6 text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-xl">
                <div className="flex items-start gap-4">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15">
                    <GraduationCap className="h-8 w-8 text-amber-300" />
                  </span>
                  <div>
                    <h2 className="text-xl font-black leading-tight">Apply for Scholarship Test</h2>
                    <p className="mt-1.5 text-xs leading-5 text-emerald-50">Merit-based support for deserving students across India.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigatePage('scholarship')}
                  className="mt-5 inline-flex w-fit items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-black text-[#087A35] shadow-xs transition hover:bg-emerald-50"
                >
                  Apply Now <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Section 7: Recruitment Card */}
              <div className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#0369A1] via-[#0284C7] to-[#0EA5E9] p-6 text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-xl">
                <div className="flex items-start gap-4">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15">
                    <Briefcase className="h-8 w-8 text-sky-100" />
                  </span>
                  <div>
                    <h2 className="text-xl font-black leading-tight">Recruitment &amp; Job Opportunities</h2>
                    <p className="mt-1.5 text-xs leading-5 text-sky-50">Explore career, coordinator, and educator openings with us.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigatePage('apply-job')}
                  className="mt-5 inline-flex w-fit items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-black text-[#0369A1] shadow-xs transition hover:bg-sky-50"
                >
                  View Openings <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Section 8: Volunteer Card */}
              <div className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#581C87] via-[#7E22CE] to-[#9333EA] p-6 text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-xl">
                <div className="flex items-start gap-4">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15">
                    <HeartHandshake className="h-8 w-8 text-purple-100" />
                  </span>
                  <div>
                    <h2 className="text-xl font-black leading-tight">Become a Volunteer</h2>
                    <p className="mt-1.5 text-xs leading-5 text-purple-100">Join our mission and make a real difference on the ground.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigatePage('apply-volunteer')}
                  className="mt-5 inline-flex w-fit cursor-pointer items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-black text-[#6B21A8] shadow-xs transition hover:bg-purple-50"
                >
                  Join Now <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </section>

            {/* ===============================================================
                SECTION 9: OUR FOCUS AREAS (8 PASTEL CARDS)
                =============================================================== */}
            <section className="space-y-5">
              <div className="text-center">
                <div className="flex items-center justify-center gap-4">
                  <span className="hidden h-px w-24 bg-[#087A35]/40 sm:block" />
                  <h2 className="text-2xl font-black tracking-tight text-[#087A35] sm:text-3xl">Our Focus Areas</h2>
                  <span className="hidden h-px w-24 bg-[#087A35]/40 sm:block" />
                </div>
                <p className="mt-1.5 text-sm font-medium text-slate-600">
                  Comprehensive initiatives for inclusive and sustainable development.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-8">
                {GROW_INDIA_FOCUS_CARDS.map((card) => (
                  <button
                    key={card.label}
                    type="button"
                    onClick={() => navigatePage('projects')}
                    className={`group flex flex-col items-center justify-center rounded-2xl border border-white p-4 text-center shadow-xs transition hover:-translate-y-1 hover:shadow-md ${card.bg}`}
                  >
                    <span className={`grid h-12 w-12 place-items-center rounded-full text-white shadow-sm transition group-hover:scale-105 ${card.circle}`}>
                      <FocusCardIcon kind={card.icon} />
                    </span>
                    <span className="mt-3 text-xs font-extrabold leading-snug text-[#102B55]">{card.label}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* ===============================================================
                SECTIONS 10, 11, 12: SUCCESS STORIES | PRESENCE ACROSS INDIA | LATEST UPDATES
                =============================================================== */}
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Section 10: Success Stories */}
              <div className="flex flex-col justify-between rounded-3xl border border-emerald-100 bg-white p-5 shadow-xs lg:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-black text-[#102B55]">
                    <Trophy className="h-5 w-5 text-[#FF8A00]" /> Success Stories
                  </h2>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Previous story"
                      onClick={() => setActiveStoryIndex((i) => (i - 1 + displayStories.length) % displayStories.length)}
                      className="grid h-7 w-7 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next story"
                      onClick={() => setActiveStoryIndex((i) => (i + 1) % displayStories.length)}
                      className="grid h-7 w-7 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setStoryModal(currentStory)}
                  className="group relative mt-4 overflow-hidden rounded-2xl text-left shadow-sm"
                >
                  <img
                    src={currentStory.imageUrl || '/assets/mission-students.jpg'}
                    alt={currentStory.title}
                    className="h-56 w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <span className="absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-black/45 text-white transition group-hover:scale-110 group-hover:bg-[#087A35]">
                    <Play className="h-5 w-5 fill-current" />
                  </span>
                  <div className="absolute inset-x-4 bottom-3 text-white">
                    <p className="text-sm font-black leading-snug">{currentStory.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-white/85">{currentStory.summary}</p>
                  </div>
                </button>
              </div>

              {/* Section 11: Our Presence Across India */}
              <div className="flex flex-col justify-between rounded-3xl border border-emerald-100 bg-white p-5 shadow-xs lg:col-span-4">
                <h2 className="flex items-center gap-2 text-lg font-black text-[#102B55]">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-[#087A35] text-white">
                    <Globe className="h-4 w-4" />
                  </span>
                  Our Presence Across India
                </h2>

                <div className="mt-3 grid grid-cols-12 items-center gap-3">
                  {/* High-Definition Official India Map with Distinct State/UT Boundaries & Active Presence Pins */}
                  <div className="col-span-6">
                    <img
                      src="/assets/india-presence-map.svg"
                      alt="High-definition map of India showing GROW INDIA presence across states and districts"
                      className="mx-auto h-56 w-full object-contain"
                    />
                  </div>

                  <div className="col-span-6 space-y-3">
                    <div>
                      <p className="text-base font-black text-[#102B55]">120+ <span className="text-xs font-bold text-slate-600">Districts</span></p>
                    </div>
                    <div>
                      <p className="text-base font-black text-[#102B55]">20+ <span className="text-xs font-bold text-slate-600">States</span></p>
                    </div>
                    <div>
                      <p className="text-base font-black text-[#102B55]">500+ <span className="text-xs font-bold text-slate-600">Partner Organisations</span></p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigatePage('impact')}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#087A35] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#06622A]"
                    >
                      View Coverage <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Section 12: Notification Box — Active Forms & Latest Updates (Bottom-to-Top Marquee, Pause on Hover) */}
              <div className="flex flex-col justify-between rounded-3xl border-2 border-emerald-200 bg-white p-5 shadow-sm lg:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="flex items-center gap-2 text-base font-black text-[#102B55]">
                      <Megaphone className="h-5 w-5 text-[#FF8A00]" /> Notification Box
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[9px] font-black uppercase text-rose-600 border border-rose-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" /> Live Forms
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigatePage('apply-hub')}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-[#087A35] hover:underline"
                  >
                    All Forms <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 text-[11px] font-medium text-slate-500">
                  Naye forms, scholarships, jobs aur important notifications yahan live show hote hain.
                </p>

                <div className="relative mt-3 h-56 overflow-hidden">
                  <ul className="ngo-vertical-marquee divide-y divide-slate-100">
                    {[...allNotificationBoxItems, ...allNotificationBoxItems].map((item, idx) => {
                      const dm = formatDayMonth(item.publishedDate);
                      const isFormItem = item.kind === 'form';
                      return (
                        <li key={`${item.id}-vt-${idx}`} className="py-2.5">
                          <button
                            type="button"
                            onClick={() => handleNotificationItemClick(item)}
                            className="group flex w-full items-center gap-3 text-left"
                          >
                            <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl border border-emerald-100 bg-[#F5F9F6] text-center">
                              <span className="text-sm font-black leading-none text-[#102B55]">{dm.day}</span>
                              <span className="text-[10px] font-bold uppercase text-[#087A35]">{dm.month}</span>
                            </div>
                            <div className="min-w-0 flex-1 text-left">
                              <p className="text-xs font-extrabold leading-snug text-[#102B55] group-hover:text-[#087A35] group-hover:underline">
                                {item.title}{' '}
                                {item.badgeText && (
                                  <span className={`ml-1 inline-block rounded px-1.5 py-0.5 text-[9px] font-black uppercase text-white ${isFormItem ? 'bg-[#087A35]' : 'bg-[#EF4444]'}`}>
                                    {item.badgeText}
                                  </span>
                                )}
                              </p>
                              <p className="mt-0.5 text-[10px] font-semibold text-slate-500">{item.subtitle} · {item.dateLabel}</p>
                            </div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#087A35]" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </section>

            {/* ===============================================================
                SECTION 13: OUR TEAM — 10 MEMBERS HORIZONTAL CAROUSEL
                =============================================================== */}
            <section id="ngo-team" className="rounded-3xl border border-emerald-100 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black text-[#102B55]">Our Team</h2>
                  <p className="text-xs font-medium text-slate-600">Dedicated leadership and executive members driving GROW INDIA’s mission.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Scroll team left"
                    onClick={() => scrollTeam(-1)}
                    className="grid h-9 w-9 place-items-center rounded-full border border-slate-200 bg-white text-[#102B55] shadow-xs transition hover:border-[#087A35] hover:text-[#087A35]"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll team right"
                    onClick={() => scrollTeam(1)}
                    className="grid h-9 w-9 place-items-center rounded-full border border-slate-200 bg-white text-[#102B55] shadow-xs transition hover:border-[#087A35] hover:text-[#087A35]"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div
                ref={teamRailRef}
                className="mt-6 flex gap-5 overflow-x-auto pb-3 pt-1"
              >
                {displayTeam.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setSelectedTeamMember(member)}
                    className="group flex w-36 shrink-0 flex-col items-center rounded-2xl p-2 text-center transition hover:bg-[#F5F9F6]"
                  >
                    <div className="rounded-full border-[3px] border-[#FF8A00] p-0.5 ring-2 ring-[#087A35] ring-offset-1 transition group-hover:scale-105">
                      {member.photoUrl ? (
                        <img
                          src={member.photoUrl}
                          alt={member.fullName}
                          loading="lazy"
                          className="h-24 w-24 rounded-full object-cover"
                        />
                      ) : (
                        <div className="grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-[#EAF6EE] to-[#FFF4E5] text-xl font-black text-[#102B55]">
                          {initials(member.fullName)}
                        </div>
                      )}
                    </div>
                    <p className="mt-3 text-sm font-black text-[#102B55] group-hover:text-[#087A35]">{member.fullName}</p>
                    <span className="mt-1 inline-block rounded-full border border-[#FF8A00]/40 bg-[#FFF5E8] px-3 py-0.5 text-[11px] font-extrabold text-[#C2410C]">
                      {member.designation}
                    </span>
                    {member.bio && (
                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-4 text-slate-600">{member.bio}</p>
                    )}
                  </button>
                ))}
              </div>
            </section>

            {/* ===============================================================
                PRESIDENT'S MESSAGE & ABOUT THE ORGANISATION
                =============================================================== */}
            <section id="ngo-president-message" className="grid grid-cols-1 items-center gap-6 rounded-3xl border border-emerald-100 bg-white p-6 shadow-xs sm:p-8 lg:grid-cols-12">
              <div className="flex flex-col items-center text-center lg:col-span-4">
                <div className="rounded-3xl border-[3px] border-[#FF8A00] p-1 ring-2 ring-[#087A35] ring-offset-2 shadow-md">
                  {presidentMember?.photoUrl ? (
                    <img
                      src={presidentMember.photoUrl}
                      alt={presidentMember.fullName}
                      loading="lazy"
                      className="h-48 w-44 rounded-2xl object-cover sm:h-52 sm:w-48"
                    />
                  ) : (
                    <div className="grid h-48 w-44 place-items-center rounded-2xl bg-gradient-to-br from-[#EAF6EE] via-white to-[#FFF4E5] text-4xl font-black text-[#102B55] sm:h-52 sm:w-48">
                      {initials(presidentMember?.fullName || name)}
                    </div>
                  )}
                </div>
                <p className="mt-4 text-lg font-black text-[#102B55]">{presidentMember?.fullName || 'President'}</p>
                <span className="mt-1 inline-block rounded-full border border-[#FF8A00]/40 bg-[#FFF5E8] px-3.5 py-1 text-xs font-extrabold text-[#C2410C]">
                  {presidentMember?.designation || 'President'}
                </span>
                <p className="mt-1.5 text-[11px] font-semibold text-slate-500">{name}</p>
              </div>

              <div className="space-y-4 lg:col-span-8">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF6EE] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#087A35]">
                    <User className="h-3.5 w-3.5" /> Message from the {presidentMember?.designation || 'President'}
                  </span>
                  <h2 className="text-2xl font-black text-[#102B55] sm:text-3xl">About {name}</h2>
                </div>

                <div className="space-y-3 border-l-4 border-[#087A35] pl-4 text-sm leading-7 text-slate-600">
                  {presidentMember?.bio?.trim() && (
                    <p className="font-medium text-[#102B55]">“{presidentMember.bio.trim()}”</p>
                  )}
                  <p>{aboutText || missionText}</p>
                  {visionText && visionText !== (aboutText || missionText) && (
                    <p className="text-slate-600">{visionText}</p>
                  )}
                  <div className="pt-2 text-right">
                    <p className="text-sm font-black text-[#102B55]">
                      ~ {presidentMember?.fullName || 'Deevan Singh Dhakad'}
                    </p>
                    <p className="text-xs font-extrabold text-[#087A35]">
                      {presidentMember?.designation || 'National President'}
                    </p>
                  </div>
                </div>

                {projects.length > 0 && (
                  <div className="pt-2">
                    <h3 className="text-base font-black text-[#087A35]">Our Major Projects</h3>
                    <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                      {projects.slice(0, 4).map((proj) => (
                        <div key={proj.id} className="rounded-xl border border-emerald-100 bg-[#F5F9F6] p-3">
                          <p className="text-xs font-black text-[#102B55]">{proj.title}</p>
                          <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{proj.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* ===============================================================
                PRESERVED ELTNOY TWO FORM-LINK TABLES & WEBSITE COUNTER
                =============================================================== */}
            <section id="ngo-forms" className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-xs">
                <div className="flex items-center justify-between bg-[#087A35] px-5 py-3.5 text-white">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold">
                    <FileText className="h-4 w-4 text-amber-300" /> {table1Title}
                  </h2>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">{table1Rows.length}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-emerald-100 bg-[#F5F9F6] text-[11px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Form / Scholarship Name</th>
                        <th className="px-4 py-2.5 font-bold">Last Date</th>
                        <th className="px-4 py-2.5 text-right font-bold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {table1Rows.length > 0 ? table1Rows.map((row) => (
                        <tr key={row.id} className="hover:bg-[#F5F9F6]">
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#102B55]">{row.name}</p>
                            <p className="text-[11px] text-slate-500">{row.category}</p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-600">{row.deadline}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {row.directTarget ? (
                              <button
                                type="button"
                                onClick={() => setDirectApplyTarget(row.directTarget!)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#087A35] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#06622A]"
                              >
                                {row.actionLabel} <ArrowRight className="h-3 w-3" />
                              </button>
                            ) : (
                              <a href={row.url} {...applyTargetProps} className="inline-flex items-center gap-1 rounded-full bg-[#087A35] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#06622A]">
                                {row.actionLabel} <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </td>
                        </tr>
                      )) : (
                        <tr>
                          <td colSpan={3} className="px-4 py-6 text-center">
                            <p className="text-xs font-semibold text-slate-600">Complete your One Time Registration (OTR) to apply for upcoming scholarships &amp; exams.</p>
                            <button
                              type="button"
                              onClick={() => setDirectApplyTarget({ kind: 'otr', title: `${name} — Student One Time Registration (OTR)` })}
                              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#FF8A00] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#EA7600]"
                            >
                              <UserPlus className="h-3.5 w-3.5" /> Start OTR Registration
                            </button>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-xs">
                <div className="flex items-center justify-between bg-[#102B55] px-5 py-3.5 text-white">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold">
                    <GraduationCap className="h-4 w-4 text-emerald-300" /> {table2Title}
                  </h2>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">{table2Rows.length}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-emerald-100 bg-[#F5F9F6] text-[11px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Portal / Service Link</th>
                        <th className="px-4 py-2.5 font-bold">Category</th>
                        <th className="px-4 py-2.5 text-right font-bold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {table2Rows.map((row) => (
                        <tr key={row.id} className="hover:bg-[#F5F9F6]">
                          <td className="px-4 py-3 font-bold text-[#102B55]">{row.name}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">{row.category}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {row.directTarget ? (
                              <button
                                type="button"
                                onClick={() => setDirectApplyTarget(row.directTarget!)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#FF8A00] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#EA7600]"
                              >
                                {row.actionLabel} <ArrowRight className="h-3 w-3" />
                              </button>
                            ) : row.page ? (
                              <button
                                type="button"
                                onClick={() => navigatePage(row.page!)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#087A35] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#06622A]"
                              >
                                {row.actionLabel} <ArrowRight className="h-3 w-3" />
                              </button>
                            ) : (
                              <a href={row.url} {...applyTargetProps} className="inline-flex items-center gap-1 rounded-full bg-[#087A35] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#06622A]">
                                {row.actionLabel} <ArrowRight className="h-3 w-3" />
                              </a>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* Live Website Counter Strip */}
            <section className="overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-xs">
              <div className="flex flex-col items-stretch sm:flex-row">
                <div className="flex shrink-0 items-center gap-2.5 bg-[#004B35] px-5 py-4 text-white sm:w-56">
                  <BarChart3 className="h-5 w-5 shrink-0 text-amber-300" />
                  <div>
                    <span className="block text-sm font-extrabold leading-tight">{t('impact.liveCounter')}</span>
                    <span className="block text-[10px] font-medium text-emerald-200">
                      {language === 'hi' ? 'डेटाबेस से लाइव आँकड़े' : 'Live Database Records'}
                    </span>
                  </div>
                </div>
                <div className="grid flex-1 grid-cols-2 divide-x divide-slate-100 sm:grid-cols-4">
                  <div className="flex items-center gap-2.5 px-4 py-3.5">
                    <FileText className="h-5 w-5 text-[#087A35]" />
                    <div><p className="text-[10px] font-bold uppercase text-slate-500">{t('impact.activeForms')}</p><p className="text-lg font-black text-[#102B55]">{table1Rows.length}</p></div>
                  </div>
                  <div className="flex items-center gap-2.5 px-4 py-3.5">
                    <Users className="h-5 w-5 text-[#FF8A00]" />
                    <div><p className="text-[10px] font-bold uppercase text-slate-500">{t('impact.verifiedVolunteers')}</p><p className="text-lg font-black text-[#102B55]">{verifiedStats?.verifiedVolunteers ?? 0}</p></div>
                  </div>
                  <div className="flex items-center gap-2.5 px-4 py-3.5">
                    <BookOpen className="h-5 w-5 text-[#0284C7]" />
                    <div><p className="text-[10px] font-bold uppercase text-slate-500">{t('impact.projects')}</p><p className="text-lg font-black text-[#102B55]">{projects.length}</p></div>
                  </div>
                  <div className="flex items-center gap-2.5 px-4 py-3.5">
                    <Eye className="h-5 w-5 text-[#087A35]" />
                    <div><p className="text-[10px] font-bold uppercase text-slate-500">{t('impact.publishedNotices')}</p><p className="text-lg font-black text-[#102B55]">{verifiedStats?.publishedNotices ?? data.notices.length}</p></div>
                  </div>
                </div>
              </div>
            </section>

            {/* Circular Auto-Scrolling Photo Gallery Box */}
            <section id="ngo-gallery" className="space-y-4">
              <div className="flex items-end justify-between gap-2">
                <h2 className="flex items-center gap-2 text-2xl font-black text-[#102B55]">
                  <ImageIcon className="h-5 w-5 text-[#087A35]" /> Photo Gallery
                </h2>
                <button type="button" onClick={() => navigatePage('gallery')} className="text-xs font-extrabold text-[#087A35] hover:underline">
                  View All ({galleryPhotos.length}) →
                </button>
              </div>
              <div className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-gradient-to-r from-[#F4FAF6] via-white to-[#FFF7ED] py-6 shadow-md">
                <div className="ngo-gallery-marquee gap-6 px-3">
                  {[...galleryPhotos, ...galleryPhotos].map((item, idx) => {
                    const realIdx = idx % galleryPhotos.length;
                    return (
                      <button
                        key={`${item.src}-${idx}`}
                        type="button"
                        onClick={() => setLightboxIndex(realIdx)}
                        className="group flex w-40 shrink-0 flex-col items-center gap-2.5 text-center sm:w-48"
                      >
                        <div className="h-36 w-36 overflow-hidden rounded-full border-4 border-white shadow-lg ring-2 ring-[#087A35]/25 transition duration-300 group-hover:scale-105 group-hover:ring-[#FF8A00] sm:h-44 sm:w-44">
                          <img
                            src={item.src}
                            alt={item.caption}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <span className="line-clamp-2 text-xs font-extrabold leading-snug text-[#102B55] group-hover:text-[#087A35]">
                          {item.caption}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* =================================================================
              SECTION 14: DONATION CTA BANNER
              ================================================================= */}
          <section className="relative overflow-hidden border-y border-emerald-100 bg-gradient-to-r from-[#EAF6EE] via-white to-[#FFF7ED]">
            <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-6 px-4 py-8 lg:grid-cols-12">
              <div className="flex justify-center lg:col-span-3">
                <img
                  src={heroImageSrc}
                  alt="Smiling Indian schoolchildren"
                  loading="lazy"
                  className="h-36 w-52 rounded-2xl border-2 border-white object-cover shadow-md"
                />
              </div>

              <div className="text-center lg:col-span-4 lg:text-left">
                <h2 className="text-2xl font-black text-[#102B55] sm:text-3xl">
                  {t('section.donateHeadline')}
                </h2>
                <p className="mt-1.5 text-sm font-medium text-slate-600">
                  {t('section.donateSubtitle')}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 lg:col-span-5 lg:justify-end">
                <button
                  type="button"
                  onClick={() => navigatePage('donate', '1000')}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F97316] px-6 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110"
                >
                  <Heart className="h-4 w-4" /> {t('header.donateNow')}
                </button>
                <div className="flex items-center divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-extrabold text-[#102B55] shadow-2xs">
                  <button
                    type="button"
                    onClick={() => navigatePage('donate', '2500')}
                    className="inline-flex items-center gap-1.5 px-3 py-1 hover:text-[#087A35]"
                  >
                    <GraduationCap className="h-4 w-4 text-[#087A35]" /> {t('section.sponsorStudent')}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePage('contact')}
                    className="px-3 py-1 hover:text-[#FF8A00]"
                  >
                    {t('section.partnerWithUs')}
                  </button>
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* =====================================================================
          SECTIONS 15 & 16: COMPLETE DARK FOREST-GREEN FOOTER (#004B35) + WHATSAPP BUTTON
          ===================================================================== */}
      <footer id="ngo-contact" className="bg-[#004B35] text-white/90">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-12">
          {/* Col 1: Brand & Mission Tagline */}
          <div className="space-y-4 lg:col-span-4">
            <div className="flex items-center gap-3">
              <img
                src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                alt={`${name} logo`}
                onError={(e) => {
                  const img = e.currentTarget as HTMLImageElement;
                  if (!img.src.endsWith('/assets/grow-india-logo.svg')) {
                    img.src = '/assets/grow-india-logo.svg';
                  }
                }}
                className="h-12 w-12 shrink-0 rounded-xl bg-white object-contain p-1 shadow-xs"
              />
              <div>
                <p className="text-xl font-black tracking-tight text-white">{name}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                  EDUCATION AND SOCIAL WELFARE FOUNDATION
                </p>
              </div>
            </div>
            <div className="border-l-2 border-emerald-400/50 pl-3">
              <p className="text-sm font-bold leading-snug text-white">
                {t('footer.tagline')}
              </p>
              <div className="mt-2 h-1.5 w-36 rounded-full bg-gradient-to-r from-[#FF8A00] via-white to-[#21B34B]" />
            </div>
          </div>

          {/* Col 2: Quick Links */}
          <div className="text-xs lg:col-span-2">
            <h3 className="text-sm font-extrabold text-white">{t('footer.quickLinks')}</h3>
            <ul className="mt-3 space-y-2 text-emerald-100/90">
              <li><button type="button" onClick={() => navigatePage('home')} className="hover:text-[#FF8A00]">› {t('footer.home')}</button></li>
              <li><button type="button" onClick={() => navigatePage('about')} className="hover:text-[#FF8A00]">› {t('footer.about')}</button></li>
              <li><button type="button" onClick={() => navigatePage('projects')} className="hover:text-[#FF8A00]">› {t('footer.programs')}</button></li>
              <li><button type="button" onClick={() => navigatePage('scholarship')} className="hover:text-[#FF8A00]">› {t('footer.scholarships')}</button></li>
              <li><button type="button" onClick={() => navigatePage('privacy')} className="hover:text-[#FF8A00]">› {t('footer.privacy')}</button></li>
            </ul>
          </div>

          {/* Col 3: For Beneficiaries */}
          <div className="text-xs lg:col-span-3">
            <h3 className="text-sm font-extrabold text-white">{t('footer.forBeneficiaries')}</h3>
            <ul className="mt-3 space-y-2 text-emerald-100/90">
              <li><button type="button" onClick={() => navigatePage('scholarship')} className="hover:text-[#FF8A00]">› {t('footer.applyScholarship')}</button></li>
              <li><button type="button" onClick={() => navigatePage('apply-job')} className="hover:text-[#FF8A00]">› {t('footer.jobOpportunities')}</button></li>
              <li><button type="button" onClick={() => navigatePage('apply-volunteer')} className="hover:text-[#FF8A00]">› {t('footer.volunteerReg')}</button></li>
              <li><button type="button" onClick={() => navigatePage('student-login')} className="hover:text-[#FF8A00]">› {t('footer.studentLoginForms')}</button></li>
              <li><button type="button" onClick={() => navigatePage('terms')} className="hover:text-[#FF8A00]">› {t('footer.verifyCert')}</button></li>
            </ul>
          </div>

          {/* Col 4: Connect With Us + Social Media Icons + Section 16 WhatsApp Chat Button */}
          <div className="space-y-3 text-xs lg:col-span-3">
            <h3 className="text-sm font-extrabold text-white">{t('footer.connectWithUs')}</h3>
            <ul className="space-y-2 text-emerald-100/95">
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-[#FF8A00]" />
                <a href={`mailto:${contactEmail}`} className="break-all hover:text-white">{contactEmail}</a>
              </li>
              <li className="flex items-center gap-2">
                <Globe className="h-4 w-4 shrink-0 text-[#FF8A00]" />
                <span>{websiteDisplay}</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-[#FF8A00]" />
                <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="hover:text-white">{contactPhone}</a>
              </li>
            </ul>

            {/* Social Media Links with Icons — only render verified external URLs (BUG-006) */}
            {(() => {
              const configuredSocials = ([
                { id: 'youtube', label: 'YouTube', hoverBg: 'hover:bg-[#FF0000]' },
                { id: 'facebook', label: 'Facebook', hoverBg: 'hover:bg-[#1877F2]' },
                { id: 'instagram', label: 'Instagram', hoverBg: 'hover:bg-[#E1306C]' },
                { id: 'linkedin', label: 'LinkedIn', hoverBg: 'hover:bg-[#0A66C2]' },
                { id: 'x', label: 'X', hoverBg: 'hover:bg-black' },
              ] as const)
                .map((social) => ({
                  ...social,
                  externalHref: (data.site.socialLinks?.[social.id] || '').trim(),
                }))
                .filter((social) => /^https?:\/\//i.test(social.externalHref));
              if (configuredSocials.length === 0) return null;
              return (
                <div className="pt-1">
                  <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-emerald-200">{t('footer.followUs')}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {configuredSocials.map((social) => (
                      <a
                        key={social.id}
                        href={social.externalHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={social.label}
                        title={social.label}
                        className={`inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white transition ${social.hoverBg}`}
                      >
                        <SocialPlatformIcon id={social.id} className="h-3.5 w-3.5 shrink-0" />
                        <span>{social.label}</span>
                      </a>
                    ))}
                  </div>
                </div>
              );
            })()}


          </div>
        </div>

        <div className="border-t border-white/15 px-4 py-4 text-xs text-emerald-100/80">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 sm:flex-row">
            <p>© {new Date().getFullYear()} {name}. All Rights Reserved.</p>
            {!brandingRemoved && (
              <div className="inline-flex items-center gap-2 font-semibold text-white">
                <Award className="h-3.5 w-3.5 text-[#FF8A00]" />
                <span>Powered by <strong>{companyName}</strong></span>
              </div>
            )}
          </div>
        </div>
      </footer>

      {/* =====================================================================
          FIXED BOTTOM-LEFT WHATSAPP BUTTON (VISIBLE ON EVERY PAGE)
          ===================================================================== */}
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with us on WhatsApp"
        className="fixed bottom-5 left-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#25D366] p-3 text-xs font-black text-white shadow-xl ring-2 ring-white transition hover:scale-105 hover:brightness-105 sm:px-4 sm:py-2.5"
      >
        <WhatsAppIcon className="h-6 w-6 shrink-0" />
        <span className="hidden sm:inline">WhatsApp</span>
      </a>

      {/* Quick Scroll Up & Scroll Down Buttons (Bottom-Right) */}
      <div className="fixed bottom-5 right-5 z-40 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll to top"
          title="Scroll to top"
          className="grid h-10 w-10 place-items-center rounded-full border-2 border-[#087A35] bg-white text-[#087A35] shadow-lg transition hover:scale-105 hover:bg-[#087A35] hover:text-white"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })}
          aria-label="Scroll to bottom"
          title="Scroll to bottom"
          className="grid h-10 w-10 place-items-center rounded-full border-2 border-[#102B55] bg-white text-[#102B55] shadow-lg transition hover:scale-105 hover:bg-[#102B55] hover:text-white"
        >
          <ArrowDown className="h-4 w-4" />
        </button>
      </div>

      {/* Team Member Bio Modal */}
      {selectedTeamMember && (
        <div role="dialog" aria-modal="true" aria-label={selectedTeamMember.fullName} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setSelectedTeamMember(null)}>
          <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-emerald-100 bg-[#F5F9F6] px-5 py-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#087A35]">Team Member Profile</span>
              <button type="button" onClick={() => setSelectedTeamMember(null)} aria-label="Close profile" className="rounded-full p-1 text-slate-500 hover:bg-white hover:text-[#102B55]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex flex-col items-center p-6 text-center">
              <div className="rounded-full border-[3px] border-[#FF8A00] p-1 ring-2 ring-[#087A35] ring-offset-2">
                {selectedTeamMember.photoUrl ? (
                  <img loading="lazy" src={selectedTeamMember.photoUrl} alt={selectedTeamMember.fullName} className="h-28 w-28 rounded-full object-cover" />
                ) : (
                  <div className="grid h-28 w-28 place-items-center rounded-full bg-gradient-to-br from-[#EAF6EE] to-[#FFF4E5] text-2xl font-black text-[#102B55]">
                    {initials(selectedTeamMember.fullName)}
                  </div>
                )}
              </div>
              <h3 className="mt-4 text-xl font-black text-[#102B55]">{selectedTeamMember.fullName}</h3>
              <span className="mt-1 inline-block rounded-full border border-[#FF8A00]/40 bg-[#FFF5E8] px-3.5 py-0.5 text-xs font-extrabold text-[#C2410C]">
                {selectedTeamMember.designation}
              </span>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {selectedTeamMember.bio?.trim() || `${selectedTeamMember.fullName} serves as ${selectedTeamMember.designation} at ${name}, contributing to education and social welfare initiatives.`}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Story Modal */}
      {storyModal && (
        <div role="dialog" aria-modal="true" aria-label={storyModal.title} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setStoryModal(null)}>
          <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="relative">
              <img loading="lazy" src={storyModal.imageUrl || '/assets/mission-students.jpg'} alt={storyModal.title} className="h-56 w-full object-cover" />
              <button type="button" onClick={() => setStoryModal(null)} aria-label="Close story" className="absolute right-3 top-3 rounded-full bg-black/60 p-1.5 text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 p-6">
              {storyModal.studentName && (
                <span className="inline-block rounded-full bg-[#EAF6EE] px-3 py-1 text-xs font-extrabold text-[#087A35]">{storyModal.studentName}</span>
              )}
              <h3 className="text-xl font-black text-[#102B55]">{storyModal.title}</h3>
              <p className="text-sm leading-6 text-slate-600">{storyModal.summary}</p>
              {storyModal.videoUrl && (
                <a
                  href={storyModal.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-[#087A35] px-5 py-2.5 text-xs font-extrabold text-white"
                >
                  <Play className="h-3.5 w-3.5" /> Watch Full Video
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        <PublicDirectApplyModal
          target={directApplyTarget}
          siteSlug={siteSlug}
          preview={preview}
          organizationName={name}
          organizationLogoUrl={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
          organizationTagline={tagline}
          organizationAddress={address}
          organizationRegCode={data.institute?.registrationNumber}
          brandingRemoved={brandingRemoved}
          paymentGateway={paymentGateway}
          razorpayConfig={razorpayConfig}
          customJobFeeInr={portalControls.fees.jobFeeInr ?? undefined}
          studentLoginHref={studentLoginHref}
          onOpenStudentLogin={() => {
            setDirectApplyTarget(null);
            navigatePage('student-login');
          }}
          onClose={() => setDirectApplyTarget(null)}
        />
      </Suspense>

      {lightboxIndex !== null && galleryPhotos[lightboxIndex] && (
        <div role="dialog" aria-modal="true" aria-label={galleryPhotos[lightboxIndex].caption} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/90 p-4" onClick={() => setLightboxIndex(null)}>
          <button type="button" onClick={() => setLightboxIndex(null)} aria-label="Close" className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white"><X className="h-5 w-5" /></button>
          {galleryPhotos.length > 1 && (
            <>
              <button type="button" onClick={(e) => { e.stopPropagation(); setLightboxIndex((lightboxIndex - 1 + galleryPhotos.length) % galleryPhotos.length); }} aria-label="Previous" className="absolute left-4 rounded-full bg-white/15 p-2.5 text-white"><ChevronLeft className="h-6 w-6" /></button>
              <button type="button" onClick={(e) => { e.stopPropagation(); setLightboxIndex((lightboxIndex + 1) % galleryPhotos.length); }} aria-label="Next" className="absolute right-4 rounded-full bg-white/15 p-2.5 text-white"><ChevronRight className="h-6 w-6" /></button>
            </>
          )}
          <img loading="lazy" src={galleryPhotos[lightboxIndex].src} alt={galleryPhotos[lightboxIndex].caption} className="max-h-[80vh] max-w-[90vw] rounded-2xl object-contain" onClick={(e) => e.stopPropagation()} />
          <p className="rounded-full bg-white/15 px-4 py-1.5 text-xs font-bold text-white">{galleryPhotos[lightboxIndex].caption}</p>
        </div>
      )}
    </div>
    </NgoLangContext.Provider>
  );
};

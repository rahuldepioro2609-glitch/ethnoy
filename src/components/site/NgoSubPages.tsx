// Reusable inner page views for the ELTNOY Institutional NGO Public Website.
// Dynamically styled via --ngo-primary, --ngo-secondary, and --ngo-accent CSS custom properties
// (defaulting to ELTNOY Purple #351078 / #5126A5 and Green #15945B) with UDGI-inspired layout.
import React, { lazy, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Ambulance,
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Brain,
  Briefcase,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Droplets,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  GraduationCap,
  Heart,
  HeartHandshake,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Laptop,
  Leaf,
  Lightbulb,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  Phone,
  QrCode,
  Scissors,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sprout,
  Stethoscope,
  Target,
  TrendingUp,
  Upload,
  UserPlus,
  Users,
  Utensils,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import type { SiteData } from './InstituteSite';
import type { DirectApplyTarget } from './PublicDirectApplyModal';
import { dateText } from '../../utils/settingsView';
import { evaluateFormLimitStatus, resolvePortalControls, type FormLimitEvaluation } from '../../utils/websiteBuilder';
import { ensureRegisteredRazorpayDomain, isGrowIndiaSlug, loadRazorpayCheckoutScript, type NgoRazorpayConfig } from '../../utils/razorpayCheckout';
import { buildUpiUri, formatInrFromPaise, isValidUtr } from '../../utils/subscription';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { useNgoLang, tNgo } from '../../utils/ngoI18n';
import type { ApplyHubLiveRow } from './NgoApplyHubAndTools';
import { GrowIndiaBhartiNotificationCard } from './GrowIndiaBhartiNotificationCard';
import { GrowIndiaScholarshipAdvertisementCard } from './GrowIndiaScholarshipAdvertisementCard';

const NgoScholarshipPortal = lazy(() => import('./NgoScholarshipPortal').then((m) => ({ default: m.NgoScholarshipPortal })));
const NgoPartnershipForm = lazy(() => import('./NgoPartnershipForm').then((m) => ({ default: m.NgoPartnershipForm })));
const NgoVolunteerPortal = lazy(() => import('../ngo/NgoVolunteerPortal').then((m) => ({ default: m.NgoVolunteerPortal })));
const NgoInstitutionalCollaborationForm = lazy(() => import('./NgoInstitutionalCollaborationForm').then((m) => ({ default: m.NgoInstitutionalCollaborationForm })));
const NgoDonationForm = lazy(() => import('./NgoDonationForm').then((m) => ({ default: m.NgoDonationForm })));
const NgoInternshipPage = lazy(() => import('./NgoInternshipPage').then((m) => ({ default: m.NgoInternshipPage })));
const NgoCrowdfundingPage = lazy(() => import('./NgoCrowdfundingPage').then((m) => ({ default: m.NgoCrowdfundingPage })));
const NgoMembershipPage = lazy(() => import('./NgoMembershipPage').then((m) => ({ default: m.NgoMembershipPage })));
const NgoLiveMeetPortal = lazy(() => import('./NgoLiveMeetPortal').then((m) => ({ default: m.NgoLiveMeetPortal })));
const NgoDownloadCenter = lazy(() => import('./NgoDownloadCenter').then((m) => ({ default: m.NgoDownloadCenter })));
const NgoPoliciesPage = lazy(() => import('./NgoPoliciesPage').then((m) => ({ default: m.NgoPoliciesPage })));
const NgoProjectsPage = lazy(() => import('./NgoProjectsPage').then((m) => ({ default: m.NgoProjectsPage })));
const NgoApplyHubPage = lazy(() => import('./NgoApplyHubAndTools').then((m) => ({ default: m.NgoApplyHubPage })));
const NgoUtilityToolsPage = lazy(() => import('./NgoApplyHubAndTools').then((m) => ({ default: m.NgoUtilityToolsPage })));

export type NgoPageId =
  | 'home'
  | 'about'
  | 'our-story'
  | 'vision-mission'
  | 'director-message'
  | 'legal-status'
  | 'board-members'
  | 'our-mission'
  | 'health-mission'
  | 'women-empowerment'
  | 'child-welfare'
  | 'social-welfare'
  | 'rural-development'
  | 'skill-development'
  | 'health-camps'
  | 'food-support'
  | 'community-outreach'
  | 'emergency-relief'
  | 'projects'
  | 'impact'
  | 'free-education'
  | 'scholarship'
  | 'student-login'
  | 'become-member'
  | 'verify-member'
  | 'member-portal'
  | 'live-meet'
  | 'become-partner'
  | 'apply-partnership'
  | 'institutional-collaboration'
  | 'volunteer'
  | 'apply-volunteer'
  | 'volunteer-portal'
  | 'internship'
  | 'apply-job'
  | 'crowdfunding'
  | 'donate'
  | 'downloads'
  | 'policies'
  | 'gallery'
  | 'notices'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'apply-hub'
  | 'utility-tools';

export interface NgoPaymentGatewayConfig {
  upiId: string;
  upiPayeeName: string;
}

export type { NgoRazorpayConfig };

export interface NgoVerifiedStats {
  approvedScholarships: number;
  approvedFreeEducation: number;
  approvedJobs: number;
  approvedMembers: number;
  verifiedVolunteers: number;
  publishedNotices: number;
}

export interface NgoSubPageProps {
  page: Exclude<NgoPageId, 'home'>;
  data: SiteData;
  name: string;
  tagline: string;
  aboutText: string;
  missionText: string;
  visionText: string;
  contactEmail: string;
  contactPhone: string;
  whatsappRaw: string;
  address: string;
  siteSlug?: string;
  mediaUrl: (id: string) => string;
  applyScholarshipHref: string;
  applyFreeEducationHref: string;
  applyJobHref: string;
  becomeMemberHref: string;
  volunteerPortalHref: string;
  applyTargetProps: Record<string, string>;
  projects: Array<{ id: string; title: string; description: string; imageId?: string; linkUrl?: string }>;
  staffMembers: Array<{ id: string; name: string; role?: string; imageId?: string; photoUrl?: string; bio?: string }>;
  impactMetrics: Array<{ value: string; label: string }>;
  verifiedStats: NgoVerifiedStats | null;
  brandingRemoved?: boolean;
  paymentGateway?: NgoPaymentGatewayConfig;
  razorpayConfig?: NgoRazorpayConfig;
  initialDonateAmount?: string;
  donateCampaign?: { id: string; title: string } | null;
  onSelectDonateCampaign?: (campaign: { id: string; title: string } | null) => void;
  initialMemberVerifyId?: string;
  liveUpdates?: Array<{ id: string; title: string; category: string; summary?: string; badgeText?: string; linkUrl?: string; publishedDate: string }>;
  applyHubLiveRows?: ApplyHubLiveRow[];
  onNavigatePage: (page: NgoPageId, presetDonate?: string) => void;
  onOpenLightbox: (index: number) => void;
  onOpenDirectApply?: (target: DirectApplyTarget) => void;
}

const PageHeroBanner: React.FC<{
  icon: React.ReactNode;
  title: string;
  highlight?: string;
  subtitle: string;
  badgeText?: string;
}> = ({ icon, title, highlight, subtitle, badgeText }) => (
  <section
    className="relative overflow-hidden rounded-3xl p-6 text-white shadow-md sm:p-9"
    style={{ background: 'linear-gradient(125deg, var(--ngo-primary, #351078), var(--ngo-secondary, #5126A5) 68%, var(--ngo-accent, #15945B))' }}
  >
    <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div className="flex items-start gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-white/25 bg-white/10 text-emerald-300 shadow-xs">
          {icon}
        </span>
        <div>
          <h1 className="text-2xl font-black leading-tight tracking-tight sm:text-3xl">
            {title} {highlight && <span className="text-emerald-300">{highlight}</span>}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-white/85">{subtitle}</p>
        </div>
      </div>
      {badgeText && (
        <span
          className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold uppercase tracking-wide text-white shadow-sm"
          style={{ backgroundColor: 'var(--ngo-accent, #15945B)' }}
        >
          <Sparkles className="h-3.5 w-3.5" /> {badgeText}
        </span>
      )}
    </div>
  </section>
);

const pickCardPhoto = (title: string, fallback = '/assets/gallery-classroom.jpg'): string => {
  const t = title.toLowerCase();
  if (t.includes('flood')) return '/assets/emergency/flood-relief.jpg';
  if (t.includes('earthquake')) return '/assets/emergency/earthquake-relief.jpg';
  if (t.includes('cyclone')) return '/assets/emergency/cyclone-relief.jpg';
  if (t.includes('fire')) return '/assets/emergency/fire-relief.jpg';
  if (t.includes('landslide')) return '/assets/emergency/landslide-relief.jpg';
  if (t.includes('disaster') || t.includes('emergency')) return '/assets/emergency/disaster-response.jpg';
  if (t.includes('meal') || t.includes('food') || t.includes('nutrition')) return '/assets/emergency/food-water.jpg';
  if (t.includes('sanitary') || t.includes('menstrual') || t.includes('hygiene')) return '/assets/gallery-women.jpg';
  if (t.includes('women') || t.includes('girl') || t.includes('self-help') || t.includes('entrepreneur')) return '/assets/hero-women.jpg';
  if (t.includes('sewing') || t.includes('fashion') || t.includes('livelihood') || t.includes('agriculture') || t.includes('rural')) return '/assets/emergency/livelihood-recovery.jpg';
  if (t.includes('water') || t.includes('sanitation') || t.includes('environment') || t.includes('plantation') || t.includes('tree')) return '/assets/gallery-plantation.jpg';
  if (t.includes('infrastructure') || t.includes('shelter') || t.includes('housing')) return '/assets/emergency/temporary-shelter.jpg';
  if (t.includes('medical') || t.includes('camp') || t.includes('blood') || t.includes('organ') || t.includes('preventive')) return '/assets/gallery-health.jpg';
  if (t.includes('health') || t.includes('elderly') || t.includes('senior') || t.includes('maternal')) return '/assets/hero-health.jpg';
  if (t.includes('scholarship') || t.includes('higher education')) return '/assets/hero-scholarship.jpg';
  if (t.includes('computer') || t.includes('digital') || t.includes('skill') || t.includes('vocational') || t.includes('technical')) return '/assets/gallery-skills.jpg';
  if (t.includes('book') || t.includes('ews') || t.includes('study') || t.includes('coaching')) return '/assets/gallery-books.jpg';
  if (t.includes('child') || t.includes('student') || t.includes('youth') || t.includes('divyang')) return '/assets/mission-students.jpg';
  if (t.includes('school') || t.includes('education') || t.includes('english') || t.includes('literacy')) return '/assets/gallery-classroom.jpg';
  if (t.includes('clothes') || t.includes('blanket') || t.includes('kit')) return '/assets/emergency/clothes-kits.jpg';
  if (t.includes('scout')) return '/assets/emergency/scout-program.jpg';
  if (t.includes('community') || t.includes('outreach') || t.includes('social') || t.includes('welfare')) return '/assets/emergency/relief-team.jpg';
  return fallback;
};

const FourStepStrip: React.FC<{
  title: string;
  steps: Array<{ num: string; label: string; icon: React.ReactNode }>;
  ctaLabel: string;
  ctaHref: string;
  ctaTargetProps?: Record<string, string>;
  onCtaClick?: () => void;
}> = ({ title, steps, ctaLabel, ctaHref, ctaTargetProps = {}, onCtaClick }) => (
  <div className="grid grid-cols-1 items-center gap-4 rounded-2xl border border-[#E4E1EF] bg-white p-5 shadow-xs lg:grid-cols-12">
    <div className="lg:col-span-8">
      <span
        className="inline-block rounded-full px-4 py-1 text-xs font-extrabold text-white"
        style={{ backgroundColor: 'var(--ngo-primary, #351078)' }}
      >
        {title}
      </span>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {steps.map((s) => (
          <div key={s.num} className="flex flex-col items-center rounded-xl border border-[#E4E1EF] bg-[#F7F8FC] p-3 text-center">
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-black text-white"
              style={{ backgroundColor: 'var(--ngo-accent, #15945B)' }}
            >
              {s.num}
            </span>
            <span className="mt-2" style={{ color: 'var(--ngo-primary, #351078)' }}>{s.icon}</span>
            <p className="mt-1.5 text-xs font-bold leading-snug text-[#201A3B]">{s.label}</p>
          </div>
        ))}
      </div>
    </div>
    <div className="flex justify-center lg:col-span-4 lg:justify-end">
      {onCtaClick ? (
        <button
          type="button"
          onClick={onCtaClick}
          style={{ backgroundColor: 'var(--ngo-accent, #15945B)' }}
          className="inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-extrabold text-white shadow-md transition hover:brightness-110"
        >
          {ctaLabel} <ArrowRight className="h-4 w-4 text-white" />
        </button>
      ) : (
        <a
          href={ctaHref}
          {...ctaTargetProps}
          style={{ backgroundColor: 'var(--ngo-accent, #15945B)' }}
          className="inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-extrabold text-white shadow-md transition hover:brightness-110"
        >
          {ctaLabel} <ArrowRight className="h-4 w-4 text-white" />
        </a>
      )}
    </div>
  </div>
);

export const NgoSubPages: React.FC<NgoSubPageProps> = ({
  page,
  data,
  name,
  tagline,
  aboutText,
  missionText,
  visionText,
  contactEmail,
  contactPhone,
  whatsappRaw,
  address,
  siteSlug,
  mediaUrl,
  applyScholarshipHref,
  applyFreeEducationHref,
  applyJobHref,
  becomeMemberHref,
  volunteerPortalHref,
  applyTargetProps,
  projects,
  staffMembers,
  impactMetrics,
  verifiedStats,
  brandingRemoved = false,
  paymentGateway,
  razorpayConfig,
  initialDonateAmount = '',
  donateCampaign = null,
  onSelectDonateCampaign,
  initialMemberVerifyId = '',
  liveUpdates = [],
  applyHubLiveRows = [],
  onNavigatePage,
  onOpenLightbox,
  onOpenDirectApply,
}) => {
  const lang = useNgoLang();
  const t = (key: Parameters<typeof tNgo>[1]) => tNgo(lang, key);

  // About Organisation right-side certificate hover-enlarge & full-screen zoom state
  const [hoveredCertId, setHoveredCertId] = useState<string | null>(null);
  const [zoomCertId, setZoomCertId] = useState<string | null>(null);

  useEffect(() => {
    if (!zoomCertId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomCertId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomCertId]);
  const [activeWelfareIndex, setActiveWelfareIndex] = useState<number>(0);

  // Contact Us form state (wired to POST /api/ngo/:username/contact)
  const [contactForm, setContactForm] = useState({ fullName: '', mobile: '', email: '', subject: 'Scholarship Help', message: '' });
  const [contactBusy, setContactBusy] = useState(false);
  const [contactResult, setContactResult] = useState<{ ok: boolean; text: string } | null>(null);
  const openContactWithSubject = (subject: string) => {
    setContactForm((prev) => ({ ...prev, subject }));
    onNavigatePage('contact');
  };

  // Donate form state (connected 2-step flow -> POST /api/ngo/:username/donate using existing ELTNOY UPI QR gateway)
  const [donateStep, setDonateStep] = useState<1 | 2>(1);
  const [donateForm, setDonateForm] = useState({
    donorName: '',
    mobile: '',
    email: '',
    amountInr: initialDonateAmount,
    purpose: 'Education for All',
    utrNumber: '',
  });
  useEffect(() => {
    if (initialDonateAmount) {
      setDonateForm((prev) => ({ ...prev, amountInr: initialDonateAmount }));
    }
  }, [initialDonateAmount]);
  const [donateBusy, setDonateBusy] = useState(false);
  const [razorpayBusy, setRazorpayBusy] = useState(false);
  const [donateError, setDonateError] = useState<string | null>(null);
  const [donateReceipt, setDonateReceipt] = useState<{
    referenceNumber: string;
    utrNumber: string;
    donorName: string;
    purpose: string;
    amountPaise: number;
    instituteName: string;
    verified?: boolean;
  } | null>(null);

  const hideEltnoyBranding = Boolean(brandingRemoved || data.site.brandingRemoved || isGrowIndiaSlug(siteSlug || data.site.username));
  const activeUpiId = hideEltnoyBranding && isGrowIndiaSlug(siteSlug || data.site.username) ? '' : (paymentGateway?.upiId || '');
  const activeUpiPayee = paymentGateway?.upiPayeeName || name || 'Organization';
  const parsedAmountInr = Number(donateForm.amountInr);
  const donationAmountPaise = donateForm.amountInr.trim() !== '' && Number.isFinite(parsedAmountInr) && parsedAmountInr >= 10 && parsedAmountInr <= 500000
    ? Math.round(parsedAmountInr * 100)
    : 0;
  const donateUpiUri = useMemo(() => {
    if (!activeUpiId || donationAmountPaise <= 0) return '';
    return buildUpiUri({
      upiId: activeUpiId,
      payeeName: activeUpiPayee,
      amountPaise: donationAmountPaise,
      note: `Donate ${(siteSlug || name).slice(0, 20)}`,
    });
  }, [activeUpiId, activeUpiPayee, donationAmountPaise, siteSlug, name]);
  const donateQrSvg = useMemo(() => (donateUpiUri ? generateQrSvgMarkup(donateUpiUri) : ''), [donateUpiUri]);

  const handleDonateProceed = (event: React.FormEvent) => {
    event.preventDefault();
    setDonateError(null);
    if (donationAmountPaise < 1000) {
      setDonateError('Please select or enter a donation amount between ₹10 and ₹5,00,000.');
      return;
    }
    if (donateForm.donorName.trim().length < 2) {
      setDonateError('Please enter your full name to proceed to payment.');
      return;
    }
    setDonateStep(2);
  };

  const handleRazorpayDonate = async () => {
    setDonateError(null);
    if (!siteSlug) {
      setDonateError('Online Razorpay donations are enabled on the live published website.');
      return;
    }
    if (!razorpayConfig?.enabled) {
      setDonateError('Razorpay gateway is not configured on this server yet. Please try again later.');
      return;
    }
    if (donationAmountPaise < 1000) {
      setDonateError('Please select or enter a donation amount between ₹10 and ₹5,00,000.');
      return;
    }
    if (donateForm.donorName.trim().length < 2) {
      setDonateError('Please enter your full name to proceed to payment.');
      return;
    }
    setRazorpayBusy(true);
    try {
      ensureRegisteredRazorpayDomain(siteSlug);
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout SDK. Please check your internet connection and try again.');
      }
      const orderRes = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/donations/razorpay/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donorName: donateForm.donorName.trim(),
          mobile: donateForm.mobile.trim(),
          email: donateForm.email.trim(),
          amountInr: parsedAmountInr,
          purpose: donateForm.purpose,
        }),
      });
      const orderBody = (await orderRes.json().catch(() => ({}))) as {
        orderId?: string;
        keyId?: string;
        amountPaise?: number;
        currency?: string;
        donationCode?: string;
        instituteName?: string;
        error?: string;
      };
      if (!orderRes.ok || !orderBody.orderId || !orderBody.keyId) {
        throw new Error(orderBody.error || 'Could not initialize Razorpay donation order.');
      }
      const rzp = new window.Razorpay({
        key: orderBody.keyId,
        amount: orderBody.amountPaise,
        currency: orderBody.currency || 'INR',
        name: orderBody.instituteName || name,
        description: `Donation — ${donateForm.purpose}`,
        order_id: orderBody.orderId,
        prefill: {
          name: donateForm.donorName.trim(),
          email: donateForm.email.trim() || undefined,
          contact: donateForm.mobile.trim() || undefined,
        },
        theme: { color: '#087A35' },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            const verifyRes = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/donations/razorpay/verify`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
              }),
            });
            const verifyBody = (await verifyRes.json().catch(() => ({}))) as {
              verified?: boolean;
              donation?: {
                referenceNumber: string;
                utrNumber?: string;
                razorpayPaymentId?: string;
                paymentId?: string;
                donorName: string;
                purpose: string;
                amountPaise: number;
                instituteName: string;
              };
              error?: string;
            };
            if (!verifyRes.ok || !verifyBody.verified || !verifyBody.donation) {
              throw new Error(verifyBody.error || 'Razorpay signature verification failed.');
            }
            setDonateReceipt({
              referenceNumber: verifyBody.donation.referenceNumber,
              utrNumber:
                verifyBody.donation.utrNumber ||
                verifyBody.donation.razorpayPaymentId ||
                verifyBody.donation.paymentId ||
                response.razorpay_payment_id ||
                '',
              donorName: verifyBody.donation.donorName,
              purpose: verifyBody.donation.purpose,
              amountPaise: verifyBody.donation.amountPaise,
              instituteName: verifyBody.donation.instituteName,
              verified: true,
            });
          } catch (caught) {
            setDonateError(caught instanceof Error ? caught.message : 'Payment verification failed.');
          } finally {
            setRazorpayBusy(false);
          }
        },
        modal: {
          ondismiss: () => setRazorpayBusy(false),
        },
      });
      rzp.open();
    } catch (caught) {
      setDonateError(caught instanceof Error ? caught.message : 'Could not start Razorpay checkout.');
      setRazorpayBusy(false);
    }
  };

  const handleDonateSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setDonateError(null);
    if (!siteSlug) {
      setDonateError('Donations are enabled on the live published organization website.');
      return;
    }
    if (donationAmountPaise < 1000) {
      setDonateError('Please enter a valid donation amount between ₹10 and ₹5,00,000.');
      return;
    }
    if (!isValidUtr(donateForm.utrNumber)) {
      setDonateError('Please enter a valid 6–40 character alphanumeric UPI UTR / Transaction ID.');
      return;
    }
    setDonateBusy(true);
    try {
      const res = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/donate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donorName: donateForm.donorName.trim(),
          mobile: donateForm.mobile.trim(),
          email: donateForm.email.trim(),
          amountInr: parsedAmountInr,
          purpose: donateForm.purpose,
          utrNumber: donateForm.utrNumber.trim().toUpperCase(),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        donation?: {
          referenceNumber: string;
          utrNumber: string;
          donorName: string;
          purpose: string;
          amountPaise: number;
          instituteName: string;
        };
        error?: string;
      };
      if (!res.ok || !body.donation) {
        throw new Error(body.error || 'Could not record donation.');
      }
      setDonateReceipt(body.donation);
      setDonateForm((prev) => ({ ...prev, utrNumber: '' }));
    } catch (caught) {
      setDonateError(caught instanceof Error ? caught.message : 'Could not record donation.');
    } finally {
      setDonateBusy(false);
    }
  };

  // Certificate verify state (wired to GET /api/ngo/certificates/verify/:code)
  const [certCode, setCertCode] = useState('');
  const [certBusy, setCertBusy] = useState(false);
  const [certResult, setCertResult] = useState<{ valid: boolean; message?: string; certificate?: Record<string, string> } | null>(null);

  const handleContactSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!siteSlug) {
      setContactResult({ ok: false, text: 'Contact form submissions are enabled on the live published website.' });
      return;
    }
    setContactBusy(true);
    setContactResult(null);
    try {
      const res = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contactForm),
      });
      const body = (await res.json().catch(() => ({}))) as { enquiryId?: string; message?: string; error?: string };
      if (!res.ok) throw new Error(body.error || 'Could not submit enquiry.');
      setContactResult({ ok: true, text: `${body.message || 'Enquiry submitted!'} Reference: ${body.enquiryId ?? ''}` });
      setContactForm({ fullName: '', mobile: '', email: '', subject: 'Scholarship Help', message: '' });
    } catch (caught) {
      setContactResult({ ok: false, text: caught instanceof Error ? caught.message : 'Could not submit enquiry.' });
    } finally {
      setContactBusy(false);
    }
  };

  const handleCertVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = certCode.trim().toUpperCase();
    if (!cleaned) return;
    setCertBusy(true);
    setCertResult(null);
    try {
      const res = await fetch(`/api/ngo/certificates/verify/${encodeURIComponent(cleaned)}`);
      const body = (await res.json().catch(() => ({}))) as { valid?: boolean; error?: string; certificate?: Record<string, string> };
      if (!res.ok || !body.valid) {
        setCertResult({ valid: false, message: body.error || 'Certificate code not found.' });
      } else {
        setCertResult({ valid: true, certificate: body.certificate });
      }
    } catch {
      setCertResult({ valid: false, message: 'Unable to verify certificate right now.' });
    } finally {
      setCertBusy(false);
    }
  };

  const portalControls = resolvePortalControls(data.site.builderContent);
  const appCounts = data.programApplicationCounts ?? { scholarship: 0, job: 0, freeEducation: 0 };
  const renderFormClosed = (
    formTitle: string,
    backPage: NgoPageId = 'home',
    customReason?: string,
    badgeText = 'Form Currently Closed',
  ) => (
    <div className="mx-auto max-w-2xl rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
        <Lock className="h-7 w-7" />
      </div>
      <span className="mt-4 inline-flex items-center rounded-full bg-rose-100 px-3 py-1 text-xs font-black uppercase tracking-wider text-rose-700">
        {badgeText}
      </span>
      <h2 className="mt-3 text-xl font-black text-[#0B2545]">{formTitle}</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{customReason || portalControls.closedNotice}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => onNavigatePage('contact')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B2545] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#133866]"
        >
          <Mail className="h-4 w-4" /> Contact Organization
        </button>
        <button
          type="button"
          onClick={() => onNavigatePage(backPage)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" /> Go Back
        </button>
      </div>
    </div>
  );

  const renderLimitBanner = (ev: FormLimitEvaluation) => {
    if (ev.maxApplications === null && !ev.deadline && !ev.onePerApplicant) return null;
    const lowSeats = ev.maxApplications !== null && ev.remaining !== null && ev.remaining <= Math.max(5, Math.ceil(ev.maxApplications * 0.15));
    return (
      <div className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-bold shadow-2xs ${lowSeats ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-emerald-200 bg-emerald-50/80 text-emerald-950'}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase ${lowSeats ? 'bg-amber-200 text-amber-900' : 'bg-emerald-600 text-white'}`}>
            {lowSeats ? 'Limited Seats Left' : 'Applications Open'}
          </span>
          {ev.maxApplications !== null && ev.remaining !== null && (
            <span>{ev.remaining.toLocaleString('en-IN')} of {ev.maxApplications.toLocaleString('en-IN')} seats remaining ({ev.usedCount.toLocaleString('en-IN')} received)</span>
          )}
          {ev.deadline && (
            <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-slate-800 ring-1 ring-slate-200">Last Date: {ev.deadline}</span>
          )}
        </div>
        {ev.onePerApplicant && (
          <span className="text-[11px] font-semibold text-slate-700">1 application per applicant (mobile/email verified)</span>
        )}
      </div>
    );
  };

  // =========================================================================
  // ABOUT US
  // =========================================================================
  if (page === 'about') {
    const orgCertificates: Array<{
      id: string;
      code: string;
      subtitle: string;
      badge: string;
      logoSrc?: string;
      image: string | null;
      pdfUrl?: string;
      cardCls: string;
      badgeBg: string;
    }> = [
      {
        id: 'coi',
        code: 'COI',
        subtitle: '(Certificate of Incorporation)',
        badge: 'COI',
        image: '/assets/cert-coi.jpg',
        cardCls: 'border-amber-300 bg-amber-50/80 hover:border-amber-500',
        badgeBg: 'bg-amber-600 text-white',
      },
      {
        id: '10a',
        code: '10A',
        subtitle: '(Income Tax Act · Form 106)',
        badge: '10A',
        image: '/assets/cert-10a.jpg',
        cardCls: 'border-emerald-300 bg-emerald-50/80 hover:border-emerald-500',
        badgeBg: 'bg-emerald-700 text-white',
      },
      {
        id: '80g',
        code: '80G',
        subtitle: '(Income Tax Act · Form 106)',
        badge: '80G',
        image: '/assets/cert-80g.jpg',
        cardCls: 'border-blue-300 bg-blue-50/80 hover:border-blue-500',
        badgeBg: 'bg-blue-700 text-white',
      },
      {
        id: 'niti-aayog',
        code: 'NITI AAYOG',
        subtitle: 'Registered (NGO Darpan)',
        badge: 'DARPAN',
        image: '/assets/cert-niti-aayog.jpg',
        cardCls: 'border-rose-300 bg-rose-50/80 hover:border-rose-500',
        badgeBg: 'bg-rose-700 text-white',
      },
      {
        id: 'msme-udyam',
        code: 'MSME UDYAM',
        subtitle: 'UDYAM-MP-20-0122570 (Micro)',
        badge: 'MSME',
        image: '/assets/cert-msme.jpg',
        pdfUrl: '/assets/cert-msme.pdf',
        cardCls: 'border-sky-300 bg-sky-50/80 hover:border-sky-500',
        badgeBg: 'bg-[#1E3A8A] text-white',
      },
      {
        id: 'e-anudaan',
        code: 'e-ANUDAAN',
        subtitle: 'MSJE Govt. of India · MP/00060384',
        badge: 'MSJE',
        image: '/assets/cert-eanudaan.jpg',
        pdfUrl: '/assets/cert-eanudaan.pdf',
        cardCls: 'border-indigo-300 bg-indigo-50/80 hover:border-indigo-500',
        badgeBg: 'bg-indigo-700 text-white',
      },
      ...(hideEltnoyBranding
        ? []
        : [
            {
              id: 'eltnoy',
              code: 'ELTNOY',
              subtitle: 'Partnered Initiative',
              badge: 'ELTNOY',
              logoSrc: '/assets/grow-india-logo.svg',
              image: null,
              cardCls: 'border-violet-300 bg-violet-50/80',
              badgeBg: 'bg-violet-700 text-white',
            },
          ]),
    ];
    const activeHoveredCert = orgCertificates.find((c) => c.id === hoveredCertId && c.image) ?? null;
    const activeZoomCert = orgCertificates.find((c) => c.id === zoomCertId && c.image) ?? null;

    return (
      <div className="space-y-6">
        {/* About Organisation Showcase Card + Right-Side Hover-to-Enlarge Certificates */}
        <section className="relative rounded-3xl border border-emerald-100 bg-white p-5 shadow-md sm:p-7">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left & Center: Branding, About Us, Mission/Vision/Objective, Photo Collage & Focus Strip */}
            <div className="space-y-5 lg:col-span-8">
              <div className="flex flex-wrap items-center gap-3">
                <img
                  src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                  alt={name}
                  className="h-14 w-14 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
                />
                <div>
                  <h1 className="text-xl font-black leading-tight text-[#0B2545] sm:text-2xl">{name}</h1>
                  <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-xs font-extrabold text-white">
                    Registered Non-Profit &amp; Social Welfare Foundation
                  </span>
                </div>
              </div>

              <div className="grid gap-5 md:grid-cols-12">
                {/* Left Column: About Us + Mission / Vision / Objective Pills */}
                <div className="space-y-3.5 md:col-span-7">
                  <div className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-4 py-1.5 text-sm font-black text-white shadow-xs">
                    <Building2 className="h-4 w-4 text-[#FF8A00]" /> About Us
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                    {aboutText || `${name} is a non-profit, social development organization committed to building an educated, healthy, and self-reliant society. We work for the welfare of children, youth, women, and underprivileged communities through education, healthcare, skill development and various social empowerment initiatives.`}
                  </p>

                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#087A35] text-white shadow-xs">
                        <Target className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-xs font-black uppercase tracking-wide text-[#087A35]">Our Mission</p>
                        <p className="mt-0.5 text-xs leading-5 text-slate-700">{missionText}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#0284C7] text-white shadow-xs">
                        <Eye className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-xs font-black uppercase tracking-wide text-[#0369A1]">Our Vision</p>
                        <p className="mt-0.5 text-xs leading-5 text-slate-700">
                          {visionText || 'To create an inclusive, educated, healthy, and empowered India where every individual has equal opportunities to grow.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 rounded-2xl border border-orange-200 bg-orange-50/70 p-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FF8A00] text-white shadow-xs">
                        <Users className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-xs font-black uppercase tracking-wide text-[#C2410C]">Our Objective</p>
                        <p className="mt-0.5 text-xs leading-5 text-slate-700">
                          To implement sustainable programs in education, health, women empowerment, skill development, and community welfare for long-term social impact.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Center Visual Collage */} 
                <div className="flex flex-col justify-between gap-3 md:col-span-5">
                  <div className="relative overflow-hidden rounded-3xl border-4 border-emerald-100 bg-emerald-50 shadow-md">
                    <img
                      src="/assets/gallery-books.jpg"
                      alt="Education for All"
                      className="h-56 w-full object-cover sm:h-64"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-gradient-to-t from-[#0B2545]/80 via-[#0B2545]/30 to-transparent p-3">
                      {[
                        { src: '/assets/gallery-health.jpg', alt: 'Free Medical Camp' },
                        { src: '/assets/gallery-plantation.jpg', alt: 'Tree Plantation' },
                        { src: '/assets/gallery-classroom.jpg', alt: 'Classroom Education' },
                      ].map((thumb) => (
                        <img
                          key={thumb.src}
                          src={thumb.src}
                          alt={thumb.alt}
                          className="h-14 w-14 rounded-full border-2 border-white object-cover shadow-md"
                        />
                      ))}
                    </div>
                  </div>

                  {/* 6 Focus Area Mini Icons */}
                  <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 text-center">
                    {[
                      { label: 'Education for All', icon: GraduationCap, color: 'text-[#0B2545]' },
                      { label: 'Health & Medical', icon: Heart, color: 'text-rose-600' },
                      { label: 'Women Empowerment', icon: Users, color: 'text-[#087A35]' },
                      { label: 'Skill Development', icon: Sparkles, color: 'text-[#FF8A00]' },
                      { label: 'Environment', icon: Leaf, color: 'text-emerald-600' },
                      { label: 'Community Welfare', icon: HeartHandshake, color: 'text-purple-700' },
                    ].map((f) => {
                      const FIcon = f.icon;
                      return (
                        <div key={f.label} className="flex flex-col items-center gap-1 rounded-xl bg-white p-2 shadow-2xs">
                          <FIcon className={`h-4 w-4 ${f.color}`} />
                          <span className="text-[10px] font-extrabold leading-tight text-slate-700">{f.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Side Column: Official Certificates with Hover-to-Enlarge Preview */}
            <div
              className="relative space-y-3 lg:col-span-4 lg:border-l lg:border-slate-200 lg:pl-5"
              onMouseLeave={() => setHoveredCertId(null)}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-black uppercase tracking-wide text-[#0B2545]">
                  <ShieldCheck className="h-4 w-4 text-[#087A35]" /> Official Certificates
                </h2>
                <span className="text-[10px] font-bold text-slate-500">Hover / Tap to zoom</span>
              </div>

              <div className="space-y-2.5">
                {orgCertificates.map((cert) => {
                  const hasImage = Boolean(cert.image);
                  const isHovered = hasImage && hoveredCertId === cert.id;
                  return (
                    <button
                      key={cert.id}
                      type="button"
                      onMouseEnter={() => setHoveredCertId(hasImage ? cert.id : null)}
                      onFocus={() => setHoveredCertId(hasImage ? cert.id : null)}
                      onClick={() => { if (hasImage) setZoomCertId(cert.id); }}
                      className={`group flex w-full items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-3 text-left transition ${cert.cardCls} ${hasImage ? 'cursor-pointer' : 'cursor-default'} ${isHovered ? 'scale-[1.02] shadow-md' : 'shadow-2xs'}`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {cert.logoSrc ? (
                          <span className="grid h-10 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-violet-200 bg-white p-1 shadow-xs">
                            <img src={cert.logoSrc} alt={cert.code} className="h-full w-full object-contain" />
                          </span>
                        ) : (
                          <span className={`grid h-10 w-14 shrink-0 place-items-center rounded-xl text-[10px] font-black tracking-tight shadow-xs ${cert.badgeBg}`}>
                            {cert.badge}
                          </span>
                        )}
                        <div className="min-w-0 border-l border-slate-300/80 pl-3">
                          <p className="truncate text-sm font-black leading-tight text-[#0B2545]">{cert.code}</p>
                          <p className="truncate text-[11px] font-semibold text-slate-600">{cert.subtitle}</p>
                        </div>
                      </div>
                      {hasImage && <Eye className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-[#087A35]" />}
                    </button>
                  );
                })}
              </div>

              {/* Enlarged Certificate Preview Popover on Mouse Hover (Desktop) */}
              {activeHoveredCert?.image && (
                <div
                  className="pointer-events-none fixed left-1/2 top-1/2 z-50 hidden max-w-[90vw] -translate-x-1/2 -translate-y-1/2 rounded-3xl border-2 border-[#087A35]/30 bg-white p-3.5 shadow-2xl ring-4 ring-black/15 lg:block"
                  role="tooltip"
                >
                  <div className="mb-2 flex items-center justify-between gap-4 px-1">
                    <div>
                      <p className="text-sm font-black text-[#0B2545]">{activeHoveredCert.code} {activeHoveredCert.subtitle}</p>
                      <p className="text-[11px] font-semibold text-[#087A35]">Verified Official Certificate · Click card for full screen</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${activeHoveredCert.badgeBg}`}>{activeHoveredCert.badge}</span>
                  </div>
                  <img
                    src={activeHoveredCert.image}
                    alt={`${activeHoveredCert.code} Certificate`}
                    className="mx-auto max-h-[75vh] w-auto max-w-[78vw] rounded-2xl border border-slate-200 bg-white object-contain shadow-sm"
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Full-Screen Certificate Modal (Click / Mobile Tap) */}
        {activeZoomCert?.image && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${activeZoomCert.code} Certificate`}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/85 p-4 backdrop-blur-xs"
            onClick={() => setZoomCertId(null)}
          >
            <div className="relative w-full max-w-3xl rounded-3xl bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-black text-[#0B2545]">{activeZoomCert.code} {activeZoomCert.subtitle}</h3>
                  <p className="text-xs font-semibold text-[#087A35]">{name}</p>
                </div>
                <div className="flex items-center gap-2">
                  {activeZoomCert.pdfUrl && (
                    <a
                      href={activeZoomCert.pdfUrl}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#087A35] px-3.5 py-1.5 text-xs font-black text-white shadow-xs hover:bg-[#065F2A]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PDF
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setZoomCertId(null)}
                    aria-label="Close certificate"
                    className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <img
                src={activeZoomCert.image}
                alt={`${activeZoomCert.code} Certificate`}
                className="mx-auto max-h-[78vh] w-auto max-w-full rounded-2xl border border-slate-200 object-contain"
              />
            </div>
          </div>
        )}

        {/* Registration & Governance Summary */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-lg font-black text-[#240B52]">Registration &amp; Governance</h2>
          <dl className="mt-2 grid gap-x-6 divide-y divide-slate-100 text-xs sm:grid-cols-2 sm:divide-y-0">
            <div className="py-2.5"><dt className="font-semibold text-slate-500">Organization Name</dt><dd className="mt-0.5 font-bold text-[#1E1B4B]">{name}</dd></div>
            {data.institute?.registrationNumber && (
              <div className="py-2.5"><dt className="font-semibold text-slate-500">Registration Code</dt><dd className="mt-0.5 font-mono font-bold text-[#15803D]">{data.institute.registrationNumber}</dd></div>
            )}
            {data.institute?.affiliation && (
              <div className="py-2.5"><dt className="font-semibold text-slate-500">Recognition / Affiliation</dt><dd className="mt-0.5 font-bold text-[#1E1B4B]">{data.institute.affiliation}</dd></div>
            )}
            {data.institute?.head && (
              <div className="py-2.5"><dt className="font-semibold text-slate-500">{data.institute.head.designation || 'Director / Head'}</dt><dd className="mt-0.5 font-bold text-[#1E1B4B]">{data.institute.head.name}</dd></div>
            )}
            {address && (
              <div className="py-2.5 sm:col-span-2"><dt className="font-semibold text-slate-500">Registered Office</dt><dd className="mt-0.5 text-slate-700">{address}</dd></div>
            )}
          </dl>
        </section>

        {staffMembers.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-black text-[#240B52]">Leadership, Staff &amp; Committee Members</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {staffMembers.map((m) => {
                const photo = m.imageId ? mediaUrl(m.imageId) : (m.photoUrl?.trim() || '');
                return (
                  <div key={m.id} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    {photo ? (
                      <img loading="lazy" src={photo} alt={m.name} className="h-12 w-12 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-purple-100 text-xs font-black text-[#3B1E8C]">
                        {m.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-[#1E1B4B]">{m.name}</p>
                      {m.role && <p className="truncate text-xs font-semibold text-[#087A35]">{m.role}</p>}
                      {m.bio && <p className="mt-1 line-clamp-3 text-[11px] leading-4 text-slate-600">{m.bio}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    );
  }

  // =========================================================================
  // OUR STORY (About Us — Sub-page #2)
  // =========================================================================
  if (page === 'our-story') {
    const storyMilestones = [
      {
        title: 'The Beginning',
        desc: 'A small step to support needy students.',
        icon: Lightbulb,
        circleBg: 'bg-gradient-to-br from-[#FF9F1C] to-[#EA580C]',
        ringCls: 'ring-orange-200',
      },
      {
        title: 'Expanding Our Work',
        desc: 'Started education, health and awareness programs.',
        icon: Users,
        circleBg: 'bg-gradient-to-br from-[#22C55E] to-[#087A35]',
        ringCls: 'ring-emerald-200',
      },
      {
        title: 'Community Support',
        desc: 'Organized health camps, skill training and social welfare drives.',
        icon: Stethoscope,
        circleBg: 'bg-gradient-to-br from-[#0EA5E9] to-[#0369A1]',
        ringCls: 'ring-sky-200',
      },
      {
        title: 'Growing Impact',
        desc: 'Reached more communities and changed many lives.',
        icon: Sprout,
        circleBg: 'bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9]',
        ringCls: 'ring-purple-200',
      },
      {
        title: 'Towards a Bigger Goal',
        desc: 'Continuously working for an inclusive, healthy and educated India.',
        icon: Users,
        circleBg: 'bg-gradient-to-br from-[#EC4899] to-[#BE185D]',
        ringCls: 'ring-pink-200',
      },
    ];

    return (
      <div className="space-y-6">
        {/* Top Story Showcase: Branding & Story | Photo Collage | Inspiration, Vision & Commitment */}
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-md sm:p-8">
          <div className="grid items-center gap-6 lg:grid-cols-12">
            {/* Left Column: Branding + Our Story Copy */}
            <div className="space-y-4 lg:col-span-4">
              <div className="flex items-center gap-3">
                <img
                  src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                  alt={name}
                  className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
                />
                <div className="min-w-0">
                  <h1 className="text-lg font-black leading-tight text-[#0B2545] sm:text-xl">{name}</h1>
                  <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-extrabold text-white">
                    Education &amp; Social Welfare Foundation
                  </span>
                </div>
              </div>

              <div className="inline-flex items-center gap-2 rounded-full border-l-4 border-[#FF8A00] bg-[#0B2545] px-5 py-2 text-base font-black text-white shadow-sm">
                <span>Our Story</span>
                <Leaf className="h-4 w-4 text-emerald-300" />
              </div>

              <p className="border-l-4 border-[#087A35] pl-4 text-sm leading-7 text-slate-700">
                <strong>{name}</strong> began with a simple yet powerful belief — that education, health and equal opportunity can change lives and build a stronger India. What started as a small initiative to support underprivileged children has today grown into a multi-dimensional social foundation working for education, healthcare, women empowerment and community development across various regions of India.
              </p>
            </div>

            {/* Center Column: Hero Collage + 3 Overlapping Circular Field Photos */}
            <div className="lg:col-span-4">
              <div className="relative overflow-hidden rounded-3xl border-4 border-emerald-100 bg-gradient-to-b from-emerald-50 to-orange-50 shadow-md">
                <div className="h-2 w-full bg-gradient-to-r from-[#FF8A00] via-[#087A35] to-[#0284C7]" />
                <img
                  src="/assets/gallery-books.jpg"
                  alt="Smiling students supported by Grow India"
                  className="h-60 w-full object-cover sm:h-68"
                />
                <div className="flex items-center justify-center gap-3 bg-gradient-to-t from-[#087A35]/15 via-white to-white px-3 py-3">
                  {[
                    { src: '/assets/gallery-health.jpg', alt: 'Free Medical Camp' },
                    { src: '/assets/gallery-plantation.jpg', alt: 'Tree Plantation Drive' },
                    { src: '/assets/gallery-classroom.jpg', alt: 'Classroom Learning' },
                  ].map((thumb) => (
                    <div
                      key={thumb.src}
                      className="-mt-10 h-20 w-20 shrink-0 overflow-hidden rounded-full border-4 border-white bg-white shadow-lg ring-2 ring-[#087A35]/20 sm:h-22 sm:w-22"
                    >
                      <img loading="lazy" src={thumb.src} alt={thumb.alt} className="h-full w-full object-cover" />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Our Inspiration, Our Vision, Our Commitment */}
            <div className="space-y-3.5 lg:col-span-4">
              <div className="flex items-center gap-3.5 rounded-3xl border border-emerald-200 bg-emerald-50/75 p-4 shadow-2xs">
                <span className="grid h-13 w-13 shrink-0 place-items-center rounded-full bg-[#087A35] text-white shadow-sm">
                  <Target className="h-6 w-6" />
                </span>
                <div className="border-l border-emerald-200 pl-3.5">
                  <h2 className="text-base font-black text-[#0B2545]">Our Inspiration</h2>
                  <p className="mt-0.5 text-xs leading-5 text-slate-700">
                    The hope and potential we see in every child, every woman, and every community we serve.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-3xl border border-sky-200 bg-sky-50/75 p-4 shadow-2xs">
                <span className="grid h-13 w-13 shrink-0 place-items-center rounded-full bg-[#0284C7] text-white shadow-sm">
                  <Eye className="h-6 w-6" />
                </span>
                <div className="border-l border-sky-200 pl-3.5">
                  <h2 className="text-base font-black text-[#0B2545]">Our Vision</h2>
                  <p className="mt-0.5 text-xs leading-5 text-slate-700">
                    An educated, healthy, empowered and self-reliant India.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-3xl border border-orange-200 bg-orange-50/75 p-4 shadow-2xs">
                <span className="grid h-13 w-13 shrink-0 place-items-center rounded-full bg-[#FF8A00] text-white shadow-sm">
                  <HeartHandshake className="h-6 w-6" />
                </span>
                <div className="border-l border-orange-200 pl-3.5">
                  <h2 className="text-base font-black text-[#0B2545]">Our Commitment</h2>
                  <p className="mt-0.5 text-xs leading-5 text-slate-700">
                    To work with dedication, transparency and social responsibility for the welfare of society.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom Section: The Journey of Grow India 5-Step Timeline */}
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-gradient-to-b from-white via-[#F9FCF9] to-[#FFF7ED]/60 p-6 shadow-md sm:p-8">
          <div className="flex items-center justify-center gap-2.5 text-center">
            <Leaf className="h-5 w-5 -scale-x-100 text-[#087A35]" />
            <h2 className="rounded-full border-2 border-[#FF8A00]/60 bg-white px-6 py-1.5 text-lg font-black text-[#0B2545] shadow-xs sm:text-xl">
              The Journey of Grow India
            </h2>
            <Leaf className="h-5 w-5 text-[#087A35]" />
          </div>

          <div className="relative mt-8">
            {/* Desktop Gradient Connector Line */}
            <div
              aria-hidden="true"
              className="absolute left-[10%] right-[10%] top-7 hidden h-1.5 rounded-full bg-gradient-to-r from-[#FF8A00] via-[#087A35] via-50% to-[#DB2777] lg:block"
            />

            <div className="relative z-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
              {storyMilestones.map((step, idx) => {
                const StepIcon = step.icon;
                return (
                  <div
                    key={step.title}
                    className="flex flex-col items-center rounded-2xl border border-emerald-100/80 bg-white/95 p-4 text-center shadow-xs transition hover:-translate-y-0.5 hover:shadow-md lg:border-transparent lg:bg-transparent lg:p-2 lg:shadow-none"
                  >
                    <span
                      className={`grid h-14 w-14 place-items-center rounded-full border-4 border-white text-white shadow-md ring-4 ${step.circleBg} ${step.ringCls}`}
                    >
                      <StepIcon className="h-6 w-6" />
                    </span>
                    <span className="mt-2 text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Step 0{idx + 1}
                    </span>
                    <h3 className="mt-0.5 text-sm font-black leading-snug text-[#0B2545]">{step.title}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-600">{step.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Links + Tricolor Accent Bar */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigatePage('about')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/20 bg-white px-5 py-2 text-xs font-extrabold text-[#0B2545] shadow-2xs transition hover:border-[#087A35] hover:text-[#087A35]"
            >
              <Building2 className="h-3.5 w-3.5" /> Our Organisation
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('apply-volunteer')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#087A35] px-5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#06622A]"
            >
              <HeartHandshake className="h-3.5 w-3.5" /> Join Our Journey
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('donate')}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF8A00] to-[#EA580C] px-5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105"
            >
              <Heart className="h-3.5 w-3.5" /> Support Our Mission <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div
            aria-hidden="true"
            className="mt-6 h-2 w-full rounded-full bg-gradient-to-r from-[#FF8A00] via-white to-[#087A35]"
          />
        </section>
      </div>
    );
  }

  // =========================================================================
  // VISION & MISSION (About Us — Sub-page #3)
  // =========================================================================
  if (page === 'vision-mission') {
    const pillars = [
      {
        title: 'Education for All',
        desc: 'Quality and inclusive education for a brighter, equal future.',
        icon: BookOpen,
        cardCls: 'border-sky-200 bg-sky-50/60',
        iconBg: 'bg-sky-100 text-[#0B2545]',
      },
      {
        title: 'Healthcare Support',
        desc: 'Better access to basic healthcare, awareness, and well-being for communities.',
        icon: Stethoscope,
        cardCls: 'border-emerald-200 bg-emerald-50/60',
        iconBg: 'bg-emerald-100 text-[#087A35]',
      },
      {
        title: 'Women Empowerment',
        desc: 'Education, skills, and opportunities to enable women to be independent, confident, and self-reliant.',
        icon: Sparkles,
        cardCls: 'border-orange-200 bg-orange-50/60',
        iconBg: 'bg-orange-100 text-[#EA580C]',
      },
      {
        title: 'Skill Development',
        desc: 'Practical skills and training to enhance employability and livelihood opportunities.',
        icon: Briefcase,
        cardCls: 'border-amber-200 bg-amber-50/60',
        iconBg: 'bg-amber-100 text-[#D97706]',
      },
      {
        title: 'Community Welfare',
        desc: 'Inclusive support for the overall development and well-being of communities.',
        icon: Users,
        cardCls: 'border-indigo-200 bg-indigo-50/60',
        iconBg: 'bg-indigo-100 text-[#1E3A8A]',
      },
      {
        title: 'Sustainability',
        desc: 'People- and environment-friendly initiatives for long-term and lasting impact.',
        icon: Leaf,
        cardCls: 'border-green-200 bg-green-50/60',
        iconBg: 'bg-green-100 text-[#15803D]',
      },
    ];

    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-md sm:p-8">
          <div className="grid gap-7 lg:grid-cols-12">
            {/* Left Column: Branding, Vision & Mission Heading, Intro & Rounded Photo */}
            <div className="flex flex-col justify-between space-y-5 lg:col-span-4">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <img
                    src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                    alt={name}
                    className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
                  />
                  <div className="min-w-0">
                    <h1 className="text-lg font-black leading-tight text-[#0B2545] sm:text-xl">{name}</h1>
                    <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-extrabold text-white">
                      Education &amp; Social Welfare Foundation
                    </span>
                  </div>
                </div>

                <div className="inline-flex items-center gap-2 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-5 py-2 text-base font-black text-white shadow-sm">
                  <Target className="h-4 w-4 text-emerald-300" />
                  <span>Vision &amp; Mission</span>
                </div>

                <div className="h-1 w-24 rounded-full bg-[#087A35]" />

                <p className="text-sm leading-7 text-slate-700">
                  We are a social welfare organization dedicated to creating a stronger and more equitable India by promoting education, healthcare, skill development and inclusive community development for lasting and meaningful change in people&apos;s lives.
                </p>
              </div>

              <div className="relative mx-auto w-full max-w-xs">
                <div className="overflow-hidden rounded-[2.5rem] border-4 border-[#087A35]/80 bg-emerald-50 shadow-lg ring-4 ring-[#FF8A00]/30">
                  <img
                    src="/assets/gallery-books.jpg"
                    alt="Smiling schoolchildren"
                    className="h-52 w-full object-cover"
                  />
                </div>
                <span className="absolute -bottom-2 -right-2 grid h-11 w-11 place-items-center rounded-full border-2 border-white bg-[#087A35] text-white shadow-md">
                  <Leaf className="h-5 w-5" />
                </span>
              </div>
            </div>

            {/* Right Column: Mission & Vision Cards + 6 Pillars + Our Approach */}
            <div className="space-y-6 lg:col-span-8">
              {/* Top Two Cards: Our Mission & Our Vision */}
              <div className="grid gap-5 pt-6 sm:grid-cols-2">
                <div className="relative rounded-3xl border-2 border-emerald-200 bg-gradient-to-b from-emerald-50/90 to-white px-5 pb-6 pt-12 text-center shadow-sm">
                  <span className="absolute left-1/2 top-0 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-emerald-500 bg-white text-[#087A35] shadow-md">
                    <Target className="h-8 w-8" />
                  </span>
                  <span className="inline-block rounded-full bg-emerald-200/80 px-5 py-1 text-base font-black text-[#0B2545]">
                    Our Mission
                  </span>
                  <p className="mt-3.5 text-sm leading-6 text-slate-700">
                    To empower children, youth, women, and underserved communities through education, healthcare, skill development, and social welfare initiatives, creating equal opportunities for a dignified and self-reliant life.
                  </p>
                </div>

                <div className="relative rounded-3xl border-2 border-orange-200 bg-gradient-to-b from-orange-50/90 to-white px-5 pb-6 pt-12 text-center shadow-sm">
                  <span className="absolute left-1/2 top-0 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-[#1D4ED8] bg-white text-[#0B2545] shadow-md">
                    <Eye className="h-8 w-8" />
                  </span>
                  <span className="inline-block rounded-full bg-sky-200/80 px-5 py-1 text-base font-black text-[#0B2545]">
                    Our Vision
                  </span>
                  <p className="mt-3.5 text-sm leading-6 text-slate-700">
                    To build an inclusive, educated, healthy, and empowered India where every individual gets the opportunity to learn, grow, live with dignity, and contribute to society.
                  </p>
                </div>
              </div>

              {/* 6 Focus Pillars Grid */}
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {pillars.map((pillar) => {
                  const PIcon = pillar.icon;
                  return (
                    <div
                      key={pillar.title}
                      className={`flex items-start gap-3 rounded-2xl border p-3.5 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-sm ${pillar.cardCls}`}
                    >
                      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${pillar.iconBg}`}>
                        <PIcon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-xs font-black text-[#0B2545]">{pillar.title}</h2>
                        <p className="mt-1 text-[11px] leading-4 text-slate-600">{pillar.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Our Approach Strip */}
              <div className="flex flex-col overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/70 shadow-xs sm:flex-row sm:items-center">
                <div className="flex shrink-0 items-center gap-2.5 bg-gradient-to-r from-[#0B2545] to-[#1E40AF] px-5 py-3 text-white">
                  <HeartHandshake className="h-5 w-5 text-emerald-300" />
                  <span className="text-sm font-black tracking-wide">Our Approach</span>
                </div>
                <p className="px-5 py-3 text-xs font-bold text-[#0B2545] sm:text-sm">
                  Grassroots action, transparency, community participation, and long-term impact.
                </p>
              </div>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="mt-7 h-2 w-full rounded-full bg-gradient-to-r from-[#087A35] via-[#FF8A00] to-[#0B2545]"
          />
        </section>
      </div>
    );
  }

  // =========================================================================
  // DIRECTOR'S MESSAGE (About Us — Sub-page #4)
  // =========================================================================
  if (page === 'director-message') {
    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-md sm:p-8">
          {/* Top Header Row: Org Branding + Director's Message Pill */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3">
              <img
                src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                alt={name}
                className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
              />
              <div>
                <h1 className="text-lg font-black leading-tight text-[#0B2545] sm:text-xl">{name}</h1>
                <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-extrabold text-white">
                  Education &amp; Social Welfare Foundation
                </span>
              </div>
            </div>

            <div className="inline-flex items-center gap-2.5 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] to-[#1E40AF] px-6 py-2.5 text-base font-black text-white shadow-md sm:text-lg">
              <Award className="h-5 w-5 text-amber-300" />
              <span>Director&apos;s Message</span>
            </div>
          </div>

          {/* Main Body: Left Director Portrait Card + Right Message Letter */}
          <div className="mt-6 grid items-center gap-7 lg:grid-cols-12">
            {/* Left Column: Portrait + Nameplate */}
            <div className="flex flex-col items-center lg:col-span-4">
              <div className="relative w-full max-w-xs">
                <div className="overflow-hidden rounded-[2rem] border-4 border-white bg-slate-100 shadow-xl ring-4 ring-[#087A35]/25">
                  <img
                    src="/assets/team-dharmendra.jpg"
                    alt="Dharmendra Dhakar — Director"
                    className="aspect-[4/5] w-full object-cover object-top"
                  />
                </div>
                <div className="-mt-5 relative z-10 mx-auto w-[92%] rounded-2xl border-b-4 border-[#FF8A00] bg-[#0B2545] px-4 py-3 text-center text-white shadow-lg">
                  <p className="text-lg font-black tracking-tight">Dharmendra Dhakar</p>
                  <div className="mt-0.5 flex items-center justify-center gap-2 text-xs font-bold text-emerald-300">
                    <span className="h-px w-6 bg-white/40" />
                    <span>Director</span>
                    <span className="h-px w-6 bg-white/40" />
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Official Director's Letter */}
            <div className="space-y-4 lg:col-span-8">
              <h2 className="border-l-4 border-[#087A35] pl-3.5 text-lg font-black text-[#0B2545] sm:text-xl">
                Dear Supporters, Partners and Well-wishers,
              </h2>

              <div className="space-y-3.5 text-sm leading-7 text-slate-700">
                <p>
                  It gives me immense pleasure to share the vision and journey of{' '}
                  <strong className="text-[#0B2545]">Grow India Education and Social Welfare Foundation</strong>.
                </p>
                <p>
                  Our foundation is dedicated to creating an inclusive and equitable society where quality education, healthcare, skill development and opportunities for a better life are accessible to every individual, especially to children, youth, women and underprivileged communities.
                </p>
                <p>
                  We firmly believe that real change begins with education, supports with health and skills, and grows stronger through collective participation. With the trust of our partners, volunteers and donors, we are continuously working to reach more people, bring sustainable impact and contribute to the vision of a stronger, healthier and more empowered India.
                </p>
                <p>
                  I sincerely invite you to join us in this meaningful mission of service, empowerment and nation building.
                </p>
              </div>

              {/* Closing Appreciation Banner */}
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-5 py-3.5 shadow-2xs">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#087A35] text-white shadow-xs">
                  <HeartHandshake className="h-5 w-5" />
                </span>
                <p className="border-l border-emerald-300 pl-3.5 text-sm font-black italic text-[#0B2545]">
                  Thank you for your continued support and belief in our mission.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigatePage('vision-mission')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/20 bg-white px-5 py-2 text-xs font-extrabold text-[#0B2545] shadow-2xs transition hover:border-[#087A35] hover:text-[#087A35]"
                >
                  <Target className="h-3.5 w-3.5" /> Vision &amp; Mission
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePage('apply-volunteer')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#087A35] px-5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#06622A]"
                >
                  <HeartHandshake className="h-3.5 w-3.5" /> Join as Volunteer
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePage('donate')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF8A00] to-[#EA580C] px-5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105"
                >
                  <Heart className="h-3.5 w-3.5" /> Support Our Mission <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="mt-7 h-2 w-full rounded-full bg-gradient-to-r from-[#0B2545] via-[#FF8A00] to-[#087A35]"
          />
        </section>
      </div>
    );
  }

  // =========================================================================
  // LEGAL STATUS (About Us — Sub-page #5)
  // =========================================================================
  if (page === 'legal-status') {
    const legalDocs: Array<{
      id: string;
      badge: string;
      title: string;
      desc: string;
      statusLabel: 'Registered' | 'Approved';
      image: string | null;
      pdfUrl?: string;
      rowCls: string;
      badgeBg: string;
    }> = [
      {
        id: 'legal-coi',
        badge: 'COI',
        title: 'COI – Certificate of Incorporation',
        desc: 'Registered under the Companies Act, 2013 (Section 8 – Non-Profit Company).',
        statusLabel: 'Registered',
        image: '/assets/cert-coi.jpg',
        rowCls: 'border-amber-300 bg-amber-50/75',
        badgeBg: 'bg-amber-600 text-white',
      },
      {
        id: 'legal-msme',
        badge: 'MSME',
        title: 'MSME – Udyam Registration',
        desc: 'Registered with the Ministry of Micro, Small and Medium Enterprises, Government of India (Udyam Reg. No.: UDYAM-MP-20-0122570 · Micro Enterprise, Services).',
        statusLabel: 'Registered',
        image: '/assets/cert-msme.jpg',
        pdfUrl: '/assets/cert-msme.pdf',
        rowCls: 'border-sky-300 bg-sky-50/75',
        badgeBg: 'bg-[#1E3A8A] text-white',
      },
      {
        id: 'legal-eanudaan',
        badge: 'MSJE',
        title: 'e-Anudaan – Ministry of Social Justice & Empowerment',
        desc: 'Enrolled on the e-Anudaan portal (MSJE & NIC, Government of India) · NGO ID: MP/00060384.',
        statusLabel: 'Registered',
        image: '/assets/cert-eanudaan.jpg',
        pdfUrl: '/assets/cert-eanudaan.pdf',
        rowCls: 'border-indigo-300 bg-indigo-50/75',
        badgeBg: 'bg-indigo-700 text-white',
      },
      {
        id: 'legal-niti',
        badge: 'DARPAN',
        title: 'NITI Aayog',
        desc: 'Registered with NITI Aayog, Government of India (Unique ID for NGOs/Voluntary Organizations).',
        statusLabel: 'Registered',
        image: '/assets/cert-niti-aayog.jpg',
        rowCls: 'border-rose-300 bg-rose-50/75',
        badgeBg: 'bg-rose-700 text-white',
      },
      {
        id: 'legal-12a',
        badge: '12A',
        title: '12A – Income Tax Exemption',
        desc: 'Approved under Section 12A of the Income Tax Act, 1961 (Exemption from Income Tax on charitable income).',
        statusLabel: 'Approved',
        image: '/assets/cert-10a.jpg',
        rowCls: 'border-emerald-300 bg-emerald-50/75',
        badgeBg: 'bg-[#087A35] text-white',
      },
      {
        id: 'legal-80g',
        badge: '80G',
        title: '80G – Donation Tax Benefit',
        desc: 'Approved under Section 80G of the Income Tax Act, 1961 (Donors are eligible for tax deduction on donations).',
        statusLabel: 'Approved',
        image: '/assets/cert-80g.jpg',
        rowCls: 'border-blue-300 bg-blue-50/75',
        badgeBg: 'bg-blue-700 text-white',
      },
    ];

    const activeHoveredLegal = legalDocs.find((d) => d.id === hoveredCertId && d.image) ?? null;
    const activeZoomLegal = legalDocs.find((d) => d.id === zoomCertId && d.image) ?? null;

    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-md sm:p-8">
          {/* Top Header Row: Org Branding + Legal Status Pill */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3">
              <img
                src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                alt={name}
                className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
              />
              <div>
                <h1 className="text-lg font-black leading-tight text-[#0B2545] sm:text-xl">{name}</h1>
                <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-extrabold text-white">
                  Education &amp; Social Welfare Foundation
                </span>
              </div>
            </div>

            <div className="inline-flex items-center gap-2.5 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] to-[#1E40AF] px-6 py-2.5 text-base font-black text-white shadow-md sm:text-lg">
              <FileText className="h-5 w-5 text-emerald-300" />
              <span>Legal Status</span>
            </div>
          </div>

          {/* Main Body: Left Overview + Compliance Pillars | Right 5 Registration Rows */}
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Left Column: Our Legal Status Card */}
            <div className="flex flex-col justify-between rounded-3xl border border-sky-100 bg-gradient-to-b from-sky-50/80 to-white p-5 shadow-2xs lg:col-span-4">
              <div className="space-y-3.5">
                <h2 className="border-l-4 border-[#087A35] pl-3 text-xl font-black text-[#0B2545]">
                  Our Legal Status
                </h2>
                <p className="text-sm leading-7 text-slate-700">
                  <strong>{name}</strong> is a legally registered non-profit organization working in the field of education, healthcare, skill development and social welfare, and is recognised under relevant Government of India provisions.
                </p>
              </div>

              {/* Stacked Governance Pillars (Registration, Compliance, Transparency, Social Impact) */}
              <div className="mt-6 space-y-2">
                {[
                  { label: 'REGISTRATION', cls: 'from-[#1E40AF] to-[#0B2545]' },
                  { label: 'COMPLIANCE', cls: 'from-[#1D4ED8] to-[#1E3A8A]' },
                  { label: 'TRANSPARENCY', cls: 'from-[#0369A1] to-[#0B2545]' },
                  { label: 'SOCIAL IMPACT', cls: 'from-[#087A35] to-[#065F46]' },
                ].map((pillar) => (
                  <div
                    key={pillar.label}
                    className={`flex items-center justify-between rounded-xl border-l-4 border-[#FF8A00] bg-gradient-to-r px-4 py-2 text-xs font-black tracking-wider text-white shadow-xs ${pillar.cls}`}
                  >
                    <span>{pillar.label}</span>
                    <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: 5 Official Registration Rows (Hover / Click on Registered/Approved button to enlarge) */}
            <div
              className="space-y-3 lg:col-span-8"
              onMouseLeave={() => setHoveredCertId(null)}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B2545]">
                  Official Registrations &amp; Approvals
                </p>
                <span className="text-[11px] font-bold text-[#087A35]">
                  Hover or tap Registered / Approved to view document
                </span>
              </div>

              <div className="space-y-2.5">
                {legalDocs.map((doc) => {
                  const hasImage = Boolean(doc.image);
                  const isHovered = hasImage && hoveredCertId === doc.id;
                  return (
                    <div
                      key={doc.id}
                      className={`flex flex-col justify-between gap-3 rounded-2xl border-2 px-4 py-3.5 transition sm:flex-row sm:items-center ${doc.rowCls} ${isHovered ? 'shadow-md ring-2 ring-[#087A35]/30' : 'shadow-2xs'}`}
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span className={`grid h-11 w-16 shrink-0 place-items-center rounded-xl text-xs font-black tracking-tight shadow-xs ${doc.badgeBg}`}>
                          {doc.badge}
                        </span>
                        <div className="min-w-0 border-l border-slate-300/80 pl-3.5">
                          <h3 className="text-sm font-black leading-snug text-[#0B2545] sm:text-base">{doc.title}</h3>
                          <p className="mt-0.5 text-xs leading-5 text-slate-600">{doc.desc}</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onMouseEnter={() => setHoveredCertId(hasImage ? doc.id : null)}
                        onMouseLeave={() => setHoveredCertId(null)}
                        onFocus={() => setHoveredCertId(hasImage ? doc.id : null)}
                        onBlur={() => setHoveredCertId(null)}
                        onClick={() => { if (hasImage) setZoomCertId(doc.id); }}
                        className={`inline-flex shrink-0 items-center gap-2 self-start rounded-full border border-emerald-300 bg-emerald-100/90 px-4 py-2 text-xs font-black text-[#0B2545] shadow-2xs transition sm:self-center ${hasImage ? 'cursor-pointer hover:scale-105 hover:bg-[#087A35] hover:text-white' : 'cursor-default opacity-85'}`}
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#087A35]" />
                        <span>{doc.statusLabel}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Bottom Compliance Banner */}
              <div className="mt-3 flex items-center gap-3.5 rounded-2xl bg-gradient-to-r from-[#0B2545] via-[#1E3A8A] to-[#0B2545] px-5 py-3.5 text-white shadow-md">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15 text-emerald-300">
                  <ShieldCheck className="h-6 w-6" />
                </span>
                <p className="text-xs font-bold leading-5 sm:text-sm">
                  We are a Government-recognised, compliant and transparent organization committed to social development through education and welfare initiatives.
                </p>
              </div>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="mt-7 h-2 w-full rounded-full bg-gradient-to-r from-[#0B2545] via-[#FF8A00] to-[#087A35]"
          />
        </section>

        {/* Enlarged Certificate Preview Popover on Mouse Hover over Registered / Approved Button */}
        {activeHoveredLegal?.image && (
          <div
            className="pointer-events-none fixed left-1/2 top-1/2 z-50 hidden max-w-[90vw] -translate-x-1/2 -translate-y-1/2 rounded-3xl border-2 border-[#087A35]/30 bg-white p-3.5 shadow-2xl ring-4 ring-black/15 lg:block"
            role="tooltip"
          >
            <div className="mb-2 flex items-center justify-between gap-4 px-1">
              <div>
                <p className="text-sm font-black text-[#0B2545]">{activeHoveredLegal.title}</p>
                <p className="text-[11px] font-semibold text-[#087A35]">Verified Official Document · Click button for full screen</p>
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${activeHoveredLegal.badgeBg}`}>{activeHoveredLegal.badge}</span>
            </div>
            <img
              src={activeHoveredLegal.image}
              alt={`${activeHoveredLegal.title} Certificate`}
              className="mx-auto max-h-[75vh] w-auto max-w-[78vw] rounded-2xl border border-slate-200 bg-white object-contain shadow-sm"
            />
          </div>
        )}

        {/* Full-Screen Certificate Modal (Click / Mobile Tap) */}
        {activeZoomLegal?.image && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${activeZoomLegal.title} Certificate`}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/85 p-4 backdrop-blur-xs"
            onClick={() => setZoomCertId(null)}
          >
            <div className="relative w-full max-w-3xl rounded-3xl bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-black text-[#0B2545]">{activeZoomLegal.title}</h3>
                  <p className="text-xs font-semibold text-[#087A35]">{name}</p>
                </div>
                <div className="flex items-center gap-2">
                  {activeZoomLegal.pdfUrl && (
                    <a
                      href={activeZoomLegal.pdfUrl}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#087A35] px-3.5 py-1.5 text-xs font-black text-white shadow-xs hover:bg-[#065F2A]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PDF
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setZoomCertId(null)}
                    aria-label="Close certificate"
                    className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <img
                src={activeZoomLegal.image}
                alt={`${activeZoomLegal.title} Certificate`}
                className="mx-auto max-h-[78vh] w-auto max-w-full rounded-2xl border border-slate-200 object-contain"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // BOARD MEMBERS (About Us — Sub-page #6)
  // =========================================================================
  if (page === 'board-members') {
    const cardThemes = [
      { card: 'border-amber-300 bg-amber-50/60', ring: 'border-amber-600/70', pill: 'bg-[#FF8A00] text-white' },
      { card: 'border-sky-300 bg-sky-50/60', ring: 'border-[#0284C7]', pill: 'bg-[#0284C7] text-white' },
      { card: 'border-emerald-300 bg-emerald-50/60', ring: 'border-[#087A35]', pill: 'bg-[#087A35] text-white' },
      { card: 'border-purple-300 bg-purple-50/60', ring: 'border-purple-700', pill: 'bg-purple-700 text-white' },
      { card: 'border-blue-300 bg-blue-50/60', ring: 'border-[#1E40AF]', pill: 'bg-[#1E40AF] text-white' },
    ];

    const defaultRoleSummaries = [
      'Overall leadership, strategic planning and organisational development.',
      'Policy direction, program oversight and organizational governance.',
      'Program implementation, partnerships and field coordination.',
      'Project management, community outreach and compliance support.',
      'Project leadership, resource planning and social impact delivery.',
    ];

    const boardList = staffMembers.length > 0
      ? staffMembers.map((m, idx) => ({
          id: m.id,
          name: m.name,
          role: m.role || 'Board Member',
          photo: m.imageId ? mediaUrl(m.imageId) : (m.photoUrl?.trim() || ''),
          summary: m.bio?.trim() || defaultRoleSummaries[idx % defaultRoleSummaries.length],
        }))
      : [
          {
            id: 'bm-1',
            name: 'Deevan Singh Dhakad',
            role: 'National President',
            photo: '/assets/team-deevan.jpg',
            summary: defaultRoleSummaries[0],
          },
          {
            id: 'bm-2',
            name: 'Dharmendra Dhakad',
            role: 'Director · MP',
            photo: '/assets/team-dharmendra.jpg',
            summary: defaultRoleSummaries[1],
          },
          {
            id: 'bm-3',
            name: 'Mahendra Singh Dhakad',
            role: 'Deputy Director · MP',
            photo: '/assets/team-mahendra.jpg',
            summary: defaultRoleSummaries[2],
          },
          {
            id: 'bm-4',
            name: 'Ankit Dhakad',
            role: 'Project Manager · MP',
            photo: '/assets/team-ankit.jpg',
            summary: defaultRoleSummaries[3],
          },
          {
            id: 'bm-5',
            name: 'Mrs. Roshni Jaiswal',
            role: 'Project Head · MP',
            photo: data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg',
            summary: defaultRoleSummaries[4],
          },
        ];

    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-md sm:p-8">
          {/* Top Header: Branding + Our Board Members Pill */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3">
              <img
                src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                alt={name}
                className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
              />
              <div>
                <h1 className="text-lg font-black leading-tight text-[#0B2545] sm:text-xl">{name}</h1>
                <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-extrabold text-white">
                  Education &amp; Social Welfare Foundation
                </span>
              </div>
            </div>

            <div className="inline-flex items-center gap-2.5 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] to-[#1E40AF] px-6 py-2.5 text-base font-black text-white shadow-md sm:text-lg">
              <Users className="h-5 w-5 text-emerald-300" />
              <span>Our Board Members</span>
            </div>
          </div>

          {/* Centered Intro Line */}
          <div className="mx-auto mt-6 flex max-w-4xl items-center justify-center gap-4 text-center">
            <span className="hidden h-0.5 w-14 shrink-0 rounded-full bg-[#087A35] sm:block" />
            <p className="text-xs font-semibold leading-6 text-slate-700 sm:text-sm">
              Our Board Members are committed professionals and social leaders who provide strategic guidance, ensure transparency and drive the mission of{' '}
              <strong className="text-[#0B2545]">{name}</strong>.
            </p>
            <span className="hidden h-0.5 w-14 shrink-0 rounded-full bg-[#087A35] sm:block" />
          </div>

          {/* 5 Pastel Board Member Cards with Real Photos */}
          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {boardList.map((member, idx) => {
              const theme = cardThemes[idx % cardThemes.length];
              return (
                <article
                  key={member.id}
                  className={`flex flex-col items-center rounded-3xl border-2 p-5 text-center shadow-xs transition hover:-translate-y-1 hover:shadow-md ${theme.card}`}
                >
                  <div className={`h-24 w-24 overflow-hidden rounded-full border-[3px] bg-white p-0.5 shadow-sm ${theme.ring}`}>
                    {member.photo ? (
                      <img
                        src={member.photo}
                        alt={member.name}
                        className="h-full w-full rounded-full object-cover object-top"
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center rounded-full bg-slate-100 text-lg font-black text-[#0B2545]">
                        {member.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>

                  <h2 className="mt-4 text-base font-black leading-snug text-[#0B2545]">{member.name}</h2>
                  <span className={`mt-2 inline-block rounded-full px-3.5 py-1 text-[11px] font-extrabold shadow-2xs ${theme.pill}`}>
                    {member.role}
                  </span>
                  <p className="mt-3 line-clamp-4 text-xs leading-5 text-slate-600">{member.summary}</p>
                </article>
              );
            })}
          </div>

          {/* Bottom Governance & Accountability Strip */}
          <div className="mt-7 flex flex-col overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/70 shadow-xs lg:flex-row lg:items-center">
            <div className="flex shrink-0 items-center gap-2.5 bg-gradient-to-r from-[#0B2545] to-[#1E40AF] px-5 py-3.5 text-white">
              <ShieldCheck className="h-5 w-5 text-emerald-300" />
              <span className="text-sm font-black leading-tight">Governance &amp; Accountability</span>
            </div>
            <div className="grid flex-1 grid-cols-2 divide-y divide-emerald-200/70 px-3 py-2 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              {[
                { label: 'Experienced & Diverse Leadership', icon: Users },
                { label: 'Transparent Decision-Making', icon: ShieldCheck },
                { label: 'Policy & Compliance Focus', icon: Award },
                { label: 'Mission-Driven Social Impact', icon: Target },
              ].map((item) => {
                const GIcon = item.icon;
                return (
                  <div key={item.label} className="flex items-center gap-2 px-3 py-2 text-left">
                    <GIcon className="h-5 w-5 shrink-0 text-[#087A35]" />
                    <span className="text-[11px] font-extrabold leading-tight text-[#0B2545]">{item.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            aria-hidden="true"
            className="mt-6 h-2 w-full rounded-full bg-gradient-to-r from-[#0B2545] via-[#FF8A00] to-[#087A35]"
          />
        </section>
      </div>
    );
  }

  // =========================================================================
  // OUR MISSION (Education Mission + Launched Projects + Social Welfare Mission)
  // =========================================================================
  if (page === 'our-mission') {
    const launchedEducationProjects: Array<{
      title: string;
      desc: string;
      icon: React.ComponentType<{ className?: string }>;
      cardCls: string;
      iconCls: string;
      targetPage: NgoPageId;
    }> = [
      {
        title: 'Grow India Scholarship Program',
        desc: 'Financial support for meritorious & needy students.',
        icon: GraduationCap,
        cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/80 to-white hover:border-amber-400',
        iconCls: 'text-[#0B2545]',
        targetPage: 'scholarship',
      },
      {
        title: 'Digital Learning Initiative',
        desc: 'Online learning, study resources and skill-based courses.',
        icon: Laptop,
        cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/80 to-white hover:border-sky-400',
        iconCls: 'text-[#0B2545]',
        targetPage: 'free-education',
      },
      {
        title: 'Community Education Centers',
        desc: 'Quality learning support in rural & underserved areas.',
        icon: Building2,
        cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/80 to-white hover:border-emerald-400',
        iconCls: 'text-[#087A35]',
        targetPage: 'free-education',
      },
      {
        title: 'Girl Education Support',
        desc: 'Education, mentorship and academic assistance for girls.',
        icon: Sparkles,
        cardCls: 'border-pink-200 bg-gradient-to-b from-pink-50/80 to-white hover:border-pink-400',
        iconCls: 'text-[#1E3A8A]',
        targetPage: 'scholarship',
      },
      {
        title: 'Exam Preparation Support',
        desc: 'Guidance & coaching for school, competitive and entrance exams.',
        icon: BookOpen,
        cardCls: 'border-indigo-200 bg-gradient-to-b from-indigo-50/80 to-white hover:border-indigo-400',
        iconCls: 'text-[#1E3A8A]',
        targetPage: 'scholarship',
      },
    ];

    const socialWelfarePillars = [
      {
        title: 'Health & Wellness',
        detail: 'Free medical checkup camps, maternal & child nutrition drives, and preventive healthcare awareness across rural blocks.',
        icon: Stethoscope,
        circleCls: 'bg-[#15803D] text-white',
        ringCls: 'ring-emerald-200',
      },
      {
        title: 'Women Empowerment',
        detail: 'Vocational training, tailoring & digital literacy workshops, and self-help micro-enterprise support for financial independence.',
        icon: Users,
        circleCls: 'bg-[#FF8A00] text-white',
        ringCls: 'ring-orange-200',
      },
      {
        title: 'Child Development',
        detail: 'Holistic nutrition, safe learning spaces, school kits, and mentorship ensuring every child grows with dignity.',
        icon: GraduationCap,
        circleCls: 'bg-[#6D28D9] text-white',
        ringCls: 'ring-purple-200',
      },
      {
        title: 'Skill Development',
        detail: 'Job-ready computer skills, communication training, and career placement support for rural youth.',
        icon: Sprout,
        circleCls: 'bg-[#087A35] text-white',
        ringCls: 'ring-green-200',
      },
      {
        title: 'Support for Underprivileged',
        detail: 'Essential relief kits, winter clothing drives, food security, and direct welfare aid for vulnerable families.',
        icon: Heart,
        circleCls: 'bg-[#0369A1] text-white',
        ringCls: 'ring-sky-200',
      },
      {
        title: 'Inclusion & Equal Opportunity',
        detail: 'Barrier-free access to education, scholarships, and community programs for differently-abled and marginalised citizens.',
        icon: HeartHandshake,
        circleCls: 'bg-[#DB2777] text-white',
        ringCls: 'ring-pink-200',
      },
      {
        title: 'Community Development',
        detail: 'Cleanliness campaigns, tree plantation, rural infrastructure awareness, and participatory village upliftment.',
        icon: Leaf,
        circleCls: 'bg-[#1E40AF] text-white',
        ringCls: 'ring-blue-200',
      },
    ];

    const selectedPillar = socialWelfarePillars[activeWelfareIndex % socialWelfarePillars.length];

    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-lg sm:p-8">
          {/* Decorative Top-Right Tricolor Corner Accent */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-32 w-56 rotate-12 rounded-full bg-gradient-to-r from-[#FF8A00]/20 via-[#087A35]/15 to-transparent blur-xl"
          />

          {/* Top Header Row: Org Logo + Centered Our Mission Pill & Pillar Tagline */}
          <div className="relative z-10 flex flex-col items-start justify-between gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3">
              <img
                src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                alt={name}
                className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
              />
              <div>
                <h1 className="text-lg font-black leading-tight text-[#0B2545] sm:text-xl">{name}</h1>
                <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-extrabold text-white">
                  Education &amp; Social Welfare Foundation
                </span>
              </div>
            </div>

            <div className="flex flex-col items-start lg:items-center">
              <div className="inline-flex items-center gap-3 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] via-[#1E3A8A] to-[#0B2545] px-7 py-2.5 text-lg font-black tracking-tight text-white shadow-md sm:text-xl">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-white/15 text-emerald-300">
                  <Target className="h-5 w-5" />
                </span>
                <span>Our Mission</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-extrabold text-[#0B2545] sm:text-xs">
                <span>Education</span>
                <span className="text-[#087A35]">|</span>
                <span>Empowerment</span>
                <span className="text-[#087A35]">|</span>
                <span>Health</span>
                <span className="text-[#087A35]">|</span>
                <span>Skill</span>
                <span className="text-[#087A35]">|</span>
                <span>Social Development</span>
              </div>
            </div>
          </div>

          {/* Main 12-Col Bento Grid */}
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Left Rail: Mission Statement + Visual Anchor + Direct CTAs */}
            <aside className="flex flex-col justify-between rounded-3xl border border-sky-100 bg-gradient-to-b from-sky-50/85 via-white to-emerald-50/50 p-5 shadow-xs lg:col-span-3">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full border-r-4 border-[#FF8A00] bg-[#0B2545] px-4 py-1.5 text-sm font-black text-white shadow-xs">
                  <Target className="h-4 w-4 text-emerald-300" /> Our Mission
                </div>
                <p className="text-sm font-medium leading-7 text-slate-700">
                  To provide quality education, life skills, healthcare support and equal opportunities for children, youth, women and underprivileged communities through sustainable and impactful programs.
                </p>
              </div>

              {/* Crafted Academic Emblem + Quick Stats */}
              <div className="mt-6 space-y-4">
                <div className="relative overflow-hidden rounded-2xl border border-sky-100 bg-white p-4 text-center shadow-2xs">
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-[#0B2545] via-[#1E3A8A] to-[#087A35] text-amber-300 shadow-md">
                    <GraduationCap className="h-9 w-9" />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-xl bg-emerald-50 px-2 py-2">
                      <p className="text-base font-black text-[#087A35]">5</p>
                      <p className="text-[10px] font-bold text-slate-600">Launched Projects</p>
                    </div>
                    <div className="rounded-xl bg-orange-50 px-2 py-2">
                      <p className="text-base font-black text-[#EA580C]">7</p>
                      <p className="text-[10px] font-bold text-slate-600">Welfare Pillars</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => onNavigatePage('scholarship')}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#087A35] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#06622A]"
                  >
                    Apply for Scholarship <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('donate')}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#EA580C] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105"
                  >
                    <Heart className="h-3.5 w-3.5" /> Support Our Mission
                  </button>
                </div>
              </div>
            </aside>

            {/* Right Stage: Education Mission + Social Welfare Mission */}
            <div className="space-y-6 lg:col-span-9">
              {/* Panel 1: Education Mission + 5 Launched Projects */}
              <div className="rounded-3xl border-2 border-emerald-200/80 bg-white p-5 shadow-xs sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="inline-flex w-fit items-center gap-2.5 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1E40AF] py-1.5 pl-2 pr-5 text-white shadow-sm">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-sky-200">
                      <BookOpen className="h-5 w-5" />
                    </span>
                    <span className="text-base font-black tracking-tight">Education Mission</span>
                  </div>
                  <p className="rounded-2xl border border-sky-100 bg-sky-50/80 px-4 py-2 text-xs font-bold leading-5 text-[#0B2545] sm:max-w-md">
                    Our Education Mission aims to make quality, affordable and accessible education for all.
                  </p>
                </div>

                {/* Centered Green Pill Divider */}
                <div className="my-5 flex items-center gap-3">
                  <span className="h-0.5 flex-1 rounded-full bg-gradient-to-r from-transparent via-[#087A35]/40 to-[#087A35]" />
                  <span className="rounded-full bg-[#087A35] px-5 py-1 text-xs font-black tracking-wide text-white shadow-xs">
                    Launched Projects (Education)
                  </span>
                  <span className="h-0.5 flex-1 rounded-full bg-gradient-to-l from-transparent via-[#087A35]/40 to-[#087A35]" />
                </div>

                {/* 5 Launched Education Project Cards */}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
                  {launchedEducationProjects.map((proj) => {
                    const PIcon = proj.icon;
                    return (
                      <button
                        key={proj.title}
                        type="button"
                        onClick={() => onNavigatePage(proj.targetPage)}
                        className={`group flex flex-col items-center justify-between rounded-2xl border-2 p-3 text-center shadow-2xs transition duration-200 hover:-translate-y-1 hover:shadow-md ${proj.cardCls}`}
                      >
                        <div className="flex w-full flex-col items-center">
                          <div className="relative h-20 w-full overflow-hidden rounded-xl border border-white/80 bg-slate-100 shadow-2xs">
                            <img
                              src={pickCardPhoto(proj.title, '/assets/gallery-classroom.jpg')}
                              alt={proj.title}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                              loading="lazy"
                              decoding="async"
                            />
                            <span className={`absolute bottom-1 right-1 grid h-7 w-7 place-items-center rounded-lg bg-white/95 shadow ${proj.iconCls}`}>
                              <PIcon className="h-4 w-4" />
                            </span>
                          </div>
                          <h2 className="mt-2.5 text-xs font-black leading-snug text-[#0B2545]">{proj.title}</h2>
                          <p className="mt-1.5 text-[11px] leading-4 text-slate-600">{proj.desc}</p>
                        </div>
                        <span className="mt-4 inline-flex items-center gap-1 rounded-full bg-[#087A35] px-3.5 py-1 text-[11px] font-extrabold text-white shadow-2xs transition group-hover:bg-[#06622A]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Launched
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Panel 2: Social Welfare Mission + 7 Interactive Pillars */}
              <div className="rounded-3xl border-2 border-emerald-200/80 bg-white p-5 shadow-xs sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="inline-flex w-fit items-center gap-2.5 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1E40AF] py-1.5 pl-2 pr-5 text-white shadow-sm">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-emerald-300">
                      <HeartHandshake className="h-5 w-5" />
                    </span>
                    <span className="text-base font-black tracking-tight">Social Welfare Mission</span>
                  </div>
                  <p className="rounded-2xl border border-sky-100 bg-sky-50/80 px-4 py-2 text-xs font-bold leading-5 text-[#0B2545] sm:max-w-md">
                    To work for the overall welfare, well-being and empowerment of individuals and communities.
                  </p>
                </div>

                {/* 7 Interactive Social Welfare Pillar Tiles */}
                <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-7">
                  {socialWelfarePillars.map((pillar, idx) => {
                    const WIcon = pillar.icon;
                    const isSelected = idx === activeWelfareIndex % socialWelfarePillars.length;
                    return (
                      <button
                        key={pillar.title}
                        type="button"
                        onClick={() => setActiveWelfareIndex(idx)}
                        className={`group flex flex-col items-center rounded-2xl border p-3 text-center transition ${isSelected ? 'border-[#087A35] bg-emerald-50/80 shadow-sm ring-2 ring-[#087A35]/20' : 'border-slate-100 bg-slate-50/50 hover:border-emerald-200 hover:bg-white hover:shadow-2xs'}`}
                      >
                        <span className={`grid h-12 w-12 place-items-center rounded-full shadow-sm ring-4 transition group-hover:scale-105 ${pillar.circleCls} ${pillar.ringCls}`}>
                          <WIcon className="h-6 w-6" />
                        </span>
                        <span className="mt-2.5 text-[11px] font-black leading-tight text-[#0B2545]">
                          {pillar.title}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Live Interactive Pillar Focus Callout */}
                {selectedPillar && (
                  <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-[#F4FAF6] via-white to-[#FFF7ED]/70 px-4 py-3.5 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <p className="text-xs font-black uppercase tracking-wider text-[#087A35]">
                        Active Focus · {selectedPillar.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-5 text-slate-700">{selectedPillar.detail}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigatePage('apply-volunteer')}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#087A35]/30 bg-white px-3.5 py-1.5 text-[11px] font-extrabold text-[#087A35] hover:bg-emerald-50"
                      >
                        Volunteer
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigatePage('impact')}
                        className="inline-flex items-center gap-1 rounded-full bg-[#0B2545] px-3.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#1E3A8A]"
                      >
                        View Impact <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Tricolor Accent Wave */}
          <div
            aria-hidden="true"
            className="mt-7 h-2 w-full rounded-full bg-gradient-to-r from-[#0B2545] via-[#FF8A00] to-[#087A35]"
          />
        </section>
      </div>
    );
  }

  // =========================================================================
  // DEDICATED MISSION PAGES (Health, Women Empowerment, Child Welfare, Social Welfare)
  // =========================================================================
  if (
    page === 'health-mission' ||
    page === 'women-empowerment' ||
    page === 'child-welfare' ||
    page === 'social-welfare' ||
    page === 'rural-development'
  ) {
    type DedicatedMissionId =
      | 'health-mission'
      | 'women-empowerment'
      | 'child-welfare'
      | 'social-welfare'
      | 'rural-development';
    interface DedicatedMissionConfig {
      title: string;
      tagline: string[];
      ribbonCls: string;
      ribbonIcon: React.ComponentType<{ className?: string }>;
      ribbonIconCls: string;
      leftHeading: string;
      leftHeadingCls: string;
      leftBgCls: string;
      missionStatement: string;
      focusLabel: string;
      focusIcon: React.ComponentType<{ className?: string }>;
      focusSummary: string;
      projectsPillLabel: string;
      projects: Array<{
        title: string;
        desc: string;
        icon: React.ComponentType<{ className?: string }>;
        cardCls: string;
        iconBgCls: string;
        iconCls: string;
        targetPage: NgoPageId;
      }>;
      goalsLabel: string;
      goalsIcon: React.ComponentType<{ className?: string }>;
      goals: Array<{
        title: string;
        icon: React.ComponentType<{ className?: string }>;
        iconCls: string;
      }>;
      visualType: 'health' | 'women' | 'child' | 'social' | 'rural';
      primaryCtaLabel: string;
      primaryCtaPage: NgoPageId;
    }

    const missionConfigs: Record<DedicatedMissionId, DedicatedMissionConfig> = {
      'health-mission': {
        title: 'Health Mission',
        tagline: ['A Healthy Community for a Stronger and Empowered India'],
        ribbonCls: 'from-[#0B2545] via-[#1D4ED8] to-[#0B2545]',
        ribbonIcon: Activity,
        ribbonIconCls: 'text-rose-300',
        leftHeading: 'Our Health Mission',
        leftHeadingCls: 'bg-gradient-to-r from-[#0B2545] to-[#1D4ED8]',
        leftBgCls: 'border-sky-200/80 from-sky-50/90 via-white to-rose-50/40',
        missionStatement:
          'To ensure accessible, affordable and quality healthcare services for every individual, especially for children, women and underprivileged communities.',
        focusLabel: 'Our Health Mission Focus',
        focusIcon: Stethoscope,
        focusSummary: 'Preventive care, early detection, basic treatment, health awareness and community well-being.',
        projectsPillLabel: 'Launched Projects (Health)',
        projects: [
          {
            title: 'Mobile Health Camp',
            desc: 'Free health check-up, basic treatment and medicine distribution in rural & urban areas.',
            icon: Ambulance,
            cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/85 to-white hover:border-amber-400',
            iconBgCls: 'bg-rose-50',
            iconCls: 'text-rose-600',
            targetPage: 'volunteer',
          },
          {
            title: 'Health Screening Program',
            desc: 'Regular screening for anaemia, diabetes, BP and common diseases.',
            icon: Stethoscope,
            cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/85 to-white hover:border-sky-400',
            iconBgCls: 'bg-sky-100/80',
            iconCls: 'text-[#0B2545]',
            targetPage: 'impact',
          },
          {
            title: 'Mother & Child Health',
            desc: 'Nutrition, vaccination, prenatal care and child wellness support.',
            icon: Heart,
            cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/85 to-white hover:border-emerald-400',
            iconBgCls: 'bg-pink-50',
            iconCls: 'text-pink-600',
            targetPage: 'child-welfare',
          },
          {
            title: 'Mental Health Awareness',
            desc: 'Counselling, awareness sessions and emotional well-being support for students and youth.',
            icon: Brain,
            cardCls: 'border-purple-200 bg-gradient-to-b from-purple-50/85 to-white hover:border-purple-400',
            iconBgCls: 'bg-purple-100/80',
            iconCls: 'text-purple-700',
            targetPage: 'contact',
          },
          {
            title: 'Blood Donation & Health Support',
            desc: 'Blood donation drives, emergency support and healthcare assistance for the needy.',
            icon: Droplets,
            cardCls: 'border-blue-200 bg-gradient-to-b from-blue-50/85 to-white hover:border-blue-400',
            iconBgCls: 'bg-red-50',
            iconCls: 'text-red-600',
            targetPage: 'volunteer',
          },
        ],
        goalsLabel: 'Our Health Goals',
        goalsIcon: Target,
        goals: [
          { title: 'Improve Community Health', icon: Users, iconCls: 'text-[#087A35]' },
          { title: 'Promote Preventive Healthcare', icon: ShieldCheck, iconCls: 'text-[#087A35]' },
          { title: 'Ensure Women & Child Wellness', icon: Sprout, iconCls: 'text-[#16A34A]' },
          { title: 'Spread Health Awareness', icon: Activity, iconCls: 'text-[#1D4ED8]' },
          { title: 'Support the Needy with Care', icon: HeartHandshake, iconCls: 'text-[#087A35]' },
        ],
        visualType: 'health',
        primaryCtaLabel: 'Support Health Camps',
        primaryCtaPage: 'donate',
      },
      'women-empowerment': {
        title: 'Women Empowerment Mission',
        tagline: ['Empowered Women', 'Stronger Families', 'Inclusive Society', 'Progressive India'],
        ribbonCls: 'from-[#581C87] via-[#7E22CE] to-[#4C1D95]',
        ribbonIcon: Sparkles,
        ribbonIconCls: 'text-fuchsia-200',
        leftHeading: 'Our Women Empowerment Mission',
        leftHeadingCls: 'bg-gradient-to-r from-[#581C87] to-[#7E22CE]',
        leftBgCls: 'border-purple-200/80 from-purple-50/85 via-white to-pink-50/40',
        missionStatement:
          'To enable, support and empower women through education, skills, health, financial independence and equal opportunities for a dignified and self-reliant life.',
        focusLabel: 'Our Focus Areas',
        focusIcon: Target,
        focusSummary: 'Education, Skill, Health, Safety and Leadership for Women’s Complete Empowerment.',
        projectsPillLabel: 'Launched Projects (Women Empowerment)',
        projects: [
          {
            title: 'Women Education Support',
            desc: 'Scholarship, admission guidance and continued education for girls and women.',
            icon: GraduationCap,
            cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/85 to-white hover:border-amber-400',
            iconBgCls: 'bg-purple-50',
            iconCls: 'text-purple-800',
            targetPage: 'scholarship',
          },
          {
            title: 'Skill Development for Women',
            desc: 'Vocational, digital and job-oriented training to build financial independence.',
            icon: Laptop,
            cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/85 to-white hover:border-sky-400',
            iconBgCls: 'bg-sky-100/80',
            iconCls: 'text-[#0B2545]',
            targetPage: 'free-education',
          },
          {
            title: 'Women Entrepreneurship Support',
            desc: 'Training, mentoring and small business support for self-employment.',
            icon: Wallet,
            cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/85 to-white hover:border-emerald-400',
            iconBgCls: 'bg-emerald-100/80',
            iconCls: 'text-[#087A35]',
            targetPage: 'projects',
          },
          {
            title: 'Women Health & Wellness Program',
            desc: 'Awareness, screening, menstrual health and preventive healthcare support.',
            icon: Heart,
            cardCls: 'border-pink-200 bg-gradient-to-b from-pink-50/85 to-white hover:border-pink-400',
            iconBgCls: 'bg-rose-50',
            iconCls: 'text-rose-600',
            targetPage: 'health-mission',
          },
          {
            title: 'Safety & Legal Awareness',
            desc: 'Awareness on women’s rights, legal support and safety & protection initiatives.',
            icon: ShieldCheck,
            cardCls: 'border-purple-200 bg-gradient-to-b from-purple-50/85 to-white hover:border-purple-400',
            iconBgCls: 'bg-purple-100/80',
            iconCls: 'text-purple-700',
            targetPage: 'contact',
          },
        ],
        goalsLabel: 'Our Impact Goals',
        goalsIcon: TrendingUp,
        goals: [
          { title: 'More Educated Women', icon: GraduationCap, iconCls: 'text-[#087A35]' },
          { title: 'More Self-Reliant Women', icon: Users, iconCls: 'text-[#087A35]' },
          { title: 'More Women Entrepreneurs', icon: Wallet, iconCls: 'text-[#16A34A]' },
          { title: 'Healthier Women & Families', icon: Heart, iconCls: 'text-rose-600' },
          { title: 'Greater Women Leadership in Society', icon: Award, iconCls: 'text-[#087A35]' },
        ],
        visualType: 'women',
        primaryCtaLabel: 'Support Women Programs',
        primaryCtaPage: 'donate',
      },
      'child-welfare': {
        title: 'Child Welfare Mission',
        tagline: ['For the Protection, Education, Health and Holistic Development of Every Child'],
        ribbonCls: 'from-[#0B2545] via-[#1E40AF] to-[#0B2545]',
        ribbonIcon: Users,
        ribbonIconCls: 'text-amber-300',
        leftHeading: 'Our Child Welfare Mission',
        leftHeadingCls: 'bg-gradient-to-r from-[#0B2545] to-[#1D4ED8]',
        leftBgCls: 'border-sky-200/80 from-sky-50/90 via-white to-amber-50/40',
        missionStatement:
          'To ensure the overall well-being, protection, education, health and bright future of every child, especially those from vulnerable and underprivileged communities.',
        focusLabel: 'Our Focus Areas',
        focusIcon: Target,
        focusSummary: 'Education | Protection | Health | Nutrition | Development | Rights & Inclusion',
        projectsPillLabel: 'Launched Projects (Child Welfare)',
        projects: [
          {
            title: 'Child Education Support',
            desc: 'Scholarship, school admission guidance and learning support for needy children.',
            icon: GraduationCap,
            cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/85 to-white hover:border-amber-400',
            iconBgCls: 'bg-blue-50',
            iconCls: 'text-[#1D4ED8]',
            targetPage: 'scholarship',
          },
          {
            title: 'Child Health & Nutrition',
            desc: 'Health check-ups, vaccination, nutrition support and awareness for child wellness.',
            icon: Heart,
            cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/85 to-white hover:border-sky-400',
            iconBgCls: 'bg-rose-50',
            iconCls: 'text-rose-600',
            targetPage: 'health-mission',
          },
          {
            title: 'Child Protection & Safety',
            desc: 'Awareness, counselling and support against abuse, exploitation and child labour.',
            icon: ShieldCheck,
            cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/85 to-white hover:border-emerald-400',
            iconBgCls: 'bg-emerald-100/80',
            iconCls: 'text-[#087A35]',
            targetPage: 'contact',
          },
          {
            title: 'Early Childhood Development',
            desc: 'Learning, life skills and personality development programs for holistic growth.',
            icon: BookOpen,
            cardCls: 'border-pink-200 bg-gradient-to-b from-pink-50/85 to-white hover:border-pink-400',
            iconBgCls: 'bg-purple-50',
            iconCls: 'text-purple-700',
            targetPage: 'free-education',
          },
          {
            title: 'Inclusive & Equal Opportunity',
            desc: 'Support for differently-abled, orphaned and marginalized children for equal growth.',
            icon: Users,
            cardCls: 'border-purple-200 bg-gradient-to-b from-purple-50/85 to-white hover:border-purple-400',
            iconBgCls: 'bg-orange-50',
            iconCls: 'text-[#EA580C]',
            targetPage: 'social-welfare',
          },
        ],
        goalsLabel: 'Our Impact Goals',
        goalsIcon: TrendingUp,
        goals: [
          { title: 'More Educated Children', icon: GraduationCap, iconCls: 'text-[#1D4ED8]' },
          { title: 'Healthier & Nutritionally Secure Children', icon: Heart, iconCls: 'text-rose-600' },
          { title: 'Safer & Protected Children', icon: ShieldCheck, iconCls: 'text-[#087A35]' },
          { title: 'Inclusive Opportunities for Every Child', icon: Users, iconCls: 'text-[#1E40AF]' },
          { title: 'Holistic Development & Bright Future', icon: Sprout, iconCls: 'text-[#16A34A]' },
        ],
        visualType: 'child',
        primaryCtaLabel: 'Support a Child',
        primaryCtaPage: 'donate',
      },
      'social-welfare': {
        title: 'Social Welfare Mission',
        tagline: ['Serving Society', 'Supporting the Needy', 'Building an Inclusive India'],
        ribbonCls: 'from-[#0B2545] via-[#1E3A8A] to-[#0B2545]',
        ribbonIcon: HeartHandshake,
        ribbonIconCls: 'text-emerald-300',
        leftHeading: 'Our Social Welfare Mission',
        leftHeadingCls: 'bg-gradient-to-r from-[#0B2545] to-[#1D4ED8]',
        leftBgCls: 'border-sky-200/80 from-sky-50/90 via-white to-emerald-50/40',
        missionStatement:
          'To work for the welfare, empowerment and inclusive development of the underprivileged sections of society through need-based, sustainable and community-driven initiatives.',
        focusLabel: 'Our Focus Areas',
        focusIcon: Target,
        focusSummary: 'To create equal opportunities, social support and a better quality of life for all.',
        projectsPillLabel: 'Launched Projects (Social Welfare)',
        projects: [
          {
            title: 'Food & Nutrition Support',
            desc: 'Food distribution, nutrition support and community meals for the needy.',
            icon: Utensils,
            cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/85 to-white hover:border-amber-400',
            iconBgCls: 'bg-orange-50',
            iconCls: 'text-[#EA580C]',
            targetPage: 'donate',
          },
          {
            title: 'Shelter & Basic Support',
            desc: 'Support for homeless, destitute and crisis-affected individuals and families.',
            icon: Home,
            cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/85 to-white hover:border-sky-400',
            iconBgCls: 'bg-blue-50',
            iconCls: 'text-[#0B2545]',
            targetPage: 'volunteer',
          },
          {
            title: 'Livelihood & Self-Reliance',
            desc: 'Skill training, employment support and income generation for economically weaker families.',
            icon: Sprout,
            cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/85 to-white hover:border-emerald-400',
            iconBgCls: 'bg-emerald-100/80',
            iconCls: 'text-[#087A35]',
            targetPage: 'projects',
          },
          {
            title: 'Support for Divyangjan',
            desc: 'Educational, assistive and livelihood support for persons with disabilities.',
            icon: HeartHandshake,
            cardCls: 'border-pink-200 bg-gradient-to-b from-pink-50/85 to-white hover:border-pink-400',
            iconBgCls: 'bg-rose-50',
            iconCls: 'text-rose-600',
            targetPage: 'contact',
          },
          {
            title: 'Community Development',
            desc: 'Cleanliness, awareness, basic infrastructure and overall development of rural and urban communities.',
            icon: Users,
            cardCls: 'border-purple-200 bg-gradient-to-b from-purple-50/85 to-white hover:border-purple-400',
            iconBgCls: 'bg-purple-100/80',
            iconCls: 'text-purple-700',
            targetPage: 'impact',
          },
        ],
        goalsLabel: 'Our Impact Goals',
        goalsIcon: TrendingUp,
        goals: [
          { title: 'Stronger Communities', icon: Users, iconCls: 'text-[#087A35]' },
          { title: 'Support to Vulnerable Groups', icon: Heart, iconCls: 'text-rose-600' },
          { title: 'Inclusive & Sustainable Growth', icon: Sprout, iconCls: 'text-[#16A34A]' },
          { title: 'Better Quality of Life', icon: Sparkles, iconCls: 'text-[#1D4ED8]' },
          { title: 'Social Justice & Equal Opportunity', icon: HeartHandshake, iconCls: 'text-[#EA580C]' },
        ],
        visualType: 'social',
        primaryCtaLabel: 'Support Social Welfare',
        primaryCtaPage: 'donate',
      },
      'rural-development': {
        title: 'Rural Development Mission',
        tagline: ['Sustainable Villages', 'Stronger Communities', 'Self-Reliant Rural India'],
        ribbonCls: 'from-[#0B2545] via-[#1D4ED8] to-[#0B2545]',
        ribbonIcon: Home,
        ribbonIconCls: 'text-emerald-300',
        leftHeading: 'Our Rural Development Mission',
        leftHeadingCls: 'bg-gradient-to-r from-[#0B2545] to-[#1D4ED8]',
        leftBgCls: 'border-emerald-200/80 from-sky-50/85 via-white to-emerald-50/50',
        missionStatement:
          'To empower rural communities through education, livelihood, infrastructure, skill development and sustainable development for self-reliant, healthy and prosperous villages.',
        focusLabel: 'Our Focus Areas',
        focusIcon: Target,
        focusSummary: 'Holistic and inclusive development of rural areas for better livelihood, infrastructure and quality of life.',
        projectsPillLabel: 'Launched Projects (Rural Development)',
        projects: [
          {
            title: 'Rural Education & Digital Learning',
            desc: 'Quality education, digital access and learning support in villages.',
            icon: BookOpen,
            cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/85 to-white hover:border-amber-400',
            iconBgCls: 'bg-blue-50',
            iconCls: 'text-[#0B2545]',
            targetPage: 'free-education',
          },
          {
            title: 'Sustainable Agriculture Support',
            desc: 'Modern farming, soil health, irrigation support and farmer training programs.',
            icon: Sprout,
            cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/85 to-white hover:border-sky-400',
            iconBgCls: 'bg-emerald-50',
            iconCls: 'text-[#087A35]',
            targetPage: 'projects',
          },
          {
            title: 'Rural Skill & Livelihood',
            desc: 'Skill training, local employment and self-employment opportunities.',
            icon: Briefcase,
            cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/85 to-white hover:border-emerald-400',
            iconBgCls: 'bg-sky-100/80',
            iconCls: 'text-[#0B2545]',
            targetPage: 'apply-job',
          },
          {
            title: 'Clean Water & Sanitation',
            desc: 'Safe drinking water, cleanliness drives and hygiene facilities in rural areas.',
            icon: Droplets,
            cardCls: 'border-pink-200 bg-gradient-to-b from-pink-50/85 to-white hover:border-pink-400',
            iconBgCls: 'bg-sky-50',
            iconCls: 'text-[#1D4ED8]',
            targetPage: 'health-mission',
          },
          {
            title: 'Rural Infrastructure Development',
            desc: 'Support for roads, electricity, digital connectivity and basic community infrastructure.',
            icon: Home,
            cardCls: 'border-purple-200 bg-gradient-to-b from-purple-50/85 to-white hover:border-purple-400',
            iconBgCls: 'bg-emerald-50',
            iconCls: 'text-[#087A35]',
            targetPage: 'impact',
          },
        ],
        goalsLabel: 'Our Impact Goals',
        goalsIcon: TrendingUp,
        goals: [
          { title: 'Empowered Rural Communities', icon: Users, iconCls: 'text-[#087A35]' },
          { title: 'Higher Rural Incomes', icon: Leaf, iconCls: 'text-[#EA580C]' },
          { title: 'Better Health & Hygiene', icon: Heart, iconCls: 'text-rose-600' },
          { title: 'Sustainable Agriculture & Resources', icon: Sprout, iconCls: 'text-[#16A34A]' },
          { title: 'Developed & Self-Reliant Villages', icon: Home, iconCls: 'text-[#1D4ED8]' },
        ],
        visualType: 'rural',
        primaryCtaLabel: 'Support Rural Villages',
        primaryCtaPage: 'donate',
      },
    };

    const cfg = missionConfigs[page];
    const RibbonIcon = cfg.ribbonIcon;
    const FocusIcon = cfg.focusIcon;
    const GoalsIcon = cfg.goalsIcon;

    const missionTabs: Array<{ id: NgoPageId; label: string }> = [
      { id: 'our-mission', label: 'Education Mission' },
      { id: 'health-mission', label: 'Health Mission' },
      { id: 'women-empowerment', label: 'Women Empowerment' },
      { id: 'child-welfare', label: 'Child Welfare' },
      { id: 'social-welfare', label: 'Social Welfare' },
      { id: 'rural-development', label: 'Rural Development' },
    ];

    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-lg sm:p-8">
          {/* Decorative Top-Right Tricolor Corner Accent */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-32 w-56 rotate-12 rounded-full bg-gradient-to-r from-[#FF8A00]/20 via-[#087A35]/15 to-transparent blur-xl"
          />

          {/* Top Header Row: Org Identity + Centered Mission Ribbon & Tagline */}
          <div className="relative z-10 flex flex-col items-start justify-between gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3">
              <img
                src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                alt={name}
                className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
              />
              <div>
                <h1 className="text-lg font-black leading-tight text-[#0B2545] sm:text-xl">{name}</h1>
                <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-extrabold text-white">
                  Education &amp; Social Welfare Foundation
                </span>
              </div>
            </div>

            <div className="flex flex-col items-start lg:items-center">
              <div
                className={`inline-flex items-center gap-3 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r px-6 py-2.5 text-lg font-black tracking-tight text-white shadow-md sm:px-7 sm:text-xl ${cfg.ribbonCls}`}
              >
                <span className={`grid h-8 w-8 place-items-center rounded-full bg-white/15 ${cfg.ribbonIconCls}`}>
                  <RibbonIcon className="h-5 w-5" />
                </span>
                <span>{cfg.title}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] font-extrabold text-[#0B2545] sm:text-xs">
                {cfg.tagline.map((part, idx) => (
                  <React.Fragment key={part}>
                    {idx > 0 && <span className="text-[#087A35]">|</span>}
                    <span>{part}</span>
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Mission Switcher Bar */}
          <div className="relative z-10 mt-4 flex flex-wrap items-center gap-2">
            {missionTabs.map((mt) => {
              const isCurrent = mt.id === page;
              return (
                <button
                  key={mt.id}
                  type="button"
                  onClick={() => onNavigatePage(mt.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                    isCurrent
                      ? 'bg-[#0B2545] text-white shadow-sm'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#087A35]/40 hover:bg-emerald-50 hover:text-[#087A35]'
                  }`}
                >
                  {mt.label}
                </button>
              );
            })}
          </div>

          {/* Main 12-Col Bento Grid */}
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Left Rail: Mission Statement + Bespoke Visual Emblem + Direct CTAs */}
            <aside
              className={`flex flex-col justify-between rounded-3xl border bg-gradient-to-b p-5 shadow-xs lg:col-span-3 ${cfg.leftBgCls}`}
            >
              <div className="space-y-4">
                <div
                  className={`inline-flex items-center gap-2 rounded-full border-r-4 border-[#FF8A00] px-4 py-1.5 text-sm font-black text-white shadow-xs ${cfg.leftHeadingCls}`}
                >
                  <span>{cfg.leftHeading}</span>
                </div>
                <p className="text-sm font-medium leading-6 text-slate-700">{cfg.missionStatement}</p>
              </div>

              {/* Mission-specific Visual Photo Anchor */}
              <div className="my-5">
                {(() => {
                  const visualMap: Record<string, { src: string; alt: string; title: string; sub: string }> = {
                    child: { src: '/assets/mission-students.jpg', alt: 'Grow India Child Welfare Mission', title: 'Happy, Safe & Educated Children', sub: 'Nutrition, Care & School Support' },
                    health: { src: '/assets/hero-health.jpg', alt: 'Grow India Health Mission', title: 'Preventive & Accessible Care', sub: 'Rural & Urban Community Health Drives' },
                    women: { src: '/assets/hero-women.jpg', alt: 'Grow India Women Empowerment Mission', title: 'Dignity, Skill & Leadership', sub: 'Financial & Social Independence' },
                    rural: { src: '/assets/emergency/livelihood-recovery.jpg', alt: 'Grow India Rural Development Mission', title: 'Sustainable & Self-Reliant Villages', sub: 'Agriculture, Livelihood & Infrastructure' },
                    social: { src: '/assets/emergency/relief-team.jpg', alt: 'Grow India Social Welfare Mission', title: 'Community-Driven Upliftment', sub: 'Inclusive Support for Every Family' },
                  };
                  const vis = visualMap[cfg.visualType] || visualMap.social;
                  return (
                    <div className="overflow-hidden rounded-2xl border-2 border-white bg-white shadow-md ring-1 ring-emerald-200/70">
                      <img
                        src={vis.src}
                        alt={vis.alt}
                        className="h-44 w-full object-cover object-top"
                        loading="lazy"
                        decoding="async"
                      />
                      <div className="bg-white/95 px-3 py-2 text-center">
                        <p className="text-xs font-extrabold text-[#0B2545]">{vis.title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{vis.sub}</p>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Left-Rail Quick CTAs */}
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => onNavigatePage(cfg.primaryCtaPage)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#087A35] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#065F2A]"
                >
                  <span>{cfg.primaryCtaLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePage('apply-volunteer')}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#0B2545]/20 bg-white px-4 py-2 text-xs font-extrabold text-[#0B2545] transition hover:bg-slate-50"
                >
                  <UserPlus className="h-3.5 w-3.5 text-[#087A35]" />
                  <span>Join as Volunteer</span>
                </button>
              </div>
            </aside>

            {/* Right Main Panel (9 cols): Focus Banner + 5 Launched Projects + Impact Goals */}
            <div className="flex flex-col justify-between gap-5 lg:col-span-9">
              {/* Top Panel: Focus Header + Launched Projects */}
              <div className="rounded-3xl border border-emerald-200/80 bg-white p-5 shadow-xs">
                {/* Focus Header Bar */}
                <div className="flex flex-col items-start gap-3 rounded-2xl bg-gradient-to-r from-sky-50 via-blue-50/70 to-emerald-50/50 p-3 sm:flex-row sm:items-center">
                  <div className="inline-flex shrink-0 items-center gap-2.5 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-5 py-2 text-sm font-black text-white shadow-sm sm:text-base">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15">
                      <FocusIcon className="h-4 w-4 text-emerald-300" />
                    </span>
                    <span>{cfg.focusLabel}</span>
                  </div>
                  <div className="hidden h-7 w-px bg-[#0B2545]/20 sm:block" />
                  <p className="text-xs font-bold leading-5 text-[#0B2545] sm:text-sm">{cfg.focusSummary}</p>
                </div>

                {/* Centered Green Launched Projects Pill */}
                <div className="my-5 flex items-center justify-center gap-3">
                  <span className="hidden h-0.5 flex-1 rounded-full bg-gradient-to-r from-transparent to-[#087A35]/40 sm:block" />
                  <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-5 py-1.5 text-xs font-black tracking-wide text-white shadow-sm sm:text-sm">
                    <CheckCircle2 className="h-4 w-4 text-emerald-200" />
                    <span>{cfg.projectsPillLabel}</span>
                  </span>
                  <span className="hidden h-0.5 flex-1 rounded-full bg-gradient-to-l from-transparent to-[#087A35]/40 sm:block" />
                </div>

                {/* 5 Launched Project Cards */}
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                  {cfg.projects.map((proj) => {
                    const PIcon = proj.icon;
                    return (
                      <button
                        key={proj.title}
                        type="button"
                        onClick={() => onNavigatePage(proj.targetPage)}
                        className={`group flex flex-col items-center justify-between rounded-2xl border p-3 text-center shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md ${proj.cardCls}`}
                      >
                        <div className="flex w-full flex-col items-center">
                          <div className="relative h-20 w-full overflow-hidden rounded-xl border border-white/80 bg-slate-100 shadow-2xs">
                            <img
                              src={pickCardPhoto(proj.title, '/assets/gallery-health.jpg')}
                              alt={proj.title}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                              loading="lazy"
                              decoding="async"
                            />
                            <span
                              className={`absolute bottom-1 right-1 grid h-7 w-7 place-items-center rounded-lg border border-white shadow ${proj.iconBgCls} ${proj.iconCls}`}
                            >
                              <PIcon className="h-4 w-4" />
                            </span>
                          </div>
                          <h3 className="mt-2.5 text-xs font-black leading-snug text-[#0B2545] sm:text-sm">{proj.title}</h3>
                          <p className="mt-1.5 text-[11px] leading-4 text-slate-600">{proj.desc}</p>
                        </div>
                        <span className="mt-4 inline-flex items-center gap-1 rounded-full bg-[#087A35] px-3.5 py-1 text-[11px] font-extrabold text-white shadow-2xs">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Launched</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Bar: Our Impact / Health Goals (5 Items) */}
              <div className="rounded-3xl border border-emerald-200/80 bg-gradient-to-r from-white via-emerald-50/35 to-white p-4 shadow-xs">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                  <div className="inline-flex shrink-0 items-center gap-2.5 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-5 py-2.5 text-sm font-black text-white shadow-sm">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15">
                      <GoalsIcon className="h-4 w-4 text-emerald-300" />
                    </span>
                    <span>{cfg.goalsLabel}</span>
                  </div>

                  <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {cfg.goals.map((goal) => {
                      const GIcon = goal.icon;
                      return (
                        <div
                          key={goal.title}
                          className="flex flex-col items-center justify-center rounded-2xl border border-slate-100 bg-white/90 px-2.5 py-3 text-center shadow-2xs transition hover:border-emerald-200 hover:shadow-xs"
                        >
                          <GIcon className={`h-6 w-6 ${goal.iconCls}`} />
                          <span className="mt-2 text-[11px] font-black leading-tight text-[#0B2545]">
                            {goal.title}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Tricolor Accent Wave */}
          <div
            aria-hidden="true"
            className="mt-7 h-2 w-full rounded-full bg-gradient-to-r from-[#0B2545] via-[#FF8A00] to-[#087A35]"
          />
        </section>
      </div>
    );
  }

  // =========================================================================
  // SKILL DEVELOPMENT PROGRAM (Programs → Skill Development)
  // =========================================================================
  if (page === 'skill-development') {
    const trainingPrograms: Array<{
      title: string;
      desc: string;
      icon: React.ComponentType<{ className?: string }>;
      cardCls: string;
      iconBgCls: string;
      iconCls: string;
    }> = [
      {
        title: 'Computer & Digital Skills',
        desc: 'Learn essential computer, internet and digital tools for study and work.',
        icon: Laptop,
        cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/85 to-white hover:border-sky-400',
        iconBgCls: 'bg-sky-100/80',
        iconCls: 'text-[#1D4ED8]',
      },
      {
        title: 'Sewing & Fashion Design',
        desc: 'Gain tailoring, stitching and basic fashion designing skills for livelihood.',
        icon: Scissors,
        cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/85 to-white hover:border-amber-400',
        iconBgCls: 'bg-purple-50',
        iconCls: 'text-purple-700',
      },
      {
        title: 'Spoken English & Communication',
        desc: 'Improve English speaking, communication and interpersonal skills for better opportunities.',
        icon: MessageCircle,
        cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/85 to-white hover:border-emerald-400',
        iconBgCls: 'bg-sky-50',
        iconCls: 'text-[#0284C7]',
      },
      {
        title: 'Entrepreneurship & Small Business Training',
        desc: 'Learn business basics, planning, marketing and financial literacy to start and grow a business.',
        icon: Building2,
        cardCls: 'border-purple-200 bg-gradient-to-b from-purple-50/85 to-white hover:border-purple-400',
        iconBgCls: 'bg-amber-50',
        iconCls: 'text-purple-700',
      },
      {
        title: 'Technical & Vocational Skills',
        desc: 'Get job-oriented hands-on training in relevant trades (e.g., electrical, plumbing, etc.) for employment.',
        icon: Wrench,
        cardCls: 'border-blue-200 bg-gradient-to-b from-blue-50/85 to-white hover:border-blue-400',
        iconBgCls: 'bg-blue-50',
        iconCls: 'text-[#0B2545]',
      },
    ];

    const advantagesList = [
      'Improves employability and job opportunities.',
      'Builds confidence and a positive mindset.',
      'Supports self-employment and entrepreneurship.',
      'Develops practical, work-ready knowledge and abilities.',
      'Increases income opportunities for a better standard of living.',
      'Promotes self-reliance and long-term independence.',
    ];

    const whoCanApply: Array<{
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      cardCls: string;
      iconCls: string;
    }> = [
      { label: 'Students', icon: GraduationCap, cardCls: 'border-sky-200 bg-sky-50/60', iconCls: 'text-[#1D4ED8]' },
      { label: 'Youth', icon: Users, cardCls: 'border-emerald-200 bg-emerald-50/60', iconCls: 'text-[#087A35]' },
      { label: 'Women', icon: Sparkles, cardCls: 'border-pink-200 bg-pink-50/60', iconCls: 'text-pink-600' },
      { label: 'Rural Learners', icon: Home, cardCls: 'border-lime-200 bg-lime-50/60', iconCls: 'text-[#16A34A]' },
      { label: 'Economically Weaker Applicants', icon: Wallet, cardCls: 'border-amber-200 bg-amber-50/60', iconCls: 'text-[#D97706]' },
    ];

    const applicationSteps: Array<{
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      circleCls: string;
    }> = [
      { label: 'Register Online', icon: Laptop, circleCls: 'bg-sky-500 text-white ring-sky-100' },
      { label: 'Fill Application Form', icon: FileText, circleCls: 'bg-purple-600 text-white ring-purple-100' },
      { label: 'Upload Documents', icon: Upload, circleCls: 'bg-[#16A34A] text-white ring-emerald-100' },
      { label: 'Screening', icon: Search, circleCls: 'bg-amber-500 text-white ring-amber-100' },
      { label: 'Training Allotment', icon: Users, circleCls: 'bg-rose-500 text-white ring-rose-100' },
    ];

    const supportAreas: Array<{
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      cardCls: string;
      iconCls: string;
    }> = [
      { label: 'Free / Subsidized Training', icon: GraduationCap, cardCls: 'border-sky-200 bg-sky-50/65', iconCls: 'text-[#1D4ED8]' },
      { label: 'Study Material', icon: BookOpen, cardCls: 'border-amber-200 bg-amber-50/65', iconCls: 'text-[#EA580C]' },
      { label: 'Practical Sessions', icon: Wrench, cardCls: 'border-emerald-200 bg-emerald-50/65', iconCls: 'text-[#087A35]' },
      { label: 'Mentorship', icon: Users, cardCls: 'border-purple-200 bg-purple-50/65', iconCls: 'text-purple-700' },
      { label: 'Career Guidance', icon: Target, cardCls: 'border-pink-200 bg-pink-50/65', iconCls: 'text-rose-600' },
      { label: 'Certification', icon: Award, cardCls: 'border-blue-200 bg-blue-50/65', iconCls: 'text-[#0B2545]' },
    ];

    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-lg sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-32 w-56 rotate-12 rounded-full bg-gradient-to-r from-[#FF8A00]/20 via-[#087A35]/15 to-transparent blur-xl"
          />

          {/* Top Header Row: Org Identity + Centered Skill Development Program Ribbon */}
          <div className="relative z-10 flex flex-col items-start justify-between gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3">
              <img
                src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                alt={name}
                className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
              />
              <div>
                <h1 className="text-lg font-black leading-tight text-[#0B2545] sm:text-xl">{name}</h1>
                <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-extrabold text-white">
                  Education &amp; Social Welfare Foundation
                </span>
              </div>
            </div>

            <div className="flex flex-col items-start lg:items-center">
              <div className="inline-flex items-center gap-3 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0B2545] px-6 py-2.5 text-lg font-black tracking-tight text-white shadow-md sm:px-8 sm:text-2xl">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white">
                  <Wrench className="h-5 w-5" />
                </span>
                <span>
                  Skill Development <span className="text-[#FACC15]">Program</span>
                </span>
              </div>
              <p className="mt-2 text-center text-xs font-extrabold text-[#0B2545] sm:text-sm">
                Practical training for employment, entrepreneurship and self-reliance.
              </p>
            </div>
          </div>

          {/* Row 1 (12 cols): Left About + Photo | Center 5 Training Programs | Right Advantages */}
          <div className="mt-6 grid gap-5 lg:grid-cols-12">
            {/* Left Rail (3 cols): Learner Visual + About the Skill Development Program */}
            <aside className="flex flex-col justify-between gap-4 lg:col-span-3">
              <div className="overflow-hidden rounded-3xl border-2 border-white bg-gradient-to-b from-amber-50 via-white to-emerald-50 shadow-md ring-1 ring-emerald-200/80">
                <img
                  src="/assets/hero-skill.jpg"
                  alt="Youth learner — Grow India Skill Development Program"
                  className="h-44 w-full object-cover object-top"
                  loading="lazy"
                  decoding="async"
                />
              </div>

              <div className="flex-1 rounded-3xl border border-indigo-100 bg-gradient-to-b from-sky-50/80 via-white to-purple-50/50 p-4 shadow-xs">
                <div className="inline-flex items-center gap-2 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-3.5 py-1.5 text-xs font-black text-white shadow-xs">
                  <BookOpen className="h-3.5 w-3.5 text-amber-300" />
                  <span>About the Skill Development Program</span>
                </div>
                <p className="mt-3 text-xs font-medium leading-6 text-slate-700 sm:text-sm">
                  The foundation helps youth, women, and underserved communities gain practical, digital, vocational,
                  and livelihood skills for a better future.
                </p>
              </div>
            </aside>

            {/* Center Panel (6 cols): Training Programs (5 Cards with Green Open Badges) */}
            <div className="flex flex-col rounded-3xl border border-emerald-200/80 bg-white p-4 shadow-xs sm:p-5 lg:col-span-6">
              <div className="mb-4 flex items-center justify-center gap-3">
                <span className="hidden h-0.5 flex-1 rounded-full bg-gradient-to-r from-transparent to-[#087A35]/40 sm:block" />
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-5 py-1.5 text-xs font-black tracking-wide text-white shadow-sm sm:text-sm">
                  <CheckCircle2 className="h-4 w-4 text-emerald-200" />
                  <span>Training Programs</span>
                </span>
                <span className="hidden h-0.5 flex-1 rounded-full bg-gradient-to-l from-transparent to-[#087A35]/40 sm:block" />
              </div>

              <div className="grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {trainingPrograms.map((prog) => {
                  const PIcon = prog.icon;
                  return (
                    <article
                      key={prog.title}
                      className={`flex flex-col items-center justify-between rounded-2xl border p-2.5 text-center shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md ${prog.cardCls}`}
                    >
                      <div className="flex w-full flex-col items-center">
                        <div className="relative h-20 w-full overflow-hidden rounded-xl border border-white/80 bg-slate-100 shadow-2xs">
                          <img
                            src={pickCardPhoto(prog.title, '/assets/gallery-skills.jpg')}
                            alt={prog.title}
                            className="h-full w-full object-cover"
                            loading="lazy"
                            decoding="async"
                          />
                          <span
                            className={`absolute bottom-1 right-1 grid h-7 w-7 place-items-center rounded-lg border border-white shadow ${prog.iconBgCls} ${prog.iconCls}`}
                          >
                            <PIcon className="h-4 w-4" />
                          </span>
                        </div>
                        <h3 className="mt-2 text-xs font-black leading-snug text-[#0B2545]">{prog.title}</h3>
                        <p className="mt-1 text-[11px] leading-4 text-slate-600">{prog.desc}</p>
                      </div>
                      <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#087A35] px-3 py-0.5 text-[10px] font-extrabold text-white shadow-2xs">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Open</span>
                      </span>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Right Rail (3 cols): Advantages of Skill Development */}
            <aside className="flex flex-col rounded-3xl border border-purple-200 bg-gradient-to-b from-purple-50/75 via-white to-indigo-50/40 p-5 shadow-xs lg:col-span-3">
              <div className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#581C87] via-[#7E22CE] to-[#4C1D95] px-4 py-3 text-white shadow-sm">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FACC15] text-[#581C87] shadow">
                  <Award className="h-5 w-5" />
                </span>
                <div className="leading-tight">
                  <p className="text-sm font-black">Advantages of</p>
                  <p className="text-sm font-black text-[#FDE047]">Skill Development</p>
                </div>
              </div>

              <ul className="mt-4 flex flex-1 flex-col justify-between gap-2.5">
                {advantagesList.map((adv) => (
                  <li key={adv} className="flex items-start gap-2 text-xs font-semibold leading-5 text-slate-700">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#087A35]" />
                    <span>{adv}</span>
                  </li>
                ))}
              </ul>
            </aside>
          </div>

          {/* Row 2 (12 cols): Who Can Apply? | Application Process + Inactive Apply Now | Support Areas */}
          <div className="mt-5 grid gap-5 lg:grid-cols-12">
            {/* Who Can Apply? (4 cols) */}
            <div className="rounded-3xl border border-emerald-200/80 bg-white p-4 shadow-xs lg:col-span-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs sm:text-sm">
                <Users className="h-4 w-4 text-sky-200" />
                <span>Who Can Apply?</span>
              </div>
              <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
                {whoCanApply.map((item) => {
                  const WIcon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className={`flex flex-col items-center justify-center rounded-2xl border p-2.5 text-center ${item.cardCls}`}
                    >
                      <WIcon className={`h-6 w-6 ${item.iconCls}`} />
                      <span className="mt-1.5 text-[10px] font-black leading-tight text-[#0B2545]">{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Application Process + Apply Now (Inactive Placeholder per User Request) (4 cols) */}
            <div className="flex flex-col justify-between gap-4 lg:col-span-4">
              <div className="rounded-3xl border border-emerald-200/80 bg-white p-4 shadow-xs">
                <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs sm:text-sm">
                  <FileText className="h-4 w-4 text-amber-300" />
                  <span>Application Process</span>
                </div>
                <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {applicationSteps.map((step) => {
                    const StepIcon = step.icon;
                    return (
                      <div key={step.label} className="flex flex-col items-center text-center">
                        <span
                          className={`grid h-10 w-10 place-items-center rounded-full shadow-sm ring-4 ${step.circleCls}`}
                        >
                          <StepIcon className="h-4 w-4" />
                        </span>
                        <span className="mt-2 text-[10px] font-extrabold leading-tight text-[#0B2545]">
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Apply Now button — wired to live Free Education / Skill Development application form */}
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => {
                    if (portalControls.forms.freeEducation && onOpenDirectApply) {
                      onOpenDirectApply({
                        kind: 'program',
                        programType: 'free_education',
                        title: 'Skill Development Programme Application',
                      });
                    } else if (portalControls.forms.freeEducation) {
                      window.location.assign(applyFreeEducationHref);
                    } else {
                      openContactWithSubject('Skill Development Programme Application');
                    }
                  }}
                  className="inline-flex cursor-pointer items-center gap-3 rounded-full border-2 border-[#FACC15] bg-gradient-to-r from-[#B91C1C] via-[#DC2626] to-[#EA580C] px-8 py-3 text-base font-black tracking-tight text-white shadow-md transition hover:-translate-y-0.5 hover:brightness-105 sm:px-10 sm:text-lg"
                >
                  <GraduationCap className="h-5 w-5 text-[#FEF08A]" />
                  <span>Apply Now</span>
                  <ArrowRight className="h-4 w-4 text-[#FEF08A]" />
                </button>
              </div>
            </div>

            {/* Support Areas (4 cols) */}
            <div className="rounded-3xl border border-emerald-200/80 bg-white p-4 shadow-xs lg:col-span-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs sm:text-sm">
                <Wrench className="h-4 w-4 text-emerald-300" />
                <span>Support Areas</span>
              </div>
              <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {supportAreas.map((area) => {
                  const AIcon = area.icon;
                  return (
                    <div
                      key={area.label}
                      className={`flex flex-col items-center justify-center rounded-2xl border p-2.5 text-center ${area.cardCls}`}
                    >
                      <AIcon className={`h-5 w-5 ${area.iconCls}`} />
                      <span className="mt-1.5 text-[11px] font-black leading-tight text-[#0B2545]">{area.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Goal Banner */}
          <div className="mt-6 flex items-center justify-center rounded-full bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0B2545] px-6 py-3 text-center text-xs font-bold text-white shadow-md sm:text-sm">
            <Target className="mr-2.5 h-5 w-5 shrink-0 text-[#FACC15]" />
            <span>
              <strong className="text-[#FDE047]">Our Goal:</strong> To empower every learner with skills for livelihood,
              dignity and growth.
            </span>
          </div>

          {/* Bottom Tricolor Accent Wave */}
          <div
            aria-hidden="true"
            className="mt-6 h-2 w-full rounded-full bg-gradient-to-r from-[#0B2545] via-[#FF8A00] to-[#087A35]"
          />
        </section>
      </div>
    );
  }

  // =========================================================================
  // DEDICATED PROGRAM PAGES (Health Campus, Food Support Mission, Community Outreach, Emergency Relief)
  // NOTE: Action CTA buttons are intentionally inactive until final backend/form links are connected.
  // =========================================================================
  if (
    page === 'health-camps' ||
    page === 'food-support' ||
    page === 'community-outreach'
  ) {
    type DedicatedProgramId = 'health-camps' | 'food-support' | 'community-outreach';
    interface DedicatedProgramConfig {
      titleMain: string;
      titleHighlight: string;
      taglineParts: string[];
      ribbonIcon: React.ComponentType<{ className?: string }>;
      leftMissionTitle: string;
      leftMissionText: string;
      aboutBarTitle: string;
      aboutBarText: string;
      visualGradient: string;
      visualRing: string;
      visualPrimaryIcon: React.ComponentType<{ className?: string }>;
      visualBadgeIcon: React.ComponentType<{ className?: string }>;
      visualTitle: string;
      visualSub: string;
      initiativesPill: string;
      initiatives: Array<{
        title: string;
        desc: string;
        badge?: string;
        icon: React.ComponentType<{ className?: string }>;
        cardCls: string;
        iconBgCls: string;
        iconCls: string;
      }>;
      rightCardTitle: string;
      rightCardHeaderCls: string;
      rightCardItems: string[];
      inactiveCtas: Array<{
        label: string;
        icon: React.ComponentType<{ className?: string }>;
        btnCls: string;
        targetPage: NgoPageId;
        contactSubject?: string;
      }>;
      bottomLeftTitle: string;
      bottomLeftItems: Array<{
        label: string;
        icon: React.ComponentType<{ className?: string }>;
        iconCls: string;
      }>;
      bottomRightTitle?: string;
      bottomRightItems?: Array<{
        label: string;
        icon: React.ComponentType<{ className?: string }>;
        iconCls: string;
      }>;
      goalText?: string;
    }

    const programConfigs: Record<DedicatedProgramId, DedicatedProgramConfig> = {
      'health-camps': {
        titleMain: 'Health',
        titleHighlight: 'Campus',
        taglineParts: ['Health for All', 'Preventive Care', 'Community Wellness', 'Inclusive Healthcare'],
        ribbonIcon: HeartHandshake,
        leftMissionTitle: 'Our Health Mission',
        leftMissionText:
          'To promote accessible, affordable and preventive healthcare, support women’s health and hygiene, and create a healthier, stronger and empowered community.',
        aboutBarTitle: 'About Health Campus',
        aboutBarText:
          'A community health initiative to provide medical support, health awareness, organ donation, and menstrual hygiene for a healthier and stronger society.',
        visualGradient: 'from-[#0B2545] via-[#1D4ED8] to-[#087A35]',
        visualRing: 'ring-sky-100',
        visualPrimaryIcon: Stethoscope,
        visualBadgeIcon: Heart,
        visualTitle: 'Health Campus Care',
        visualSub: 'Medical Camps, Organ Donation & Hygiene',
        initiativesPill: 'Our Key Health Initiatives',
        initiatives: [
          {
            title: 'Medical Camp',
            desc: 'Free / Low-Cost Health Check-up, Diagnosis & Consultation',
            badge: 'Ongoing',
            icon: Stethoscope,
            cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/85 to-white hover:border-sky-400',
            iconBgCls: 'bg-sky-100/80',
            iconCls: 'text-[#0284C7]',
          },
          {
            title: 'Organ & Body Part Donation',
            desc: 'Pledge to Donate Organs / Tissues and Save Lives',
            badge: 'Registration Open',
            icon: HeartHandshake,
            cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/85 to-white hover:border-amber-400',
            iconBgCls: 'bg-orange-50',
            iconCls: 'text-[#EA580C]',
          },
          {
            title: 'Sanitary Pad Distribution',
            desc: 'Menstrual Hygiene Support for School Girls, College Students and Women',
            badge: 'Drive Ongoing',
            icon: Sparkles,
            cardCls: 'border-pink-200 bg-gradient-to-b from-pink-50/85 to-white hover:border-pink-400',
            iconBgCls: 'bg-pink-50',
            iconCls: 'text-pink-600',
          },
          {
            title: 'Health Awareness',
            desc: 'Awareness on Nutrition, Hygiene, Mental Health and Lifestyle',
            badge: 'Regular Programs',
            icon: Users,
            cardCls: 'border-indigo-200 bg-gradient-to-b from-indigo-50/85 to-white hover:border-indigo-400',
            iconBgCls: 'bg-indigo-50',
            iconCls: 'text-[#1E3A8A]',
          },
          {
            title: 'Preventive Healthcare',
            desc: 'Vaccination, Screening, Early Detection and Health Guidance',
            badge: 'Community Care',
            icon: ShieldCheck,
            cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/85 to-white hover:border-emerald-400',
            iconBgCls: 'bg-emerald-50',
            iconCls: 'text-[#087A35]',
          },
        ],
        rightCardTitle: 'Why Join Health Campus?',
        rightCardHeaderCls: 'from-[#9D174D] via-[#BE185D] to-[#831843]',
        rightCardItems: [
          'Free and accessible health services.',
          'Opportunity to register as an organ donor.',
          'Menstrual hygiene support through sanitary pad distribution.',
          'Health check-ups and early disease detection.',
          'Awareness and training for a healthier lifestyle.',
          'Serve the community and help save lives.',
        ],
        inactiveCtas: [
          {
            label: 'Register for Medical Camp',
            icon: Stethoscope,
            btnCls: 'from-[#0369A1] via-[#0284C7] to-[#1D4ED8] border-sky-300',
            targetPage: 'contact',
            contactSubject: 'Medical Camp Registration',
          },
          {
            label: 'Register as an Organ Donor',
            icon: HeartHandshake,
            btnCls: 'from-[#B91C1C] via-[#DC2626] to-[#EA580C] border-amber-300',
            targetPage: 'contact',
            contactSubject: 'Organ Donor Registration',
          },
          {
            label: 'Support Sanitary Pad Distribution',
            icon: Sparkles,
            btnCls: 'from-[#9D174D] via-[#DB2777] to-[#7E22CE] border-pink-300',
            targetPage: 'donate',
          },
        ],
        bottomLeftTitle: 'Health Services Include',
        bottomLeftItems: [
          { label: 'General Check-up', icon: Stethoscope, iconCls: 'text-[#1D4ED8]' },
          { label: 'Dental Care', icon: ShieldCheck, iconCls: 'text-[#0369A1]' },
          { label: 'Eye Check-up', icon: Eye, iconCls: 'text-[#1D4ED8]' },
          { label: 'Women’s Health', icon: Heart, iconCls: 'text-pink-600' },
          { label: 'Basic Lab Tests', icon: Activity, iconCls: 'text-[#0284C7]' },
          { label: 'Medicine Support', icon: Droplets, iconCls: 'text-rose-600' },
        ],
        bottomRightTitle: 'Be a Part of Our Health Movement',
        bottomRightItems: [
          { label: 'Get Checked Regularly', icon: Heart, iconCls: 'text-[#EA580C]' },
          { label: 'Give the Gift of Life (Organ Donation)', icon: HeartHandshake, iconCls: 'text-rose-600' },
          { label: 'Support Menstrual Hygiene', icon: Sparkles, iconCls: 'text-pink-600' },
          { label: 'Build a Healthier Community', icon: Users, iconCls: 'text-[#1D4ED8]' },
        ],
      },
      'food-support': {
        titleMain: 'Food Support',
        titleHighlight: 'Mission',
        taglineParts: ['Nutritious Food', 'Zero Hunger', 'Support the Needy', 'Healthy & Inclusive Society'],
        ribbonIcon: Utensils,
        leftMissionTitle: 'Our Food Mission',
        leftMissionText:
          'To fight hunger, reduce malnutrition and ensure nutritious food for underprivileged individuals and vulnerable communities across rural and urban areas.',
        aboutBarTitle: 'About Food Support Mission',
        aboutBarText:
          'To ensure that no one in our society sleeps hungry by providing nutritious food to the underprivileged and needy.',
        visualGradient: 'from-[#EA580C] via-[#F59E0B] to-[#087A35]',
        visualRing: 'ring-amber-100',
        visualPrimaryIcon: Utensils,
        visualBadgeIcon: Heart,
        visualTitle: 'Zero Hunger Community',
        visualSub: 'Nutritious Meals & Food Bank Drives',
        initiativesPill: 'Our Key Initiatives',
        initiatives: [
          {
            title: 'Meal Distribution',
            desc: 'Nutritious meals for the poor, homeless and daily wage workers.',
            icon: Utensils,
            cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/85 to-white hover:border-amber-400',
            iconBgCls: 'bg-orange-50',
            iconCls: 'text-[#EA580C]',
          },
          {
            title: 'Child Nutrition Support',
            desc: 'Healthy meals for school children and malnourished children.',
            icon: Users,
            cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/85 to-white hover:border-sky-400',
            iconBgCls: 'bg-sky-100/80',
            iconCls: 'text-[#1D4ED8]',
          },
          {
            title: 'Elderly Food Care',
            desc: 'Food support for senior citizens living alone or in need.',
            icon: Heart,
            cardCls: 'border-pink-200 bg-gradient-to-b from-pink-50/85 to-white hover:border-pink-400',
            iconBgCls: 'bg-pink-50',
            iconCls: 'text-rose-600',
          },
          {
            title: 'Emergency Food Relief',
            desc: 'Immediate food assistance during natural disasters and crises.',
            icon: ShieldCheck,
            cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/85 to-white hover:border-emerald-400',
            iconBgCls: 'bg-emerald-50',
            iconCls: 'text-[#087A35]',
          },
          {
            title: 'Community Food Bank',
            desc: 'A local food bank to collect, store and distribute food to needy families.',
            icon: Building2,
            cardCls: 'border-purple-200 bg-gradient-to-b from-purple-50/85 to-white hover:border-purple-400',
            iconBgCls: 'bg-purple-50',
            iconCls: 'text-purple-700',
          },
        ],
        rightCardTitle: 'Benefits & Impact',
        rightCardHeaderCls: 'from-[#581C87] via-[#7E22CE] to-[#4C1D95]',
        rightCardItems: [
          'Provides nutritious and safe food to the needy.',
          'Reduces hunger and malnutrition.',
          'Supports children’s education and better health.',
          'Cares for the elderly and vulnerable.',
          'Builds a compassionate and hunger-free society.',
        ],
        inactiveCtas: [
          {
            label: 'Apply for Food Support',
            icon: Utensils,
            btnCls: 'from-[#B91C1C] via-[#DC2626] to-[#EA580C] border-amber-300',
            targetPage: 'contact',
            contactSubject: 'Food Support Application',
          },
          {
            label: 'Register as a Food Beneficiary',
            icon: Users,
            btnCls: 'from-[#065F2A] via-[#087A35] to-[#16A34A] border-emerald-300',
            targetPage: 'contact',
            contactSubject: 'Food Beneficiary Registration',
          },
          {
            label: 'Support / Donate for Food Program',
            icon: HeartHandshake,
            btnCls: 'from-[#581C87] via-[#7E22CE] to-[#9333EA] border-purple-300',
            targetPage: 'donate',
          },
        ],
        bottomLeftTitle: 'How You Can Participate',
        bottomLeftItems: [
          { label: 'Donate Food', icon: Heart, iconCls: 'text-[#087A35]' },
          { label: 'Donate Funds', icon: Wallet, iconCls: 'text-[#EA580C]' },
          { label: 'Sponsor a Meal', icon: Utensils, iconCls: 'text-[#D97706]' },
          { label: 'Partner with Us', icon: HeartHandshake, iconCls: 'text-[#16A34A]' },
          { label: 'Volunteer Your Time', icon: Users, iconCls: 'text-[#087A35]' },
        ],
      },
      'community-outreach': {
        titleMain: 'Community Outreach',
        titleHighlight: 'Program',
        taglineParts: ['Reaching People', 'Serving Communities', 'Creating Lasting Change'],
        ribbonIcon: Users,
        leftMissionTitle: 'Our Mission',
        leftMissionText:
          'To reach out to every section of society, identify real needs, and provide on-ground support for education, health, hygiene, livelihood and overall community development.',
        aboutBarTitle: 'About Community Outreach',
        aboutBarText:
          'A people-centric initiative to take education, health, hygiene, social support and essential services directly to communities, especially in rural and underserved areas.',
        visualGradient: 'from-[#087A35] via-[#16A34A] to-[#0B2545]',
        visualRing: 'ring-emerald-100',
        visualPrimaryIcon: Users,
        visualBadgeIcon: Sprout,
        visualTitle: 'On-Ground Community Care',
        visualSub: 'Education, Health, Hygiene & Livelihood',
        initiativesPill: 'Our Community Outreach Initiatives',
        initiatives: [
          {
            title: 'Health Outreach',
            desc: 'Free health check-ups, awareness and preventive care medical camps.',
            icon: Stethoscope,
            cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/85 to-white hover:border-sky-400',
            iconBgCls: 'bg-sky-100/80',
            iconCls: 'text-[#0284C7]',
          },
          {
            title: 'Education Outreach',
            desc: 'Learning support, career guidance and educational resources.',
            icon: BookOpen,
            cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/85 to-white hover:border-amber-400',
            iconBgCls: 'bg-orange-50',
            iconCls: 'text-[#EA580C]',
          },
          {
            title: 'Menstrual Hygiene Outreach',
            desc: 'Sanitary pad distribution and menstrual health awareness.',
            icon: Sparkles,
            cardCls: 'border-pink-200 bg-gradient-to-b from-pink-50/85 to-white hover:border-pink-400',
            iconBgCls: 'bg-pink-50',
            iconCls: 'text-pink-600',
          },
          {
            title: 'Environment Outreach',
            desc: 'Tree plantation, cleanliness drives and sustainable living.',
            icon: Sprout,
            cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/85 to-white hover:border-emerald-400',
            iconBgCls: 'bg-emerald-50',
            iconCls: 'text-[#087A35]',
          },
          {
            title: 'Women Empowerment',
            desc: 'Skill training, livelihood support and self-reliance programs.',
            icon: Users,
            cardCls: 'border-purple-200 bg-gradient-to-b from-purple-50/85 to-white hover:border-purple-400',
            iconBgCls: 'bg-purple-50',
            iconCls: 'text-purple-700',
          },
          {
            title: 'Elderly & Community Support',
            desc: 'Care, support and assistance for the elderly and vulnerable groups.',
            icon: HeartHandshake,
            cardCls: 'border-blue-200 bg-gradient-to-b from-blue-50/85 to-white hover:border-blue-400',
            iconBgCls: 'bg-blue-50',
            iconCls: 'text-[#1D4ED8]',
          },
        ],
        rightCardTitle: 'Impact & Benefits',
        rightCardHeaderCls: 'from-[#581C87] via-[#7E22CE] to-[#4C1D95]',
        rightCardItems: [
          'Brings essential services to people’s doorstep.',
          'Improves health, hygiene and awareness.',
          'Supports education and skill development.',
          'Empowers women and young people.',
          'Cares for the elderly and underprivileged.',
          'Builds cleaner, greener and stronger communities.',
        ],
        inactiveCtas: [
          {
            label: 'Join / Register for Community Outreach',
            icon: Users,
            btnCls: 'from-[#B91C1C] via-[#DC2626] to-[#EA580C] border-[#FACC15] px-8 py-3',
            targetPage: 'apply-volunteer',
          },
        ],
        bottomLeftTitle: 'Get Involved',
        bottomLeftItems: [
          { label: 'Be a Volunteer', icon: Users, iconCls: 'text-purple-700' },
          { label: 'Partner with Us', icon: HeartHandshake, iconCls: 'text-[#EA580C]' },
          { label: 'Support a Community', icon: Heart, iconCls: 'text-rose-600' },
          { label: 'Register Outreach Event', icon: Megaphone, iconCls: 'text-[#1D4ED8]' },
        ],
      },
    };

    const cfg = programConfigs[page];
    const RibbonIcon = cfg.ribbonIcon;
    const VisualPrimaryIcon = cfg.visualPrimaryIcon;
    const VisualBadgeIcon = cfg.visualBadgeIcon;

    const programTabs: Array<{ id: NgoPageId; label: string }> = [
      { id: 'scholarship', label: 'Scholarship Program' },
      { id: 'skill-development', label: 'Skill Development' },
      { id: 'health-camps', label: 'Health Campus' },
      { id: 'food-support', label: 'Food Support' },
      { id: 'community-outreach', label: 'Community Outreach' },
      { id: 'emergency-relief', label: 'Emergency Relief' },
    ];

    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-lg sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-32 w-56 rotate-12 rounded-full bg-gradient-to-r from-[#FF8A00]/20 via-[#087A35]/15 to-transparent blur-xl"
          />

          {/* Top Header Row */}
          <div className="relative z-10 flex flex-col items-start justify-between gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3">
              <img
                src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                alt={name}
                className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
              />
              <div>
                <h1 className="text-lg font-black leading-tight text-[#0B2545] sm:text-xl">{name}</h1>
                <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-extrabold text-white">
                  Education &amp; Social Welfare Foundation
                </span>
              </div>
            </div>

            <div className="flex flex-col items-start lg:items-center">
              <div className="inline-flex items-center gap-3 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0B2545] px-6 py-2.5 text-lg font-black tracking-tight text-white shadow-md sm:px-8 sm:text-2xl">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white">
                  <RibbonIcon className="h-5 w-5" />
                </span>
                <span>
                  {cfg.titleMain} <span className="text-[#FACC15]">{cfg.titleHighlight}</span>
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] font-extrabold text-[#0B2545] sm:text-xs">
                {cfg.taglineParts.map((part, idx) => (
                  <React.Fragment key={part}>
                    {idx > 0 && <span className="text-[#087A35]">|</span>}
                    <span>{part}</span>
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Program Switcher */}
          <div className="relative z-10 mt-4 flex flex-wrap items-center gap-2">
            {programTabs.map((pt) => {
              const isCurrent = pt.id === page;
              return (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => onNavigatePage(pt.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                    isCurrent
                      ? 'bg-[#0B2545] text-white shadow-sm'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#087A35]/40 hover:bg-emerald-50 hover:text-[#087A35]'
                  }`}
                >
                  {pt.label}
                </button>
              );
            })}
          </div>

          {/* Main 12-Col Bento Grid */}
          <div className="mt-6 grid gap-5 lg:grid-cols-12">
            {/* Left Rail (3 cols): Visual Emblem + Mission Statement */}
            <aside className="flex flex-col justify-between gap-4 lg:col-span-3">
              <div className="overflow-hidden rounded-3xl border border-emerald-100 bg-gradient-to-b from-slate-50 via-white to-emerald-50/50 shadow-xs">
                <div className="relative h-44 w-full overflow-hidden bg-slate-100">
                  <img
                    src={
                      page === 'health-camps'
                        ? '/assets/hero-health.jpg'
                        : page === 'food-support'
                          ? '/assets/emergency/food-water.jpg'
                          : '/assets/emergency/relief-team.jpg'
                    }
                    alt={cfg.visualTitle}
                    className="h-full w-full object-cover object-top"
                    loading="lazy"
                    decoding="async"
                  />
                  <span
                    className={`absolute bottom-2 right-2 grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md ${cfg.visualGradient}`}
                  >
                    <VisualPrimaryIcon className="h-5 w-5" />
                  </span>
                </div>
                <div className="px-4 py-3 text-center">
                  <p className="text-xs font-extrabold text-[#0B2545]">{cfg.visualTitle}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{cfg.visualSub}</p>
                </div>
              </div>

              <div className="flex-1 rounded-3xl border border-indigo-100 bg-gradient-to-b from-sky-50/80 via-white to-purple-50/50 p-5 shadow-xs">
                <div className="inline-flex items-center gap-2 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs sm:text-sm">
                  <span>{cfg.leftMissionTitle}</span>
                </div>
                <p className="mt-3 text-sm font-medium leading-6 text-slate-700">{cfg.leftMissionText}</p>
              </div>
            </aside>

            {/* Center Panel (6 cols): About Bar + 5 Initiatives + 3 Inactive Action Buttons */}
            <div className="flex flex-col justify-between gap-4 lg:col-span-6">
              <div className="rounded-3xl border border-emerald-200/80 bg-white p-4 shadow-xs sm:p-5">
                {/* About Bar */}
                <div className="flex flex-col items-start gap-3 rounded-2xl bg-gradient-to-r from-sky-50 via-blue-50/70 to-emerald-50/50 p-3 sm:flex-row sm:items-center">
                  <div className="inline-flex shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-2 text-xs font-black text-white shadow-sm sm:text-sm">
                    <RibbonIcon className="h-4 w-4 text-amber-300" />
                    <span>{cfg.aboutBarTitle}</span>
                  </div>
                  <p className="text-xs font-bold leading-5 text-[#0B2545]">{cfg.aboutBarText}</p>
                </div>

                {/* Key Initiatives Divider */}
                <div className="my-4 flex items-center justify-center gap-3">
                  <span className="hidden h-0.5 flex-1 rounded-full bg-gradient-to-r from-transparent to-[#087A35]/40 sm:block" />
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-5 py-1.5 text-xs font-black tracking-wide text-white shadow-sm sm:text-sm">
                    <CheckCircle2 className="h-4 w-4 text-emerald-200" />
                    <span>{cfg.initiativesPill}</span>
                  </span>
                  <span className="hidden h-0.5 flex-1 rounded-full bg-gradient-to-l from-transparent to-[#087A35]/40 sm:block" />
                </div>

                {/* Key Initiative Cards (5 or 6 cards) */}
                <div
                  className={`grid gap-3 sm:grid-cols-2 ${
                    cfg.initiatives.length >= 6 ? 'lg:grid-cols-3 xl:grid-cols-6' : 'xl:grid-cols-5'
                  }`}
                >
                  {cfg.initiatives.map((init) => {
                    const IIcon = init.icon;
                    return (
                      <article
                        key={init.title}
                        className={`flex flex-col items-center justify-between rounded-2xl border p-2.5 text-center shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md ${init.cardCls}`}
                      >
                        <div className="flex w-full flex-col items-center">
                          <div className="relative h-20 w-full overflow-hidden rounded-xl border border-white/80 bg-slate-100 shadow-2xs">
                            <img
                              src={pickCardPhoto(init.title, '/assets/gallery-health.jpg')}
                              alt={init.title}
                              className="h-full w-full object-cover"
                              loading="lazy"
                              decoding="async"
                            />
                            <span
                              className={`absolute bottom-1 right-1 grid h-7 w-7 place-items-center rounded-lg border border-white shadow ${init.iconBgCls} ${init.iconCls}`}
                            >
                              <IIcon className="h-4 w-4" />
                            </span>
                          </div>
                          <h3 className="mt-2 text-xs font-black leading-snug text-[#0B2545]">{init.title}</h3>
                          <p className="mt-1 text-[11px] leading-4 text-slate-600">{init.desc}</p>
                        </div>
                        {init.badge && (
                          <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#087A35] px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-2xs">
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            <span>{init.badge}</span>
                          </span>
                        )}
                      </article>
                    );
                  })}
                </div>

                {/* Action Buttons — Intentionally Inactive (not wired yet) */}
                <div
                  className={
                    cfg.inactiveCtas.length === 1
                      ? 'mt-5 flex justify-center'
                      : 'mt-5 grid gap-3 sm:grid-cols-3'
                  }
                >
                  {cfg.inactiveCtas.map((cta) => {
                    const CIcon = cta.icon;
                    return (
                      <button
                        key={cta.label}
                        type="button"
                        onClick={() => {
                          if (cta.targetPage === 'contact' && cta.contactSubject) {
                            openContactWithSubject(cta.contactSubject);
                          } else {
                            onNavigatePage(cta.targetPage);
                          }
                        }}
                        className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border-2 bg-gradient-to-r px-5 py-2.5 text-xs font-black leading-tight text-white shadow-md transition hover:-translate-y-0.5 hover:brightness-105 sm:text-sm ${cta.btnCls}`}
                      >
                        <CIcon className="h-4 w-4 shrink-0 text-white/95" />
                        <span>{cta.label}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-80" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Rail (3 cols): Why Join / Benefits & Impact */}
            <aside className="flex flex-col rounded-3xl border border-purple-200 bg-gradient-to-b from-purple-50/75 via-white to-pink-50/40 p-5 shadow-xs lg:col-span-3">
              <div
                className={`flex items-center gap-2.5 rounded-2xl bg-gradient-to-r px-4 py-3 text-white shadow-sm ${cfg.rightCardHeaderCls}`}
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/20 text-white shadow">
                  <Award className="h-5 w-5" />
                </span>
                <p className="text-sm font-black leading-snug">{cfg.rightCardTitle}</p>
              </div>

              <ul className="mt-4 flex flex-1 flex-col justify-between gap-2.5">
                {cfg.rightCardItems.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-xs font-semibold leading-5 text-slate-700">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#087A35]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </aside>
          </div>

          {/* Bottom Strip: Services / Participation / Movement */}
          <div
            className={`mt-5 grid gap-5 ${cfg.bottomRightItems ? 'lg:grid-cols-12' : 'lg:grid-cols-1'}`}
          >
            <div
              className={`rounded-3xl border border-emerald-200/80 bg-white p-4 shadow-xs ${
                cfg.bottomRightItems ? 'lg:col-span-6' : ''
              }`}
            >
              <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs sm:text-sm">
                <RibbonIcon className="h-4 w-4 text-amber-300" />
                <span>{cfg.bottomLeftTitle}</span>
              </div>
              <div
                className={`mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 ${
                  cfg.bottomLeftItems.length >= 6 ? 'xl:grid-cols-6' : 'xl:grid-cols-5'
                }`}
              >
                {cfg.bottomLeftItems.map((item) => {
                  const BIcon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="flex flex-col items-center justify-center rounded-2xl border border-slate-100 bg-slate-50/70 p-2.5 text-center"
                    >
                      <BIcon className={`h-6 w-6 ${item.iconCls}`} />
                      <span className="mt-1.5 text-[11px] font-black leading-tight text-[#0B2545]">{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {cfg.bottomRightTitle && cfg.bottomRightItems && (
              <div className="rounded-3xl border border-emerald-200/80 bg-white p-4 shadow-xs lg:col-span-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-4 py-1.5 text-xs font-black text-white shadow-xs sm:text-sm">
                  <Sparkles className="h-4 w-4 text-emerald-200" />
                  <span>{cfg.bottomRightTitle}</span>
                </div>
                <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {cfg.bottomRightItems.map((item) => {
                    const RIcon = item.icon;
                    return (
                      <div
                        key={item.label}
                        className="flex flex-col items-center justify-center rounded-2xl border border-emerald-100 bg-emerald-50/40 p-2.5 text-center"
                      >
                        <RIcon className={`h-6 w-6 ${item.iconCls}`} />
                        <span className="mt-1.5 text-[11px] font-black leading-tight text-[#0B2545]">{item.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {cfg.goalText && (
            <div className="mt-5 flex items-center justify-center rounded-full bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0B2545] px-6 py-3 text-center text-xs font-bold text-white shadow-md sm:text-sm">
              <Target className="mr-2.5 h-5 w-5 shrink-0 text-[#FACC15]" />
              <span>
                <strong className="text-[#FDE047]">Our Goal:</strong> {cfg.goalText}
              </span>
            </div>
          )}

          {/* Bottom Tricolor Accent Wave */}
          <div
            aria-hidden="true"
            className="mt-6 h-2 w-full rounded-full bg-gradient-to-r from-[#0B2545] via-[#FF8A00] to-[#087A35]"
          />
        </section>
      </div>
    );
  }

  // =========================================================================
  // EMERGENCY RELIEF & DISASTER RESPONSE MISSION (+ Scout Program)
  // NOTE: All action CTA buttons are intentionally inactive until final portal links are connected.
  // =========================================================================
  if (page === 'emergency-relief') {
    const emergencyServices: Array<{
      title: string;
      imageUrl: string;
      icon: React.ComponentType<{ className?: string }>;
      cardCls: string;
      iconBgCls: string;
      iconCls: string;
    }> = [
      { title: 'Flood Relief', imageUrl: '/assets/emergency/flood-relief.jpg', icon: Droplets, cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/90 to-white', iconBgCls: 'bg-sky-100', iconCls: 'text-[#0284C7]' },
      { title: 'Earthquake Relief', imageUrl: '/assets/emergency/earthquake-relief.jpg', icon: Home, cardCls: 'border-rose-200 bg-gradient-to-b from-rose-50/90 to-white', iconBgCls: 'bg-rose-100', iconCls: 'text-[#DC2626]' },
      { title: 'Cyclone Relief', imageUrl: '/assets/emergency/cyclone-relief.jpg', icon: Globe, cardCls: 'border-indigo-200 bg-gradient-to-b from-indigo-50/90 to-white', iconBgCls: 'bg-indigo-100', iconCls: 'text-[#1D4ED8]' },
      { title: 'Fire Relief', imageUrl: '/assets/emergency/fire-relief.jpg', icon: Sparkles, cardCls: 'border-orange-200 bg-gradient-to-b from-orange-50/90 to-white', iconBgCls: 'bg-orange-100', iconCls: 'text-[#EA580C]' },
      { title: 'Landslide Relief', imageUrl: '/assets/emergency/landslide-relief.jpg', icon: MapPin, cardCls: 'border-cyan-200 bg-gradient-to-b from-cyan-50/90 to-white', iconBgCls: 'bg-cyan-100', iconCls: 'text-[#0369A1]' },
      { title: 'Disaster Response', imageUrl: '/assets/emergency/disaster-response.jpg', icon: ShieldCheck, cardCls: 'border-blue-200 bg-gradient-to-b from-blue-50/90 to-white', iconBgCls: 'bg-blue-100', iconCls: 'text-[#0B2545]' },
      { title: 'Relief Camp Setup', imageUrl: '/assets/emergency/medical-aid.jpg', icon: Building2, cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/85 to-white', iconBgCls: 'bg-sky-100', iconCls: 'text-[#1D4ED8]' },
      { title: 'Food & Water Support', imageUrl: '/assets/emergency/food-water.jpg', icon: Utensils, cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/85 to-white', iconBgCls: 'bg-amber-100', iconCls: 'text-[#EA580C]' },
      { title: 'Medical & Health Aid', imageUrl: '/assets/gallery-health.jpg', icon: Stethoscope, cardCls: 'border-rose-200 bg-gradient-to-b from-rose-50/85 to-white', iconBgCls: 'bg-rose-100', iconCls: 'text-rose-600' },
      { title: 'Clothes & Essential Kits', imageUrl: '/assets/emergency/clothes-kits.jpg', icon: HeartHandshake, cardCls: 'border-pink-200 bg-gradient-to-b from-pink-50/85 to-white', iconBgCls: 'bg-pink-100', iconCls: 'text-pink-600' },
      { title: 'Temporary Shelter & Rehabilitation', imageUrl: '/assets/emergency/temporary-shelter.jpg', icon: Home, cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/85 to-white', iconBgCls: 'bg-emerald-100', iconCls: 'text-[#087A35]' },
      { title: 'Livelihood & Recovery Support', imageUrl: '/assets/emergency/livelihood-recovery.jpg', icon: Sprout, cardCls: 'border-lime-200 bg-gradient-to-b from-lime-50/85 to-white', iconBgCls: 'bg-lime-100', iconCls: 'text-[#16A34A]' },
    ];

    const scoutPoints = [
      'Disaster Preparedness & First Aid Training',
      'Relief & Rescue Support During Emergencies',
      'Community Service & Social Awareness',
      'Leadership, Survival & Teamwork Skills',
      'Youth Volunteer Network Across India',
    ];

    const takeActionButtons: Array<{
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      btnCls: string;
      targetPage: NgoPageId;
      contactSubject?: string;
    }> = [
      { label: 'Donate for Relief Work', icon: HeartHandshake, btnCls: 'from-[#B91C1C] via-[#DC2626] to-[#991B1B] border-red-300', targetPage: 'donate' },
      { label: 'Volunteer with Us', icon: Users, btnCls: 'from-[#065F2A] via-[#087A35] to-[#16A34A] border-emerald-300', targetPage: 'apply-volunteer' },
      { label: 'Request Emergency Help', icon: FileText, btnCls: 'from-[#C2410C] via-[#EA580C] to-[#F59E0B] border-amber-300', targetPage: 'contact', contactSubject: 'Emergency Relief Help Request' },
      { label: 'Contribute Relief Material', icon: Ambulance, btnCls: 'from-[#0B2545] via-[#1D4ED8] to-[#0284C7] border-sky-300', targetPage: 'contact', contactSubject: 'Contribute Relief Material' },
    ];

    const specialCampaigns: Array<{
      title: string;
      sub?: string;
      icon: React.ComponentType<{ className?: string }>;
      iconCls: string;
      cardCls: string;
    }> = [
      { title: 'Flood Victim Help & Donation', icon: Home, iconCls: 'text-[#0284C7]', cardCls: 'border-sky-200 bg-sky-50/60' },
      { title: 'Emergency Medical Support', icon: Activity, iconCls: 'text-rose-600', cardCls: 'border-rose-200 bg-rose-50/60' },
      { title: 'Relief Kit Distribution', sub: '(Food, Clothes, Hygiene)', icon: ShieldCheck, iconCls: 'text-[#EA580C]', cardCls: 'border-amber-200 bg-amber-50/60' },
      { title: 'Rehabilitation & Home Rebuild Support', icon: Building2, iconCls: 'text-purple-700', cardCls: 'border-purple-200 bg-purple-50/60' },
      { title: 'Education Restart Support', sub: '(for Affected Children)', icon: BookOpen, iconCls: 'text-[#1E3A8A]', cardCls: 'border-indigo-200 bg-indigo-50/60' },
      { title: 'Cattle & Livestock Aid', sub: '(for Rural Families)', icon: Sprout, iconCls: 'text-[#B45309]', cardCls: 'border-yellow-200 bg-yellow-50/60' },
      { title: 'Winter Relief', sub: 'Blanket & Warm Clothes Distribution', icon: Heart, iconCls: 'text-[#1D4ED8]', cardCls: 'border-blue-200 bg-blue-50/60' },
    ];

    const communityBenefits: Array<{
      title: string;
      sub?: string;
      icon: React.ComponentType<{ className?: string }>;
      iconCls: string;
    }> = [
      { title: 'Saves Lives in Emergencies', icon: Heart, iconCls: 'text-rose-600' },
      { title: 'Provides Basic Needs', sub: '(Food, Water, Shelter)', icon: Sprout, iconCls: 'text-[#087A35]' },
      { title: 'Ensures Health & Safety', icon: ShieldCheck, iconCls: 'text-[#16A34A]' },
      { title: 'Restores Education', icon: BookOpen, iconCls: 'text-[#DC2626]' },
      { title: 'Supports Livelihood & Long-Term Recovery', icon: HeartHandshake, iconCls: 'text-[#087A35]' },
      { title: 'Builds Disaster-Ready & Resilient Communities', icon: Users, iconCls: 'text-[#16A34A]' },
    ];

    const programTabs: Array<{ id: NgoPageId; label: string }> = [
      { id: 'scholarship', label: 'Scholarship Program' },
      { id: 'skill-development', label: 'Skill Development' },
      { id: 'health-camps', label: 'Health Campus' },
      { id: 'food-support', label: 'Food Support' },
      { id: 'community-outreach', label: 'Community Outreach' },
      { id: 'emergency-relief', label: 'Emergency Relief' },
    ];

    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-lg sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-32 w-56 rotate-12 rounded-full bg-gradient-to-r from-[#FF8A00]/20 via-[#087A35]/15 to-transparent blur-xl"
          />

          {/* Top Header Row: Org Identity + Emergency Relief Ribbon + Quick Relief Stack */}
          <div className="relative z-10 flex flex-col items-start justify-between gap-4 border-b border-slate-100 pb-5 xl:flex-row xl:items-center">
            <div className="flex items-center gap-3">
              <img
                src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                alt={name}
                className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
              />
              <div>
                <h1 className="text-lg font-black leading-tight text-[#0B2545] sm:text-xl">{name}</h1>
                <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-extrabold text-white">
                  Education &amp; Social Welfare Foundation
                </span>
              </div>
            </div>

            <div className="flex flex-col items-start xl:items-center">
              <div className="inline-flex items-center gap-3 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0B2545] px-5 py-2.5 text-base font-black tracking-tight text-white shadow-md sm:px-7 sm:text-xl">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-rose-600 text-white shadow">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <span className="leading-tight">
                  Emergency Relief &amp; <span className="text-[#FACC15]">Disaster Response Mission</span>
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] font-extrabold text-[#0B2545] sm:text-xs">
                <span>Rapid Response</span>
                <span className="text-[#087A35]">|</span>
                <span>Relief Support</span>
                <span className="text-[#087A35]">|</span>
                <span>Humanitarian Aid</span>
                <span className="text-[#087A35]">|</span>
                <span>Community Recovery</span>
              </div>
            </div>

            <div className="hidden border-l-2 border-[#0B2545]/20 pl-4 text-left text-xs font-black leading-5 text-[#0B2545] xl:block">
              <p>Quick Relief</p>
              <p>Rebuild Lives</p>
              <p className="text-[#087A35]">Stronger Communities</p>
            </div>
          </div>

          {/* Quick Program Switcher */}
          <div className="relative z-10 mt-4 flex flex-wrap items-center gap-2">
            {programTabs.map((pt) => {
              const isCurrent = pt.id === page;
              return (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => onNavigatePage(pt.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                    isCurrent
                      ? 'bg-[#0B2545] text-white shadow-sm'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#087A35]/40 hover:bg-emerald-50 hover:text-[#087A35]'
                  }`}
                >
                  {pt.label}
                </button>
              );
            })}
          </div>

          {/* Row 1 (12 cols): Left Relief Team + Mission | Center 12 Services | Right Scout Program */}
          <div className="mt-6 grid gap-5 lg:grid-cols-12">
            {/* Left Rail (3 cols): Grow India Relief Team + Our Mission */}
            <aside className="flex flex-col justify-between gap-4 lg:col-span-3">
              <div className="overflow-hidden rounded-3xl border border-orange-200 bg-gradient-to-b from-orange-50 via-white to-sky-50/70 shadow-xs">
                <div className="relative h-44 w-full overflow-hidden bg-slate-100">
                  <img
                    src="/assets/emergency/relief-team.jpg"
                    alt="Grow India Relief Team"
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B2545]/85 via-[#0B2545]/35 to-transparent px-3.5 pb-3 pt-8 text-center">
                    <span className="inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-black text-white shadow">
                      Grow India Relief Team
                    </span>
                  </div>
                </div>
                <p className="px-4 py-2.5 text-center text-[11px] font-semibold text-slate-600">
                  On-Ground Rescue, Medical &amp; Humanitarian Aid
                </p>
              </div>

              <div className="flex-1 rounded-3xl border border-indigo-100 bg-gradient-to-b from-sky-50/80 via-white to-purple-50/50 p-5 shadow-xs">
                <div className="inline-flex items-center rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-sm font-black text-white shadow-xs">
                  Our Mission
                </div>
                <p className="mt-3 text-sm font-medium leading-6 text-slate-700">
                  To provide immediate relief, protection and long-term rehabilitation to individuals and communities
                  affected by natural disasters, emergencies and humanitarian crises.
                </p>
              </div>
            </aside>

            {/* Center Panel (6 cols): About Bar + 12 Emergency Relief Services (6x2 Grid) */}
            <div className="flex flex-col rounded-3xl border border-emerald-200/80 bg-white p-4 shadow-xs sm:p-5 lg:col-span-6">
              <div className="flex flex-col items-start gap-3 rounded-2xl bg-gradient-to-r from-sky-50 via-blue-50/70 to-emerald-50/50 p-3 sm:flex-row sm:items-center">
                <div className="inline-flex shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-2 text-xs font-black text-white shadow-sm sm:text-sm">
                  <HeartHandshake className="h-4 w-4 text-amber-300" />
                  <span>About the Emergency Relief Mission</span>
                </div>
                <p className="text-xs font-bold leading-5 text-[#0B2545]">
                  A dedicated humanitarian initiative to respond to natural disasters, emergencies and crisis situations
                  with timely relief, recovery and rehabilitation support.
                </p>
              </div>

              <div className="my-4 flex items-center justify-center gap-3">
                <span className="hidden h-0.5 flex-1 rounded-full bg-gradient-to-r from-transparent to-[#087A35]/40 sm:block" />
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-5 py-1.5 text-xs font-black tracking-wide text-white shadow-sm sm:text-sm">
                  <CheckCircle2 className="h-4 w-4 text-emerald-200" />
                  <span>Our Emergency Relief Services</span>
                </span>
                <span className="hidden h-0.5 flex-1 rounded-full bg-gradient-to-l from-transparent to-[#087A35]/40 sm:block" />
              </div>

              {/* 12 Emergency Relief Service Cards (with real photos) */}
              <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
                {emergencyServices.map((svc) => {
                  const SIcon = svc.icon;
                  return (
                    <article
                      key={svc.title}
                      className={`flex flex-col items-center rounded-2xl border p-2 text-center shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md ${svc.cardCls}`}
                    >
                      <span
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg shadow-2xs ${svc.iconBgCls} ${svc.iconCls}`}
                      >
                        <SIcon className="h-4 w-4" />
                      </span>
                      <div className="mt-1.5 h-16 w-full overflow-hidden rounded-xl border border-white/80 bg-slate-100 shadow-2xs">
                        <img
                          src={svc.imageUrl}
                          alt={svc.title}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      </div>
                      <h3 className="mt-1.5 text-[11px] font-black leading-tight text-[#0B2545]">{svc.title}</h3>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Right Rail (3 cols): Scout Program (Youth for Service & Disaster Readiness) */}
            <aside className="flex flex-col justify-between rounded-3xl border border-purple-200 bg-gradient-to-b from-purple-50/85 via-white to-indigo-50/50 p-5 shadow-xs lg:col-span-3">
              <div>
                <div className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#581C87] via-[#7E22CE] to-[#4C1D95] px-4 py-3 text-white shadow-sm">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FACC15] text-[#581C87] shadow">
                    <Award className="h-5 w-5" />
                  </span>
                  <div className="leading-tight">
                    <p className="text-sm font-black text-[#FDE047]">Scout Program</p>
                    <p className="text-[11px] font-bold text-purple-100">Youth for Service &amp; Disaster Readiness</p>
                  </div>
                </div>

                <div className="mt-3 h-32 w-full overflow-hidden rounded-2xl border border-purple-200/80 bg-slate-100 shadow-xs">
                  <img
                    src="/assets/emergency/scout-program.jpg"
                    alt="Scout Program - Youth for Service & Disaster Readiness"
                    className="h-full w-full object-cover object-top"
                    loading="lazy"
                  />
                </div>

                <ul className="mt-3.5 space-y-2.5">
                  {scoutPoints.map((pt) => (
                    <li key={pt} className="flex items-start gap-2 text-xs font-semibold leading-5 text-slate-700">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#087A35]" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Active Scout CTA button */}
              <button
                type="button"
                onClick={() => onNavigatePage('apply-volunteer')}
                className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border-2 border-purple-300 bg-gradient-to-r from-[#581C87] via-[#7E22CE] to-[#6B21A8] px-4 py-2.5 text-xs font-black text-white shadow-md transition hover:-translate-y-0.5 hover:brightness-105"
              >
                <Users className="h-4 w-4 text-[#FDE047]" />
                <span>Join the Scout Program</span>
                <ArrowRight className="h-3.5 w-3.5 opacity-80" />
              </button>
            </aside>
          </div>

          {/* Row 2: Take Action Now (4 Active Buttons) */}
          <div className="mt-5 flex flex-col items-stretch gap-3 rounded-3xl border border-slate-200/80 bg-slate-50/70 p-4 lg:flex-row lg:items-center">
            <div className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-5 py-2.5 text-xs font-black text-white shadow-sm sm:text-sm">
              <Megaphone className="h-4 w-4 text-amber-300" />
              <span>Take Action Now</span>
            </div>
            <div className="grid flex-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {takeActionButtons.map((btn) => {
                const BIcon = btn.icon;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => {
                      if (btn.targetPage === 'contact' && btn.contactSubject) {
                        openContactWithSubject(btn.contactSubject);
                      } else {
                        onNavigatePage(btn.targetPage);
                      }
                    }}
                    className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border-2 bg-gradient-to-r px-4 py-2.5 text-xs font-black text-white shadow-md transition hover:-translate-y-0.5 hover:brightness-105 ${btn.btnCls}`}
                  >
                    <BIcon className="h-4 w-4 shrink-0" />
                    <span>{btn.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-80" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 3: Special Donation Campaigns (7 Cards) */}
          <div className="mt-5 rounded-3xl border border-purple-200/80 bg-white p-4 shadow-xs">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-gradient-to-r from-[#581C87] via-[#7E22CE] to-[#4C1D95] px-4 py-3 text-xs font-black text-white shadow-sm sm:text-sm">
                <HeartHandshake className="h-5 w-5 text-[#FDE047]" />
                <span>Special Donation Campaigns</span>
              </div>
              <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                {specialCampaigns.map((camp) => {
                  const CIcon = camp.icon;
                  return (
                    <div
                      key={camp.title}
                      className={`flex flex-col items-center justify-center rounded-2xl border p-2.5 text-center ${camp.cardCls}`}
                    >
                      <CIcon className={`h-5 w-5 ${camp.iconCls}`} />
                      <span className="mt-1.5 text-[11px] font-black leading-tight text-[#0B2545]">{camp.title}</span>
                      {camp.sub && <span className="mt-0.5 text-[10px] font-medium leading-tight text-slate-600">{camp.sub}</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 4: Benefit to Community (6 Items) */}
          <div className="mt-5 rounded-3xl border border-emerald-200/80 bg-gradient-to-r from-white via-emerald-50/35 to-white p-4 shadow-xs">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="inline-flex shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-5 py-2.5 text-xs font-black text-white shadow-sm sm:text-sm">
                <Users className="h-4 w-4 text-emerald-200" />
                <span>Benefit to Community</span>
              </div>
              <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                {communityBenefits.map((ben) => {
                  const BIcon = ben.icon;
                  return (
                    <div
                      key={ben.title}
                      className="flex flex-col items-center justify-center rounded-2xl border border-slate-100 bg-white/95 p-2.5 text-center shadow-2xs"
                    >
                      <BIcon className={`h-5 w-5 ${ben.iconCls}`} />
                      <span className="mt-1.5 text-[11px] font-black leading-tight text-[#0B2545]">{ben.title}</span>
                      {ben.sub && <span className="mt-0.5 text-[10px] font-medium leading-tight text-slate-500">{ben.sub}</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Tricolor Accent Wave */}
          <div
            aria-hidden="true"
            className="mt-6 h-2 w-full rounded-full bg-gradient-to-r from-[#0B2545] via-[#FF8A00] to-[#087A35]"
          />
        </section>
      </div>
    );
  }

  // =========================================================================
  // OUR PROJECTS
  // =========================================================================
  if (page === 'projects') {
    return (
      <NgoProjectsPage
        orgName={name}
        cmsProjects={projects}
        mediaUrl={mediaUrl}
        onDonate={(suggestedAmount) =>
          onNavigatePage('donate', suggestedAmount ? String(suggestedAmount) : undefined)
        }
        onNavigatePage={(nextPage, amount) =>
          onNavigatePage(nextPage as NgoPageId, amount ? String(amount) : undefined)
        }
      />
    );
  }

  // =========================================================================
  // OUR IMPACT
  // =========================================================================
  if (page === 'impact') {
    const liveCards = [
      { label: 'Approved Scholarships', value: verifiedStats?.approvedScholarships ?? 0, tone: 'text-[#15803D]' },
      { label: 'Free Education Beneficiaries', value: verifiedStats?.approvedFreeEducation ?? 0, tone: 'text-[#1D4ED8]' },
      { label: 'Verified Volunteers', value: verifiedStats?.verifiedVolunteers ?? 0, tone: 'text-[#5B21B6]' },
      { label: 'Approved Members', value: verifiedStats?.approvedMembers ?? 0, tone: 'text-purple-700' },
      { label: 'Job / Skill Placements', value: verifiedStats?.approvedJobs ?? 0, tone: 'text-sky-700' },
      { label: 'Published Circulars', value: verifiedStats?.publishedNotices ?? data.notices.length, tone: 'text-amber-700' },
    ];
    return (
      <div className="space-y-5">
        <PageHeroBanner
          icon={<BarChart3 className="h-7 w-7" />}
          title="Our Social"
          highlight="Impact"
          subtitle="Verified live portal statistics and approved foundation impact highlights."
          badgeText="Transparent Reporting"
        />
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-lg font-black text-[#240B52]">Live Verified Portal Statistics</h2>
          <p className="mt-1 text-xs text-slate-500">Directly computed from verified database records for {name}.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {liveCards.map((c) => (
              <div key={c.label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-bold text-slate-500">{c.label}</p>
                <p className={`mt-1 text-2xl font-black ${c.tone}`}>{c.value.toLocaleString('en-IN')}</p>
              </div>
            ))}
          </div>
        </section>
        {impactMetrics.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-black text-[#240B52]">Approved Organization Impact Highlights</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {impactMetrics.map((m, idx) => (
                <div key={`${m.label}-${idx}`} className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-center">
                  <p className="text-2xl font-black text-[#14532D]">{m.value}</p>
                  <p className="mt-1 text-xs font-bold text-slate-700">{m.label}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // =========================================================================
  // FREE EDUCATION PROGRAMME (Reference-faithful layout)
  // =========================================================================
  if (page === 'free-education') {
    const freeEduLimit = evaluateFormLimitStatus(portalControls.limits.freeEducation, appCounts.freeEducation);
    if (!portalControls.forms.freeEducation || !freeEduLimit.open) {
      return renderFormClosed(
        'Free Education Programme Form',
        'home',
        !portalControls.forms.freeEducation ? undefined : (freeEduLimit.reason ?? undefined),
        !portalControls.forms.freeEducation ? 'Form Currently Closed' : (freeEduLimit.badgeLabel ?? 'Form Currently Closed'),
      );
    }
    return (
      <div className="space-y-5">
        <PageHeroBanner
          icon={<BookOpen className="h-7 w-7" />}
          title="Free Education"
          highlight="Programme"
          subtitle="Quality education for every child, especially for the underprivileged, so that no child is left behind."
          badgeText="Education for All"
        />
        {renderLimitBanner(freeEduLimit)}

        {/* Middle 3-column grid: About | Programme Benefits | Programme Highlights */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
            <span className="inline-block rounded-full bg-[#2E1065] px-4 py-1 text-xs font-extrabold text-white">About Free Education Programme</span>
            <p className="mt-3 text-sm leading-6 text-slate-700">
              A flagship initiative of <strong>{name}</strong> to provide completely free and quality education to economically weaker, rural, and underprivileged children across India.
            </p>
            <p className="mt-2 rounded-lg bg-emerald-50 p-2.5 text-xs font-bold text-[#14532D]">
              Application Fee: ₹0 (100% Free via Student Login)
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-xs lg:col-span-4">
            <h2 className="flex items-center gap-2 text-base font-black text-[#1E1B4B]">
              <Award className="h-5 w-5 text-[#15803D]" /> Programme Benefits
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {[
                { title: 'Free Study Material', icon: <BookOpen className="h-5 w-5 text-[#15803D]" /> },
                { title: 'Free Online Classes', icon: <GraduationCap className="h-5 w-5 text-[#15803D]" /> },
                { title: 'Expert Guidance & Mentoring', icon: <Users className="h-5 w-5 text-[#15803D]" /> },
                { title: 'Exam Preparation Support', icon: <FileText className="h-5 w-5 text-[#15803D]" /> },
              ].map((b) => (
                <div key={b.title} className="flex flex-col items-center rounded-xl border border-emerald-200 bg-white p-3 text-center shadow-2xs">
                  {b.icon}
                  <p className="mt-1.5 text-xs font-bold text-[#1E1B4B]">{b.title}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
            <span className="inline-block rounded-full bg-[#5B21B6] px-4 py-1 text-xs font-extrabold text-white">Programme Highlights</span>
            <ul className="mt-3 space-y-2 text-xs font-semibold text-slate-700">
              {[
                '100% Free Education',
                'For Underprivileged and Needy Students',
                'Online and Offline Learning Support',
                'Academic & Competitive Exam Guidance',
                'Digital Learning & E-Resources',
                'Focus on Rural and Government School Students',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Who Can Apply + How to Enroll */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
            <span className="inline-block rounded-full bg-[#2E1065] px-4 py-1 text-xs font-extrabold text-white">Who Can Apply?</span>
            <ul className="mt-3 space-y-2 text-xs font-semibold text-slate-700">
              {[
                'Students from Class 1 to 12',
                'Economically weaker section (EWS)',
                'Orphan / Single-parent children',
                'Children from rural and underserved areas',
                'Any deserving student who needs support',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:col-span-8">
            <FourStepStrip
              title="How to Enroll?"
              steps={[
                { num: '01', label: 'Enter Email & Mobile', icon: <UserPlus className="h-5 w-5" /> },
                { num: '02', label: 'Fill Application Form', icon: <FileText className="h-5 w-5" /> },
                { num: '03', label: 'Get Confirmation ID', icon: <Upload className="h-5 w-5" /> },
                { num: '04', label: 'Create Account Anytime', icon: <CheckCircle2 className="h-5 w-5" /> },
              ]}
              ctaLabel="Apply for Free Education Now"
              ctaHref={applyFreeEducationHref}
              ctaTargetProps={applyTargetProps}
              onCtaClick={onOpenDirectApply ? () => onOpenDirectApply({ kind: 'program', programType: 'free_education', title: 'Free Education Programme Application' }) : undefined}
            />
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SCHOLARSHIP PROGRAMME (Showcase + Dedicated NGO Scholarship Examination Portal)
  // =========================================================================
  if (page === 'scholarship') {
    const scholarshipLimit = evaluateFormLimitStatus(portalControls.limits.scholarship, appCounts.scholarship);
    if (!portalControls.forms.scholarship || !scholarshipLimit.open) {
      return renderFormClosed(
        'Scholarship Examination Form',
        'home',
        !portalControls.forms.scholarship ? undefined : (scholarshipLimit.reason ?? undefined),
        !portalControls.forms.scholarship ? 'Form Currently Closed' : (scholarshipLimit.badgeLabel ?? 'Form Currently Closed'),
      );
    }
    const scholarshipExams = data.examinations.filter((e) => e.section === 'scholarships');
    const scholarshipSchemes: Array<{
      title: string;
      desc: string;
      icon: React.ComponentType<{ className?: string }>;
      cardCls: string;
      iconBgCls: string;
      iconCls: string;
    }> = [
      {
        title: 'School Education Scholarship',
        desc: 'For Class 6th – 12th Students',
        icon: BookOpen,
        cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/85 to-white hover:border-amber-400',
        iconBgCls: 'bg-blue-50',
        iconCls: 'text-[#1D4ED8]',
      },
      {
        title: 'Higher Education Scholarship',
        desc: 'For Graduation, Diploma & Professional Courses',
        icon: GraduationCap,
        cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/85 to-white hover:border-sky-400',
        iconBgCls: 'bg-purple-50',
        iconCls: 'text-purple-700',
      },
      {
        title: 'Girl Child Scholarship',
        desc: 'To promote girls’ education and empowerment',
        icon: Sparkles,
        cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/85 to-white hover:border-emerald-400',
        iconBgCls: 'bg-pink-50',
        iconCls: 'text-pink-600',
      },
      {
        title: 'Divyangjan Scholarship',
        desc: 'For specially-abled students',
        icon: HeartHandshake,
        cardCls: 'border-pink-200 bg-gradient-to-b from-pink-50/85 to-white hover:border-pink-400',
        iconBgCls: 'bg-indigo-50',
        iconCls: 'text-[#1E3A8A]',
      },
      {
        title: 'Rural & EWS Scholarship',
        desc: 'For students from rural and economically weaker sections',
        icon: Users,
        cardCls: 'border-purple-200 bg-gradient-to-b from-purple-50/85 to-white hover:border-purple-400',
        iconBgCls: 'bg-emerald-50',
        iconCls: 'text-[#087A35]',
      },
    ];

    const eligibilityPoints = [
      'Indian citizen.',
      'Currently studying in a recognized school/college.',
      'Meets the academic and income criteria (as per scheme guidelines).',
      'Students from rural, EWS, girl child and specially-abled categories are encouraged to apply.',
    ];

    const applicationSteps: Array<{
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      circleCls: string;
    }> = [
      { label: 'Register Online', icon: Laptop, circleCls: 'bg-sky-500 text-white ring-sky-100' },
      { label: 'Fill the Application Form', icon: FileText, circleCls: 'bg-purple-600 text-white ring-purple-100' },
      { label: 'Upload Required Documents', icon: Upload, circleCls: 'bg-[#16A34A] text-white ring-emerald-100' },
      { label: 'Verification & Screening', icon: Search, circleCls: 'bg-amber-500 text-white ring-amber-100' },
      { label: 'Scholarship Award', icon: Award, circleCls: 'bg-rose-500 text-white ring-rose-100' },
    ];

    const advantagesList = [
      'Financial support for your education.',
      'Reduces the burden of fees and other academic expenses.',
      'Helps you continue and complete your studies without interruption.',
      'Encourages meritorious and talented students.',
      'Special support for girls, rural students and Divyangjan.',
      'Builds a stronger and brighter future with equal opportunities.',
    ];

    const scrollToPortal = () => {
      if (typeof document !== 'undefined') {
        document.getElementById('escholarship-portal')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };

    return (
      <div className="space-y-6">
        {renderLimitBanner(scholarshipLimit)}
        <GrowIndiaScholarshipAdvertisementCard
          defaultExpanded
          onApply={() => {
            if (onOpenDirectApply) {
              onOpenDirectApply({
                kind: 'program',
                programType: 'scholarship',
                title: `${name} — शौर्य प्रतिभा परीक्षा {Feb - 2027}`,
              });
              return;
            }
            scrollToPortal();
          }}
        />
        {/* Scholarship Program Visual Showcase */}
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-lg sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-32 w-56 rotate-12 rounded-full bg-gradient-to-r from-[#FF8A00]/20 via-[#087A35]/15 to-transparent blur-xl"
          />

          {/* Top Header Row: Org Identity + Centered Scholarship Program Ribbon */}
          <div className="relative z-10 flex flex-col items-start justify-between gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3">
              <img
                src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                alt={name}
                className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
              />
              <div>
                <h1 className="text-lg font-black leading-tight text-[#0B2545] sm:text-xl">{name}</h1>
                <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-extrabold text-white">
                  Education &amp; Social Welfare Foundation
                </span>
              </div>
            </div>

            <div className="flex flex-col items-start lg:items-center">
              <div className="inline-flex items-center gap-3 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0B2545] px-6 py-2.5 text-lg font-black tracking-tight text-white shadow-md sm:px-8 sm:text-2xl">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white">
                  <GraduationCap className="h-5 w-5" />
                </span>
                <span>
                  Scholarship <span className="text-[#FACC15]">Program</span>
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] font-extrabold text-[#0B2545] sm:text-xs">
                <span>Financial Support for Education</span>
                <span className="text-[#087A35]">|</span>
                <span>Equal Opportunity</span>
                <span className="text-[#087A35]">|</span>
                <span>Brighter Future</span>
              </div>
            </div>
          </div>

          {/* Main 12-Col Bento Grid: Left Students + Mission | Center Schemes + Eligibility + Process | Right Advantages */}
          <div className="mt-6 grid gap-5 lg:grid-cols-12">
            {/* Left Rail (3 cols): Students Photo + Our Scholarship Mission */}
            <aside className="flex flex-col justify-between gap-4 lg:col-span-3">
              <div className="overflow-hidden rounded-3xl border-2 border-white bg-gradient-to-b from-amber-50 via-white to-emerald-50 shadow-md ring-1 ring-emerald-200/80">
                <img
                  src="/assets/mission-students.jpg"
                  alt="Smiling students — Grow India Scholarship Program"
                  className="h-52 w-full object-cover object-top"
                />
              </div>

              <div className="flex-1 rounded-3xl border border-indigo-100 bg-gradient-to-b from-sky-50/75 via-white to-purple-50/50 p-5 shadow-xs">
                <div className="inline-flex items-center rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs sm:text-sm">
                  Our Scholarship Mission
                </div>
                <p className="mt-3 text-sm font-medium leading-6 text-slate-700">
                  To support meritorious and deserving students, especially from rural, economically weaker and
                  underprivileged sections, to continue their education without financial barriers.
                </p>
              </div>
            </aside>

            {/* Center Panel (6 cols): About + 5 Schemes + Eligibility & Application Process + Red Apply CTA */}
            <div className="flex flex-col justify-between gap-5 lg:col-span-6">
              <div className="rounded-3xl border border-emerald-200/80 bg-white p-4 shadow-xs sm:p-5">
                {/* About the Scholarship Program Header */}
                <div className="flex flex-col items-start gap-3 rounded-2xl bg-gradient-to-r from-sky-50 via-blue-50/70 to-emerald-50/50 p-3 sm:flex-row sm:items-center">
                  <div className="inline-flex shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-2 text-xs font-black text-white shadow-sm sm:text-sm">
                    <GraduationCap className="h-4 w-4 text-amber-300" />
                    <span>About the Scholarship Program</span>
                  </div>
                  <p className="text-xs font-bold leading-5 text-[#0B2545]">
                    A need-based and merit-based financial support program to help students pursue quality education and
                    achieve their academic goals.
                  </p>
                </div>

                {/* Launched Scholarship Schemes Divider */}
                <div className="my-4 flex items-center justify-center gap-3">
                  <span className="hidden h-0.5 flex-1 rounded-full bg-gradient-to-r from-transparent to-[#087A35]/40 sm:block" />
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-4 py-1 text-xs font-black tracking-wide text-white shadow-sm">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-200" />
                    <span>Launched Scholarship Schemes</span>
                  </span>
                  <span className="hidden h-0.5 flex-1 rounded-full bg-gradient-to-l from-transparent to-[#087A35]/40 sm:block" />
                </div>

                {/* 5 Launched Scholarship Scheme Cards */}
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                  {scholarshipSchemes.map((scheme) => {
                    const SIcon = scheme.icon;
                    return (
                      <button
                        key={scheme.title}
                        type="button"
                        onClick={scrollToPortal}
                        className={`group flex flex-col items-center rounded-2xl border p-2.5 text-center shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md ${scheme.cardCls}`}
                      >
                        <div className="relative h-20 w-full overflow-hidden rounded-xl border border-white/80 bg-slate-100 shadow-2xs">
                          <img
                            src={pickCardPhoto(scheme.title, '/assets/hero-scholarship.jpg')}
                            alt={scheme.title}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            loading="lazy"
                            decoding="async"
                          />
                          <span
                            className={`absolute bottom-1 right-1 grid h-7 w-7 place-items-center rounded-lg border border-white shadow ${scheme.iconBgCls} ${scheme.iconCls}`}
                          >
                            <SIcon className="h-4 w-4" />
                          </span>
                        </div>
                        <h3 className="mt-2 text-xs font-black leading-snug text-[#0B2545]">{scheme.title}</h3>
                        <p className="mt-1 text-[11px] leading-4 text-slate-600">{scheme.desc}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Eligibility (General) + Application Process Split */}
                <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-12">
                  {/* Eligibility */}
                  <div className="md:col-span-5">
                    <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-3.5 py-1.5 text-xs font-black text-white shadow-xs">
                      <Users className="h-3.5 w-3.5 text-sky-200" />
                      <span>Eligibility (General)</span>
                    </div>
                    <ul className="mt-3 space-y-2">
                      {eligibilityPoints.map((pt) => (
                        <li key={pt} className="flex items-start gap-2 text-xs leading-5 text-slate-700">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#087A35]" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Application Process (5 Steps) */}
                  <div className="border-t border-slate-100 pt-4 md:col-span-7 md:border-l md:border-t-0 md:pl-4 md:pt-0">
                    <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-3.5 py-1.5 text-xs font-black text-white shadow-xs">
                      <FileText className="h-3.5 w-3.5 text-amber-300" />
                      <span>Application Process</span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                      {applicationSteps.map((step, idx) => {
                        const StepIcon = step.icon;
                        return (
                          <div key={step.label} className="relative flex flex-col items-center text-center">
                            <span
                              className={`grid h-11 w-11 place-items-center rounded-full shadow-sm ring-4 ${step.circleCls}`}
                            >
                              <StepIcon className="h-5 w-5" />
                            </span>
                            <span className="mt-1.5 text-[10px] font-black uppercase tracking-wide text-slate-400">
                              Step {idx + 1}
                            </span>
                            <span className="mt-0.5 text-[11px] font-extrabold leading-tight text-[#0B2545]">
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Signature Red-Gold CTA Button: Apply for eScholarship */}
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={scrollToPortal}
                  className="group inline-flex items-center gap-3 rounded-full border-2 border-[#FACC15] bg-gradient-to-r from-[#B91C1C] via-[#DC2626] to-[#EA580C] px-8 py-3.5 text-base font-black tracking-tight text-white shadow-lg transition hover:scale-[1.02] hover:shadow-xl sm:px-10 sm:text-lg"
                >
                  <GraduationCap className="h-6 w-6 text-[#FEF08A]" />
                  <span>Apply for eScholarship</span>
                  <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </button>
              </div>
            </div>

            {/* Right Rail (3 cols): Advantages of the Scholarship */}
            <aside className="flex flex-col rounded-3xl border border-purple-200 bg-gradient-to-b from-purple-50/75 via-white to-indigo-50/40 p-5 shadow-xs lg:col-span-3">
              <div className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#581C87] via-[#7E22CE] to-[#4C1D95] px-4 py-3 text-white shadow-sm">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FACC15] text-[#581C87] shadow">
                  <Award className="h-5 w-5" />
                </span>
                <div className="leading-tight">
                  <p className="text-sm font-black">Advantages of</p>
                  <p className="text-sm font-black text-[#FDE047]">the Scholarship</p>
                </div>
              </div>

              <ul className="mt-4 flex flex-1 flex-col justify-between gap-3">
                {advantagesList.map((adv) => (
                  <li key={adv} className="flex items-start gap-2.5 text-xs font-semibold leading-5 text-slate-700">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#087A35]" />
                    <span>{adv}</span>
                  </li>
                ))}
              </ul>
            </aside>
          </div>

          {/* Bottom Tricolor Accent Wave */}
          <div
            aria-hidden="true"
            className="mt-7 h-2 w-full rounded-full bg-gradient-to-r from-[#0B2545] via-[#FF8A00] to-[#087A35]"
          />
        </section>

        {/* Live Interactive eScholarship Examination Portal */}
        <div id="escholarship-portal" className="scroll-mt-24">
          <NgoScholarshipPortal
            organizationName={name}
            organizationLogoUrl={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
            tagline={tagline}
            contactEmail={contactEmail}
            contactPhone={contactPhone}
            siteSlug={siteSlug}
            brandingRemoved={hideEltnoyBranding}
            paymentGateway={paymentGateway}
            razorpayConfig={razorpayConfig}
            customFeeInr={portalControls.fees.scholarshipFeeInr ?? undefined}
            onContactClick={() => onNavigatePage('contact')}
            onOpenDirectApply={onOpenDirectApply}
          />
        </div>

        {scholarshipExams.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-black text-[#240B52]">Other Published Scholarship Examinations</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {scholarshipExams.map((e) => (
                <article key={e.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                  <div>
                    <p className="text-xs font-bold text-[#5B21B6]">{e.code}</p>
                    <h3 className="text-sm font-extrabold text-[#1E1B4B]">{e.title}</h3>
                    <p className="text-xs text-slate-500">Closes: {dateText(e.applicationCloses)}</p>
                  </div>
                  {onOpenDirectApply ? (
                    <button
                      type="button"
                      onClick={() => onOpenDirectApply({ kind: 'exam', examCode: e.code, title: e.title, category: e.category, mode: e.mode, feeRupees: e.feeRupees })}
                      className="rounded-lg bg-[#EA580C] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#C2410C]"
                    >
                      Apply Now
                    </button>
                  ) : (
                    <a href={applyScholarshipHref} {...applyTargetProps} className="rounded-lg bg-[#EA580C] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#C2410C]">
                      Apply Now
                    </a>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // =========================================================================
  // STUDENT LOGIN, ADMIT CARD & RESULTS PORTAL (In-Page Inside NGO Website)
  // =========================================================================
  if (page === 'student-login') {
    return (
      <div className="space-y-5">
        <PageHeroBanner
          icon={<GraduationCap className="h-7 w-7" />}
          title="Student Login,"
          highlight="Admit Card & Results"
          subtitle="Sign in with your Registration Number / OTR ID to download your Admit Card, check Scholarship Results, and manage applications right here."
          badgeText="In-Site Candidate Portal"
        />
        <GrowIndiaScholarshipAdvertisementCard
          onApply={() => onNavigatePage('scholarship')}
        />
        <NgoScholarshipPortal
          organizationName={name}
          organizationLogoUrl={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
          tagline={tagline}
          contactEmail={contactEmail}
          contactPhone={contactPhone}
          siteSlug={siteSlug}
          brandingRemoved={Boolean(data.site.brandingRemoved)}
          initialView="login"
          paymentGateway={paymentGateway}
          razorpayConfig={razorpayConfig}
          customFeeInr={portalControls.fees.scholarshipFeeInr ?? undefined}
          onContactClick={() => onNavigatePage('contact')}
          onOpenDirectApply={onOpenDirectApply}
        />
      </div>
    );
  }

  // =========================================================================
  // BECOME A MEMBER (Reference-faithful layout)
  // =========================================================================
  if (page === 'live-meet') {
    const creatorName = data.institute?.head?.name?.trim() || name;
    const creatorDesignation = data.institute?.head?.designation?.trim() || 'Director';
    return (
      <NgoLiveMeetPortal
        org={{
          orgName: name,
          logoSrc: data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg',
          registrationNumber: data.institute?.registrationNumber || 'Registered NGO',
          tagline: data.site.tagline || 'Education | Empowerment | Equality | Opportunity',
          managerName: creatorName,
          managerDesignation: creatorDesignation,
          siteSlug: siteSlug || data.site.username || '',
        }}
        onNavigate={(p) => onNavigatePage(p)}
      />
    );
  }

  if (page === 'become-member' || page === 'verify-member' || page === 'member-portal') {
    if (page === 'become-member' && !portalControls.forms.membership) {
      return renderFormClosed('Become a Member Registration Form');
    }
    const creatorName = data.institute?.head?.name?.trim() || name;
    const creatorDesignation = data.institute?.head?.designation?.trim() || 'Manager';
    return (
      <NgoMembershipPage
        mode={page === 'verify-member' ? 'verify' : page === 'member-portal' ? 'portal' : 'register'}
        initialSearchCode={initialMemberVerifyId}
        customFeeInr={portalControls.fees.membershipFeeInr ?? undefined}
        razorpayConfig={razorpayConfig}
        org={{
          orgName: name,
          logoSrc: data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg',
          registrationNumber: data.institute?.registrationNumber || '',
          contactEmail,
          contactPhone,
          address,
          website: data.institute?.website || '',
          managerName: creatorName,
          managerDesignation: creatorDesignation,
          tagline: data.site.tagline || '',
          siteSlug: siteSlug || data.site.username || '',
        }}
      />
    );
  }

  // =========================================================================
  // VOLUNTEER (Links directly to the SEPARATE Volunteer Portal)
  // =========================================================================
  // =========================================================================
  // BECOME A PARTNER (Exact Reference Design)
  // =========================================================================
  if (page === 'become-partner') {
    const whoCanPartner: Array<{
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      cardCls: string;
      iconCls: string;
    }> = [
      { label: 'NGOs', icon: Sprout, cardCls: 'border-emerald-200 bg-emerald-50/70', iconCls: 'text-[#087A35]' },
      { label: 'Schools & Colleges', icon: GraduationCap, cardCls: 'border-sky-200 bg-sky-50/70', iconCls: 'text-[#1D4ED8]' },
      { label: 'Hospitals & Clinics', icon: Building2, cardCls: 'border-rose-200 bg-rose-50/70', iconCls: 'text-rose-600' },
      { label: 'Companies / CSR Teams', icon: Briefcase, cardCls: 'border-indigo-200 bg-indigo-50/70', iconCls: 'text-[#1E3A8A]' },
      { label: 'Community Leaders', icon: Users, cardCls: 'border-lime-200 bg-lime-50/70', iconCls: 'text-[#087A35]' },
      { label: 'Donors & Organisations', icon: HeartHandshake, cardCls: 'border-amber-200 bg-amber-50/70', iconCls: 'text-[#EA580C]' },
    ];

    const partnershipOpportunities: Array<{
      title: string;
      desc: string;
      icon: React.ComponentType<{ className?: string }>;
      cardCls: string;
      iconCls: string;
    }> = [
      { title: 'CSR Partnership', desc: 'Drive meaningful social impact through your CSR initiatives.', icon: Building2, cardCls: 'border-amber-200 bg-amber-50/75', iconCls: 'text-[#EA580C]' },
      { title: 'Education Partnership', desc: 'Support quality education, learning resources and student development.', icon: GraduationCap, cardCls: 'border-sky-200 bg-sky-50/75', iconCls: 'text-[#1D4ED8]' },
      { title: 'Health Partnership', desc: 'Collaborate for healthcare access, awareness and preventive care.', icon: Heart, cardCls: 'border-emerald-200 bg-emerald-50/75', iconCls: 'text-[#087A35]' },
      { title: 'Skill Development Partnership', desc: 'Enable youth and communities with job-oriented skills and training.', icon: Users, cardCls: 'border-purple-200 bg-purple-50/75', iconCls: 'text-[#4C1D95]' },
      { title: 'Community Outreach Partnership', desc: 'Work together for grassroots engagement and community well-being.', icon: HeartHandshake, cardCls: 'border-lime-200 bg-lime-50/75', iconCls: 'text-[#087A35]' },
      { title: 'Emergency Relief Partnership', desc: 'Join hands for rapid support during natural disasters and humanitarian needs.', icon: ShieldCheck, cardCls: 'border-rose-200 bg-rose-50/75', iconCls: 'text-[#DC2626]' },
      { title: 'Digital / Technology Partnership', desc: 'Leverage technology for education, healthcare, community programs and greater outreach.', icon: Globe, cardCls: 'border-blue-200 bg-blue-50/75', iconCls: 'text-[#1D4ED8]' },
    ];

    const partnershipProcess: Array<{
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      cardCls: string;
      iconCls: string;
    }> = [
      { label: 'Submit Interest', icon: FileText, cardCls: 'border-sky-200 bg-sky-50/70', iconCls: 'text-[#1D4ED8]' },
      { label: 'Discussion Meeting', icon: Users, cardCls: 'border-amber-200 bg-amber-50/70', iconCls: 'text-[#EA580C]' },
      { label: 'Document Review', icon: ShieldCheck, cardCls: 'border-emerald-200 bg-emerald-50/70', iconCls: 'text-[#087A35]' },
      { label: 'Collaboration Planning', icon: Target, cardCls: 'border-indigo-200 bg-indigo-50/70', iconCls: 'text-[#4338CA]' },
      { label: 'Approval', icon: CheckCircle2, cardCls: 'border-lime-200 bg-lime-50/70', iconCls: 'text-[#15803D]' },
      { label: 'Launch Partnership', icon: Sparkles, cardCls: 'border-orange-200 bg-orange-50/70', iconCls: 'text-[#EA580C]' },
    ];

    const collaborationAreas: Array<{
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      cardCls: string;
      iconCls: string;
    }> = [
      { label: 'Scholarships', icon: GraduationCap, cardCls: 'bg-sky-50 border-sky-200', iconCls: 'text-[#1D4ED8]' },
      { label: 'Medical Camps', icon: Stethoscope, cardCls: 'bg-rose-50 border-rose-200', iconCls: 'text-rose-600' },
      { label: 'Food Support', icon: Utensils, cardCls: 'bg-amber-50 border-amber-200', iconCls: 'text-[#EA580C]' },
      { label: 'Women Empowerment', icon: Heart, cardCls: 'bg-pink-50 border-pink-200', iconCls: 'text-pink-600' },
      { label: 'Child Welfare', icon: Users, cardCls: 'bg-orange-50 border-orange-200', iconCls: 'text-[#EA580C]' },
      { label: 'Rural Development', icon: Home, cardCls: 'bg-emerald-50 border-emerald-200', iconCls: 'text-[#087A35]' },
      { label: 'Sanitary Pad Distribution', icon: ShieldCheck, cardCls: 'bg-rose-50 border-rose-200', iconCls: 'text-rose-600' },
      { label: 'Volunteer Programs', icon: HeartHandshake, cardCls: 'bg-blue-50 border-blue-200', iconCls: 'text-[#1D4ED8]' },
      { label: 'Disaster Relief', icon: Droplets, cardCls: 'bg-cyan-50 border-cyan-200', iconCls: 'text-[#0284C7]' },
      { label: 'Skill Training', icon: Award, cardCls: 'bg-amber-50 border-amber-200', iconCls: 'text-[#D97706]' },
    ];

    const whyPartnerPoints: Array<{
      lead: string;
      rest: string;
      icon: React.ComponentType<{ className?: string }>;
    }> = [
      { lead: 'Wider social impact', rest: 'across education, health, livelihood and community development.', icon: Users },
      { lead: 'Strong community reach,', rest: 'including rural and underserved areas.', icon: MapPin },
      { lead: 'Transparent and accountable collaboration', rest: 'with regular updates and impact reporting.', icon: ShieldCheck },
      { lead: 'Branding visibility', rest: 'through joint initiatives, events and communication.', icon: Globe },
      { lead: 'Meaningful CSR outcomes', rest: 'aligned with social impact and SDG goals.', icon: Activity },
      { lead: 'Opportunities for volunteer engagement', rest: 'for your teams and networks.', icon: HeartHandshake },
      { lead: 'Long-term, sustainable community change', rest: 'beyond short-term interventions.', icon: Sprout },
    ];

    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-lg sm:p-8">
          {/* Top Banner Header: Left Photo | Center Brand + Become a Partner | Right Photo */}
          <div className="grid items-center gap-4 border-b border-slate-100 pb-6 lg:grid-cols-12">
            <div className="hidden overflow-hidden rounded-2xl border border-emerald-100 shadow-sm lg:col-span-3 lg:block">
              <img
                src="/assets/mission-students.jpg"
                alt="Grow India Education & Community Impact"
                className="h-32 w-full object-cover object-top"
                loading="lazy"
                decoding="async"
              />
            </div>

            <div className="flex flex-col items-center text-center lg:col-span-6">
              <div className="flex items-center gap-3">
                <img
                  src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                  alt={name}
                  className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
                />
                <div className="text-left">
                  <p className="text-xl font-black leading-tight text-[#0B2545] sm:text-2xl">{name}</p>
                  <p className="text-[11px] font-extrabold text-slate-700">Education and Social Welfare Foundation</p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-center gap-3">
                <span className="hidden h-1 w-10 rounded-full bg-gradient-to-r from-transparent to-[#FF8A00] sm:block" />
                <h1 className="text-3xl font-black tracking-tight text-[#0B2545] sm:text-4xl">
                  Become a <span className="text-[#087A35]">Partner</span>
                </h1>
                <span className="hidden h-1 w-10 rounded-full bg-gradient-to-l from-transparent to-[#FF8A00] sm:block" />
              </div>
              <p className="mt-1.5 text-xs font-extrabold text-[#0B2545] sm:text-sm">
                Collaborate for Social Impact, Education and Community Development
              </p>
            </div>

            <div className="hidden overflow-hidden rounded-2xl border border-emerald-100 shadow-sm lg:col-span-3 lg:block">
              <img
                src="/assets/gallery-plantation.jpg"
                alt="Sustainable Growth & Partnership"
                className="h-32 w-full object-cover"
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>

          {/* Main 12-Col Bento Grid */}
          <div className="mt-6 grid gap-5 lg:grid-cols-12">
            {/* Left Rail (3 cols): About Partnership + Who Can Partner? */}
            <aside className="flex flex-col gap-5 lg:col-span-3">
              <div className="overflow-hidden rounded-3xl border border-emerald-200/80 bg-white shadow-xs">
                <div className="flex items-center gap-2 bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35] px-4 py-2.5 text-sm font-black text-white">
                  <HeartHandshake className="h-4 w-4 text-amber-300" />
                  <span>About Partnership</span>
                </div>
                <div className="p-4">
                  <div className="overflow-hidden rounded-2xl border border-emerald-100 bg-slate-100 shadow-2xs">
                    <img
                      src="/assets/emergency/relief-team.jpg"
                      alt="Grow India Partnership Collaboration"
                      className="h-32 w-full object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                  <p className="mt-3 border-l-2 border-[#FF8A00] pl-3 text-xs font-medium leading-5 text-slate-700">
                    Organizations, organisations, CSR teams, donors, training partners, healthcare partners, and
                    community groups can collaborate with <strong className="text-[#0B2545]">Grow India Education and Social Welfare Foundation</strong> to create lasting social impact.
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-3xl border border-emerald-200/80 bg-white shadow-xs">
                <div className="flex items-center gap-2 bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-4 py-2.5 text-sm font-black text-white">
                  <Users className="h-4 w-4 text-emerald-100" />
                  <span>Who Can Partner?</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 p-3.5 sm:grid-cols-3 lg:grid-cols-2">
                  {whoCanPartner.map((item) => {
                    const WIcon = item.icon;
                    return (
                      <div
                        key={item.label}
                        className={`flex flex-col items-center justify-center rounded-2xl border p-3 text-center shadow-2xs ${item.cardCls}`}
                      >
                        <WIcon className={`h-6 w-6 ${item.iconCls}`} />
                        <p className="mt-1.5 text-[11px] font-black leading-tight text-[#0B2545]">{item.label}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* Center Panel (6 cols): Partnership Opportunities + Process + Collaboration Areas */}
            <div className="flex flex-col gap-5 lg:col-span-6">
              {/* Partnership Opportunities (7 Cards: 4 + 3) */}
              <div className="overflow-hidden rounded-3xl border border-emerald-200/80 bg-white shadow-xs">
                <div className="flex items-center gap-2 bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35] px-4 py-2.5 text-sm font-black text-white">
                  <Users className="h-4 w-4 text-amber-300" />
                  <span>Partnership Opportunities</span>
                </div>
                <div className="space-y-3 p-4">
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {partnershipOpportunities.slice(0, 4).map((opp) => {
                      const OIcon = opp.icon;
                      return (
                        <article key={opp.title} className={`flex flex-col items-center rounded-2xl border p-3 text-center shadow-2xs ${opp.cardCls}`}>
                          <OIcon className={`h-7 w-7 ${opp.iconCls}`} />
                          <h3 className="mt-2 text-xs font-black leading-snug text-[#0B2545]">{opp.title}</h3>
                          <p className="mt-1 text-[11px] leading-4 text-slate-600">{opp.desc}</p>
                        </article>
                      );
                    })}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {partnershipOpportunities.slice(4).map((opp) => {
                      const OIcon = opp.icon;
                      return (
                        <article key={opp.title} className={`flex flex-col items-center rounded-2xl border p-3 text-center shadow-2xs ${opp.cardCls}`}>
                          <OIcon className={`h-7 w-7 ${opp.iconCls}`} />
                          <h3 className="mt-2 text-xs font-black leading-snug text-[#0B2545]">{opp.title}</h3>
                          <p className="mt-1 text-[11px] leading-4 text-slate-600">{opp.desc}</p>
                        </article>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Our Partnership Process (6 Steps) */}
              <div className="overflow-hidden rounded-3xl border border-emerald-200/80 bg-white shadow-xs">
                <div className="flex items-center gap-2 bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35] px-4 py-2.5 text-sm font-black text-white">
                  <CheckCircle2 className="h-4 w-4 text-amber-300" />
                  <span>Our Partnership Process</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-3 xl:grid-cols-6">
                  {partnershipProcess.map((step, idx) => {
                    const PIcon = step.icon;
                    return (
                      <div key={step.label} className={`relative flex flex-col items-center rounded-2xl border p-2.5 text-center shadow-2xs ${step.cardCls}`}>
                        <PIcon className={`h-6 w-6 ${step.iconCls}`} />
                        <span className="mt-1 text-[9px] font-black uppercase text-slate-400">Step {idx + 1}</span>
                        <p className="mt-0.5 text-[11px] font-black leading-tight text-[#0B2545]">{step.label}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Collaboration Areas (10 Compact Tiles) */}
              <div className="overflow-hidden rounded-3xl border border-emerald-200/80 bg-white shadow-xs">
                <div className="flex items-center gap-2 bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35] px-4 py-2.5 text-sm font-black text-white">
                  <Target className="h-4 w-4 text-amber-300" />
                  <span>Collaboration Areas</span>
                </div>
                <div className="grid grid-cols-2 gap-2 p-3.5 sm:grid-cols-5">
                  {collaborationAreas.map((area) => {
                    const AIcon = area.icon;
                    return (
                      <div key={area.label} className={`flex flex-col items-center justify-center rounded-xl border p-2 text-center shadow-2xs ${area.cardCls}`}>
                        <AIcon className={`h-5 w-5 ${area.iconCls}`} />
                        <p className="mt-1 text-[10px] font-black leading-tight text-[#0B2545]">{area.label}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Rail (3 cols): Why Partner With Us? */}
            <aside className="flex flex-col lg:col-span-3">
              <div className="flex-1 overflow-hidden rounded-3xl border border-emerald-200/80 bg-gradient-to-b from-emerald-50/40 via-white to-sky-50/40 shadow-xs">
                <div className="flex items-center gap-2 bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-4 py-2.5 text-sm font-black text-white">
                  <Award className="h-4 w-4 text-[#FACC15]" />
                  <span>Why Partner With Us?</span>
                </div>
                <ul className="divide-y divide-slate-100 p-4">
                  {whyPartnerPoints.map((pt) => {
                    const WIcon = pt.icon;
                    return (
                      <li key={pt.lead} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
                        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-100 text-[#087A35]">
                          <WIcon className="h-4 w-4" />
                        </span>
                        <p className="text-xs leading-5 text-slate-700">
                          <strong className="font-extrabold text-[#0B2545]">{pt.lead}</strong> {pt.rest}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </aside>
          </div>

          {/* 3 Bottom Action Buttons */}
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              { label: 'Apply for Partnership', target: 'apply-partnership' as NgoPageId, icon: HeartHandshake, cls: 'from-[#0B2545] via-[#1D4ED8] to-[#0284C7] border-sky-300' },
              { label: 'CSR Partnership Request', target: 'apply-partnership' as NgoPageId, icon: Users, cls: 'from-[#065F2A] via-[#087A35] to-[#16A34A] border-emerald-300' },
              { label: 'Organisational Collaboration', target: 'institutional-collaboration' as NgoPageId, icon: Building2, cls: 'from-[#C2410C] via-[#EA580C] to-[#F59E0B] border-amber-300' },
            ].map((btn) => {
              const BIcon = btn.icon;
              return (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => onNavigatePage(btn.target)}
                  className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border-2 bg-gradient-to-r px-5 py-3 text-sm font-black text-white shadow-md transition hover:-translate-y-0.5 hover:brightness-105 ${btn.cls}`}
                >
                  <BIcon className="h-4 w-4 shrink-0" />
                  <span>{btn.label}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              );
            })}
          </div>

          {/* Bottom Tagline Banner */}
          <div className="mt-5 flex items-center justify-center gap-3 rounded-full bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35] px-6 py-3 text-center text-xs font-extrabold text-white shadow-md sm:text-base">
            <Sprout className="h-5 w-5 shrink-0 text-[#FACC15]" />
            <span>
              Together we can build <span className="italic text-[#FDE047]">stronger communities</span> and create{' '}
              <span className="italic text-[#86EFAC]">lasting change.</span>
            </span>
          </div>
        </section>
      </div>
    );
  }

  if (page === 'apply-partnership') {
    if (!portalControls.forms.partnership) {
      return renderFormClosed('Partnership Application Form', 'become-partner');
    }
    return (
      <NgoPartnershipForm
        siteSlug={siteSlug || data.site.username || ''}
        orgName={name}
        logoSrc={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
        upiId={activeUpiId}
        upiPayeeName={activeUpiPayee}
        customFeeInr={portalControls.fees.partnershipFeeInr ?? undefined}
        razorpayConfig={razorpayConfig}
        onBack={() => onNavigatePage('become-partner')}
      />
    );
  }

  if (page === 'apply-volunteer' || page === 'volunteer-portal') {
    if (page === 'apply-volunteer' && !portalControls.forms.volunteer) {
      return renderFormClosed('Volunteer Registration Form', 'volunteer');
    }
    return (
      <NgoVolunteerPortal
        embedded
        brandingRemoved={hideEltnoyBranding}
        initialMode={page === 'volunteer-portal' ? 'login' : 'register'}
        siteSlug={siteSlug || data.site.username || ''}
        orgName={name}
        logoSrc={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
        upiId={activeUpiId}
        upiPayeeName={activeUpiPayee}
        customFeeInr={portalControls.fees.volunteerFeeInr ?? undefined}
        razorpayConfig={razorpayConfig}
        onBack={() => onNavigatePage('volunteer')}
      />
    );
  }

  if (page === 'institutional-collaboration') {
    if (!portalControls.forms.partnership) {
      return renderFormClosed('Organisational Collaboration Form', 'become-partner');
    }
    return (
      <NgoInstitutionalCollaborationForm
        siteSlug={siteSlug || data.site.username || ''}
        orgName={name}
        logoSrc={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
        upiId={activeUpiId}
        upiPayeeName={activeUpiPayee}
        customFeeInr={portalControls.fees.collaborationFeeInr ?? undefined}
        razorpayConfig={razorpayConfig}
        onBack={() => onNavigatePage('become-partner')}
      />
    );
  }

  if (page === 'internship') {
    if (!portalControls.forms.internship) {
      return renderFormClosed('Internship Application Form');
    }
    return (
      <NgoInternshipPage
        siteSlug={siteSlug || data.site.username || ''}
        orgName={name}
        logoSrc={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
      />
    );
  }

  if (page === 'crowdfunding') {
    return (
      <NgoCrowdfundingPage
        siteSlug={siteSlug || data.site.username || ''}
        orgName={name}
        logoSrc={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
        onNavigatePage={onNavigatePage}
        onDonateToCampaign={onSelectDonateCampaign}
      />
    );
  }

  if (page === 'downloads') {
    return (
      <NgoDownloadCenter
        orgName={name}
        logoSrc={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
        onNavigatePage={onNavigatePage}
      />
    );
  }

  if (page === 'policies') {
    return (
      <NgoPoliciesPage
        orgName={name}
        logoSrc={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
        onBack={() => onNavigatePage('downloads')}
      />
    );
  }

  if (page === 'volunteer') {
    const workAreas: Array<{
      title: string;
      sub?: string;
      imageUrl?: string;
      icon: React.ComponentType<{ className?: string }>;
      cardCls: string;
      iconBgCls: string;
      iconCls: string;
    }> = [
      { title: 'Education Support', imageUrl: '/assets/gallery-classroom.jpg', icon: BookOpen, cardCls: 'border-amber-200 bg-gradient-to-b from-amber-50/70 to-white', iconBgCls: 'bg-sky-100', iconCls: 'text-[#1D4ED8]' },
      { title: 'Health & Medical Camps', imageUrl: '/assets/gallery-health.jpg', icon: Stethoscope, cardCls: 'border-rose-200 bg-gradient-to-b from-rose-50/70 to-white', iconBgCls: 'bg-rose-100', iconCls: 'text-rose-600' },
      { title: 'Disaster Relief', sub: '(Flood, Fire, Cyclone, Earthquake)', imageUrl: '/assets/emergency/flood-relief.jpg', icon: HeartHandshake, cardCls: 'border-sky-200 bg-gradient-to-b from-sky-50/70 to-white', iconBgCls: 'bg-sky-100', iconCls: 'text-[#0284C7]' },
      { title: 'Environment & Cleanliness', sub: '(Tree Plantation)', imageUrl: '/assets/gallery-plantation.jpg', icon: Sprout, cardCls: 'border-emerald-200 bg-gradient-to-b from-emerald-50/70 to-white', iconBgCls: 'bg-emerald-100', iconCls: 'text-[#087A35]' },
      { title: 'Menstrual Hygiene', sub: '(Sanitary Pad Drive)', imageUrl: '/assets/gallery-women.jpg', icon: Heart, cardCls: 'border-pink-200 bg-gradient-to-b from-pink-50/70 to-white', iconBgCls: 'bg-pink-100', iconCls: 'text-pink-600' },
      { title: 'Community Outreach & Awareness', imageUrl: '/assets/emergency/relief-team.jpg', icon: Users, cardCls: 'border-lime-200 bg-gradient-to-b from-lime-50/70 to-white', iconBgCls: 'bg-emerald-100', iconCls: 'text-[#087A35]' },
      { title: 'Food Support & Nutrition', imageUrl: '/assets/emergency/food-water.jpg', icon: Utensils, cardCls: 'border-orange-200 bg-gradient-to-b from-orange-50/70 to-white', iconBgCls: 'bg-orange-100', iconCls: 'text-[#EA580C]' },
      { title: 'Elderly Care & Support', imageUrl: '/assets/hero-health.jpg', icon: Users, cardCls: 'border-purple-200 bg-gradient-to-b from-purple-50/70 to-white', iconBgCls: 'bg-purple-100', iconCls: 'text-purple-700' },
      { title: 'Skill Development & Digital Literacy', imageUrl: '/assets/gallery-skills.jpg', icon: GraduationCap, cardCls: 'border-blue-200 bg-gradient-to-b from-blue-50/70 to-white', iconBgCls: 'bg-blue-100', iconCls: 'text-[#1D4ED8]' },
      { title: 'Scout Program', sub: '(Youth Leadership)', imageUrl: '/assets/emergency/scout-program.jpg', icon: Award, cardCls: 'border-indigo-200 bg-gradient-to-b from-indigo-50/70 to-white', iconBgCls: 'bg-purple-100', iconCls: 'text-purple-700' },
      { title: 'Rural Development & Livelihood', imageUrl: '/assets/emergency/livelihood-recovery.jpg', icon: Home, cardCls: 'border-teal-200 bg-gradient-to-b from-teal-50/70 to-white', iconBgCls: 'bg-sky-100', iconCls: 'text-[#0369A1]' },
      { title: 'Blood & Organ Donation Awareness', icon: Heart, cardCls: 'border-rose-200 bg-gradient-to-b from-rose-50/85 to-white', iconBgCls: 'bg-rose-600', iconCls: 'text-white' },
    ];

    const whoCanVolunteer = [
      'Students (School / College)',
      'Working Professionals',
      'Homemakers',
      'Retired Citizens',
      'Any Citizen (18 years & above)',
    ];

    const registrationSteps: Array<{
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      bgCls: string;
    }> = [
      { label: 'Register Online', icon: Globe, bgCls: 'bg-purple-600' },
      { label: 'Fill the Volunteer Form', icon: FileText, bgCls: 'bg-orange-500' },
      { label: 'Upload Documents (If Required)', icon: Upload, bgCls: 'bg-emerald-600' },
      { label: 'Verification by Team', icon: ShieldCheck, bgCls: 'bg-blue-600' },
      { label: 'Get Volunteer ID & Join Activities', icon: Award, bgCls: 'bg-rose-600' },
    ];

    const volunteerBenefits = [
      'Official Volunteer ID Card',
      'Participation Certificate',
      'Work Experience & Skill Development',
      'Priority in Foundation Programs (Training, Internship, Leadership)',
      'Recognition & Award Opportunities',
      'Network with Social Leaders & Experts',
      'Chance to Lead Community Projects',
      'Build a Strong Social Impact Profile (Useful for Higher Studies & Career)',
    ];

    const bottomPillars: Array<{ label: string; icon: React.ComponentType<{ className?: string }> }> = [
      { label: 'Volunteer', icon: HeartHandshake },
      { label: 'Serve', icon: Users },
      { label: 'Learn', icon: BookOpen },
      { label: 'Lead', icon: Award },
      { label: 'Create Impact', icon: Sprout },
    ];

    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 shadow-lg sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-32 w-56 rotate-12 rounded-full bg-gradient-to-r from-[#FF8A00]/20 via-[#087A35]/15 to-transparent blur-xl"
          />

          {/* Top Header Row: Org Identity + Volunteer Registration Program Ribbon */}
          <div className="relative z-10 flex flex-col items-start justify-between gap-4 border-b border-slate-100 pb-5 xl:flex-row xl:items-center">
            <div className="flex items-center gap-3">
              <img
                src={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
                onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }}
                alt={name}
                className="h-14 w-14 shrink-0 rounded-2xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
              />
              <div>
                <h1 className="text-lg font-black leading-tight text-[#0B2545] sm:text-xl">{name}</h1>
                <span className="mt-1 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-extrabold text-white">
                  Education &amp; Social Welfare Foundation
                </span>
              </div>
            </div>

            <div className="flex flex-col items-start xl:items-center">
              <div className="inline-flex items-center gap-3 rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0B2545] px-5 py-2.5 text-base font-black tracking-tight text-white shadow-md sm:px-7 sm:text-xl">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#1D4ED8] shadow">
                  <HeartHandshake className="h-5 w-5" />
                </span>
                <span className="leading-tight">
                  Volunteer Registration <span className="text-[#FACC15]">Program</span>
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-extrabold text-[#0B2545] sm:text-xs">
                <span>Serve Society</span>
                <span className="text-[#087A35]">|</span>
                <span>Gain Experience</span>
                <span className="text-[#087A35]">|</span>
                <span>Be a Changemaker</span>
              </div>
            </div>
          </div>

          {/* Main 3-Column Layout: Left Hero+Intro | Center Work Areas+Eligibility+Process | Right Benefits+CTA */}
          <div className="mt-6 grid gap-5 lg:grid-cols-12">
            {/* Left Rail (3 cols): Volunteer Team Hero + Be a Grow India Volunteer */}
            <aside className="flex flex-col justify-between gap-4 lg:col-span-3">
              <div className="overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-b from-sky-50 via-white to-emerald-50/70 shadow-xs">
                <div className="relative h-52 w-full overflow-hidden bg-slate-100">
                  <img
                    src="/assets/mission-students.jpg"
                    alt="Grow India Volunteers"
                    className="h-full w-full object-cover object-top"
                    loading="lazy"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-1.5 bg-gradient-to-r from-[#FF8A00] via-white to-[#087A35]" />
                </div>
                <div className="p-4">
                  <div className="inline-flex items-center rounded-full border-r-4 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs sm:text-sm">
                    Be a Grow India Volunteer
                  </div>
                  <p className="mt-3 text-xs font-medium leading-6 text-slate-700 sm:text-sm">
                    Join our nation-wide volunteer network to work for education, health, disaster relief, rural
                    development and community welfare. Contribute your time, skills and passion to create a better and
                    more inclusive society.
                  </p>
                </div>
              </div>
            </aside>

            {/* Center Panel (6 cols): About Bar + 12 Work Areas + Who Can Volunteer & Registration Process */}
            <div className="flex flex-col gap-4 lg:col-span-6">
              <div className="rounded-3xl border border-emerald-200/80 bg-white p-4 shadow-xs sm:p-5">
                <div className="flex flex-col items-start gap-3 rounded-2xl bg-gradient-to-r from-sky-50 via-blue-50/70 to-emerald-50/50 p-3 sm:flex-row sm:items-center">
                  <div className="inline-flex shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-2 text-xs font-black text-white shadow-sm sm:text-sm">
                    <Users className="h-4 w-4 text-amber-300" />
                    <span>About the Volunteer Program</span>
                  </div>
                  <p className="text-xs font-bold leading-5 text-[#0B2545]">
                    A structured volunteer platform that connects compassionate individuals with real social projects to
                    serve communities and drive positive change across India.
                  </p>
                </div>

                <div className="my-4 flex items-center justify-center gap-3">
                  <span className="hidden h-0.5 flex-1 rounded-full bg-gradient-to-r from-transparent to-[#087A35]/40 sm:block" />
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-5 py-1.5 text-xs font-black tracking-wide text-white shadow-sm sm:text-sm">
                    <CheckCircle2 className="h-4 w-4 text-emerald-200" />
                    <span>Volunteer Opportunities (Work Areas)</span>
                  </span>
                  <span className="hidden h-0.5 flex-1 rounded-full bg-gradient-to-l from-transparent to-[#087A35]/40 sm:block" />
                </div>

                {/* 12 Work Area Cards */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                  {workAreas.map((area) => {
                    const AIcon = area.icon;
                    return (
                      <article
                        key={area.title}
                        className={`flex flex-col items-center rounded-2xl border p-2 text-center shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md ${area.cardCls}`}
                      >
                        {area.imageUrl ? (
                          <div className="relative h-16 w-full overflow-hidden rounded-xl border border-white/80 bg-slate-100 shadow-2xs">
                            <img
                              src={area.imageUrl}
                              alt={area.title}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                            <span
                              className={`absolute -bottom-0.5 right-1 grid h-6 w-6 place-items-center rounded-lg border border-white shadow ${area.iconBgCls} ${area.iconCls}`}
                            >
                              <AIcon className="h-3.5 w-3.5" />
                            </span>
                          </div>
                        ) : (
                          <div className="grid h-16 w-full place-items-center rounded-xl bg-gradient-to-br from-rose-50 to-red-100/70">
                            <span className={`grid h-11 w-11 place-items-center rounded-full shadow-md ${area.iconBgCls} ${area.iconCls}`}>
                              <AIcon className="h-6 w-6" />
                            </span>
                          </div>
                        )}
                        <h3 className="mt-1.5 text-[11px] font-black leading-tight text-[#0B2545]">{area.title}</h3>
                        {area.sub && (
                          <p className="mt-0.5 text-[10px] font-semibold leading-3.5 text-slate-600">{area.sub}</p>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Split: Who Can Volunteer? + Registration Process */}
              <div className="grid gap-4 md:grid-cols-12">
                <div className="rounded-3xl border border-sky-200 bg-gradient-to-b from-sky-50/70 to-white p-4 shadow-xs md:col-span-5">
                  <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-3.5 py-1.5 text-xs font-black text-white shadow-xs">
                    <Users className="h-3.5 w-3.5 text-amber-300" />
                    <span>Who Can Volunteer?</span>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {whoCanVolunteer.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-xs font-bold leading-4 text-[#0B2545]">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087A35]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-3xl border border-emerald-200 bg-gradient-to-b from-emerald-50/50 to-white p-4 shadow-xs md:col-span-7">
                  <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-3.5 py-1.5 text-xs font-black text-white shadow-xs">
                    <FileText className="h-3.5 w-3.5 text-amber-300" />
                    <span>Registration Process</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {registrationSteps.map((step, idx) => {
                      const StIcon = step.icon;
                      return (
                        <div
                          key={step.label}
                          className="flex flex-col items-center rounded-2xl border border-slate-100 bg-white p-2 text-center shadow-2xs"
                        >
                          <span className={`grid h-9 w-9 place-items-center rounded-xl text-white shadow-xs ${step.bgCls}`}>
                            <StIcon className="h-4 w-4" />
                          </span>
                          <span className="mt-1 text-[9px] font-black uppercase tracking-wider text-slate-400">
                            Step {idx + 1}
                          </span>
                          <p className="mt-0.5 text-[10px] font-extrabold leading-3.5 text-[#0B2545]">{step.label}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Rail (3 cols): Benefits for Volunteers + Register as a Volunteer Now CTA */}
            <aside className="flex flex-col justify-between gap-4 lg:col-span-3">
              <div className="flex-1 rounded-3xl border border-purple-200 bg-gradient-to-b from-purple-50/85 via-white to-indigo-50/50 p-5 shadow-xs">
                <div className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#581C87] via-[#7E22CE] to-[#4C1D95] px-4 py-3 text-white shadow-sm">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FACC15] text-[#581C87] shadow">
                    <Award className="h-5 w-5" />
                  </span>
                  <p className="text-sm font-black text-[#FDE047]">Benefits for Volunteers</p>
                </div>

                <ul className="mt-4 space-y-2.5">
                  {volunteerBenefits.map((benefit) => (
                    <li key={benefit} className="flex items-start gap-2 text-xs font-bold leading-5 text-[#0B2545]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#087A35]" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Register as a Volunteer Now CTA -> Opens Volunteer Registration Form inline in same tab */}
              <button
                type="button"
                onClick={() => onNavigatePage('apply-volunteer')}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border-2 border-amber-300 bg-gradient-to-r from-[#B91C1C] via-[#DC2626] to-[#EA580C] px-5 py-3.5 text-center text-sm font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-105"
              >
                <UserPlus className="h-5 w-5 shrink-0" />
                <span>Register as a Volunteer Now</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            </aside>
          </div>

          {/* Bottom Strip: Volunteer | Serve | Learn | Lead | Create Impact */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50/60 via-white to-sky-50/60 px-4 py-3">
            {bottomPillars.map((pillar, i) => {
              const PIcon = pillar.icon;
              return (
                <div key={pillar.label} className="flex items-center gap-2">
                  <PIcon className="h-4 w-4 text-[#087A35]" />
                  <span className="text-xs font-black text-[#0B2545] sm:text-sm">{pillar.label}</span>
                  {i < bottomPillars.length - 1 && (
                    <span className="ml-4 hidden text-emerald-300 sm:inline">|</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // APPLY FOR JOB / RECRUITMENT (Auto-Connects to Current Job Form if Available)
  // =========================================================================
  if (page === 'apply-job') {
    const jobLimit = evaluateFormLimitStatus(portalControls.limits.job, appCounts.job);
    if (!portalControls.forms.job || !jobLimit.open) {
      return renderFormClosed(
        'Job & Recruitment Application Form',
        'home',
        !portalControls.forms.job ? undefined : (jobLimit.reason ?? undefined),
        !portalControls.forms.job ? 'Form Currently Closed' : (jobLimit.badgeLabel ?? 'Form Currently Closed'),
      );
    }
    const nowMs = Date.now();
    const activeRecruitmentExams = data.examinations.filter((e) => {
      if (e.section !== 'recruitment') return false;
      if (!e.applicationCloses) return true;
      const closesMs = new Date(e.applicationCloses).getTime();
      return Number.isNaN(closesMs) || closesMs >= nowMs;
    });
    const activeRecruitmentListings = data.listings.filter(
      (l) => l.type === 'teacher_recruitment' || /job|recruit|bharti|coordinator|vacanc|career|staff|teacher/i.test(`${l.title} ${l.type}`),
    );
    const customJobRows = (data.site.builderContent?.formTables?.table1Rows ?? []).filter((r) =>
      /job|recruit|bharti|coordinator|vacanc|career|staff|teacher/i.test(`${r.name} ${r.category || ''}`),
    );
    const totalActiveVacancies = activeRecruitmentExams.length + activeRecruitmentListings.length + customJobRows.length;
    const hasActiveJobForm = totalActiveVacancies > 0;
    const primaryExam = activeRecruitmentExams[0];
    const primaryListing = activeRecruitmentListings[0];
    const primaryCustomJob = customJobRows[0];
    const logoSrc = data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg';

    const handlePrimaryJobApply = () => {
      if (primaryExam) {
        if (onOpenDirectApply) {
          onOpenDirectApply({
            kind: 'program',
            programType: 'job',
            title: primaryExam.title,
            deadline: primaryExam.applicationCloses ? dateText(primaryExam.applicationCloses) : (jobLimit.deadline ?? undefined),
          });
          return;
        }
        window.location.assign(applyJobHref);
        return;
      }
      if (primaryListing) {
        if (!primaryListing.applyUrl && onOpenDirectApply) {
          onOpenDirectApply({
            kind: 'program',
            programType: 'job',
            title: primaryListing.title,
            formId: primaryListing.id,
          });
          return;
        }
        window.location.assign(primaryListing.applyUrl || applyJobHref);
        return;
      }
      if (primaryCustomJob) {
        if (!primaryCustomJob.url && onOpenDirectApply) {
          onOpenDirectApply({
            kind: 'program',
            programType: 'job',
            title: primaryCustomJob.name,
            deadline: primaryCustomJob.deadline || undefined,
          });
          return;
        }
        window.location.assign(primaryCustomJob.url || applyJobHref);
        return;
      }
      if (onOpenDirectApply) {
        onOpenDirectApply({
          kind: 'program',
          programType: 'job',
          title: 'Job & Recruitment Application',
          deadline: jobLimit.deadline ?? undefined,
        });
        return;
      }
      window.location.assign(applyJobHref);
    };

    const recruitmentBenefits = [
      { title: 'Meaningful Social Impact', desc: 'Work directly on education, health, and rural upliftment programs.', cls: 'border-sky-200 bg-sky-50/70', iconCls: 'bg-[#1D4ED8] text-white' },
      { title: 'Career Growth & Training', desc: 'Regular skill workshops, leadership mentoring, and field exposure.', cls: 'border-emerald-200 bg-emerald-50/70', iconCls: 'bg-[#087A35] text-white' },
      { title: 'Transparent Selection', desc: 'Fair, merit-based recruitment with clear eligibility and timelines.', cls: 'border-amber-200 bg-amber-50/70', iconCls: 'bg-[#EA580C] text-white' },
      { title: 'National Network', desc: 'Collaborate with educators, doctors, coordinators, and CSR teams.', cls: 'border-purple-200 bg-purple-50/70', iconCls: 'bg-[#7C3AED] text-white' },
    ];

    const jobRoles = [
      'Field Coordinator & Block Officer',
      'Teaching & Education Facilitator',
      'Skill Development Trainer',
      'Health & Medical Camp Coordinator',
      'Data Entry & Digital Operations',
      'Project & CSR Management',
    ];

    return (
      <div className="space-y-6">
        {renderLimitBanner(jobLimit)}
        <section className="relative overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-br from-[#F0FDF4] via-white to-[#EFF6FF] p-5 shadow-md sm:p-8">
          <div className="flex flex-col items-center text-center">
            <div className="flex items-center gap-3">
              <img src={logoSrc} alt={name} className="h-12 w-12 rounded-xl border border-emerald-100 bg-white object-contain p-1 shadow-xs" onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }} />
              <div className="text-left">
                <p className="text-lg font-black leading-tight text-[#0B2545]">Grow India</p>
                <p className="text-[11px] font-bold text-[#087A35]">Education and Social Welfare Foundation</p>
              </div>
            </div>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35] px-6 py-2 text-lg font-black text-white shadow-md sm:text-2xl">
              <Briefcase className="h-5 w-5 text-[#FACC15]" />
              <span>Job &amp; Recruitment Portal</span>
            </div>
            <p className="mt-2 max-w-2xl text-xs font-semibold text-slate-600 sm:text-sm">
              Join our mission-driven team across education, community welfare, healthcare, and skill development initiatives.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handlePrimaryJobApply}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-7 py-3 text-sm font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-105"
              >
                <Briefcase className="h-4 w-4" />
                <span>{hasActiveJobForm ? `Apply Now (${totalActiveVacancies} Active)` : 'Apply Now — Job Form'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigatePage('notices')}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#1D4ED8]/30 bg-white px-5 py-3 text-xs font-extrabold text-[#1D4ED8] shadow-xs transition hover:bg-blue-50"
              >
                <Bell className="h-4 w-4" />
                <span>Check Recruitment Notices</span>
              </button>
            </div>
          </div>

          {/* Highlights Grid */}
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {recruitmentBenefits.map((b) => (
              <div key={b.title} className={`rounded-2xl border p-4 shadow-xs ${b.cls}`}>
                <div className={`inline-flex h-9 w-9 items-center justify-center rounded-xl shadow-xs ${b.iconCls}`}>
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <h3 className="mt-2.5 text-sm font-black text-[#0B2545]">{b.title}</h3>
                <p className="mt-1 text-xs font-medium text-slate-600">{b.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Official Recruitment Notification 2026 (GROW/MP/2026/01) */}
        <GrowIndiaBhartiNotificationCard onApply={handlePrimaryJobApply} />

        {/* Current Active Job Openings */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-[#0B2545] sm:text-lg">Current Job Openings</h2>
              <p className="text-xs font-medium text-slate-500">
                {hasActiveJobForm
                  ? 'Active recruitment forms are live. Click Apply Now on any open position below.'
                  : 'General Job & Recruitment Application Form is open. Submit your details below to be considered for current & upcoming roles.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold text-[#087A35]">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {hasActiveJobForm ? `${totalActiveVacancies} Live Vacancy` : 'General Form Open'}
            </span>
          </div>

          {hasActiveJobForm ? (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {activeRecruitmentExams.map((e) => (
                <article key={e.id} className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/50 to-white p-5 shadow-xs">
                  <p className="text-xs font-extrabold text-[#0284C7]">{e.code} · {e.mode}</p>
                  <h3 className="mt-1 text-base font-black text-[#0B2545]">{e.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">Closes: {dateText(e.applicationCloses)}</p>
                  {onOpenDirectApply ? (
                    <button
                      type="button"
                      onClick={() => onOpenDirectApply({ kind: 'program', programType: 'job', title: e.title, deadline: e.applicationCloses ? dateText(e.applicationCloses) : undefined })}
                      className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-105"
                    >
                      Apply Now <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <a href={applyJobHref} {...applyTargetProps} className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-105">
                      Apply Now <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                </article>
              ))}
              {activeRecruitmentListings.map((l) => (
                <article key={l.id} className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50/50 to-white p-5 shadow-xs">
                  <h3 className="mt-1 text-base font-black text-[#0B2545]">{l.title}</h3>
                  <p className="mt-1 text-xs text-slate-600">{l.description}</p>
                  {l.eligibility && <p className="mt-1 text-xs text-slate-500"><strong>Eligibility:</strong> {l.eligibility}</p>}
                  {!l.applyUrl && onOpenDirectApply ? (
                    <button
                      type="button"
                      onClick={() => onOpenDirectApply({ kind: 'program', programType: 'job', title: l.title, formId: l.id })}
                      className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-105"
                    >
                      Apply Now <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <a href={l.applyUrl || applyJobHref} {...applyTargetProps} className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-105">
                      Apply Now <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                </article>
              ))}
              {customJobRows.map((r) => (
                <article key={r.id} className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/50 to-white p-5 shadow-xs">
                  <p className="text-xs font-extrabold text-[#EA580C]">{r.category || 'Recruitment Form'}</p>
                  <h3 className="mt-1 text-base font-black text-[#0B2545]">{r.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">Last Date: {r.deadline || 'Open'}</p>
                  {!r.url && onOpenDirectApply ? (
                    <button
                      type="button"
                      onClick={() => onOpenDirectApply({ kind: 'program', programType: 'job', title: r.name, deadline: r.deadline || undefined })}
                      className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-105"
                    >
                      Apply Now <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <a href={r.url || applyJobHref} {...applyTargetProps} className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-105">
                      Apply Now <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/40 p-6 text-center">
              <Briefcase className="mx-auto h-8 w-8 text-[#087A35]" />
              <p className="mt-2 text-sm font-black text-[#0B2545]">General Job &amp; Recruitment Application Open</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">
                Submit your application now for field coordinator, teaching, skill trainer, or administrative roles.
              </p>
              <button
                type="button"
                onClick={handlePrimaryJobApply}
                className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-6 py-2.5 text-xs font-extrabold text-white shadow-sm hover:brightness-105"
              >
                Submit Job Application <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </section>

        {/* Typical Roles & Selection Process */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-black text-[#0B2545]">Key Recruitment Departments</h3>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {jobRoles.map((role) => (
                <li key={role} className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#087A35]" />
                  <span>{role}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-black text-[#0B2545]">Selection Process</h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {[
                { num: '01', label: 'Online Application' },
                { num: '02', label: 'Document Screening' },
                { num: '03', label: 'Written / Interview' },
                { num: '04', label: 'Final Joining Letter' },
              ].map((s) => (
                <div key={s.num} className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
                  <span className="text-[11px] font-black text-[#087A35]">STEP {s.num}</span>
                  <p className="mt-0.5 text-xs font-extrabold text-[#0B2545]">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // DONATE NOW (Grow India Institutional Donation Form -> ELTNOY UPI QR -> Wallet Credit)
  // =========================================================================
  if (page === 'donate') {
    if (!portalControls.forms.donation) {
      return renderFormClosed('Online Donation Portal');
    }
    return (
      <NgoDonationForm
        siteSlug={siteSlug || data.site.username || ''}
        orgName={name}
        logoSrc={data.media.logo ? mediaUrl(data.media.logo) : '/assets/grow-india-logo.svg'}
        upiId={activeUpiId}
        upiPayeeName={activeUpiPayee}
        initialDonateAmount={initialDonateAmount}
        campaignId={donateCampaign?.id}
        campaignTitle={donateCampaign?.title}
        razorpayConfig={razorpayConfig}
        onContactClick={() => onNavigatePage('contact')}
      />
    );
  }

  // =========================================================================
  // GALLERY
  // =========================================================================
  if (page === 'gallery') {
    const galleryPhotos = [
      { src: '/assets/gallery-books.jpg', caption: 'Free Books & Study Kit Distribution' },
      { src: '/assets/gallery-classroom.jpg', caption: 'Free Classroom Education' },
      { src: '/assets/gallery-plantation.jpg', caption: 'Tree Plantation & Cleanliness Drive' },
      { src: '/assets/gallery-skills.jpg', caption: 'Computer & Skill Development Lab' },
      { src: '/assets/gallery-women.jpg', caption: 'Women Empowerment & Tailoring Workshop' },
      { src: '/assets/gallery-health.jpg', caption: 'Free Health & Medical Camp' },
      ...data.media.gallery.map((id, idx) => ({ src: mediaUrl(id), caption: `${name} photo ${idx + 1}` })),
    ];
    return (
      <div className="space-y-6">
        <PageHeroBanner
          icon={<ImageIcon className="h-7 w-7" />}
          title="Photo"
          highlight="Gallery"
          subtitle="Field moments, educational drives, scholarship ceremonies, and community initiatives."
        />
        <div className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-gradient-to-r from-[#F4FAF6] via-white to-[#FFF7ED] py-6 shadow-md">
          <div className="ngo-gallery-marquee gap-6 px-3">
            {[...galleryPhotos, ...galleryPhotos].map((item, idx) => {
              const realIdx = idx % galleryPhotos.length;
              return (
                <button
                  key={`strip-${item.src}-${idx}`}
                  type="button"
                  onClick={() => onOpenLightbox(realIdx)}
                  className="group flex w-40 shrink-0 flex-col items-center gap-2.5 text-center sm:w-48"
                >
                  <div className="h-36 w-36 overflow-hidden rounded-full border-4 border-white shadow-lg ring-2 ring-[#087A35]/25 transition duration-300 group-hover:scale-105 group-hover:ring-[#FF8A00] sm:h-44 sm:w-44">
                    <img src={item.src} alt={item.caption} loading="lazy" className="h-full w-full object-cover" />
                  </div>
                  <span className="line-clamp-2 text-xs font-extrabold leading-snug text-[#102B55] group-hover:text-[#087A35]">
                    {item.caption}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">
          {galleryPhotos.map((item, idx) => (
            <button
              key={`grid-${item.src}-${idx}`}
              type="button"
              onClick={() => onOpenLightbox(idx)}
              className="group flex flex-col items-center gap-2 rounded-2xl border border-emerald-100 bg-white p-3 text-center shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="h-28 w-28 overflow-hidden rounded-full border-2 border-[#087A35]/20 shadow-sm sm:h-32 sm:w-32">
                <img src={item.src} alt={item.caption} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
              </div>
              <span className="line-clamp-2 text-xs font-bold text-[#102B55]">{item.caption}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // UNIFIED APPLY HUB (ALL FORMS & LIVE CHARTS) + FREE UTILITY TOOLS
  // =========================================================================
  if (page === 'apply-hub') {
    return (
      <NgoApplyHubPage
        name={name}
        data={data}
        verifiedStats={verifiedStats}
        liveRows={applyHubLiveRows}
        onNavigatePage={onNavigatePage}
        onOpenDirectApply={onOpenDirectApply}
      />
    );
  }

  if (page === 'utility-tools') {
    return (
      <NgoUtilityToolsPage
        name={name}
        onNavigatePage={onNavigatePage}
      />
    );
  }

  // =========================================================================
  // NOTICES
  // =========================================================================
  if (page === 'notices') {
    const hasAnyNotices = liveUpdates.length > 0 || data.notices.length > 0;
    return (
      <div className="space-y-5">
        <PageHeroBanner
          icon={<Megaphone className="h-7 w-7" />}
          title="Official Notices &"
          highlight="Circulars"
          subtitle="Published announcements, scholarship schedules, recruitment circulars, and event updates."
        />
        <GrowIndiaScholarshipAdvertisementCard
          defaultExpanded
          onApply={() => onNavigatePage('scholarship')}
        />
        <GrowIndiaBhartiNotificationCard
          defaultExpanded
          onApply={() => onNavigatePage('apply-job')}
        />
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          {hasAnyNotices ? (
            <ul className="divide-y divide-slate-100">
              {liveUpdates.map((u) => {
                const cat = (u.category || 'announcement').toLowerCase();
                return (
                  <li key={`live-${u.id}`} className="flex flex-wrap items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#087A35]">
                          {u.badgeText || u.category || 'Update'}
                        </span>
                        <h2 className="text-sm font-extrabold text-[#1E1B4B]">{u.title}</h2>
                      </div>
                      {u.summary && <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-600">{u.summary}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {u.linkUrl ? (
                          <a
                            href={u.linkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#087A35] px-3.5 py-1 text-xs font-extrabold text-white shadow-xs hover:bg-[#06622A]"
                          >
                            Open Link <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : cat === 'scholarship' ? (
                          <button
                            type="button"
                            onClick={() => onNavigatePage('scholarship')}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#087A35] px-3.5 py-1 text-xs font-extrabold text-white shadow-xs hover:bg-[#06622A]"
                          >
                            Apply Now <ArrowRight className="h-3 w-3" />
                          </button>
                        ) : cat === 'recruitment' ? (
                          <button
                            type="button"
                            onClick={() => onNavigatePage('apply-job')}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#087A35] px-3.5 py-1 text-xs font-extrabold text-white shadow-xs hover:bg-[#06622A]"
                          >
                            Apply Now <ArrowRight className="h-3 w-3" />
                          </button>
                        ) : cat === 'event' ? (
                          <button
                            type="button"
                            onClick={() => openContactWithSubject(`Event Registration: ${u.title}`)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#1D4ED8] px-3.5 py-1 text-xs font-extrabold text-white shadow-xs hover:bg-[#1E40AF]"
                          >
                            Register / Enquire <ArrowRight className="h-3 w-3" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-slate-500">{dateText(u.publishedDate)}</span>
                  </li>
                );
              })}
              {data.notices.map((n) => (
                <li key={n.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3.5 first:pt-0 last:pb-0">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#1E1B4B]">{n.title}</h2>
                    {n.body && <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-600">{n.body}</p>}
                    {n.linkUrl && (
                      <a href={n.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-[#15803D] hover:underline">
                        View Notice Document <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                  <span className="text-xs font-semibold text-slate-500">{dateText(n.publishedAt)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-slate-500">No notices published yet.</p>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // CONTACT US (Reference-faithful layout + Live POST /api/ngo/:username/contact)
  // =========================================================================
  if (page === 'contact') {
    return (
      <div className="space-y-5">
        <PageHeroBanner
          icon={<Mail className="h-7 w-7" />}
          title="Contact"
          highlight="Us"
          subtitle="We would love to hear from you. Reach out for support, partnership, scholarship, membership, volunteering, or general enquiries."
        />

        {/* Top 3 Info Cards */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#5B21B6] px-4 py-1 text-xs font-extrabold text-white">
              <Phone className="h-3.5 w-3.5" /> Get in Touch
            </span>
            <ul className="mt-3.5 space-y-2 text-xs text-slate-700">
              {contactPhone && <li className="flex items-center gap-2 font-bold"><Phone className="h-4 w-4 text-[#5B21B6]" /> {contactPhone}</li>}
              {contactEmail && <li className="flex items-center gap-2 font-bold"><Mail className="h-4 w-4 text-[#5B21B6]" /> {contactEmail}</li>}
              {data.institute?.website && <li className="flex items-center gap-2"><Globe className="h-4 w-4 text-[#5B21B6]" /> {data.institute.website}</li>}
              <li className="text-slate-500"><strong>Office Hours:</strong> Mon – Sat, 10:00 AM – 6:00 PM (Sunday Closed)</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#5B21B6] px-4 py-1 text-xs font-extrabold text-white">
              <MapPin className="h-3.5 w-3.5" /> Registered Office
            </span>
            <p className="mt-3.5 text-sm font-extrabold text-[#1E1B4B]">{name}</p>
            <p className="mt-1 text-xs leading-6 text-slate-600">{address || 'Address managed from the organization profile.'}</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#5B21B6] px-4 py-1 text-xs font-extrabold text-white">
              <HelpCircle className="h-3.5 w-3.5" /> Why Contact Us?
            </span>
            <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
              <li><strong>Scholarship Help:</strong> Guidance on eligibility and verification.</li>
              <li><strong>Job Enquiry:</strong> Career &amp; skill development programs.</li>
              <li><strong>Membership Support:</strong> Joining and member certificates.</li>
              <li><strong>Volunteer Registration:</strong> Field projects &amp; outreach drives.</li>
            </ul>
          </div>
        </div>

        {/* Middle Row: Send Us a Message + Location Card */}
        <div className="grid gap-5 lg:grid-cols-12">
          <form onSubmit={(e) => void handleContactSubmit(e)} className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#5B21B6] px-4 py-1 text-xs font-extrabold text-white">
              <Send className="h-3.5 w-3.5" /> Send Us a Message
            </span>
            {contactResult && (
              <div role={contactResult.ok ? 'status' : 'alert'} className={`rounded-xl border p-3 text-xs font-bold ${contactResult.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
                {contactResult.text}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-700">
                Full Name *
                <input required minLength={2} maxLength={160} value={contactForm.fullName} onChange={(e) => setContactForm((f) => ({ ...f, fullName: e.target.value }))} placeholder="Enter your full name" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Mobile Number *
                <input required value={contactForm.mobile} onChange={(e) => setContactForm((f) => ({ ...f, mobile: e.target.value }))} placeholder="Enter 10-digit mobile number" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Email Address *
                <input required type="email" value={contactForm.email} onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))} placeholder="Enter your email address" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Subject *
                <select value={contactForm.subject} onChange={(e) => setContactForm((f) => ({ ...f, subject: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                  <option value="Scholarship Help">Scholarship Help</option>
                  <option value="Free Education Enquiry">Free Education Enquiry</option>
                  <option value="Job Enquiry">Job Enquiry</option>
                  <option value="Membership Support">Membership Support</option>
                  <option value="Volunteer Registration">Volunteer Registration</option>
                  <option value="General NGO Information">General NGO Information</option>
                </select>
              </label>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Message *
              <textarea required minLength={5} maxLength={2000} rows={4} value={contactForm.message} onChange={(e) => setContactForm((f) => ({ ...f, message: e.target.value }))} placeholder="Type your message here…" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <button type="submit" disabled={contactBusy} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-6 py-2.5 text-sm font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-60">
              <Send className="h-4 w-4" /> {contactBusy ? t('common.submitting') : (lang === 'hi' ? 'संदेश भेजें' : 'Send Message')}
            </button>
          </form>

          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#5B21B6] px-4 py-1 text-xs font-extrabold text-white">
                <MapPin className="h-3.5 w-3.5" /> Office Location
              </span>
              <p className="mt-3 text-base font-black text-[#1E1B4B]">{name}</p>
              <p className="mt-1 text-xs leading-6 text-slate-600">{address || 'Registered office address is displayed here once configured.'}</p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {address && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#15803D] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#166534]"
                >
                  <MapPin className="h-4 w-4" /> Visit Our Office
                </a>
              )}
              {whatsappRaw && (
                <a
                  href={`https://wa.me/${whatsappRaw.length === 10 ? `91${whatsappRaw}` : whatsappRaw}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#22C55E] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#16A34A]"
                >
                  <MessageCircle className="h-4 w-4" /> WhatsApp Support
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PRIVACY POLICY
  // =========================================================================
  if (page === 'privacy') {
    return (
      <div className="space-y-5">
        <PageHeroBanner
          icon={<ShieldCheck className="h-7 w-7" />}
          title="Privacy"
          highlight="Policy"
          subtitle={hideEltnoyBranding ? `How ${name} protects applicant, student, member, and volunteer data.` : `How ${name} and ELTNOY Technology protect applicant, student, member, and volunteer data.`}
        />
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-sm leading-7 text-slate-700 shadow-xs">
          <h2 className="text-lg font-black text-[#240B52]">1. Data Collection &amp; Purpose</h2>
          <p>We collect only the personal, academic, and contact information voluntarily submitted by students, volunteers, members, and enquiry senders to process scholarships, free education enrollments, volunteer onboarding, and official certificates.</p>
          <h2 className="text-lg font-black text-[#240B52]">2. Private Document Storage &amp; Access Control</h2>
          <p>Uploaded identity proofs, marksheets, and supporting documents are stored in private, non-public object storage with authenticated owner-only access. Passwords are stored exclusively as salted bcrypt hashes.</p>
          <h2 className="text-lg font-black text-[#240B52]">3. Contact for Privacy Requests</h2>
          <p>For data access, correction, or deletion inquiries, contact {contactEmail || 'our organization support desk'}.</p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TERMS & REFUND POLICY + CERTIFICATE VERIFICATION
  // =========================================================================
  return (
    <div className="space-y-5">
      <PageHeroBanner
        icon={<FileText className="h-7 w-7" />}
        title="Terms &"
        highlight="Refund Policy"
        subtitle={`Official terms of use, fee & refund policy, and live certificate verification for ${name}.`}
      />
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-sm leading-7 text-slate-700 shadow-xs lg:col-span-7">
          <h2 className="text-lg font-black text-[#240B52]">Terms &amp; Conditions</h2>
          <p>All notices, scholarship criteria, free education enrollments, and recruitment listings published on this website are administered by {name}. Applicants must provide accurate information and authentic supporting documents.</p>
          <h2 className="text-lg font-black text-[#240B52]">Fee &amp; Refund Policy</h2>
          <p>Scholarship, Free Education, and Job applications carry zero automatic portal fee (₹0). For any paid examination, donation, or optional membership fee paid via verified online payment (Razorpay / UPI) directly to the organization, refund requests are governed by the organization&apos;s published notice terms and verified against the Payment ID or UTR transaction reference.</p>
        </div>

        <form onSubmit={(e) => void handleCertVerify(e)} className="space-y-3.5 rounded-2xl border border-purple-200 bg-white p-6 shadow-xs lg:col-span-5">
          <h2 className="flex items-center gap-2 text-base font-black text-[#240B52]">
            <Search className="h-5 w-5 text-[#15803D]" /> Verify NGO Certificate
          </h2>
          <p className="text-xs text-slate-500">Enter a certificate code (e.g. CERT-2026-XXXXXX) to confirm authenticity.</p>
          <input
            required
            value={certCode}
            onChange={(e) => setCertCode(e.target.value)}
            placeholder="CERT-2026-XXXXXX"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
          />
          <button type="submit" disabled={certBusy} className="w-full rounded-xl bg-[#15803D] py-2.5 text-xs font-extrabold text-white hover:bg-[#166534] disabled:opacity-60">
            {certBusy ? 'Verifying…' : 'Verify Certificate'}
          </button>
          {certResult && (
            <div role="status" className={`rounded-xl border p-3 text-xs ${certResult.valid ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
              {certResult.valid && certResult.certificate ? (
                <div className="space-y-1">
                  <p className="font-extrabold text-[#14532D]">Valid Certificate Verified</p>
                  <p><strong>Title:</strong> {certResult.certificate.title}</p>
                  <p><strong>Type:</strong> {certResult.certificate.certificateType}</p>
                  <p><strong>Issued By:</strong> {certResult.certificate.instituteName}</p>
                  <p><strong>Issued On:</strong> {dateText(certResult.certificate.issuedAt)}</p>
                </div>
              ) : (
                <p className="font-bold">{certResult.message}</p>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
};

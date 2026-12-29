// Kids Academy / Entrance Exam Coaching Public Website Template (ET-005)
// Reusable multi-tenant template: renders live at eltnoy.com/i/demo-academy ("The Cadet Campus" base)
// and automatically adopts any registered Academy's uploaded logo, banner, gallery photos, notices,
// exams, and custom CMS details.
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowRight, ArrowUp, Award, BarChart3, BookMarked, BookOpen, Brain, Briefcase,
  Building2, CalendarDays, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  CreditCard, Eraser, ExternalLink, FileText, Globe, GraduationCap,
  Hand, Headphones, Home, Image as ImageIcon, Layers, Lock, Mail, MapPin, Megaphone,
  Menu, MessageCircle, Mic, MicOff, MonitorPlay, PenTool, Percent, Phone, Play,
  Printer, Radio, School, ShieldAlert, ShieldCheck, ShoppingBag,
  Smartphone, Sparkles, Target, Trophy, UserCheck, Users, Video, VideoOff,
  Wallet, X,
} from 'lucide-react';
import type { SiteData } from './InstituteSite';
import { dateText } from '../../utils/settingsView';
import { resolvePortalControls } from '../../utils/websiteBuilder';
import { AcademyPortalForms, type AcademyPortalFormTarget } from './AcademyPortalForms';
import { AcademySubPages, type AcademyPageId } from './AcademySubPages';
import { AcademyLoginPortal, type AcademyLoginView } from './AcademyLoginPortal';

type AcademyModal =
  | null
  | { kind: 'live_study_room' }
  | { kind: 'live_meet' }
  | { kind: 'prospectus' }
  | { kind: 'live_eclass' };

interface AcademyLiveEclassCatalogEntry {
  instituteId: string;
  instituteName: string;
  orgTypeCode: string;
  monthlyFeeInr: number;
  yearlyFeeInr: number;
  batchTitle: string;
  location: string;
}

interface AcademyLiveEclassResult {
  enrollmentId?: string;
  studentName: string;
  plan: 'monthly' | 'yearly';
  amountInr: number;
  whatsappReceiptUrl?: string;
}

interface StudyProduct {
  id: string;
  title: string;
  category: 'pdf' | 'book' | 'test';
  targetExam: string;
  formatLabel: string;
  pagesOrTests: string;
  priceRupees: number;
  mrpRupees: number;
  accent: string;
  highlights: string[];
}

const DEFAULT_STUDY_PRODUCTS: StudyProduct[] = [
  {
    id: 'rms-class6-pdf',
    title: 'RMS Class 6th Complete Chapter-wise PDF Notes',
    category: 'pdf',
    targetExam: 'RMS CET Class 6th',
    formatLabel: 'Instant PDF Download',
    pagesOrTests: '320+ Pages · Hindi & English',
    priceRupees: 299,
    mrpRupees: 599,
    accent: 'from-rose-700 to-red-900',
    highlights: ['English Grammar & Comprehension', 'Intelligence & Verbal Reasoning', 'Maths Short Tricks + GK Capsule'],
  },
  {
    id: 'sainik-aissee-book',
    title: 'Sainik School (AISSEE) Master Printed Workbook',
    category: 'book',
    targetExam: 'AISSEE Class 6th & 9th',
    formatLabel: 'Printed Book · Home Delivery',
    pagesOrTests: '480 Pages · 2500+ Solved MCQs',
    priceRupees: 549,
    mrpRupees: 799,
    accent: 'from-blue-800 to-indigo-950',
    highlights: ['Full NTA AISSEE Latest Pattern', 'OMR Practice Sheets Included', 'Chapter-wise Solved Examples'],
  },
  {
    id: 'rimc-english-essay',
    title: 'RIMC Dehradun English Essay, Letter & Maths Compendium',
    category: 'book',
    targetExam: 'RIMC Dehradun',
    formatLabel: 'Printed Book + PDF Bonus',
    pagesOrTests: '410 Pages · Descriptive + Objective',
    priceRupees: 649,
    mrpRupees: 899,
    accent: 'from-emerald-700 to-teal-950',
    highlights: ['100+ Model Essays & Precis', 'Descriptive Mathematics Solutions', 'Last 12 Years RIMC Solved Papers'],
  },
  {
    id: 'sainik-class9-pdf',
    title: 'Sainik & RMS Class 9th Science + SST Formula PDF Bundle',
    category: 'pdf',
    targetExam: 'Class 9th Entrance',
    formatLabel: 'Instant PDF Download',
    pagesOrTests: '260 Pages · Mind Maps & Charts',
    priceRupees: 249,
    mrpRupees: 499,
    accent: 'from-purple-700 to-indigo-950',
    highlights: ['NCERT Class 8th High-Yield Notes', 'Science Diagrams & Numericals', 'History, Civics & Geography One-Liners'],
  },
  {
    id: 'pyq-10yr-pack',
    title: '10-Year Solved Previous Papers (RMS + Sainik + RIMC)',
    category: 'test',
    targetExam: 'All Defence Schools',
    formatLabel: 'PDF + Online CBT Mock Pack',
    pagesOrTests: '30 Full-Length Solved Papers',
    priceRupees: 349,
    mrpRupees: 699,
    accent: 'from-amber-600 to-orange-800',
    highlights: ['Detailed Step-by-Step Solutions', 'Real Exam Timer & AIR Ranking', 'Weak-Topic Performance Report'],
  },
  {
    id: 'gk-defence-capsule',
    title: 'Defence Static GK, Armed Forces & Current Affairs 2026–27',
    category: 'pdf',
    targetExam: 'RMS / Sainik / RIMC',
    formatLabel: 'Instant PDF Download',
    pagesOrTests: '180 Pages · Monthly Updates',
    priceRupees: 149,
    mrpRupees: 299,
    accent: 'from-slate-800 to-slate-950',
    highlights: ['Indian Army, Navy & Air Force Ranks', 'Gallantry Awards & Military Commands', 'Latest National & Sports Current Affairs'],
  },
];

const DEFAULT_RESULTS = [
  { roll: 'RMS2684', name: 'Aarav Sharma', batch: 'RMS 2026', badge: 'Selected in RMS', initials: 'AS', tone: 'bg-amber-600' },
  { roll: 'SS4279', name: 'Ananya Verma', batch: 'Sainik 2026', badge: 'Selected in Sainik', initials: 'AV', tone: 'bg-blue-700' },
  { roll: 'RMS3011', name: 'Rudra Pratap', batch: 'RMS 2026', badge: 'Selected in RMS', initials: 'RP', tone: 'bg-emerald-700' },
  { roll: 'RIMC1042', name: 'Devansh Singh', batch: 'RIMC 2026', badge: 'RIMC Qualified', initials: 'DS', tone: 'bg-purple-700' },
  { roll: 'SS5190', name: 'Kavya Chauhan', batch: 'Sainik 2026', badge: 'Selected in Sainik', initials: 'KC', tone: 'bg-rose-700' },
  { roll: 'RIMC1189', name: 'Yashvardhan Rao', batch: 'RIMC 2026', badge: 'RIMC Qualified', initials: 'YR', tone: 'bg-teal-700' },
  { roll: 'RMS3418', name: 'Pranav Tomar', batch: 'RMS 2026', badge: 'Selected in RMS', initials: 'PT', tone: 'bg-indigo-700' },
  { roll: 'SS6024', name: 'Aditi Rathore', batch: 'Sainik 2026', badge: 'Selected in Sainik', initials: 'AR', tone: 'bg-sky-700' },
];

const DEFAULT_FACULTY = [
  { name: 'Prof. R. K. Chauhan', role: 'Maths Faculty', exp: '11+ Yrs · RMS & RIMC Maths', initials: 'RC', color: 'from-blue-700 to-indigo-900' },
  { name: 'Ms. Priya Nair', role: 'Science Faculty', exp: '8+ Yrs · NCERT & Olympiad', initials: 'PN', color: 'from-emerald-600 to-teal-800' },
  { name: 'Mr. Vikramaditya Rao', role: 'English Faculty', exp: '10+ Yrs · RIMC Descriptive', initials: 'VR', color: 'from-purple-700 to-indigo-900' },
  { name: 'Mr. Sandeep Tomar', role: 'GK & CA Faculty', exp: '9+ Yrs · Defence GK Expert', initials: 'ST', color: 'from-amber-600 to-orange-800' },
  { name: 'Mr. Manish Dubey', role: 'Reasoning Faculty', exp: '7+ Yrs · Intelligence & IQ', initials: 'MD', color: 'from-rose-700 to-red-900' },
  { name: 'Ms. Kavita Joshi', role: 'Social Science Faculty', exp: '8+ Yrs · Class 9th AISSEE', initials: 'KJ', color: 'from-sky-700 to-blue-900' },
];

const EXAM_PATTERN_ROWS = [
  { exam: 'RMS (Class 6th)', subjects: 'English, Intelligence, Maths, GK', marks: '200' },
  { exam: 'RMS (Class 9th)', subjects: 'English, Hindi, Social Science, Maths, Science', marks: '200' },
  { exam: 'Sainik (Class 6th)', subjects: 'Mathematics, Language, Intelligence, GK', marks: '300' },
  { exam: 'Sainik (Class 9th)', subjects: 'Mathematics, Intelligence, English, Science, SST', marks: '400' },
  { exam: 'RIMC Dehradun', subjects: 'English (125), Mathematics (200), GK (75) + Viva', marks: '450' },
];

const WHY_CHOOSE_POINTS = [
  'Specialized Coaching for RMS, Sainik School & RIMC Dehradun',
  'Interactive Online Live Classes & Web Live Study Room (No Recording)',
  'VOD – Learn Anytime, Anywhere for Revision Batches',
  'Exam-Oriented PDF Notes, Printed Workbooks & Study Material',
  'Regular Online Test Series, OMR Practice & Performance Analysis',
  'AI-Powered Learning Support & Personalized Weak-Topic Tracker',
  'Dedicated Doubt Solving, Parent App Tracking & Personal Guidance',
  'Result-Focused Structured Curriculum for Kids Academy (Class 6th & 9th)',
];

const PAYMENT_GATEWAY_PERCENT = 2.5; // Active Payment % fee shown transparently on all forms & notes purchases

const calcPaymentBreakdown = (baseRupees: number) => {
  const safeBase = Math.max(0, Math.round(baseRupees));
  const gatewayFee = safeBase > 0 ? Math.round((safeBase * PAYMENT_GATEWAY_PERCENT) / 100) : 0;
  return {
    baseRupees: safeBase,
    percent: PAYMENT_GATEWAY_PERCENT,
    gatewayFee,
    totalRupees: safeBase + gatewayFee,
  };
};

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'CC';

export const AcademySiteTemplate: React.FC<{
  data: SiteData;
  mediaUrl: (id: string) => string;
  candidatePortal: string;
  preview?: boolean;
}> = ({ data, mediaUrl, candidatePortal, preview = false }) => {
  const cms = data.site.builderContent ?? null;
  const portalControls = resolvePortalControls(cms);
  const isDemo = data.site.username === 'demo-academy';
  const brandingRemoved = Boolean(data.site.brandingRemoved);
  const companyName = data.site.brandingCompany?.name || 'ELTNOY Technology';

  // Academy identity: automatically uses registered Academy's details, falling back to The Cadet Campus for demo
  const rawName = cms?.instituteName?.trim() || data.institute?.name || data.site.title || '';
  const academyName = (!rawName || rawName === 'ELTNOY Demo Academy') ? 'The Cadet Campus' : rawName;
  const tagline = cms?.tagline?.trim() || data.site.tagline?.trim() || 'RMS, Sainik School & RIMC Dehradun Entrance Exam Coaching Campus';
  const aboutText = cms?.about?.trim() || data.site.about?.trim()
    || `${academyName} is a dedicated Kids Academy preparing students of Class 6th & 9th for Rashtriya Military School (RMS), Sainik School (AISSEE), and RIMC Dehradun entrance examinations through interactive online live classes, structured study material, regular mock tests, and personal mentorship.`;
  const contactPhone = cms?.contactPhone?.trim() || data.institute?.phone?.trim() || '08062180615';
  const contactEmail = cms?.contactEmail?.trim() || data.institute?.email?.trim() || 'support@cadetcampus.com';
  const address = cms?.address?.trim() || [data.institute?.address, data.institute?.district, data.institute?.state].filter(Boolean).join(', ') || 'Morar Cantt, Gwalior (M.P.), India';
  const websiteLabel = data.site.customDomain || (isDemo ? 'www.cadetcampus.com' : `${data.site.username}.eltnoy.com`);
  const directorName = data.institute?.head?.name || 'Jitender Ahlawat';
  const directorTitle = data.institute?.head?.designation || 'Director';

  const upiId = data.paymentGateway?.upiId || '8816876007@jio';
  const upiPayee = data.paymentGateway?.upiPayeeName || academyName;
  const studentLoginHref = data.site.username
    ? `/portal/${encodeURIComponent(data.site.username)}?template=academy`
    : '/portal?template=academy';

  // Dynamic academy-adjustable admission fee (editable live in Staff Web Panel)
  const [admissionFeeRupees, setAdmissionFeeRupees] = useState<number>(2500);
  const [registrationFeeRupees] = useState<number>(500);
  const scholarshipFeeRupees = portalControls.fees.scholarshipFeeInr ?? 500;
  const [paymentPercentActive, setPaymentPercentActive] = useState<boolean>(true);
  const [closedFormNotice, setClosedFormNotice] = useState<string | null>(null);

  // In-site Live E-Class Enrollment state
  const [liveEclassLoading, setLiveEclassLoading] = useState(false);
  const [liveEclassEntry, setLiveEclassEntry] = useState<AcademyLiveEclassCatalogEntry | null>(null);
  const [eclassPlan, setEclassPlan] = useState<'monthly' | 'yearly'>('monthly');
  const [eclassName, setEclassName] = useState('');
  const [eclassRollNo, setEclassRollNo] = useState('');
  const [eclassMobile, setEclassMobile] = useState('');
  const [eclassSubmitting, setEclassSubmitting] = useState(false);
  const [eclassError, setEclassError] = useState<string | null>(null);
  const [eclassResult, setEclassResult] = useState<AcademyLiveEclassResult | null>(null);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<AcademyModal>(null);
  const [noteFilter, setNoteFilter] = useState<'all' | 'pdf' | 'book' | 'test'>('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [sliderPaused, setSliderPaused] = useState(false);

  // In-Portal NGO-style Forms, Login Portal & Multi-Section Inner Pages State
  const [activePortalForm, setActivePortalForm] = useState<AcademyPortalFormTarget | null>(null);
  const [activeLoginView, setActiveLoginView] = useState<AcademyLoginView | null>(null);
  const [activePage, setActivePage] = useState<AcademyPageId>('home');
  const [openNavMenu, setOpenNavMenu] = useState<string | null>(null);

  const navigatePage = (nextPage: AcademyPageId) => {
    setActivePortalForm(null);
    setActiveLoginView(null);
    setMobileNavOpen(false);
    setOpenNavMenu(null);
    setActivePage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLoginView = (view: AcademyLoginView) => {
    setActiveModal(null);
    setActivePortalForm(null);
    setMobileNavOpen(false);
    setOpenNavMenu(null);
    setActiveLoginView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Live Study Room Interactive State (Web-only, Anti-Record)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [penColor, setPenColor] = useState('#FACC15');
  const [penSize, setPenSize] = useState(3);
  const [eraserMode, setEraserMode] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [handRaised, setHandRaised] = useState(false);
  const [studyTab, setStudyTab] = useState<'doubts' | 'poll' | 'notes'>('doubts');
  const [doubtInput, setDoubtInput] = useState('');
  const [doubts, setDoubts] = useState<Array<{ id: string; student: string; text: string; resolved?: boolean }>>([
    { id: 'd1', student: 'Aarav (Class 6)', text: 'Sir, please explain LCM vs HCF shortcut for RMS 2026 paper.' },
    { id: 'd2', student: 'Diya (Class 9)', text: 'Will RIMC essay topic list be shared in Purchase Notes?' },
  ]);
  const [pollChoice, setPollChoice] = useState<string | null>(null);
  const [pollCounts, setPollCounts] = useState<Record<string, number>>({ A: 14, B: 42, C: 8, D: 6 });

  // Live notices published by Staff Web Desk
  const [localNotices, setLocalNotices] = useState<Array<{ id: string; title: string; date: string }>>([]);

  // Live Meet state
  const [meetRoomCode, setMeetRoomCode] = useState(`CADET-${(data.site.username || 'ACADEMY').toUpperCase().slice(0, 8)}-LIVE`);
  const [meetJoined, setMeetJoined] = useState(false);

  const go = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    setMobileNavOpen(false);
    setOpenNavMenu(null);
    if (activePortalForm || activeLoginView || activePage !== 'home') {
      setActivePortalForm(null);
      setActiveLoginView(null);
      setActivePage('home');
      window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 60);
    } else {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (!activeModal && lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveModal(null);
        setLightboxIndex(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal, lightboxIndex]);

  // Initialize Live Study Room chalkboard canvas
  useEffect(() => {
    if (activeModal?.kind !== 'live_study_room') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0F2A1D';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('Live Interactive Study Board — RMS / Sainik Maths: Speed, Time & Distance', 18, 30);
    ctx.fillStyle = '#FDE047';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Formula: Speed = Distance / Time   |   1 km/h = 5/18 m/s   (Draw freely below)', 18, 54);
  }, [activeModal]);

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(((e.clientX - rect.left) * canvas.width) / rect.width, ((e.clientY - rect.top) * canvas.height) / rect.height);
  };
  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineTo(((e.clientX - rect.left) * canvas.width) / rect.width, ((e.clientY - rect.top) * canvas.height) / rect.height);
    ctx.strokeStyle = eraserMode ? '#0F2A1D' : penColor;
    ctx.lineWidth = eraserMode ? 18 : penSize;
    ctx.lineCap = 'round';
    ctx.stroke();
  };
  const endDraw = () => {
    drawingRef.current = false;
  };
  const clearBoard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0F2A1D';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const filteredNotes = noteFilter === 'all'
    ? DEFAULT_STUDY_PRODUCTS
    : DEFAULT_STUDY_PRODUCTS.filter((p) => p.category === noteFilter);

  const defaultEclassEntry: AcademyLiveEclassCatalogEntry = {
    instituteId: data.site.username || 'academy-live',
    instituteName: academyName,
    orgTypeCode: 'ET-005',
    monthlyFeeInr: 1999,
    yearlyFeeInr: 18999,
    batchTitle: `${academyName} Live E-Class (RMS / Sainik / RIMC)`,
    location: address || 'Online Live Classroom',
  };

  const openLiveEclassModal = async () => {
    setActivePortalForm(null);
    setActiveLoginView(null);
    setMobileNavOpen(false);
    setOpenNavMenu(null);
    setEclassError(null);
    setEclassResult(null);
    setActiveModal({ kind: 'live_eclass' });
    if (liveEclassEntry) return;
    setLiveEclassLoading(true);
    try {
      const res = await fetch('/api/public/live-eclass/catalog');
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        const list: AcademyLiveEclassCatalogEntry[] = Array.isArray(json?.institutes) ? json.institutes : [];
        const matched =
          list.find((inst) => inst.instituteName?.toLowerCase() === academyName.toLowerCase()) ||
          list.find((inst) => inst.orgTypeCode === 'ET-005') ||
          defaultEclassEntry;
        setLiveEclassEntry(matched);
      } else {
        setLiveEclassEntry(defaultEclassEntry);
      }
    } catch {
      setLiveEclassEntry(defaultEclassEntry);
    } finally {
      setLiveEclassLoading(false);
    }
  };

  const submitLiveEclass = async (event: React.FormEvent) => {
    event.preventDefault();
    const activeEntry = liveEclassEntry || defaultEclassEntry;
    if (!eclassName.trim() || !eclassRollNo.trim() || !eclassMobile.trim()) {
      setEclassError('Please enter Student Name, Roll No. / OTR ID, and Mobile Number.');
      return;
    }
    setEclassSubmitting(true);
    setEclassError(null);
    try {
      const res = await fetch('/api/public/live-eclass/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instituteId: activeEntry.instituteId,
          studentName: eclassName.trim(),
          rollNo: eclassRollNo.trim(),
          mobile: eclassMobile.trim(),
          plan: eclassPlan,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEclassError(json?.error || 'Could not complete enrollment. Please try again.');
        return;
      }
      const amountInr = eclassPlan === 'yearly' ? activeEntry.yearlyFeeInr : activeEntry.monthlyFeeInr;
      setEclassResult({
        enrollmentId: json?.enrollment?.id || json?.enrollment?.enrollmentId,
        studentName: eclassName.trim(),
        plan: eclassPlan,
        amountInr,
        whatsappReceiptUrl: json?.whatsappReceiptUrl,
      });
    } catch {
      setEclassError('Network error while submitting enrollment. Please try again.');
    } finally {
      setEclassSubmitting(false);
    }
  };

  const openFormModal = (formType: 'registration' | 'admission' | 'scholarship' | 'job') => {
    if (formType === 'scholarship' && !portalControls.forms.scholarship) {
      setClosedFormNotice(portalControls.closedNotice);
      return;
    }
    if (formType === 'job' && !portalControls.forms.job) {
      setClosedFormNotice(portalControls.closedNotice);
      return;
    }
    setClosedFormNotice(null);
    setActiveModal(null);
    setActiveLoginView(null);
    setMobileNavOpen(false);
    setOpenNavMenu(null);
    setActivePortalForm({ kind: formType });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openBuyNoteModal = (item: StudyProduct) => {
    setActiveModal(null);
    setActiveLoginView(null);
    setMobileNavOpen(false);
    setOpenNavMenu(null);
    setActivePortalForm({ kind: 'buy_note', item });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const tickerNotices = [
    ...localNotices.map((n) => n.title),
    ...data.notices.map((n) => n.title),
    'New Batch for RIMC, RMS & Sainik School (Class 6th & 9th) starts from 10th Feb 2027.',
    'RMS CET 2026 – Exam Date: 13 Dec 2026.',
    'AISSEE 2027 – Exam Date: 31 Jan 2027.',
  ];

  const heroBannerUrl = data.media.banner ? mediaUrl(data.media.banner) : null;
  const logoUrl = data.media.logo ? mediaUrl(data.media.logo) : null;
  const uploadedSlideUrls = [
    ...(heroBannerUrl ? [heroBannerUrl] : []),
    ...data.media.gallery.slice(0, 5).map((id) => mediaUrl(id)),
  ];

  const heroSlides = [
    {
      badge: 'Kids Academy · Class 6th & 9th · Only Online Live Classes',
      title: `${academyName.toUpperCase()} — RMS, SAINIK SCHOOL & RIMC`,
      highlight: 'Entrance Exam Coaching Campus · India’s Trusted Cadet Preparation',
      subtitle: `${tagline} — Structured online live classes, daily practice MCQs, PDF notes, printed books, and parent app progress tracking.`,
      bgClass: 'from-[#061844] via-[#10347A] to-[#082052]',
      imageUrl: uploadedSlideUrls[0] ?? '/assets/academy/slide-1.jpg',
      ctaPrimary: { label: `Register Now (₹${registrationFeeRupees})`, onClick: () => openFormModal('registration') },
      ctaSecondary: { label: 'Open Live Study Room', onClick: () => setActiveModal({ kind: 'live_study_room' }) },
    },
    {
      badge: 'New Batch Alert · Limited Seats for 2026–27',
      title: 'NEW ONLINE LIVE BATCH STARTS 10TH FEB 2027',
      highlight: 'RIMC Dehradun · Rashtriya Military School · NTA AISSEE Sainik School',
      subtitle: 'Live interactive faculty sessions, VOD revision access, weekly OMR & CBT mock tests, and dedicated 24×7 doubt support.',
      bgClass: 'from-[#4C0D18] via-[#7F1322] to-[#1A1344]',
      imageUrl: uploadedSlideUrls[1] ?? '/assets/academy/slide-2.jpg',
      ctaPrimary: { label: `Admission Now (₹${admissionFeeRupees.toLocaleString('en-IN')})`, onClick: () => openFormModal('admission') },
      ctaSecondary: { label: 'View Our Prospectus', onClick: () => setActiveModal({ kind: 'prospectus' }) },
    },
    {
      badge: 'Exclusive Web Feature · Zero-Recording Live Classroom',
      title: 'WEB LIVE STUDY ROOM — 100% LIVE DISCIPLINE',
      highlight: 'Interactive Chalkboard · Instant Speed Polls · Live Doubt Queue',
      subtitle: 'Specially built for live online teaching without class recordings — keeping every young cadet attentive, interactive, and exam-ready.',
      bgClass: 'from-[#062C2B] via-[#0C4A47] to-[#081F4A]',
      imageUrl: uploadedSlideUrls[2] ?? '/assets/academy/slide-3.jpg',
      ctaPrimary: { label: 'Launch Live Study Room', onClick: () => setActiveModal({ kind: 'live_study_room' }) },
      ctaSecondary: { label: 'Join Live Meet', onClick: () => { setMeetJoined(false); setActiveModal({ kind: 'live_meet' }); } },
    },
    {
      badge: 'RIMC Dehradun & All-India Cadet Talent Scholarship',
      title: `SCHOLARSHIP FORM OPEN (₹${scholarshipFeeRupees}) — WIN UP TO 100% WAIVER`,
      highlight: 'RIMC Dehradun Written + Descriptive + Viva Voce Special Preparation',
      subtitle: 'Appear in the All-India Cadet Scholarship Test and unlock merit fee waivers for RIMC, RMS, and Sainik School online batches.',
      bgClass: 'from-[#2A1054] via-[#1B2B72] to-[#0B1F4D]',
      imageUrl: uploadedSlideUrls[3] ?? '/assets/academy/slide-4.jpg',
      ctaPrimary: { label: `Apply for Scholarship (₹${scholarshipFeeRupees})`, onClick: () => openFormModal('scholarship') },
      ctaSecondary: { label: 'View Our Prospectus', onClick: () => setActiveModal({ kind: 'prospectus' }) },
    },
    {
      badge: 'Sainik School (AISSEE) & RMS CET · 1000+ Selections',
      title: 'DISCIPLINE, LEADERSHIP & TOP ALL-INDIA RANKS',
      highlight: 'Weekly OMR Mock Tests · AI Weak-Topic Analysis · Parent App Alerts',
      subtitle: 'Step-by-step syllabus coverage by defence entrance specialists with live doubt resolution and real-time parent progress reports.',
      bgClass: 'from-[#0A2463] via-[#133B99] to-[#081B4B]',
      imageUrl: uploadedSlideUrls[4] ?? '/assets/academy/slide-5.jpg',
      ctaPrimary: { label: `Enroll for Admission (₹${admissionFeeRupees.toLocaleString('en-IN')})`, onClick: () => openFormModal('admission') },
      ctaSecondary: { label: 'Parent Login', onClick: () => openLoginView('parent') },
    },
    {
      badge: 'Academy E-Store · Curated Defence Study Material',
      title: 'ONLINE PDF NOTES, PRINTED BOOKS & 10-YEAR PYQs',
      highlight: 'Instant PDF Downloads · Home-Delivered Workbooks · Solved Papers',
      subtitle: 'Get chapter-wise RMS, Sainik School & RIMC notes, printed practice workbooks, and full-length mock test packs directly on this portal.',
      bgClass: 'from-[#064E3B] via-[#0B3B5B] to-[#081A40]',
      imageUrl: uploadedSlideUrls[5] ?? '/assets/academy/slide-6.jpg',
      ctaPrimary: { label: 'Browse Notes & Books', onClick: () => document.getElementById('academy-notes')?.scrollIntoView({ behavior: 'smooth' }) },
      ctaSecondary: { label: 'Apply for Faculty / Job', onClick: () => openFormModal('job') },
    },
  ];

  useEffect(() => {
    if (sliderPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % heroSlides.length);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [sliderPaused, heroSlides.length]);

  const currentSlide = heroSlides[activeSlide] ?? heroSlides[0];
  const socialMap = data.site.socialLinks || {};
  const waDigits = contactPhone.replace(/[^0-9]/g, '');
  const waHref = socialMap.whatsapp || (waDigits ? `https://api.whatsapp.com/send?phone=${waDigits.startsWith('91') ? waDigits : `91${waDigits.replace(/^0+/, '')}`}` : '#academy-contact');
  const socialDockItems: Array<{ id: string; label: string; href: string; bg: string; icon: React.ReactNode }> = [
    {
      id: 'youtube',
      label: 'YouTube',
      href: socialMap.youtube || 'https://www.youtube.com',
      bg: 'bg-[#FF0000]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      ),
    },
    {
      id: 'facebook',
      label: 'Facebook',
      href: socialMap.facebook || 'https://www.facebook.com',
      bg: 'bg-[#1877F2]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
          <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.514c-1.491 0-1.956.93-1.956 1.886v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z" />
        </svg>
      ),
    },
    {
      id: 'instagram',
      label: 'Instagram',
      href: socialMap.instagram || 'https://www.instagram.com',
      bg: 'bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z" />
        </svg>
      ),
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      href: waHref,
      bg: 'bg-[#25D366]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
          <path d="M12.031 2C6.506 2 2.01 6.494 2.01 12.019c0 1.766.462 3.49 1.339 5.012L2 22l5.102-1.338a9.978 9.978 0 0 0 4.929 1.302h.004c5.524 0 10.02-4.494 10.02-10.019A9.96 9.96 0 0 0 19.12 4.93 9.946 9.946 0 0 0 12.031 2zm5.847 14.245c-.246.695-1.43 1.33-1.99 1.414-.508.075-1.167.107-1.883-.119-.435-.138-.994-.322-1.71-.63-3.008-1.298-4.972-4.335-5.122-4.535-.15-.2-1.224-1.629-1.224-3.108 0-1.479.774-2.206 1.049-2.507.275-.301.6-.376.8-.376.2 0 .4.002.575.01.184.009.431-.07.674.514.25.601.85 2.079.924 2.229.075.15.125.325.025.525-.1.2-.15.325-.3.5-.15.176-.315.392-.45.526-.15.15-.306.313-.131.613.175.3.778 1.283 1.67 2.078 1.148 1.023 2.115 1.341 2.415 1.491.3.15.475.125.65-.075.175-.2.75-.876.95-1.176.2-.301.4-.251.675-.151.275.101 1.749.825 2.049.976.3.15.5.225.575.35.075.125.075.726-.171 1.421z" />
        </svg>
      ),
    },
    {
      id: 'telegram',
      label: 'Telegram',
      href: socialMap.telegram || 'https://telegram.org',
      bg: 'bg-[#229ED9]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
          <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
        </svg>
      ),
    },
    {
      id: 'x',
      label: 'X / Twitter',
      href: socialMap.twitter || socialMap.x || 'https://x.com',
      bg: 'bg-[#0F172A]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-[16px] w-[16px]" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
  ];

  return (
    <div id="academy-top" className="min-h-screen bg-[#F2F5FB] text-slate-900 antialiased">
      {preview && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-amber-950">
          Kids Academy Live Preview ({academyName} · ET-005) — Har registered Academy apna logo/photo upload karke yahi live website activate kar sakti hai.
        </div>
      )}

      {/* RIGHT-SIDE VERTICAL FLOATING SOCIAL MEDIA ICONS LAYER */}
      <aside
        aria-label="Follow Academy on Social Media"
        className="fixed right-0 top-1/2 z-40 flex -translate-y-1/2 flex-col gap-1.5 rounded-l-2xl border border-r-0 border-amber-400/60 bg-[#061333]/92 p-1.5 shadow-2xl backdrop-blur-sm"
      >
        {socialDockItems.map((item) => (
          <a
            key={item.id}
            href={item.href}
            target={item.href.startsWith('http') ? '_blank' : undefined}
            rel={item.href.startsWith('http') ? 'noopener noreferrer' : undefined}
            title={item.label}
            aria-label={item.label}
            className={`group relative flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-md ring-1 ring-white/25 transition-transform hover:-translate-x-0.5 hover:scale-105 ${item.bg}`}
          >
            {item.icon}
            <span className="pointer-events-none absolute right-11 hidden whitespace-nowrap rounded-md bg-[#061333] px-2 py-1 text-[11px] font-bold text-amber-300 shadow-lg ring-1 ring-amber-400/40 group-hover:block">
              {item.label}
            </span>
          </a>
        ))}
      </aside>

      {/* TIER 1: DEEP NAVY TOP UTILITY BAR */}
      <div className="border-b border-amber-400/25 bg-gradient-to-r from-[#051233] via-[#0A2054] to-[#051233] px-3 py-2 text-xs text-slate-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="inline-flex items-center gap-1.5 font-semibold hover:text-amber-300">
              <Phone className="h-3.5 w-3.5 text-amber-300" /> {contactPhone}
            </a>
            <span className="hidden text-slate-500 sm:inline">|</span>
            <a href={`mailto:${contactEmail}`} className="inline-flex items-center gap-1.5 hover:text-amber-300">
              <Mail className="h-3.5 w-3.5 text-amber-300" /> {contactEmail}
            </a>
            <span className="hidden text-slate-500 md:inline">|</span>
            <span className="hidden items-center gap-1.5 text-slate-200 md:inline-flex">
              <Globe className="h-3.5 w-3.5 text-amber-300" /> {websiteLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <a
              href={studentLoginHref}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/60 bg-[#0B3B35] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#0F5048]"
            >
              <GraduationCap className="h-3 w-3 text-emerald-300" /> Student Login
            </a>
            <button
              type="button"
              onClick={() => openLoginView('parent')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-300/60 bg-[#231B5E] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#312680]"
            >
              <Users className="h-3 w-3 text-violet-300" /> Parent Login
            </button>
            <button
              type="button"
              onClick={() => openLoginView('staff')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/50 bg-[#0D275C] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#16387D]"
            >
              <UserCheck className="h-3 w-3 text-amber-300" /> Staff Login
            </button>
            <button
              type="button"
              onClick={() => setActiveModal({ kind: 'live_study_room' })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/50 bg-[#0D275C] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#16387D]"
            >
              <Play className="h-3 w-3 text-amber-300" /> Demo Class
            </button>
            <button
              type="button"
              onClick={() => openFormModal('admission')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#FFE159] to-[#F5B700] px-3.5 py-1 text-[11px] font-black text-[#061538] shadow-sm ring-1 ring-amber-200 transition hover:brightness-105"
            >
              <GraduationCap className="h-3.5 w-3.5" /> Enroll Now
            </button>
          </div>
        </div>
      </div>

      {/* TIER 2: WHITE WIDE BRAND BANNER — Crest | THE CADET CAMPUS | RIMC RMS Sainik School + Tricolour Cadets Graphic */}
      <div className="relative overflow-hidden bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3">
          <a href="#academy-top" onClick={go('academy-top')} className="flex min-w-0 flex-wrap items-center gap-3 sm:flex-nowrap">
            {logoUrl ? (
              <img src={logoUrl} alt={`${academyName} logo`} className="h-16 w-16 shrink-0 rounded-full border-2 border-amber-500 bg-white object-contain p-0.5 shadow-sm" />
            ) : (
              <div className="relative flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full border-4 border-amber-500 bg-gradient-to-b from-[#FFFCE8] to-white shadow-sm ring-2 ring-[#0B1F4D]/20">
                <span className="font-serif text-[9px] font-black uppercase tracking-wider text-[#0B1F4D]">THE</span>
                <span className="font-serif text-xs font-black leading-none text-[#0B1F4D]">{initialsOf(academyName)}</span>
                <span className="mt-0.5 rounded-full bg-emerald-700 px-1.5 py-px text-[6.5px] font-bold text-amber-200">मेहनत है तो संभव है</span>
              </div>
            )}

            <span className="hidden h-12 w-0.5 bg-amber-500/80 sm:block" aria-hidden="true" />

            <div className="min-w-0">
              <span className="block font-serif text-xs font-black tracking-widest text-[#0A2259]">
                {academyName.toLowerCase().startsWith('the ') ? 'THE' : 'KIDS ACADEMY'}
              </span>
              <span className="block font-serif text-2xl font-black leading-none tracking-tight text-[#0A2259] sm:text-3xl">
                {academyName.toLowerCase().startsWith('the ') ? academyName.slice(4).toUpperCase() : academyName.toUpperCase()}
              </span>
            </div>

            <span className="hidden h-12 w-0.5 bg-amber-500/80 md:block" aria-hidden="true" />

            <div className="hidden md:block">
              <p className="text-lg font-black tracking-tight text-[#0C3B1E]">
                RIMC <span className="text-amber-500">|</span> RMS <span className="text-amber-500">|</span> Sainik School
              </p>
              <p className="text-xs font-extrabold tracking-wide text-slate-800">
                Entrance Exam Coaching Campus
              </p>
            </div>
          </a>

          <div className="hidden items-center lg:flex" aria-hidden="true">
            <svg viewBox="0 0 320 76" className="h-16 w-72" fill="none">
              <path d="M0 44 C70 40, 125 14, 215 10 L215 24 C135 28, 82 54, 0 54 Z" fill="#FF9933" opacity="0.9" />
              <path d="M0 54 C82 54, 135 28, 215 24 L215 36 C140 40, 88 64, 0 64 Z" fill="#FFFFFF" />
              <path d="M0 64 C88 64, 140 40, 215 36 L215 48 C145 52, 92 74, 0 74 Z" fill="#138808" opacity="0.9" />
              <path d="M115 76 Q215 34 320 26 L320 76 Z" fill="#1D3C1E" />
              <circle cx="178" cy="49" r="3.5" fill="#1D3C1E" />
              <rect x="175" y="53" width="6" height="13" rx="2" fill="#1D3C1E" />
              <circle cx="198" cy="44" r="3.5" fill="#1D3C1E" />
              <rect x="195" y="48" width="6" height="14" rx="2" fill="#1D3C1E" />
              <circle cx="219" cy="38" r="3.8" fill="#1D3C1E" />
              <rect x="216" y="42" width="6.5" height="15" rx="2" fill="#1D3C1E" />
              <circle cx="244" cy="31" r="4" fill="#1D3C1E" />
              <rect x="240" y="35" width="7" height="17" rx="2" fill="#1D3C1E" />
              <line x1="250" y1="10" x2="250" y2="44" stroke="#78350F" strokeWidth="2" />
              <rect x="251" y="10" width="24" height="5" fill="#FF9933" />
              <rect x="251" y="15" width="24" height="5" fill="#FFFFFF" />
              <rect x="251" y="20" width="24" height="5" fill="#138808" />
              <circle cx="263" cy="17.5" r="1.8" stroke="#1D4ED8" strokeWidth="0.8" />
            </svg>
          </div>
        </div>
      </div>

      {/* TIER 3: STICKY DEEP NAVY NAVIGATION BAR WITH NGO-STYLE MULTI-SECTION DROPDOWNS */}
      <header className="sticky top-0 z-30 border-b-[3px] border-amber-400 bg-gradient-to-r from-[#061844] via-[#0B255E] to-[#061844] shadow-md">
        {(() => {
          type NavSubItem =
            | { label: string; sub?: string; kind: 'page'; page: AcademyPageId }
            | { label: string; sub?: string; kind: 'form'; form: 'registration' | 'admission' | 'scholarship' | 'job' }
            | { label: string; sub?: string; kind: 'login'; login: AcademyLoginView }
            | { label: string; sub?: string; kind: 'href'; href: string };
          type NavGroup = {
            id: string;
            label: string;
            directPage?: AcademyPageId;
            activePages: AcademyPageId[];
            items?: NavSubItem[];
          };
          const navGroups: NavGroup[] = [
            {
              id: 'about',
              label: 'About Us',
              activePages: ['about-academy', 'director-message', 'why-choose-us', 'campus-gallery'],
              items: [
                { label: 'About Academy', sub: 'Mission, Vision & Kids Academy', kind: 'page', page: 'about-academy' },
                { label: "Director's Message", sub: `${directorName} · Leadership Desk`, kind: 'page', page: 'director-message' },
                { label: 'Why Choose Us', sub: '8 Defence Coaching Advantages', kind: 'page', page: 'why-choose-us' },
                { label: 'Campus & Gallery', sub: 'Photos, Events & Classroom Life', kind: 'page', page: 'campus-gallery' },
              ],
            },
            {
              id: 'courses',
              label: 'Our Courses',
              activePages: ['course-rimc', 'course-rms', 'course-sainik', 'course-batches'],
              items: [
                { label: 'RIMC Dehradun', sub: 'Class 8th · Written + Viva', kind: 'page', page: 'course-rimc' },
                { label: 'RMS (Class 6th & 9th)', sub: 'All 5 Rashtriya Military Schools', kind: 'page', page: 'course-rms' },
                { label: 'Sainik School (AISSEE)', sub: '33+ NTA Sainik Schools', kind: 'page', page: 'course-sainik' },
                { label: 'New Batches & Schedule', sub: '10th Feb 2027 Live Batches', kind: 'page', page: 'course-batches' },
              ],
            },
            {
              id: 'syllabus',
              label: 'Syllabus',
              activePages: ['syllabus-rimc', 'syllabus-rms', 'syllabus-sainik', 'exam-pattern'],
              items: [
                { label: 'RIMC Syllabus', sub: 'English, Maths & GK (450 Marks)', kind: 'page', page: 'syllabus-rimc' },
                { label: 'RMS Syllabus', sub: 'Class 6th & 9th CET Topics', kind: 'page', page: 'syllabus-rms' },
                { label: 'Sainik School Syllabus', sub: 'NTA AISSEE Class 6th & 9th', kind: 'page', page: 'syllabus-sainik' },
                { label: 'Exam Pattern & Eligibility', sub: 'Age Limits & Marking Matrix', kind: 'page', page: 'exam-pattern' },
              ],
            },
            {
              id: 'material',
              label: 'Study Material',
              activePages: ['notes-store', 'previous-papers', 'prospectus-downloads'],
              items: [
                { label: 'Purchase Notes & Books', sub: 'Online PDFs & Printed Workbooks', kind: 'page', page: 'notes-store' },
                { label: 'Previous Year Papers', sub: '10-Year Solved PYQs', kind: 'page', page: 'previous-papers' },
                { label: 'Prospectus & Downloads', sub: 'Brochure, Timetable & OMR Sheet', kind: 'page', page: 'prospectus-downloads' },
              ],
            },
            {
              id: 'tests',
              label: 'Test Series',
              activePages: ['test-series', 'scholarship-test', 'live-study-room'],
              items: [
                { label: 'Online Mock Test Series', sub: 'Weekly OMR + CBT & AIR Rank', kind: 'page', page: 'test-series' },
                { label: 'Scholarship Test', sub: `₹${scholarshipFeeRupees} · Win up to 100% Waiver`, kind: 'page', page: 'scholarship-test' },
                { label: 'Live Study Room (Web)', sub: 'Zero-Recording Live Teaching', kind: 'page', page: 'live-study-room' },
              ],
            },
            {
              id: 'results',
              label: 'Results',
              directPage: 'results',
              activePages: ['results'],
            },
            {
              id: 'staff',
              label: 'Staff',
              directPage: 'staff',
              activePages: ['staff'],
            },
            {
              id: 'admissions',
              label: 'Admissions',
              activePages: ['admission-process'],
              items: [
                { label: 'Admission Process & Fees', sub: '4-Step Enrolment & Fee Chart', kind: 'page', page: 'admission-process' },
                { label: `Registration Form (₹${registrationFeeRupees})`, sub: 'Opens in Portal · Payment % Active', kind: 'form', form: 'registration' },
                { label: `Admission Form (₹${admissionFeeRupees.toLocaleString('en-IN')})`, sub: 'Fee Adjustable by Academy', kind: 'form', form: 'admission' },
                { label: `Scholarship Form (₹${scholarshipFeeRupees})`, sub: 'All-India Cadet Merit Exam', kind: 'form', form: 'scholarship' },
                { label: 'Job / Faculty Form (Free)', sub: 'Apply for Academy Careers', kind: 'form', form: 'job' },
              ],
            },
            {
              id: 'contact',
              label: 'Contact Us',
              directPage: 'contact',
              activePages: ['contact'],
            },
            {
              id: 'login',
              label: 'Login',
              activePages: [],
              items: [
                { label: 'All Login Portals', sub: 'Parent · Staff · Student Selector', kind: 'login', login: 'hub' },
                { label: 'Parent Login', sub: 'Attendance, Ranks, Fees & PTM', kind: 'login', login: 'parent' },
                { label: 'Staff Login', sub: 'Academy Web Desk & Live Controls', kind: 'login', login: 'staff' },
                { label: 'Student Login Portal', sub: 'Open Academy Student Dashboard', kind: 'href', href: studentLoginHref },
              ],
            },
          ];

          const isHomeActive = !activePortalForm && !activeLoginView && activePage === 'home';

          return (
            <>
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2">
                <nav aria-label="Academy navigation" className="hidden flex-1 items-center justify-between gap-1.5 lg:flex">
                  <button
                    type="button"
                    onClick={() => navigatePage('home')}
                    className={
                      isHomeActive
                        ? 'inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#FFE159] to-[#F5B700] px-3.5 py-1.5 text-xs font-black text-[#061538] shadow-xs'
                        : 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/10 hover:text-amber-300'
                    }
                  >
                    <Home className="h-3.5 w-3.5" /> Home
                  </button>

                  {navGroups.map((group) => {
                    const isGroupActive =
                      (!activePortalForm && !activeLoginView && group.activePages.includes(activePage)) ||
                      (group.id === 'admissions' && Boolean(activePortalForm && activePortalForm.kind !== 'buy_note')) ||
                      (group.id === 'material' && activePortalForm?.kind === 'buy_note') ||
                      (group.id === 'login' && Boolean(activeLoginView));

                    if (!group.items) {
                      return (
                        <button
                          key={group.id}
                          type="button"
                          onClick={() => navigatePage(group.directPage!)}
                          className={
                            isGroupActive
                              ? 'inline-flex items-center gap-1 rounded-lg bg-gradient-to-b from-[#FFE159] to-[#F5B700] px-3 py-1.5 text-xs font-black text-[#061538] shadow-xs'
                              : 'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/10 hover:text-amber-300'
                          }
                        >
                          <span>{group.label}</span>
                        </button>
                      );
                    }

                    const isOpen = openNavMenu === group.id;
                    return (
                      <div
                        key={group.id}
                        className="relative"
                        onMouseEnter={() => setOpenNavMenu(group.id)}
                        onMouseLeave={() => setOpenNavMenu((prev) => (prev === group.id ? null : prev))}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (group.id === 'login') openLoginView('hub');
                            else setOpenNavMenu((prev) => (prev === group.id ? null : group.id));
                          }}
                          aria-expanded={isOpen}
                          className={
                            isGroupActive
                              ? 'inline-flex items-center gap-1 rounded-lg bg-gradient-to-b from-[#FFE159] to-[#F5B700] px-3 py-1.5 text-xs font-black text-[#061538] shadow-xs'
                              : 'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/10 hover:text-amber-300'
                          }
                        >
                          <span>{group.label}</span>
                          <ChevronDown className={`h-3 w-3 transition-transform ${isOpen ? 'rotate-180' : ''} ${isGroupActive ? 'text-[#061538]' : 'text-sky-300'}`} />
                        </button>

                        {isOpen && (
                          <div className={`absolute top-full z-50 pt-1.5 ${group.id === 'admissions' || group.id === 'login' ? 'right-0' : 'left-0'}`}>
                            <div className="w-64 overflow-hidden rounded-xl border-2 border-[#F5C542]/80 bg-[#071A47] p-1.5 shadow-2xl">
                              {group.items.map((sub) => {
                                if (sub.kind === 'href') {
                                  return (
                                    <a
                                      key={sub.label}
                                      href={sub.href}
                                      className="flex w-full flex-col rounded-lg px-3 py-2 text-left text-emerald-300 transition hover:bg-white/10"
                                    >
                                      <span className="inline-flex items-center gap-1.5 text-xs font-black leading-tight">
                                        {sub.label} <ExternalLink className="h-3 w-3" />
                                      </span>
                                      {sub.sub && (
                                        <span className="mt-0.5 text-[10px] font-semibold text-emerald-200/80">
                                          {sub.sub}
                                        </span>
                                      )}
                                    </a>
                                  );
                                }
                                const subActive =
                                  sub.kind === 'page'
                                    ? !activePortalForm && !activeLoginView && activePage === sub.page
                                    : sub.kind === 'login'
                                      ? activeLoginView === sub.login
                                      : activePortalForm?.kind === sub.form;
                                return (
                                  <button
                                    key={sub.label}
                                    type="button"
                                    onClick={() => {
                                      setOpenNavMenu(null);
                                      if (sub.kind === 'page') navigatePage(sub.page);
                                      else if (sub.kind === 'login') openLoginView(sub.login);
                                      else openFormModal(sub.form);
                                    }}
                                    className={
                                      subActive
                                        ? 'flex w-full flex-col rounded-lg bg-amber-400 px-3 py-2 text-left text-[#061538]'
                                        : 'flex w-full flex-col rounded-lg px-3 py-2 text-left text-white transition hover:bg-white/10'
                                    }
                                  >
                                    <span className="text-xs font-black leading-tight">{sub.label}</span>
                                    {sub.sub && (
                                      <span className={`mt-0.5 text-[10px] font-semibold ${subActive ? 'text-[#061538]/80' : 'text-sky-200'}`}>
                                        {sub.sub}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </nav>

                <div className="flex w-full items-center justify-between lg:hidden">
                  <button
                    type="button"
                    onClick={() => navigatePage('home')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#FFE159] to-[#F5B700] px-3 py-1 text-xs font-black text-[#061538]"
                  >
                    <Home className="h-3.5 w-3.5" /> Home
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openLoginView('hub')}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-violet-800 px-2.5 py-1 text-xs font-extrabold text-white"
                    >
                      <Lock className="h-3 w-3 text-amber-300" /> Login
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileNavOpen((prev) => !prev)}
                      aria-label="Toggle navigation menu"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-[#0D275C] px-3 py-1 text-xs font-bold text-white"
                    >
                      {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />} Menu
                    </button>
                  </div>
                </div>
              </div>

              {mobileNavOpen && (
                <div className="max-h-[75vh] overflow-y-auto border-t border-white/15 bg-[#071A47] px-4 py-3 lg:hidden">
                  <div className="space-y-3">
                    {navGroups.map((group) => (
                      <div key={group.id} className="rounded-xl border border-white/15 bg-white/5 p-2.5">
                        {group.items ? (
                          <>
                            <p className="px-1 text-[11px] font-black uppercase tracking-wider text-amber-300">{group.label}</p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {group.items.map((sub) =>
                                sub.kind === 'href' ? (
                                  <a
                                    key={sub.label}
                                    href={sub.href}
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-600/25 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500 hover:text-white"
                                  >
                                    {sub.label} <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  <button
                                    key={sub.label}
                                    type="button"
                                    onClick={() => {
                                      setMobileNavOpen(false);
                                      if (sub.kind === 'page') navigatePage(sub.page);
                                      else if (sub.kind === 'login') openLoginView(sub.login);
                                      else openFormModal(sub.form);
                                    }}
                                    className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-amber-400 hover:text-[#061538]"
                                  >
                                    {sub.label}
                                  </button>
                                )
                              )}
                            </div>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => navigatePage(group.directPage!)}
                            className="w-full rounded-lg bg-white/10 px-3 py-1.5 text-left text-xs font-extrabold text-white hover:bg-amber-400 hover:text-[#061538]"
                          >
                            {group.label}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          );
        })()}
      </header>

      {/* TIER 4: 3 SLANTED GOLD-BORDERED OFFICIAL EXAM CARDS (WITH OFFICIAL WEBSITE LINKS) + LATEST NEWS TICKER */}
      <section className="bg-gradient-to-b from-[#07235C] via-[#0B337F] to-[#072052] px-4 pb-3.5 pt-3.5 shadow-inner">
        <div className="mx-auto max-w-7xl space-y-3">
          {/* 3 Slanted Exam Banner Cards linking directly to Official Websites */}
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {[
              {
                title: 'RIMC',
                subtitle: 'Dehradun',
                subNote: 'Official Website · rimc.gov.in',
                href: 'https://rimc.gov.in',
                badge: 'RIMC',
                cardBg: 'from-[#0B285C] via-[#071B44] to-[#04102E]',
                titleColor: 'text-[#FFE159]',
                subColor: 'text-white',
              },
              {
                title: 'RMS',
                subtitle: 'Rashtriya Military School',
                subNote: 'Official Website · rashtriyamilitaryschools.edu.in',
                href: 'https://www.rashtriyamilitaryschools.edu.in',
                badge: 'RMS',
                cardBg: 'from-[#8C1119] via-[#5E0A11] to-[#3B060B]',
                titleColor: 'text-[#FFE159]',
                subColor: 'text-white',
              },
              {
                title: 'Sainik School',
                subtitle: 'Entrance Exam Preparation',
                subNote: 'Official AISSEE · exams.nta.ac.in/AISSEE',
                href: 'https://exams.nta.ac.in/AISSEE/',
                badge: 'AISSEE',
                cardBg: 'from-[#0D4A9E] via-[#092C6B] to-[#051B47]',
                titleColor: 'text-white',
                subColor: 'text-[#FFE159]',
              },
            ].map((examCard) => (
              <a
                key={examCard.title}
                href={examCard.href}
                target="_blank"
                rel="noopener noreferrer"
                className={`group relative flex items-center justify-between overflow-hidden rounded-2xl border-2 border-[#F5C542] bg-gradient-to-r ${examCard.cardBg} px-4 py-3 text-white shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition duration-200 hover:-translate-y-0.5 hover:border-yellow-200 md:-skew-x-6`}
              >
                <div className="flex items-center gap-3 md:skew-x-6">
                  <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full border-2 border-[#F5C542] bg-white/10 text-center shadow-inner">
                    <Award className="h-6 w-6 text-[#FFE159]" />
                    <span className="text-[9px] font-black tracking-wider text-amber-200">{examCard.badge}</span>
                  </div>
                  <div className="min-w-0">
                    <p className={`font-serif text-xl font-black leading-tight ${examCard.titleColor}`}>{examCard.title}</p>
                    <p className={`text-xs font-extrabold leading-snug ${examCard.subColor}`}>{examCard.subtitle}</p>
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-sky-100 group-hover:bg-amber-400 group-hover:text-[#061538]">
                      {examCard.subNote} <ExternalLink className="h-2.5 w-2.5" />
                    </span>
                  </div>
                </div>
              </a>
            ))}
          </div>

          {/* Latest News Crimson + White Flowing Ticker Bar */}
          <div className="flex flex-col items-stretch overflow-hidden rounded-full border-2 border-[#F5C542] bg-white shadow-md sm:flex-row">
            <style>{`
              @keyframes academy-news-flow {
                0% { transform: translateX(0); }
                100% { transform: translateX(-50%); }
              }
              .academy-news-track {
                display: flex;
                width: max-content;
                animation: academy-news-flow 24s linear infinite;
              }
              .academy-news-marquee:hover .academy-news-track {
                animation-play-state: paused;
              }
            `}</style>
            <div className="z-10 flex shrink-0 items-center justify-center gap-2 bg-gradient-to-r from-[#B91C1C] to-[#7F1D1D] px-5 py-2 text-xs font-black uppercase tracking-wide text-white shadow-sm">
              <Megaphone className="h-4 w-4 text-amber-300" /> Latest News
            </div>
            <div className="academy-news-marquee flex flex-1 items-center overflow-hidden py-2">
              <div className="academy-news-track items-center gap-8 pr-8 text-xs font-extrabold text-[#0B1F4D]">
                {[...tickerNotices, ...tickerNotices].map((note, idx) => (
                  <span key={`${note}-${idx}`} className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" />
                    <span>{note}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {activePortalForm ? (
        <AcademyPortalForms
          target={activePortalForm}
          onSwitchTarget={(next) => {
            setActivePortalForm(next);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onBackToHome={() => {
            setActivePortalForm(null);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          academyName={academyName}
          tagline={tagline}
          logoUrl={logoUrl}
          initials={initialsOf(academyName)}
          siteSlug={data.site.username}
          brandingRemoved={brandingRemoved}
          upiId={upiId}
          upiPayee={upiPayee}
          registrationFeeRupees={registrationFeeRupees}
          admissionFeeRupees={admissionFeeRupees}
          scholarshipFeeRupees={scholarshipFeeRupees}
          paymentPercentActive={paymentPercentActive}
          paymentPercent={PAYMENT_GATEWAY_PERCENT}
        />
      ) : activeLoginView ? (
        <AcademyLoginPortal
          view={activeLoginView}
          onSwitchView={(next) => openLoginView(next)}
          onBackToHome={() => {
            setActiveLoginView(null);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          academyName={academyName}
          tagline={tagline}
          logoUrl={logoUrl}
          initials={initialsOf(academyName)}
          siteSlug={data.site.username}
          studentLoginHref={studentLoginHref}
          brandingRemoved={brandingRemoved}
          registrationFeeRupees={registrationFeeRupees}
          admissionFeeRupees={admissionFeeRupees}
          onChangeAdmissionFee={(fee) => setAdmissionFeeRupees(fee)}
          scholarshipFeeRupees={scholarshipFeeRupees}
          paymentPercentActive={paymentPercentActive}
          onTogglePaymentPercent={(active) => setPaymentPercentActive(active)}
          paymentPercent={PAYMENT_GATEWAY_PERCENT}
          studyProductsCount={DEFAULT_STUDY_PRODUCTS.length}
          localNotices={localNotices}
          onAddNotice={(title) => setLocalNotices((prev) => [{ id: `ln-${Date.now()}`, title, date: 'Just now' }, ...prev])}
          onOpenLiveStudyRoom={() => setActiveModal({ kind: 'live_study_room' })}
          onOpenLiveMeet={() => { setMeetJoined(false); setActiveModal({ kind: 'live_meet' }); }}
          onOpenAdmissionForm={() => openFormModal('admission')}
        />
      ) : activePage !== 'home' ? (
        <AcademySubPages
          page={activePage}
          data={data}
          academyName={academyName}
          tagline={tagline}
          aboutText={aboutText}
          directorName={directorName}
          directorTitle={directorTitle}
          contactPhone={contactPhone}
          contactEmail={contactEmail}
          address={address}
          websiteLabel={websiteLabel}
          logoUrl={logoUrl}
          initials={initialsOf(academyName)}
          mediaUrl={mediaUrl}
          registrationFeeRupees={registrationFeeRupees}
          admissionFeeRupees={admissionFeeRupees}
          scholarshipFeeRupees={scholarshipFeeRupees}
          paymentPercent={PAYMENT_GATEWAY_PERCENT}
          studyProducts={DEFAULT_STUDY_PRODUCTS}
          results={DEFAULT_RESULTS}
          faculty={DEFAULT_FACULTY}
          whyChoosePoints={WHY_CHOOSE_POINTS}
          examPatternRows={EXAM_PATTERN_ROWS}
          onNavigatePage={navigatePage}
          onOpenForm={openFormModal}
          onBuyNote={openBuyNoteModal}
          onOpenLiveStudyRoom={() => setActiveModal({ kind: 'live_study_room' })}
          onOpenLiveMeet={() => { setMeetJoined(false); setActiveModal({ kind: 'live_meet' }); }}
          onOpenProspectus={() => setActiveModal({ kind: 'prospectus' })}
          onOpenStudentApp={() => { window.location.href = studentLoginHref; }}
          onOpenParentsApp={() => openLoginView('parent')}
          onOpenStaffWeb={() => openLoginView('staff')}
          onOpenLightbox={(idx) => setLightboxIndex(idx)}
        />
      ) : (
        <>
      {/* TIER 5: FULL-WIDTH AUTO-PLAYING HERO SLIDER (BELOW HEADER) */}
      <section
        aria-label="Featured Academy Slider"
        onMouseEnter={() => setSliderPaused(true)}
        onMouseLeave={() => setSliderPaused(false)}
        className={`relative w-full overflow-hidden bg-gradient-to-r ${currentSlide.bgClass} text-white transition-colors duration-500`}
      >
        {currentSlide.imageUrl && (
          <img
            key={currentSlide.imageUrl}
            src={currentSlide.imageUrl}
            alt={currentSlide.title}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#051233]/90 via-[#071B44]/60 to-[#051233]/20" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_30%,rgba(250,204,21,0.16),transparent_45%),radial-gradient(circle_at_85%_65%,rgba(56,189,248,0.14),transparent_48%)]" />
        <div className="pointer-events-none absolute right-0 top-0 h-1.5 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808] opacity-85" />

        <div className="relative mx-auto flex min-h-[340px] max-w-7xl flex-col justify-center px-6 py-10 sm:min-h-[390px] sm:px-14">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/50 bg-black/25 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
              <Award className="h-3.5 w-3.5" />
              <span>{currentSlide.badge}</span>
            </div>
            <h1 className="mt-3 font-serif text-2xl font-black leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
              {currentSlide.title}
            </h1>
            <div className="mt-3 inline-block rounded-lg bg-gradient-to-r from-[#FFE159] via-[#FACC15] to-[#F5B700] px-4 py-1.5 text-xs font-black text-[#071942] shadow-md sm:text-sm">
              {currentSlide.highlight}
            </div>
            <p className="mt-3.5 max-w-2xl text-xs leading-6 text-slate-100 sm:text-sm">
              {currentSlide.subtitle}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={currentSlide.ctaPrimary.onClick}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-5 py-2.5 text-xs font-black text-[#071942] shadow-lg transition hover:brightness-105 sm:text-sm"
              >
                {currentSlide.ctaPrimary.label} <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={currentSlide.ctaSecondary.onClick}
                className="inline-flex items-center gap-2 rounded-xl border border-white/45 bg-white/10 px-4 py-2.5 text-xs font-extrabold text-white backdrop-blur-xs transition hover:bg-white/20 sm:text-sm"
              >
                {currentSlide.ctaSecondary.label}
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          aria-label="Previous slide"
          onClick={() => setActiveSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)}
          className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full border border-white/30 bg-black/40 p-2 text-white backdrop-blur-xs transition hover:bg-amber-400 hover:text-[#061538] sm:left-4"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-label="Next slide"
          onClick={() => setActiveSlide((prev) => (prev + 1) % heroSlides.length)}
          className="absolute right-12 top-1/2 -translate-y-1/2 rounded-full border border-white/30 bg-black/40 p-2 text-white backdrop-blur-xs transition hover:bg-amber-400 hover:text-[#061538] sm:right-14"
        >
          <ChevronRight className="h-5 w-5" />
        </button>

        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2">
          {heroSlides.map((s, i) => (
            <button
              key={s.title}
              type="button"
              aria-label={`Go to slide ${i + 1}`}
              onClick={() => setActiveSlide(i)}
              className={`h-2.5 rounded-full transition-all ${i === activeSlide ? 'w-8 bg-amber-400' : 'w-2.5 bg-white/45 hover:bg-white/80'}`}
            />
          ))}
        </div>
      </section>

      {/* TIER 6 (THIRD ONE): GLOSSY 8-BUTTON GOLD-BORDERED ACTION DOCK (MATCHING IMAGE 2) */}
      <section
        aria-label="Quick Academy Actions"
        className="w-full border-y-2 border-[#F5C542] bg-gradient-to-b from-[#082254] via-[#0B2D6E] to-[#061A42] px-3 py-3.5 shadow-xl"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
          {[
            {
              label: 'Live Meet',
              icon: Video,
              gradient: 'from-[#FF3B30] via-[#D90429] to-[#8D0801]',
              textClass: 'text-white',
              onClick: () => { setMeetJoined(false); setActiveModal({ kind: 'live_meet' }); },
            },
            {
              label: 'Live Class',
              icon: MonitorPlay,
              gradient: 'from-[#1D7BFF] via-[#0A53C7] to-[#072B7A]',
              textClass: 'text-white',
              onClick: () => setActiveModal({ kind: 'live_study_room' }),
            },
            {
              label: 'Apply for Scholarship',
              icon: Award,
              gradient: 'from-[#22C55E] via-[#15803D] to-[#0A4D24]',
              textClass: 'text-white',
              onClick: () => openFormModal('scholarship'),
            },
            {
              label: 'Admission Now',
              icon: FileText,
              gradient: 'from-[#FFF066] via-[#FACC15] to-[#D97706]',
              textClass: 'text-[#081A40]',
              onClick: () => openFormModal('admission'),
            },
            {
              label: 'Pay Fee',
              icon: Wallet,
              gradient: 'from-[#A855F7] via-[#7E22CE] to-[#4C1D95]',
              textClass: 'text-white',
              onClick: () => openFormModal('registration'),
            },
            {
              label: 'Login Portal',
              icon: Smartphone,
              gradient: 'from-[#2DD4BF] via-[#0D9488] to-[#115E59]',
              textClass: 'text-white',
              onClick: () => openLoginView('hub'),
            },
            {
              label: 'Apply for Job',
              icon: Briefcase,
              gradient: 'from-[#FB923C] via-[#EA580C] to-[#9A3412]',
              textClass: 'text-white',
              onClick: () => openFormModal('job'),
            },
            {
              label: 'Prospectus',
              icon: BookOpen,
              gradient: 'from-[#EC4899] via-[#BE185D] to-[#831843]',
              textClass: 'text-white',
              onClick: () => setActiveModal({ kind: 'prospectus' }),
            },
          ].map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.label}
                type="button"
                onClick={btn.onClick}
                className={`group relative flex min-h-[54px] items-center justify-center gap-2 overflow-hidden rounded-2xl border-2 border-[#FCE07A] bg-gradient-to-b ${btn.gradient} px-2.5 py-2 text-center shadow-[0_4px_12px_rgba(0,0,0,0.5),inset_0_1px_1px_rgba(255,255,255,0.7)] transition duration-150 hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0`}
              >
                <span className="pointer-events-none absolute inset-x-1.5 top-0.5 h-1/2 rounded-t-xl bg-gradient-to-b from-white/40 to-transparent" />
                <Icon className={`relative z-10 h-5 w-5 shrink-0 ${btn.textClass}`} />
                <span className={`relative z-10 text-xs font-black leading-tight tracking-tight ${btn.textClass}`}>
                  {btn.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* MAIN CONTENT BODY */}
      <main className="mx-auto max-w-7xl space-y-10 px-4 py-8">
        {/* 7-FEATURE DARK NAVY BAR */}
        <section className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-sky-400/30 bg-sky-900/40 shadow-lg sm:grid-cols-4 lg:grid-cols-7">
          {[
            { icon: MonitorPlay, title: 'Online Live Classes', sub: 'Daily Interactive' },
            { icon: Play, title: 'VOD', sub: 'Video on Demand' },
            { icon: BookMarked, title: 'Comprehensive', sub: 'Study Material' },
            { icon: FileText, title: 'Online', sub: 'Test Series' },
            { icon: BarChart3, title: 'Performance', sub: 'Analysis' },
            { icon: Brain, title: 'AI', sub: 'Assistant' },
            { icon: Headphones, title: 'Doubt', sub: 'Support' },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="flex flex-col items-center justify-center bg-gradient-to-b from-[#0D275C] to-[#081A40] px-3 py-4 text-center text-white">
                <Icon className="h-6 w-6 text-amber-300" />
                <p className="mt-2 text-xs font-extrabold leading-tight">{feat.title}</p>
                <p className="mt-0.5 text-[10px] text-sky-200">{feat.sub}</p>
              </div>
            );
          })}
        </section>

        {/* 3-CARD HIGHLIGHT STRIP: RIMC DEHRADUN + RMS + SAINIK SCHOOL */}
        <section aria-label="Core Defence Entrance Coaching Programs" className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <a
            href="https://rimc.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-4 rounded-2xl bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] px-5 py-4 text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full border-2 border-[#F5C542] bg-emerald-950/55 shadow-inner">
              <Award className="h-6 w-6 text-[#FFE159]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-xl font-black leading-tight text-white group-hover:text-amber-200">RIMC Dehradun</h2>
              <p className="mt-0.5 text-xs font-semibold text-emerald-100">Rashtriya Indian Military College (Class 8th Entry)</p>
            </div>
          </a>

          <a
            href="https://www.rashtriyamilitaryschools.edu.in"
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-4 rounded-2xl bg-gradient-to-r from-[#7F0D14] via-[#A3161E] to-[#B91C1C] px-5 py-4 text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full border-2 border-[#F5C542] bg-amber-950/45 shadow-inner">
              <ShieldCheck className="h-6 w-6 text-[#FFE159]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-xl font-black leading-tight text-white group-hover:text-amber-200">RMS</h2>
              <p className="mt-0.5 text-xs font-semibold text-rose-100">Rashtriya Military School (CET Class 6th &amp; 9th)</p>
            </div>
          </a>

          <a
            href="https://exams.nta.ac.in/AISSEE/"
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-4 rounded-2xl bg-gradient-to-r from-[#0A2463] via-[#133B99] to-[#1D4ED8] px-5 py-4 text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full border-2 border-[#F5C542] bg-slate-900/50 shadow-inner">
              <School className="h-6 w-6 text-[#FFE159]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-xl font-black leading-tight text-white group-hover:text-amber-200">Sainik School</h2>
              <p className="mt-0.5 text-xs font-semibold text-sky-100">AISSEE Entrance Exam Preparation</p>
            </div>
          </a>
        </section>

        {/* HORIZONTAL AUTO-SCROLLING RESULTS MARQUEE */}
        <section id="academy-results" className="scroll-mt-24 overflow-hidden rounded-2xl border-2 border-[#F5C542]/70 bg-gradient-to-r from-[#081A40] via-[#123273] to-[#081A40] p-5 text-white shadow-lg">
          <style>{`
            @keyframes academy-results-marquee {
              0% { transform: translateX(0); }
              100% { transform: translateX(-50%); }
            }
            .academy-marquee-track {
              display: flex;
              width: max-content;
              animation: academy-results-marquee 30s linear infinite;
            }
            .academy-marquee:hover .academy-marquee-track {
              animation-play-state: paused;
            }
          `}</style>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Trophy className="h-6 w-6 text-amber-300" />
              <div>
                <h2 className="font-serif text-xl font-black text-amber-300 sm:text-2xl">Our Proud Selections &amp; Results</h2>
                <p className="text-xs text-sky-100">Consistent selections in RIMC Dehradun, Rashtriya Military Schools &amp; Sainik Schools</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openFormModal('scholarship')}
              className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-[#081A40] shadow-xs transition hover:bg-amber-300"
            >
              Apply for Scholarship Test (₹{scholarshipFeeRupees})
            </button>
          </div>

          <div className="academy-marquee relative mt-4 overflow-hidden py-1">
            <div className="academy-marquee-track gap-4 pr-4">
              {[...DEFAULT_RESULTS, ...DEFAULT_RESULTS].map((r, idx) => (
                <div
                  key={`${r.roll}-${idx}`}
                  className="flex w-[270px] shrink-0 items-center gap-3.5 rounded-xl border-2 border-amber-300/60 bg-white p-3.5 text-slate-900 shadow-md"
                >
                  <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${r.tone} font-serif text-base font-black text-white ring-4 ring-amber-300`}>
                    {r.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black text-[#0B1F4D]">{r.name}</p>
                    <p className="text-[11px] font-bold text-slate-600">Roll No.: {r.roll}</p>
                    <p className="text-[11px] font-semibold text-slate-500">Batch: {r.batch}</p>
                    <span className="mt-1 inline-block rounded-full bg-rose-700 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                      {r.badge}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* DIRECTOR'S MESSAGE + LATEST NEWS SIGNATURE HORIZONTAL BANNER */}
        <section aria-label="Director Message and Latest News" className="rounded-2xl bg-[#071D49] p-3 shadow-lg">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Left (~68%): Director Portrait + Name Ribbon + Gold-Bordered Message Box */}
            <div className="flex flex-col gap-4 rounded-2xl border-2 border-[#F5C542] bg-white p-4 shadow-md md:flex-row md:items-center lg:col-span-8">
              <div className="flex shrink-0 items-center gap-0">
                <div className="relative z-10 flex h-28 w-24 shrink-0 flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-[#F5C542] bg-gradient-to-b from-[#E2E8F0] via-[#F8FAFC] to-[#CBD5E1] shadow-md">
                  <div className="absolute right-0 top-0 h-full w-2.5 bg-gradient-to-b from-[#FF9933] via-white to-[#138808] opacity-85" />
                  <div className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-[#0B1F4D] to-[#1D4ED8] font-serif text-xl font-black text-amber-300 ring-2 ring-amber-400 shadow-sm">
                    {initialsOf(directorName)}
                  </div>
                  <span className="mt-1 rounded bg-[#0B1F4D] px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wider text-amber-300">
                    {directorTitle}
                  </span>
                </div>
                <div className="-ml-3 rounded-r-2xl bg-gradient-to-r from-[#071A47] to-[#12337A] py-3 pl-5 pr-5 text-white shadow-md [clip-path:polygon(0_0,100%_0,92%_100%,0_100%)]">
                  <p className="font-serif text-base font-black leading-tight text-[#FFE159]">{directorName}</p>
                  <div className="my-1 h-px w-24 bg-[#F5C542]/70" />
                  <p className="text-xs font-extrabold leading-tight text-white">{directorTitle}</p>
                  <p className="mt-0.5 text-xs font-bold leading-tight text-sky-100">{academyName}</p>
                </div>
              </div>

              <div className="relative flex-1 rounded-2xl border-2 border-[#F5C542] bg-gradient-to-b from-[#FFFDF7] to-white px-5 pb-4 pt-6 shadow-xs">
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 -skew-x-12 rounded-md border-b-2 border-[#F5C542] bg-gradient-to-r from-[#071A47] via-[#0F2C6B] to-[#071A47] px-5 py-1 shadow-md">
                  <span className="block skew-x-12 whitespace-nowrap font-serif text-xs font-black tracking-wide text-white">
                    Director&apos;s Message
                  </span>
                </div>
                <span aria-hidden="true" className="absolute left-2.5 top-2 font-serif text-3xl font-black leading-none text-[#F5B700]">&ldquo;</span>
                <p className="pl-3 text-xs font-black text-[#0B1F4D]">Dear Students,</p>
                <p className="mt-1 pl-3 pr-3 text-xs font-semibold leading-5 text-slate-700">
                  RIMC, RMS and Sainik School are not just entrance exams, they are gateways to discipline, leadership and a glorious future. At <strong className="text-[#0B1F4D]">{academyName}</strong>, we are committed to provide quality guidance, expert mentorship and a complete online learning ecosystem to help you achieve your dream.
                </p>
                <span aria-hidden="true" className="absolute bottom-1 right-3 font-serif text-3xl font-black leading-none text-[#F5B700]">&rdquo;</span>
              </div>
            </div>

            {/* Right (~32%): Latest News Card with Purple-Magenta Header Pill */}
            <div className="overflow-hidden rounded-2xl border-2 border-[#F5C542] bg-white shadow-md lg:col-span-4">
              <div className="flex items-center">
                <div className="inline-flex items-center gap-2 rounded-br-2xl bg-gradient-to-r from-[#86198F] via-[#7E22CE] to-[#6B21A8] px-5 py-2 text-xs font-black tracking-wide text-white shadow-sm">
                  <Megaphone className="h-4 w-4 text-amber-300" />
                  <span>Latest News</span>
                </div>
              </div>
              <ul className="space-y-2.5 px-4 pb-4 pt-3">
                {tickerNotices.slice(0, 4).map((note, idx) => (
                  <li key={`${note}-${idx}`} className="flex items-start gap-2.5 text-xs font-bold leading-snug text-[#0B1F4D]">
                    <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A8A]" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* OUR COURSES + WHY CHOOSE (Balanced 2-Column Signature Section) */}
        <section id="academy-courses" className="scroll-mt-24 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Our Courses */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="flex items-center gap-2 font-serif text-xl font-black text-[#0B1F4D]">
                <GraduationCap className="h-5 w-5 text-amber-600" /> Our Courses
              </h2>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">Kids Academy</span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5">
              {[
                {
                  title: 'RMS Entrance Exam',
                  sub: 'Class 6th & 9th · All 5 Rashtriya Military Schools',
                  badge: 'RMS CET',
                  color: 'from-rose-700 to-red-900',
                  fee: `Reg. ₹${registrationFeeRupees}`,
                },
                {
                  title: 'Sainik School Entrance Exam',
                  sub: 'Class 6th & 9th · NTA AISSEE 33+ Sainik Schools',
                  badge: 'AISSEE',
                  color: 'from-blue-700 to-indigo-950',
                  fee: `Reg. ₹${registrationFeeRupees}`,
                },
                {
                  title: 'RIMC Dehradun Preparation',
                  sub: 'Class 8th Entry · Written + Descriptive + Viva Voce',
                  badge: 'RIMC',
                  color: 'from-emerald-700 to-teal-950',
                  fee: 'Special Batch',
                },
              ].map((course) => (
                <div key={course.title} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 transition hover:border-blue-300 hover:bg-white">
                  <div className="flex items-center gap-3">
                    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${course.color} text-[11px] font-black text-amber-200 shadow-xs`}>
                      {course.badge}
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-[#0B1F4D]">{course.title}</h3>
                      <p className="text-xs text-slate-600">{course.sub}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openFormModal('registration')}
                    className="shrink-0 rounded-lg bg-[#0B1F4D] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-blue-900"
                  >
                    Apply
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Why Choose The Cadet Campus */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
            <h2 className="border-b border-slate-100 pb-3 font-serif text-lg font-black text-[#0B1F4D]">
              Why Choose {academyName}?
            </h2>
            <ul className="mt-4 space-y-2.5">
              {WHY_CHOOSE_POINTS.map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-xs font-semibold leading-5 text-slate-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 7 ACADEMIC PILLARS STRIP */}
        <section className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-4 lg:grid-cols-7">
          {[
            { icon: BookOpen, label: 'Detailed Syllabus', color: 'text-orange-600 bg-orange-50' },
            { icon: Users, label: 'Expert Faculty', color: 'text-rose-600 bg-rose-50' },
            { icon: MonitorPlay, label: 'Chapter-wise Classes', color: 'text-red-600 bg-red-50' },
            { icon: Target, label: 'Practice MCQs', color: 'text-blue-700 bg-blue-50' },
            { icon: FileText, label: 'Mock Tests & Analysis', color: 'text-indigo-700 bg-indigo-50' },
            { icon: Layers, label: 'Previous Year Papers', color: 'text-amber-700 bg-amber-50' },
            { icon: Trophy, label: 'Selection Strategy', color: 'text-emerald-700 bg-emerald-50' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="flex flex-col items-center rounded-xl border border-slate-100 p-3 text-center">
                <span className={`grid h-10 w-10 place-items-center rounded-xl ${item.color}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="mt-2 text-xs font-extrabold text-[#0B1F4D]">{item.label}</span>
              </div>
            );
          })}
        </section>

        {/* 10. ADMISSIONS, REGISTRATION, SCHOLARSHIP & JOB FORMS HUB (ALL OPEN ON THIS WEBSITE + PAYMENT % ACTIVE) */}
        <section id="academy-forms" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-emerald-800 ring-1 ring-emerald-200">
                <Percent className="h-3.5 w-3.5" /> Payment % Active ({PAYMENT_GATEWAY_PERCENT}% Gateway &amp; Portal Fee)
              </span>
              <h2 className="mt-2 font-serif text-2xl font-black text-[#0B1F4D]">
                Online Forms &amp; Career Portal — Opens Directly on This Website
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Registration Form (₹{registrationFeeRupees}), Admission Form (Fee adjustable by Academy), Scholarship Form (₹{scholarshipFeeRupees}) aur Academy Job Form sab isi page par open hote hain.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openLoginView('staff')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-[#0B1F4D] hover:bg-slate-100"
            >
              <CreditCard className="h-3.5 w-3.5 text-blue-700" /> Staff: Adjust Admission Fee
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {/* Form 1: Registration Form Rs. 500 */}
            <article className="flex flex-col justify-between rounded-2xl border border-blue-200 bg-gradient-to-b from-blue-50/60 to-white p-5">
              <div>
                <span className="inline-block rounded-lg bg-blue-700 px-2.5 py-1 text-[10px] font-extrabold uppercase text-white">
                  Fixed Fee · ₹{registrationFeeRupees}
                </span>
                <h3 className="mt-3 font-serif text-lg font-black text-[#0B1F4D]">Registration Form</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-600">
                  RMS, Sainik School &amp; RIMC Dehradun batch registration + student profile &amp; orientation slot.
                </p>
                <div className="mt-3 rounded-lg bg-white p-2.5 text-[11px] text-slate-700 ring-1 ring-slate-200">
                  <div className="flex justify-between"><span>Base Fee:</span><strong>₹{registrationFeeRupees}</strong></div>
                  <div className="flex justify-between text-emerald-700"><span>Payment % ({PAYMENT_GATEWAY_PERCENT}%):</span><strong>+₹{calcPaymentBreakdown(registrationFeeRupees).gatewayFee}</strong></div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openFormModal('registration')}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-blue-800"
              >
                Open Registration Form <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </article>

            {/* Form 2: Admission Form (Fee Adjusted by Academy) */}
            <article className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-gradient-to-b from-emerald-50/60 to-white p-5">
              <div>
                <span className="inline-block rounded-lg bg-emerald-700 px-2.5 py-1 text-[10px] font-extrabold uppercase text-white">
                  Fee Adjusted by Academy
                </span>
                <h3 className="mt-3 font-serif text-lg font-black text-[#0B1F4D]">Admission Form</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-600">
                  Full Course Admission for Class 6th &amp; 9th Online Live Batches, Study Material &amp; App Access.
                </p>
                <div className="mt-3 rounded-lg bg-white p-2.5 text-[11px] text-slate-700 ring-1 ring-slate-200">
                  <div className="flex justify-between"><span>Academy Fee:</span><strong>₹{admissionFeeRupees.toLocaleString('en-IN')}</strong></div>
                  <div className="flex justify-between text-emerald-700"><span>Payment % ({PAYMENT_GATEWAY_PERCENT}%):</span><strong>+₹{calcPaymentBreakdown(admissionFeeRupees).gatewayFee}</strong></div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openFormModal('admission')}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-800"
              >
                Open Admission Form <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </article>

            {/* Form 3: Scholarship Form Rs. 500 */}
            <article className="flex flex-col justify-between rounded-2xl border border-amber-300 bg-gradient-to-b from-amber-50/70 to-white p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-block rounded-lg bg-amber-600 px-2.5 py-1 text-[10px] font-extrabold uppercase text-white">
                    Fixed Fee · ₹{scholarshipFeeRupees}
                  </span>
                  {!portalControls.forms.scholarship && (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-black uppercase text-slate-600">
                      Closed
                    </span>
                  )}
                </div>
                <h3 className="mt-3 font-serif text-lg font-black text-[#0B1F4D]">Scholarship Form</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-600">
                  All-India Cadet Talent Scholarship Exam — win up to 100% fee waiver on RMS / Sainik / RIMC batches.
                </p>
                <div className="mt-3 rounded-lg bg-white p-2.5 text-[11px] text-slate-700 ring-1 ring-slate-200">
                  <div className="flex justify-between"><span>Scholarship Fee:</span><strong>₹{scholarshipFeeRupees}</strong></div>
                  <div className="flex justify-between text-emerald-700"><span>Payment % ({PAYMENT_GATEWAY_PERCENT}%):</span><strong>+₹{calcPaymentBreakdown(scholarshipFeeRupees).gatewayFee}</strong></div>
                </div>
                {!portalControls.forms.scholarship && (
                  <p className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                    {portalControls.closedNotice}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={!portalControls.forms.scholarship}
                onClick={() => openFormModal('scholarship')}
                className={`mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold ${
                  portalControls.forms.scholarship
                    ? 'bg-amber-600 text-white hover:bg-amber-700'
                    : 'cursor-not-allowed bg-slate-200 text-slate-500'
                }`}
              >
                {portalControls.forms.scholarship ? (
                  <>Open Scholarship Form <ArrowRight className="h-3.5 w-3.5" /></>
                ) : (
                  'Applications Closed'
                )}
              </button>
            </article>

            {/* Form 4: Job / Recruitment Form */}
            <article className="flex flex-col justify-between rounded-2xl border border-rose-200 bg-gradient-to-b from-rose-50/60 to-white p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-block rounded-lg bg-rose-700 px-2.5 py-1 text-[10px] font-extrabold uppercase text-white">
                    {portalControls.forms.job ? 'Academy Careers · Open' : 'Academy Careers · Closed'}
                  </span>
                  {!portalControls.forms.job && (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-black uppercase text-slate-600">
                      Closed
                    </span>
                  )}
                </div>
                <h3 className="mt-3 font-serif text-lg font-black text-[#0B1F4D]">Job / Faculty Form</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-600">
                  Apply for Online Maths/English/GK Faculty, Doubt Mentor, Counsellor &amp; Academic Coordinator roles.
                </p>
                <div className="mt-3 rounded-lg bg-white p-2.5 text-[11px] text-slate-700 ring-1 ring-slate-200">
                  <div className="flex justify-between"><span>Application Fee:</span><strong className="text-emerald-700">Free (₹0)</strong></div>
                  <div className="flex justify-between text-slate-500"><span>Interview Mode:</span><strong>Live Meet</strong></div>
                </div>
                {!portalControls.forms.job && (
                  <p className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                    {portalControls.closedNotice}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={!portalControls.forms.job}
                onClick={() => openFormModal('job')}
                className={`mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold ${
                  portalControls.forms.job
                    ? 'bg-rose-700 text-white hover:bg-rose-800'
                    : 'cursor-not-allowed bg-slate-200 text-slate-500'
                }`}
              >
                {portalControls.forms.job ? (
                  <>Open Job Form <Briefcase className="h-3.5 w-3.5" /></>
                ) : (
                  'Applications Closed'
                )}
              </button>
            </article>
          </div>
        </section>

        {/* 11. PURCHASE NOTES & BOOKS SELLING GALLERY */}
        <section id="academy-notes" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-extrabold text-indigo-800">
                <ShoppingBag className="h-3.5 w-3.5" /> Academy E-Store · PDF Notes &amp; Books Gallery
              </span>
              <h2 className="mt-2 font-serif text-2xl font-black text-[#0B1F4D]">
                Purchase Notes, Books &amp; Test Series
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {academyName} ke curated online PDF notes, printed workbooks aur 10-year solved papers seedhe yahan se purchase karein.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([
                ['all', 'All Items'],
                ['pdf', 'Online PDF Notes'],
                ['book', 'Printed Books'],
                ['test', 'Test Series & PYQs'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setNoteFilter(key)}
                  className={noteFilter === key
                    ? 'rounded-lg bg-[#0B1F4D] px-3.5 py-1.5 text-xs font-extrabold text-white'
                    : 'rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100'}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredNotes.map((item) => (
              <article key={item.id} className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs transition hover:border-blue-300 hover:shadow-md">
                <div>
                  <div className={`bg-gradient-to-br ${item.accent} p-4 text-white`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-200">
                        {item.targetExam}
                      </span>
                      <span className="rounded-md bg-black/25 px-2 py-0.5 text-[10px] font-bold">
                        {item.formatLabel}
                      </span>
                    </div>
                    <h3 className="mt-3 font-serif text-base font-black leading-snug">{item.title}</h3>
                    <p className="mt-1 text-[11px] text-white/80">{item.pagesOrTests}</p>
                  </div>
                  <ul className="space-y-1.5 p-4 text-xs text-slate-700">
                    {item.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-3">
                  <div>
                    <span className="text-lg font-black text-[#0B1F4D]">₹{item.priceRupees}</span>
                    <span className="ml-1.5 text-xs text-slate-400 line-through">₹{item.mrpRupees}</span>
                    <p className="text-[10px] font-semibold text-emerald-700">+{PAYMENT_GATEWAY_PERCENT}% payment fee</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openBuyNoteModal(item)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-blue-900"
                  >
                    <ShoppingBag className="h-3.5 w-3.5 text-amber-300" /> Buy Now
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* 12. 4-CARD ACADEMIC MATRIX: Eligibility | Exam Pattern | Study Support | Admission Process */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Eligibility */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3">
            <h2 className="flex items-center gap-2 border-b border-slate-100 pb-2.5 font-serif text-base font-black text-[#0B1F4D]">
              <UserCheck className="h-4 w-4 text-emerald-600" /> Eligibility
            </h2>
            <ul className="mt-3.5 space-y-3 text-xs text-slate-700">
              <li className="rounded-xl bg-amber-50/70 p-3 ring-1 ring-amber-200">
                <p className="font-black text-[#0B1F4D]">Class 6th Entry</p>
                <p className="mt-0.5 font-semibold text-slate-700">Age: 10 – 12 years*</p>
                <p className="text-[11px] text-slate-500">RMS CET &amp; AISSEE Sainik School</p>
              </li>
              <li className="rounded-xl bg-blue-50/70 p-3 ring-1 ring-blue-200">
                <p className="font-black text-[#0B1F4D]">Class 9th Entry</p>
                <p className="mt-0.5 font-semibold text-slate-700">Age: 13 – 15 years*</p>
                <p className="text-[11px] text-slate-500">Passed / Studying in Class 8th</p>
              </li>
              <li className="rounded-xl bg-emerald-50/70 p-3 ring-1 ring-emerald-200">
                <p className="font-black text-[#0B1F4D]">RIMC Dehradun</p>
                <p className="mt-0.5 font-semibold text-slate-700">Age: 11.5 – 13 years*</p>
                <p className="text-[11px] text-slate-500">Boys &amp; Girls (Class 7th/Passed)</p>
              </li>
            </ul>
            <p className="mt-2.5 text-[10px] text-slate-500">*As per official RMS / NTA AISSEE / RIMC notification.</p>
          </div>

          {/* Examination Pattern Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
            <h2 className="flex items-center gap-2 border-b border-slate-100 pb-2.5 font-serif text-base font-black text-[#0B1F4D]">
              <FileText className="h-4 w-4 text-blue-700" /> Examination Pattern (Overview)
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#0B1F4D] text-white">
                    <th className="rounded-tl-lg px-2.5 py-2 font-bold">Exam</th>
                    <th className="px-2.5 py-2 font-bold">Subjects</th>
                    <th className="rounded-tr-lg px-2.5 py-2 text-right font-bold">Marks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {EXAM_PATTERN_ROWS.map((row) => (
                    <tr key={row.exam} className="hover:bg-slate-50">
                      <td className="px-2.5 py-2 font-extrabold text-[#0B1F4D]">{row.exam}</td>
                      <td className="px-2.5 py-2 text-[11px] text-slate-600">{row.subjects}</td>
                      <td className="px-2.5 py-2 text-right font-black text-blue-800">{row.marks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Study Support */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3">
            <h2 className="flex items-center gap-2 border-b border-slate-100 pb-2.5 font-serif text-base font-black text-[#0B1F4D]">
              <Sparkles className="h-4 w-4 text-amber-600" /> Study Support
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {[
                ['Live Interactive Classes', MonitorPlay],
                ['VOD Revision', Play],
                ['E-Notes & PDFs', BookOpen],
                ['Topic-wise MCQs', Target],
                ['Online Test Series', FileText],
                ['Performance Report', BarChart3],
              ].map(([label, IconComp]) => {
                const Icon = IconComp as React.FC<{ className?: string }>;
                return (
                  <div key={label as string} className="flex flex-col items-center rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-center">
                    <Icon className="h-5 w-5 text-[#0B1F4D]" />
                    <span className="mt-1.5 text-[11px] font-bold leading-tight text-slate-800">{label as string}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4-Step Admission Process */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
            <h2 className="flex items-center gap-2 border-b border-slate-100 pb-2.5 font-serif text-base font-black text-[#0B1F4D]">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Admission
            </h2>
            <ol className="mt-3.5 space-y-2.5 text-xs">
              {[
                'Online Registration (₹500)',
                'Choose Course (RMS / Sainik / RIMC)',
                'Fee Submission Online',
                'Start Live Classes & App Access',
              ].map((step, i) => (
                <li key={step} className="flex items-start gap-2">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-amber-500 text-[10px] font-black text-white">
                    {i + 1}
                  </span>
                  <span className="font-bold leading-snug text-slate-700">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 13. LIVE EXAMS / NOTICES PUBLISHED BY ACADEMY (Dynamic from DB if any) */}
        {(data.examinations.length > 0 || data.notices.length > 0) && (
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {data.examinations.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="font-serif text-lg font-black text-[#0B1F4D]">Published Academy Examinations</h2>
                <ul className="mt-3 space-y-2.5">
                  {data.examinations.map((ex) => (
                    <li key={ex.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                      <div>
                        <p className="text-xs font-extrabold text-[#0B1F4D]">{ex.title}</p>
                        <p className="text-[11px] text-slate-500">{ex.code} · Exam Date: {dateText(ex.examDate)} · Fee: ₹{ex.feeRupees}</p>
                      </div>
                      <button type="button" onClick={() => openFormModal('registration')} className="rounded-lg bg-[#0B1F4D] px-3 py-1.5 text-[11px] font-bold text-white">
                        Apply
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {data.notices.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="font-serif text-lg font-black text-[#0B1F4D]">Official Academy Notice Board</h2>
                <ul className="mt-3 divide-y divide-slate-100">
                  {data.notices.map((n) => (
                    <li key={n.id} className="py-2.5 first:pt-0 last:pb-0">
                      <p className="text-xs font-extrabold text-[#0B1F4D]">{n.title}</p>
                      {n.body && <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* 14. OUR EXPERT FACULTY TEAM */}
        <section id="academy-faculty" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-serif text-2xl font-black text-[#0B1F4D]">Our Expert Faculty Team</h2>
              <p className="text-xs text-slate-600">Dedicated subject specialists for RMS, Sainik School &amp; RIMC Dehradun</p>
            </div>
            <button type="button" onClick={() => openFormModal('job')} className="text-xs font-extrabold text-rose-700 hover:underline">
              Join Our Faculty Team →
            </button>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {DEFAULT_FACULTY.map((f) => (
              <div key={f.name} className="flex flex-col items-center rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 text-center">
                <div className={`grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br ${f.color} font-serif text-lg font-black text-amber-200 shadow-sm ring-2 ring-amber-300`}>
                  {f.initials}
                </div>
                <span className="mt-3 rounded-full bg-[#0B1F4D] px-2.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                  {f.role}
                </span>
                <p className="mt-2 text-xs font-black text-[#0B1F4D]">{f.name}</p>
                <p className="mt-0.5 text-[10px] text-slate-500">{f.exp}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 15. ACADEMY PHOTO GALLERY (Shows Uploaded Photos when Registered Academy Uploads Them!) */}
        {data.media.gallery.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="flex items-center gap-2 font-serif text-xl font-black text-[#0B1F4D]">
              <ImageIcon className="h-5 w-5 text-blue-700" /> Academy Campus &amp; Classroom Gallery
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {data.media.gallery.map((id, idx) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                >
                  <img src={mediaUrl(id)} alt={`${academyName} photo ${idx + 1}`} className="aspect-[4/3] w-full object-cover transition hover:scale-105" />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 16. STATS COUNTER BAR (Dark Navy — Matching Poster) */}
        <section className="grid grid-cols-2 gap-4 rounded-2xl bg-gradient-to-r from-[#071638] via-[#0F2A63] to-[#071638] p-6 text-white shadow-lg sm:grid-cols-3 lg:grid-cols-6">
          {[
            { value: '5000+', label: 'Students Trained' },
            { value: '1000+', label: 'Selections (RMS & Sainik)' },
            { value: '1000+', label: 'Live Classes' },
            { value: '5000+', label: 'Practice Questions' },
            { value: '24×7', label: 'Doubt Support' },
            { value: 'AI', label: 'Learning Assistant' },
          ].map((stat) => (
            <div key={stat.label} className="text-center">
              <p className="font-serif text-2xl font-black text-amber-300">{stat.value}</p>
              <p className="mt-1 text-[11px] font-bold text-sky-100">{stat.label}</p>
            </div>
          ))}
        </section>

        {/* 17. ABOUT & CONTACT SECTION */}
        <section id="academy-contact" className="scroll-mt-24 grid grid-cols-1 gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="flex items-center gap-2 font-serif text-xl font-black text-[#0B1F4D]">
              <Building2 className="h-5 w-5 text-blue-700" /> About {academyName}
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-700">{aboutText}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => setActiveModal({ kind: 'prospectus' })} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 px-4 py-2 text-xs font-extrabold text-amber-950 hover:bg-amber-200">
                <BookOpen className="h-3.5 w-3.5" /> View Our Prospectus
              </button>
              <button type="button" onClick={() => setActiveModal({ kind: 'live_study_room' })} className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700">
                <Radio className="h-3.5 w-3.5" /> Open Live Study Room
              </button>
              <button type="button" onClick={openLiveEclassModal} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-4 py-2 text-xs font-extrabold text-amber-300 hover:bg-blue-950">
                <Video className="h-3.5 w-3.5" /> Live E-Class Enroll
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 lg:col-span-5">
            <h3 className="font-serif text-base font-black text-[#0B1F4D]">Contact &amp; Campus Helpdesk</h3>
            <ul className="mt-3 space-y-2.5 text-xs text-slate-700">
              <li className="flex items-start gap-2.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" /> <span>{address}</span></li>
              <li className="flex items-center gap-2.5"><Phone className="h-4 w-4 shrink-0 text-blue-700" /> <a href={`tel:${contactPhone.replace(/[\s-]/g, '')}`} className="font-bold text-[#0B1F4D] hover:underline">{contactPhone}</a></li>
              <li className="flex items-center gap-2.5"><Mail className="h-4 w-4 shrink-0 text-blue-700" /> <a href={`mailto:${contactEmail}`} className="font-bold text-[#0B1F4D] hover:underline">{contactEmail}</a></li>
              <li className="flex items-center gap-2.5"><Globe className="h-4 w-4 shrink-0 text-blue-700" /> <span className="font-bold text-[#0B1F4D]">{websiteLabel}</span></li>
            </ul>
          </div>
        </section>
      </main>
        </>
      )}

      {/* 18. FOOTER */}
      <footer className="bg-[#061333] px-4 py-8 text-xs text-slate-300">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 lg:flex-row">
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <img src={logoUrl} alt={`${academyName} logo`} className="h-10 w-10 rounded-full bg-white object-contain p-0.5" />
            ) : (
              <span className="grid h-10 w-10 place-items-center rounded-full border border-amber-400 bg-[#0B1F4D] font-serif text-xs font-black text-amber-300">
                {initialsOf(academyName)}
              </span>
            )}
            <div>
              <p className="font-serif text-sm font-black text-white">{academyName}</p>
              <p className="text-[11px] text-slate-400">Kids Academy · RMS, Sainik School &amp; RIMC Dehradun Coaching · © {new Date().getFullYear()}</p>
            </div>
          </div>

          {!brandingRemoved && (
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-white">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>Powered by <strong>{companyName}</strong></span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
            <a href={studentLoginHref} className="hover:text-amber-300">Student Login</a>
            <span>·</span>
            <button type="button" onClick={() => openLoginView('parent')} className="hover:text-amber-300">Parent Login</button>
            <span>·</span>
            <button type="button" onClick={() => openLoginView('staff')} className="hover:text-amber-300">Staff Login</button>
            <span>·</span>
            <button type="button" onClick={openLiveEclassModal} className="hover:text-amber-300">Live E-Class</button>
            <span>·</span>
            <button type="button" onClick={() => setActiveModal({ kind: 'prospectus' })} className="hover:text-amber-300">Prospectus</button>
          </div>
        </div>
      </footer>

      {/* ==================== INTERACTIVE MODALS ==================== */}

      {/* MODAL A: WEB-ONLY LIVE STUDY ROOM (NO RECORDING + WHITEBOARD + POLL + DOUBTS + NOTES) */}
      {activeModal?.kind === 'live_study_room' && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-xs">
          <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0A1628] text-white shadow-2xl">
            {/* Top Security & Anti-Record Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#061020] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-[11px] font-black uppercase">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-yellow-300" /> Live Study Room (Web)
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-3 py-1 text-[11px] font-extrabold text-amber-300 ring-1 ring-amber-400/40">
                  <ShieldAlert className="h-3.5 w-3.5" /> Recording Disabled · Live Teaching Only (No Class Recording)
                </span>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body: Interactive Chalkboard Left + Live Tools Right */}
            <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
              <div className="flex flex-col border-b border-slate-800 p-4 lg:col-span-8 lg:border-b-0 lg:border-r">
                {/* Whiteboard Toolbar */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-300"><PenTool className="mr-1 inline h-3.5 w-3.5 text-amber-300" />Live Board:</span>
                    {['#FACC15', '#FFFFFF', '#38BDF8', '#4ADE80', '#FB7185'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => { setEraserMode(false); setPenColor(c); }}
                        style={{ backgroundColor: c }}
                        className={`h-5 w-5 rounded-full ring-2 ${!eraserMode && penColor === c ? 'ring-white scale-110' : 'ring-transparent'}`}
                        aria-label={`Color ${c}`}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => setEraserMode((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold ${eraserMode ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-200'}`}
                    >
                      <Eraser className="h-3 w-3" /> Eraser
                    </button>
                    <select
                      value={penSize}
                      onChange={(e) => setPenSize(Number(e.target.value))}
                      className="rounded-md bg-slate-800 px-2 py-1 text-[11px] text-white"
                    >
                      <option value={2}>Fine</option>
                      <option value={4}>Medium</option>
                      <option value={7}>Bold</option>
                    </select>
                  </div>
                  <button type="button" onClick={clearBoard} className="rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-rose-300 hover:bg-slate-700">
                    Clear Board
                  </button>
                </div>

                {/* Live Interactive Canvas */}
                <div className="relative overflow-hidden rounded-xl border-2 border-emerald-800/70 bg-[#0F2A1D]">
                  <canvas
                    ref={canvasRef}
                    width={820}
                    height={390}
                    onPointerDown={startDraw}
                    onPointerMove={moveDraw}
                    onPointerUp={endDraw}
                    onPointerLeave={endDraw}
                    className="h-[310px] w-full cursor-crosshair touch-none sm:h-[360px]"
                  />
                  <div className="pointer-events-none absolute bottom-2 right-3 rounded bg-black/50 px-2 py-0.5 text-[10px] font-bold text-amber-300/90">
                    {academyName} · LIVE ONLY · NO RECORDING
                  </div>
                </div>

                {/* Bottom Controls Bar */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => setMicOn((v) => !v)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${micOn ? 'bg-slate-800 text-white' : 'bg-rose-700 text-white'}`}>
                      {micOn ? <Mic className="h-3.5 w-3.5 text-emerald-400" /> : <MicOff className="h-3.5 w-3.5" />} {micOn ? 'Mic On' : 'Muted'}
                    </button>
                    <button type="button" onClick={() => setCamOn((v) => !v)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${camOn ? 'bg-slate-800 text-white' : 'bg-rose-700 text-white'}`}>
                      {camOn ? <Video className="h-3.5 w-3.5 text-emerald-400" /> : <VideoOff className="h-3.5 w-3.5" />} {camOn ? 'Cam On' : 'Cam Off'}
                    </button>
                    <button type="button" onClick={() => setHandRaised((v) => !v)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${handRaised ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-white'}`}>
                      <Hand className="h-3.5 w-3.5" /> {handRaised ? 'Hand Raised' : 'Raise Hand'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
                    <Lock className="h-3.5 w-3.5 text-amber-400" />
                    <span>48 Cadets Online · Recording Locked OFF</span>
                  </div>
                </div>
              </div>

              {/* Right Sidebar: Live Doubt Queue | Live Quiz Poll | Chapter Notes */}
              <div className="flex flex-col bg-[#0D1C33] p-4 lg:col-span-4">
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-900 p-1 text-[11px] font-bold">
                  {([
                    ['doubts', 'Doubts'],
                    ['poll', 'Live Poll'],
                    ['notes', 'Class Notes'],
                  ] as const).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setStudyTab(k)}
                      className={`rounded-lg py-1.5 ${studyTab === k ? 'bg-blue-700 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {studyTab === 'doubts' && (
                  <div className="mt-3 flex flex-1 flex-col justify-between gap-3">
                    <ul className="space-y-2.5 overflow-y-auto pr-1 text-xs">
                      {doubts.map((d) => (
                        <li key={d.id} className="rounded-xl border border-slate-700/80 bg-slate-900/80 p-3">
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-amber-300">{d.student}</span>
                            <button
                              type="button"
                              onClick={() => setDoubts((prev) => prev.map((x) => (x.id === d.id ? { ...x, resolved: !x.resolved } : x)))}
                              className={`text-[10px] font-bold ${d.resolved ? 'text-emerald-400' : 'text-sky-400'}`}
                            >
                              {d.resolved ? '✓ Resolved' : 'Mark Solved'}
                            </button>
                          </div>
                          <p className="mt-1 text-slate-200">{d.text}</p>
                        </li>
                      ))}
                    </ul>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!doubtInput.trim()) return;
                        setDoubts((prev) => [...prev, { id: `d-${Date.now()}`, student: 'You (Live)', text: doubtInput.trim() }]);
                        setDoubtInput('');
                      }}
                      className="flex gap-2"
                    >
                      <input
                        value={doubtInput}
                        onChange={(e) => setDoubtInput(e.target.value)}
                        placeholder="Ask a live doubt..."
                        className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                      />
                      <button type="submit" className="rounded-lg bg-amber-400 px-3 py-2 text-xs font-black text-slate-950">Send</button>
                    </form>
                  </div>
                )}

                {studyTab === 'poll' && (
                  <div className="mt-3 space-y-3 text-xs">
                    <p className="font-bold text-amber-300">Live Speed Quiz (RMS Class 6th):</p>
                    <p className="text-slate-100">A train 180m long crosses a pole in 9 seconds. What is its speed in km/h?</p>
                    {(['A', 'B', 'C', 'D'] as const).map((opt, idx) => {
                      const labels = ['60 km/h', '72 km/h', '54 km/h', '80 km/h'];
                      const total = Object.values(pollCounts).reduce((a, b) => a + b, 0);
                      const pct = Math.round((pollCounts[opt] / Math.max(1, total)) * 100);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            if (!pollChoice) {
                              setPollChoice(opt);
                              setPollCounts((prev) => ({ ...prev, [opt]: prev[opt] + 1 }));
                            }
                          }}
                          className={`block w-full rounded-xl border p-2.5 text-left ${pollChoice === opt ? 'border-amber-400 bg-blue-900/60' : 'border-slate-700 bg-slate-900/70'}`}
                        >
                          <div className="flex justify-between font-bold">
                            <span>{opt}. {labels[idx]}</span>
                            {pollChoice && <span className="text-amber-300">{pct}%</span>}
                          </div>
                        </button>
                      );
                    })}
                    {pollChoice && (
                      <p className="rounded-lg bg-emerald-500/20 p-2 text-[11px] font-bold text-emerald-300">
                        Correct Answer: B (72 km/h) — Speed = 180/9 = 20 m/s × 18/5 = 72 km/h.
                      </p>
                    )}
                  </div>
                )}

                {studyTab === 'notes' && (
                  <div className="mt-3 space-y-2.5 text-xs text-slate-200">
                    <div className="rounded-xl bg-slate-900 p-3">
                      <p className="font-extrabold text-amber-300">Today&apos;s Chapter Formulas</p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px]">
                        <li>Distance = Speed × Time</li>
                        <li>Average Speed (equal dist.) = 2xy / (x + y)</li>
                        <li>Relative Speed (opposite) = S₁ + S₂</li>
                      </ul>
                    </div>
                    <p className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-[11px] text-amber-200">
                      Reminder: Live Study Room classes are strictly unrecorded to encourage 100% live discipline &amp; attendance.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL B: LIVE MEET */}
      {activeModal?.kind === 'live_meet' && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs" onClick={() => setActiveModal(null)}>
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="flex items-center gap-2 font-serif text-lg font-black text-[#0B1F4D]">
                <Video className="h-5 w-5 text-emerald-600" /> {academyName} Live Meet
              </h3>
              <button type="button" onClick={() => setActiveModal(null)} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-600">
              Parent-Teacher Meeting, Admission Counselling, Faculty Interviews aur Live Orientation ke liye Academy Live Meet join karein.
            </p>
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Meeting Room Code
                <input
                  value={meetRoomCode}
                  onChange={(e) => setMeetRoomCode(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-[#0B1F4D]"
                />
              </label>
              {meetJoined ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                  <p className="font-black">✓ Connected to {meetRoomCode}</p>
                  <p className="mt-1">Audio &amp; HD Video lobby ready. Academy counsellor/host will admit you shortly.</p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setMeetJoined(true)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700"
                >
                  <Video className="h-4 w-4" /> Join Academy Live Meet Now
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL C: OUR PROSPECTUS (PRINTABLE BROCHURE) */}
      {activeModal?.kind === 'prospectus' && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs" onClick={() => setActiveModal(null)}>
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-amber-300 bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-900">Official Academy Prospectus 2026–27</span>
                <h3 className="mt-1 font-serif text-2xl font-black text-[#0B1F4D]">{academyName}</h3>
                <p className="text-xs font-semibold text-slate-600">Kids Academy · RMS, Sainik School (AISSEE) &amp; RIMC Dehradun</p>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>

            <div className="mt-4 space-y-4 text-xs leading-6 text-slate-700">
              <p>{aboutText}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-blue-50 p-3"><p className="font-black text-[#0B1F4D]">Registration Fee</p><p className="text-lg font-black text-blue-800">₹{registrationFeeRupees}</p></div>
                <div className="rounded-xl bg-emerald-50 p-3"><p className="font-black text-[#0B1F4D]">Admission Fee</p><p className="text-lg font-black text-emerald-800">₹{admissionFeeRupees.toLocaleString('en-IN')}</p></div>
                <div className="rounded-xl bg-amber-50 p-3"><p className="font-black text-[#0B1F4D]">Scholarship Exam</p><p className="text-lg font-black text-amber-800">₹{scholarshipFeeRupees}</p></div>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="font-black text-[#0B1F4D]">Key Facilities &amp; Student Ecosystem</p>
                <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  <li>• Daily Live Classes + Web Live Study Room (No Recording)</li>
                  <li>• Dedicated Student &amp; Parents Mobile Apps</li>
                  <li>• Online PDF Notes, Printed Workbooks &amp; PYQs</li>
                  <li>• All-India OMR &amp; Online CBT Test Series</li>
                </ul>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-[#0B1F4D] hover:bg-slate-50">
                <Printer className="h-3.5 w-3.5" /> Print / Save Prospectus PDF
              </button>
              <button type="button" onClick={() => openFormModal('admission')} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-900">
                Proceed to Admission <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}



      {/* MODAL D: IN-SITE LIVE E-CLASS ENROLLMENT */}
      {activeModal?.kind === 'live_eclass' && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs" onClick={() => setActiveModal(null)}>
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border-2 border-[#F5C542] bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-blue-800">
                  <Video className="h-3.5 w-3.5" /> In-Site Live E-Class
                </span>
                <h3 className="mt-1.5 font-serif text-xl font-black text-[#0B1F4D]">
                  {(liveEclassEntry || defaultEclassEntry).batchTitle}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Enroll directly on {academyName}&apos;s website with Monthly or One-Time Yearly plan.
                </p>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            {liveEclassLoading ? (
              <div className="py-10 text-center text-xs font-bold text-[#0B1F4D]">
                Loading Live E-Class fee plans...
              </div>
            ) : eclassResult ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
                  <div className="flex items-center gap-2 text-sm font-black text-emerald-800">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" /> Live E-Class Enrollment Confirmed
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-emerald-700">Student</dt>
                      <dd className="font-bold">{eclassResult.studentName}</dd>
                    </div>
                    <div>
                      <dt className="text-emerald-700">Plan</dt>
                      <dd className="font-bold capitalize">{eclassResult.plan}</dd>
                    </div>
                    <div>
                      <dt className="text-emerald-700">Fee Amount</dt>
                      <dd className="font-bold">₹{eclassResult.amountInr.toLocaleString('en-IN')}</dd>
                    </div>
                    {eclassResult.enrollmentId && (
                      <div>
                        <dt className="text-emerald-700">Enrollment ID</dt>
                        <dd className="font-bold">{eclassResult.enrollmentId}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {eclassResult.whatsappReceiptUrl && (
                    <a
                      href={eclassResult.whatsappReceiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] px-4 py-2.5 text-xs font-black text-white shadow-xs transition"
                    >
                      <MessageCircle className="h-4 w-4" /> WhatsApp Receipt
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="rounded-xl bg-[#0B1F4D] hover:bg-blue-950 px-4 py-2.5 text-xs font-bold text-white"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={submitLiveEclass} className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  {([
                    ['monthly', 'Monthly Plan', (liveEclassEntry || defaultEclassEntry).monthlyFeeInr, 'per month'],
                    ['yearly', 'One-Time Yearly', (liveEclassEntry || defaultEclassEntry).yearlyFeeInr, 'full academic year'],
                  ] as const).map(([planKey, label, fee, sub]) => (
                    <button
                      key={planKey}
                      type="button"
                      onClick={() => setEclassPlan(planKey)}
                      className={`rounded-xl border-2 p-3.5 text-left transition ${
                        eclassPlan === planKey
                          ? 'border-[#0B1F4D] bg-amber-50/70'
                          : 'border-slate-200 bg-white hover:border-amber-300'
                      }`}
                    >
                      <p className="text-[11px] font-black uppercase tracking-wider text-blue-800">{label}</p>
                      <p className="mt-1 font-serif text-xl font-black text-[#0B1F4D]">
                        ₹{fee.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-slate-500">{sub}</p>
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  <label className="block text-xs font-bold text-[#0B1F4D]">
                    Student Full Name
                    <input
                      type="text"
                      required
                      value={eclassName}
                      onChange={(e) => setEclassName(e.target.value)}
                      placeholder="Enter cadet / student name"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B1F4D] focus:outline-none"
                    />
                  </label>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-bold text-[#0B1F4D]">
                      Roll No. / OTR ID
                      <input
                        type="text"
                        required
                        value={eclassRollNo}
                        onChange={(e) => setEclassRollNo(e.target.value)}
                        placeholder="e.g. CAD-2026-01"
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B1F4D] focus:outline-none"
                      />
                    </label>
                    <label className="block text-xs font-bold text-[#0B1F4D]">
                      Mobile Number
                      <input
                        type="tel"
                        required
                        value={eclassMobile}
                        onChange={(e) => setEclassMobile(e.target.value)}
                        placeholder="10-digit mobile"
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B1F4D] focus:outline-none"
                      />
                    </label>
                  </div>
                </div>

                {eclassError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                    {eclassError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={eclassSubmitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B1F4D] hover:bg-blue-950 disabled:opacity-60 px-5 py-3 text-sm font-black text-amber-300 shadow-md transition"
                >
                  {eclassSubmitting ? 'Enrolling...' : 'Confirm Live E-Class Enrollment'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Closed Form Notice Banner Toast */}
      {closedFormNotice && (
        <div role="alert" className="fixed bottom-5 left-4 z-50 max-w-sm rounded-2xl border-2 border-amber-400 bg-[#061333] px-4 py-3 text-xs text-white shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold leading-relaxed text-amber-100">{closedFormNotice}</p>
            <button
              type="button"
              onClick={() => setClosedFormNotice(null)}
              aria-label="Dismiss notice"
              className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Fixed Bottom-Right Scroll Up / Scroll Down Buttons */}
      <div className="fixed bottom-5 right-4 z-40 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll to top"
          title="Scroll to top"
          className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#F5C542] bg-[#061333] text-amber-300 shadow-lg transition hover:scale-105 hover:bg-[#0D275C]"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })}
          aria-label="Scroll to bottom"
          title="Scroll to bottom"
          className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#F5C542] bg-[#8C1119] text-white shadow-lg transition hover:scale-105 hover:bg-[#A61721]"
        >
          <ArrowDown className="h-4 w-4" />
        </button>
      </div>

      {/* Gallery Lightbox */}
      {lightboxIndex !== null && data.media.gallery[lightboxIndex] && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4" onClick={() => setLightboxIndex(null)}>
          <button type="button" onClick={() => setLightboxIndex(null)} className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white"><X className="h-5 w-5" /></button>
          {data.media.gallery.length > 1 && (
            <>
              <button type="button" onClick={(e) => { e.stopPropagation(); setLightboxIndex((lightboxIndex - 1 + data.media.gallery.length) % data.media.gallery.length); }} className="absolute left-4 rounded-full bg-white/15 p-2 text-white"><ChevronLeft className="h-6 w-6" /></button>
              <button type="button" onClick={(e) => { e.stopPropagation(); setLightboxIndex((lightboxIndex + 1) % data.media.gallery.length); }} className="absolute right-4 rounded-full bg-white/15 p-2 text-white"><ChevronRight className="h-6 w-6" /></button>
            </>
          )}
          <img src={mediaUrl(data.media.gallery[lightboxIndex])} alt="Academy gallery" className="max-h-[85vh] max-w-[90vw] rounded-xl object-contain" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
};

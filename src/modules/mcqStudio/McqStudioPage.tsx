import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bell,
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDot,
  BadgeCheck,
  Clock,
  Cloud,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  CheckSquare,
  FileText,
  FileUp,
  Film,
  Folder,
  FolderPlus,
  Globe,
  HardDrive,
  ShoppingBag,
  IndianRupee,
  KeyRound,
  LayoutDashboard,
  Layers,
  ListChecks,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Maximize2,
  Minimize2,
  Pause,
  Phone,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Tv,
  Upload,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Wallet,
  X,
  Youtube,
} from 'lucide-react';
import { apiRequest } from '../../api';
import {
  MCQ_FREE_TRIAL_MINUTES,
  MCQ_FREE_TRIAL_SECONDS,
  MCQ_FREE_TRIAL_VIDEOS,
  MCQ_LOW_BALANCE_THRESHOLD_SECONDS,
  MCQ_MIN_PAYOUT_INR,
  MCQ_PLATFORM_COMMISSION_PERCENT,
  MCQ_RECHARGE_PACKS,
  MCQ_STORAGE_PACKS,
  MCQ_STUDENT_FREE_TESTS,
  MCQ_STUDENT_MONTHLY_PASS_INR,
  MCQ_THEMES,
  type McqBankQuestionItem,
  type McqChannelProfile,
  type McqLeaderboardEntry,
  type McqNoteItem,
  type McqPayoutRequest,
  type McqPdfMartItem,
  type McqQuestionBankFolder,
  type McqQuestionInput,
  type McqQuestionView,
  type McqRecordingItem,
  type McqSessionDetail,
  type McqSessionSummary,
  type McqStorageOrder,
  type McqStudentAccount,
  type McqStudentPassOrder,
  type McqBankCategory,
  type McqBankVisibility,
  type McqExamAnalyticsRow,
  type McqExamAnalyticsSummary,
  type McqMartBankItem,
  type McqTeacherAccount,
  type McqTestSeriesSummary,
  type McqThemeKey,
  type McqWallet,
} from './types';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { buildUpiUri } from '../../utils/subscription';
import { McqCastHomeFeed } from './McqCastHomeFeed';
import { McqTestRunner } from './McqTestRunner';
import { McqBankWorkspace } from './McqBankWorkspace';
import {
  buildPromoCaption,
  downloadPromoCardPng,
  generatePromoCardDataUrl,
  sharePromoOnFacebook,
  sharePromoOnInstagram,
  sharePromoOnWhatsApp,
} from './promoCardGenerator';
import { ExamAnalyticsView } from './McqMartAndAnalytics';
import { LiveMcqMartManager, StudentChannelMartFolders, TestListView } from './LiveMcqMartManager';
import { TeacherCamChromaBox } from './TeacherCamChromaBox';
import type { McqMartFolderItem, McqQuestionReportItem } from './types';
import type { ParsedBankQuestion } from './mcqFormats';

interface McqStudioPageProps {
  initialChannelHandle?: string;
  initialBankSlug?: string;
  onHome: () => void;
  onLogin: () => void;
  onNavigate?: (path: string) => void;
  loggedInUser: { name: string; role: string; id: string } | null;
}

type StudioTab =
  | 'dashboard'
  | 'auth'
  | 'explore'
  | 'studio'
  | 'converter'
  | 'question-bank'
  | 'test-list'
  | 'mcq-mart'
  | 'pdf-mart'
  | 'exam-analytics'
  | 'mock-tests'
  | 'pyq'
  | 'recordings'
  | 'my-channel'
  | 'channel-view'
  | 'viewer'
  | 'test'
  | 'earnings'
  | 'recharge';

interface RechargeOrderItem {
  id: string;
  packCode: string;
  hours: number;
  seconds: number;
  amountPaise: number;
  utrNumber: string | null;
  status: string;
  createdAt: string | null;
}

interface PayoutSummary {
  commissionPercent: number;
  minPayoutPaise: number;
  minPayoutInr: number;
  earningsPaise: number;
  pdfEarningsPaise?: number;
  wallet2TestPaise?: number;
  paidOutPaise: number;
  pendingPaise: number;
  availablePaise: number;
  payouts: McqPayoutRequest[];
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function buildYouTubeEmbedSrc(videoId: string, autoplay = false): string {
  const host = ['www', 'youtube-nocookie', 'com'].join('.');
  return `https://${host}/embed/${encodeURIComponent(videoId)}?autoplay=${autoplay ? 1 : 0}&rel=0`;
}

function formatDurationFromSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

function formatTimerMMSS(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatInrFromPaise(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatStorageBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

function isValidAadhaarClient(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (!/^[2-9]\d{11}$/.test(digits)) return false;
  let c = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const digit = Number(digits[digits.length - 1 - i]);
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digit]];
  }
  return c === 0;
}

function formatAadhaarInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function getPasswordStrength(pw: string): { label: string; score: number; color: string } {
  if (!pw) return { label: '', score: 0, color: 'bg-slate-200' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { label: 'Weak', score: 1, color: 'bg-rose-500' };
  if (score === 2) return { label: 'Fair', score: 2, color: 'bg-amber-500' };
  if (score === 3) return { label: 'Good', score: 3, color: 'bg-sky-500' };
  return { label: 'Strong', score: 4, color: 'bg-emerald-600' };
}

/**
 * Parses either:
 * 1) Pipe-separated lines: Question | Opt A | Opt B | Opt C | Opt D | Correct(1-4 or A-D) | Explanation
 * 2) Multi-line Q/A/B/C/D/Ans/Exp blocks (copy-pasted from Word/PDF/WhatsApp)
 */
function parseSmartMcqs(raw: string): McqQuestionInput[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const pipeLines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes('|'));

  if (pipeLines.length > 0) {
    const parsed: McqQuestionInput[] = [];
    for (const line of pipeLines) {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length < 6) continue;
      const [questionText, optA, optB, optC, optD, correctRaw, explanation = ''] = parts;
      const num = Number(correctRaw);
      const letterIdx = OPTION_LETTERS.indexOf(correctRaw.toUpperCase());
      const correctIndex =
        Number.isInteger(num) && num >= 1 && num <= 4
          ? num - 1
          : letterIdx >= 0 && letterIdx < 4
            ? letterIdx
            : 0;
      const options = [optA, optB, optC, optD].filter(Boolean);
      if (questionText && options.length >= 2) {
        parsed.push({ questionText, options, correctIndex: Math.min(correctIndex, options.length - 1), explanation });
      }
    }
    if (parsed.length > 0) return parsed;
  }

  // Fallback: block parser (Q1. ... A) ... B) ... C) ... D) ... Ans: B ... Exp: ...)
  const blocks = trimmed.split(/\n\s*\n+/);
  const parsedBlocks: McqQuestionInput[] = [];
  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 3) continue;

    let questionText = '';
    const options: string[] = [];
    let correctIndex = 0;
    let explanation = '';

    for (const line of lines) {
      const optMatch = line.match(/^(?:\(?([A-Da-d])\)?[.)\s:-]+)(.+)$/);
      const ansMatch = line.match(/^(?:ans(?:wer)?|correct)\s*[:=-]\s*\(?([A-Da-d1-4])\)?/i);
      const expMatch = line.match(/^(?:exp(?:lanation)?|sol(?:ution)?)\s*[:=-]\s*(.+)$/i);
      if (ansMatch) {
        const token = ansMatch[1].toUpperCase();
        const n = Number(token);
        const lIdx = OPTION_LETTERS.indexOf(token);
        correctIndex = Number.isInteger(n) && n >= 1 && n <= 4 ? n - 1 : lIdx >= 0 ? lIdx : 0;
      } else if (expMatch) {
        explanation = expMatch[1].trim();
      } else if (optMatch && questionText) {
        options.push(optMatch[2].trim());
      } else if (!questionText) {
        questionText = line.replace(/^(?:Q\s*\d*|\d+)[.):\s-]+/i, '').trim();
      } else if (options.length === 0) {
        questionText = `${questionText} ${line}`.trim();
      }
    }
    if (questionText && options.length >= 2) {
      parsedBlocks.push({
        questionText,
        options: options.slice(0, 4),
        correctIndex: Math.min(correctIndex, options.length - 1),
        explanation,
      });
    }
  }
  return parsedBlocks;
}

const McqCastLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className="flex items-center gap-2.5">
    <svg viewBox="0 0 64 64" className={compact ? 'h-8 w-8 shrink-0' : 'h-9 w-9 shrink-0'} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0B1942" />
      <path d="M17 14C17 10.6 20.7 8.5 23.6 10.2L49.5 25.4C52.4 27.1 52.4 31.3 49.5 33L23.6 48.2C20.7 49.9 17 47.8 17 44.4V14Z" fill="#00C896" />
      <rect x="21" y="20" width="6" height="6" rx="1.4" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
      <line x1="30" y1="23" x2="41" y2="23" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="21" y="29" width="6" height="6" rx="1.4" fill="#FFFFFF" />
      <path d="M22.5 32L23.8 33.4L26 30.8" fill="none" stroke="#0B1942" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="30" y1="32" x2="43" y2="32" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="21" y="38" width="6" height="6" rx="1.4" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
      <line x1="30" y1="41" x2="39" y2="41" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
    <div className="leading-none">
      <div className="flex items-baseline gap-0.5 text-lg font-black tracking-tight sm:text-xl">
        <span className="text-[#0B1942]">MCQ</span>
        <span className="text-[#00B889]">Cast</span>
      </div>
      {!compact && (
        <p className="mt-0.5 text-[10px] font-bold tracking-wide text-slate-500">
          Create. Teach. Broadcast. · <span className="text-[#5B21B6]">Powered by ELTNOY Technology</span>
        </p>
      )}
    </div>
  </div>
);

export const McqStudioPage: React.FC<McqStudioPageProps> = ({
  initialChannelHandle,
  initialBankSlug,
  onHome,
  onLogin: _onLogin,
  onNavigate,
  loggedInUser,
}) => {
  const [tab, setTab] = useState<StudioTab>(
    initialBankSlug ? 'explore' : initialChannelHandle ? 'channel-view' : 'explore',
  );
  const [teacherAccount, setTeacherAccount] = useState<McqTeacherAccount | null>(null);
  const [teacherAuthChecked, setTeacherAuthChecked] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'student'>('login');
  const [studentAccount, setStudentAccount] = useState<McqStudentAccount | null>(null);
  const [studentPassOrders, setStudentPassOrders] = useState<McqStudentPassOrder[]>([]);
  const [studentAuthMode, setStudentAuthMode] = useState<'otp' | 'password'>('otp');
  const [studentName, setStudentName] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentPassword, setStudentPassword] = useState('');
  const [studentOtpCode, setStudentOtpCode] = useState('');
  const [studentOtpSent, setStudentOtpSent] = useState(false);
  const [studentOtpBusy, setStudentOtpBusy] = useState(false);
  const [studentOtpCooldown, setStudentOtpCooldown] = useState(0);
  const [studentNeedsPasswordSetup, setStudentNeedsPasswordSetup] = useState(false);
  const [studentNewPassword, setStudentNewPassword] = useState('');
  const [studentConfirmPassword, setStudentConfirmPassword] = useState('');
  const [studentPasswordBusy, setStudentPasswordBusy] = useState(false);
  const [studentPassUtr, setStudentPassUtr] = useState('');
  const [studentPassBusy, setStudentPassBusy] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [regFirstName, setRegFirstName] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regOtpCode, setRegOtpCode] = useState('');
  const [regOtpSent, setRegOtpSent] = useState(false);
  const [regOtpBusy, setRegOtpBusy] = useState(false);
  const [regOtpCooldown, setRegOtpCooldown] = useState(0);
  const [regEmailVerified, setRegEmailVerified] = useState(false);
  const [regEmailToken, setRegEmailToken] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regChannelName, setRegChannelName] = useState('');
  const [regLogoUrl, setRegLogoUrl] = useState('');
  const [regLogoName, setRegLogoName] = useState('');
  const [regSubject, setRegSubject] = useState('General Science');
  const [regBio, setRegBio] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [resubmitBusy, setResubmitBusy] = useState(false);
  const [resubmitChannelName, setResubmitChannelName] = useState('');
  const [resubmitSubject, setResubmitSubject] = useState('');
  const [resubmitPhone, setResubmitPhone] = useState('');
  const [resubmitBio, setResubmitBio] = useState('');

  const isSignedIn = Boolean(teacherAccount || loggedInUser);
  const isAnySignedIn = Boolean(isSignedIn || studentAccount);
  const activeUserName = teacherAccount?.fullName || loggedInUser?.name || '';

  const openTeacherAuth = useCallback((mode: 'login' | 'register' = 'login') => {
    setAuthMode(mode);
    setTab('auth');
    if (window.location.pathname !== '/mcq-studio') {
      window.history.pushState({}, '', '/mcq-studio');
    }
  }, []);

  const [sessions, setSessions] = useState<McqSessionSummary[]>([]);
  const [testSeriesList, setTestSeriesList] = useState<McqTestSeriesSummary[]>([]);
  const [publicChannels, setPublicChannels] = useState<McqChannelProfile[]>([]);
  const [mySessions, setMySessions] = useState<McqSessionSummary[]>([]);
  const [wallet, setWallet] = useState<McqWallet | null>(null);
  const [rechargeOrders, setRechargeOrders] = useState<RechargeOrderItem[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [activeSession, setActiveSession] = useState<McqSessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Public Channel Page state
  const [viewedChannel, setViewedChannel] = useState<McqChannelProfile | null>(null);
  const [viewedChannelSessions, setViewedChannelSessions] = useState<McqSessionSummary[]>([]);
  const [viewedChannelTests, setViewedChannelTests] = useState<McqTestSeriesSummary[]>([]);
  const [viewedChannelNotes, setViewedChannelNotes] = useState<McqNoteItem[]>([]);
  const [viewedChannelRecordings, setViewedChannelRecordings] = useState<McqRecordingItem[]>([]);
  const [viewedChannelMcqMart, setViewedChannelMcqMart] = useState<McqMartBankItem[]>([]);
  const [viewedChannelPdfMart, setViewedChannelPdfMart] = useState<McqPdfMartItem[]>([]);
  const [viewedChannelMartFolders, setViewedChannelMartFolders] = useState<McqMartFolderItem[]>([]);
  const [channelSubTab, setChannelSubTab] = useState<'overview' | 'mcq-mart' | 'pdf-mart'>('overview');
  const [channelLoading, setChannelLoading] = useState(false);

  // Teacher Custom Taxonomy (Auto-Saved Courses & Subjects) & Live MCQ Mart Nested Folders
  const [teacherCourses, setTeacherCourses] = useState<string[]>(['SSC', 'UPSC', 'School', 'Banking', 'Railway', 'NEET / JEE', 'State PCS']);
  const [teacherSubjects, setTeacherSubjects] = useState<string[]>([
    'Mathematics',
    'General Studies',
    'Reasoning',
    'English Grammar',
    'Science',
    'Hindi',
    'Current Affairs',
    'Computer',
  ]);
  const [martFolders, setMartFolders] = useState<McqMartFolderItem[]>([]);
  const [martFolderBusy, setMartFolderBusy] = useState(false);

  // Cloud Video Storage & Compressed Recordings state
  const [publicRecordings, setPublicRecordings] = useState<McqRecordingItem[]>([]);
  const [myRecordings, setMyRecordings] = useState<McqRecordingItem[]>([]);
  const [storageOrders, setStorageOrders] = useState<McqStorageOrder[]>([]);
  const [activeReplayVideo, setActiveReplayVideo] = useState<McqRecordingItem | null>(null);
  const [selectedStoragePack, setSelectedStoragePack] = useState<'STORAGE_10GB_199' | 'STORAGE_50GB_499' | 'STORAGE_200GB_1499'>('STORAGE_50GB_499');
  const [storageUtrInput, setStorageUtrInput] = useState('');
  const [lastRecordedBlob, setLastRecordedBlob] = useState<{
    blob: Blob;
    durationSec: number;
    preset: string;
    mimeType: string;
    title: string;
    subject: string;
    sessionId: string | null;
  } | null>(null);
  const [uploadingRecording, setUploadingRecording] = useState(false);
  const recordingStartedAtRef = useRef<number>(0);

  // My Channel Editor state
  const [myChannel, setMyChannel] = useState<McqChannelProfile | null>(null);
  const [chHandle, setChHandle] = useState('');
  const [chName, setChName] = useState('');
  const [chTagline, setChTagline] = useState('');
  const [chBio, setChBio] = useState('');
  const [chYoutubeChannelUrl, setChYoutubeChannelUrl] = useState('');
  const [chYoutubeLiveUrl, setChYoutubeLiveUrl] = useState('');
  const [chBannerTagline, setChBannerTagline] = useState('New Batch Admissions Open | Powered by ELTNOY Technology');
  const [chAccentColor, setChAccentColor] = useState('#0F172A');
  const [savingChannel, setSavingChannel] = useState(false);
  const [chPromoPhotoUrl, setChPromoPhotoUrl] = useState('');
  const [chPromoCardDataUrl, setChPromoCardDataUrl] = useState('');

  useEffect(() => {
    if (tab !== 'my-channel' || !myChannel) return;
    let cancelled = false;
    const channelLink = `${window.location.origin}/mcq-studio/channel/${encodeURIComponent(myChannel.handle)}`;
    void generatePromoCardDataUrl({
      academyName: myChannel.channelName || teacherAccount?.channelName || 'My Coaching Academy',
      teacherName: teacherAccount?.fullName || '',
      subjectOrField: myChannel.tagline || teacherAccount?.subject || 'Online MCQ Tests & Live Classes',
      title: `${myChannel.channelName} Official Portal`,
      subtitle: 'JOIN LIVE CLASSES & MOCK TESTS',
      badgeText: 'OFFICIAL CHANNEL',
      linkUrl: channelLink,
      academyLogoUrl: myChannel.logoUrl || teacherAccount?.logoUrl || '',
      teacherPhotoUrl: chPromoPhotoUrl,
    }).then((url) => {
      if (!cancelled) setChPromoCardDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [tab, myChannel, teacherAccount, chPromoPhotoUrl]);

  // Earnings & Payouts state
  const [payoutSummary, setPayoutSummary] = useState<PayoutSummary | null>(null);
  const [payoutAmountInr, setPayoutAmountInr] = useState(String(MCQ_MIN_PAYOUT_INR));
  const [payoutMethod, setPayoutMethod] = useState<'upi' | 'bank'>('bank');
  const [payoutUpi, setPayoutUpi] = useState('');
  const [payoutBankHolder, setPayoutBankHolder] = useState('');
  const [payoutBankAcc, setPayoutBankAcc] = useState('');
  const [payoutBankAccConfirm, setPayoutBankAccConfirm] = useState('');
  const [payoutBankIfsc, setPayoutBankIfsc] = useState('');

  // Studio / Converter Builder state
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('General Science');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [description, setDescription] = useState('');
  const [themeKey, setThemeKey] = useState<McqThemeKey>('emerald');
  const [tickerText, setTickerText] = useState('New Batch Admissions Open | Live MCQ Class · Powered by ELTNOY Technology');
  const [bulkText, setBulkText] = useState('');
  const [draftQuestions, setDraftQuestions] = useState<McqQuestionInput[]>([
    {
      questionText: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      explanation: '',
    },
  ]);

  // Live Studio Timer
  const [timerDuration, setTimerDuration] = useState<number>(30);
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  // Note attach & End session
  const [noteTitle, setNoteTitle] = useState('');
  const [noteUrl, setNoteUrl] = useState('');
  const [notePriceInr, setNotePriceInr] = useState('49');
  const [endSeriesPriceInr, setEndSeriesPriceInr] = useState('0');
  const [liveTickerEdit, setLiveTickerEdit] = useState('');

  // Question Bank (Folders + Reusable Saved Questions + Checkbox Import)
  const [qbFolders, setQbFolders] = useState<McqQuestionBankFolder[]>([]);
  const [qbQuestions, setQbQuestions] = useState<McqBankQuestionItem[]>([]);
  const [qbQuestionReports, setQbQuestionReports] = useState<McqQuestionReportItem[]>([]);
  const [sidebarMcqMartOpen, setSidebarMcqMartOpen] = useState(true);
  const [selectedQbFolderId, setSelectedQbFolderId] = useState<string>('');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderSubject, setNewFolderSubject] = useState('General Science');
  const [qbBulkText, setQbBulkText] = useState('');
  const [qbBusy, setQbBusy] = useState(false);
  const [showQbImportModal, setShowQbImportModal] = useState(false);
  const [importFolderId, setImportFolderId] = useState<string>('');
  const [selectedImportIds, setSelectedImportIds] = useState<Set<string>>(new Set());
  const [saveToBankFolderId, setSaveToBankFolderId] = useState<string>('');

  // PDF Mart (Reusable Paid/Free PDF Library + Auto-Compressor + 90/10 Revenue Split)
  const [pdfMartItems, setPdfMartItems] = useState<McqPdfMartItem[]>([]);
  const [martMode, setMartMode] = useState<'upload' | 'link'>('upload');
  const [martSelectedFile, setMartSelectedFile] = useState<File | null>(null);
  const [martUploadStatus, setMartUploadStatus] = useState('');
  const [martTitle, setMartTitle] = useState('');
  const [martSubject, setMartSubject] = useState('General Science');
  const [martDesc, setMartDesc] = useState('');
  const [martUrl, setMartUrl] = useState('');
  const [martPriceInr, setMartPriceInr] = useState('49');
  const [martBusy, setMartBusy] = useState(false);
  const [selectedMartIdForSession, setSelectedMartIdForSession] = useState('');

  // Phase 4: News-Channel Studio Layout, MCQ Mart & Exam Analytics
  const [studioLayout, setStudioLayout] = useState<'newsroom' | 'academy' | 'classic' | 'exam'>('newsroom');
  const [mcqMartBanks, setMcqMartBanks] = useState<McqMartBankItem[]>([]);
  const [examAnalyticsSummary, setExamAnalyticsSummary] = useState<McqExamAnalyticsSummary | null>(null);
  const [examAnalyticsAttempts, setExamAnalyticsAttempts] = useState<McqExamAnalyticsRow[]>([]);

  // Recharge state
  const [selectedPack, setSelectedPack] = useState<string>('PACK_199_30H');
  const [utrInput, setUtrInput] = useState('');

  // Fullscreen, Webcam & Local Recording
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const [webcamStream, setWebcamStream] = useState<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const [isRecording, setIsRecording] = useState(false);

  // Test Series Runner state
  const [activeTestSeries, setActiveTestSeries] = useState<McqTestSeriesSummary | null>(null);
  const [testQuestions, setTestQuestions] = useState<McqQuestionView[]>([]);
  const [testRequiresPass, setTestRequiresPass] = useState(false);
  const [testUpiId, setTestUpiId] = useState('8816876007@jio');
  const [testUpiPayeeName, setTestUpiPayeeName] = useState('ELTNOY Technology');
  const [testLeaderboard, setTestLeaderboard] = useState<McqLeaderboardEntry[]>([]);

  const notify = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 5000);
  }, []);

  const shareLink = useCallback(
    async (label: string, pathWithQuery: string, shareMessage: string, viaWhatsApp = false) => {
      const fullUrl = `${window.location.origin}${pathWithQuery}`;
      if (viaWhatsApp) {
        const waHost = ['wa', 'me'].join('.');
        window.open(`https://${waHost}/?text=${encodeURIComponent(`${shareMessage}\n${fullUrl}`)}`, '_blank', 'noopener,noreferrer');
        return;
      }
      try {
        if (navigator.share) {
          await navigator.share({ title: label, text: shareMessage, url: fullUrl });
          return;
        }
      } catch {
        // user cancelled native share; fallback to copy
      }
      try {
        await navigator.clipboard.writeText(fullUrl);
        notify('ok', `${label} link copied! Share on WhatsApp or Telegram.`);
      } catch {
        notify('ok', fullUrl);
      }
    },
    [notify],
  );

  const loadTeacherMe = useCallback(async () => {
    try {
      const res = await apiRequest<{ teacher: McqTeacherAccount | null }>('/api/public/mcq-studio/teacher/me');
      setTeacherAccount(res.teacher ?? null);
      if (res.teacher) {
        setResubmitChannelName(res.teacher.channelName || '');
        setResubmitSubject(res.teacher.subject || '');
        setResubmitPhone(res.teacher.phone || '');
        setResubmitBio(res.teacher.bio || '');
      }
    } catch {
      setTeacherAccount(null);
    } finally {
      setTeacherAuthChecked(true);
    }
  }, []);

  const handleTeacherLogin = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!authEmail.trim() || !authPassword) {
      notify('err', 'Please enter your teacher email and password.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await apiRequest<{ teacher: McqTeacherAccount; message?: string }>('/api/public/mcq-studio/teacher/login', {
        method: 'POST',
        body: JSON.stringify({ email: authEmail.trim(), password: authPassword }),
      });
      setTeacherAccount(res.teacher);
      setResubmitChannelName(res.teacher.channelName || '');
      setResubmitSubject(res.teacher.subject || '');
      setResubmitPhone(res.teacher.phone || '');
      setResubmitBio(res.teacher.bio || '');
      setAuthPassword('');
      setTab('dashboard');
      notify('ok', res.message || `Welcome back, ${res.teacher.fullName}!`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  useEffect(() => {
    if (regOtpCooldown <= 0) return;
    const id = window.setInterval(() => {
      setRegOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [regOtpCooldown]);

  useEffect(() => {
    if (studentOtpCooldown <= 0) return;
    const id = window.setInterval(() => {
      setStudentOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [studentOtpCooldown]);

  const handleLogoFileSelect = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('err', 'Please select a valid image file (PNG, JPG, or WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify('err', 'Logo file is too large. Please pick an image under 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) return;
      const img = new Image();
      img.onload = () => {
        const maxSide = 320;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL('image/webp', 0.86);
          setRegLogoUrl(compressed.startsWith('data:image/webp') ? compressed : canvas.toDataURL('image/png'));
          setRegLogoName(file.name);
        }
      };
      img.onerror = () => {
        notify('err', 'Could not read logo image. Try a PNG or JPG file.');
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSendEmailOtp = async () => {
    const cleanEmail = regEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      notify('err', 'Please enter a valid email address first.');
      return;
    }
    setRegOtpBusy(true);
    try {
      const fullName = `${regFirstName.trim()} ${regLastName.trim()}`.trim();
      const res = await apiRequest<{ message?: string }>('/api/public/mcq-studio/teacher/email-otp/send', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail, fullName }),
      });
      setRegOtpSent(true);
      setRegOtpCooldown(60);
      notify('ok', res.message || `6-digit OTP sent to ${cleanEmail}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not send OTP email.');
    } finally {
      setRegOtpBusy(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanOtp = regOtpCode.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      notify('err', 'Enter the 6-digit OTP sent to your email.');
      return;
    }
    setRegOtpBusy(true);
    try {
      const res = await apiRequest<{ verificationToken: string; message?: string }>(
        '/api/public/mcq-studio/teacher/email-otp/verify',
        {
          method: 'POST',
          body: JSON.stringify({ email: cleanEmail, otp: cleanOtp }),
        },
      );
      setRegEmailVerified(true);
      setRegEmailToken(res.verificationToken);
      notify('ok', res.message || 'Email verified successfully!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setRegOtpBusy(false);
    }
  };

  const handleTeacherRegister = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!regFirstName.trim() || !regLastName.trim()) {
      notify('err', 'Enter your First Name and Last Name.');
      return;
    }
    if (regPhone.trim().length < 7) {
      notify('err', 'Enter a valid Mobile Number.');
      return;
    }
    if (!regEmailVerified || !regEmailToken) {
      notify('err', 'Please verify your Email ID with the 6-digit OTP first.');
      return;
    }
    if (!regChannelName.trim()) {
      notify('err', 'Enter your Coaching or Institute Name.');
      return;
    }
    if (regAddress.trim().length < 3) {
      notify('err', 'Enter your Coaching or Institute Address.');
      return;
    }
    if (regPassword.length < 6) {
      notify('err', 'Password must be at least 6 characters.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      notify('err', 'Password and Confirm Password do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await apiRequest<{ teacher: McqTeacherAccount; message?: string }>(
        '/api/public/mcq-studio/teacher/register',
        {
          method: 'POST',
          body: JSON.stringify({
            firstName: regFirstName.trim(),
            lastName: regLastName.trim(),
            email: regEmail.trim().toLowerCase(),
            emailVerificationToken: regEmailToken,
            phone: regPhone.trim(),
            address: regAddress.trim(),
            channelName: regChannelName.trim(),
            logoUrl: regLogoUrl,
            subject: regSubject.trim() || 'General',
            bio: regBio.trim(),
            password: regPassword,
          }),
        },
      );
      setTeacherAccount(res.teacher);
      setResubmitChannelName(res.teacher.channelName || '');
      setResubmitSubject(res.teacher.subject || '');
      setResubmitPhone(res.teacher.phone || '');
      setResubmitBio(res.teacher.bio || '');
      setRegPassword('');
      setRegConfirmPassword('');
      setRegOtpCode('');
      setTab('dashboard');
      notify('ok', res.message || 'Institute account created & activated instantly!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleTeacherLogout = async () => {
    try {
      await apiRequest('/api/public/mcq-studio/teacher/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setTeacherAccount(null);
    setWallet(null);
    setMySessions([]);
    setMyChannel(null);
    setPayoutSummary(null);
    setMyRecordings([]);
    setTab('auth');
    notify('ok', 'Logged out from MCQCast Teacher Dashboard.');
  };

  const loadStudentPassOrders = useCallback(async () => {
    try {
      const res = await apiRequest<{ orders: McqStudentPassOrder[] }>('/api/mcq-studio/student/pass-orders');
      setStudentPassOrders(res.orders ?? []);
    } catch {
      setStudentPassOrders([]);
    }
  }, []);

  const loadStudentMe = useCallback(async () => {
    try {
      const res = await apiRequest<{ student: McqStudentAccount | null }>('/api/public/mcq-studio/student/me');
      setStudentAccount(res.student ?? null);
      if (res.student) {
        void loadStudentPassOrders();
        apiRequest<{ channelUserIds: string[] }>('/api/mcq-studio/following')
          .then((fRes) => setFollowingIds(new Set(fRes.channelUserIds ?? [])))
          .catch(() => undefined);
      }
    } catch {
      setStudentAccount(null);
    }
  }, [loadStudentPassOrders]);

  const handleSendStudentOtp = async () => {
    const cleanEmail = studentEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      notify('err', 'Please enter a valid student email address first.');
      return;
    }
    setStudentOtpBusy(true);
    try {
      const res = await apiRequest<{ message?: string }>('/api/public/mcq-studio/student/email-otp/send', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail, fullName: studentName.trim() }),
      });
      setStudentOtpSent(true);
      setStudentOtpCooldown(60);
      notify('ok', res.message || `6-digit OTP sent to ${cleanEmail}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not send OTP to student email.');
    } finally {
      setStudentOtpBusy(false);
    }
  };

  const handleVerifyStudentOtp = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const cleanEmail = studentEmail.trim().toLowerCase();
    const cleanOtp = studentOtpCode.replace(/\D/g, '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      notify('err', 'Enter a valid student email address.');
      return;
    }
    if (cleanOtp.length !== 6) {
      notify('err', 'Enter the 6-digit OTP sent to your email.');
      return;
    }
    setStudentOtpBusy(true);
    try {
      const res = await apiRequest<{
        student: McqStudentAccount;
        isNewStudent?: boolean;
        needsPasswordSetup?: boolean;
        message?: string;
      }>('/api/public/mcq-studio/student/email-otp/verify', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail, otp: cleanOtp, fullName: studentName.trim() }),
      });
      setStudentAccount(res.student);
      setStudentOtpCode('');
      setStudentOtpSent(false);
      void loadStudentPassOrders();
      apiRequest<{ channelUserIds: string[] }>('/api/mcq-studio/following')
        .then((fRes) => setFollowingIds(new Set(fRes.channelUserIds ?? [])))
        .catch(() => undefined);

      if (res.needsPasswordSetup) {
        setStudentNeedsPasswordSetup(true);
        notify('ok', res.message || 'Email verified! You can optionally set a password for future logins.');
      } else {
        setStudentNeedsPasswordSetup(false);
        setTab('explore');
        notify('ok', res.message || `Welcome back, ${res.student.fullName}!`);
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Student OTP verification failed.');
    } finally {
      setStudentOtpBusy(false);
    }
  };

  const handleStudentSetPassword = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (studentNewPassword.length < 6) {
      notify('err', 'Password must be at least 6 characters.');
      return;
    }
    if (studentNewPassword !== studentConfirmPassword) {
      notify('err', 'Password and Confirm Password do not match.');
      return;
    }
    setStudentPasswordBusy(true);
    try {
      const res = await apiRequest<{ student: McqStudentAccount; message?: string }>(
        '/api/mcq-studio/student/set-password',
        {
          method: 'POST',
          body: JSON.stringify({ password: studentNewPassword }),
        },
      );
      setStudentAccount(res.student);
      setStudentNewPassword('');
      setStudentConfirmPassword('');
      setStudentNeedsPasswordSetup(false);
      setTab('explore');
      notify('ok', res.message || 'Password saved! Next time you can login with Email + Password.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save password.');
    } finally {
      setStudentPasswordBusy(false);
    }
  };

  const handleStudentLogin = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!studentEmail.trim() || !studentPassword) {
      notify('err', 'Enter your student email and password.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await apiRequest<{ student: McqStudentAccount; message?: string }>(
        '/api/public/mcq-studio/student/login',
        {
          method: 'POST',
          body: JSON.stringify({ email: studentEmail.trim().toLowerCase(), password: studentPassword }),
        },
      );
      setStudentAccount(res.student);
      setStudentPassword('');
      void loadStudentPassOrders();
      apiRequest<{ channelUserIds: string[] }>('/api/mcq-studio/following')
        .then((fRes) => setFollowingIds(new Set(fRes.channelUserIds ?? [])))
        .catch(() => undefined);
      setTab('explore');
      notify('ok', res.message || `Welcome back, ${res.student.fullName}!`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Student login failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleStudentLogout = async () => {
    try {
      await apiRequest('/api/public/mcq-studio/student/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStudentAccount(null);
    setStudentPassOrders([]);
    if (!isSignedIn) setFollowingIds(new Set());
    notify('ok', 'Logged out from Student account.');
  };

  const handleOrderStudentPass = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!studentPassUtr.trim()) {
      notify('err', 'Enter the UPI UTR / Transaction Reference Number.');
      return;
    }
    setStudentPassBusy(true);
    try {
      await apiRequest('/api/mcq-studio/student/pass-order', {
        method: 'POST',
        body: JSON.stringify({ utrNumber: studentPassUtr.trim() }),
      });
      setStudentPassUtr('');
      await loadStudentPassOrders();
      notify('ok', `₹${MCQ_STUDENT_MONTHLY_PASS_INR}/month pass request submitted! Admin will activate shortly.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not submit pass order.');
    } finally {
      setStudentPassBusy(false);
    }
  };

  const handleTeacherResubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setResubmitBusy(true);
    try {
      const res = await apiRequest<{ teacher: McqTeacherAccount; message?: string }>('/api/public/mcq-studio/teacher/resubmit', {
        method: 'POST',
        body: JSON.stringify({
          channelName: resubmitChannelName.trim(),
          subject: resubmitSubject.trim(),
          phone: resubmitPhone.trim(),
          bio: resubmitBio.trim(),
        }),
      });
      setTeacherAccount(res.teacher);
      notify('ok', res.message || 'Approval request re-submitted and emailed to ELTNOY Admin!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not re-submit request.');
    } finally {
      setResubmitBusy(false);
    }
  };

  const loadCatalog = useCallback(async () => {
    try {
      const [sessRes, chRes, recRes] = await Promise.all([
        apiRequest<{ sessions: McqSessionSummary[]; testSeries: McqTestSeriesSummary[] }>('/api/public/mcq-studio/sessions'),
        apiRequest<{ channels: McqChannelProfile[] }>('/api/public/mcq-studio/channels'),
        apiRequest<{ recordings: McqRecordingItem[] }>('/api/public/mcq-studio/recordings').catch(() => ({ recordings: [] })),
      ]);
      setSessions(sessRes.sessions);
      setTestSeriesList(sessRes.testSeries);
      setPublicChannels(chRes.channels);
      setPublicRecordings(recRes.recordings ?? []);
    } catch {
      // ignore if migration pending
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAuthenticatedData = useCallback(async () => {
    if (!isSignedIn) return;
    try {
      const [wRes, mRes, chRes, fRes, pRes, rRes, qbRes, martRes, mcqMartRes, analyticsRes, taxRes, martFoldersRes, reportsRes] = await Promise.all([
        apiRequest<{ wallet: McqWallet; orders: RechargeOrderItem[]; storageOrders?: McqStorageOrder[] }>('/api/mcq-studio/wallet'),
        apiRequest<{ sessions: McqSessionSummary[] }>('/api/mcq-studio/my-sessions'),
        apiRequest<{ channel: McqChannelProfile | null }>('/api/mcq-studio/channel'),
        apiRequest<{ channelUserIds: string[] }>('/api/mcq-studio/following'),
        apiRequest<PayoutSummary>('/api/mcq-studio/payouts'),
        apiRequest<{ recordings: McqRecordingItem[] }>('/api/mcq-studio/recordings').catch(() => ({ recordings: [] })),
        apiRequest<{ folders: McqQuestionBankFolder[]; questions: McqBankQuestionItem[] }>('/api/mcq-studio/question-bank').catch(() => ({ folders: [], questions: [] })),
        apiRequest<{ items: McqPdfMartItem[] }>('/api/mcq-studio/pdf-mart').catch(() => ({ items: [] })),
        apiRequest<{ banks: McqMartBankItem[] }>('/api/mcq-studio/mcq-mart').catch(() => ({ banks: [] })),
        apiRequest<{ summary: McqExamAnalyticsSummary | null; attempts: McqExamAnalyticsRow[] }>('/api/mcq-studio/exam-analytics').catch(() => ({ summary: null, attempts: [] })),
        apiRequest<{ courses: string[]; subjects: string[] }>('/api/mcq-studio/taxonomy').catch(() => ({ courses: [], subjects: [] })),
        apiRequest<{ folders: McqMartFolderItem[] }>('/api/mcq-studio/mart-folders').catch(() => ({ folders: [] })),
        apiRequest<{ reports: McqQuestionReportItem[] }>('/api/mcq-studio/question-reports').catch(() => ({ reports: [] })),
      ]);
      setWallet(wRes.wallet);
      setRechargeOrders(wRes.orders ?? []);
      setStorageOrders(wRes.storageOrders ?? []);
      setMySessions(mRes.sessions);
      setFollowingIds(new Set(fRes.channelUserIds ?? []));
      setPayoutSummary(pRes);
      setMyRecordings(rRes.recordings ?? []);
      setQbFolders(qbRes.folders ?? []);
      setQbQuestions(qbRes.questions ?? []);
      setPdfMartItems(martRes.items ?? []);
      setMcqMartBanks(mcqMartRes.banks ?? []);
      setExamAnalyticsSummary(analyticsRes.summary ?? null);
      setExamAnalyticsAttempts(analyticsRes.attempts ?? []);
      if (taxRes.courses?.length) setTeacherCourses(taxRes.courses);
      if (taxRes.subjects?.length) setTeacherSubjects(taxRes.subjects);
      setMartFolders(martFoldersRes.folders ?? []);
      setQbQuestionReports(reportsRes.reports ?? []);
      if ((qbRes.folders ?? []).length > 0) {
        setImportFolderId((prev) => prev || qbRes.folders[0].id);
        setSaveToBankFolderId((prev) => prev || qbRes.folders[0].id);
      }
      if (chRes.channel) {
        setMyChannel(chRes.channel);
        setChHandle(chRes.channel.handle);
        setChName(chRes.channel.channelName);
        setChTagline(chRes.channel.tagline);
        setChBio(chRes.channel.bio);
        setChYoutubeChannelUrl(chRes.channel.youtubeChannelUrl ?? '');
        setChYoutubeLiveUrl(chRes.channel.youtubeLiveUrl ?? '');
        setChBannerTagline(chRes.channel.bannerTagline || 'Powered by ELTNOY Technology');
        setChAccentColor(chRes.channel.accentColor || '#0F172A');
      } else {
        setChName(teacherAccount?.channelName || activeUserName || '');
        const suggested = (teacherAccount?.channelName || activeUserName || 'educator')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 32);
        if (suggested.length >= 3) setChHandle(suggested);
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not load MCQCast account data.');
    }
  }, [activeUserName, isSignedIn, notify, teacherAccount?.channelName]);

  const openChannelPage = useCallback(
    async (handle: string, pushUrl = true, initialSubTab: 'overview' | 'mcq-mart' | 'pdf-mart' = 'overview') => {
      setChannelLoading(true);
      try {
        const res = await apiRequest<{
          channel: McqChannelProfile;
          sessions: McqSessionSummary[];
          testSeries: McqTestSeriesSummary[];
          notes: McqNoteItem[];
          recordings?: McqRecordingItem[];
          mcqMartBanks?: McqMartBankItem[];
          pdfMartItems?: McqPdfMartItem[];
          martFolders?: McqMartFolderItem[];
        }>(`/api/public/mcq-studio/channels/${encodeURIComponent(handle)}`);
        setViewedChannel(res.channel);
        setViewedChannelSessions(res.sessions);
        setViewedChannelTests(res.testSeries);
        setViewedChannelNotes(res.notes);
        setViewedChannelRecordings(res.recordings ?? []);
        setViewedChannelMcqMart(res.mcqMartBanks ?? []);
        setViewedChannelPdfMart(res.pdfMartItems ?? []);
        setViewedChannelMartFolders(res.martFolders ?? []);
        setChannelSubTab(initialSubTab);
        setTab('channel-view');
        if (pushUrl) {
          const nextPath = `/mcq-studio/channel/${encodeURIComponent(res.channel.handle)}`;
          if (onNavigate) onNavigate(nextPath);
          else window.history.pushState({}, '', nextPath);
        }
      } catch (err) {
        notify('err', err instanceof Error ? err.message : 'Channel page not found.');
        setTab('explore');
      } finally {
        setChannelLoading(false);
      }
    },
    [notify, onNavigate],
  );

  const openMcqMartBankTest = useCallback(
    async (bankId: string) => {
      try {
        const res = await apiRequest<{
          testSeries: McqTestSeriesSummary;
          questions: McqQuestionView[];
          requiresPass?: boolean;
          leaderboard?: McqLeaderboardEntry[];
        }>(`/api/public/mcq-studio/mcq-mart/${encodeURIComponent(bankId)}/questions`);
        setActiveTestSeries(res.testSeries);
        setTestQuestions(res.questions);
        setTestRequiresPass(Boolean(res.requiresPass));
        setTestUpiId('8816876007@jio');
        setTestUpiPayeeName('ELTNOY Technology');
        setTestLeaderboard(res.leaderboard ?? []);
        setTab('test');
      } catch (err) {
        notify('err', err instanceof Error ? err.message : 'Could not load MCQ Mart test.');
      }
    },
    [notify],
  );

  const openStudentViewer = useCallback(
    async (sessionId: string) => {
      try {
        const res = await apiRequest<{ session: McqSessionDetail }>(`/api/public/mcq-studio/sessions/${encodeURIComponent(sessionId)}`);
        setActiveSession(res.session);
        setTimerDuration(res.session.timerSeconds || 30);
        setTimeLeft(res.session.timerSeconds || 30);
        setTab('viewer');
      } catch (err) {
        notify('err', err instanceof Error ? err.message : 'Could not open live class.');
      }
    },
    [notify],
  );

  const openTestSeries = useCallback(
    async (tsId: string) => {
      if (!isAnySignedIn) {
        notify('err', 'Please sign in as a Student or Teacher to attempt this Test Series.');
        setAuthMode('student');
        setTab('auth');
        return;
      }
      try {
        const res = await apiRequest<{
          testSeries: McqTestSeriesSummary;
          questions: McqQuestionView[];
          requiresPass?: boolean;
          upiId?: string;
          upiPayeeName?: string;
          leaderboard?: McqLeaderboardEntry[];
        }>(`/api/mcq-studio/test-series/${encodeURIComponent(tsId)}`);
        setActiveTestSeries(res.testSeries);
        setTestQuestions(res.questions);
        setTestRequiresPass(Boolean(res.requiresPass));
        setTestUpiId(res.upiId || '8816876007@jio');
        setTestUpiPayeeName(res.upiPayeeName || 'ELTNOY Technology');
        setTestLeaderboard(res.leaderboard ?? []);
        setTab('test');
      } catch (err) {
        notify('err', err instanceof Error ? err.message : 'Could not open test series.');
      }
    },
    [isAnySignedIn, notify],
  );

  useEffect(() => {
    void loadCatalog();
    void loadTeacherMe();
    void loadStudentMe();
  }, [loadCatalog, loadTeacherMe, loadStudentMe]);

  useEffect(() => {
    if (isSignedIn) void loadAuthenticatedData();
  }, [isSignedIn, loadAuthenticatedData]);

  // Never show the login screen to an already signed-in teacher (or student, unless setting optional password right after OTP)
  useEffect(() => {
    if (!teacherAuthChecked) return;
    if (isSignedIn && tab === 'auth') {
      setTab('dashboard');
      return;
    }
    if (studentAccount && !isSignedIn && tab === 'auth' && authMode === 'student' && !studentNeedsPasswordSetup) {
      setTab('explore');
    }
  }, [teacherAuthChecked, isSignedIn, studentAccount, tab, authMode, studentNeedsPasswordSetup]);

  // Handle initial deep links ONCE per route target (never yank user back when auth state settles)
  const handledDeepLinkKeyRef = useRef<string>('');
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedBankSlug = initialBankSlug?.trim() || params.get('bank')?.trim() || '';
    const sharedSessionId = params.get('session')?.trim() || '';
    const sharedTestId = params.get('test')?.trim() || '';
    const sharedChannel = (initialChannelHandle || params.get('channel') || '').trim().toLowerCase();

    if (sharedBankSlug) {
      const key = `bank:${sharedBankSlug}`;
      if (handledDeepLinkKeyRef.current === key) return;
      handledDeepLinkKeyRef.current = key;
      void openMcqMartBankTest(sharedBankSlug);
      return;
    }
    if (sharedChannel) {
      const key = `channel:${sharedChannel}`;
      if (handledDeepLinkKeyRef.current === key) return;
      handledDeepLinkKeyRef.current = key;
      void openChannelPage(sharedChannel, false);
      return;
    }
    if (sharedSessionId) {
      const key = `session:${sharedSessionId}`;
      if (handledDeepLinkKeyRef.current === key) return;
      handledDeepLinkKeyRef.current = key;
      void openStudentViewer(sharedSessionId);
      return;
    }
    if (sharedTestId && isAnySignedIn) {
      const key = `test:${sharedTestId}`;
      if (handledDeepLinkKeyRef.current === key) return;
      handledDeepLinkKeyRef.current = key;
      void openTestSeries(sharedTestId);
    }
  }, [initialBankSlug, initialChannelHandle, isAnySignedIn, openChannelPage, openMcqMartBankTest, openStudentViewer, openTestSeries]);

  // Countdown timer effect
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // Real-time SSE subscription for student live view
  useEffect(() => {
    if (tab !== 'viewer' || !activeSession) return;
    const es = new EventSource(`/api/public/mcq-studio/sessions/${encodeURIComponent(activeSession.id)}/stream`);
    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as { type?: string; session?: McqSessionDetail };
        if (msg.type === 'snapshot' && msg.session) {
          setActiveSession(msg.session);
        }
      } catch {
        // ignore malformed frame
      }
    };
    return () => es.close();
  }, [tab, activeSession?.id]);

  // Fullscreen & Webcam listeners
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (webcamVideoRef.current && webcamStream) {
      webcamVideoRef.current.srcObject = webcamStream;
    }
    return () => {
      if (webcamStream) {
        for (const track of webcamStream.getTracks()) track.stop();
      }
    };
  }, [webcamStream]);

  const toggleFullscreen = async () => {
    if (!stageRef.current) return;
    if (!document.fullscreenElement) {
      await stageRef.current.requestFullscreen().catch(() => undefined);
    } else {
      await document.exitFullscreen().catch(() => undefined);
    }
  };

  const toggleWebcam = async () => {
    if (webcamStream) {
      for (const track of webcamStream.getTracks()) track.stop();
      setWebcamStream(null);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      setWebcamStream(stream);
    } catch {
      notify('err', 'Camera permission denied or unavailable.');
    }
  };

  const toggleLocalRecording = async () => {
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      recordedChunksRef.current = [];
      const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : 'video/webm';
      const presetName = preferredMime.includes('vp9') ? 'auto-vp9-450k' : 'auto-vp8-450k';
      const recorder = new MediaRecorder(displayStream, {
        mimeType: preferredMime,
        videoBitsPerSecond: 450_000,
        audioBitsPerSecond: 64_000,
      });
      recordingStartedAtRef.current = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const durationSec = Math.max(1, Math.round((Date.now() - recordingStartedAtRef.current) / 1000));
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `mcqcast-compressed-${Date.now()}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        for (const t of displayStream.getTracks()) t.stop();
        setLastRecordedBlob({
          blob,
          durationSec,
          preset: presetName,
          mimeType: 'video/webm',
          title: activeSession?.title ? `${activeSession.title} (Recording)` : `MCQCast Class ${new Date().toLocaleDateString('en-IN')}`,
          subject: activeSession?.subject || 'General',
          sessionId: activeSession?.id ?? null,
        });
        notify('ok', `Auto-compressed recording (${formatStorageBytes(blob.size)}) saved locally! Upload to Cloud anytime.`);
      };
      displayStream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (recorder.state !== 'inactive') {
          recorder.stop();
          setIsRecording(false);
        }
      });
      recorderRef.current = recorder;
      recorder.start(1000);
      setIsRecording(true);
      notify('ok', 'Auto-compressed recording started (450 kbps VP9/VP8 · Ad banner excluded).');
    } catch {
      notify('err', 'Screen recording cancelled or blocked by browser.');
    }
  };

  const handleUploadRecordingToCloud = async (source?: {
    blob: Blob;
    durationSec: number;
    preset: string;
    mimeType: string;
    title: string;
    subject: string;
    sessionId: string | null;
  }) => {
    const target = source ?? lastRecordedBlob;
    if (!target) return;
    if (!isSignedIn) {
      openTeacherAuth('login');
      return;
    }
    setUploadingRecording(true);
    try {
      const res = await fetch('/api/mcq-studio/recordings', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': target.mimeType || 'video/webm',
          'X-Recording-Title': encodeURIComponent(target.title),
          'X-Recording-Subject': encodeURIComponent(target.subject),
          'X-Recording-Session-Id': target.sessionId ?? '',
          'X-Recording-Duration': String(target.durationSec),
          'X-Recording-Original-Bytes': String(target.blob.size),
          'X-Recording-Preset': target.preset,
          'X-Recording-Public': 'true',
        },
        body: target.blob,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not upload recording to cloud.');
      setLastRecordedBlob(null);
      notify('ok', json?.message || 'Recording uploaded to Cloud Storage!');
      await Promise.all([loadAuthenticatedData(), loadCatalog()]);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Cloud upload failed.');
    } finally {
      setUploadingRecording(false);
    }
  };

  const handleOrderStoragePack = async () => {
    if (!isSignedIn) {
      openTeacherAuth('login');
      return;
    }
    if (!storageUtrInput.trim() || storageUtrInput.trim().length < 6) {
      notify('err', 'Enter valid UPI UTR / Transaction ID (min 6 chars).');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>('/api/mcq-studio/storage/order', {
        method: 'POST',
        body: JSON.stringify({ packCode: selectedStoragePack, utrNumber: storageUtrInput.trim() }),
      });
      setStorageUtrInput('');
      notify('ok', res.message);
      void loadAuthenticatedData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Cloud Storage order failed.');
    }
  };

  const handleToggleRecordingVisibility = async (rec: McqRecordingItem) => {
    try {
      await apiRequest(`/api/mcq-studio/recordings/${encodeURIComponent(rec.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublic: !rec.isPublic }),
      });
      notify('ok', rec.isPublic ? 'Recording set to Private.' : 'Recording is now Public on your Channel Page.');
      await Promise.all([loadAuthenticatedData(), loadCatalog()]);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not update visibility.');
    }
  };

  const handleArchiveRecording = async (rec: McqRecordingItem) => {
    try {
      await apiRequest(`/api/mcq-studio/recordings/${encodeURIComponent(rec.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'archived' }),
      });
      if (activeReplayVideo?.id === rec.id) setActiveReplayVideo(null);
      notify('ok', `Archived ${rec.title} and freed ${formatStorageBytes(rec.sizeBytes)}.`);
      await Promise.all([loadAuthenticatedData(), loadCatalog()]);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not archive recording.');
    }
  };

  const openTeacherSession = async (sessionId: string) => {
    if (!isSignedIn) {
      openTeacherAuth('login');
      return;
    }
    try {
      const res = await apiRequest<{ session: McqSessionDetail }>(`/api/mcq-studio/sessions/${encodeURIComponent(sessionId)}/teacher`);
      setActiveSession(res.session);
      setLiveTickerEdit(res.session.tickerText || '');
      setTimerDuration(res.session.timerSeconds || 30);
      setTimeLeft(res.session.timerSeconds || 30);
      setTimerRunning(false);
      setTab('studio');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not open studio controls.');
    }
  };

  const handleBulkImport = (sourceText?: string) => {
    const parsed = parseSmartMcqs(sourceText ?? bulkText);
    if (parsed.length === 0) {
      notify('err', 'Use Pipe format (Question | A | B | C | D | 2 | Explanation) or Q/A/B/C/D/Ans blocks.');
      return;
    }
    setDraftQuestions((prev) => {
      const cleanPrev = prev.filter((q) => q.questionText.trim().length > 0);
      return [...cleanPrev, ...parsed];
    });
    if (!sourceText) setBulkText('');
    notify('ok', `Converted ${parsed.length} MCQs! Ready to save & go live.`);
  };

  const handleFileUpload = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setBulkText(content);
      handleBulkImport(content);
    };
    reader.readAsText(file);
    ev.target.value = '';
  };

  const handleCreateSession = async () => {
    if (!isSignedIn) {
      openTeacherAuth('login');
      return;
    }
    const validQuestions = draftQuestions.filter(
      (q) => q.questionText.trim().length >= 2 && q.options.filter((o) => o.trim()).length >= 2,
    );
    if (!title.trim() || validQuestions.length === 0) {
      notify('err', 'Add a session title and at least 1 complete MCQ.');
      return;
    }
    try {
      const res = await apiRequest<{ session: McqSessionDetail }>('/api/mcq-studio/sessions', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          subject: subject.trim() || 'General',
          description: description.trim(),
          youtubeUrl: youtubeUrl.trim(),
          themeKey,
          tickerText: tickerText.trim(),
          timerSeconds: timerDuration,
          questions: validQuestions.map((q) => ({
            ...q,
            options: q.options.map((o) => o.trim()).filter(Boolean),
          })),
        }),
      });
      setActiveSession(res.session);
      setLiveTickerEdit(res.session.tickerText || '');
      setTitle('');
      setYoutubeUrl('');
      setDescription('');
      setDraftQuestions([{ questionText: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' }]);
      await Promise.all([loadCatalog(), loadAuthenticatedData()]);
      setTab('studio');
      notify('ok', 'Session created! Click "Go Live" to broadcast.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to create session.');
    }
  };

  const handleGoLive = async (sessionId: string) => {
    try {
      const res = await apiRequest<{ session: McqSessionDetail; wallet: McqWallet }>(
        `/api/mcq-studio/sessions/${encodeURIComponent(sessionId)}/start`,
        { method: 'POST' },
      );
      setActiveSession(res.session);
      setWallet(res.wallet);
      await loadCatalog();
      notify('ok', res.session.isFreeTrial ? 'LIVE started (Free Trial: 30 min max)!' : 'LIVE broadcast started!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not start live session.');
    }
  };

  const sendControl = async (payload: Record<string, unknown>) => {
    if (!activeSession) return;
    try {
      const res = await apiRequest<{ session: McqSessionDetail }>(
        `/api/mcq-studio/sessions/${encodeURIComponent(activeSession.id)}/control`,
        { method: 'POST', body: JSON.stringify(payload) },
      );
      setActiveSession(res.session);
      if (payload.action === 'goto') {
        setTimeLeft(timerDuration);
        setTimerRunning(false);
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Live control failed.');
    }
  };

  const handleEndSession = async () => {
    if (!activeSession) return;
    try {
      const res = await apiRequest<{ session: McqSessionDetail; message: string }>(
        `/api/mcq-studio/sessions/${encodeURIComponent(activeSession.id)}/end`,
        { method: 'POST', body: JSON.stringify({ testSeriesPriceInr: Number(endSeriesPriceInr) || 0 }) },
      );
      setActiveSession(res.session);
      await Promise.all([loadCatalog(), loadAuthenticatedData()]);
      notify('ok', res.message || 'Session ended & Test Series auto-published!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not end session.');
    }
  };

  const handleAttachNote = async () => {
    if (!activeSession || !noteTitle.trim() || !noteUrl.trim()) {
      notify('err', 'Enter PDF title and link.');
      return;
    }
    try {
      const res = await apiRequest<{ note: McqNoteItem }>(
        `/api/mcq-studio/sessions/${encodeURIComponent(activeSession.id)}/notes`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: noteTitle.trim(),
            fileUrl: noteUrl.trim(),
            priceInr: Number(notePriceInr) || 0,
          }),
        },
      );
      setActiveSession((prev) => (prev ? { ...prev, notes: [res.note, ...prev.notes] } : prev));
      setNoteTitle('');
      setNoteUrl('');
      setSelectedMartIdForSession('');
      notify('ok', `PDF attached! You keep ${100 - MCQ_PLATFORM_COMMISSION_PERCENT}% (${MCQ_PLATFORM_COMMISSION_PERCENT}% ELTNOY commission).`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not attach PDF.');
    }
  };

  // ================= QUESTION BANK & PDF MART HANDLERS =================
  const handleCreateQbFolder = async () => {
    if (!isSignedIn) {
      openTeacherAuth('login');
      return;
    }
    if (!newFolderName.trim()) {
      notify('err', 'Enter a folder name (e.g., Physics Ch-1).');
      return;
    }
    setQbBusy(true);
    try {
      const res = await apiRequest<{ folder: McqQuestionBankFolder }>('/api/mcq-studio/question-bank/folders', {
        method: 'POST',
        body: JSON.stringify({
          name: newFolderName.trim(),
          subject: newFolderSubject.trim() || 'General',
          description: '',
        }),
      });
      setQbFolders((prev) => [res.folder, ...prev]);
      setSelectedQbFolderId(res.folder.id);
      setImportFolderId((prev) => prev || res.folder.id);
      setSaveToBankFolderId((prev) => prev || res.folder.id);
      setNewFolderName('');
      notify('ok', `Folder "${res.folder.name}" created!`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not create folder.');
    } finally {
      setQbBusy(false);
    }
  };

  const handleDeleteQbFolder = async (folderId: string, folderName: string, silent = false) => {
    if (!silent && !window.confirm(`Delete test "${folderName}" and all its saved questions?`)) return;
    setQbBusy(true);
    try {
      await apiRequest(`/api/mcq-studio/question-bank/folders/${encodeURIComponent(folderId)}`, {
        method: 'DELETE',
      });
      setQbFolders((prev) => {
        const next = prev.filter((f) => f.id !== folderId);
        if (selectedQbFolderId === folderId) setSelectedQbFolderId(next[0]?.id ?? '');
        if (importFolderId === folderId) setImportFolderId(next[0]?.id ?? '');
        if (saveToBankFolderId === folderId) setSaveToBankFolderId(next[0]?.id ?? '');
        return next;
      });
      setQbQuestions((prev) => prev.filter((q) => q.folderId !== folderId));
      setQbQuestionReports((prev) => prev.filter((r) => r.testId !== folderId));
      setMartFolders((prev) =>
        prev.map((mf) => ({
          ...mf,
          testIds: mf.testIds.filter((id) => id !== folderId),
          tests: mf.tests ? mf.tests.filter((t) => t.id !== folderId) : mf.tests,
        })),
      );
      if (!silent) notify('ok', `Test "${folderName}" deleted.`);
    } catch (err) {
      if (!silent) notify('err', err instanceof Error ? err.message : 'Could not delete folder.');
    } finally {
      setQbBusy(false);
    }
  };

  const handleAddQuestionsToBank = async () => {
    if (!selectedQbFolderId) {
      notify('err', 'Select or create a folder first.');
      return;
    }
    const parsed = parseSmartMcqs(qbBulkText);
    if (parsed.length === 0) {
      notify('err', 'Use Pipe format (Question | A | B | C | D | 2 | Explanation) or Q/A/B/C/D/Ans blocks.');
      return;
    }
    setQbBusy(true);
    try {
      const res = await apiRequest<{ savedCount: number; questions: McqBankQuestionItem[] }>(
        `/api/mcq-studio/question-bank/folders/${encodeURIComponent(selectedQbFolderId)}/questions`,
        {
          method: 'POST',
          body: JSON.stringify({ questions: parsed }),
        },
      );
      setQbQuestions((prev) => [...prev, ...res.questions]);
      setQbFolders((prev) =>
        prev.map((f) =>
          f.id === selectedQbFolderId ? { ...f, questionCount: f.questionCount + res.questions.length } : f,
        ),
      );
      setQbBulkText('');
      notify('ok', `Saved ${res.savedCount} MCQs into folder!`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save questions to folder.');
    } finally {
      setQbBusy(false);
    }
  };

  const handleUpdateBankQuestion = async (questionId: string, item: ParsedBankQuestion) => {
    setQbBusy(true);
    try {
      const res = await apiRequest<{ question: McqBankQuestionItem }>(
        `/api/mcq-studio/question-bank/questions/${encodeURIComponent(questionId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(item),
        },
      );
      setQbQuestions((prev) => prev.map((q) => (q.id === questionId ? res.question : q)));
      notify('ok', 'Question updated successfully!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not update question.');
    } finally {
      setQbBusy(false);
    }
  };

  const handleResolveQuestionReport = async (reportId: string) => {
    setQbBusy(true);
    try {
      const res = await apiRequest<{ report: McqQuestionReportItem }>(
        `/api/mcq-studio/question-reports/${encodeURIComponent(reportId)}/resolve`,
        { method: 'PATCH' },
      );
      setQbQuestionReports((prev) => prev.map((r) => (r.id === reportId ? res.report : r)));
      notify('ok', 'Report marked as resolved.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not resolve report.');
    } finally {
      setQbBusy(false);
    }
  };

  const handleDeleteBankQuestion = async (questionId: string) => {
    setQbBusy(true);
    try {
      const target = qbQuestions.find((q) => q.id === questionId);
      await apiRequest(`/api/mcq-studio/question-bank/questions/${encodeURIComponent(questionId)}`, {
        method: 'DELETE',
      });
      setQbQuestions((prev) => prev.filter((q) => q.id !== questionId));
      if (target) {
        setQbFolders((prev) =>
          prev.map((f) =>
            f.id === target.folderId ? { ...f, questionCount: Math.max(0, f.questionCount - 1) } : f,
          ),
        );
      }
      setSelectedImportIds((prev) => {
        if (!prev.has(questionId)) return prev;
        const next = new Set(prev);
        next.delete(questionId);
        return next;
      });
      notify('ok', 'Question removed from folder.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not delete question.');
    } finally {
      setQbBusy(false);
    }
  };

  const handleSaveDraftsToBank = async () => {
    const targetFolderId = saveToBankFolderId || qbFolders[0]?.id || '';
    if (!targetFolderId) {
      notify('err', 'Create a folder in Question Bank first.');
      return;
    }
    const validDrafts = draftQuestions.filter(
      (q) => q.questionText.trim().length > 0 && q.options.filter((o) => o.trim().length > 0).length >= 2,
    );
    if (validDrafts.length === 0) {
      notify('err', 'Add at least 1 valid MCQ before saving to Question Bank.');
      return;
    }
    setQbBusy(true);
    try {
      const res = await apiRequest<{ savedCount: number; questions: McqBankQuestionItem[] }>(
        `/api/mcq-studio/question-bank/folders/${encodeURIComponent(targetFolderId)}/questions`,
        {
          method: 'POST',
          body: JSON.stringify({ questions: validDrafts }),
        },
      );
      setQbQuestions((prev) => [...prev, ...res.questions]);
      setQbFolders((prev) =>
        prev.map((f) =>
          f.id === targetFolderId ? { ...f, questionCount: f.questionCount + res.questions.length } : f,
        ),
      );
      notify('ok', `Saved ${res.savedCount} draft MCQs to Question Bank!`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save drafts to Question Bank.');
    } finally {
      setQbBusy(false);
    }
  };

  const handleImportSelectedFromBank = () => {
    const chosen = qbQuestions.filter((q) => selectedImportIds.has(q.id));
    if (chosen.length === 0) {
      notify('err', 'Select at least one question to import.');
      return;
    }
    const mapped = chosen.map((q) => ({
      questionText: q.questionText,
      options: q.options.length >= 4 ? q.options.slice(0, 4) : [...q.options, '', '', '', ''].slice(0, 4),
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    }));
    setDraftQuestions((prev) => {
      const cleanPrev = prev.filter((q) => q.questionText.trim().length > 0);
      return [...cleanPrev, ...mapped];
    });
    setSelectedImportIds(new Set());
    setShowQbImportModal(false);
    notify('ok', `Imported ${mapped.length} MCQs from Question Bank into your test!`);
  };

  const handleCreatePdfMartItem = async () => {
    if (!isSignedIn) {
      openTeacherAuth('login');
      return;
    }
    if (!martTitle.trim() || !martUrl.trim()) {
      notify('err', 'Enter PDF title and PDF / Google Drive link.');
      return;
    }
    setMartBusy(true);
    try {
      const res = await apiRequest<{ item: McqPdfMartItem }>('/api/mcq-studio/pdf-mart', {
        method: 'POST',
        body: JSON.stringify({
          title: martTitle.trim(),
          subject: martSubject.trim() || 'General',
          description: martDesc.trim(),
          fileUrl: martUrl.trim(),
          priceInr: Math.max(0, Number(martPriceInr) || 0),
        }),
      });
      setPdfMartItems((prev) => [res.item, ...prev]);
      setMartTitle('');
      setMartDesc('');
      setMartUrl('');
      notify('ok', `"${res.item.title}" saved to PDF Mart! You earn ${100 - MCQ_PLATFORM_COMMISSION_PERCENT}% per sale.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save PDF to PDF Mart.');
    } finally {
      setMartBusy(false);
    }
  };

  const handleUploadPdfToMart = async () => {
    if (!isSignedIn) {
      openTeacherAuth('login');
      return;
    }
    if (!martSelectedFile) {
      notify('err', 'Please select a PDF file to upload and auto-compress.');
      return;
    }
    if (!martTitle.trim()) {
      notify('err', 'Enter a title for this PDF.');
      return;
    }
    if (martSelectedFile.size > 150 * 1024 * 1024) {
      notify('err', 'PDF is larger than 150 MB limit.');
      return;
    }
    setMartBusy(true);
    setMartUploadStatus(`Uploading ${formatStorageBytes(martSelectedFile.size)} & running server auto-compressor...`);
    try {
      const qs = new URLSearchParams({
        title: martTitle.trim(),
        subject: martSubject.trim() || 'General',
        description: martDesc.trim(),
        priceInr: String(Math.max(0, Number(martPriceInr) || 0)),
      });
      const resp = await fetch(`/api/mcq-studio/pdf-mart/upload?${qs.toString()}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/pdf',
        },
        body: martSelectedFile,
      });
      const data = (await resp.json().catch(() => ({}))) as {
        item?: McqPdfMartItem;
        error?: string;
        compression?: {
          originalSizeBytes: number;
          compressedSizeBytes: number;
          savedPercent: number;
        };
      };
      if (!resp.ok || !data.item) {
        throw new Error(data.error || `PDF upload failed (${resp.status}).`);
      }
      setPdfMartItems((prev) => [data.item!, ...prev]);
      setMartTitle('');
      setMartDesc('');
      setMartSelectedFile(null);
      const savedPct = data.compression?.savedPercent ?? data.item.compressionRatioPercent ?? 0;
      const origSize = formatStorageBytes(data.compression?.originalSizeBytes ?? data.item.originalSizeBytes ?? 0);
      const compSize = formatStorageBytes(data.compression?.compressedSizeBytes ?? data.item.compressedSizeBytes ?? 0);
      notify(
        'ok',
        savedPct > 0
          ? `"${data.item.title}" auto-compressed from ${origSize} → ${compSize} (${savedPct}% space saved)!`
          : `"${data.item.title}" uploaded & optimized (${compSize}) to PDF Mart!`,
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'PDF upload & compression failed.');
    } finally {
      setMartBusy(false);
      setMartUploadStatus('');
    }
  };

  const handleDeletePdfMartItem = async (itemId: string) => {
    setMartBusy(true);
    try {
      await apiRequest(`/api/mcq-studio/pdf-mart/${encodeURIComponent(itemId)}`, {
        method: 'DELETE',
      });
      setPdfMartItems((prev) => prev.filter((it) => it.id !== itemId));
      if (selectedMartIdForSession === itemId) setSelectedMartIdForSession('');
      notify('ok', 'PDF removed from PDF Mart.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not remove PDF.');
    } finally {
      setMartBusy(false);
    }
  };

  const handleSelectMartForSession = (itemId: string) => {
    setSelectedMartIdForSession(itemId);
    const picked = pdfMartItems.find((it) => it.id === itemId);
    if (!picked) return;
    setNoteTitle(picked.title);
    setNoteUrl(picked.fileUrl);
    setNotePriceInr(String(Math.round(picked.defaultPricePaise) / 100));
  };

  // ================= PHASE 4 HANDLERS (MCQ BANK V2, MCQ MART, PYQ, ANALYTICS) =================
  const handleCreateBankFolderV2 = async (payload: {
    name: string;
    subject: string;
    chapterName: string;
    examLevel: string;
    language: string;
    visibility: McqBankVisibility;
    isFree: boolean;
    priceInr: number;
    category: McqBankCategory;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    allowPyqPurchase: boolean;
    description?: string;
    targetQuestionCount?: number;
    durationMinutes?: number;
    launchAt?: string | null;
    testMode?: 'single' | 'group';
    distributionMode?: 'private' | 'b2b' | 'b2c' | 'both' | 'free';
    b2bSharePercent?: number;
  }) => {
    if (!isSignedIn) {
      openTeacherAuth('login');
      return;
    }
    setQbBusy(true);
    try {
      const res = await apiRequest<{ folder: McqQuestionBankFolder }>('/api/mcq-studio/question-bank/folders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setQbFolders((prev) => [res.folder, ...prev]);
      setSelectedQbFolderId(res.folder.id);
      setImportFolderId((prev) => prev || res.folder.id);
      setSaveToBankFolderId((prev) => prev || res.folder.id);
      notify('ok', `Test "${res.folder.name}" created & saved to Test List!`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not create test.');
    } finally {
      setQbBusy(false);
    }
  };

  const handleAddTaxonomy = async (kind: 'course' | 'subject', name: string) => {
    try {
      const res = await apiRequest<{ courses: string[]; subjects: string[] }>('/api/mcq-studio/taxonomy', {
        method: 'POST',
        body: JSON.stringify({ kind, name }),
      });
      setTeacherCourses(res.courses ?? []);
      setTeacherSubjects(res.subjects ?? []);
      notify('ok', `Saved ${kind === 'course' ? 'Course' : 'Subject'} "${name}" permanently!`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save custom option.');
    }
  };

  const handleCreateMartFolder = async (payload: {
    parentFolderId: string | null;
    name: string;
    description: string;
    iconKey: string;
    logoUrl: string;
    sellB2c: boolean;
    b2cPriceInr: number;
    sellB2b: boolean;
    b2bPriceInr: number;
    isPublished: boolean;
  }) => {
    setMartFolderBusy(true);
    try {
      const res = await apiRequest<{ folders: McqMartFolderItem[] }>('/api/mcq-studio/mart-folders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMartFolders(res.folders ?? []);
      notify('ok', `Folder "${payload.name}" created in Live MCQ Mart!`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not create Mart folder.');
    } finally {
      setMartFolderBusy(false);
    }
  };

  const handleUpdateMartFolder = async (
    folderId: string,
    payload: {
      name?: string;
      description?: string;
      iconKey?: string;
      logoUrl?: string;
      sellB2c?: boolean;
      b2cPriceInr?: number;
      sellB2b?: boolean;
      b2bPriceInr?: number;
      isPublished?: boolean;
    },
  ) => {
    setMartFolderBusy(true);
    try {
      const res = await apiRequest<{ folders: McqMartFolderItem[] }>(
        `/api/mcq-studio/mart-folders/${encodeURIComponent(folderId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      setMartFolders(res.folders ?? []);
      if (payload.isPublished === true) {
        notify('ok', 'Folder published! It is now live on your Channel MCQ Mart page.');
      } else if (payload.isPublished === false) {
        notify('ok', 'Folder unpublished (moved back to Draft).');
      } else {
        notify('ok', 'Folder settings & pricing saved!');
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not update Mart folder.');
    } finally {
      setMartFolderBusy(false);
    }
  };

  const handleDeleteMartFolder = async (folderId: string) => {
    setMartFolderBusy(true);
    try {
      const res = await apiRequest<{ folders: McqMartFolderItem[] }>(
        `/api/mcq-studio/mart-folders/${encodeURIComponent(folderId)}`,
        { method: 'DELETE' },
      );
      setMartFolders(res.folders ?? []);
      notify('ok', 'Folder deleted from Live MCQ Mart.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not delete Mart folder.');
    } finally {
      setMartFolderBusy(false);
    }
  };

  const handleImportTestsToMartFolder = async (folderId: string, testIds: string[]) => {
    setMartFolderBusy(true);
    try {
      const res = await apiRequest<{ folders: McqMartFolderItem[]; erasedTestIds?: string[] }>(
        `/api/mcq-studio/mart-folders/${encodeURIComponent(folderId)}/tests`,
        {
          method: 'POST',
          body: JSON.stringify({ testIds }),
        },
      );
      setMartFolders(res.folders ?? []);
      const erasedSet = new Set(res.erasedTestIds ?? testIds);
      setQbFolders((prev) =>
        prev.map((f) => (erasedSet.has(f.id) ? { ...f, pricePaise: 0, isFree: true } : f)),
      );
      notify('ok', `${testIds.length} test(s) imported into folder! Individual per-test cost auto-erased — folder price now applies.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not import tests.');
    } finally {
      setMartFolderBusy(false);
    }
  };

  const handleRemoveTestFromMartFolder = async (folderId: string, testId: string) => {
    setMartFolderBusy(true);
    try {
      const res = await apiRequest<{ folders: McqMartFolderItem[] }>(
        `/api/mcq-studio/mart-folders/${encodeURIComponent(folderId)}/tests/${encodeURIComponent(testId)}`,
        { method: 'DELETE' },
      );
      setMartFolders(res.folders ?? []);
      notify('ok', 'Test removed from folder.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not remove test.');
    } finally {
      setMartFolderBusy(false);
    }
  };

  const handleUpdateBankFolder = async (
    folderId: string,
    payload: Partial<{
      name: string;
      subject: string;
      chapterName: string;
      examLevel: string;
      language: string;
      visibility: McqBankVisibility;
      isFree: boolean;
      priceInr: number;
      category: McqBankCategory;
      shuffleQuestions: boolean;
      shuffleOptions: boolean;
      isPublished: boolean;
      allowPyqPurchase: boolean;
      description: string;
      targetQuestionCount: number;
      durationMinutes: number;
      launchAt: string | null;
      testMode: 'single' | 'group';
      distributionMode: 'private' | 'b2b' | 'b2c' | 'both' | 'free';
      b2bSharePercent: number;
    }>,
  ) => {
    setQbBusy(true);
    try {
      const res = await apiRequest<{ folder: McqQuestionBankFolder }>(
        `/api/mcq-studio/question-bank/folders/${encodeURIComponent(folderId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      setQbFolders((prev) => prev.map((f) => (f.id === folderId ? res.folder : f)));
      if (payload.isPublished !== undefined) {
        const martList = await apiRequest<{ banks: McqMartBankItem[] }>('/api/mcq-studio/mcq-mart').catch(() => ({ banks: [] }));
        setMcqMartBanks(martList.banks ?? []);
        notify('ok', payload.isPublished ? 'Published to MCQ Mart!' : 'Moved back to Draft.');
      } else {
        notify('ok', 'Bank settings saved.');
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not update bank settings.');
    } finally {
      setQbBusy(false);
    }
  };

  const handleAddBankQuestionsV2 = async (folderId: string, items: ParsedBankQuestion[]) => {
    if (!folderId || items.length === 0) return;
    setQbBusy(true);
    try {
      const res = await apiRequest<{ savedCount: number; questions: McqBankQuestionItem[] }>(
        `/api/mcq-studio/question-bank/folders/${encodeURIComponent(folderId)}/questions`,
        {
          method: 'POST',
          body: JSON.stringify({ questions: items }),
        },
      );
      setQbQuestions((prev) => [...res.questions, ...prev]);
      setQbFolders((prev) =>
        prev.map((f) => (f.id === folderId ? { ...f, questionCount: f.questionCount + res.questions.length } : f)),
      );
      notify('ok', `Saved ${res.savedCount} MCQ(s) to folder!`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save MCQs.');
    } finally {
      setQbBusy(false);
    }
  };

  const handleImportPyqFromMarket = async (sourceFolderId: string) => {
    setQbBusy(true);
    try {
      const res = await apiRequest<{
        importedCount: number;
        folder: McqQuestionBankFolder;
        questions: McqBankQuestionItem[];
      }>(`/api/mcq-studio/question-bank/import-pyq/${encodeURIComponent(sourceFolderId)}`, {
        method: 'POST',
      });
      setQbFolders((prev) => [res.folder, ...prev]);
      setQbQuestions((prev) => [...res.questions, ...prev]);
      setSelectedQbFolderId(res.folder.id);
      notify('ok', `Imported "${res.folder.name}" (${res.importedCount} MCQs) into your Question Bank!`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not import PYQ set.');
    } finally {
      setQbBusy(false);
    }
  };

  const refreshExamAnalytics = async () => {
    try {
      const res = await apiRequest<{
        summary: McqExamAnalyticsSummary;
        attempts: McqExamAnalyticsRow[];
      }>('/api/mcq-studio/exam-analytics');
      setExamAnalyticsSummary(res.summary);
      setExamAnalyticsAttempts(res.attempts ?? []);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not load Exam Analytics.');
    }
  };

  const handleSaveChannel = async () => {
    if (!isSignedIn) {
      openTeacherAuth('login');
      return;
    }
    setSavingChannel(true);
    try {
      const res = await apiRequest<{ channel: McqChannelProfile }>('/api/mcq-studio/channel', {
        method: 'PUT',
        body: JSON.stringify({
          handle: chHandle.trim().toLowerCase(),
          channelName: chName.trim(),
          tagline: chTagline.trim(),
          bio: chBio.trim(),
          youtubeChannelUrl: chYoutubeChannelUrl.trim(),
          youtubeLiveUrl: chYoutubeLiveUrl.trim(),
          bannerTagline: chBannerTagline.trim(),
          accentColor: chAccentColor,
          isPublic: true,
        }),
      });
      setMyChannel(res.channel);
      await loadCatalog();
      notify('ok', `Channel @${res.channel.handle} saved & published!`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save channel.');
    } finally {
      setSavingChannel(false);
    }
  };

  const handleToggleFollow = async (channel: McqChannelProfile) => {
    if (!isAnySignedIn) {
      notify('err', 'Please sign in as a Student or Teacher to Subscribe / Follow this channel.');
      setAuthMode('student');
      setTab('auth');
      return;
    }
    try {
      const res = await apiRequest<{ following: boolean; followerCount: number }>(
        `/api/mcq-studio/channels/${encodeURIComponent(channel.handle)}/follow`,
        { method: 'POST' },
      );
      setFollowingIds((prev) => {
        const next = new Set(prev);
        if (res.following) next.add(channel.userId);
        else next.delete(channel.userId);
        return next;
      });
      setPublicChannels((prev) =>
        prev.map((c) => (c.handle === channel.handle ? { ...c, followerCount: res.followerCount } : c)),
      );
      if (viewedChannel?.handle === channel.handle) {
        setViewedChannel((prev) => (prev ? { ...prev, followerCount: res.followerCount } : prev));
      }
      notify('ok', res.following ? `Subscribed to ${channel.channelName}!` : `Unsubscribed from ${channel.channelName}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not update subscription.');
    }
  };

  const handleRecharge = async () => {
    if (!isSignedIn) {
      openTeacherAuth('login');
      return;
    }
    if (!utrInput.trim() || utrInput.trim().length < 6) {
      notify('err', 'Enter valid UPI UTR / Transaction ID (min 6 chars).');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>('/api/mcq-studio/recharge', {
        method: 'POST',
        body: JSON.stringify({ packCode: selectedPack, utrNumber: utrInput.trim() }),
      });
      setUtrInput('');
      notify('ok', res.message);
      void loadAuthenticatedData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Recharge request failed.');
    }
  };

  const handleRequestPayout = async () => {
    if (!isSignedIn) {
      openTeacherAuth('login');
      return;
    }
    const amt = Number(payoutAmountInr);
    if (!Number.isFinite(amt) || amt < MCQ_MIN_PAYOUT_INR) {
      notify('err', `Minimum payout request is ₹${MCQ_MIN_PAYOUT_INR}.`);
      return;
    }
    if (payoutMethod === 'bank') {
      if (!payoutBankHolder.trim() || !payoutBankAcc.trim() || !payoutBankIfsc.trim()) {
        notify('err', 'Please enter Account Holder Name, Bank Account Number, and IFSC Code.');
        return;
      }
      if (payoutBankAccConfirm.trim() && payoutBankAcc.trim() !== payoutBankAccConfirm.trim()) {
        notify('err', 'Bank Account Number and Confirm Account Number do not match.');
        return;
      }
    } else if (!payoutUpi.trim()) {
      notify('err', 'Please enter a valid UPI ID.');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>('/api/mcq-studio/payouts', {
        method: 'POST',
        body: JSON.stringify({
          amountInr: amt,
          payoutMethod,
          upiId: payoutMethod === 'upi' ? payoutUpi.trim() : '',
          bankAccountHolder: payoutMethod === 'bank' ? payoutBankHolder.trim() : '',
          bankAccountNumber: payoutMethod === 'bank' ? payoutBankAcc.trim() : '',
          bankIfsc: payoutMethod === 'bank' ? payoutBankIfsc.trim().toUpperCase() : '',
        }),
      });
      notify('ok', res.message);
      setPayoutBankAccConfirm('');
      void loadAuthenticatedData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Payout request failed.');
    }
  };


  const activeTheme = MCQ_THEMES.find((t) => t.key === (activeSession?.themeKey ?? themeKey)) ?? MCQ_THEMES[0];
  const currentQ = activeSession?.questions[activeSession.currentQuestionIndex] ?? null;

  // Legacy navItems removed; sidebar uses unified Light-Purple MCQ Mart sub-menu directly.

  const balanceLabel = wallet
    ? wallet.creditsSeconds > 0
      ? `Live Balance: ${formatDurationFromSeconds(wallet.creditsSeconds)}`
      : wallet.freeTrialsRemaining > 0
        ? `Free Trial: ${wallet.freeTrialsRemaining}/${MCQ_FREE_TRIAL_VIDEOS} (${MCQ_FREE_TRIAL_MINUTES}m)`
        : 'Live Balance: 0h 00m'
    : '3 Free Videos (30m each)';

  if (tab === 'explore') {
    return (
      <McqCastHomeFeed
        channels={publicChannels}
        sessions={sessions}
        recordings={publicRecordings}
        testSeries={testSeriesList}
        wallet={wallet}
        followingIds={followingIds}
        teacherAccount={teacherAccount}
        studentAccount={studentAccount}
        isSignedIn={isSignedIn}
        onHomePlatform={onHome}
        onOpenTeacherLogin={() => {
          if (isSignedIn) {
            setTab('dashboard');
            return;
          }
          setAuthMode('login');
          setTab('auth');
        }}
        onOpenStudentLogin={() => {
          if (isSignedIn) {
            setTab('dashboard');
            return;
          }
          if (studentAccount) {
            setTab('explore');
            return;
          }
          setAuthMode('student');
          setTab('auth');
        }}
        onOpenTeacherDashboard={() => setTab(isSignedIn ? 'dashboard' : 'auth')}
        onOpenTeacherStudio={() => setTab(isSignedIn ? 'studio' : 'auth')}
        onOpenWallet={() => setTab(isSignedIn ? 'recharge' : 'auth')}
        onOpenMyChannel={() => {
          if (isSignedIn) setTab('my-channel');
          else openTeacherAuth('login');
        }}
        onOpenRecordings={() => setTab('recordings')}
        onOpenChannel={(handle) => void openChannelPage(handle, true)}
        onOpenSession={(sessionId) => void openStudentViewer(sessionId)}
        onOpenTestSeries={(tsId) => void openTestSeries(tsId)}
        onFollowChannel={(handle) => {
          const ch = publicChannels.find((c) => c.handle === handle);
          if (ch) void handleToggleFollow(ch);
          else if (!isAnySignedIn) {
            setAuthMode('student');
            setTab('auth');
          }
        }}
        onShare={(label, sharePath, text) => void shareLink(label, sharePath, text)}
        onTeacherLogout={() => void handleTeacherLogout()}
        onStudentLogout={() => void handleStudentLogout()}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F3FB] text-slate-900">
      {/* ================= TOP HEADER ================= */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-[#0B1942] hover:bg-slate-100 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> ELTNOY
            </button>
            <McqCastLogo />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSignedIn ? (
              <>
                <button
                  type="button"
                  onClick={() => setTab('recharge')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                >
                  <Clock className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{balanceLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('recharge')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#5B21B6] cursor-pointer"
                >
                  <Wallet className="h-3.5 w-3.5" /> Recharge ₹199
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTab('dashboard')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-[#231059] hover:bg-purple-100 cursor-pointer"
                  >
                    <LayoutDashboard className="h-3.5 w-3.5 text-[#6D28D9]" />
                    <span className="max-w-[120px] truncate">{activeUserName}</span>
                    {teacherAccount && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                          teacherAccount.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : teacherAccount.status === 'rejected'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {teacherAccount.status === 'approved'
                          ? 'Approved'
                          : teacherAccount.status === 'rejected'
                            ? 'Action Needed'
                            : 'Pending'}
                      </span>
                    )}
                  </button>
                  {teacherAccount && (
                    <button
                      type="button"
                      onClick={() => void handleTeacherLogout()}
                      title="Logout"
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </>
            ) : studentAccount ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab('explore')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0B1942] hover:bg-slate-50 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to Feed
                </button>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-extrabold text-teal-900">
                  <Users className="h-3.5 w-3.5 text-teal-600" />
                  <span className="max-w-[110px] truncate">{studentAccount.fullName}</span>
                  <span className="rounded-full bg-teal-100 px-1.5 py-0.5 text-[10px] font-black text-teal-800">
                    {studentAccount.hasActivePass
                      ? 'Pass Active'
                      : `${studentAccount.freeTestsRemaining}/${MCQ_STUDENT_FREE_TESTS} Free`}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleStudentLogout()}
                  title="Student Logout"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : tab === 'auth' ? (
              <button
                type="button"
                onClick={() => setTab('explore')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Radio className="h-3.5 w-3.5 text-[#6D28D9]" /> Public Channels
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openTeacherAuth('login')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1942] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#162B66] cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" /> Teacher Login
                </button>
                <button
                  type="button"
                  onClick={() => openTeacherAuth('register')}
                  className="hidden items-center gap-1.5 rounded-xl border border-[#00B889] bg-emerald-50 px-3 py-2 text-xs font-extrabold text-[#0B1942] hover:bg-emerald-100 sm:inline-flex cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5 text-[#00B889]" /> Register
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Auto Recharge Alert Banner when <= 3600 seconds remaining (or 0 credits + 0 free trials) */}
      {wallet &&
        !studentAccount &&
        ((wallet.creditsSeconds > 0 && wallet.creditsSeconds <= MCQ_LOW_BALANCE_THRESHOLD_SECONDS) ||
          (wallet.creditsSeconds === 0 && wallet.freeTrialsRemaining === 0)) && (
          <div className="border-b border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 px-4 py-2.5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-amber-950">
                <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  {wallet.creditsSeconds === 0
                    ? 'Your free demo classes & live credits are exhausted!'
                    : `Low Live Balance: ${formatDurationFromSeconds(wallet.creditsSeconds)} (${wallet.creditsSeconds.toLocaleString('en-IN')} sec) remaining — under 1 hour!`}
                  {' '}Recharge ₹199 to add 1,08,000 sec (30 hrs) and remove the MCQBoost demo logo.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTab('recharge')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-black text-white shadow-xs hover:bg-amber-700 cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5" /> Recharge ₹199 (30 hrs)
              </button>
            </div>
          </div>
        )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed right-4 top-20 z-50 flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-bold shadow-xl ${
            toast.kind === 'ok' ? 'bg-emerald-700 text-white' : 'bg-rose-700 text-white'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Close toast" className="cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ================= SHELL: TOP WHITE HORIZONTAL TABS + LEFT DARK NAVY SIDEBAR (EXACT REFERENCE MOCKUP) ================= */}
      <div className="flex flex-1 flex-col bg-[#F4F7FC]">
        {/* Top Daily Current Affairs & Latest Updates Ticker Bar (Light Purple Theme) */}
        {isSignedIn && (
          <div className="border-b border-[#DFD1FF] bg-gradient-to-r from-[#F5F0FF] via-white to-[#FAF5FF] shadow-[0_1px_4px_rgba(124,58,237,0.06)]">
            <style>{`@keyframes mcqAffairsScroll { 0% { transform: translateX(0); } 100% { transform: translateX(-50%); } } .mcq-affairs-track { display: flex; width: max-content; animation: mcqAffairsScroll 38s linear infinite; } .mcq-affairs-track:hover { animation-play-state: paused; }`}</style>
            <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-2">
              <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#8B5CF6] px-3 py-1 text-[10.5px] font-black uppercase tracking-wider text-white shadow-2xs">
                  <span className="h-1.5 w-1.5 rounded-full bg-purple-200 animate-pulse" />
                  Daily Current Affairs
                </span>
                <div className="relative min-w-0 flex-1 overflow-hidden">
                  <div className="mcq-affairs-track items-center gap-8 text-xs font-bold text-[#2E1065]">
                    {[
                      'Daily Current Affairs & Exam Alerts: SSC CGL, UPSC CSE, Banking & Railway 2026 Practice Sets Live',
                      'Tip: Use Auto-Synced Chapters & 1 Min/Question Timer in Create Test for faster mock test publishing',
                      'Student Question Reporting is now live — check Test List -> Report to fix any flagged question in 1 click',
                      'MCQ Mart: Bundle chapter tests into folders to auto-apply folder pricing for B2C & B2B buyers',
                      'Daily Current Affairs & Exam Alerts: SSC CGL, UPSC CSE, Banking & Railway 2026 Practice Sets Live',
                      'Tip: Use Auto-Synced Chapters & 1 Min/Question Timer in Create Test for faster mock test publishing',
                      'Student Question Reporting is now live — check Test List -> Report to fix any flagged question in 1 click',
                      'MCQ Mart: Bundle chapter tests into folders to auto-apply folder pricing for B2C & B2B buyers',
                    ].map((headline, i) => (
                      <span key={i} className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#8B5CF6]" />
                        {headline}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setTab('recharge')}
                className="hidden shrink-0 items-center gap-1.5 rounded-xl bg-[#8B5CF6] px-3.5 py-1.5 text-[11px] font-extrabold text-white shadow-xs hover:bg-[#7C3AED] xl:inline-flex cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span>₹199 = 30 Hrs</span>
              </button>
            </div>
          </div>
        )}

        {/* Body Shell: Left Light-Purple Sidebar (with MCQ Mart Sub-Menu) + Workspace */}
        <div className="flex flex-1 flex-col lg:flex-row">
          {isSignedIn && (
            <aside className="relative flex shrink-0 flex-col justify-between overflow-hidden border-r border-[#D8C7FF] bg-gradient-to-b from-[#F5F0FF] via-[#EDE6FF] to-[#E4D9FF] text-[#2E1065] lg:w-56">
              <div className="relative z-10 p-3">
                <nav className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
                  {/* 1. Dashboard */}
                  <button
                    type="button"
                    onClick={() => {
                      setTab('dashboard');
                      if (window.location.pathname !== '/mcq-studio') window.history.pushState({}, '', '/mcq-studio');
                    }}
                    className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-bold transition cursor-pointer ${
                      tab === 'dashboard'
                        ? 'bg-[#8B5CF6] text-white shadow-[0_4px_12px_rgba(139,92,246,0.35)]'
                        : 'text-[#2E1065] hover:bg-[#DDD0FF]/70'
                    }`}
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    <span>Dashboard</span>
                  </button>

                  {/* 2. MCQ Mart (Expandable Sub-Menu: Create Test/MCQ, Test List, Live MCQ Mart — PYQ & Instructions merged into Create Test) */}
                  <div className="shrink-0 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        const isInMartGroup = ['question-bank', 'test-list', 'mcq-mart'].includes(tab);
                        if (isInMartGroup) {
                          setSidebarMcqMartOpen((prev) => !prev);
                        } else {
                          setSidebarMcqMartOpen(true);
                          setTab('mcq-mart');
                          if (window.location.pathname !== '/mcq-studio') window.history.pushState({}, '', '/mcq-studio');
                        }
                      }}
                      className={`flex w-full shrink-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition cursor-pointer ${
                        ['question-bank', 'test-list', 'mcq-mart'].includes(tab)
                          ? 'bg-[#8B5CF6]/15 text-[#5B21B6] border border-[#C4B5FD]'
                          : 'text-[#2E1065] hover:bg-[#DDD0FF]/70'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <BookOpen className="h-4 w-4 text-[#7C3AED]" />
                        <span>MCQ Mart</span>
                      </span>
                      {sidebarMcqMartOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 text-[#6D28D9]" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-[#6D28D9]" />
                      )}
                    </button>

                    {sidebarMcqMartOpen && (
                      <div className="flex gap-1 lg:ml-3 lg:flex-col lg:border-l-2 lg:border-[#C4B5FD] lg:pl-2">
                        {(
                          [
                            { id: 'question-bank' as StudioTab, label: 'MCQ Question Bank', icon: <Folder className="h-3.5 w-3.5" /> },
                            { id: 'test-list' as StudioTab, label: 'Test List', icon: <ListChecks className="h-3.5 w-3.5" /> },
                            { id: 'mcq-mart' as StudioTab, label: 'Live MCQ Mart', icon: <BookOpen className="h-3.5 w-3.5" /> },
                          ] as const
                        ).map((subItem) => {
                          const isSubActive = tab === subItem.id;
                          return (
                            <button
                              key={subItem.id}
                              type="button"
                              onClick={() => {
                                setTab(subItem.id);
                                if (window.location.pathname !== '/mcq-studio') window.history.pushState({}, '', '/mcq-studio');
                              }}
                              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-[11.5px] font-bold transition cursor-pointer ${
                                isSubActive
                                  ? 'bg-[#8B5CF6] text-white shadow-[0_3px_10px_rgba(139,92,246,0.35)]'
                                  : 'text-[#3B0764] hover:bg-[#DDD0FF]/70'
                              }`}
                            >
                              {subItem.icon}
                              <span>{subItem.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 3. Remaining Sidebar Tabs */}
                  {(
                    [
                      { id: 'studio' as StudioTab, label: 'Live Studio', icon: <Tv className="h-4 w-4" /> },
                      { id: 'pdf-mart' as StudioTab, label: 'PDF Mart', icon: <ShoppingBag className="h-4 w-4" /> },
                      { id: 'exam-analytics' as StudioTab, label: 'Analytics', icon: <FileText className="h-4 w-4" /> },
                      { id: 'my-channel' as StudioTab, label: 'My Channel', icon: <Youtube className="h-4 w-4" /> },
                      { id: 'recordings' as StudioTab, label: 'Recordings', icon: <HardDrive className="h-4 w-4" /> },
                      { id: 'earnings' as StudioTab, label: 'Earnings', icon: <IndianRupee className="h-4 w-4" /> },
                      { id: 'recharge' as StudioTab, label: 'Settings & Plan', icon: <Wallet className="h-4 w-4" /> },
                    ] as const
                  ).map((item) => {
                    const isViewingOwnChannel =
                      tab === 'channel-view' && Boolean(teacherAccount && viewedChannel && viewedChannel.userId === teacherAccount.id);
                    const isActive = tab === item.id || (item.id === 'my-channel' && isViewingOwnChannel);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTab(item.id);
                          if (window.location.pathname !== '/mcq-studio') window.history.pushState({}, '', '/mcq-studio');
                        }}
                        className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-bold transition cursor-pointer ${
                          isActive
                            ? 'bg-[#8B5CF6] text-white shadow-[0_4px_12px_rgba(139,92,246,0.35)]'
                            : 'text-[#2E1065] hover:bg-[#DDD0FF]/70'
                        }`}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Soft Light-Purple Wave at Bottom of Left Sidebar */}
              <div className="pointer-events-none relative z-0 hidden h-28 overflow-hidden lg:block">
                <svg viewBox="0 0 220 120" preserveAspectRatio="none" className="absolute bottom-0 left-0 h-full w-full">
                  <path d="M0,75 C70,40 140,105 220,30 L220,120 L0,120 Z" fill="#C4B5FD" opacity="0.8" />
                  <path d="M0,95 C80,65 150,115 220,55 L220,120 L0,120 Z" fill="#A78BFA" opacity="0.9" />
                </svg>
                <p className="relative z-10 px-4 pt-16 text-center text-[10px] font-extrabold text-[#3B0764]">
                  by ELTNOY Technology
                </p>
              </div>
            </aside>
          )}

        {/* Main Content Area */}
        <div className="flex flex-1 flex-col min-w-0">
          {/* Website Ads Monetization Banner (Explicitly Excluded from Recording) */}
          {tab !== 'auth' && tab !== 'question-bank' && (
            <div className="border-b border-purple-200/80 bg-gradient-to-r from-indigo-50 via-purple-50 to-emerald-50 px-4 py-2 sm:px-6">
              <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-black text-[#1B0C47]">
                    <Sparkles className="h-3.5 w-3.5 text-[#6D28D9]" />
                    ELTNOY TECHNOLOGY
                  </span>
                  <span className="rounded-md border border-purple-300 bg-white px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-[#6D28D9]">
                    Advertisement
                  </span>
                  <span className="text-[11px] font-medium text-slate-600">
                    Launch your Coaching Channel on <strong>MCQCast</strong> — 3 Free 30-min classes, ₹199 for 30 hrs!
                  </span>
                </div>
                <span className="text-[10.5px] font-semibold text-slate-500">Excluded from recording</span>
              </div>
            </div>
          )}

          <main
            className={`mx-auto w-full flex-1 px-4 sm:px-6 ${
              tab === 'question-bank'
                ? 'max-w-[1440px] py-5'
                : tab === 'auth'
                  ? 'max-w-6xl flex items-center py-8 sm:py-12'
                  : 'max-w-6xl py-5'
            }`}
          >
            {/* ================= 0A. INSTITUTE & STUDENT AUTH PORTAL ================= */}
            {tab === 'auth' && (() => {
              const pwStrength = getPasswordStrength(regPassword);

              return (
                <div className="mx-auto w-full max-w-5xl overflow-hidden rounded-[28px] border border-slate-200/90 bg-white shadow-xl shadow-slate-900/5 lg:grid lg:grid-cols-12">
                  {/* Left Trust & Quick Start Panel */}
                  <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#081333] via-[#1B144A] to-[#084C3E] p-7 text-white lg:col-span-5 sm:p-8">
                    <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#00C896]/15 blur-3xl" />
                    <div className="pointer-events-none absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-[#7C3AED]/20 blur-3xl" />

                    <div className="relative">
                      <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold tracking-wide text-emerald-200 backdrop-blur-xs">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#00C896]" />
                        Simple Email OTP Onboarding
                      </div>
                      <h1 className="mt-4 text-2xl font-black leading-tight tracking-tight sm:text-[26px]">
                        {authMode === 'student'
                          ? 'Learn & Practice MCQs with Email Login'
                          : 'Launch Your Coaching Channel on MCQCast'}
                      </h1>
                      <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                        {authMode === 'student'
                          ? 'Students always sign in with Email. First-time login verifies via 6-digit Email OTP, then lets you optionally set a password for instant future logins.'
                          : 'Simple institute signup — verify your Email OTP, add your Coaching Name, Address & Logo, and activate instantly with no paperwork or admin wait.'}
                      </p>

                      {/* 3-Point Quick Guide */}
                      <div className="mt-6 space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xs">
                        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                          {authMode === 'student' ? 'How Student Login Works' : 'Instant Institute Activation'}
                        </p>
                        {authMode === 'student' ? (
                          <>
                            <div className="flex items-start gap-3">
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[#00C896]/20 font-mono text-[11px] font-black text-[#00C896]">01</span>
                              <div>
                                <p className="text-xs font-extrabold text-white">First-Time Email 6-Digit OTP</p>
                                <p className="text-[11px] text-slate-300">Enter your email, verify OTP &amp; unlock {MCQ_STUDENT_FREE_TESTS} FREE tests</p>
                              </div>
                            </div>
                            <div className="flex items-start gap-3">
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-purple-400/20 font-mono text-[11px] font-black text-purple-200">02</span>
                              <div>
                                <p className="text-xs font-extrabold text-white">Optional Password Setup</p>
                                <p className="text-[11px] text-slate-300">Create a password after OTP for 1-step Email + Password login</p>
                              </div>
                            </div>
                            <div className="flex items-start gap-3">
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-amber-400/20 font-mono text-[11px] font-black text-amber-200">03</span>
                              <div>
                                <p className="text-xs font-extrabold text-white">₹{MCQ_STUDENT_MONTHLY_PASS_INR}/Month Unlimited Pass</p>
                                <p className="text-[11px] text-slate-300">Recharge after {MCQ_STUDENT_FREE_TESTS} free tests to support your academy</p>
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="flex items-start gap-3">
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[#00C896]/20 font-mono text-[11px] font-black text-[#00C896]">01</span>
                              <div>
                                <p className="text-xs font-extrabold text-white">Verify Email ID via 6-Digit OTP</p>
                                <p className="text-[11px] text-slate-300">Fast verification — no Aadhaar or document hassle</p>
                              </div>
                            </div>
                            <div className="flex items-start gap-3">
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-purple-400/20 font-mono text-[11px] font-black text-purple-200">02</span>
                              <div>
                                <p className="text-xs font-extrabold text-white">Add Institute Name, Address &amp; Logo</p>
                                <p className="text-[11px] text-slate-300">Your branded coaching channel goes live immediately</p>
                              </div>
                            </div>
                            <div className="flex items-start gap-3">
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-amber-400/20 font-mono text-[11px] font-black text-amber-200">03</span>
                              <div>
                                <p className="text-xs font-extrabold text-white">{MCQ_FREE_TRIAL_VIDEOS} Free Demo Videos Included</p>
                                <p className="text-[11px] text-slate-300">MCQBoost demo logo auto-removes when you recharge ₹199</p>
                              </div>
                            </div>
                          </>
                        )}
                      </div>

                      {/* Compact Platform Value Grid */}
                      <div className="mt-5 grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                          <p className="text-xs font-black text-[#00C896]">{MCQ_FREE_TRIAL_VIDEOS} Free Classes</p>
                          <p className="text-[10.5px] text-slate-300">{MCQ_FREE_TRIAL_MINUTES} min each on signup</p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                          <p className="text-xs font-black text-white">₹199 = 30 Hours</p>
                          <p className="text-[10.5px] text-slate-300">1,08,000 live seconds</p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                          <p className="text-xs font-black text-white">90% Revenue Share</p>
                          <p className="text-[10.5px] text-slate-300">PDF Notes &amp; Test Series</p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                          <p className="text-xs font-black text-white">YouTube + Cloud</p>
                          <p className="text-[10.5px] text-slate-300">Channel page &amp; VP9 vault</p>
                        </div>
                      </div>
                    </div>

                    <div className="relative mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-[10.5px] font-semibold text-slate-300">
                      <span className="inline-flex items-center gap-1.5 text-emerald-200">
                        <Lock className="h-3.5 w-3.5" /> Email OTP Secured · Instant Access
                      </span>
                      <span>Powered by ELTNOY Technology</span>
                    </div>
                  </div>

                  {/* Right Interactive Login & Simple Signup Portal */}
                  <div className="flex flex-col justify-between p-6 lg:col-span-7 sm:p-8">
                    <div>
                      {/* Segmented Mode Switcher */}
                      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100/90 p-1">
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('login');
                            setStudentNeedsPasswordSetup(false);
                          }}
                          className={`inline-flex items-center justify-center gap-1 rounded-xl py-2.5 text-[11px] font-black transition cursor-pointer ${
                            authMode === 'login'
                              ? 'bg-[#0B1942] text-white shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <LogIn className="h-3.5 w-3.5" /> Teacher Login
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('register');
                            setStudentNeedsPasswordSetup(false);
                          }}
                          className={`inline-flex items-center justify-center gap-1 rounded-xl py-2.5 text-[11px] font-black transition cursor-pointer ${
                            authMode === 'register'
                              ? 'bg-[#6D28D9] text-white shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <UserPlus className="h-3.5 w-3.5" /> Institute Signup
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuthMode('student')}
                          className={`inline-flex items-center justify-center gap-1 rounded-xl py-2.5 text-[11px] font-black transition cursor-pointer ${
                            authMode === 'student'
                              ? 'bg-[#0D9488] text-white shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Users className="h-3.5 w-3.5" /> Student (Email)
                        </button>
                      </div>

                      {authMode === 'login' ? (
                        <form onSubmit={(e) => void handleTeacherLogin(e)} className="mt-7 space-y-4">
                          <div>
                            <h2 className="text-xl font-black tracking-tight text-[#0B1942]">Institute / Teacher Login</h2>
                            <p className="mt-1 text-xs text-slate-500">
                              Sign in with your registered email and password to open your MCQCast Dashboard &amp; Live Studio.
                            </p>
                          </div>

                          <div>
                            <label className="text-xs font-bold text-slate-700">Email Address *</label>
                            <div className="relative mt-1.5">
                              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                              <input
                                type="email"
                                required
                                value={authEmail}
                                onChange={(e) => setAuthEmail(e.target.value)}
                                placeholder="institute@coaching.com"
                                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-xs font-medium text-slate-900 focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-xs font-bold text-slate-700">Password *</label>
                            <div className="relative mt-1.5">
                              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                              <input
                                type={showLoginPassword ? 'text' : 'password'}
                                required
                                value={authPassword}
                                onChange={(e) => setAuthPassword(e.target.value)}
                                placeholder="Enter your password"
                                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-10 text-xs font-medium text-slate-900 focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => setShowLoginPassword((prev) => !prev)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                              >
                                {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                            </div>
                          </div>

                          <button
                            type="submit"
                            disabled={authBusy}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B1942] to-[#6D28D9] py-2.5 text-xs font-black text-white shadow-sm transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
                          >
                            <LogIn className="h-4 w-4" />
                            {authBusy ? 'Signing In…' : 'Sign In to Teacher Dashboard'}
                          </button>

                          <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-center text-xs text-slate-600">
                            New coaching or educator?{' '}
                            <button
                              type="button"
                              onClick={() => setAuthMode('register')}
                              className="font-extrabold text-[#6D28D9] hover:underline cursor-pointer"
                            >
                              Register Institute (Simple Email OTP) →
                            </button>
                          </div>
                        </form>
                      ) : authMode === 'student' ? (
                        studentNeedsPasswordSetup ? (
                          <form onSubmit={(e) => void handleStudentSetPassword(e)} className="mt-6 space-y-4">
                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4">
                              <div className="flex items-center gap-2 text-emerald-900">
                                <BadgeCheck className="h-5 w-5 shrink-0 text-emerald-600" />
                                <h2 className="text-base font-black">Email Verified! Set a Password (Optional)</h2>
                              </div>
                              <p className="mt-1 text-xs text-emerald-800">
                                Your student account is ready with <strong>{MCQ_STUDENT_FREE_TESTS} FREE tests</strong>. Create a password now so next time you can login directly with Email + Password, or skip and continue!
                              </p>
                            </div>

                            <div>
                              <label className="text-xs font-bold text-slate-700">Create Password (min 6 chars)</label>
                              <div className="relative mt-1.5">
                                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <input
                                  type="password"
                                  required
                                  minLength={6}
                                  value={studentNewPassword}
                                  onChange={(e) => setStudentNewPassword(e.target.value)}
                                  placeholder="Enter new password"
                                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="text-xs font-bold text-slate-700">Confirm Password</label>
                              <input
                                type="password"
                                required
                                minLength={6}
                                value={studentConfirmPassword}
                                onChange={(e) => setStudentConfirmPassword(e.target.value)}
                                placeholder="Re-enter password"
                                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
                              />
                              {studentConfirmPassword && studentConfirmPassword !== studentNewPassword && (
                                <p className="mt-1 text-[10.5px] font-bold text-rose-600">Passwords do not match</p>
                              )}
                            </div>

                            <div className="flex flex-col gap-2 sm:flex-row">
                              <button
                                type="submit"
                                disabled={studentPasswordBusy || studentNewPassword.length < 6 || studentNewPassword !== studentConfirmPassword}
                                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B1942] to-[#0D9488] py-2.5 text-xs font-black text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                              >
                                <Check className="h-4 w-4" />
                                {studentPasswordBusy ? 'Saving Password…' : 'Save Password & Enter MCQCast'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setStudentNeedsPasswordSetup(false);
                                  setTab('explore');
                                }}
                                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Skip for now →
                              </button>
                            </div>
                          </form>
                        ) : (
                          <form
                            onSubmit={(e) =>
                              void (studentAuthMode === 'otp' ? handleVerifyStudentOtp(e) : handleStudentLogin(e))
                            }
                            className="mt-6 space-y-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <h2 className="text-xl font-black tracking-tight text-[#0B1942]">
                                  {studentAuthMode === 'otp' ? 'Student Email OTP Login' : 'Student Password Login'}
                                </h2>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  Get <strong>{MCQ_STUDENT_FREE_TESTS} FREE tests</strong> on first signup · ₹{MCQ_STUDENT_MONTHLY_PASS_INR}/month unlimited pass.
                                </p>
                              </div>
                              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
                                <button
                                  type="button"
                                  onClick={() => setStudentAuthMode('otp')}
                                  className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                                    studentAuthMode === 'otp' ? 'bg-white text-[#0B1942] shadow-xs' : 'text-slate-600'
                                  }`}
                                >
                                  Email OTP
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setStudentAuthMode('password')}
                                  className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                                    studentAuthMode === 'password' ? 'bg-white text-[#0B1942] shadow-xs' : 'text-slate-600'
                                  }`}
                                >
                                  Password
                                </button>
                              </div>
                            </div>

                            {studentAuthMode === 'otp' ? (
                              <>
                                <div>
                                  <label className="text-xs font-bold text-slate-700">Your Name (for first-time students)</label>
                                  <input
                                    value={studentName}
                                    onChange={(e) => setStudentName(e.target.value)}
                                    placeholder="e.g. Aarav Verma"
                                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
                                  />
                                </div>

                                <div>
                                  <label className="text-xs font-bold text-slate-700">Student Email Address *</label>
                                  <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                                    <div className="relative flex-1">
                                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                      <input
                                        type="email"
                                        required
                                        value={studentEmail}
                                        onChange={(e) => setStudentEmail(e.target.value)}
                                        placeholder="student@gmail.com"
                                        className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      disabled={studentOtpBusy || studentOtpCooldown > 0 || !studentEmail.trim()}
                                      onClick={() => void handleSendStudentOtp()}
                                      className="shrink-0 rounded-xl bg-[#0B1942] px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#162B66] disabled:opacity-50 cursor-pointer"
                                    >
                                      {studentOtpBusy
                                        ? 'Sending…'
                                        : studentOtpCooldown > 0
                                          ? `Resend in ${studentOtpCooldown}s`
                                          : studentOtpSent
                                            ? 'Resend OTP'
                                            : 'Send 6-Digit OTP'}
                                    </button>
                                  </div>
                                </div>

                                {studentOtpSent && (
                                  <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3.5">
                                    <label className="text-xs font-bold text-teal-950">Enter 6-Digit Email OTP *</label>
                                    <p className="mt-0.5 text-[11px] text-slate-600">
                                      Sent to <strong>{studentEmail.trim()}</strong> (valid 10 minutes).
                                    </p>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      maxLength={6}
                                      required
                                      value={studentOtpCode}
                                      onChange={(e) => setStudentOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                      placeholder="000000"
                                      className="mt-2 w-full rounded-xl border border-teal-300 bg-white px-4 py-2.5 text-center font-mono text-base font-black tracking-[0.45em] text-[#0B1942] focus:border-teal-600 focus:outline-none"
                                    />
                                  </div>
                                )}

                                <button
                                  type="submit"
                                  disabled={studentOtpBusy || !studentOtpSent || studentOtpCode.length !== 6}
                                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B1942] to-[#0D9488] py-2.5 text-xs font-black text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                                >
                                  <BadgeCheck className="h-4 w-4" />
                                  {studentOtpBusy ? 'Verifying OTP…' : 'Verify Email OTP & Continue'}
                                </button>
                                <p className="text-center text-[11px] text-slate-500">
                                  First-time login verifies via Email OTP · Option to create password right after
                                </p>
                              </>
                            ) : (
                              <>
                                <div>
                                  <label className="text-xs font-bold text-slate-700">Student Email Address *</label>
                                  <div className="relative mt-1.5">
                                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                    <input
                                      type="email"
                                      required
                                      value={studentEmail}
                                      onChange={(e) => setStudentEmail(e.target.value)}
                                      placeholder="student@gmail.com"
                                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
                                    />
                                  </div>
                                </div>

                                <div>
                                  <label className="text-xs font-bold text-slate-700">Password *</label>
                                  <div className="relative mt-1.5">
                                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                    <input
                                      type="password"
                                      required
                                      value={studentPassword}
                                      onChange={(e) => setStudentPassword(e.target.value)}
                                      placeholder="Enter your password"
                                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
                                    />
                                  </div>
                                </div>

                                <button
                                  type="submit"
                                  disabled={authBusy}
                                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B1942] to-[#0D9488] py-2.5 text-xs font-black text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                                >
                                  <LogIn className="h-4 w-4" />
                                  {authBusy ? 'Signing In…' : 'Login with Email & Password'}
                                </button>
                                <p className="text-center text-[11px] text-slate-500">
                                  First time here or forgot password?{' '}
                                  <button
                                    type="button"
                                    onClick={() => setStudentAuthMode('otp')}
                                    className="font-bold text-teal-700 hover:underline cursor-pointer"
                                  >
                                    Login with Email OTP →
                                  </button>
                                </p>
                              </>
                            )}
                          </form>
                        )
                      ) : (
                        <form onSubmit={(e) => void handleTeacherRegister(e)} className="mt-5 space-y-3.5">
                          <div>
                            <h2 className="text-lg font-black tracking-tight text-[#0B1942]">Simple Institute / Teacher Registration</h2>
                            <p className="text-[11.5px] text-slate-500">
                              Verify Email OTP &amp; fill basic institute details — instant activation with 3 FREE demo videos.
                            </p>
                          </div>

                          {/* First Name & Last Name */}
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="text-xs font-bold text-slate-700">First Name *</label>
                              <input
                                required
                                value={regFirstName}
                                onChange={(e) => setRegFirstName(e.target.value)}
                                placeholder="e.g. Rahul"
                                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="text-xs font-bold text-slate-700">Last Name *</label>
                              <input
                                required
                                value={regLastName}
                                onChange={(e) => setRegLastName(e.target.value)}
                                placeholder="e.g. Sharma"
                                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                              />
                            </div>
                          </div>

                          {/* Mobile Number & Coaching/Institute Name */}
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="text-xs font-bold text-slate-700">Mobile Number *</label>
                              <div className="relative mt-1">
                                <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                <input
                                  required
                                  value={regPhone}
                                  onChange={(e) => setRegPhone(e.target.value)}
                                  placeholder="+91 98XXXXXXXX"
                                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-xs focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="text-xs font-bold text-slate-700">Coaching / Institute Name *</label>
                              <input
                                required
                                value={regChannelName}
                                onChange={(e) => setRegChannelName(e.target.value)}
                                placeholder="e.g. Aarohan Academy"
                                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                              />
                            </div>
                          </div>

                          {/* Email ID + Email OTP */}
                          <div className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-3.5 space-y-2.5">
                            <label className="text-xs font-bold text-slate-700">Email ID &amp; OTP Verification *</label>
                            <div className="flex flex-col gap-2 sm:flex-row">
                              <div className="relative flex-1">
                                <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                <input
                                  type="email"
                                  required
                                  value={regEmail}
                                  onChange={(e) => {
                                    setRegEmail(e.target.value);
                                    if (regEmailVerified) {
                                      setRegEmailVerified(false);
                                      setRegEmailToken('');
                                    }
                                  }}
                                  placeholder="institute@coaching.com"
                                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-[#6D28D9] focus:outline-none"
                                />
                              </div>
                              <button
                                type="button"
                                disabled={regOtpBusy || regOtpCooldown > 0 || !regEmail.trim() || regEmailVerified}
                                onClick={() => void handleSendEmailOtp()}
                                className="shrink-0 rounded-xl bg-[#0B1942] px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-[#162B66] disabled:opacity-50 cursor-pointer"
                              >
                                {regEmailVerified
                                  ? 'Verified ✓'
                                  : regOtpBusy
                                    ? 'Sending…'
                                    : regOtpCooldown > 0
                                      ? `Resend (${regOtpCooldown}s)`
                                      : regOtpSent
                                        ? 'Resend OTP'
                                        : 'Send OTP'}
                              </button>
                            </div>

                            {regOtpSent && !regEmailVerified && (
                              <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  maxLength={6}
                                  value={regOtpCode}
                                  onChange={(e) => setRegOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                  placeholder="Enter 6-digit OTP"
                                  className="flex-1 rounded-xl border border-purple-300 bg-white px-3.5 py-2 text-center font-mono text-sm font-black tracking-[0.35em] text-[#0B1942] focus:border-[#6D28D9] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={regOtpBusy || regOtpCode.length !== 6}
                                  onClick={() => void handleVerifyEmailOtp()}
                                  className="shrink-0 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                >
                                  {regOtpBusy ? 'Verifying…' : 'Verify OTP'}
                                </button>
                              </div>
                            )}

                            {regEmailVerified && (
                              <div className="flex items-center gap-2 text-[11.5px] font-bold text-emerald-700">
                                <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                                <span>Email ID verified via 6-digit OTP!</span>
                              </div>
                            )}
                          </div>

                          {/* Address */}
                          <div>
                            <label className="text-xs font-bold text-slate-700">Coaching / Institute Address *</label>
                            <input
                              required
                              value={regAddress}
                              onChange={(e) => setRegAddress(e.target.value)}
                              placeholder="e.g. Vijay Nagar, Indore, Madhya Pradesh"
                              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                            />
                          </div>

                          {/* Institute Logo Upload */}
                          <div>
                            <label className="text-xs font-bold text-slate-700">Institute Logo (PNG / JPG)</label>
                            <div className="mt-1 flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-2.5">
                              {regLogoUrl ? (
                                <img
                                  src={regLogoUrl}
                                  alt="Institute Logo Preview"
                                  className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1"
                                />
                              ) : (
                                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-purple-100 text-[#6D28D9]">
                                  <Upload className="h-5 w-5" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#0B1942] shadow-xs ring-1 ring-slate-200 hover:bg-slate-50">
                                  <Upload className="h-3.5 w-3.5" />
                                  {regLogoUrl ? 'Change Logo' : 'Upload Institute Logo'}
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/gif"
                                    onChange={handleLogoFileSelect}
                                    className="hidden"
                                  />
                                </label>
                                <p className="mt-1 truncate text-[10.5px] text-slate-500">
                                  {regLogoName || 'Optional · Auto-resized for your channel & videos'}
                                </p>
                              </div>
                              {regLogoUrl && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRegLogoUrl('');
                                    setRegLogoName('');
                                  }}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                  title="Remove logo"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Password & Confirm Password */}
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="text-xs font-bold text-slate-700">Create Password * (min 6 chars)</label>
                              <div className="relative mt-1">
                                <input
                                  type={showRegPassword ? 'text' : 'password'}
                                  required
                                  minLength={6}
                                  value={regPassword}
                                  onChange={(e) => setRegPassword(e.target.value)}
                                  placeholder="Minimum 6 characters"
                                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-3 pr-9 text-xs focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowRegPassword((prev) => !prev)}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                >
                                  {showRegPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                </button>
                              </div>
                              {regPassword && (
                                <div className="mt-1 flex items-center gap-2">
                                  <div className="flex flex-1 gap-1">
                                    {[1, 2, 3, 4].map((lvl) => (
                                      <span
                                        key={lvl}
                                        className={`h-1 flex-1 rounded-full ${pwStrength.score >= lvl ? pwStrength.color : 'bg-slate-200'}`}
                                      />
                                    ))}
                                  </div>
                                  <span className="text-[10px] font-bold text-slate-600">{pwStrength.label}</span>
                                </div>
                              )}
                            </div>
                            <div>
                              <label className="text-xs font-bold text-slate-700">Confirm Password *</label>
                              <input
                                type={showRegPassword ? 'text' : 'password'}
                                required
                                minLength={6}
                                value={regConfirmPassword}
                                onChange={(e) => setRegConfirmPassword(e.target.value)}
                                placeholder="Re-enter password"
                                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                              />
                              {regConfirmPassword && regConfirmPassword !== regPassword && (
                                <p className="mt-1 text-[10.5px] font-bold text-rose-600">Passwords do not match</p>
                              )}
                            </div>
                          </div>

                          <button
                            type="submit"
                            disabled={
                              authBusy ||
                              !regEmailVerified ||
                              !regFirstName.trim() ||
                              !regLastName.trim() ||
                              !regChannelName.trim() ||
                              regAddress.trim().length < 3 ||
                              regPassword.length < 6 ||
                              regPassword !== regConfirmPassword
                            }
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B1942] to-[#6D28D9] py-2.5 text-xs font-black text-white shadow-sm transition hover:opacity-95 disabled:opacity-45 cursor-pointer"
                          >
                            <UserPlus className="h-4 w-4" />
                            {authBusy ? 'Creating Institute Account…' : 'Create Institute Account Instantly'}
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ================= 0B. DEDICATED TEACHER DASHBOARD ================= */}
            {tab === 'dashboard' && isSignedIn && (
              <div className="space-y-6">
                {/* Header & Approval Status Banner */}
                <section className="rounded-3xl bg-gradient-to-r from-[#0B1942] via-[#26125E] to-[#0A5A46] p-6 text-white shadow-md">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-emerald-200">
                          <LayoutDashboard className="h-3.5 w-3.5" />
                          MCQCast Teacher Dashboard
                        </span>
                        {teacherAccount?.emailVerified && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-1 text-[10.5px] font-bold text-emerald-200">
                            <BadgeCheck className="h-3.5 w-3.5" /> Email OTP Verified
                          </span>
                        )}
                        {teacherAccount?.aadhaarLast4 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 font-mono text-[10.5px] font-bold text-purple-100">
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" /> KYC: XXXX {teacherAccount.aadhaarLast4}
                          </span>
                        )}
                      </div>
                      <h1 className="mt-2 text-2xl font-black">Welcome, {activeUserName}</h1>
                      <p className="mt-1 text-xs text-slate-200">
                        {teacherAccount ? (
                          <>
                            <strong>{teacherAccount.channelName}</strong> · {teacherAccount.email} · {teacherAccount.subject || 'General'}
                          </>
                        ) : (
                          <>Signed in via ELTNOY Portal · Powered by ELTNOY Technology</>
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void loadTeacherMe();
                          void loadAuthenticatedData();
                          notify('ok', 'Dashboard status refreshed!');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-white/20 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Refresh Status
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('studio')}
                        className="rounded-xl bg-[#00C896] px-4 py-2 text-xs font-black text-[#0B1942] hover:bg-emerald-300 cursor-pointer"
                      >
                        Open Teaching Studio
                      </button>
                    </div>
                  </div>
                </section>

                {/* Admin Approval Status Card (for standalone teacher accounts) */}
                {teacherAccount && teacherAccount.status === 'pending_approval' && (
                  <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-amber-300 bg-amber-50 p-5">
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 rounded-xl bg-amber-200/70 p-2 text-amber-900">
                        <Mail className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="text-sm font-black text-amber-950">
                          Admin Approval Pending — Email Request Sent to ELTNOY Super Admin
                        </h2>
                        <p className="mt-1 text-xs text-amber-900/90">
                          Your teacher onboarding request from <strong>{teacherAccount.email}</strong> has been forwarded to the ELTNOY Admin via email.
                          You can already build MCQ decks, set up your Channel Page, and upload notes. <strong>Go Live</strong> unlocks automatically as soon as Admin approves (you&apos;ll also get an email).
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadTeacherMe()}
                      className="rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-amber-950 cursor-pointer"
                    >
                      Check Approval Status
                    </button>
                  </div>
                )}

                {teacherAccount && teacherAccount.status === 'approved' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-4">
                    <div className="flex items-center gap-3">
                      <ShieldCheck className="h-6 w-6 text-emerald-600" />
                      <div>
                        <h2 className="text-sm font-black text-emerald-950">Approved Educator — Ready to Go Live!</h2>
                        <p className="text-xs text-emerald-800">
                          Your channel is verified by ELTNOY Super Admin. You can start live classes, broadcast on YouTube, and publish public replays.
                        </p>
                      </div>
                    </div>
                    {myChannel && (
                      <button
                        type="button"
                        onClick={() => void openChannelPage(myChannel.handle)}
                        className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        View Public Channel
                      </button>
                    )}
                  </div>
                )}

                {teacherAccount && teacherAccount.status === 'rejected' && (
                  <div className="space-y-4 rounded-2xl border border-rose-300 bg-rose-50 p-5">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                      <div>
                        <h2 className="text-sm font-black text-rose-950">Admin Requested Changes Before Approval</h2>
                        <p className="mt-1 text-xs text-rose-800">
                          {teacherAccount.adminNote || 'Please update your channel details below and re-submit your request.'}
                        </p>
                      </div>
                    </div>
                    <form onSubmit={(e) => void handleTeacherResubmit(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        value={resubmitChannelName}
                        onChange={(e) => setResubmitChannelName(e.target.value)}
                        placeholder="Channel / Coaching Name"
                        className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        value={resubmitSubject}
                        onChange={(e) => setResubmitSubject(e.target.value)}
                        placeholder="Primary Subject"
                        className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        value={resubmitPhone}
                        onChange={(e) => setResubmitPhone(e.target.value)}
                        placeholder="Mobile / WhatsApp"
                        className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        value={resubmitBio}
                        onChange={(e) => setResubmitBio(e.target.value)}
                        placeholder="Short Bio / Teaching Credentials"
                        className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={resubmitBusy}
                        className="rounded-xl bg-rose-700 py-2.5 text-xs font-black text-white hover:bg-rose-800 disabled:opacity-50 sm:col-span-2 cursor-pointer"
                      >
                        {resubmitBusy ? 'Re-submitting & Emailing Admin…' : 'Update Profile & Re-submit to Admin'}
                      </button>
                    </form>
                  </div>
                )}

                {/* 4 KPI Cards */}
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
                    <p className="text-[11px] font-bold text-slate-500">Free Trial Videos</p>
                    <p className="mt-1 text-2xl font-black text-emerald-700">
                      {wallet ? `${wallet.freeTrialsRemaining} / ${MCQ_FREE_TRIAL_VIDEOS}` : `3 / ${MCQ_FREE_TRIAL_VIDEOS}`}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{MCQ_FREE_TRIAL_MINUTES} min per free class</p>
                  </div>
                  <div className="rounded-2xl border border-purple-200 bg-white p-4 shadow-xs">
                    <p className="text-[11px] font-bold text-slate-500">Paid Live Balance</p>
                    <p className="mt-1 text-2xl font-black text-[#6D28D9]">
                      {formatDurationFromSeconds(wallet?.creditsSeconds ?? 0)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {(wallet?.creditsSeconds ?? 0).toLocaleString('en-IN')} sec remaining
                    </p>
                  </div>
                  <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-xs">
                    <p className="text-[11px] font-bold text-slate-500">Cloud Video Storage</p>
                    <p className="mt-1 text-2xl font-black text-[#0B1942]">
                      {formatStorageBytes(wallet?.storageUsedBytes ?? 0)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Quota: {formatStorageBytes(wallet?.storageQuotaBytes ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-xs">
                    <p className="text-[11px] font-bold text-slate-500">Wallet 1 · PDF Earnings</p>
                    <p className="mt-1 text-2xl font-black text-amber-700">
                      {formatInrFromPaise(payoutSummary?.pdfEarningsPaise ?? wallet?.earningsPaise ?? 0)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">Min payout ₹{MCQ_MIN_PAYOUT_INR} · 90% share</p>
                  </div>
                  <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4 shadow-xs">
                    <p className="text-[11px] font-bold text-teal-800">Wallet 2 · Test Series Share</p>
                    <p className="mt-1 text-2xl font-black text-teal-700">
                      {formatInrFromPaise(payoutSummary?.wallet2TestPaise ?? wallet?.wallet2TestPaise ?? 0)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-teal-700">Paid student test revenue share</p>
                  </div>
                </div>

                {/* Quick Launch Studio Cards */}
                <section>
                  <h2 className="mb-3 text-base font-black text-[#0B1942]">Quick Studio Actions</h2>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => setTab('converter')}
                      className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-[#6D28D9] cursor-pointer"
                    >
                      <div className="rounded-xl bg-purple-100 p-2.5 text-[#6D28D9]">
                        <FileUp className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-[#0B1942]">1. Create MCQ Class</p>
                        <p className="mt-0.5 text-xs text-slate-500">Paste bulk MCQs or upload .txt/.csv to build your deck.</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab('studio')}
                      className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-emerald-500 cursor-pointer"
                    >
                      <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-700">
                        <Tv className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-[#0B1942]">2. Launch Teaching Studio</p>
                        <p className="mt-0.5 text-xs text-slate-500">Go Live on YouTube, timer, camera overlay &amp; local recording.</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab('my-channel')}
                      className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-rose-400 cursor-pointer"
                    >
                      <div className="rounded-xl bg-rose-100 p-2.5 text-rose-600">
                        <Youtube className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-[#0B1942]">3. Customize Channel Page</p>
                        <p className="mt-0.5 text-xs text-slate-500">Set your @handle, YouTube Live player &amp; cover banner.</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab('recordings')}
                      className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-indigo-400 cursor-pointer"
                    >
                      <div className="rounded-xl bg-indigo-100 p-2.5 text-indigo-700">
                        <HardDrive className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-[#0B1942]">Recordings &amp; Cloud Vault</p>
                        <p className="mt-0.5 text-xs text-slate-500">Auto-compressed replays &amp; 10GB / 50GB / 200GB storage packs.</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab('recharge')}
                      className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-[#6D28D9] cursor-pointer"
                    >
                      <div className="rounded-xl bg-violet-100 p-2.5 text-[#6D28D9]">
                        <Wallet className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-[#0B1942]">Recharge ₹199 (30 Hours)</p>
                        <p className="mt-0.5 text-xs text-slate-500">Add 1,08,000 live seconds via UPI UTR verification.</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab('earnings')}
                      className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-amber-400 cursor-pointer"
                    >
                      <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700">
                        <IndianRupee className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-[#0B1942]">Earnings &amp; Payouts</p>
                        <p className="mt-0.5 text-xs text-slate-500">Track PDF sales (90% yours) and withdraw at ₹{MCQ_MIN_PAYOUT_INR}+.</p>
                      </div>
                    </button>
                  </div>
                </section>

                {/* My Recent Sessions */}
                {mySessions.length > 0 && (
                  <section className="rounded-3xl border border-slate-200 bg-white p-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-black text-[#0B1942]">My Recent MCQ Classes ({mySessions.length})</h2>
                      <button
                        type="button"
                        onClick={() => setTab('converter')}
                        className="text-xs font-extrabold text-[#6D28D9] hover:underline cursor-pointer"
                      >
                        + New Class
                      </button>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      {mySessions.slice(0, 6).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => void openTeacherSession(s.id)}
                          className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-left hover:border-purple-300 cursor-pointer"
                        >
                          <div>
                            <p className="text-xs font-extrabold text-[#0B1942]">{s.title}</p>
                            <p className="text-[11px] text-slate-500">
                              {s.subject} · {s.questionCount} MCQs
                            </p>
                          </div>
                          <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-[#5B21B6]">
                            {s.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* ================= 1. EXPLORE: CHANNELS, LIVE & TEST SERIES (replaced by McqCastHomeFeed) ================= */}
            {false && (
              <div className="space-y-6">
                {/* Hero */}
                <section className="rounded-3xl bg-gradient-to-r from-[#0B1942] via-[#26125E] to-[#0A5A46] p-6 text-white shadow-md sm:p-7">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="max-w-2xl">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-emerald-200">
                        <Sparkles className="h-3.5 w-3.5" />
                        MCQCast · Powered by ELTNOY Technology
                      </span>
                      <h1 className="mt-2.5 text-2xl font-black tracking-tight sm:text-3xl">
                        Create Your Teaching Channel, Go Live on YouTube &amp; Sell Notes
                      </h1>
                      <p className="mt-2 text-xs leading-relaxed text-slate-200 sm:text-sm">
                        Start with <strong>{MCQ_FREE_TRIAL_VIDEOS} FREE videos ({MCQ_FREE_TRIAL_MINUTES} min each · {MCQ_FREE_TRIAL_SECONDS.toLocaleString('en-IN')} sec)</strong>.
                        Recharge <strong>₹199 for 1,08,000 sec (30 hours)</strong>. Build a Facebook-style Channel Page where students
                        subscribe, watch your YouTube Live player, share classes/tests, and buy your PDF notes ({MCQ_PLATFORM_COMMISSION_PERCENT}% commission, ₹{MCQ_MIN_PAYOUT_INR} min payout).
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => (isSignedIn ? setTab('dashboard') : openTeacherAuth('login'))}
                        className="rounded-xl bg-[#00C896] px-5 py-3 text-xs font-black text-[#0B1942] hover:bg-emerald-300 cursor-pointer"
                      >
                        {isSignedIn ? 'Open Teacher Dashboard' : 'Teacher Login'}
                      </button>
                      <button
                        type="button"
                        onClick={() => (isSignedIn ? setTab('my-channel') : openTeacherAuth('register'))}
                        className="rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-xs font-extrabold text-white hover:bg-white/20 cursor-pointer"
                      >
                        {isSignedIn ? 'My Channel Page' : 'Register as Teacher'}
                      </button>
                    </div>
                  </div>
                </section>

                {/* Educator Channels Directory */}
                <section>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-base font-black text-[#0B1942] sm:text-lg">
                      <Users className="h-5 w-5 text-[#00B889]" />
                      Educator Channels
                    </h2>
                    <button
                      type="button"
                      onClick={() => (isSignedIn ? setTab('my-channel') : openTeacherAuth('register'))}
                      className="text-xs font-extrabold text-[#6D28D9] hover:underline cursor-pointer"
                    >
                      + Create Your Channel
                    </button>
                  </div>
                  {publicChannels.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
                      <p className="text-xs font-bold text-slate-700">Be the first educator to publish a Channel Page on MCQCast!</p>
                      <button
                        type="button"
                        onClick={() => (isSignedIn ? setTab('my-channel') : openTeacherAuth('register'))}
                        className="mt-2.5 rounded-xl bg-[#0B1942] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                      >
                        Register &amp; Create Channel
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {publicChannels.map((ch) => {
                        const isFollowing = followingIds.has(ch.userId);
                        return (
                          <div key={ch.userId} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:shadow-md">
                            <div className="h-14 w-full" style={{ background: `linear-gradient(135deg, ${ch.accentColor || '#0B1942'}, #00B889)` }} />
                            <div className="-mt-6 px-4 pb-4">
                              <div className="flex items-end justify-between gap-2">
                                <div className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-white bg-[#0B1942] text-sm font-black text-emerald-300 shadow">
                                  {ch.channelName.slice(0, 2).toUpperCase()}
                                </div>
                                {ch.liveSessionId && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-black text-white">
                                    <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" /> LIVE
                                  </span>
                                )}
                              </div>
                              <h3 className="mt-2 text-sm font-black text-[#0B1942]">{ch.channelName}</h3>
                              <p className="text-[11px] font-semibold text-slate-500">
                                @{ch.handle} · {ch.followerCount} Subscribers · {ch.sessionCount ?? 0} Classes
                              </p>
                              {ch.tagline && <p className="mt-1 line-clamp-2 text-xs text-slate-600">{ch.tagline}</p>}
                              <div className="mt-3 flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => void openChannelPage(ch.handle)}
                                  className="flex-1 rounded-xl bg-[#0B1942] py-2 text-xs font-extrabold text-white hover:bg-[#182B64] cursor-pointer"
                                >
                                  Open Channel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleFollow(ch)}
                                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer ${
                                    isFollowing
                                      ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                                      : 'bg-[#6D28D9] text-white hover:bg-[#5B21B6]'
                                  }`}
                                >
                                  {isFollowing ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
                                  {isFollowing ? 'Subscribed' : 'Subscribe'}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Live & Recent Classes */}
                <section>
                  <h2 className="mb-3 flex items-center gap-2 text-base font-black text-[#0B1942] sm:text-lg">
                    <CircleDot className="h-5 w-5 text-rose-600" />
                    Live &amp; Recent MCQ Classes
                  </h2>
                  {loading ? (
                    <p className="text-xs text-slate-500">Loading classes…</p>
                  ) : sessions.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                      <p className="text-sm font-bold text-slate-700">No live classes yet.</p>
                      <button
                        type="button"
                        onClick={() => (isSignedIn ? setTab('converter') : openTeacherAuth('register'))}
                        className="mt-3 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                      >
                        Create First MCQ Class
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {sessions.map((s) => (
                        <div key={s.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                                  s.status === 'live'
                                    ? 'bg-rose-100 text-rose-700'
                                    : s.status === 'ended'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {s.status === 'live' && <span className="h-1.5 w-1.5 rounded-full bg-rose-600 animate-pulse" />}
                                {s.status}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500">{s.subject}</span>
                            </div>
                            <h3 className="mt-2 line-clamp-2 text-sm font-extrabold text-[#0B1942]">{s.title}</h3>
                            <p className="mt-1 text-xs text-slate-500">
                              By <span className="font-semibold text-slate-700">{s.teacherName}</span> · {s.questionCount} MCQs · {s.noteCount} PDFs
                            </p>
                          </div>
                          <div className="mt-4 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => void openStudentViewer(s.id)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#6D28D9] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#5B21B6] cursor-pointer"
                            >
                              <Play className="h-3.5 w-3.5" />
                              {s.status === 'live' ? 'Join Live' : 'Open Class'}
                            </button>
                            <button
                              type="button"
                              title="Share Class"
                              onClick={() =>
                                void shareLink(
                                  'Class',
                                  `/mcq-studio?session=${encodeURIComponent(s.id)}`,
                                  `Join "${s.title}" live MCQ class by ${s.teacherName} on MCQCast (Powered by ELTNOY Technology):`,
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Auto-Generated Test Series */}
                {testSeriesList.length > 0 && (
                  <section>
                    <h2 className="mb-3 flex items-center gap-2 text-base font-black text-[#0B1942] sm:text-lg">
                      <BookOpen className="h-5 w-5 text-[#00B889]" />
                      Test Series (Shareable)
                    </h2>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {testSeriesList.map((ts) => (
                        <div key={ts.id} className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            {ts.subject} · {ts.questionCount} Qs
                          </span>
                          <h3 className="mt-2 text-sm font-extrabold text-[#0B1942]">{ts.title}</h3>
                          <p className="mt-1 text-xs text-slate-500">By {ts.teacherName}</p>
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <span className="text-sm font-black text-emerald-700">
                              {ts.pricePaise > 0 ? formatInrFromPaise(ts.pricePaise) : 'Free'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void shareLink(
                                    'Test Series',
                                    `/mcq-studio?test=${encodeURIComponent(ts.id)}`,
                                    `Attempt "${ts.title}" (${ts.questionCount} MCQs) on MCQCast (Powered by ELTNOY Technology):`,
                                  )
                                }
                                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                title="Share Test"
                              >
                                <Share2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void openTestSeries(ts.id)}
                                className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                Attempt
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* ================= 2. FACEBOOK-STYLE CHANNEL PAGE ================= */}
            {tab === 'channel-view' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-2">
                  {teacherAccount && viewedChannel && teacherAccount.id === viewedChannel.userId && (
                    <button
                      type="button"
                      onClick={() => setTab('my-channel')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#5B21B6] cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" /> Back to My Channel
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTab('explore')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#0B1942] hover:bg-slate-50 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Back to MCQCast Feed
                  </button>
                </div>
                {channelLoading || !viewedChannel ? (
                  <p className="text-sm text-slate-500">Loading channel…</p>
                ) : (
                  <>
                    {/* Cover & Profile Header */}
                    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                      <div
                        className="relative flex h-32 flex-col justify-end p-5 text-white sm:h-40"
                        style={{ background: `linear-gradient(125deg, ${viewedChannel.accentColor || '#0B1942'} 0%, #0A5A46 100%)` }}
                      >
                        <span className="absolute right-4 top-4 rounded-full bg-black/35 px-3 py-1 text-[10px] font-bold text-emerald-200">
                          Powered by ELTNOY Technology
                        </span>
                        {viewedChannel.bannerTagline &&
                          viewedChannel.bannerTagline.trim().toLowerCase() !== 'powered by eltnoy technology' && (
                            <p className="text-xs font-bold text-amber-300">{viewedChannel.bannerTagline}</p>
                          )}
                      </div>
                      <div className="px-5 pb-5 pt-3">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="flex items-start gap-4">
                            <div className="relative z-10 -mt-12 grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border-4 border-white bg-[#0B1942] text-2xl font-black text-emerald-300 shadow-md">
                              {viewedChannel.logoUrl ? (
                                <img
                                  src={viewedChannel.logoUrl}
                                  alt={viewedChannel.channelName}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                viewedChannel.channelName.slice(0, 2).toUpperCase()
                              )}
                            </div>
                            <div className="min-w-0 pt-0.5">
                              <h1 className="text-xl font-black leading-tight text-[#0B1942]">{viewedChannel.channelName}</h1>
                              <p className="mt-0.5 text-xs font-semibold text-slate-500">
                                @{viewedChannel.handle} · <strong>{viewedChannel.followerCount}</strong> Subscribers · {viewedChannelSessions.length} Classes
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {teacherAccount && teacherAccount.id === viewedChannel.userId ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setTab('my-channel')}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#5B21B6] cursor-pointer"
                                >
                                  Edit Channel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTab('studio')}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1942] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
                                >
                                  Open Studio
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleToggleFollow(viewedChannel)}
                                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold cursor-pointer ${
                                  followingIds.has(viewedChannel.userId)
                                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                                    : 'bg-[#6D28D9] text-white hover:bg-[#5B21B6]'
                                }`}
                              >
                                {followingIds.has(viewedChannel.userId) ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                                {followingIds.has(viewedChannel.userId) ? 'Subscribed' : 'Subscribe / Follow'}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                void shareLink(
                                  'Channel Page',
                                  `/mcq-studio/channel/${encodeURIComponent(viewedChannel.handle)}`,
                                  `Follow ${viewedChannel.channelName} on MCQCast (Powered by ELTNOY Technology):`,
                                  true,
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              <Share2 className="h-3.5 w-3.5" /> WhatsApp Share
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void shareLink(
                                  'Channel Page',
                                  `/mcq-studio/channel/${encodeURIComponent(viewedChannel.handle)}`,
                                  `Follow ${viewedChannel.channelName} on MCQCast:`,
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                              <Copy className="h-3.5 w-3.5" /> Copy Link
                            </button>
                          </div>
                        </div>
                        {viewedChannel.tagline && <p className="mt-3 text-sm font-bold text-slate-800">{viewedChannel.tagline}</p>}
                        {viewedChannel.bio && <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">{viewedChannel.bio}</p>}

                        {/* Channel Sub-Navigation: Overview | MCQ Mart | PDF Mart */}
                        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                          <button
                            type="button"
                            onClick={() => setChannelSubTab('overview')}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                              channelSubTab === 'overview'
                                ? 'bg-[#0B1942] text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            <Tv className="h-3.5 w-3.5" /> Channel Overview
                          </button>
                          <button
                            type="button"
                            onClick={() => setChannelSubTab('mcq-mart')}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                              channelSubTab === 'mcq-mart'
                                ? 'bg-[#2563EB] text-white'
                                : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                            }`}
                          >
                            <ShoppingBag className="h-3.5 w-3.5" /> MCQ Mart ({viewedChannelMcqMart.length + viewedChannelTests.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setChannelSubTab('pdf-mart')}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                              channelSubTab === 'pdf-mart'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            <FileText className="h-3.5 w-3.5" /> PDF Mart ({viewedChannelPdfMart.length + viewedChannelNotes.length})
                          </button>
                        </div>
                      </div>
                    </div>

                    {channelSubTab === 'overview' && (
                      <>
                    {/* Embedded YouTube Live Player on Channel Page */}
                    {viewedChannel.youtubeLiveVideoId && (
                      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <h2 className="flex items-center gap-2 text-sm font-black text-[#0B1942]">
                            <Youtube className="h-5 w-5 text-rose-600" />
                            Channel YouTube Live Player
                          </h2>
                          {viewedChannel.youtubeChannelUrl && (
                            <a
                              href={viewedChannel.youtubeChannelUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:underline"
                            >
                              Open YouTube Channel <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
                          <iframe
                            title={`${viewedChannel.channelName} YouTube Live`}
                            src={buildYouTubeEmbedSrc(viewedChannel.youtubeLiveVideoId, false)}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="h-full w-full"
                          />
                        </div>
                      </section>
                    )}

                    {/* Channel Classes, Tests & Notes */}
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                      <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 lg:col-span-2">
                        <h3 className="text-sm font-black text-[#0B1942]">Classes ({viewedChannelSessions.length})</h3>
                        {viewedChannelSessions.length === 0 ? (
                          <p className="text-xs text-slate-500">No classes published yet.</p>
                        ) : (
                          <div className="space-y-2.5">
                            {viewedChannelSessions.map((s) => (
                              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                                <div>
                                  <p className="text-xs font-extrabold text-[#0B1942]">{s.title}</p>
                                  <p className="text-[11px] text-slate-500">
                                    {s.subject} · {s.questionCount} MCQs · {s.status.toUpperCase()}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void openStudentViewer(s.id)}
                                    className="rounded-xl bg-[#6D28D9] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                                  >
                                    {s.status === 'live' ? 'Watch Live' : 'Open'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void shareLink(
                                        'Class',
                                        `/mcq-studio?session=${encodeURIComponent(s.id)}`,
                                        `Watch "${s.title}" on ${viewedChannel.channelName} (MCQCast · Powered by ELTNOY Technology):`,
                                        true,
                                      )
                                    }
                                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                                  >
                                    <Share2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-4">
                        {(() => {
                          const seenIds = new Set<string>();
                          const overviewTests: Array<{ id: string; title: string; questionCount: number; pricePaise: number }> = [];
                          for (const bank of viewedChannelMcqMart) {
                            if (!seenIds.has(bank.id)) {
                              seenIds.add(bank.id);
                              overviewTests.push({
                                id: bank.id,
                                title: bank.name,
                                questionCount: bank.questionCount,
                                pricePaise: bank.pricePaise,
                              });
                            }
                          }
                          for (const ts of viewedChannelTests) {
                            if (!seenIds.has(ts.id)) {
                              seenIds.add(ts.id);
                              overviewTests.push({
                                id: ts.id,
                                title: ts.title,
                                questionCount: ts.questionCount,
                                pricePaise: ts.pricePaise,
                              });
                            }
                          }
                          return (
                        <div className="rounded-3xl border border-emerald-200 bg-white p-5">
                          <h3 className="text-sm font-black text-[#0B1942]">Test Series ({overviewTests.length})</h3>
                          {overviewTests.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-500">No tests yet.</p>
                          ) : (
                            <div className="mt-3 space-y-2">
                              {overviewTests.map((ts) => (
                                <div key={ts.id} className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
                                  <p className="text-xs font-extrabold text-[#0B1942]">{ts.title}</p>
                                  <div className="mt-2 flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-emerald-700">
                                      {ts.questionCount} Qs · {ts.pricePaise > 0 ? formatInrFromPaise(ts.pricePaise) : 'Free'}
                                    </span>
                                    <div className="flex gap-1">
                                      <button
                                        type="button"
                                        onClick={() => void openTestSeries(ts.id)}
                                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer"
                                      >
                                        Start
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                          );
                        })()}

                        <div className="rounded-3xl border border-slate-200 bg-white p-5">
                          <h3 className="text-sm font-black text-[#0B1942]">PDF Notes ({viewedChannelNotes.length})</h3>
                          {viewedChannelNotes.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-500">No PDF notes uploaded yet.</p>
                          ) : (
                            <div className="mt-3 space-y-2">
                              {viewedChannelNotes.map((n) => (
                                <div key={n.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5">
                                  <div>
                                    <p className="text-xs font-extrabold text-[#0B1942]">{n.title}</p>
                                    <p className="text-[11px] text-slate-500">
                                      {n.pricePaise > 0 ? formatInrFromPaise(n.pricePaise) : 'Free PDF'}
                                    </p>
                                  </div>
                                  <a
                                    href={n.fileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="rounded-lg bg-[#6D28D9] px-2.5 py-1.5 text-[11px] font-bold text-white"
                                  >
                                    Open
                                  </a>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Channel Cloud Recorded Classes (Auto-Compressed Replay) */}
                    {viewedChannelRecordings.length > 0 && (
                      <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="flex items-center gap-2 text-sm font-black text-[#0B1942]">
                            <Film className="h-4 w-4 text-[#6D28D9]" />
                            Recorded Classes ({viewedChannelRecordings.length})
                          </h3>
                          <span className="text-[11px] font-semibold text-slate-500">
                            Cloud Replay · Auto-Compressed
                          </span>
                        </div>
                        {activeReplayVideo && viewedChannelRecordings.some((r) => r.id === activeReplayVideo.id) && (
                          <div className="overflow-hidden rounded-2xl bg-black">
                            <div className="flex items-center justify-between bg-slate-900 px-4 py-2 text-xs font-bold text-white">
                              <span className="truncate">{activeReplayVideo.title}</span>
                              <button
                                type="button"
                                onClick={() => setActiveReplayVideo(null)}
                                className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] hover:bg-white/20 cursor-pointer"
                              >
                                Close
                              </button>
                            </div>
                            <video
                              key={activeReplayVideo.id}
                              src={activeReplayVideo.streamUrl}
                              controls
                              autoPlay
                              playsInline
                              className="aspect-video w-full"
                            />
                          </div>
                        )}
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                          {viewedChannelRecordings.map((rec) => (
                            <div key={rec.id} className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                              <div>
                                <p className="text-xs font-extrabold text-[#0B1942]">{rec.title}</p>
                                <p className="mt-1 text-[11px] text-slate-500">
                                  {rec.subject} · {formatStorageBytes(rec.sizeBytes)}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveReplayVideo(rec)}
                                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B1942] py-2 text-xs font-extrabold text-white hover:bg-[#182B64] cursor-pointer"
                              >
                                <Play className="h-3.5 w-3.5" /> Watch Recording
                              </button>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                      </>
                    )}

                    {/* STUDENT-FACING MCQ MART PAGE ON TEACHER CHANNEL */}
                    {channelSubTab === 'mcq-mart' && (
                      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h2 className="flex items-center gap-2 text-base font-black text-[#0B1942]">
                              <ShoppingBag className="h-5 w-5 text-[#6D28D9]" />
                              {viewedChannel.channelName} — Live MCQ Mart
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-500">
                              Published Test Folders &amp; Series by {viewedChannel.channelName}. Open any folder to browse sub-folders and attempt tests inside.
                            </p>
                          </div>
                          <span className="rounded-full bg-purple-50 px-3 py-1 text-xs font-extrabold text-[#6D28D9]">
                            {viewedChannelMartFolders.filter((f) => !f.parentFolderId).length > 0
                              ? `${viewedChannelMartFolders.filter((f) => !f.parentFolderId).length} Published Folders`
                              : `${viewedChannelMcqMart.length + viewedChannelTests.length} Published Tests`}
                          </span>
                        </div>

                        {viewedChannelMartFolders.length > 0 && (
                          <StudentChannelMartFolders
                            channelName={viewedChannel.channelName}
                            channelHandle={viewedChannel.handle}
                            martFolders={viewedChannelMartFolders}
                            onAttemptTest={(testId) => void openMcqMartBankTest(testId)}
                            onShareFolder={(folderName) =>
                              void shareLink(
                                folderName,
                                `/mcq-studio/channel/${encodeURIComponent(viewedChannel.handle)}`,
                                `Check out "${folderName}" folder on ${viewedChannel.channelName} MCQ Mart:`,
                                true,
                              )
                            }
                          />
                        )}

                        {viewedChannelMartFolders.length === 0 && viewedChannelMcqMart.length === 0 && viewedChannelTests.length === 0 ? (
                          <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center">
                            <ListChecks className="mx-auto h-9 w-9 text-slate-300" />
                            <p className="mt-2 text-sm font-black text-[#0B1942]">No Published Folders or Tests in MCQ Mart Yet</p>
                            <p className="mt-1 text-xs text-slate-500">
                              Published MCQ Mart folders from this teacher will appear here automatically.
                            </p>
                          </div>
                        ) : viewedChannelMartFolders.length === 0 ? (
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {viewedChannelMcqMart.map((bank) => (
                              <div
                                key={`bank-${bank.id}`}
                                className="flex flex-col justify-between rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/40 via-white to-white p-4 shadow-xs transition hover:border-blue-300"
                              >
                                <div>
                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-black text-blue-900">
                                      {bank.subject || 'MCQ Bank'}
                                    </span>
                                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                                      PUBLISHED · FREE
                                    </span>
                                  </div>
                                  <h3 className="mt-2.5 text-sm font-black text-[#0B1942]">{bank.name}</h3>
                                  <p className="mt-1 text-[11px] font-semibold text-slate-500">
                                    {bank.examLevel ? `${bank.examLevel} · ` : ''}
                                    {bank.language || 'English'} · {bank.questionCount} Questions
                                  </p>
                                  {bank.shuffleQuestions && (
                                    <p className="mt-1 text-[10px] font-bold text-indigo-600">
                                      Smart Shuffle Enabled (Questions{bank.shuffleOptions ? ' + Options' : ''})
                                    </p>
                                  )}
                                </div>
                                <div className="mt-4 flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void openMcqMartBankTest(bank.id)}
                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] py-2 text-xs font-extrabold text-white hover:bg-[#1D4ED8] cursor-pointer"
                                  >
                                    <Play className="h-3.5 w-3.5" /> Attempt Test
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void shareLink(
                                        bank.name,
                                        `/mcq-studio/channel/${encodeURIComponent(viewedChannel.handle)}`,
                                        `Attempt "${bank.name}" (${bank.questionCount} MCQs) on ${viewedChannel.channelName} MCQ Mart:`,
                                        true,
                                      )
                                    }
                                    className="inline-flex items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                                    title="Share on WhatsApp"
                                  >
                                    <Share2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}

                            {viewedChannelTests.map((ts) => (
                              <div
                                key={`ts-${ts.id}`}
                                className="flex flex-col justify-between rounded-2xl border border-purple-200/80 bg-gradient-to-br from-purple-50/40 via-white to-white p-4 shadow-xs transition hover:border-purple-300"
                              >
                                <div>
                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black text-[#231059]">
                                      {ts.subject}
                                    </span>
                                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                                      {ts.pricePaise > 0 ? formatInrFromPaise(ts.pricePaise) : 'FREE'}
                                    </span>
                                  </div>
                                  <h3 className="mt-2.5 text-sm font-black text-[#0B1942]">{ts.title}</h3>
                                  <p className="mt-1 text-[11px] font-semibold text-slate-500">
                                    {ts.questionCount} Questions{ts.durationMinutes ? ` · ${ts.durationMinutes} min` : ''}
                                  </p>
                                </div>
                                <div className="mt-4 flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void openTestSeries(ts.id)}
                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#6D28D9] py-2 text-xs font-extrabold text-white hover:bg-[#5B21B6] cursor-pointer"
                                  >
                                    <Play className="h-3.5 w-3.5" /> Attempt Test
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void shareLink(
                                        ts.title,
                                        `/mcq-studio?test=${encodeURIComponent(ts.id)}`,
                                        `Attempt "${ts.title}" on ${viewedChannel.channelName} MCQ Mart:`,
                                        true,
                                      )
                                    }
                                    className="inline-flex items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                                    title="Share on WhatsApp"
                                  >
                                    <Share2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </section>
                    )}

                    {/* STUDENT-FACING PDF MART & NOTES TAB ON TEACHER CHANNEL */}
                    {channelSubTab === 'pdf-mart' && (
                      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h2 className="flex items-center gap-2 text-base font-black text-[#0B1942]">
                              <FileText className="h-5 w-5 text-emerald-600" />
                              {viewedChannel.channelName} — PDF Mart &amp; Study Notes
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-500">
                              Compressed, fast-loading PDF notes &amp; study sheets published by this academy.
                            </p>
                          </div>
                          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">
                            {viewedChannelPdfMart.length + viewedChannelNotes.length} PDFs Available
                          </span>
                        </div>

                        {viewedChannelPdfMart.length === 0 && viewedChannelNotes.length === 0 ? (
                          <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center">
                            <FileText className="mx-auto h-9 w-9 text-slate-300" />
                            <p className="mt-2 text-sm font-black text-[#0B1942]">No PDFs Published Yet</p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {viewedChannelPdfMart.map((pdf) => {
                              const priceInr = Math.round(pdf.defaultPricePaise) / 100;
                              return (
                                <div
                                  key={`pdfmart-${pdf.id}`}
                                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                                >
                                  <div>
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black text-[#231059]">
                                        {pdf.subject}
                                      </span>
                                      <span className="text-xs font-black text-emerald-700">
                                        {priceInr > 0 ? `₹${priceInr}` : 'FREE'}
                                      </span>
                                    </div>
                                    <h3 className="mt-2 text-sm font-black text-[#0B1942]">{pdf.title}</h3>
                                    {pdf.description && (
                                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{pdf.description}</p>
                                    )}
                                    {Boolean(pdf.compressedSizeBytes) && (
                                      <p className="mt-1.5 text-[10px] font-bold text-emerald-700">
                                        Optimized PDF · {formatStorageBytes(pdf.compressedSizeBytes || 0)}
                                      </p>
                                    )}
                                  </div>
                                  <a
                                    href={pdf.fileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B1942] py-2 text-xs font-extrabold text-white hover:bg-[#182B64]"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" /> Open / Download PDF
                                  </a>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ================= 3. TEACHING STUDIO (MOCKUP-INSPIRED BROADCAST STAGE) ================= */}
            {tab === 'studio' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-black text-[#0B1942]">MCQ Teaching Studio</h1>
                    <p className="text-xs text-slate-500">
                      Record locally to your computer · Live YouTube embed · Instant student sync
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTab('my-channel')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <Youtube className="h-4 w-4 text-rose-600" />
                      {myChannel?.youtubeLiveVideoId ? 'YouTube Connected' : 'Connect YouTube'}
                    </button>
                    {activeSession && activeSession.status !== 'live' && (
                      <button
                        type="button"
                        onClick={() => void handleGoLive(activeSession.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-rose-700 cursor-pointer"
                      >
                        <Radio className="h-4 w-4" /> Go Live on YouTube
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTab('converter')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#5B21B6] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" /> New Session
                    </button>
                  </div>
                </div>

                {!activeSession ? (
                  <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
                    <p className="text-sm font-extrabold text-[#0B1942]">Select one of your sessions below or create a new MCQ set.</p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      {mySessions.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => void openTeacherSession(s.id)}
                          className="rounded-xl border border-purple-200 bg-purple-50 px-3.5 py-2 text-xs font-bold text-[#231059] hover:bg-purple-100 cursor-pointer"
                        >
                          {s.title} ({s.questionCount} Qs · {s.status})
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setTab('converter')}
                        className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                      >
                        + Open MCQ Converter
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                    {/* Left 8 Cols: Broadcast Stage + Controls */}
                    <div className="space-y-3 xl:col-span-8">
                      {/* News-Channel Studio Layout Selector + Per-Question Timer Presets */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-black text-[#0B1942]">Studio Layout:</span>
                          {(
                            [
                              { id: 'newsroom', label: 'Newsroom Split' },
                              { id: 'academy', label: 'Academy Studio' },
                              { id: 'classic', label: 'Classic Stage' },
                              { id: 'exam', label: 'Exam Focus' },
                            ] as const
                          ).map((lay) => (
                            <button
                              key={lay.id}
                              type="button"
                              onClick={() => setStudioLayout(lay.id)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                                studioLayout === lay.id
                                  ? 'bg-[#6D28D9] text-white shadow-xs'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              }`}
                            >
                              {lay.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] font-bold text-slate-500">Q Timer:</span>
                          {[15, 30, 45, 60, 90].map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              onClick={() => {
                                setTimerDuration(sec);
                                setTimeLeft(sec);
                              }}
                              className={`rounded-md px-2 py-0.5 text-[10px] font-black cursor-pointer ${
                                timerDuration === sec
                                  ? 'bg-[#0B1942] text-amber-300'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {sec}s
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* BROADCAST STAGE (News-Channel 16:9 Studio Canvas) */}
                      <div
                        ref={stageRef}
                        className={`relative flex min-h-[450px] flex-col justify-between overflow-hidden rounded-3xl border-2 border-slate-900/20 shadow-xl ${
                          studioLayout === 'exam'
                            ? 'bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white'
                            : studioLayout === 'academy'
                              ? 'bg-gradient-to-br from-emerald-950 via-teal-900 to-slate-950 text-white'
                              : activeTheme.stageClass
                        }`}
                      >
                        {(activeSession.isFreeTrial || (wallet?.creditsSeconds ?? 0) === 0) && (
                          <div className="pointer-events-none absolute bottom-14 right-4 z-20 flex items-center gap-1.5 rounded-xl border border-white/30 bg-slate-950/75 px-3 py-1.5 text-white shadow-lg backdrop-blur-xs">
                            <span className="inline-block h-2 w-2 rounded-full bg-[#00C896]" />
                            <span className="text-[11px] font-black tracking-wide">MCQBoost</span>
                            <span className="rounded bg-amber-400 px-1 py-0.5 text-[9px] font-black text-slate-950">DEMO</span>
                          </div>
                        )}
                        {/* Top News-Channel Academy Banner + Live Viewers & Correct Stats */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-black/25 px-5 py-3 backdrop-blur-xs">
                          <div className="flex items-center gap-2.5">
                            {myChannel?.logoUrl && (
                              <img
                                src={myChannel.logoUrl}
                                alt="Academy"
                                className="h-8 w-8 rounded-lg border border-white/30 bg-white object-cover"
                              />
                            )}
                            <span className="rounded-xl bg-white/15 px-3 py-1 text-xs font-black tracking-wide uppercase">
                              {myChannel?.channelName || activeSession.teacherName}
                            </span>
                            <span className="rounded-lg bg-amber-400 px-2.5 py-1 text-[10.5px] font-black uppercase text-slate-950">
                              {activeSession.subject} · LIVE CLASS
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {/* Live Class & Audience HUD */}
                            <div className="flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[10.5px] font-black text-white">
                              <Users className="h-3.5 w-3.5 text-emerald-300" />
                              <span>{myChannel?.followerCount ?? 0} Followers</span>
                              <span className="ml-1 rounded bg-emerald-400/25 px-1.5 py-0.5 text-[10px] text-emerald-200">
                                Q {activeSession.currentQuestionIndex + 1}/{activeSession.questions.length}
                              </span>
                            </div>
                            {/* Countdown Ring (Locks at 0s) */}
                            <div
                              className={`flex items-center gap-1.5 rounded-full border-2 px-3 py-1 ${
                                timeLeft === 0
                                  ? 'border-rose-400 bg-rose-950/90 text-rose-200'
                                  : 'border-amber-400 bg-slate-950/75 text-amber-300'
                              }`}
                            >
                              <Clock className="h-3.5 w-3.5" />
                              <span className="font-mono text-sm font-black">
                                {timeLeft === 0 ? 'TIME UP' : formatTimerMMSS(timeLeft)}
                              </span>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-black uppercase ${
                                activeSession.status === 'live' ? 'bg-rose-600 text-white' : 'bg-white/15 text-white'
                              }`}
                            >
                              {activeSession.status === 'live' && <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />}
                              {activeSession.status === 'live' ? 'LIVE | ON AIR' : activeSession.status}
                            </span>
                          </div>
                        </div>

                        {/* Center Split: MCQ Left + News Anchor Camera (with Green Screen Chroma Key) Right */}
                        <div className="grid flex-1 grid-cols-1 items-center gap-4 px-5 py-4 md:grid-cols-12">
                          <div
                            className={
                              studioLayout === 'newsroom' || studioLayout === 'academy' || webcamStream
                                ? 'md:col-span-8'
                                : 'md:col-span-12'
                            }
                          >
                            {currentQ ? (
                              <div className="space-y-3">
                                <div className="flex items-start gap-2.5">
                                  <span className="mt-0.5 rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-black text-slate-950">
                                    Q.{activeSession.currentQuestionIndex + 1}
                                  </span>
                                  <p className={`text-lg font-extrabold leading-snug sm:text-xl ${activeTheme.questionTextClass}`}>
                                    {currentQ.questionText}
                                  </p>
                                </div>
                                <div className="space-y-2">
                                  {currentQ.options.map((opt, idx) => {
                                    const isSelected = activeSession.revealedOptionIndex === idx;
                                    return (
                                      <button
                                        key={idx}
                                        type="button"
                                        onClick={() => void sendControl({ action: 'select_option', optionIndex: idx })}
                                        className={`flex w-full items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left text-sm font-bold transition cursor-pointer ${
                                          isSelected ? activeTheme.optionActiveClass : activeTheme.optionClass
                                        }`}
                                      >
                                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-black/20 text-xs font-black">
                                          {OPTION_LETTERS[idx]}
                                        </span>
                                        <span className="flex-1">{opt}</span>
                                        {isSelected && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                                      </button>
                                    );
                                  })}
                                </div>
                                {activeSession.showExplanation && currentQ.explanation && (
                                  <div className="rounded-xl border border-emerald-300/40 bg-black/35 p-3 text-xs text-emerald-100">
                                    <strong>Explanation:</strong> {currentQ.explanation}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <p className="text-sm opacity-80">No questions in this session.</p>
                            )}
                          </div>

                          {(studioLayout === 'newsroom' || studioLayout === 'academy') && (
                            <div className="md:col-span-4">
                              <TeacherCamChromaBox
                                academyName={myChannel?.channelName || activeSession.teacherName}
                                academyLogoUrl={myChannel?.logoUrl}
                              />
                            </div>
                          )}

                          {studioLayout !== 'newsroom' && studioLayout !== 'academy' && webcamStream && (
                            <div className="overflow-hidden rounded-2xl border-2 border-amber-300/80 bg-black shadow-2xl md:col-span-4">
                              <div className="aspect-[3/4] w-full md:aspect-square">
                                <video ref={webcamVideoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Bottom News-Channel Scrolling Ticker Bar (Marquee) */}
                        <div className="flex items-center overflow-hidden bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-xs font-black text-slate-950">
                          <span className="shrink-0 bg-rose-600 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-white">
                            LIVE UPDATE
                          </span>
                          <div className="relative flex-1 overflow-hidden py-2">
                            <style>{`@keyframes mcqNewsTicker{0%{transform:translateX(100%)}100%{transform:translateX(-100%)}}`}</style>
                            <div
                              className="inline-block whitespace-nowrap px-4"
                              style={{ animation: 'mcqNewsTicker 22s linear infinite' }}
                            >
                              {activeSession.tickerText ||
                                `${myChannel?.channelName || activeSession.teacherName} · New Batch & Test Series Admissions Open · Powered by ELTNOY Technology`}
                            </div>
                          </div>
                          <span className="hidden shrink-0 bg-slate-950/90 px-3 py-2 text-[10px] font-extrabold uppercase text-amber-300 sm:inline">
                            ELTNOY MCQCast
                          </span>
                        </div>
                      </div>

                      {/* Studio Action Toolbar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void toggleWebcam()}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                              webcamStream
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
                            }`}
                          >
                            {webcamStream ? <VideoOff className="h-3.5 w-3.5" /> : <Video className="h-3.5 w-3.5" />}
                            {webcamStream ? 'Camera On' : 'Camera'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleFullscreen()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                          >
                            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                            {isFullscreen ? 'Exit Full' : 'Full Screen'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void shareLink(
                                'Live Class',
                                `/mcq-studio?session=${encodeURIComponent(activeSession.id)}`,
                                `Join "${activeSession.title}" live MCQ class on MCQCast (Powered by ELTNOY Technology):`,
                                true,
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 cursor-pointer"
                          >
                            <Share2 className="h-3.5 w-3.5" /> Share Class
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => void toggleLocalRecording()}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold cursor-pointer ${
                            isRecording
                              ? 'bg-rose-600 text-white animate-pulse'
                              : 'border border-purple-300 bg-purple-50 text-[#5B21B6]'
                          }`}
                        >
                          {isRecording ? <Square className="h-3.5 w-3.5" /> : <Film className="h-3.5 w-3.5" />}
                          {isRecording ? 'Stop & Save to Computer' : 'Record Locally'}
                        </button>
                      </div>

                      {/* Timer Strip + Prev / Reveal Answer / Next Controls (matches mockup) */}
                      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-black text-[#0B1942]">
                              <Clock className="h-4 w-4 text-[#6D28D9]" /> Timer
                            </span>
                            <select
                              value={timerDuration}
                              onChange={(e) => {
                                const secs = Number(e.target.value);
                                setTimerDuration(secs);
                                setTimeLeft(secs);
                                setTimerRunning(false);
                                void sendControl({ action: 'set_timer', timerSeconds: secs });
                              }}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold"
                            >
                              {[15, 30, 45, 60, 90, 120].map((s) => (
                                <option key={s} value={s}>
                                  {s}s
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => setTimerRunning(true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              <Play className="h-3 w-3" /> Start
                            </button>
                            <button
                              type="button"
                              onClick={() => setTimerRunning(false)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#6D28D9] px-3 py-1 text-xs font-extrabold text-white hover:bg-[#5B21B6] cursor-pointer"
                            >
                              <Pause className="h-3 w-3" /> Pause
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTimerRunning(false);
                                setTimeLeft(timerDuration);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" /> Reset
                            </button>
                          </div>
                          <span className="text-[11px] font-medium text-slate-500">
                            Recordings save directly to your computer.
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <button
                            type="button"
                            disabled={activeSession.currentQuestionIndex <= 0}
                            onClick={() => void sendControl({ action: 'goto', questionIndex: activeSession.currentQuestionIndex - 1 })}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-extrabold text-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowLeft className="h-4 w-4" /> Previous
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (currentQ && typeof currentQ.correctIndex === 'number') {
                                void sendControl({ action: 'select_option', optionIndex: currentQ.correctIndex });
                              }
                            }}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6D28D9] py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#5B21B6] cursor-pointer"
                          >
                            <Eye className="h-4 w-4" /> Reveal Answer
                          </button>
                          <button
                            type="button"
                            disabled={activeSession.currentQuestionIndex >= activeSession.questions.length - 1}
                            onClick={() => void sendControl({ action: 'goto', questionIndex: activeSession.currentQuestionIndex + 1 })}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-extrabold text-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                          >
                            Next Question <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => void sendControl({ action: 'toggle_explanation' })}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-200 cursor-pointer"
                          >
                            {activeSession.showExplanation ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            {activeSession.showExplanation ? 'Hide Explanation' : 'Show Explanation'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void sendControl({ action: 'clear_selection' })}
                            className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                          >
                            Clear Highlight
                          </button>
                          <div className="flex flex-1 items-center gap-1.5">
                            <input
                              value={liveTickerEdit}
                              onChange={(e) => setLiveTickerEdit(e.target.value)}
                              placeholder="Bottom batch ticker text..."
                              className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void sendControl({ action: 'set_ticker', tickerText: liveTickerEdit.trim() })}
                              className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 cursor-pointer"
                            >
                              Update Ticker
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Right 4 Cols: Background Presets, Question Queue, Notes, End Session */}
                    <div className="space-y-4 xl:col-span-4">
                      {/* MCQ Background Presets (matches mockup) */}
                      <div className="rounded-2xl border border-slate-200 bg-white p-4">
                        <h3 className="flex items-center gap-1.5 text-xs font-black text-[#0B1942]">
                          <Layers className="h-4 w-4 text-[#6D28D9]" /> MCQ Background
                        </h3>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          {MCQ_THEMES.map((preset) => {
                            const selected = activeSession.themeKey === preset.key;
                            return (
                              <button
                                key={preset.key}
                                type="button"
                                onClick={() => void sendControl({ action: 'set_theme', themeKey: preset.key })}
                                className={`flex items-center gap-2 rounded-xl border-2 p-2 text-left transition cursor-pointer ${
                                  selected ? 'border-[#6D28D9] bg-purple-50' : 'border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                <span className={`h-7 w-7 shrink-0 rounded-lg ${preset.swatchClass}`} />
                                <span className="text-[11px] font-bold text-slate-800">{preset.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Private Teacher Answer & Explanation (Off-Broadcast Helper) */}
                      {currentQ && (
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="flex items-center gap-1.5 text-xs font-black text-emerald-950">
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              Teacher Answer Key
                            </h3>
                            <span className="rounded-full bg-emerald-200/70 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-900">
                              Private · Off-Screen
                            </span>
                          </div>
                          <div className="mt-2 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs">
                            <p className="font-black text-emerald-800">
                              Correct Answer:{' '}
                              {typeof currentQ.correctIndex === 'number'
                                ? OPTION_LETTERS[currentQ.correctIndex] ?? '—'
                                : '—'}
                            </p>
                            <p className="mt-0.5 font-semibold text-slate-800">
                              {typeof currentQ.correctIndex === 'number'
                                ? currentQ.options[currentQ.correctIndex] ?? '—'
                                : '—'}
                            </p>
                          </div>
                          <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-950">
                            <span className="font-black">Explanation: </span>
                            {currentQ.explanation?.trim()
                              ? currentQ.explanation
                              : 'No explanation saved for this question.'}
                          </div>
                        </div>
                      )}

                      {/* Question Queue (matches mockup) */}
                      <div className="rounded-2xl border border-slate-200 bg-white p-4">
                        <h3 className="flex items-center gap-1.5 text-xs font-black text-[#0B1942]">
                          <ListChecks className="h-4 w-4 text-[#00B889]" />
                          Question Queue ({activeSession.questions.length})
                        </h3>
                        <div className="mt-2.5 max-h-48 space-y-1.5 overflow-y-auto pr-1">
                          {activeSession.questions.map((q, idx) => {
                            const isCurrent = idx === activeSession.currentQuestionIndex;
                            return (
                              <button
                                key={q.id}
                                type="button"
                                onClick={() => void sendControl({ action: 'goto', questionIndex: idx })}
                                className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[11px] font-bold transition cursor-pointer ${
                                  isCurrent ? 'bg-purple-100 text-[#231059]' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <span className="font-mono text-[10px] font-black text-slate-500">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <span className="flex-1 truncate">{q.questionText}</span>
                                <span className={`text-[10px] ${isCurrent ? 'text-emerald-700 font-black' : 'text-slate-400'}`}>
                                  {isCurrent ? '● Current' : 'Pending'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* PDF Mart Notes (Import from PDF Mart + 90% Teacher / 10% ELTNOY Split) */}
                      <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="flex items-center gap-1.5 text-xs font-black text-[#0B1942]">
                            <ShoppingBag className="h-4 w-4 text-[#6D28D9]" /> PDF Mart Notes
                          </h3>
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-700">
                            {100 - MCQ_PLATFORM_COMMISSION_PERCENT}% Yours · {MCQ_PLATFORM_COMMISSION_PERCENT}% Fee
                          </span>
                        </div>

                        {pdfMartItems.length > 0 ? (
                          <select
                            value={selectedMartIdForSession}
                            onChange={(e) => handleSelectMartForSession(e.target.value)}
                            className="w-full rounded-xl border border-purple-200 bg-purple-50/60 px-2.5 py-2 text-xs font-bold text-[#231059]"
                          >
                            <option value="">Import from PDF Mart ({pdfMartItems.length} saved)...</option>
                            {pdfMartItems.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.title} ({item.subject} · ₹{Math.round(item.defaultPricePaise) / 100})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setTab('pdf-mart')}
                            className="w-full rounded-xl border border-dashed border-purple-200 bg-purple-50/40 px-3 py-1.5 text-[11px] font-bold text-[#6D28D9] hover:bg-purple-50 cursor-pointer"
                          >
                            + Add reusable PDFs in PDF Mart tab
                          </button>
                        )}

                        <input
                          value={noteTitle}
                          onChange={(e) => setNoteTitle(e.target.value)}
                          placeholder="Notes Title (e.g., Science Chapter PDF)"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <input
                          value={noteUrl}
                          onChange={(e) => setNoteUrl(e.target.value)}
                          placeholder="PDF / Google Drive Link"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="0"
                            value={notePriceInr}
                            onChange={(e) => setNotePriceInr(e.target.value)}
                            placeholder="Price ₹"
                            className="w-24 rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => void handleAttachNote()}
                            className="flex-1 rounded-xl bg-[#0B1942] py-2 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
                          >
                            Attach to Video
                          </button>
                        </div>
                        {Number(notePriceInr) > 0 && (
                          <p className="text-[10px] font-semibold text-slate-500">
                            Per sale: You earn{' '}
                            <strong className="text-emerald-700">
                              ₹{Math.round(Number(notePriceInr) * ((100 - MCQ_PLATFORM_COMMISSION_PERCENT) / 100) * 100) / 100}
                            </strong>{' '}
                            ({100 - MCQ_PLATFORM_COMMISSION_PERCENT}%) · ELTNOY:{' '}
                            <strong>
                              ₹{Math.round(Number(notePriceInr) * (MCQ_PLATFORM_COMMISSION_PERCENT / 100) * 100) / 100}
                            </strong>{' '}
                            ({MCQ_PLATFORM_COMMISSION_PERCENT}%)
                          </p>
                        )}
                      </div>

                      {/* End Session & Auto-Generate Test Series */}
                      {activeSession.status === 'live' && (
                        <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                          <p className="text-xs font-black text-emerald-950">End Live &amp; Auto-Create Test Series</p>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              min="0"
                              value={endSeriesPriceInr}
                              onChange={(e) => setEndSeriesPriceInr(e.target.value)}
                              placeholder="Test Price ₹ (0 = Free)"
                              className="w-28 rounded-xl border border-emerald-300 bg-white px-2.5 py-2 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleEndSession()}
                              className="flex-1 rounded-xl bg-slate-900 py-2 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
                            >
                              End &amp; Publish Test
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Cloud Storage Auto-Compressor Add-on + 1-Click Upload */}
                      <div className="space-y-2.5 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="flex items-center gap-1.5 text-xs font-black text-[#0B1942]">
                            <Cloud className="h-4 w-4 text-[#6D28D9]" /> Cloud Video Storage
                          </p>
                          <button
                            type="button"
                            onClick={() => setTab('recordings')}
                            className="text-[11px] font-extrabold text-[#6D28D9] hover:underline cursor-pointer"
                          >
                            Manage / Buy
                          </button>
                        </div>
                        {wallet && (
                          <div>
                            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                              <span>
                                {formatStorageBytes(wallet.storageUsedBytes)} / {formatStorageBytes(wallet.storageQuotaBytes)}
                              </span>
                              <span className="text-indigo-700">Auto-VP9/VP8</span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-indigo-200/70">
                              <div
                                className="h-full rounded-full bg-[#6D28D9]"
                                style={{
                                  width: `${wallet.storageQuotaBytes > 0 ? Math.min(100, Math.round((wallet.storageUsedBytes / wallet.storageQuotaBytes) * 100)) : 0}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}
                        <p className="text-[11px] leading-relaxed text-slate-600">
                          Local recordings save free on your computer. Upload compressed classes to Cloud so students can replay anytime.
                        </p>
                        {lastRecordedBlob && (
                          <button
                            type="button"
                            disabled={uploadingRecording}
                            onClick={() => void handleUploadRecordingToCloud()}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#6D28D9] py-2 text-xs font-extrabold text-white hover:bg-[#5B21B6] disabled:opacity-50 cursor-pointer"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            {uploadingRecording
                              ? 'Uploading to Cloud…'
                              : `Upload Recording (${formatStorageBytes(lastRecordedBlob.blob.size)})`}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ================= 4. MCQ CONVERTER & SESSION BUILDER ================= */}
            {tab === 'converter' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 lg:col-span-2">
                  <div>
                    <h1 className="text-lg font-black text-[#0B1942]">MCQ Converter &amp; Class Builder</h1>
                    <p className="text-xs text-slate-500">
                      Upload a `.txt`/`.csv` file or paste bulk questions — MCQCast converts them into a live broadcast deck automatically.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Class Title (e.g., General Science 30 MCQs)"
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-medium"
                    />
                    <input
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Subject"
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-medium"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      value={youtubeUrl}
                      onChange={(e) => setYoutubeUrl(e.target.value)}
                      placeholder="YouTube Live URL (optional)"
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-medium"
                    />
                    <input
                      value={tickerText}
                      onChange={(e) => setTickerText(e.target.value)}
                      placeholder="Bottom Ticker Banner Text"
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-medium"
                    />
                  </div>

                  {/* Theme picker */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-600">Theme:</span>
                    {MCQ_THEMES.map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setThemeKey(t.key)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold cursor-pointer ${
                          themeKey === t.key ? 'border-[#6D28D9] bg-purple-50 text-[#231059]' : 'border-slate-200'
                        }`}
                      >
                        <span className={`h-3.5 w-3.5 rounded ${t.swatchClass}`} />
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {/* Smart Bulk Converter + Import from Question Bank */}
                  <div className="rounded-2xl border-2 border-dashed border-purple-300 bg-purple-50/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-[#231059]">
                        Paste Bulk MCQs, Upload File, or Import from Question Bank
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (!importFolderId && qbFolders.length > 0) {
                              setImportFolderId(qbFolders[0].id);
                            }
                            setShowQbImportModal((prev) => !prev);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1942] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-slate-800 cursor-pointer"
                        >
                          <Folder className="h-3.5 w-3.5 text-emerald-400" />
                          Import from Question Bank ({qbQuestions.length})
                        </button>
                        <label className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-[#6D28D9] shadow-xs border border-purple-200 cursor-pointer hover:bg-purple-50">
                          <FileUp className="h-3.5 w-3.5" /> Upload .txt / .csv
                          <input type="file" accept=".txt,.csv,text/plain" onChange={handleFileUpload} className="hidden" />
                        </label>
                      </div>
                    </div>

                    {showQbImportModal && (
                      <div className="mt-3 space-y-3 rounded-2xl border border-indigo-200 bg-white p-3.5 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                          <p className="flex items-center gap-1.5 text-xs font-black text-[#0B1942]">
                            <CheckSquare className="h-4 w-4 text-[#6D28D9]" /> Pick Folder &amp; Select Questions
                          </p>
                          <button
                            type="button"
                            onClick={() => setShowQbImportModal(false)}
                            className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            Close
                          </button>
                        </div>

                        {qbFolders.length === 0 ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
                            <p className="text-xs text-slate-600">
                              No Question Bank folders yet. Create folders and save MCQs once in the Question Bank tab.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setShowQbImportModal(false);
                                setTab('question-bank');
                              }}
                              className="rounded-lg bg-[#6D28D9] px-3 py-1.5 text-[11px] font-extrabold text-white cursor-pointer"
                            >
                              Open Question Bank
                            </button>
                          </div>
                        ) : (
                          (() => {
                            const activePickFolderId = importFolderId || qbFolders[0]?.id || '';
                            const pickableQuestions = qbQuestions.filter((q) => q.folderId === activePickFolderId);
                            const allInFolderSelected =
                              pickableQuestions.length > 0 &&
                              pickableQuestions.every((q) => selectedImportIds.has(q.id));
                            return (
                              <>
                                <div className="flex flex-wrap items-center gap-2">
                                  <select
                                    value={activePickFolderId}
                                    onChange={(e) => setImportFolderId(e.target.value)}
                                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#0B1942]"
                                  >
                                    {qbFolders.map((f) => (
                                      <option key={f.id} value={f.id}>
                                        {f.name} ({f.subject} · {f.questionCount} MCQs)
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedImportIds((prev) => {
                                        const next = new Set(prev);
                                        if (allInFolderSelected) {
                                          pickableQuestions.forEach((q) => next.delete(q.id));
                                        } else {
                                          pickableQuestions.forEach((q) => next.add(q.id));
                                        }
                                        return next;
                                      });
                                    }}
                                    className="rounded-xl border border-purple-200 bg-purple-50 px-3 py-1.5 text-[11px] font-extrabold text-[#231059] cursor-pointer"
                                  >
                                    {allInFolderSelected ? 'Clear Folder' : 'Select All'}
                                  </button>
                                </div>

                                {pickableQuestions.length === 0 ? (
                                  <p className="py-3 text-center text-xs text-slate-500">
                                    No saved questions in this folder yet.
                                  </p>
                                ) : (
                                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                                    {pickableQuestions.map((q, idx) => {
                                      const checked = selectedImportIds.has(q.id);
                                      return (
                                        <label
                                          key={q.id}
                                          className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-xs cursor-pointer transition ${
                                            checked
                                              ? 'border-[#6D28D9] bg-purple-50/70'
                                              : 'border-slate-200 bg-slate-50/50 hover:border-purple-200'
                                          }`}
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => {
                                              setSelectedImportIds((prev) => {
                                                const next = new Set(prev);
                                                if (next.has(q.id)) next.delete(q.id);
                                                else next.add(q.id);
                                                return next;
                                              });
                                            }}
                                            className="mt-0.5 h-4 w-4 rounded accent-[#6D28D9]"
                                          />
                                          <div className="min-w-0 flex-1">
                                            <p className="font-bold text-[#0B1942]">
                                              <span className="mr-1 text-[#6D28D9]">Q{idx + 1}.</span>
                                              {q.questionText}
                                            </p>
                                            <p className="mt-0.5 text-[11px] text-emerald-700 font-semibold">
                                              Ans: {OPTION_LETTERS[q.correctIndex]}. {q.options[q.correctIndex] ?? ''}
                                            </p>
                                          </div>
                                        </label>
                                      );
                                    })}
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                                  <span className="text-[11px] font-bold text-slate-600">
                                    {selectedImportIds.size} question(s) selected
                                  </span>
                                  <div className="flex items-center gap-2">
                                    {selectedImportIds.size > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => setSelectedImportIds(new Set())}
                                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-600 cursor-pointer"
                                      >
                                        Clear All
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={selectedImportIds.size === 0}
                                      onClick={handleImportSelectedFromBank}
                                      className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                    >
                                      Import Selected ({selectedImportIds.size})
                                    </button>
                                  </div>
                                </div>
                              </>
                            );
                          })()
                        )}
                      </div>
                    )}

                    <textarea
                      rows={4}
                      value={bulkText}
                      onChange={(e) => setBulkText(e.target.value)}
                      placeholder={`Pipe format:\nWhich organelle is the powerhouse of the cell? | Nucleus | Mitochondria | Ribosome | Golgi | 2 | Mitochondria generates ATP.\n\nOr Q/A/B/C/D/Ans blocks!`}
                      className="mt-2.5 w-full rounded-xl border border-purple-200 bg-white p-2.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleBulkImport()}
                      className="mt-2 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5B21B6] cursor-pointer"
                    >
                      Convert MCQs
                    </button>
                  </div>

                  {/* Manual Editor */}
                  <div className="max-h-[400px] space-y-3 overflow-y-auto pr-1">
                    {draftQuestions.map((q, qIdx) => (
                      <div key={qIdx} className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-[#0B1942]">MCQ #{qIdx + 1}</span>
                          {draftQuestions.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setDraftQuestions((prev) => prev.filter((_, i) => i !== qIdx))}
                              className="text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <input
                          value={q.questionText}
                          onChange={(e) =>
                            setDraftQuestions((prev) => prev.map((it, i) => (i === qIdx ? { ...it, questionText: e.target.value } : it)))
                          }
                          placeholder="Question text"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                        />
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {q.options.map((opt, oIdx) => (
                            <div key={oIdx} className="flex items-center gap-1.5">
                              <input
                                type="radio"
                                name={`mcq-correct-${qIdx}`}
                                checked={q.correctIndex === oIdx}
                                onChange={() =>
                                  setDraftQuestions((prev) => prev.map((it, i) => (i === qIdx ? { ...it, correctIndex: oIdx } : it)))
                                }
                              />
                              <input
                                value={opt}
                                onChange={(e) =>
                                  setDraftQuestions((prev) =>
                                    prev.map((it, i) =>
                                      i === qIdx
                                        ? { ...it, options: it.options.map((v, j) => (j === oIdx ? e.target.value : v)) }
                                        : it,
                                    ),
                                  )
                                }
                                placeholder={`Option ${OPTION_LETTERS[oIdx]}`}
                                className="flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </div>
                          ))}
                        </div>
                        <input
                          value={q.explanation}
                          onChange={(e) =>
                            setDraftQuestions((prev) => prev.map((it, i) => (i === qIdx ? { ...it, explanation: e.target.value } : it)))
                          }
                          placeholder="Explanation (optional)"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftQuestions((prev) => [
                          ...prev,
                          { questionText: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-extrabold text-slate-800 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add MCQ
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreateSession()}
                      className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      Save &amp; Open in Teaching Studio ({draftQuestions.length})
                    </button>
                    {qbFolders.length > 0 && (
                      <div className="flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50/60 px-2 py-1">
                        <select
                          value={saveToBankFolderId || qbFolders[0]?.id || ''}
                          onChange={(e) => setSaveToBankFolderId(e.target.value)}
                          className="rounded-lg border border-purple-200 bg-white px-2 py-1 text-[11px] font-bold text-[#0B1942]"
                        >
                          {qbFolders.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={qbBusy}
                          onClick={() => void handleSaveDraftsToBank()}
                          className="rounded-lg bg-[#6D28D9] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
                        >
                          Save to Bank
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* My Saved Sessions */}
                <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5">
                  <h2 className="text-sm font-black text-[#0B1942]">My Classes ({mySessions.length})</h2>
                  {mySessions.length === 0 ? (
                    <p className="text-xs text-slate-500">No classes created yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {mySessions.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => void openTeacherSession(s.id)}
                          className="w-full rounded-xl border border-slate-100 bg-slate-50 p-3 text-left transition hover:border-purple-300 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="line-clamp-1 text-xs font-extrabold text-[#0B1942]">{s.title}</span>
                            <span className="text-[10px] font-black uppercase text-[#6D28D9]">{s.status}</span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {s.questionCount} MCQs · {s.subject}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ================= 4B. QUESTION BANK / MOCK TESTS / PREVIOUS PAPERS (PYQ) ================= */}
            {(tab === 'question-bank' || tab === 'mock-tests' || tab === 'pyq') && (
              <McqBankWorkspace
                mode={tab === 'mock-tests' ? 'mock_test' : tab === 'pyq' ? 'pyq' : 'bank'}
                academyName={myChannel?.channelName || teacherAccount?.fullName || 'My Coaching Academy'}
                academyHandle={myChannel?.handle || ''}
                teacherName={teacherAccount?.fullName || ''}
                academyLogoUrl={myChannel?.logoUrl || teacherAccount?.logoUrl || ''}
                folders={qbFolders}
                questions={qbQuestions}
                pyqMarketplace={mcqMartBanks.filter(
                  (b) => (b.category === 'pyq' || b.allowPyqPurchase) && b.teacherId !== teacherAccount?.id,
                )}
                selectedFolderId={selectedQbFolderId}
                busy={qbBusy}
                onSelectFolder={(id) => setSelectedQbFolderId(id)}
                onCreateFolder={handleCreateBankFolderV2}
                onUpdateFolder={handleUpdateBankFolder}
                onDeleteFolder={handleDeleteQbFolder}
                onAddQuestions={handleAddBankQuestionsV2}
                onUpdateQuestion={handleUpdateBankQuestion}
                onDeleteQuestion={handleDeleteBankQuestion}
                questionReports={qbQuestionReports}
                onResolveReport={handleResolveQuestionReport}
                onOpenConverterImport={(folderId) => {
                  setImportFolderId(folderId);
                  setSelectedImportIds(new Set());
                  setShowQbImportModal(true);
                  setTab('converter');
                }}
                onImportPyqFromMarket={handleImportPyqFromMarket}
                courses={teacherCourses}
                subjects={teacherSubjects}
                onAddTaxonomy={handleAddTaxonomy}
                notify={notify}
              />
            )}

            {/* ================= 4B1. TEST LIST (EXAM LIST — ALL CREATED TESTS) ================= */}
            {tab === 'test-list' && (
              <TestListView
                tests={qbFolders}
                questionReports={qbQuestionReports}
                academyName={myChannel?.channelName || teacherAccount?.fullName || 'My Coaching Academy'}
                academyHandle={myChannel?.handle || ''}
                busy={qbBusy}
                onCreateNewTest={() => setTab('question-bank')}
                onOpenTestEditor={(testId) => {
                  setSelectedQbFolderId(testId);
                  setTab('question-bank');
                }}
                onUpdateTest={handleUpdateBankFolder}
                onDeleteTest={async (testId) => {
                  const found = qbFolders.find((f) => f.id === testId);
                  await handleDeleteQbFolder(testId, found?.name || 'Test');
                }}
                onOpenLiveMart={() => setTab('mcq-mart')}
                notify={notify}
              />
            )}

            {/* ================= 4B2. LIVE MCQ MART (NESTED FOLDERS + IMPORT TESTS + B2C/B2B PRICING + PUBLISH) ================= */}
            {tab === 'mcq-mart' && (
              <LiveMcqMartManager
                channel={myChannel}
                martFolders={martFolders}
                allTests={qbFolders}
                busy={martFolderBusy}
                onCreateFolder={handleCreateMartFolder}
                onUpdateFolder={handleUpdateMartFolder}
                onDeleteFolder={handleDeleteMartFolder}
                onImportTestsToFolder={handleImportTestsToMartFolder}
                onRemoveTestFromFolder={handleRemoveTestFromMartFolder}
                onOpenTestEditor={(testId) => {
                  setSelectedQbFolderId(testId);
                  setTab('question-bank');
                }}
                notify={notify}
              />
            )}

            {/* ================= 4B3. EXAM ANALYTICS (PRIVATE & PUBLIC REPORTS + CERTIFICATES) ================= */}
            {tab === 'exam-analytics' && (
              <ExamAnalyticsView
                academyName={myChannel?.channelName || teacherAccount?.fullName || 'My Coaching Academy'}
                summary={examAnalyticsSummary}
                attempts={examAnalyticsAttempts}
                onRefresh={refreshExamAnalytics}
              />
            )}

            {/* ================= 4C. PDF MART (REUSABLE STUDY MATERIAL + 90/10 SPLIT) ================= */}
            {tab === 'pdf-mart' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {/* Add PDF to PDF Mart (Auto-Compressed Upload or Link) */}
                <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5">
                  <div>
                    <h2 className="flex items-center gap-1.5 text-sm font-black text-[#0B1942]">
                      <ShoppingBag className="h-4 w-4 text-[#6D28D9]" /> Add Material to PDF Mart
                    </h2>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Upload any PDF (5 MB – 150 MB). Our server auto-compresses large PDFs to save space and speed up student downloads.
                    </p>
                  </div>

                  {/* Mode Switch: Direct PDF Auto-Compress vs External Link */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setMartMode('upload')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                        martMode === 'upload' ? 'bg-white text-[#0B1942] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <FileUp className="h-3.5 w-3.5 text-[#6D28D9]" /> Upload PDF (Auto-Compress)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMartMode('link')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                        martMode === 'link' ? 'bg-white text-[#0B1942] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-slate-500" /> Drive / External Link
                    </button>
                  </div>

                  <input
                    value={martTitle}
                    onChange={(e) => setMartTitle(e.target.value)}
                    placeholder="PDF Title (e.g., Complete Physics Formula Sheet)"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <input
                    value={martSubject}
                    onChange={(e) => setMartSubject(e.target.value)}
                    placeholder="Subject / Category (e.g., Science, SSC, NEET)"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />

                  {martMode === 'upload' ? (
                    <div className="rounded-2xl border-2 border-dashed border-purple-200 bg-purple-50/40 p-3.5 text-center">
                      <input
                        id="pdf-mart-file-input"
                        type="file"
                        accept=".pdf,application/pdf"
                        onChange={(e) => {
                          const file = e.target.files?.[0] ?? null;
                          setMartSelectedFile(file);
                          if (file && !martTitle.trim()) {
                            setMartTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
                          }
                        }}
                        className="hidden"
                      />
                      <label
                        htmlFor="pdf-mart-file-input"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-[#231059] shadow-xs ring-1 ring-purple-200 hover:bg-purple-50 cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5 text-[#6D28D9]" />
                        {martSelectedFile ? 'Change PDF File' : 'Choose PDF File (up to 150 MB)'}
                      </label>
                      {martSelectedFile ? (
                        <div className="mt-2 rounded-xl bg-white px-3 py-2 text-left text-[11px] ring-1 ring-purple-100">
                          <p className="truncate font-extrabold text-[#0B1942]">{martSelectedFile.name}</p>
                          <p className="mt-0.5 text-[10px] font-semibold text-purple-700">
                            Original size: {formatStorageBytes(martSelectedFile.size)} · Will auto-compress on server
                          </p>
                        </div>
                      ) : (
                        <p className="mt-2 text-[10px] font-medium text-slate-500">
                          Supports 5 MB, 10 MB, 50 MB, 100 MB+ PDFs. Automatically shrunk before saving on disk.
                        </p>
                      )}
                      {martUploadStatus && (
                        <p className="mt-2 text-[11px] font-bold text-[#6D28D9]">{martUploadStatus}</p>
                      )}
                    </div>
                  ) : (
                    <input
                      value={martUrl}
                      onChange={(e) => setMartUrl(e.target.value)}
                      placeholder="PDF / Google Drive Share Link"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  )}

                  <textarea
                    rows={2}
                    value={martDesc}
                    onChange={(e) => setMartDesc(e.target.value)}
                    placeholder="Short description for students (optional)"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <div>
                    <label className="text-[11px] font-bold text-slate-600">Default Price (₹, 0 for Free)</label>
                    <input
                      type="number"
                      min="0"
                      value={martPriceInr}
                      onChange={(e) => setMartPriceInr(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                    />
                  </div>

                  {(() => {
                    const price = Math.max(0, Number(martPriceInr) || 0);
                    const fee = Math.round(price * (MCQ_PLATFORM_COMMISSION_PERCENT / 100) * 100) / 100;
                    const teacherShare = Math.round((price - fee) * 100) / 100;
                    return (
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-[11px]">
                        <p className="font-black text-emerald-950">Revenue Split Preview (90% / 10%)</p>
                        <div className="mt-1 flex items-center justify-between text-emerald-900">
                          <span>Your Earning ({100 - MCQ_PLATFORM_COMMISSION_PERCENT}%):</span>
                          <span className="font-black">₹{teacherShare}</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span>ELTNOY Platform Fee ({MCQ_PLATFORM_COMMISSION_PERCENT}%):</span>
                          <span className="font-bold">₹{fee}</span>
                        </div>
                      </div>
                    );
                  })()}

                  <button
                    type="button"
                    disabled={martBusy}
                    onClick={() => void (martMode === 'upload' ? handleUploadPdfToMart() : handleCreatePdfMartItem())}
                    className="w-full rounded-xl bg-[#6D28D9] py-2.5 text-xs font-extrabold text-white hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
                  >
                    {martBusy
                      ? martMode === 'upload'
                        ? 'Uploading & Compressing PDF...'
                        : 'Saving...'
                      : martMode === 'upload'
                        ? 'Upload & Auto-Compress PDF'
                        : 'Save Link to PDF Mart'}
                  </button>
                </div>

                {/* PDF Mart Library */}
                <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 lg:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-black text-[#0B1942]">My PDF Mart ({pdfMartItems.length})</h2>
                      <p className="text-xs text-slate-500">
                        You keep {100 - MCQ_PLATFORM_COMMISSION_PERCENT}% of every sale; {MCQ_PLATFORM_COMMISSION_PERCENT}% goes to ELTNOY automatically.
                      </p>
                    </div>
                  </div>

                  {pdfMartItems.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center">
                      <ShoppingBag className="mx-auto h-8 w-8 text-slate-300" />
                      <p className="mt-2 text-sm font-black text-[#0B1942]">Your PDF Mart is Empty</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Upload your study notes, chapter PDFs, or question sheets on the left — large files are auto-compressed before saving.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {pdfMartItems.map((item) => {
                        const priceInr = Math.round(item.defaultPricePaise) / 100;
                        const commissionPct = item.platformCommissionPercent || MCQ_PLATFORM_COMMISSION_PERCENT;
                        const teacherShare = Math.round(priceInr * ((100 - commissionPct) / 100) * 100) / 100;
                        const hasCompressedMeta = Boolean(item.originalSizeBytes && item.compressedSizeBytes);
                        return (
                          <div key={item.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4">
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black text-[#231059]">
                                  {item.subject}
                                </span>
                                <button
                                  type="button"
                                  disabled={martBusy}
                                  onClick={() => void handleDeletePdfMartItem(item.id)}
                                  className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 cursor-pointer"
                                  title="Delete PDF"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <h3 className="mt-2 text-sm font-black text-[#0B1942]">{item.title}</h3>
                              {item.description && (
                                <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{item.description}</p>
                              )}
                              {hasCompressedMeta && (
                                <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800">
                                  <HardDrive className="h-3 w-3 shrink-0" />
                                  <span>
                                    {formatStorageBytes(item.originalSizeBytes || 0)} → {formatStorageBytes(item.compressedSizeBytes || 0)}
                                    {(item.compressionRatioPercent || 0) > 0 ? ` (${item.compressionRatioPercent}% saved)` : ''}
                                  </span>
                                </div>
                              )}
                            </div>
                            <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5">
                              <div>
                                <p className="text-xs font-black text-emerald-700">
                                  {priceInr > 0 ? `₹${priceInr}` : 'FREE'}
                                </p>
                                {priceInr > 0 && (
                                  <p className="text-[10px] font-semibold text-slate-500">
                                    You get ₹{teacherShare} ({100 - commissionPct}%)
                                  </p>
                                )}
                              </div>
                              <a
                                href={item.fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#0B1942] hover:border-purple-300"
                              >
                                Open PDF
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ================= 5. MY CHANNEL & LIVE HUB ================= */}
            {tab === 'my-channel' && (
              <div className="mx-auto max-w-4xl space-y-5">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-600">
                        <Radio className="h-3 w-3" /> Channel &amp; Live Hub
                      </span>
                      <h1 className="mt-1 text-lg font-black text-[#0B1942]">
                        {myChannel?.channelName || teacherAccount?.channelName || 'My Teacher Channel'}
                      </h1>
                      <p className="text-xs text-slate-500">
                        Manage your channel profile, YouTube Live player, and live MCQ classes together from one place.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('studio')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-rose-700 cursor-pointer"
                      >
                        <Radio className="h-3.5 w-3.5" /> Go Live Studio
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('converter')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-extrabold text-[#0B1942] hover:bg-slate-100 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" /> New MCQ Class
                      </button>
                      {myChannel && (
                        <>
                          <button
                            type="button"
                            onClick={() => void openChannelPage(myChannel.handle)}
                            className="rounded-xl bg-[#0B1942] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
                          >
                            View Public Page
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void shareLink(
                                'My Channel',
                                `/mcq-studio/channel/${encodeURIComponent(myChannel.handle)}`,
                                `Subscribe to my channel ${myChannel.channelName} on MCQCast (Powered by ELTNOY Technology):`,
                                true,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <Share2 className="h-3.5 w-3.5" /> Share
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 1:1 Auto-Generated Channel Promo Card for Instagram / Facebook / WhatsApp */}
                  {myChannel && (
                    <div className="mt-5 rounded-2xl border border-[#D8C7FF] bg-gradient-to-br from-[#F5F0FF] to-white p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-black text-[#2E1065]">1:1 Channel Promo Card (Auto-Generated)</p>
                          <p className="text-[11px] font-medium text-slate-600">
                            Share your Academy Name, Logo, Subject &amp; Portal Link directly on Instagram, Facebook &amp; WhatsApp.
                          </p>
                        </div>
                        <label className="inline-flex items-center gap-1 rounded-xl border border-[#C4B5FD] bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#6D28D9] hover:bg-[#EDE6FF] cursor-pointer">
                          {chPromoPhotoUrl ? 'Change Teacher Photo' : '+ Upload Teacher Photo'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const reader = new FileReader();
                              reader.onload = () => setChPromoPhotoUrl(String(reader.result || ''));
                              reader.readAsDataURL(file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                        <div className="h-36 w-36 shrink-0 overflow-hidden rounded-2xl border border-[#D8C7FF] bg-[#1E1044] shadow-sm">
                          {chPromoCardDataUrl ? (
                            <img src={chPromoCardDataUrl} alt="Channel 1:1 Promo Card" className="h-full w-full object-cover" />
                          ) : (
                            <div className="grid h-full w-full place-items-center text-[10px] font-bold text-purple-200">
                              Generating 1:1...
                            </div>
                          )}
                        </div>
                        <div className="flex flex-1 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={!chPromoCardDataUrl}
                            onClick={() => {
                              downloadPromoCardPng(chPromoCardDataUrl, `${myChannel.handle}-channel-promo-1x1.png`);
                              notify('ok', '1:1 Channel Promo PNG downloaded!');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1942] px-3 py-2 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                          >
                            Download 1:1 PNG
                          </button>
                          <button
                            type="button"
                            disabled={!chPromoCardDataUrl}
                            onClick={() => {
                              const linkUrl = `${window.location.origin}/mcq-studio/channel/${encodeURIComponent(myChannel.handle)}`;
                              const caption = buildPromoCaption({
                                title: `${myChannel.channelName} — Online MCQ Tests & Live Classes`,
                                academyName: myChannel.channelName,
                                teacherName: teacherAccount?.fullName,
                                subjectOrField: myChannel.tagline || teacherAccount?.subject,
                                linkUrl,
                              });
                              void sharePromoOnInstagram(chPromoCardDataUrl, `${myChannel.handle}-insta.png`, caption);
                              notify('ok', '1:1 PNG downloaded & Instagram caption copied! Opening Instagram...');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E1306C] via-[#C13584] to-[#833AB4] px-3 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
                          >
                            <Share2 className="h-3.5 w-3.5" /> Instagram
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const linkUrl = `${window.location.origin}/mcq-studio/channel/${encodeURIComponent(myChannel.handle)}`;
                              const caption = buildPromoCaption({
                                title: `${myChannel.channelName} — Online MCQ Tests & Live Classes`,
                                academyName: myChannel.channelName,
                                teacherName: teacherAccount?.fullName,
                                subjectOrField: myChannel.tagline || teacherAccount?.subject,
                                linkUrl,
                              });
                              sharePromoOnFacebook(linkUrl, caption);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1877F2] px-3 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 cursor-pointer"
                          >
                            <Share2 className="h-3.5 w-3.5" /> Facebook
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const linkUrl = `${window.location.origin}/mcq-studio/channel/${encodeURIComponent(myChannel.handle)}`;
                              const caption = buildPromoCaption({
                                title: `${myChannel.channelName} — Online MCQ Tests & Live Classes`,
                                academyName: myChannel.channelName,
                                teacherName: teacherAccount?.fullName,
                                subjectOrField: myChannel.tagline || teacherAccount?.subject,
                                linkUrl,
                              });
                              sharePromoOnWhatsApp(caption);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#15803D] cursor-pointer"
                          >
                            <Share2 className="h-3.5 w-3.5" /> WhatsApp
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
                        Your Live &amp; Channel Classes ({mySessions.length})
                      </h2>
                    </div>
                    {mySessions.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center">
                        <p className="text-xs font-semibold text-slate-600">
                          No live MCQ classes created yet. Create your first MCQ deck and broadcast directly on your channel.
                        </p>
                        <button
                          type="button"
                          onClick={() => setTab('converter')}
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5B21B6] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" /> Create First Live Class
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {mySessions.slice(0, 6).map((s) => (
                          <div
                            key={s.id}
                            className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                                    s.status === 'live'
                                      ? 'bg-rose-100 text-rose-700'
                                      : 'bg-purple-100 text-[#5B21B6]'
                                  }`}
                                >
                                  {s.status}
                                </span>
                                <span className="truncate text-[11px] font-semibold text-slate-500">{s.subject}</span>
                              </div>
                              <p className="mt-1 truncate text-xs font-extrabold text-[#0B1942]">{s.title}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void openTeacherSession(s.id)}
                              className="shrink-0 rounded-xl bg-[#0B1942] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#6D28D9] cursor-pointer"
                            >
                              {s.status === 'live' ? 'Control Live' : 'Go Live'}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {myChannel?.youtubeLiveVideoId && (
                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <h2 className="mb-2.5 flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-500">
                        <Youtube className="h-4 w-4 text-rose-600" /> Embedded Channel YouTube Live Preview
                      </h2>
                      <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
                        <iframe
                          title={`${myChannel.channelName} YouTube Live`}
                          src={buildYouTubeEmbedSrc(myChannel.youtubeLiveVideoId, false)}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="h-full w-full"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div>
                    <h2 className="text-base font-black text-[#0B1942]">Channel Profile &amp; YouTube Settings</h2>
                    <p className="text-xs text-slate-500">
                      Update your public handle, bio, YouTube Live stream link, and brand theme.
                    </p>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="text-xs font-bold text-slate-700">Channel Handle *</label>
                      <div className="mt-1 flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3">
                        <span className="text-xs font-bold text-slate-400">@</span>
                        <input
                          value={chHandle}
                          onChange={(e) => setChHandle(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                          placeholder="the-cadet-campus"
                          className="w-full bg-transparent py-2.5 pl-1 text-xs font-semibold outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700">Channel / Coaching Name *</label>
                      <input
                        value={chName}
                        onChange={(e) => setChName(e.target.value)}
                        placeholder="The Cadet Campus"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-slate-700">Tagline</label>
                      <input
                        value={chTagline}
                        onChange={(e) => setChTagline(e.target.value)}
                        placeholder="Daily Live MCQ Classes for SSC, Sainik School & NDA"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-slate-700">About / Bio</label>
                      <textarea
                        rows={3}
                        value={chBio}
                        onChange={(e) => setChBio(e.target.value)}
                        placeholder="Tell students about your subjects, exam schedule, and test series..."
                        className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700">YouTube Live Stream URL (Embedded on Channel)</label>
                      <input
                        value={chYoutubeLiveUrl}
                        onChange={(e) => setChYoutubeLiveUrl(e.target.value)}
                        placeholder="Paste YouTube Live or Video URL"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700">YouTube Channel URL</label>
                      <input
                        value={chYoutubeChannelUrl}
                        onChange={(e) => setChYoutubeChannelUrl(e.target.value)}
                        placeholder="Your YouTube channel link"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700">Cover Banner Tagline</label>
                      <input
                        value={chBannerTagline}
                        onChange={(e) => setChBannerTagline(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700">Brand Accent Color</label>
                      <div className="mt-1 flex items-center gap-2">
                        <input
                          type="color"
                          value={chAccentColor}
                          onChange={(e) => setChAccentColor(e.target.value)}
                          className="h-9 w-12 rounded-lg border border-slate-200 cursor-pointer"
                        />
                        <span className="font-mono text-xs text-slate-600">{chAccentColor}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={savingChannel}
                    onClick={() => void handleSaveChannel()}
                    className="mt-5 w-full rounded-xl bg-[#6D28D9] py-3 text-xs font-black text-white hover:bg-[#5B21B6] disabled:opacity-50 cursor-pointer"
                  >
                    {savingChannel ? 'Saving Channel…' : 'Save & Publish Channel Page'}
                  </button>
                </div>
              </div>
            )}

            {/* ================= 6. STUDENT LIVE VIEWER ================= */}
            {tab === 'viewer' && activeSession && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('explore')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1942] cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Back
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void shareLink(
                          'Class',
                          `/mcq-studio?session=${encodeURIComponent(activeSession.id)}`,
                          `Watch "${activeSession.title}" live MCQ class on MCQCast (Powered by ELTNOY Technology):`,
                          true,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" /> Share Class
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleFullscreen()}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0B1942] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                    >
                      {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                      {isFullscreen ? 'Exit Full' : 'Full Screen'}
                    </button>
                  </div>
                </div>

                <div
                  ref={stageRef}
                  className={`relative flex min-h-[450px] flex-col justify-between overflow-hidden rounded-3xl border border-slate-200 shadow-lg ${activeTheme.stageClass}`}
                >
                  {activeSession.isFreeTrial && (
                    <div className="pointer-events-none absolute bottom-14 right-4 z-20 flex items-center gap-1.5 rounded-xl border border-white/30 bg-slate-950/75 px-3 py-1.5 text-white shadow-lg backdrop-blur-xs">
                      <span className="inline-block h-2 w-2 rounded-full bg-[#00C896]" />
                      <span className="text-[11px] font-black tracking-wide">MCQBoost</span>
                      <span className="rounded bg-amber-400 px-1 py-0.5 text-[9px] font-black text-slate-950">DEMO</span>
                    </div>
                  )}
                  <div className="p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
                      <div>
                        <p className="text-xs font-bold text-amber-300">{activeSession.subject} · {activeSession.teacherName}</p>
                        <h2 className="text-lg font-black">{activeSession.title}</h2>
                      </div>
                      <span className="rounded-xl bg-white/15 px-3 py-1 text-xs font-black">
                        Q {activeSession.currentQuestionIndex + 1} / {activeSession.questions.length || 1}
                      </span>
                    </div>

                    {currentQ ? (
                      <div className="mt-5 max-w-3xl space-y-4">
                        <p className={`text-lg font-extrabold leading-relaxed sm:text-2xl ${activeTheme.questionTextClass}`}>
                          {currentQ.questionText}
                        </p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {currentQ.options.map((opt, idx) => {
                            const isRevealed = activeSession.revealedOptionIndex === idx;
                            const isCorrect = currentQ.correctIndex === idx;
                            return (
                              <div
                                key={idx}
                                className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-sm font-bold ${
                                  isRevealed || (isCorrect && activeSession.revealedOptionIndex !== null)
                                    ? activeTheme.optionActiveClass
                                    : activeTheme.optionClass
                                }`}
                              >
                                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-black/20 text-xs font-black">
                                  {OPTION_LETTERS[idx]}
                                </span>
                                <span>{opt}</span>
                              </div>
                            );
                          })}
                        </div>
                        {activeSession.showExplanation && currentQ.explanation && (
                          <div className="rounded-2xl border border-emerald-300/40 bg-black/35 p-4 text-sm text-emerald-100">
                            <p className="text-xs font-black uppercase text-emerald-300">Explanation</p>
                            <p className="mt-1 whitespace-pre-wrap">{currentQ.explanation}</p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="mt-10 text-sm opacity-80">Waiting for educator…</p>
                    )}

                    {activeSession.youtubeVideoId && (
                      <div className="mt-6 w-full max-w-[300px] overflow-hidden rounded-2xl border-2 border-amber-300 bg-black shadow-2xl lg:absolute lg:bottom-12 lg:right-5 lg:mt-0">
                        <div className="aspect-video w-full">
                          <iframe
                            title="YouTube Live Class"
                            src={buildYouTubeEmbedSrc(activeSession.youtubeVideoId, true)}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="h-full w-full"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between bg-amber-400 px-5 py-2 text-xs font-black text-slate-950">
                    <span className="truncate">{activeSession.tickerText || activeSession.title}</span>
                    <span className="shrink-0 text-[10px] uppercase">Powered by ELTNOY Technology</span>
                  </div>
                </div>

                {/* Below stage: Auto Test Series + PDF Notes */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border border-emerald-200 bg-white p-5">
                    <h3 className="text-sm font-black text-[#0B1942]">Session Test Series</h3>
                    {activeSession.testSeries ? (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 p-3.5">
                        <div>
                          <p className="text-xs font-extrabold text-emerald-950">{activeSession.testSeries.title}</p>
                          <p className="text-[11px] text-emerald-800">{activeSession.testSeries.questionCount} MCQs</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void openTestSeries(activeSession.testSeries!.id)}
                          className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white cursor-pointer"
                        >
                          Attempt Now
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-slate-500">Test Series auto-publishes once the live class finishes.</p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <h3 className="text-sm font-black text-[#0B1942]">PDF Notes</h3>
                    {activeSession.notes.length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500">No PDF notes attached.</p>
                    ) : (
                      <div className="mt-3 space-y-2">
                        {activeSession.notes.map((n) => (
                          <div key={n.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
                            <div>
                              <p className="text-xs font-extrabold text-[#0B1942]">{n.title}</p>
                              <p className="text-[11px] text-slate-500">
                                {n.pricePaise > 0 ? formatInrFromPaise(n.pricePaise) : 'Free PDF'}
                              </p>
                            </div>
                            <a
                              href={n.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-[#6D28D9] px-3 py-1.5 text-[11px] font-bold text-white"
                            >
                              Open PDF <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ================= 7. TEST SERIES RUNNER ================= */}
            {tab === 'test' && activeTestSeries && (
              <McqTestRunner
                testSeries={activeTestSeries}
                questions={testQuestions}
                requiresPass={testRequiresPass}
                upiId={testUpiId}
                upiPayeeName={testUpiPayeeName}
                initialLeaderboard={testLeaderboard}
                studentAccount={studentAccount}
                studentPassOrders={studentPassOrders}
                studentPassUtr={studentPassUtr}
                studentPassBusy={studentPassBusy}
                onChangePassUtr={setStudentPassUtr}
                onSubmitPassOrder={(ev) => void handleOrderStudentPass(ev)}
                onStudentUpdated={(updated) => setStudentAccount(updated)}
                onBack={() => setTab('explore')}
                onShare={(label, sharePath, text) => void shareLink(label, sharePath, text, true)}
                notify={notify}
              />
            )}

            {/* ================= 8. EARNINGS & PAYOUTS (10% COMMISSION, ₹1,000 MIN) ================= */}
            {tab === 'earnings' && (
              <div className="mx-auto max-w-4xl space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-emerald-200 bg-white p-4">
                    <p className="text-xs font-bold text-slate-500">Available for Payout</p>
                    <p className="mt-1 text-2xl font-black text-emerald-700">
                      {formatInrFromPaise(payoutSummary?.availablePaise ?? 0)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">Minimum payout: ₹{MCQ_MIN_PAYOUT_INR}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="text-xs font-bold text-slate-500">Wallet 1 · PDF Earnings (90%)</p>
                    <p className="mt-1 text-2xl font-black text-[#0B1942]">
                      {formatInrFromPaise(payoutSummary?.pdfEarningsPaise ?? wallet?.earningsPaise ?? 0)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      ELTNOY Platform Fee: {MCQ_PLATFORM_COMMISSION_PERCENT}%
                    </p>
                  </div>
                  <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4">
                    <p className="text-xs font-bold text-teal-800">Wallet 2 · Test Series Share</p>
                    <p className="mt-1 text-2xl font-black text-teal-700">
                      {formatInrFromPaise(payoutSummary?.wallet2TestPaise ?? wallet?.wallet2TestPaise ?? 0)}
                    </p>
                    <p className="mt-1 text-[11px] text-teal-700">
                      Credited when paid students take your tests
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="text-xs font-bold text-slate-500">Total Paid Out</p>
                    <p className="mt-1 text-2xl font-black text-[#6D28D9]">
                      {formatInrFromPaise(payoutSummary?.paidOutPaise ?? 0)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Pending: {formatInrFromPaise(payoutSummary?.pendingPaise ?? 0)}
                    </p>
                  </div>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-black text-[#0B1942]">Request Bank Payout (Minimum ₹{MCQ_MIN_PAYOUT_INR})</h2>
                      <p className="mt-1 text-xs text-slate-500">
                        You keep <strong>{100 - MCQ_PLATFORM_COMMISSION_PERCENT}%</strong> of every PDF Note &amp; Test Series sale. Enter your bank details below — ELTNOY team transfers directly via NEFT/IMPS once your balance reaches <strong>₹{MCQ_MIN_PAYOUT_INR}</strong>.
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-black text-emerald-800">
                      <IndianRupee className="h-3.5 w-3.5" /> Min Request: ₹{MCQ_MIN_PAYOUT_INR}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="number"
                      min={MCQ_MIN_PAYOUT_INR}
                      value={payoutAmountInr}
                      onChange={(e) => setPayoutAmountInr(e.target.value)}
                      placeholder={`Amount in ₹ (minimum ₹${MCQ_MIN_PAYOUT_INR})`}
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold"
                    />
                    <select
                      value={payoutMethod}
                      onChange={(e) => setPayoutMethod(e.target.value as 'upi' | 'bank')}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold"
                    >
                      <option value="bank">Bank Account Transfer (NEFT / IMPS)</option>
                      <option value="upi">UPI Transfer</option>
                    </select>
                    {payoutMethod === 'bank' ? (
                      <>
                        <input
                          value={payoutBankHolder}
                          onChange={(e) => setPayoutBankHolder(e.target.value)}
                          placeholder="Account Holder Name (as per Bank Passbook)"
                          className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
                        />
                        <input
                          value={payoutBankIfsc}
                          onChange={(e) => setPayoutBankIfsc(e.target.value.toUpperCase())}
                          placeholder="IFSC Code (e.g. SBIN0001234)"
                          className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-mono uppercase"
                        />
                        <input
                          value={payoutBankAcc}
                          onChange={(e) => setPayoutBankAcc(e.target.value.replace(/\s+/g, ''))}
                          placeholder="Bank Account Number"
                          className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-mono"
                        />
                        <input
                          value={payoutBankAccConfirm}
                          onChange={(e) => setPayoutBankAccConfirm(e.target.value.replace(/\s+/g, ''))}
                          placeholder="Confirm Bank Account Number"
                          className={`rounded-xl border px-3 py-2.5 text-xs font-mono ${
                            payoutBankAccConfirm && payoutBankAcc !== payoutBankAccConfirm
                              ? 'border-rose-400 bg-rose-50/50'
                              : 'border-slate-200'
                          }`}
                        />
                      </>
                    ) : (
                      <input
                        value={payoutUpi}
                        onChange={(e) => setPayoutUpi(e.target.value)}
                        placeholder="UPI ID (e.g. teacher@upi)"
                        className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs sm:col-span-2"
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRequestPayout()}
                    className="mt-4 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    Submit Bank Payout Request (Min ₹{MCQ_MIN_PAYOUT_INR})
                  </button>
                </div>

                {payoutSummary && payoutSummary.payouts.length > 0 && (
                  <div className="rounded-3xl border border-slate-200 bg-white p-5">
                    <h3 className="text-sm font-black text-[#0B1942]">Payout History</h3>
                    <div className="mt-3 space-y-2">
                      {payoutSummary.payouts.map((p) => (
                        <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                          <div>
                            <p className="font-extrabold text-[#0B1942]">
                              {formatInrFromPaise(p.amountPaise)} · {p.payoutMethod.toUpperCase()} ({p.upiId || p.bankAccountNumber})
                            </p>
                            <p className="text-[11px] text-slate-500">{p.createdAt.slice(0, 10)}</p>
                          </div>
                          <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-[#5B21B6]">
                            {p.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ================= 8B. RECORDINGS & CLOUD VIDEO STORAGE ================= */}
            {tab === 'recordings' && (
              <div className="mx-auto max-w-5xl space-y-5">
                {/* Inline Replay Video Player */}
                {activeReplayVideo && (
                  <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-950 text-white shadow-lg">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3">
                      <div>
                        <p className="text-[11px] font-bold text-emerald-300">
                          {activeReplayVideo.subject} · {activeReplayVideo.teacherName} · {activeReplayVideo.compressionPreset}
                        </p>
                        <h2 className="text-sm font-black">{activeReplayVideo.title}</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveReplayVideo(null)}
                        className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                      >
                        Close Player
                      </button>
                    </div>
                    <div className="aspect-video w-full bg-black">
                      <video
                        key={activeReplayVideo.id}
                        src={activeReplayVideo.streamUrl}
                        controls
                        autoPlay
                        playsInline
                        className="h-full w-full"
                      />
                    </div>
                  </div>
                )}

                {/* Cloud Storage Quota & Auto-Compressor Banner */}
                <div className="rounded-3xl bg-gradient-to-r from-[#0B1942] via-[#26125E] to-[#0A5A46] p-6 text-white">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="max-w-2xl">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-emerald-200">
                        <Cloud className="h-3.5 w-3.5" /> Auto-Compressed Cloud Video Storage (VP9/VP8 · 450 kbps)
                      </span>
                      <h1 className="mt-2 text-2xl font-black">Recordings &amp; Cloud Replay Vault</h1>
                      <p className="mt-1 text-xs text-slate-200">
                        Local recordings save free to your computer. Purchase optional Cloud Storage so students can replay your auto-compressed classes anytime on your Channel Page.
                      </p>
                    </div>
                    {isSignedIn && (
                      <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#00C896] px-4 py-2.5 text-xs font-black text-[#0B1942] hover:bg-emerald-300 cursor-pointer">
                        <Upload className="h-4 w-4" />
                        {uploadingRecording ? 'Uploading…' : 'Upload .webm / .mp4 to Cloud'}
                        <input
                          type="file"
                          accept="video/webm,video/mp4"
                          disabled={uploadingRecording}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            void handleUploadRecordingToCloud({
                              blob: file,
                              durationSec: 0,
                              preset: 'uploaded-compressed',
                              mimeType: file.type || 'video/webm',
                              title: file.name.replace(/\.[^.]+$/, ''),
                              subject: 'General',
                              sessionId: null,
                            });
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>

                  {isSignedIn && wallet && (
                    <div className="mt-4 rounded-2xl bg-white/10 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                        <span>
                          Cloud Quota Used: {formatStorageBytes(wallet.storageUsedBytes)} / {formatStorageBytes(wallet.storageQuotaBytes)}
                        </span>
                        <span className="text-emerald-200">
                          {wallet.storageQuotaBytes > 0
                            ? `${Math.min(100, Math.round((wallet.storageUsedBytes / wallet.storageQuotaBytes) * 100))}% used`
                            : 'No Cloud Pack Active (Free Local Recording Only)'}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/20">
                        <div
                          className="h-full rounded-full bg-[#00C896] transition-all"
                          style={{
                            width: `${wallet.storageQuotaBytes > 0 ? Math.min(100, Math.round((wallet.storageUsedBytes / wallet.storageQuotaBytes) * 100)) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {lastRecordedBlob && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300/40 bg-emerald-500/20 px-4 py-3 text-xs">
                      <span>
                        Latest auto-compressed recording ready: <strong>{lastRecordedBlob.title}</strong> ({formatStorageBytes(lastRecordedBlob.blob.size)})
                      </span>
                      <button
                        type="button"
                        disabled={uploadingRecording}
                        onClick={() => void handleUploadRecordingToCloud()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-black text-[#0B1942] hover:bg-emerald-50 disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingRecording ? 'Uploading…' : 'Upload to Cloud Now'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Cloud Storage Packs (10GB / 50GB / 200GB) */}
                <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
                  <div>
                    <h2 className="text-base font-black text-[#0B1942]">Buy Cloud Video Storage Pack</h2>
                    <p className="text-xs text-slate-500">
                      Auto-compression keeps a 1-hour MCQ class under ~200 MB — so 10 GB holds ~50 full recorded classes!
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    {MCQ_STORAGE_PACKS.map((p) => {
                      const selected = selectedStoragePack === p.code;
                      return (
                        <button
                          key={p.code}
                          type="button"
                          onClick={() => setSelectedStoragePack(p.code)}
                          className={`rounded-2xl border-2 p-4 text-left transition cursor-pointer ${
                            selected ? 'border-[#6D28D9] bg-purple-50 shadow-xs' : 'border-slate-200 bg-white hover:border-purple-200'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-[#6D28D9]">{p.label}</span>
                            {p.highlight && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                                Best Value
                              </span>
                            )}
                          </div>
                          <p className="mt-2 text-2xl font-black text-[#0B1942]">₹{p.amountInr}</p>
                          <p className="mt-1 text-xs font-extrabold text-emerald-700">{p.gb} GB Auto-Compressed Storage</p>
                          <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                            <Check className="h-3.5 w-3.5 text-emerald-600" /> Instant student replay on Channel Page
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  {(() => {
                    const activeStorage = MCQ_STORAGE_PACKS.find((p) => p.code === selectedStoragePack) ?? MCQ_STORAGE_PACKS[0];
                    const upiId = testUpiId || '8816876007@jio';
                    const upiPayee = testUpiPayeeName || 'ELTNOY Technology';
                    const upiUri = buildUpiUri({
                      upiId,
                      payeeName: upiPayee,
                      amountPaise: activeStorage.amountInr * 100,
                      note: `MCQCast Storage ${activeStorage.gb}GB ${teacherAccount?.email || ''}`.trim(),
                    });
                    const qrSvg = generateQrSvgMarkup(upiUri);
                    return (
                      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-purple-100 bg-purple-50/40 p-4 md:grid-cols-12">
                        <div className="flex flex-col items-center justify-center text-center md:col-span-4">
                          <p className="text-[11px] font-black text-[#0B1942]">Scan &amp; Pay ₹{activeStorage.amountInr} ({activeStorage.gb} GB)</p>
                          <div
                            className="mt-2 h-32 w-32 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs [&_svg]:h-full [&_svg]:w-full"
                            dangerouslySetInnerHTML={{ __html: qrSvg }}
                          />
                          <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-bold text-slate-800">
                            <span className="font-mono">{upiId}</span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(upiId);
                                notify('ok', `UPI ID copied: ${upiId}`);
                              }}
                              className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-black text-[#6D28D9] cursor-pointer"
                            >
                              Copy
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-col justify-center gap-2.5 md:col-span-8">
                          <p className="text-xs text-slate-600">
                            Pay <strong>₹{activeStorage.amountInr}</strong> to <strong>{upiPayee}</strong> ({upiId}) for{' '}
                            <strong>+{activeStorage.gb} GB Cloud Video Storage</strong>, then submit your 12-digit UTR below.
                          </p>
                          <div className="flex flex-col gap-3 sm:flex-row">
                            <input
                              value={storageUtrInput}
                              onChange={(e) => setStorageUtrInput(e.target.value)}
                              placeholder="Enter 12-digit UPI UTR / Transaction ID for Cloud Storage"
                              className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleOrderStoragePack()}
                              className="rounded-xl bg-[#6D28D9] px-6 py-2.5 text-xs font-black text-white hover:bg-[#5B21B6] cursor-pointer"
                            >
                              Order Cloud Storage
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                  {storageOrders.length > 0 && (
                    <div className="space-y-1.5 pt-2">
                      <p className="text-xs font-black text-slate-600">Recent Storage Orders</p>
                      {storageOrders.map((o) => (
                        <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs">
                          <span>
                            <strong>{o.gb} GB</strong> ({formatInrFromPaise(o.amountPaise)}) · UTR: {o.utrNumber}
                          </span>
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-900">
                            {o.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Teacher's My Cloud Recordings */}
                {isSignedIn && (
                  <section className="rounded-3xl border border-slate-200 bg-white p-6">
                    <h2 className="text-base font-black text-[#0B1942]">My Cloud Recordings ({myRecordings.length})</h2>
                    {myRecordings.length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500">
                        No cloud recordings uploaded yet. Record a class in Teaching Studio or upload a `.webm`/`.mp4` above.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {myRecordings.map((rec) => (
                          <div key={rec.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                            <div>
                              <p className="text-xs font-extrabold text-[#0B1942]">{rec.title}</p>
                              <p className="text-[11px] text-slate-500">
                                {rec.subject} · {formatStorageBytes(rec.sizeBytes)} · {rec.durationSeconds > 0 ? formatTimerMMSS(rec.durationSeconds) : 'Video'} · {rec.compressionPreset}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setActiveReplayVideo(rec)}
                                className="inline-flex items-center gap-1 rounded-xl bg-[#6D28D9] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                              >
                                <Play className="h-3 w-3" /> Play
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleRecordingVisibility(rec)}
                                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                                  rec.isPublic
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : 'border-slate-200 bg-white text-slate-700'
                                }`}
                              >
                                {rec.isPublic ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                                {rec.isPublic ? 'Public' : 'Private'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleArchiveRecording(rec)}
                                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                                title="Archive & Free Storage"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Public Recorded Classes Grid (For Students) */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6">
                  <h2 className="text-base font-black text-[#0B1942]">Public Recorded Classes ({publicRecordings.length})</h2>
                  {publicRecordings.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">No public recorded classes available yet.</p>
                  ) : (
                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {publicRecordings.map((rec) => (
                        <div key={rec.id} className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-slate-50 p-4">
                          <div>
                            <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black text-[#5B21B6]">
                              {rec.subject}
                            </span>
                            <h3 className="mt-2 line-clamp-2 text-xs font-extrabold text-[#0B1942]">{rec.title}</h3>
                            <p className="mt-1 text-[11px] text-slate-500">
                              By {rec.teacherName} · {formatStorageBytes(rec.sizeBytes)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveReplayVideo(rec)}
                            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B1942] py-2 text-xs font-extrabold text-white hover:bg-[#182B64] cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" /> Watch Replay
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ================= 9. RECHARGE & FREE TRIAL ================= */}
            {tab === 'recharge' && (
              <div className="mx-auto max-w-4xl space-y-5">
                <div className="rounded-3xl bg-gradient-to-r from-[#0B1942] to-[#5B21B6] p-6 text-white">
                  <p className="text-xs font-bold text-emerald-300">
                    FREE TRIAL: {MCQ_FREE_TRIAL_VIDEOS} Videos × {MCQ_FREE_TRIAL_MINUTES} Minutes ({MCQ_FREE_TRIAL_SECONDS.toLocaleString('en-IN')} sec)
                  </p>
                  <h1 className="mt-1 text-2xl font-black">
                    Recharge ₹199 → Add 1,08,000 Seconds (30 Hours)
                  </h1>
                  <p className="mt-1 text-xs text-purple-100">
                    Seconds deduct only while your paid live session is running. Unused seconds never expire.
                  </p>
                  {wallet && (
                    <div className="mt-4 flex flex-wrap gap-3 text-xs font-extrabold">
                      <span className="rounded-xl bg-white/15 px-3 py-1.5">
                        Free Trials Left: {wallet.freeTrialsRemaining} / {MCQ_FREE_TRIAL_VIDEOS}
                      </span>
                      <span className="rounded-xl bg-emerald-400/20 px-3 py-1.5 text-emerald-200">
                        Paid Balance: {wallet.creditsSeconds.toLocaleString('en-IN')} sec ({formatDurationFromSeconds(wallet.creditsSeconds)})
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {MCQ_RECHARGE_PACKS.map((p) => {
                    const selected = selectedPack === p.code;
                    return (
                      <button
                        key={p.code}
                        type="button"
                        onClick={() => setSelectedPack(p.code)}
                        className={`rounded-2xl border-2 p-5 text-left transition cursor-pointer ${
                          selected
                            ? 'border-[#6D28D9] bg-purple-50 shadow-sm'
                            : 'border-slate-200 bg-white hover:border-purple-200'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-[#6D28D9]">{p.label}</span>
                          {p.highlight && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                              Popular
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-3xl font-black text-[#0B1942]">₹{p.amountInr}</p>
                        <p className="mt-1 text-xs font-extrabold text-emerald-700">
                          {p.seconds.toLocaleString('en-IN')} seconds ({p.hours} Hours)
                        </p>
                        <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                          <Check className="h-3.5 w-3.5 text-emerald-600" /> Instant channel &amp; YouTube Live sync
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-6">
                  {(() => {
                    const activePack = MCQ_RECHARGE_PACKS.find((p) => p.code === selectedPack) ?? MCQ_RECHARGE_PACKS[0];
                    const upiId = testUpiId || '8816876007@jio';
                    const upiPayee = testUpiPayeeName || 'ELTNOY Technology';
                    const upiUri = buildUpiUri({
                      upiId,
                      payeeName: upiPayee,
                      amountPaise: activePack.amountInr * 100,
                      note: `MCQCast ${activePack.label} ${teacherAccount?.email || ''}`.trim(),
                    });
                    const qrSvg = generateQrSvgMarkup(upiUri);
                    return (
                      <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
                        <div className="flex flex-col items-center justify-center rounded-2xl border border-purple-100 bg-purple-50/50 p-4 text-center md:col-span-5">
                          <p className="text-xs font-black text-[#0B1942]">Scan &amp; Pay ₹{activePack.amountInr} via UPI</p>
                          <div
                            className="mt-3 h-40 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-xs [&_svg]:h-full [&_svg]:w-full"
                            dangerouslySetInnerHTML={{ __html: qrSvg }}
                          />
                          <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800">
                            <span className="font-mono">{upiId}</span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(upiId);
                                notify('ok', `UPI ID copied: ${upiId}`);
                              }}
                              className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-black text-[#6D28D9] hover:bg-purple-100 cursor-pointer"
                            >
                              Copy
                            </button>
                          </div>
                          <a
                            href={upiUri}
                            className="mt-2 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-emerald-700"
                          >
                            Pay ₹{activePack.amountInr} in UPI App
                          </a>
                        </div>
                        <div className="flex flex-col justify-center md:col-span-7">
                          <h2 className="text-sm font-black text-[#0B1942]">Step 2: Submit UPI Payment UTR</h2>
                          <p className="mt-1 text-xs text-slate-600">
                            Pay <strong>₹{activePack.amountInr}</strong> to <strong>{upiPayee}</strong> ({upiId}) for{' '}
                            <strong>{activePack.hours} Hours ({activePack.seconds.toLocaleString('en-IN')} sec)</strong>, then enter your 12-digit UTR below. Super Admin verifies &amp; credits your balance.
                          </p>
                          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                            <input
                              value={utrInput}
                              onChange={(e) => setUtrInput(e.target.value)}
                              placeholder="Enter 12-digit UPI UTR / Transaction ID"
                              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleRecharge()}
                              className="rounded-xl bg-[#6D28D9] px-6 py-2.5 text-xs font-black text-white hover:bg-[#5B21B6] cursor-pointer"
                            >
                              Submit Recharge Request
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                  {rechargeOrders.length > 0 && (
                    <div className="mt-5 space-y-2">
                      <h3 className="text-xs font-black text-slate-600">Recent Recharge History</h3>
                      {rechargeOrders.map((o) => (
                        <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                          <span>
                            <strong>{formatInrFromPaise(o.amountPaise)}</strong> · {o.seconds.toLocaleString('en-IN')} sec ({o.hours}h) · UTR: {o.utrNumber}
                          </span>
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-900">
                            {o.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </main>

          {/* Persistent Footer Branding */}
          <footer className="border-t border-slate-200 bg-white px-4 py-3 text-center text-[11px] font-semibold text-slate-500">
            <span className="font-black text-[#0B1942]">MCQCast</span> — Create. Teach. Broadcast. ·{' '}
            <span className="font-extrabold text-[#6D28D9]">Powered by ELTNOY Technology</span>
          </footer>
        </div>
        </div>
      </div>
    </div>
  );
};

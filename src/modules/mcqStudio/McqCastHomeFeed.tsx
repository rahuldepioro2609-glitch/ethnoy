import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  Bookmark,
  BookOpen,
  Brain,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Compass,
  FlaskConical,
  Globe2,
  GraduationCap,
  Home,
  Landmark,
  LogOut,
  Menu,
  Play,
  Plus,
  Radio,
  Search,
  Share2,
  Sigma,
  Sparkles,
  ThumbsUp,
  User,
  UserPlus,
  Users,
  Video,
  Wallet,
  X,
  Youtube,
} from 'lucide-react';
import type {
  McqChannelProfile,
  McqRecordingItem,
  McqSessionSummary,
  McqStudentAccount,
  McqTeacherAccount,
  McqTestSeriesSummary,
  McqWallet,
} from './types';

export interface McqCastHomeFeedProps {
  channels: McqChannelProfile[];
  sessions: McqSessionSummary[];
  recordings: McqRecordingItem[];
  testSeries: McqTestSeriesSummary[];
  wallet: McqWallet | null;
  followingIds: Set<string>;
  teacherAccount: McqTeacherAccount | null;
  studentAccount: McqStudentAccount | null;
  isSignedIn: boolean;
  onHomePlatform: () => void;
  onOpenTeacherLogin: () => void;
  onOpenStudentLogin: () => void;
  onOpenTeacherDashboard: () => void;
  onOpenTeacherStudio: () => void;
  onOpenMyChannel: () => void;
  onOpenWallet: () => void;
  onOpenRecordings: () => void;
  onOpenChannel: (handle: string) => void;
  onOpenSession: (sessionId: string) => void;
  onOpenTestSeries: (testSeriesId: string) => void;
  onFollowChannel: (handle: string) => void;
  onShare: (label: string, path: string, text: string) => void;
  onTeacherLogout: () => void;
  onStudentLogout: () => void;
}

type FeedNavId = 'home' | 'mcq-mart' | 'discover' | 'live' | 'videos' | 'following' | 'saved' | 'my-channel';

const SUBJECT_FILTERS = [
  { id: 'all', label: 'All Subjects', icon: null },
  { id: 'maths', label: 'Maths', icon: Sigma },
  { id: 'gs', label: 'GS', icon: Landmark },
  { id: 'science', label: 'Science', icon: FlaskConical },
  { id: 'reasoning', label: 'Reasoning', icon: Brain },
] as const;

const EXTRA_SUBJECT_FILTERS = [
  { id: 'english', label: 'English' },
  { id: 'hindi', label: 'Hindi' },
  { id: 'computer', label: 'Computer' },
  { id: 'current affairs', label: 'Current Affairs' },
  { id: 'history', label: 'History' },
] as const;

const SAMPLE_HERO_MCQ = {
  question: 'Which of the following is the longest river in India?',
  options: ['Ganga', 'Brahmaputra', 'Godavari', 'Narmada'],
  correctIndex: 0,
  explanation: 'The Ganga (~2,525 km) is the longest river flowing predominantly within India.',
};

interface ShowcaseTeacher {
  key: string;
  name: string;
  initials: string;
  logoUrl?: string;
  handle: string | null;
  userId: string | null;
  live: boolean;
  liveSessionId: string | null;
  followerCount: number;
  tagline: string;
  gradient: string;
  ring: string;
}

interface ShowcaseVideo {
  id: string;
  title: string;
  academy: string;
  subject: string;
  duration: string;
  gradient: string;
  badgeBg: string;
  Icon: React.ElementType;
  streamUrl?: string;
  sessionId?: string;
  teacherId?: string;
  isDemo?: boolean;
}

interface ShowcaseLiveRow {
  id: string;
  title: string;
  academy: string;
  subject: string;
  gradient: string;
  initials: string;
  sessionId: string | null;
  teacherId?: string;
  questionCount?: number;
}

interface ShowcaseUpcomingRow {
  id: string;
  title: string;
  academy: string;
  subject: string;
  initials: string;
  gradient: string;
  sessionId: string | null;
}

const DEMO_TEACHERS: ShowcaseTeacher[] = [
  { key: 't1', name: 'Amit Sir', initials: 'AS', handle: null, userId: null, live: true, liveSessionId: null, followerCount: 1240, tagline: 'SSC & Maths Marathon', gradient: 'from-blue-600 to-indigo-800', ring: 'from-rose-500 via-orange-400 to-cyan-400' },
  { key: 't2', name: "Neha Ma'am", initials: 'NM', handle: null, userId: null, live: true, liveSessionId: null, followerCount: 980, tagline: 'GS & Indian Polity', gradient: 'from-rose-500 to-purple-700', ring: 'from-rose-500 via-pink-500 to-cyan-400' },
  { key: 't3', name: 'Rohit Sir', initials: 'RS', handle: null, userId: null, live: true, liveSessionId: null, followerCount: 860, tagline: 'General Science MCQs', gradient: 'from-teal-600 to-emerald-800', ring: 'from-rose-500 via-red-400 to-blue-400' },
  { key: 't4', name: "Prerna Ma'am", initials: 'PM', handle: null, userId: null, live: false, liveSessionId: null, followerCount: 740, tagline: 'Reasoning & Aptitude', gradient: 'from-indigo-500 to-blue-700', ring: 'from-cyan-400 to-blue-500' },
  { key: 't5', name: 'Sandeep Sir', initials: 'SS', handle: null, userId: null, live: false, liveSessionId: null, followerCount: 620, tagline: 'MPPSC & State Exams', gradient: 'from-slate-600 to-blue-900', ring: 'from-cyan-400 to-teal-400' },
  { key: 't6', name: "Kavita Ma'am", initials: 'KM', handle: null, userId: null, live: false, liveSessionId: null, followerCount: 590, tagline: 'Geography & Static GK', gradient: 'from-purple-600 to-indigo-800', ring: 'from-sky-400 to-indigo-400' },
];

const DEMO_VIDEOS: ShowcaseVideo[] = [
  { id: 'v1', title: 'Quantitative Aptitude', academy: 'Maths Hub Academy', subject: 'Maths', duration: '42:18', gradient: 'from-[#0A2558] via-[#0B5EB5] to-[#00B4D8]', badgeBg: 'bg-blue-600', Icon: Sigma, isDemo: true },
  { id: 'v2', title: 'Indian Polity', academy: 'Civics Point', subject: 'GS', duration: '56:07', gradient: 'from-[#4A2511] via-[#9C6615] to-[#1E3A5F]', badgeBg: 'bg-purple-700', Icon: Landmark, isDemo: true },
  { id: 'v3', title: 'General Science', academy: 'SciQuest Academy', subject: 'Science', duration: '47:36', gradient: 'from-[#0D2B3E] via-[#1B5E6F] to-[#0D9488]', badgeBg: 'bg-emerald-600', Icon: FlaskConical, isDemo: true },
  { id: 'v4', title: 'Geography of India', academy: 'Aarohan Academy', subject: 'GS', duration: '50:25', gradient: 'from-[#0E2A47] via-[#1D5B79] to-[#2B8A6E]', badgeBg: 'bg-sky-600', Icon: Globe2, isDemo: true },
];

const DEMO_LIVE_ROWS: ShowcaseLiveRow[] = [
  { id: 'l1', title: 'Trigonometry – MCQ Practice', academy: 'Aarohan Academy', subject: 'Maths', gradient: 'from-[#081F44] to-[#1E6091]', initials: 'AA', sessionId: null },
  { id: 'l2', title: 'Indian Economy – MCQs', academy: 'Civics Point', subject: 'GS', gradient: 'from-[#1E3A5F] to-[#457B9D]', initials: 'CP', sessionId: null },
  { id: 'l3', title: 'General Science – MCQ Practice', academy: 'SciQuest Academy', subject: 'Science', gradient: 'from-[#0B1E38] to-[#0E7490]', initials: 'SQ', sessionId: null },
  { id: 'l4', title: 'Quantitative Aptitude – MCQ Marathon', academy: 'Maths Hub Academy', subject: 'Maths', gradient: 'from-[#0A2540] to-[#0284C7]', initials: 'MH', sessionId: null },
  { id: 'l5', title: 'Geography of India – MCQs', academy: 'Aarohan Academy', subject: 'GS', gradient: 'from-[#163A32] to-[#0D9488]', initials: 'AA', sessionId: null },
];

const DEMO_UPCOMING: ShowcaseUpcomingRow[] = [
  { id: 'u1', title: 'Reasoning MCQ Practice', academy: 'Nirman Classes', subject: 'Reasoning', initials: 'NC', gradient: 'from-slate-700 to-blue-900', sessionId: null },
  { id: 'u2', title: 'Static GK – Important MCQs', academy: 'Lakshya Edu', subject: 'GS', initials: 'LE', gradient: 'from-indigo-700 to-slate-900', sessionId: null },
  { id: 'u3', title: 'Indian Economy – MCQ Session', academy: 'Civics Point', subject: 'GS', initials: 'CP', gradient: 'from-teal-700 to-emerald-900', sessionId: null },
];

const LOW_BALANCE_SECONDS = 3600;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatVideoDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '30:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function readStoredSet(key: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export const McqCastHomeFeed: React.FC<McqCastHomeFeedProps> = ({
  channels,
  sessions,
  recordings,
  testSeries,
  wallet,
  followingIds,
  teacherAccount,
  studentAccount,
  isSignedIn,
  onHomePlatform,
  onOpenTeacherLogin,
  onOpenStudentLogin,
  onOpenTeacherDashboard,
  onOpenTeacherStudio,
  onOpenMyChannel,
  onOpenWallet,
  onOpenRecordings,
  onOpenChannel,
  onOpenSession,
  onOpenTestSeries,
  onFollowChannel,
  onShare,
  onTeacherLogout,
  onStudentLogout,
}) => {
  const [activeNav, setActiveNav] = useState<FeedNavId>('home');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [moreSubjectsOpen, setMoreSubjectsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [likedIds, setLikedIds] = useState<Set<string>>(() => readStoredSet('mcqcast_liked_ids'));
  const [savedIds, setSavedIds] = useState<Set<string>>(() => readStoredSet('mcqcast_saved_ids'));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sampleSelectedOpt, setSampleSelectedOpt] = useState<number | null>(null);
  const [playingVideo, setPlayingVideo] = useState<ShowcaseVideo | null>(null);
  const [feedToast, setFeedToast] = useState<string | null>(null);
  const [mcqMartMenuOpen, setMcqMartMenuOpen] = useState<boolean>(true);

  const moreSubjectsRef = useRef<HTMLDivElement | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (moreSubjectsOpen && moreSubjectsRef.current && !moreSubjectsRef.current.contains(target)) {
        setMoreSubjectsOpen(false);
      }
      if (notifOpen && notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [moreSubjectsOpen, notifOpen]);

  const showToast = (msg: string) => {
    setFeedToast(msg);
    window.setTimeout(() => {
      setFeedToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const toggleLike = (id: string) => {
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        window.localStorage.setItem('mcqcast_liked_ids', JSON.stringify(Array.from(next)));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      const willSave = !next.has(id);
      if (willSave) next.add(id);
      else next.delete(id);
      try {
        window.localStorage.setItem('mcqcast_saved_ids', JSON.stringify(Array.from(next)));
      } catch {
        // ignore storage errors
      }
      showToast(willSave ? 'Saved to your Saved list.' : 'Removed from Saved list.');
      return next;
    });
  };

  const matchesFilter = (title: string, subject: string, academy: string) => {
    const q = searchQuery.trim().toLowerCase();
    const hay = `${title} ${subject} ${academy}`.toLowerCase();
    if (q && !hay.includes(q)) return false;
    if (subjectFilter === 'all') return true;
    if (subjectFilter === 'gs') {
      return (
        hay.includes('gs') ||
        hay.includes('general studies') ||
        hay.includes('polity') ||
        hay.includes('economy') ||
        hay.includes('geography') ||
        hay.includes('gk')
      );
    }
    return hay.includes(subjectFilter);
  };

  const teacherBubbles: ShowcaseTeacher[] = useMemo(() => {
    if (channels.length > 0) {
      const palettes = [
        'from-blue-600 to-indigo-800',
        'from-rose-500 to-purple-700',
        'from-teal-600 to-emerald-800',
        'from-indigo-500 to-blue-700',
        'from-slate-600 to-blue-900',
        'from-purple-600 to-indigo-800',
      ];
      const seenUsers = new Set<string>();
      const seenNames = new Set<string>();
      const dedupedChannels = channels.filter((ch) => {
        const uid = (ch.userId || '').trim().toLowerCase();
        const nm = (ch.channelName || '').trim().toLowerCase().replace(/\s+/g, ' ');
        if (uid && seenUsers.has(uid)) return false;
        if (nm && seenNames.has(nm)) return false;
        if (uid) seenUsers.add(uid);
        if (nm) seenNames.add(nm);
        return true;
      });
      const real = dedupedChannels.map((ch, i) => ({
        key: ch.userId,
        name: ch.channelName,
        initials: getInitials(ch.channelName),
        logoUrl: ch.logoUrl || '',
        handle: ch.handle,
        userId: ch.userId,
        live: Boolean(ch.liveSessionId),
        liveSessionId: ch.liveSessionId ?? null,
        followerCount: ch.followerCount ?? 0,
        tagline: ch.tagline || 'Live MCQ Educator',
        gradient: palettes[i % palettes.length],
        ring: ch.liveSessionId ? 'from-rose-500 via-orange-400 to-cyan-400' : 'from-cyan-400 to-blue-500',
      }));
      if (activeNav === 'following') {
        return real.filter((t) => t.userId && followingIds.has(t.userId));
      }
      return real;
    }
    return [];
  }, [channels, activeNav, followingIds]);

  const liveSessions = useMemo(
    () => sessions.filter((s) => s.status === 'live'),
    [sessions],
  );

  const heroSession = liveSessions[0] ?? sessions[0] ?? null;

  const liveNowRows: ShowcaseLiveRow[] = useMemo(() => {
    let source = liveSessions;
    if (activeNav === 'following' && followingIds.size > 0) {
      source = source.filter((s) => followingIds.has(s.teacherId));
    }
    const filtered = source.filter((s) => matchesFilter(s.title, s.subject, s.teacherName));
    if (filtered.length > 0) {
      const grads = [
        'from-[#081F44] to-[#1E6091]',
        'from-[#1E3A5F] to-[#457B9D]',
        'from-[#0B1E38] to-[#0E7490]',
        'from-[#0A2540] to-[#0284C7]',
        'from-[#163A32] to-[#0D9488]',
      ];
      return filtered.map((s, i) => ({
        id: s.id,
        title: s.title,
        academy: s.teacherName,
        subject: s.subject,
        gradient: grads[i % grads.length],
        initials: getInitials(s.teacherName),
        sessionId: s.id,
        teacherId: s.teacherId,
        questionCount: s.questionCount,
      }));
    }
    return [];
  }, [liveSessions, searchQuery, subjectFilter, activeNav, followingIds]);

  const upcomingRows: ShowcaseUpcomingRow[] = useMemo(() => {
    const drafts = sessions.filter((s) => s.status === 'draft');
    const filtered = drafts.filter((s) => matchesFilter(s.title, s.subject, s.teacherName));
    if (filtered.length > 0) {
      const grads = ['from-slate-700 to-blue-900', 'from-indigo-700 to-slate-900', 'from-teal-700 to-emerald-900'];
      return filtered.slice(0, 6).map((s, i) => ({
        id: s.id,
        title: s.title,
        academy: s.teacherName,
        subject: s.subject,
        initials: getInitials(s.teacherName),
        gradient: grads[i % grads.length],
        sessionId: s.id,
      }));
    }
    return [];
  }, [sessions, searchQuery, subjectFilter]);

  const videoCards: ShowcaseVideo[] = useMemo(() => {
    const realVideos: ShowcaseVideo[] = recordings.map((rec, i) => {
      const grads = [
        'from-[#0A2558] via-[#0B5EB5] to-[#00B4D8]',
        'from-[#4A2511] via-[#9C6615] to-[#1E3A5F]',
        'from-[#0D2B3E] via-[#1B5E6F] to-[#0D9488]',
        'from-[#0E2A47] via-[#1D5B79] to-[#2B8A6E]',
      ];
      const badges = ['bg-blue-600', 'bg-purple-700', 'bg-emerald-600', 'bg-sky-600'];
      const icons = [Sigma, Landmark, FlaskConical, Globe2];
      return {
        id: rec.id,
        title: rec.title,
        academy: rec.teacherName,
        subject: rec.subject,
        duration: formatVideoDuration(rec.durationSeconds),
        gradient: grads[i % grads.length],
        badgeBg: badges[i % badges.length],
        Icon: icons[i % icons.length],
        streamUrl: rec.streamUrl,
        sessionId: rec.sessionId ?? undefined,
        teacherId: rec.teacherId,
      };
    });

    let filtered = realVideos.filter((v) => matchesFilter(v.title, v.subject, v.academy));
    if (activeNav === 'saved') {
      filtered = filtered.filter((v) => savedIds.has(v.id));
    } else if (activeNav === 'following') {
      filtered = followingIds.size > 0 ? filtered.filter((v) => v.teacherId && followingIds.has(v.teacherId)) : [];
    }
    return filtered;
  }, [recordings, searchQuery, subjectFilter, activeNav, savedIds, followingIds]);

  const filteredTestSeries = useMemo(() => {
    let list = testSeries.filter((ts) => matchesFilter(ts.title, ts.subject, ts.teacherName));
    if (activeNav === 'following' && followingIds.size > 0) {
      const sessionTeacherMap = new Map(sessions.map((s) => [s.id, s.teacherId]));
      const followedNames = new Set(
        channels
          .filter((c) => followingIds.has(c.userId))
          .flatMap((c) => [c.channelName.toLowerCase(), c.handle.toLowerCase()]),
      );
      list = list.filter((ts) => {
        const tid = sessionTeacherMap.get(ts.sessionId);
        return (tid ? followingIds.has(tid) : false) || followedNames.has(ts.teacherName.toLowerCase());
      });
    }
    return list;
  }, [testSeries, sessions, channels, searchQuery, subjectFilter, activeNav, followingIds]);

  const isLowBalanceTeacher = Boolean(
    isSignedIn &&
      wallet &&
      ((wallet.creditsSeconds > 0 && wallet.creditsSeconds <= LOW_BALANCE_SECONDS) ||
        (wallet.creditsSeconds === 0 && wallet.freeTrialsRemaining === 0)),
  );

  const isStudentOnly = Boolean(studentAccount) && !isSignedIn;

  const mcqMartSubItems: Array<{ id: FeedNavId; label: string; Icon: React.ElementType; badge?: number }> = [
    { id: 'mcq-mart', label: 'Test Series', Icon: BookOpen, badge: testSeries.length > 0 ? testSeries.length : undefined },
    { id: 'live', label: 'Live Classes', Icon: Radio, badge: liveSessions.length > 0 ? liveSessions.length : undefined },
    { id: 'videos', label: 'Teacher Videos', Icon: Play },
  ];

  const navItemsAfterMart: Array<{ id: FeedNavId; label: string; Icon: React.ElementType; badge?: number }> = [
    { id: 'following', label: 'Following', Icon: Users, badge: followingIds.size > 0 ? followingIds.size : undefined },
    { id: 'saved', label: 'Saved', Icon: Bookmark, badge: savedIds.size > 0 ? savedIds.size : undefined },
    ...(!isStudentOnly ? [{ id: 'my-channel' as FeedNavId, label: 'My Channel', Icon: Youtube }] : []),
    { id: 'discover', label: 'Discover', Icon: Compass },
  ];

  const handleSidebarSelect = (id: FeedNavId) => {
    setMobileMenuOpen(false);
    if (id === 'my-channel') {
      onOpenMyChannel();
      return;
    }
    setActiveNav(id);
  };

  const handleOpenVideoCard = (vid: ShowcaseVideo) => {
    if (vid.streamUrl) {
      setPlayingVideo(vid);
      return;
    }
    if (vid.sessionId) {
      onOpenSession(vid.sessionId);
      return;
    }
    showToast(`"${vid.title}" is a preview showcase. Sign in as a teacher to record & publish your own classes!`);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col border-r border-[#D8C7FF] bg-gradient-to-b from-[#F5F0FF] via-[#EDE6FF] to-[#E4D9FF] text-[#2E1065]">
      {/* Brand Header */}
      <div className="px-4 pb-5 pt-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setActiveNav('home')}
            className="flex flex-col items-start text-left cursor-pointer group"
          >
            <div className="flex items-center gap-2">
              <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B5CF6] via-[#7C3AED] to-[#6D28D9] shadow-[0_4px_14px_rgba(139,92,246,0.38)]">
                <Play className="h-4 w-4 fill-white text-white ml-0.5" />
              </div>
              <div>
                <div className="text-[20px] font-black leading-none tracking-tight">
                  <span className="text-[#2E1065]">MCQ</span>
                  <span className="text-[#7C3AED]">Cast</span>
                </div>
                <p className="mt-1 text-[10px] font-semibold tracking-wide text-[#5B21B6]/80">
                  by ELTNOY Technology
                </p>
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1 text-[#5B21B6] hover:bg-[#DDD0FF] lg:hidden cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-3 h-px w-full bg-gradient-to-r from-[#8B5CF6]/50 via-[#C4B5FD]/60 to-transparent" />
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 px-3 overflow-y-auto">
        {/* 1. Home */}
        <button
          type="button"
          onClick={() => handleSidebarSelect('home')}
          className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold transition cursor-pointer ${
            activeNav === 'home'
              ? 'bg-[#8B5CF6] text-white shadow-[0_4px_12px_rgba(139,92,246,0.35)]'
              : 'text-[#3B1764] hover:bg-[#E2D4FF]/80 hover:text-[#2E1065]'
          }`}
        >
          <span className="flex items-center gap-3">
            <Home className={`h-[18px] w-[18px] ${activeNav === 'home' ? 'text-white' : 'text-[#6D28D9]'}`} />
            <span>Home</span>
          </span>
        </button>

        {/* 2. MCQ Mart (Expandable with Test Series, Live Classes, Teacher Videos) */}
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              if (activeNav === 'mcq-mart') {
                setMcqMartMenuOpen((prev) => !prev);
              } else {
                setMcqMartMenuOpen(true);
                setActiveNav('mcq-mart');
              }
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold transition cursor-pointer ${
              activeNav === 'mcq-mart'
                ? 'bg-[#8B5CF6] text-white shadow-[0_4px_12px_rgba(139,92,246,0.35)]'
                : 'text-[#3B1764] hover:bg-[#E2D4FF]/80 hover:text-[#2E1065]'
            }`}
          >
            <span className="flex items-center gap-3">
              <Sparkles className={`h-[18px] w-[18px] ${activeNav === 'mcq-mart' ? 'text-white' : 'text-[#7C3AED]'}`} />
              <span>MCQ Mart</span>
            </span>
            {mcqMartMenuOpen ? (
              <ChevronDown className="h-4 w-4 opacity-80" />
            ) : (
              <ChevronRight className="h-4 w-4 opacity-80" />
            )}
          </button>
          {mcqMartMenuOpen && (
            <div className="ml-4 space-y-0.5 border-l-2 border-[#C4B5FD] pl-2.5 pt-0.5">
              {mcqMartSubItems.map(({ id, label, Icon, badge }) => {
                const active = activeNav === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSidebarSelect(id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#8B5CF6] text-white shadow-[0_3px_10px_rgba(139,92,246,0.35)]'
                        : 'text-[#4C1D95] hover:bg-[#E2D4FF]/80 hover:text-[#2E1065]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className={`h-4 w-4 ${active ? 'text-white' : 'text-[#7C3AED]'}`} />
                      <span>{label}</span>
                    </span>
                    {badge !== undefined && (
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${active ? 'bg-white/25 text-white' : 'bg-[#DDD0FF] text-[#5B21B6]'}`}>
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. Following, Saved, My Channel, and Discover at the bottom */}
        {navItemsAfterMart.map(({ id, label, Icon, badge }) => {
          const active = activeNav === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSidebarSelect(id)}
              className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold transition cursor-pointer ${
                active
                  ? 'bg-[#8B5CF6] text-white shadow-[0_4px_12px_rgba(139,92,246,0.35)]'
                  : 'text-[#3B1764] hover:bg-[#E2D4FF]/80 hover:text-[#2E1065]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className={`h-[18px] w-[18px] ${active ? 'text-white' : 'text-[#6D28D9]'}`} />
                <span>{label}</span>
              </span>
              {badge !== undefined && (
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${active ? 'bg-white/25 text-white' : 'bg-[#DDD0FF] text-[#5B21B6]'}`}>
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Pinned CTA (hidden for Student-only accounts) */}
      <div className="p-3.5">
        {!isStudentOnly && (
          <button
            type="button"
            onClick={isSignedIn ? onOpenTeacherStudio : onOpenTeacherLogin}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#C4B5FD] bg-white/80 px-3 py-2.5 text-[13px] font-bold text-[#5B21B6] shadow-xs transition hover:border-[#8B5CF6] hover:bg-[#8B5CF6] hover:text-white cursor-pointer"
          >
            <BarChart3 className="h-4 w-4" />
            <span>Teacher Studio</span>
          </button>
        )}
        <button
          type="button"
          onClick={onHomePlatform}
          className="mt-2 flex w-full items-center justify-center gap-1.5 py-1 text-[11px] font-semibold text-[#5B21B6]/70 hover:text-[#2E1065] cursor-pointer"
        >
          <ArrowLeft className="h-3 w-3" /> Back to ELTNOY
        </button>
      </div>
    </div>
  );

  const heroTeacherChannel = heroSession
    ? channels.find((c) => c.userId === heroSession.teacherId) ?? null
    : channels[0] ?? null;
  const isHeroFollowing = Boolean(heroTeacherChannel && followingIds.has(heroTeacherChannel.userId));

  const renderVideoGrid = (cards: ShowcaseVideo[], colsClass = 'grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4') => {
    if (cards.length === 0) {
      return (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
          {activeNav === 'saved'
            ? 'No saved videos yet. Click the bookmark icon on any video card to save it here.'
            : 'No videos match your filter.'}
        </div>
      );
    }
    return (
      <div className={`grid ${colsClass}`}>
        {cards.map((vid) => {
          const VIcon = vid.Icon;
          const liked = likedIds.has(vid.id);
          const saved = savedIds.has(vid.id);
          return (
            <article
              key={vid.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
            >
              {/* Thumbnail */}
              <button
                type="button"
                onClick={() => handleOpenVideoCard(vid)}
                className={`relative flex h-28 w-full flex-col justify-between bg-gradient-to-br ${vid.gradient} p-3 text-left text-white cursor-pointer`}
              >
                <div className="flex items-start justify-between">
                  <span className="max-w-[75%] text-sm font-black leading-tight drop-shadow-xs">
                    {vid.title}
                  </span>
                  <span className="rounded-full bg-white/20 p-1.5 backdrop-blur-xs transition group-hover:scale-110">
                    <Play className="h-3 w-3 fill-white text-white" />
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="rounded bg-black/35 px-1.5 py-0.5 text-[10px] font-bold text-cyan-100">
                    {vid.subject}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-slate-950/75 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                    <Play className="h-2.5 w-2.5 fill-white" /> {vid.duration}
                  </span>
                </div>
              </button>

              {/* Meta Row */}
              <div className="flex flex-1 flex-col justify-between p-3">
                <div className="flex items-start gap-2">
                  <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${vid.badgeBg} text-white shadow-xs`}>
                    <VIcon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-black text-[#0B1942]">{vid.title}</p>
                    <p className="truncate text-[11px] font-medium text-slate-500">{vid.academy}</p>
                  </div>
                </div>

                {/* Action Icons Row */}
                <div className="mt-3 flex items-center justify-around border-t border-slate-100 pt-2 text-slate-500">
                  <button
                    type="button"
                    onClick={() => toggleLike(vid.id)}
                    className={`inline-flex items-center gap-1 rounded-lg p-1 transition hover:bg-slate-100 cursor-pointer ${
                      liked ? 'text-[#1760FF]' : ''
                    }`}
                    aria-label="Like video"
                  >
                    <ThumbsUp className={`h-3.5 w-3.5 ${liked ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSave(vid.id)}
                    className={`inline-flex items-center gap-1 rounded-lg p-1 transition hover:bg-slate-100 cursor-pointer ${
                      saved ? 'text-[#00B88C]' : ''
                    }`}
                    aria-label="Save video"
                  >
                    <Bookmark className={`h-3.5 w-3.5 ${saved ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onShare(
                        'MCQ Video',
                        vid.sessionId ? `/mcq-studio?session=${encodeURIComponent(vid.sessionId)}` : '/mcq-studio',
                        `Watch "${vid.title}" by ${vid.academy} on MCQCast (by ELTNOY Technology):`,
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg p-1 transition hover:bg-slate-100 hover:text-[#0B1942] cursor-pointer"
                    aria-label="Share video"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  };

  const renderTestSeriesSection = (heading = 'Published MCQ Test Series') => {
    if (filteredTestSeries.length === 0) return null;
    return (
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-5 w-1 rounded-full bg-[#1760FF]" />
            <h2 className="text-[17px] font-black tracking-tight text-[#0B1942]">{heading}</h2>
          </div>
          <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-extrabold text-teal-800 border border-teal-200">
            5 Free Tests · ₹200/mo Unlimited Pass
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filteredTestSeries.slice(0, activeNav === 'discover' || activeNav === 'mcq-mart' ? 24 : 4).map((ts) => (
            <article
              key={ts.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs transition hover:border-blue-300 hover:shadow-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold text-[#1760FF]">
                    {ts.subject}
                  </span>
                  <span className="text-[10.5px] font-bold text-slate-500">{ts.questionCount} MCQs</span>
                </div>
                <p className="mt-1 truncate text-[13.5px] font-black text-[#0B1942]">{ts.title}</p>
                <p className="truncate text-[11px] font-medium text-slate-500">by {ts.teacherName}</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenTestSeries(ts.id)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1E6BFF] to-[#0A53E8] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 cursor-pointer"
              >
                <ClipboardCheck className="h-3.5 w-3.5" /> Take Test
              </button>
            </article>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="flex min-h-screen bg-[#F3F6FB] text-slate-900">
      {/* Desktop Left Dark Navy Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[212px] shrink-0 lg:block">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 h-full w-[240px] shadow-2xl">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 sm:px-5">
            {/* Left: Mobile Menu + Search Input */}
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 lg:hidden cursor-pointer"
                aria-label="Open menu"
              >
                <Menu className="h-4.5 w-4.5" />
              </button>

              <div className="relative w-full max-w-[300px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search teachers, classes, subjects or MCQs"
                  className="h-9 w-full rounded-full border border-slate-200 bg-[#F4F7FC] pl-9 pr-3 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#1E6BFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                />
              </div>

              {/* Subject Filter Pills (Desktop) */}
              <div className="hidden items-center gap-1.5 xl:flex">
                <span className="ml-2 mr-1 text-[11.5px] font-bold text-slate-500">Subject Filters:</span>
                {SUBJECT_FILTERS.map((sf) => {
                  const active = subjectFilter === sf.id;
                  const SfIcon = sf.icon;
                  return (
                    <button
                      key={sf.id}
                      type="button"
                      onClick={() => setSubjectFilter(sf.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold transition cursor-pointer ${
                        active
                          ? 'bg-[#1760FF] text-white shadow-xs'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {SfIcon && <SfIcon className="h-3.5 w-3.5" />}
                      {sf.label}
                    </button>
                  );
                })}
                <div className="relative" ref={moreSubjectsRef}>
                  <button
                    type="button"
                    onClick={() => setMoreSubjectsOpen((v) => !v)}
                    title="More subjects"
                    aria-expanded={moreSubjectsOpen}
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition cursor-pointer ${
                      EXTRA_SUBJECT_FILTERS.some((e) => e.id === subjectFilter)
                        ? 'border-[#1760FF] bg-[#1760FF] text-white'
                        : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <ChevronDown className={`h-3.5 w-3.5 transition-transform ${moreSubjectsOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {moreSubjectsOpen && (
                    <div className="absolute left-0 top-full z-40 mt-1.5 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                      {EXTRA_SUBJECT_FILTERS.map((extra) => (
                        <button
                          key={extra.id}
                          type="button"
                          onClick={() => {
                            setSubjectFilter(extra.id);
                            setMoreSubjectsOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-bold transition cursor-pointer ${
                            subjectFilter === extra.id
                              ? 'bg-blue-50 text-[#1760FF]'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>{extra.label}</span>
                          {subjectFilter === extra.id && <Check className="h-3.5 w-3.5" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Controls: + Create (Teachers/Guests only), Bell, Account */}
            <div className="flex shrink-0 items-center gap-2">
              {!isStudentOnly && (
                <button
                  type="button"
                  onClick={isSignedIn ? onOpenTeacherStudio : onOpenTeacherLogin}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-gradient-to-r from-[#1E6BFF] to-[#0A53E8] px-3.5 text-xs font-extrabold text-white shadow-sm hover:opacity-95 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Create
                </button>
              )}

              {/* Interactive Notification Bell Dropdown */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                  aria-label="Notifications"
                  aria-expanded={notifOpen}
                >
                  <Bell className="h-4 w-4" />
                  {(liveSessions.length > 0 || isLowBalanceTeacher || (studentAccount && !studentAccount.hasActivePass && studentAccount.freeTestsRemaining <= 1)) && (
                    <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 top-full z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                    <div className="flex items-center justify-between border-b border-slate-100 bg-[#071535] px-4 py-2.5 text-white">
                      <span className="text-xs font-black">MCQCast Alerts</span>
                      <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">
                        {liveSessions.length} Live
                      </span>
                    </div>
                    <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto text-xs">
                      {isLowBalanceTeacher && wallet && (
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onOpenWallet();
                          }}
                          className="flex w-full items-start gap-2.5 bg-amber-50/80 px-4 py-3 text-left hover:bg-amber-100/70 cursor-pointer"
                        >
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          <div>
                            <p className="font-extrabold text-amber-950">Low Live Balance Alert</p>
                            <p className="text-[11px] text-amber-800">
                              {wallet.creditsSeconds} sec remaining (&le; 3600s). Tap to recharge ₹199 (30 hrs).
                            </p>
                          </div>
                        </button>
                      )}
                      {studentAccount && (
                        <div className="flex items-start justify-between gap-2 bg-teal-50/60 px-4 py-3">
                          <div>
                            <p className="font-extrabold text-teal-950">
                              {studentAccount.hasActivePass ? 'Monthly Test Pass Active' : `${studentAccount.freeTestsRemaining}/5 Free Tests Left`}
                            </p>
                            <p className="text-[11px] text-teal-800">
                              {studentAccount.hasActivePass
                                ? 'Enjoy unlimited MCQ test series across all academies.'
                                : 'After 5 free tests, activate ₹200/month unlimited pass.'}
                            </p>
                          </div>
                          {!studentAccount.hasActivePass && testSeries[0] && (
                            <button
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                onOpenTestSeries(testSeries[0].id);
                              }}
                              className="shrink-0 rounded-lg bg-teal-600 px-2.5 py-1 text-[10px] font-black text-white hover:bg-teal-700 cursor-pointer"
                            >
                              Tests
                            </button>
                          )}
                        </div>
                      )}
                      {liveSessions.length > 0 ? (
                        liveSessions.slice(0, 4).map((s) => (
                          <button
                            key={`nt-${s.id}`}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onOpenSession(s.id);
                            }}
                            className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-slate-50 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-bold text-[#0B1942]">{s.title}</p>
                              <p className="text-[11px] text-slate-500">{s.teacherName} · {s.subject}</p>
                            </div>
                            <span className="shrink-0 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-black text-white">LIVE</span>
                          </button>
                        ))
                      ) : (
                        <p className="px-4 py-4 text-center text-[11px] text-slate-500">
                          No live classes right now. Check Upcoming Classes or Test Series!
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {isSignedIn ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onOpenTeacherDashboard}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-extrabold text-[#0B1942] hover:bg-blue-100 cursor-pointer"
                  >
                    <User className="h-3.5 w-3.5 text-[#1760FF]" />
                    <span className="max-w-[100px] truncate">{teacherAccount?.fullName || 'Teacher'}</span>
                  </button>
                  {teacherAccount && (
                    <button
                      type="button"
                      onClick={onTeacherLogout}
                      title="Logout"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ) : studentAccount ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (testSeries[0]) onOpenTestSeries(testSeries[0].id);
                      else setActiveNav('discover');
                    }}
                    title="View MCQ Test Series & Monthly Pass"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 text-xs font-extrabold text-teal-900 hover:bg-teal-100 cursor-pointer"
                  >
                    <GraduationCap className="h-3.5 w-3.5 text-teal-600" />
                    <span className="max-w-[100px] truncate">{studentAccount.fullName}</span>
                    <span className="rounded-full bg-teal-100 px-1.5 py-0.5 text-[10px] font-black text-teal-800">
                      {studentAccount.hasActivePass ? 'Pass' : `${studentAccount.freeTestsRemaining}/5 Free`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onStudentLogout}
                    title="Student Logout"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onOpenTeacherLogin}
                    className="hidden h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-[#0B1942] hover:bg-slate-50 sm:inline-flex cursor-pointer"
                  >
                    <User className="h-3.5 w-3.5" /> Teacher Login
                  </button>
                  <button
                    type="button"
                    onClick={onOpenStudentLogin}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1E6BFF] to-[#0052E5] px-3.5 text-xs font-extrabold text-white shadow-sm hover:opacity-95 cursor-pointer"
                  >
                    <GraduationCap className="h-4 w-4" /> Student Login
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Mobile / Tablet Subject Filter Row */}
          <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 px-3.5 py-2 xl:hidden">
            {[...SUBJECT_FILTERS, ...EXTRA_SUBJECT_FILTERS.map((e) => ({ ...e, icon: null }))].map((sf) => {
              const active = subjectFilter === sf.id;
              const SfIcon = sf.icon;
              return (
                <button
                  key={sf.id}
                  type="button"
                  onClick={() => setSubjectFilter(sf.id)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    active ? 'bg-[#1760FF] text-white' : 'border border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {SfIcon && <SfIcon className="h-3 w-3" />}
                  {sf.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Teacher Auto Recharge Alert Banner (<= 3600 sec remaining) */}
        {isLowBalanceTeacher && wallet && (
          <div className="px-3.5 pt-3 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 shadow-2xs">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span className="font-bold">
                  {wallet.creditsSeconds === 0
                    ? 'Your free demo classes & live balance are exhausted. Recharge ₹199 for 1,08,000 sec (30 hrs) to continue without watermark.'
                    : `Low Live Balance: ${wallet.creditsSeconds.toLocaleString('en-IN')} sec remaining (under 3600 sec). Recharge now to avoid interruption.`}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenWallet}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-amber-700 cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5" /> Recharge ₹199
              </button>
            </div>
          </div>
        )}

        {/* Inline Toast Banner */}
        {feedToast && (
          <div className="px-3.5 pt-3 sm:px-5">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-[#0B1942]">
              <span>{feedToast}</span>
              <button type="button" onClick={() => setFeedToast(null)} className="text-slate-500 hover:text-slate-800 cursor-pointer">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Advertisement Banner */}
        <div className="px-3.5 pt-3 sm:px-5">
          <div className="relative overflow-hidden rounded-xl border border-sky-200/80 bg-gradient-to-r from-[#E0F2FE] via-[#F0F9FF] to-[#CCFBF1] py-2 text-center shadow-2xs">
            <div className="pointer-events-none absolute -left-8 -top-6 h-16 w-48 rotate-6 rounded-full bg-cyan-300/35 blur-md" />
            <div className="pointer-events-none absolute -bottom-6 -right-8 h-16 w-56 -rotate-6 rounded-full bg-sky-400/35 blur-md" />
            <span className="relative text-[11px] font-black tracking-[0.28em] text-[#0B1942]">
              ADVERTISEMENT
            </span>
          </div>
        </div>

        {/* ================================================================= */}
        {/* DEDICATED SIDEBAR VIEWS: MCQ MART / DISCOVER / LIVE / VIDEOS / SAVED */}
        {/* ================================================================= */}
        {activeNav === 'mcq-mart' ? (
          <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-3.5 py-5 sm:px-5">
            <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-r from-[#0B1942] via-[#122D6E] to-[#1760FF] p-5 text-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#00E5B4]/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#00E5B4]">
                    <Sparkles className="h-3 w-3" /> MCQ Mart
                  </span>
                  <h2 className="mt-1.5 text-xl font-black tracking-tight">Published Test Series &amp; Live Practice</h2>
                  <p className="mt-0.5 text-xs text-blue-100/90">
                    Browse educator test series, mock tests, and live MCQ practice across all exams.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveNav('live')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-white/25 cursor-pointer"
                  >
                    <Radio className="h-3.5 w-3.5 text-[#00E5B4]" /> Live Classes
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveNav('videos')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-white/25 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 text-[#00E5B4]" /> Teacher Videos
                  </button>
                </div>
              </div>
            </div>
            {renderTestSeriesSection('MCQ Mart — All Published Test Series') ?? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm font-semibold text-slate-500">
                No published test series match your current filter yet.
              </div>
            )}
          </main>
        ) : activeNav === 'discover' ? (
          <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-3.5 py-5 sm:px-5">
            <section>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-5 w-1 rounded-full bg-[#00C896]" />
                  <h2 className="text-lg font-black text-[#0B1942]">Discover Educator Channels</h2>
                </div>
                <span className="text-xs font-bold text-slate-500">{teacherBubbles.length} Channels</span>
              </div>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {teacherBubbles.map((t) => {
                  const isFollowed = Boolean(t.userId && followingIds.has(t.userId));
                  return (
                    <div
                      key={t.key}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs transition hover:border-blue-300 hover:shadow-md"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br ${t.gradient} text-sm font-black text-white shadow-sm`}>
                          {t.logoUrl ? (
                            <img src={t.logoUrl} alt={t.name} className="h-full w-full object-cover" />
                          ) : (
                            t.initials
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-black text-[#0B1942]">{t.name}</p>
                            {t.live && (
                              <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-black text-white">LIVE</span>
                            )}
                          </div>
                          <p className="truncate text-xs text-slate-500">{t.tagline}</p>
                          <p className="mt-0.5 text-[11px] font-bold text-slate-400">
                            {t.followerCount.toLocaleString('en-IN')} followers
                          </p>
                        </div>
                      </div>
                      <div className="mt-3.5 flex items-center gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (t.liveSessionId) onOpenSession(t.liveSessionId);
                            else if (t.handle) onOpenChannel(t.handle);
                            else showToast(`${t.name} channel preview — teachers can publish their own channel from Teacher Studio!`);
                          }}
                          className="flex-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-[#0B1942] hover:bg-slate-200 cursor-pointer"
                        >
                          {t.liveSessionId ? 'Watch Live' : 'View Channel'}
                        </button>
                        {teacherAccount && t.userId === teacherAccount.id ? (
                          <button
                            type="button"
                            onClick={onOpenMyChannel}
                            className="rounded-xl bg-[#6D28D9] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#5B21B6] cursor-pointer"
                          >
                            Edit Channel
                          </button>
                        ) : t.handle ? (
                          <button
                            type="button"
                            onClick={() => onFollowChannel(t.handle!)}
                            className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                              isFollowed
                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'bg-[#1760FF] text-white hover:bg-blue-700'
                            }`}
                          >
                            {isFollowed ? 'Following' : 'Follow'}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {renderTestSeriesSection('MCQ Test Series Marketplace')}

            <section>
              <div className="mb-3 flex items-center gap-2">
                <span className="h-5 w-1 rounded-full bg-[#00C896]" />
                <h2 className="text-lg font-black text-[#0B1942]">Latest Recorded Classes</h2>
              </div>
              {renderVideoGrid(videoCards, 'grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4')}
            </section>
          </main>
        ) : activeNav === 'live' ? (
          <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-3.5 py-5 sm:px-5">
            <section>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Radio className="h-5 w-5 text-rose-600" />
                  <h2 className="text-lg font-black text-[#0B1942]">Live MCQ Classes Now</h2>
                </div>
                <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-extrabold text-rose-700">
                  {liveNowRows.length} Active
                </span>
              </div>
              {liveNowRows.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
                  No live classes match your filter right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {liveNowRows.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => {
                        if (row.sessionId) onOpenSession(row.sessionId);
                        else showToast(`"${row.title}" is a demo preview. Go live anytime from Teacher Studio!`);
                      }}
                      className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md cursor-pointer"
                    >
                      <div className={`relative flex h-36 items-center justify-center bg-gradient-to-br ${row.gradient} text-2xl font-black text-white`}>
                        <span>{row.initials}</span>
                        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-black uppercase text-white">
                          <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" /> LIVE
                        </span>
                        <span className="absolute bottom-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#0B1942] shadow transition group-hover:scale-110">
                          <Play className="h-4 w-4 fill-current ml-0.5" />
                        </span>
                      </div>
                      <div className="p-3.5">
                        <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold text-[#1760FF]">{row.subject}</span>
                        <p className="mt-1.5 line-clamp-2 text-sm font-black text-[#0B1942] group-hover:text-[#1760FF]">{row.title}</p>
                        <p className="mt-0.5 text-xs font-medium text-slate-500">{row.academy}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section>
              <div className="mb-3 flex items-center gap-2">
                <Calendar className="h-5 w-5 text-[#00B4D8]" />
                <h2 className="text-lg font-black text-[#0B1942]">Upcoming Scheduled Classes</h2>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {upcomingRows.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => {
                      if (row.sessionId) onOpenSession(row.sessionId);
                      else showToast(`"${row.title}" is scheduled soon!`);
                    }}
                    className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-2xs hover:border-blue-300 cursor-pointer"
                  >
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${row.gradient} text-xs font-black text-white`}>
                      {row.initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-black text-[#0B1942]">{row.title}</p>
                      <p className="truncate text-xs text-slate-500">{row.academy} · {row.subject}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </button>
                ))}
              </div>
            </section>
          </main>
        ) : activeNav === 'videos' || activeNav === 'saved' ? (
          <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-3.5 py-5 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-5 w-1 rounded-full bg-[#00C896]" />
                <h2 className="text-lg font-black text-[#0B1942]">
                  {activeNav === 'saved' ? 'Your Saved Videos' : 'Teacher Recorded Videos'}
                </h2>
              </div>
              {recordings.length > 0 && activeNav === 'videos' && (
                <button
                  type="button"
                  onClick={onOpenRecordings}
                  className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-extrabold text-[#1760FF] hover:bg-blue-100 cursor-pointer"
                >
                  Open Full Cloud Library <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {renderVideoGrid(videoCards, 'grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4')}
          </main>
        ) : (
          /* ================================================================= */
          /* HOME & FOLLOWING 2-COLUMN FEED (MATCHING REFERENCE DESIGN)        */
          /* ================================================================= */
          <main className="grid flex-1 grid-cols-1 gap-5 px-3.5 py-4 sm:px-5 lg:grid-cols-12">
            {/* LEFT COLUMN (8 cols) */}
            <div className="space-y-5 lg:col-span-8">
              {/* Teachers you follow */}
              <section>
                <div className="mb-3 flex items-center gap-2">
                  <span className="h-5 w-1 rounded-full bg-[#00C896]" />
                  <h2 className="text-[17px] font-black tracking-tight text-[#0B1942]">
                    {activeNav === 'following' ? 'Your Followed Teachers' : 'Teachers you follow'}
                  </h2>
                </div>

                {teacherBubbles.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-xs text-slate-500">
                    <p>Follow any educator to see their live classes here.</p>
                    <button
                      type="button"
                      onClick={() => setActiveNav('discover')}
                      className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-[#1760FF] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-blue-700 cursor-pointer"
                    >
                      <Compass className="h-3.5 w-3.5" /> Discover Teachers
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-4 overflow-x-auto pb-2 sm:justify-between">
                    {teacherBubbles.slice(0, 6).map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => {
                          if (t.liveSessionId) onOpenSession(t.liveSessionId);
                          else if (t.handle) onOpenChannel(t.handle);
                          else showToast(`${t.name} is a sample teacher bubble. Sign up as a teacher to launch your channel!`);
                        }}
                        className="group flex shrink-0 flex-col items-center cursor-pointer"
                      >
                        <div className="relative">
                          <div className={`rounded-full bg-gradient-to-tr ${t.ring} p-[3px] shadow-md transition group-hover:scale-105`}>
                            <div className={`flex h-[68px] w-[68px] items-center justify-center overflow-hidden rounded-full border-2 border-white bg-gradient-to-br ${t.gradient} text-lg font-black text-white sm:h-[74px] sm:w-[74px]`}>
                              {t.logoUrl ? (
                                <img src={t.logoUrl} alt={t.name} className="h-full w-full object-cover" />
                              ) : (
                                t.initials
                              )}
                            </div>
                          </div>
                          {t.live && (
                            <span className="absolute -bottom-1.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#E11D48] px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-white ring-2 ring-white shadow-sm">
                              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                              LIVE
                            </span>
                          )}
                        </div>
                        <span className="mt-2.5 max-w-[82px] truncate text-[12px] font-bold text-[#0B1942]">
                          {t.name}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Hero Featured Live MCQ Player Card — Only real live/featured session or clean launch banner */}
              {activeNav !== 'following' && (heroSession ? (
                <section className="relative overflow-hidden rounded-2xl bg-[#071535] text-white shadow-[0_14px_38px_rgba(7,21,53,0.28)]">
                  <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_#0D9488_0%,_#0A3656_42%,_#051029_100%)] opacity-95" />
                  <div className="pointer-events-none absolute -bottom-16 -right-12 h-64 w-64 rounded-full bg-[#00E5B4]/20 blur-3xl" />
                  <div className="pointer-events-none absolute -left-16 top-0 h-56 w-56 rounded-full bg-blue-500/20 blur-3xl" />

                  <div className="relative p-4 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E11D48] px-3 py-1 text-xs font-black uppercase tracking-wide text-white shadow-md">
                        <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                        {heroSession.status === 'live' ? 'LIVE' : 'FEATURED'}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-gradient-to-r from-[#00D4B0] to-[#0284C7] px-3.5 py-1 text-xs font-black text-[#04152D] shadow-sm">
                          {heroSession.subject} – MCQ Practice
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-slate-950/60 px-2.5 py-1 font-mono text-sm font-black text-white backdrop-blur-xs">
                          <Clock className="h-3.5 w-3.5 text-[#00E5B4]" />
                          {`00:${String(Math.min(59, heroSession.timerSeconds || 45)).padStart(2, '0')}`}
                        </span>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 items-center gap-5 md:grid-cols-12">
                      <div className="flex flex-col items-center justify-center md:col-span-4">
                        <div className="relative flex h-36 w-36 items-center justify-center rounded-full border-4 border-[#00E5B4]/60 bg-gradient-to-br from-[#0F2C59] via-[#1E4F7A] to-[#0D9488] shadow-2xl sm:h-40 sm:w-40">
                          <span className="text-4xl font-black tracking-tight text-white">
                            {getInitials(heroSession.teacherName)}
                          </span>
                          <span className="absolute -bottom-2 rounded-full border border-white/30 bg-[#0B1942] px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#00E5B4]">
                            On Air · Studio
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2.5 md:col-span-8">
                        <div className="flex items-start gap-2.5">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#00E5B4] text-xs font-black text-[#04152D]">
                            <Sparkles className="h-3.5 w-3.5" />
                          </span>
                          <div>
                            <p className="text-base font-black leading-snug text-white sm:text-[19px]">
                              {heroSession.title}
                            </p>
                            <p className="mt-1 text-xs text-cyan-100/90">
                              {heroSession.description || `Join ${heroSession.teacherName} live for interactive MCQs, instant answer reveal, and practice test series.`}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 pl-9 pt-1 text-xs font-bold">
                          <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1">
                            {heroSession.questionCount} Live MCQs
                          </span>
                          <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1">
                            {heroSession.subject}
                          </span>
                          <span className="rounded-full border border-[#00E5B4]/40 bg-[#00E5B4]/15 px-3 py-1 text-[#00E5B4]">
                            Auto Test Series Included
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-white/95 text-[#0D9488] shadow-sm">
                          <BookOpen className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-[15px] font-black leading-tight text-white">{heroSession.title}</p>
                          <p className="text-xs font-medium text-cyan-100/90">
                            {heroSession.teacherName} &nbsp;|&nbsp; {heroSession.subject}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenSession(heroSession.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1E6BFF] to-[#0052E5] px-4 py-2 text-xs font-black text-white shadow-md hover:opacity-95 cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5 fill-white" /> Watch Live
                        </button>
                        {heroTeacherChannel && (
                          <button
                            type="button"
                            onClick={() => onFollowChannel(heroTeacherChannel.handle)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/40 bg-white/10 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-xs hover:bg-white/20 cursor-pointer"
                          >
                            {isHeroFollowing ? <Check className="h-3.5 w-3.5 text-[#00E5B4]" /> : <UserPlus className="h-3.5 w-3.5" />}
                            {isHeroFollowing ? 'Following' : 'Follow'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              ) : (
                <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#071535] via-[#0B2A5B] to-[#0A4F5C] p-6 text-white shadow-md">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="max-w-xl">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00E5B4]/40 bg-[#00E5B4]/15 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-[#00E5B4]">
                        <Radio className="h-3.5 w-3.5" />
                        {isSignedIn ? 'Your Studio Is Ready' : 'Live MCQCast Studio'}
                      </span>
                      <h2 className="mt-3 text-xl font-black tracking-tight sm:text-2xl">
                        {isSignedIn
                          ? `Welcome back, ${teacherAccount?.fullName || 'Teacher'}! Start your first Live MCQ Class.`
                          : 'No live MCQ class is streaming right now.'}
                      </h2>
                      <p className="mt-1.5 text-xs leading-relaxed text-cyan-100/90">
                        {isSignedIn
                          ? 'Create your MCQ session in Teacher Studio, go live with YouTube & Screen Recording, and auto-publish interactive CBT Test Series for students.'
                          : 'Explore educator channels, attempt published CBT Test Series, or sign in as a coaching institute to broadcast live MCQ classes.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {isSignedIn ? (
                        <>
                          <button
                            type="button"
                            onClick={onOpenTeacherStudio}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5B4] px-4 py-2.5 text-xs font-black text-[#04152D] shadow-md hover:bg-[#00cfa3] cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" /> Open Teacher Studio
                          </button>
                          <button
                            type="button"
                            onClick={onOpenTeacherDashboard}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                          >
                            Teacher Dashboard
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setActiveNav('discover')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E6BFF] px-4 py-2.5 text-xs font-black text-white shadow-md hover:bg-blue-700 cursor-pointer"
                          >
                            <Compass className="h-3.5 w-3.5" /> Discover Channels
                          </button>
                          {!studentAccount && (
                            <button
                              type="button"
                              onClick={onOpenTeacherLogin}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                            >
                              Start Teaching Free
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </section>
              ))}

              {/* Videos from Teachers */}
              <section>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-5 w-1 rounded-full bg-[#00C896]" />
                    <h2 className="text-[17px] font-black tracking-tight text-[#0B1942]">Videos from Teachers</h2>
                  </div>
                  {recordings.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveNav('videos')}
                      className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1760FF] hover:underline cursor-pointer"
                    >
                      View All ({recordings.length}) <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {renderVideoGrid(videoCards.slice(0, 8))}
              </section>

              {/* Published MCQ Test Series */}
              {renderTestSeriesSection('MCQ Test Series (5 Free · ₹200/mo Pass)')}
            </div>

            {/* RIGHT COLUMN (4 cols) */}
            <aside className="space-y-4 lg:col-span-4">
              {/* Teachers Live Now Card */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Radio className="h-4.5 w-4.5 text-[#1760FF]" />
                    <h2 className="text-[16px] font-black tracking-tight text-[#0B1942]">Teachers Live Now</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav('live')}
                    className="text-[11px] font-extrabold text-[#1760FF] hover:underline cursor-pointer"
                  >
                    See all
                  </button>
                </div>

                <div className="space-y-2.5">
                  {liveNowRows.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">No live classes match your filter.</p>
                  ) : (
                    liveNowRows.slice(0, 5).map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => {
                          if (row.sessionId) onOpenSession(row.sessionId);
                          else showToast(`"${row.title}" is a preview class. Teachers can go live from Teacher Studio!`);
                        }}
                        className="group flex w-full items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-2 text-left transition hover:border-blue-200 hover:bg-blue-50/40 cursor-pointer"
                      >
                        <div className={`relative flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br ${row.gradient} text-sm font-black text-white shadow-xs`}>
                          <span>{row.initials}</span>
                          <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded bg-[#E11D48] px-1.5 py-0.5 text-[8.5px] font-black uppercase text-white">
                            <span className="h-1 w-1 rounded-full bg-white animate-pulse" />
                            LIVE
                          </span>
                          <span className="absolute bottom-1 right-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/90 text-[#0B1942]">
                            <Play className="h-2.5 w-2.5 fill-current ml-0.5" />
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-[12.5px] font-black leading-snug text-[#0B1942] group-hover:text-[#1760FF]">
                            {row.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500">
                            {row.academy}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Upcoming Classes Card */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4.5 w-4.5 text-[#00B4D8]" />
                    <h2 className="text-[16px] font-black tracking-tight text-[#0B1942]">Upcoming Classes</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav('live')}
                    className="inline-flex items-center gap-0.5 text-[11.5px] font-extrabold text-[#1760FF] hover:underline cursor-pointer"
                  >
                    View all <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {upcomingRows.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">No upcoming classes yet.</p>
                  ) : (
                    upcomingRows.slice(0, 3).map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => {
                          if (row.sessionId) onOpenSession(row.sessionId);
                          else showToast(`"${row.title}" is scheduled soon!`);
                        }}
                        className="group flex w-full items-center gap-3 py-2.5 text-left transition hover:bg-slate-50 cursor-pointer"
                      >
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${row.gradient} text-xs font-black text-white shadow-2xs`}>
                          {row.initials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-black text-[#0B1942] group-hover:text-[#1760FF]">
                            {row.title}
                          </p>
                          <p className="truncate text-[11px] font-medium text-slate-500">{row.academy}</p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#1760FF]" />
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Compact Info Strip — Student Pass for Students, Teacher Studio for Teachers/Guests */}
              {isStudentOnly ? (
                <div className="flex items-center justify-between rounded-2xl border border-purple-200 bg-gradient-to-r from-[#1E1044] to-[#4C1D95] px-4 py-3 text-white shadow-xs">
                  <div className="flex items-center gap-2.5">
                    <GraduationCap className="h-4.5 w-4.5 text-[#00E5B4]" />
                    <div>
                      <p className="text-xs font-black">
                        {studentAccount?.hasActivePass ? 'Unlimited Test Pass Active' : `${studentAccount?.freeTestsRemaining ?? 0} Free Tests Left`}
                      </p>
                      <p className="text-[10.5px] text-purple-200">
                        {studentAccount?.hasActivePass
                          ? 'Attempt any CBT Test Series with Rank & Leaderboard'
                          : '₹200/month for unlimited CBT Test Series'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav('discover')}
                    className="rounded-lg bg-[#00E5B4] px-3 py-1.5 text-[11px] font-black text-[#04152D] hover:bg-[#00cfa3] cursor-pointer"
                  >
                    Explore
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-2xl border border-blue-100 bg-gradient-to-r from-[#0B1942] to-[#0E3B6E] px-4 py-3 text-white shadow-xs">
                  <div className="flex items-center gap-2.5">
                    <Video className="h-4.5 w-4.5 text-[#00E5B4]" />
                    <div>
                      <p className="text-xs font-black">
                        {isSignedIn ? 'Your Teacher Studio' : 'Teach Live on MCQCast'}
                      </p>
                      <p className="text-[10.5px] text-cyan-100/90">
                        {isSignedIn
                          ? `${wallet?.freeTrialsRemaining ?? 3} Free Classes Left · ₹199 = 30 hrs`
                          : '3 Free Demo Classes · ₹199 = 30 hrs'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={isSignedIn ? onOpenTeacherStudio : onOpenTeacherLogin}
                    className="rounded-lg bg-[#00E5B4] px-3 py-1.5 text-[11px] font-black text-[#04152D] hover:bg-[#00cfa3] cursor-pointer"
                  >
                    {isSignedIn ? 'Open Studio' : 'Start Free'}
                  </button>
                </div>
              )}
            </aside>
          </main>
        )}
      </div>

      {/* Inline Recorded Video Player Modal */}
      {playingVideo && playingVideo.streamUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={playingVideo.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => setPlayingVideo(null)}
        >
          <div
            className="w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-700 bg-[#071535] text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-black">{playingVideo.title}</p>
                <p className="truncate text-xs text-cyan-200/80">
                  {playingVideo.academy} · {playingVideo.subject} · {playingVideo.duration}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlayingVideo(null)}
                aria-label="Close video player"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-black">
              <video
                src={playingVideo.streamUrl}
                controls
                autoPlay
                className="max-h-[65vh] w-full"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleLike(playingVideo.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    likedIds.has(playingVideo.id)
                      ? 'border-blue-400 bg-blue-500/20 text-blue-200'
                      : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" /> {likedIds.has(playingVideo.id) ? 'Liked' : 'Like'}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSave(playingVideo.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    savedIds.has(playingVideo.id)
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Bookmark className="h-3.5 w-3.5" /> {savedIds.has(playingVideo.id) ? 'Saved' : 'Save'}
                </button>
              </div>
              {playingVideo.sessionId && (
                <button
                  type="button"
                  onClick={() => {
                    const sid = playingVideo.sessionId!;
                    setPlayingVideo(null);
                    onOpenSession(sid);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5B4] px-4 py-1.5 text-xs font-black text-[#04152D] hover:bg-[#00cfa3] cursor-pointer"
                >
                  <Award className="h-3.5 w-3.5" /> Open Class &amp; MCQ Test
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  Bookmark,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  FlaskConical,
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
  ThumbsUp,
  User,
  UserPlus,
  Users,
  Video,
  X,
  Youtube,
  Brain,
  Sigma,
  Globe2,
  Check,
  ArrowLeft,
} from 'lucide-react';
import type {
  McqChannelProfile,
  McqRecordingItem,
  McqSessionSummary,
  McqStudentAccount,
  McqTeacherAccount,
} from './types';

export interface McqCastHomeFeedProps {
  channels: McqChannelProfile[];
  sessions: McqSessionSummary[];
  recordings: McqRecordingItem[];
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
  onOpenRecordings: () => void;
  onOpenChannel: (handle: string) => void;
  onOpenSession: (sessionId: string) => void;
  onFollowChannel: (handle: string) => void;
  onShare: (label: string, path: string, text: string) => void;
  onTeacherLogout: () => void;
  onStudentLogout: () => void;
}

type FeedNavId = 'home' | 'discover' | 'live' | 'videos' | 'following' | 'saved' | 'my-channel';

const SUBJECT_FILTERS = [
  { id: 'all', label: 'All Subjects', icon: null },
  { id: 'maths', label: 'Maths', icon: Sigma },
  { id: 'gs', label: 'GS', icon: Landmark },
  { id: 'science', label: 'Science', icon: FlaskConical },
  { id: 'reasoning', label: 'Reasoning', icon: Brain },
] as const;

interface ShowcaseTeacher {
  key: string;
  name: string;
  initials: string;
  handle: string | null;
  userId: string | null;
  live: boolean;
  liveSessionId: string | null;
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
}

interface ShowcaseLiveRow {
  id: string;
  title: string;
  academy: string;
  subject: string;
  gradient: string;
  initials: string;
  sessionId: string | null;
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
  { key: 't1', name: 'Amit Sir', initials: 'AS', handle: null, userId: null, live: true, liveSessionId: null, gradient: 'from-blue-600 to-indigo-800', ring: 'from-rose-500 via-orange-400 to-cyan-400' },
  { key: 't2', name: "Neha Ma'am", initials: 'NM', handle: null, userId: null, live: true, liveSessionId: null, gradient: 'from-rose-500 to-purple-700', ring: 'from-rose-500 via-pink-500 to-cyan-400' },
  { key: 't3', name: 'Rohit Sir', initials: 'RS', handle: null, userId: null, live: true, liveSessionId: null, gradient: 'from-teal-600 to-emerald-800', ring: 'from-rose-500 via-red-400 to-blue-400' },
  { key: 't4', name: "Prerna Ma'am", initials: 'PM', handle: null, userId: null, live: false, liveSessionId: null, gradient: 'from-indigo-500 to-blue-700', ring: 'from-cyan-400 to-blue-500' },
  { key: 't5', name: 'Sandeep Sir', initials: 'SS', handle: null, userId: null, live: false, liveSessionId: null, gradient: 'from-slate-600 to-blue-900', ring: 'from-cyan-400 to-teal-400' },
  { key: 't6', name: "Kavita Ma'am", initials: 'KM', handle: null, userId: null, live: false, liveSessionId: null, gradient: 'from-purple-600 to-indigo-800', ring: 'from-sky-400 to-indigo-400' },
];

const DEMO_VIDEOS: ShowcaseVideo[] = [
  { id: 'v1', title: 'Quantitative Aptitude', academy: 'Maths Hub Academy', subject: 'Maths', duration: '42:18', gradient: 'from-[#0A2558] via-[#0B5EB5] to-[#00B4D8]', badgeBg: 'bg-blue-600', Icon: Sigma },
  { id: 'v2', title: 'Indian Polity', academy: 'Civics Point', subject: 'GS', duration: '56:07', gradient: 'from-[#4A2511] via-[#9C6615] to-[#1E3A5F]', badgeBg: 'bg-purple-700', Icon: Landmark },
  { id: 'v3', title: 'General Science', academy: 'SciQuest Academy', subject: 'Science', duration: '47:36', gradient: 'from-[#0D2B3E] via-[#1B5E6F] to-[#0D9488]', badgeBg: 'bg-emerald-600', Icon: FlaskConical },
  { id: 'v4', title: 'Geography of India', academy: 'Aarohan Academy', subject: 'GS', duration: '50:25', gradient: 'from-[#0E2A47] via-[#1D5B79] to-[#2B8A6E]', badgeBg: 'bg-sky-600', Icon: Globe2 },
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

export const McqCastHomeFeed: React.FC<McqCastHomeFeedProps> = ({
  channels,
  sessions,
  recordings,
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
  onOpenRecordings,
  onOpenChannel,
  onOpenSession,
  onFollowChannel,
  onShare,
  onTeacherLogout,
  onStudentLogout,
}) => {
  const [activeNav, setActiveNav] = useState<FeedNavId>('home');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const toggleLike = (id: string) => {
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const matchesFilter = (title: string, subject: string, academy: string) => {
    const q = searchQuery.trim().toLowerCase();
    const hay = `${title} ${subject} ${academy}`.toLowerCase();
    if (q && !hay.includes(q)) return false;
    if (subjectFilter === 'all') return true;
    if (subjectFilter === 'gs') return hay.includes('gs') || hay.includes('general studies') || hay.includes('polity') || hay.includes('economy') || hay.includes('geography') || hay.includes('gk');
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
      const real = channels.slice(0, 6).map((ch, i) => ({
        key: ch.userId,
        name: ch.channelName,
        initials: getInitials(ch.channelName),
        handle: ch.handle,
        userId: ch.userId,
        live: Boolean(ch.liveSessionId),
        liveSessionId: ch.liveSessionId ?? null,
        gradient: palettes[i % palettes.length],
        ring: ch.liveSessionId ? 'from-rose-500 via-orange-400 to-cyan-400' : 'from-cyan-400 to-blue-500',
      }));
      if (activeNav === 'following') {
        const followed = real.filter((t) => t.userId && followingIds.has(t.userId));
        return followed;
      }
      return real;
    }
    return DEMO_TEACHERS;
  }, [channels, activeNav, followingIds]);

  const liveSessions = useMemo(
    () => sessions.filter((s) => s.status === 'live'),
    [sessions],
  );

  const heroSession = liveSessions[0] ?? sessions[0] ?? null;

  const liveNowRows: ShowcaseLiveRow[] = useMemo(() => {
    const filtered = liveSessions.filter((s) => matchesFilter(s.title, s.subject, s.teacherName));
    if (filtered.length > 0) {
      const grads = [
        'from-[#081F44] to-[#1E6091]',
        'from-[#1E3A5F] to-[#457B9D]',
        'from-[#0B1E38] to-[#0E7490]',
        'from-[#0A2540] to-[#0284C7]',
        'from-[#163A32] to-[#0D9488]',
      ];
      return filtered.slice(0, 5).map((s, i) => ({
        id: s.id,
        title: s.title,
        academy: s.teacherName,
        subject: s.subject,
        gradient: grads[i % grads.length],
        initials: getInitials(s.teacherName),
        sessionId: s.id,
      }));
    }
    return DEMO_LIVE_ROWS.filter((r) => matchesFilter(r.title, r.subject, r.academy));
  }, [liveSessions, searchQuery, subjectFilter]);

  const upcomingRows: ShowcaseUpcomingRow[] = useMemo(() => {
    const drafts = sessions.filter((s) => s.status === 'draft');
    const filtered = drafts.filter((s) => matchesFilter(s.title, s.subject, s.teacherName));
    if (filtered.length > 0) {
      const grads = ['from-slate-700 to-blue-900', 'from-indigo-700 to-slate-900', 'from-teal-700 to-emerald-900'];
      return filtered.slice(0, 3).map((s, i) => ({
        id: s.id,
        title: s.title,
        academy: s.teacherName,
        subject: s.subject,
        initials: getInitials(s.teacherName),
        gradient: grads[i % grads.length],
        sessionId: s.id,
      }));
    }
    return DEMO_UPCOMING.filter((r) => matchesFilter(r.title, r.subject, r.academy));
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
      };
    });

    const source = realVideos.length > 0 ? realVideos : DEMO_VIDEOS;
    let filtered = source.filter((v) => matchesFilter(v.title, v.subject, v.academy));
    if (activeNav === 'saved') {
      filtered = filtered.filter((v) => savedIds.has(v.id));
    }
    return filtered;
  }, [recordings, searchQuery, subjectFilter, activeNav, savedIds]);

  const navItems: Array<{ id: FeedNavId; label: string; Icon: React.ElementType }> = [
    { id: 'home', label: 'Home', Icon: Home },
    { id: 'discover', label: 'Discover', Icon: Compass },
    { id: 'live', label: 'Live Classes', Icon: Radio },
    { id: 'videos', label: 'Teacher Videos', Icon: Play },
    { id: 'following', label: 'Following', Icon: Users },
    { id: 'saved', label: 'Saved', Icon: Bookmark },
    { id: 'my-channel', label: 'My Channel', Icon: Youtube },
  ];

  const handleSidebarSelect = (id: FeedNavId) => {
    setMobileMenuOpen(false);
    if (id === 'my-channel') {
      onOpenMyChannel();
      return;
    }
    if (id === 'videos' && recordings.length > 0) {
      setActiveNav('videos');
      return;
    }
    setActiveNav(id);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#040E26] via-[#071535] to-[#081A3F] text-white">
      {/* Brand Header */}
      <div className="px-4 pb-5 pt-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onHomePlatform}
            className="flex flex-col items-start text-left cursor-pointer group"
          >
            <div className="flex items-center gap-2">
              <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#00D4FF] via-[#0099FF] to-[#00C896] shadow-[0_0_20px_rgba(0,180,255,0.45)]">
                <Play className="h-4 w-4 fill-white text-white ml-0.5" />
              </div>
              <div>
                <div className="text-[20px] font-black leading-none tracking-tight">
                  <span className="text-white">MCQ</span>
                  <span className="text-[#00E5B4]">Cast</span>
                </div>
                <p className="mt-1 text-[10px] font-semibold tracking-wide text-slate-300/90">
                  by ELTNOY Technology
                </p>
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1 text-slate-300 hover:bg-white/10 lg:hidden cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-3 h-px w-full bg-gradient-to-r from-[#00D4FF]/60 via-[#00E5B4]/40 to-transparent" />
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 px-3">
        {navItems.map(({ id, label, Icon }) => {
          const active = activeNav === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSidebarSelect(id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold transition cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#1E6BFF] to-[#0A53E8] text-white shadow-[0_6px_20px_rgba(24,104,255,0.45)]'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Icon className={`h-[18px] w-[18px] ${active ? 'text-white' : 'text-slate-300/90'}`} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Pinned Teacher Studio CTA */}
      <div className="p-3.5">
        <button
          type="button"
          onClick={isSignedIn ? onOpenTeacherStudio : onOpenTeacherLogin}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-3 py-2.5 text-[13px] font-bold text-white shadow-inner backdrop-blur-xs transition hover:border-[#00E5B4]/60 hover:bg-white/10 cursor-pointer"
        >
          <BarChart3 className="h-4 w-4 text-[#00E5B4]" />
          <span>Teacher Studio</span>
        </button>
        <button
          type="button"
          onClick={onHomePlatform}
          className="mt-2 flex w-full items-center justify-center gap-1.5 py-1 text-[11px] font-semibold text-slate-400 hover:text-white cursor-pointer"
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
                <button
                  type="button"
                  onClick={() => setSubjectFilter('all')}
                  title="More subjects"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 cursor-pointer"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Right Controls: + Create, Bell, Teacher Login, Student Login */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={isSignedIn ? onOpenTeacherStudio : onOpenTeacherLogin}
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-gradient-to-r from-[#1E6BFF] to-[#0A53E8] px-3.5 text-xs font-extrabold text-white shadow-sm hover:opacity-95 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Create
              </button>

              <button
                type="button"
                onClick={() => (isSignedIn ? onOpenTeacherDashboard() : onOpenTeacherLogin())}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
              </button>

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
                  <span className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 text-xs font-extrabold text-teal-900">
                    <GraduationCap className="h-3.5 w-3.5 text-teal-600" />
                    <span className="max-w-[100px] truncate">{studentAccount.fullName}</span>
                    <span className="rounded-full bg-teal-100 px-1.5 py-0.5 text-[10px] font-black text-teal-800">
                      {studentAccount.hasActivePass ? 'Pass' : `${studentAccount.freeTestsRemaining}/5 Free`}
                    </span>
                  </span>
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
            {SUBJECT_FILTERS.map((sf) => {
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

        {/* Main 2-Column Feed */}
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
                  Follow any educator to see their live classes here.
                </div>
              ) : (
                <div className="flex gap-4 overflow-x-auto pb-2 sm:justify-between">
                  {teacherBubbles.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => {
                        if (t.liveSessionId) onOpenSession(t.liveSessionId);
                        else if (t.handle) onOpenChannel(t.handle);
                        else onOpenTeacherLogin();
                      }}
                      className="group flex shrink-0 flex-col items-center cursor-pointer"
                    >
                      <div className="relative">
                        <div className={`rounded-full bg-gradient-to-tr ${t.ring} p-[3px] shadow-md transition group-hover:scale-105`}>
                          <div className={`flex h-[68px] w-[68px] items-center justify-center rounded-full border-2 border-white bg-gradient-to-br ${t.gradient} text-lg font-black text-white sm:h-[74px] sm:w-[74px]`}>
                            {t.initials}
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

            {/* Hero Featured Live MCQ Player Card */}
            <section className="relative overflow-hidden rounded-2xl bg-[#071535] text-white shadow-[0_14px_38px_rgba(7,21,53,0.28)]">
              {/* Atmospheric Scenic Gradient Background */}
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_#0D9488_0%,_#0A3656_42%,_#051029_100%)] opacity-95" />
              <div className="pointer-events-none absolute -bottom-16 -right-12 h-64 w-64 rounded-full bg-[#00E5B4]/20 blur-3xl" />
              <div className="pointer-events-none absolute -left-16 top-0 h-56 w-56 rounded-full bg-blue-500/20 blur-3xl" />

              <div className="relative p-4 sm:p-6">
                {/* Top Strip: LIVE badge + Subject Pill + Timer */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E11D48] px-3 py-1 text-xs font-black uppercase tracking-wide text-white shadow-md">
                      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                      {heroSession && heroSession.status !== 'live' ? 'FEATURED' : 'LIVE'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-gradient-to-r from-[#00D4B0] to-[#0284C7] px-3.5 py-1 text-xs font-black text-[#04152D] shadow-sm">
                      {heroSession ? `${heroSession.subject} – MCQ Practice` : 'General Studies – MCQ Practice'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-slate-950/60 px-2.5 py-1 font-mono text-sm font-black text-white backdrop-blur-xs">
                      <Clock className="h-3.5 w-3.5 text-[#00E5B4]" />
                      {heroSession ? `00:${String(Math.min(59, heroSession.timerSeconds || 45)).padStart(2, '0')}` : '00:45'}
                    </span>
                  </div>
                </div>

                {/* Main Split: Presenter Visual Left + MCQ Question Card Right */}
                <div className="mt-5 grid grid-cols-1 items-center gap-5 md:grid-cols-12">
                  <div className="flex flex-col items-center justify-center md:col-span-4">
                    <div className="relative flex h-36 w-36 items-center justify-center rounded-full border-4 border-[#00E5B4]/60 bg-gradient-to-br from-[#0F2C59] via-[#1E4F7A] to-[#0D9488] shadow-2xl sm:h-40 sm:w-40">
                      <span className="text-4xl font-black tracking-tight text-white">
                        {getInitials(heroSession?.teacherName || 'Aarohan Academy')}
                      </span>
                      <span className="absolute -bottom-2 rounded-full border border-white/30 bg-[#0B1942] px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#00E5B4]">
                        On Air · Studio
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5 md:col-span-8">
                    <div className="flex items-start gap-2.5">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#00E5B4] text-xs font-black text-[#04152D]">
                        Q.
                      </span>
                      <p className="text-base font-black leading-snug text-white sm:text-[19px]">
                        {heroSession?.title || 'Which of the following is the longest river in India?'}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-2 pl-9 sm:grid-cols-2 md:grid-cols-1">
                      {['Ganga', 'Brahmaputra', 'Godavari', 'Narmada'].map((opt, idx) => (
                        <div
                          key={opt}
                          className="flex items-center gap-3 rounded-full border border-white/30 bg-slate-950/35 px-3 py-1.5 backdrop-blur-xs transition hover:border-[#00E5B4]"
                        >
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-black text-[#0B1942]">
                            {String.fromCharCode(65 + idx)}
                          </span>
                          <span className="text-[13.5px] font-bold text-white">{opt}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Bottom Overlay Bar */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-white/95 text-[#0D9488] shadow-sm">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-[15px] font-black leading-tight text-white">
                        {heroSession?.title || 'India: Rivers & Water Resources – MCQ Live Class'}
                      </p>
                      <p className="text-xs font-medium text-cyan-100/90">
                        {heroSession?.teacherName || 'Aarohan Academy'} &nbsp;|&nbsp; {heroSession?.subject || 'GS Foundation Series'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (heroSession) onOpenSession(heroSession.id);
                        else onOpenTeacherLogin();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1E6BFF] to-[#0052E5] px-4 py-2 text-xs font-black text-white shadow-md hover:opacity-95 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5 fill-white" /> Watch Live
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (heroTeacherChannel) onFollowChannel(heroTeacherChannel.handle);
                        else onOpenStudentLogin();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/40 bg-white/10 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-xs hover:bg-white/20 cursor-pointer"
                    >
                      {isHeroFollowing ? <Check className="h-3.5 w-3.5 text-[#00E5B4]" /> : <UserPlus className="h-3.5 w-3.5" />}
                      {isHeroFollowing ? 'Following' : 'Follow'}
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Videos from Teachers */}
            <section>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-5 w-1 rounded-full bg-[#00C896]" />
                  <h2 className="text-[17px] font-black tracking-tight text-[#0B1942]">
                    {activeNav === 'saved' ? 'Saved Videos' : 'Videos from Teachers'}
                  </h2>
                </div>
                {recordings.length > 0 && (
                  <button
                    type="button"
                    onClick={onOpenRecordings}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1760FF] hover:underline cursor-pointer"
                  >
                    All Cloud Videos <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {videoCards.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                  {activeNav === 'saved'
                    ? 'No saved videos yet. Click the bookmark icon on any video card to save it here.'
                    : 'No videos match your filter.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
                  {videoCards.map((vid) => {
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
                          onClick={() => {
                            if (vid.sessionId) onOpenSession(vid.sessionId);
                            else if (vid.streamUrl) onOpenRecordings();
                            else onOpenTeacherLogin();
                          }}
                          className={`relative flex h-28 w-full flex-col justify-between bg-gradient-to-br ${vid.gradient} p-3 text-left text-white cursor-pointer`}
                        >
                          <div className="flex items-start justify-between">
                            <span className="max-w-[75%] text-sm font-black leading-tight drop-shadow-xs">
                              {vid.title}
                            </span>
                            <span className="rounded-full bg-white/20 p-1.5 backdrop-blur-xs">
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
              )}
            </section>
          </div>

          {/* RIGHT COLUMN (4 cols) */}
          <aside className="space-y-4 lg:col-span-4">
            {/* Teachers Live Now Card */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center gap-2">
                <Radio className="h-4.5 w-4.5 text-[#1760FF]" />
                <h2 className="text-[16px] font-black tracking-tight text-[#0B1942]">Teachers Live Now</h2>
              </div>

              <div className="space-y-2.5">
                {liveNowRows.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">No live classes match your filter.</p>
                ) : (
                  liveNowRows.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => {
                        if (row.sessionId) onOpenSession(row.sessionId);
                        else onOpenTeacherLogin();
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
                  onClick={() => setActiveNav('discover')}
                  className="inline-flex items-center gap-0.5 text-[11.5px] font-extrabold text-[#1760FF] hover:underline cursor-pointer"
                >
                  View all <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {upcomingRows.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">No upcoming classes yet.</p>
                ) : (
                  upcomingRows.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => {
                        if (row.sessionId) onOpenSession(row.sessionId);
                        else onOpenTeacherLogin();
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

            {/* Compact Info Strip */}
            <div className="flex items-center justify-between rounded-2xl border border-blue-100 bg-gradient-to-r from-[#0B1942] to-[#0E3B6E] px-4 py-3 text-white shadow-xs">
              <div className="flex items-center gap-2.5">
                <Video className="h-4.5 w-4.5 text-[#00E5B4]" />
                <div>
                  <p className="text-xs font-black">Teach Live on MCQCast</p>
                  <p className="text-[10.5px] text-cyan-100/90">3 Free Demo Classes · ₹199 = 30 hrs</p>
                </div>
              </div>
              <button
                type="button"
                onClick={isSignedIn ? onOpenTeacherStudio : onOpenTeacherLogin}
                className="rounded-lg bg-[#00E5B4] px-3 py-1.5 text-[11px] font-black text-[#04152D] hover:bg-[#00cfa3] cursor-pointer"
              >
                Start Free
              </button>
            </div>
          </aside>
        </main>
      </div>
    </div>
  );
};

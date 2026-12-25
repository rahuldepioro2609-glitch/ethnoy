import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveMeetRoom, type LiveMeetRemotePeer } from '../../utils/liveMeetRtc';

const NgoRemotePeerMedia: React.FC<{ peer: LiveMeetRemotePeer; compact?: boolean }> = ({ peer, compact }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hasVideo = Boolean(peer.stream && peer.stream.getVideoTracks().some((t) => t.readyState === 'live') && (peer.camOn || peer.screenSharing));

  useEffect(() => {
    if (videoRef.current && peer.stream) {
      videoRef.current.srcObject = peer.stream;
      videoRef.current.play().catch(() => undefined);
    }
    if (audioRef.current && peer.stream) {
      audioRef.current.srcObject = peer.stream;
      audioRef.current.play().catch(() => undefined);
    }
  }, [peer.stream, hasVideo]);

  return (
    <>
      <audio ref={audioRef} autoPlay playsInline className="hidden" />
      {hasVideo && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={compact ? 'absolute inset-0 w-full h-full object-cover rounded-xl' : 'absolute inset-0 w-full h-full object-cover'}
        />
      )}
    </>
  );
};
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Hand,
  HeartHandshake,
  HelpCircle,
  IdCard,
  Info,
  KeyRound,
  LayoutGrid,
  Link2,
  Lock,
  LogIn,
  LogOut,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorOff,
  MonitorUp,
  Pause,
  Phone,
  Pin,
  Play,
  PlusCircle,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  Trophy,
  Upload,
  User,
  UserCheck,
  Users,
  Video,
  VideoOff,
  Volume2,
  Wifi,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { NgoPageId } from './NgoSubPages';

export type LiveMeetRoleId =
  | 'member'
  | 'volunteer'
  | 'employee'
  | 'internship'
  | 'interviewer'
  | 'candidate';

interface LiveMeetRoleConfig {
  id: LiveMeetRoleId;
  dbRole: string;
  label: string;
  shortRole: string;
  portalLabel: string;
  placeholder: string;
  rowBg: string;
  activeRing: string;
  iconColor: string;
}

interface BackendLiveMeeting {
  id: string;
  roomCode: string;
  title: string;
  description: string;
  hostName: string;
  allowedRoles: string[];
  requiresPasscode: boolean;
  passcode?: string;
  requireVerifiedId: boolean;
  status: 'scheduled' | 'live' | 'ended' | 'cancelled' | string;
  scheduledAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  attendeeCount: number;
  createdAt?: string | null;
}

interface ChatMessage {
  id: string;
  sender: string;
  time: string;
  text: string;
}

interface LivePollOption {
  id: string;
  label: string;
  votes: number;
}

interface LivePoll {
  id: string;
  question: string;
  options: LivePollOption[];
  active: boolean;
  createdBy: string;
}

interface SharedPdfDocument {
  id: string;
  name: string;
  sizeLabel: string;
  dataUrl: string;
  uploadedBy: string;
  uploadedAt: string;
}

interface AttendanceEntry {
  id: string;
  name: string;
  role: string;
  joinedAt: string;
  status: 'Present' | 'Host' | 'Verified';
  handRaised?: boolean;
}

type SyncEvent =
  | { type: 'chat'; message: ChatMessage }
  | { type: 'poll-create'; poll: LivePoll }
  | { type: 'poll-vote'; pollId: string; optionId: string }
  | { type: 'hand-raise'; name: string; raised: boolean }
  | { type: 'participant-join'; entry: AttendanceEntry }
  | { type: 'room-update'; title: string; code: string }
  | { type: 'pdf-share'; pdf: SharedPdfDocument | null }
  | { type: 'pdf-request' };

const LIVE_MEET_ROLES: readonly LiveMeetRoleConfig[] = [
  {
    id: 'member',
    dbRole: 'member',
    label: 'Member Login',
    shortRole: 'Member',
    portalLabel: 'Member Portal',
    placeholder: 'Enter Your Membership No.',
    rowBg: 'bg-emerald-50/90 border-emerald-200',
    activeRing: 'ring-emerald-500 bg-emerald-100/80',
    iconColor: 'text-emerald-700',
  },
  {
    id: 'volunteer',
    dbRole: 'volunteer',
    label: 'Volunteer Login',
    shortRole: 'Volunteer',
    portalLabel: 'Volunteer Portal',
    placeholder: 'Enter Your Volunteer ID',
    rowBg: 'bg-orange-50/90 border-orange-200',
    activeRing: 'ring-orange-500 bg-orange-100/80',
    iconColor: 'text-orange-600',
  },
  {
    id: 'employee',
    dbRole: 'employee',
    label: 'Employee Login',
    shortRole: 'Employee',
    portalLabel: 'Employee Portal',
    placeholder: 'Enter Your Staff / Employee ID',
    rowBg: 'bg-sky-50/90 border-sky-200',
    activeRing: 'ring-sky-500 bg-sky-100/80',
    iconColor: 'text-sky-700',
  },
  {
    id: 'internship',
    dbRole: 'trainee',
    label: 'Internship Trainee Login',
    shortRole: 'Trainee',
    portalLabel: 'Trainee Portal',
    placeholder: 'Enter Your Trainee / OTR ID',
    rowBg: 'bg-purple-50/90 border-purple-200',
    activeRing: 'ring-purple-500 bg-purple-100/80',
    iconColor: 'text-purple-700',
  },
  {
    id: 'interviewer',
    dbRole: 'interviewer',
    label: 'Interviewer Login',
    shortRole: 'Interviewer',
    portalLabel: 'Interviewer Portal',
    placeholder: 'Enter Your Interviewer / Staff ID',
    rowBg: 'bg-pink-50/90 border-pink-200',
    activeRing: 'ring-pink-500 bg-pink-100/80',
    iconColor: 'text-pink-600',
  },
  {
    id: 'candidate',
    dbRole: 'candidate',
    label: 'Candidate Login',
    shortRole: 'Candidate',
    portalLabel: 'Candidate Portal',
    placeholder: 'Enter Your Candidate / Application ID',
    rowBg: 'bg-blue-50/90 border-blue-200',
    activeRing: 'ring-blue-500 bg-blue-100/80',
    iconColor: 'text-blue-700',
  },
];

export interface NgoLiveMeetOrgProps {
  orgName: string;
  logoSrc: string;
  registrationNumber: string;
  tagline: string;
  managerName: string;
  managerDesignation: string;
  siteSlug: string;
}

interface NgoLiveMeetPortalProps {
  org: NgoLiveMeetOrgProps;
  onNavigate: (page: NgoPageId) => void;
}

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function formatTimeNow(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Not scheduled';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not scheduled';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const NgoLiveMeetPortal: React.FC<NgoLiveMeetPortalProps> = ({ org, onNavigate }) => {
  const rememberKey = `eltnoy:ngo-live-meet:org-id:${org.siteSlug || 'default'}`;

  const [view, setView] = useState<'gateway' | 'org-room' | 'participant-room'>('gateway');

  // Real backend meetings list (fetched from PostgreSQL)
  const [publicMeetings, setPublicMeetings] = useState<BackendLiveMeeting[]>([]);
  const [meetingsLoading, setMeetingsLoading] = useState(true);
  const [meetingsError, setMeetingsError] = useState('');
  const [gatewayNotice, setGatewayNotice] = useState('');

  // Ticker state
  const [tickerPaused, setTickerPaused] = useState(false);
  const [tickerIndex, setTickerIndex] = useState(0);

  // Left Card: Organization Host Login (authenticated against real Institute credentials)
  const [orgLoginId, setOrgLoginId] = useState('');
  const [orgPassword, setOrgPassword] = useState('');
  const [showOrgPassword, setShowOrgPassword] = useState(false);
  const [rememberOrg, setRememberOrg] = useState(true);
  const [orgLoginError, setOrgLoginError] = useState('');
  const [orgHelpNote, setOrgHelpNote] = useState('');
  const [orgLoggingIn, setOrgLoggingIn] = useState(false);
  const [hostToken, setHostToken] = useState('');

  // Right Card: Participant Join (strictly gated by backend /live-meets/join)
  const [selectedRole, setSelectedRole] = useState<LiveMeetRoleId>('member');
  const [selectedRoomCode, setSelectedRoomCode] = useState('');
  const [participantIdInput, setParticipantIdInput] = useState('');
  const [participantNameInput, setParticipantNameInput] = useState('');
  const [participantPasscodeInput, setParticipantPasscodeInput] = useState('');
  const [participantLoginError, setParticipantLoginError] = useState('');
  const [participantHelpNote, setParticipantHelpNote] = useState('');
  const [verifyingParticipant, setVerifyingParticipant] = useState(false);
  const [highlightParticipantCard, setHighlightParticipantCard] = useState(false);
  const participantInputRef = useRef<HTMLInputElement | null>(null);
  const participantCardRef = useRef<HTMLDivElement | null>(null);

  // Deep-link invited room code (?page=live-meet&room=CODE)
  const [invitedRoomCode, setInvitedRoomCode] = useState('');

  // Active session info
  const [orgSessionUser, setOrgSessionUser] = useState({
    name: org.managerName || 'Director',
    designation: org.managerDesignation || 'Director',
    orgId: org.registrationNumber || 'ORG-ADMIN',
  });
  const [activeMeeting, setActiveMeeting] = useState<BackendLiveMeeting | null>(null);
  const [participantSession, setParticipantSession] = useState<{
    role: LiveMeetRoleConfig;
    id: string;
    name: string;
    isVerified: boolean;
    photoUrl?: string;
  }>({
    role: LIVE_MEET_ROLES[0],
    id: '',
    name: '',
    isVerified: false,
  });

  // Organization Room state (NGO Live Meet is strictly non-recording)
  const [orgSidebarTab, setOrgSidebarTab] = useState<'live' | 'schedule' | 'meetings' | 'attendance' | 'reports'>('live');
  const [orgShowRightPanel, setOrgShowRightPanel] = useState(true);
  const [orgLiveStreamOn, setOrgLiveStreamOn] = useState(false);
  const [orgActionBanner, setOrgActionBanner] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [hostMeetings, setHostMeetings] = useState<BackendLiveMeeting[]>([]);
  const [hostActionLoading, setHostActionLoading] = useState(false);

  // Schedule / Create form inside Host Console
  const [newSchedTitle, setNewSchedTitle] = useState('');
  const [newSchedDesc, setNewSchedDesc] = useState('');
  const [newSchedDate, setNewSchedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newSchedTime, setNewSchedTime] = useState('11:00');
  const [newSchedPasscode, setNewSchedPasscode] = useState('');
  const [newSchedVerifyId, setNewSchedVerifyId] = useState(false);

  // Shared interactive room controls
  const [micOn, setMicOn] = useState(false);
  const [micLive, setMicLive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [camOn, setCamOn] = useState(false);
  const [camLive, setCamLive] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [mediaNotice, setMediaNotice] = useState('');
  const [handRaised, setHandRaised] = useState(false);
  const [participantChatOpen, setParticipantChatOpen] = useState(false);
  const [participantSidebarOpen, setParticipantSidebarOpen] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // PDF Presentation Board (5th bottom slot — Organizer sub-view + Viewer Full-Screen view-only, NO download)
  const [sharedPdf, setSharedPdf] = useState<SharedPdfDocument | null>(null);
  const [organizerPdfOpen, setOrganizerPdfOpen] = useState(true);
  const [organizerPdfZoom, setOrganizerPdfZoom] = useState(100);
  const [viewerPdfFullscreen, setViewerPdfFullscreen] = useState(false);

  useEffect(() => {
    if (!viewerPdfFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewerPdfFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewerPdfFullscreen]);
  const [viewerPdfZoom, setViewerPdfZoom] = useState(100);
  const [pdfUploadError, setPdfUploadError] = useState('');

  // Interactive Polls
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [newPollQuestion, setNewPollQuestion] = useState('');
  const [newPollOptions, setNewPollOptions] = useState(['Yes, proceed', 'Need more discussion', 'Schedule follow-up']);
  const [polls, setPolls] = useState<LivePoll[]>([]);
  const [votedPolls, setVotedPolls] = useState<Record<string, string>>({});

  // Attendance register (real joined participants)
  const [attendanceList, setAttendanceList] = useState<AttendanceEntry[]>([]);
  const [attendanceSearch, setAttendanceSearch] = useState('');

  // Chat messages
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  // Media & PDF refs
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioRafRef = useRef<number | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const sharedPdfRef = useRef<SharedPdfDocument | null>(null);
  const broadcastRef = useRef<BroadcastChannel | null>(null);

  const activeRoleConfig = useMemo(
    () => LIVE_MEET_ROLES.find((r) => r.id === selectedRole) ?? LIVE_MEET_ROLES[0],
    [selectedRole],
  );

  const liveMeetings = useMemo(
    () => publicMeetings.filter((m) => m.status === 'live'),
    [publicMeetings],
  );

  const scheduledMeetings = useMemo(
    () => publicMeetings.filter((m) => m.status === 'scheduled'),
    [publicMeetings],
  );

  const selectedMeetingObj = useMemo(
    () => publicMeetings.find((m) => m.roomCode.toLowerCase() === selectedRoomCode.trim().toLowerCase()) ?? null,
    [publicMeetings, selectedRoomCode],
  );

  const orgMeetingCode = activeMeeting?.roomCode || '';
  const activeMeetingTitle = activeMeeting?.title || 'No Active Live Room';

  // Fetch real public meetings from backend
  const fetchPublicMeetings = useCallback(async () => {
    if (!org.siteSlug) {
      setPublicMeetings([]);
      setMeetingsLoading(false);
      return;
    }
    try {
      const res = await fetch(`/api/ngo/${encodeURIComponent(org.siteSlug)}/live-meets`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        setMeetingsError('Could not load live meetings right now. Tap Refresh to try again.');
        return;
      }
      setMeetingsError('');
      const data = (await res.json().catch(() => ({}))) as { meetings?: BackendLiveMeeting[] };
      const list = Array.isArray(data.meetings) ? data.meetings : [];
      setPublicMeetings(list);
      // Auto-select first LIVE meeting if user hasn't typed a room code
      setSelectedRoomCode((prev) => {
        if (prev.trim()) return prev;
        const firstLive = list.find((m) => m.status === 'live');
        return firstLive ? firstLive.roomCode : '';
      });
    } catch {
      setMeetingsError('Network error while checking live meetings. Please check your connection and retry.');
    } finally {
      setMeetingsLoading(false);
    }
  }, [org.siteSlug]);

  useEffect(() => {
    void fetchPublicMeetings();
    if (view !== 'gateway') return;
    const interval = window.setInterval(() => {
      void fetchPublicMeetings();
    }, 15000);
    return () => window.clearInterval(interval);
  }, [fetchPublicMeetings, view]);

  // Restore Remember Me + read ?room=CODE invite query param on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedOrgId = window.localStorage.getItem(rememberKey);
      if (savedOrgId) setOrgLoginId(savedOrgId);
    } catch {
      // Ignore storage access errors
    }
    const params = new URLSearchParams(window.location.search);
    const roomParam = (params.get('room') || '').trim().toUpperCase();
    if (roomParam) {
      setInvitedRoomCode(roomParam);
      setSelectedRoomCode(roomParam);
    }
  }, [rememberKey]);

  // Build real dynamic ticker items from backend meetings
  const tickerItems = useMemo(() => {
    if (publicMeetings.length === 0) {
      return [
        {
          badge: 'NO LIVE MEET',
          badgeClass: 'bg-slate-600 text-white',
          title: 'No Live Meet is currently active',
          meta: 'Waiting for organization host to create & start a session',
        },
      ];
    }
    return publicMeetings.map((m) => ({
      badge: m.status === 'live' ? 'LIVE NOW' : 'UPCOMING',
      badgeClass: m.status === 'live' ? 'bg-red-600 text-white' : 'bg-[#087A35] text-white',
      title: m.title,
      meta: m.status === 'live'
        ? `Room: ${m.roomCode} • ${m.attendeeCount} joined`
        : `${formatDateTime(m.scheduledAt)} • Code: ${m.roomCode}`,
    }));
  }, [publicMeetings]);

  // BroadcastChannel real-time cross-tab sync between Host & Participant tabs
  const postSync = useCallback((event: SyncEvent) => {
    try {
      broadcastRef.current?.postMessage(event);
    } catch {
      // Channel closed or unavailable
    }
  }, []);

  useEffect(() => {
    sharedPdfRef.current = sharedPdf;
  }, [sharedPdf]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(`ngo-live-meet-${org.siteSlug || 'default'}`);
    broadcastRef.current = channel;
    channel.onmessage = (ev: MessageEvent<SyncEvent>) => {
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'chat') {
        setChatMessages((prev) => (prev.some((c) => c.id === msg.message.id) ? prev : [...prev, msg.message]));
      } else if (msg.type === 'poll-create') {
        setPolls((prev) => (prev.some((p) => p.id === msg.poll.id) ? prev : [msg.poll, ...prev]));
        setOrgActionBanner(`New Live Poll: "${msg.poll.question}"`);
      } else if (msg.type === 'poll-vote') {
        setPolls((prev) =>
          prev.map((p) =>
            p.id !== msg.pollId
              ? p
              : {
                  ...p,
                  options: p.options.map((o) => (o.id === msg.optionId ? { ...o, votes: o.votes + 1 } : o)),
                },
          ),
        );
      } else if (msg.type === 'hand-raise') {
        setOrgActionBanner(msg.raised ? `${msg.name} raised their hand.` : `${msg.name} lowered their hand.`);
        setAttendanceList((prev) =>
          prev.map((a) => (a.name === msg.name ? { ...a, handRaised: msg.raised } : a)),
        );
      } else if (msg.type === 'participant-join') {
        setAttendanceList((prev) => (prev.some((a) => a.id === msg.entry.id) ? prev : [...prev, msg.entry]));
        setOrgActionBanner(`${msg.entry.name} (${msg.entry.role}) joined the meeting.`);
      } else if (msg.type === 'pdf-share') {
        setSharedPdf(msg.pdf);
        if (!msg.pdf) setViewerPdfFullscreen(false);
      } else if (msg.type === 'pdf-request') {
        if (sharedPdfRef.current) {
          try {
            channel.postMessage({ type: 'pdf-share', pdf: sharedPdfRef.current } satisfies SyncEvent);
          } catch {
            // Ignore channel post errors
          }
        }
      }
    };
    return () => {
      channel.close();
      broadcastRef.current = null;
    };
  }, [org.siteSlug]);

  // Ask organizer tab for any active PDF when participant enters the room
  useEffect(() => {
    if (view === 'participant-room') {
      postSync({ type: 'pdf-request' });
    }
  }, [view, postSync]);

  // Gateway ticker auto-rotate
  useEffect(() => {
    if (tickerPaused || view !== 'gateway' || tickerItems.length <= 1) return;
    const timer = window.setInterval(() => {
      setTickerIndex((i) => (i + 1) % tickerItems.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [tickerPaused, view, tickerItems.length]);

  // Meeting timer
  useEffect(() => {
    if (view === 'gateway') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [view]);

  const stopScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setScreenSharing(false);
  }, []);

  const handleLeaveMeeting = useCallback(
    (exitNotice?: string) => {
      stopScreenShare();
      setCamOn(false);
      setMicOn(false);
      setHandRaised(false);
      setPollModalOpen(false);
      setViewerPdfFullscreen(false);
      setMediaNotice('');
      setOrgActionBanner('');
      if (exitNotice) setGatewayNotice(exitNotice);
      setView('gateway');
      void fetchPublicMeetings();
    },
    [stopScreenShare, fetchPublicMeetings],
  );

  // Poll meeting status every 10s while inside Participant Room; auto-exit if host ends/cancels
  useEffect(() => {
    if (view !== 'participant-room' || !activeMeeting?.roomCode || !org.siteSlug) return;
    const checkStatus = async () => {
      try {
        const res = await fetch(
          `/api/ngo/${encodeURIComponent(org.siteSlug)}/live-meets/${encodeURIComponent(activeMeeting.roomCode)}/status`,
          { cache: 'no-store' },
        );
        if (!res.ok) return;
        const data = (await res.json().catch(() => ({}))) as { status?: string; attendeeCount?: number };
        if (data.status === 'ended' || data.status === 'cancelled') {
          handleLeaveMeeting(
            data.status === 'ended'
              ? `The host has ended "${activeMeeting.title}" (${activeMeeting.roomCode}).`
              : `The host cancelled "${activeMeeting.title}" (${activeMeeting.roomCode}).`,
          );
        }
      } catch {
        // Ignore transient errors
      }
    };
    const timer = window.setInterval(() => {
      void checkStatus();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [view, activeMeeting, org.siteSlug, handleLeaveMeeting]);

  // Real Camera stream management
  useEffect(() => {
    let cancelled = false;
    const stopCam = () => {
      if (camStreamRef.current) {
        camStreamRef.current.getTracks().forEach((t) => t.stop());
        camStreamRef.current = null;
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
      setCamLive(false);
    };

    if (!camOn || view === 'gateway') {
      stopCam();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCamOn(false);
      setCamLive(false);
      setMediaNotice('Camera API requires HTTPS or localhost. Showing profile avatar instead.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        camStreamRef.current = stream;
        setCamLive(true);
        setMediaNotice('');
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          localVideoRef.current.play().catch(() => undefined);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setCamOn(false);
        setCamLive(false);
        setMediaNotice('Camera permission denied or webcam unavailable — showing your profile avatar.');
      });

    return () => {
      cancelled = true;
      stopCam();
    };
  }, [camOn, view]);

  useEffect(() => {
    if (camLive && camStreamRef.current && localVideoRef.current && localVideoRef.current.srcObject !== camStreamRef.current) {
      localVideoRef.current.srcObject = camStreamRef.current;
      localVideoRef.current.play().catch(() => undefined);
    }
  }, [camLive, screenSharing, orgSidebarTab, view]);

  // Real Microphone stream + live voice level indicator
  useEffect(() => {
    let cancelled = false;
    const stopMic = () => {
      if (audioRafRef.current !== null) {
        window.cancelAnimationFrame(audioRafRef.current);
        audioRafRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      setMicLive(false);
      setMicLevel(0);
    };

    if (!micOn || view === 'gateway') {
      stopMic();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicLive(false);
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ audio: true, video: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        micStreamRef.current = stream;
        setMicLive(true);
        try {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            audioCtxRef.current = ctx;
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            const dataArr = new Uint8Array(analyser.frequencyBinCount);
            const tick = () => {
              if (cancelled) return;
              analyser.getByteFrequencyData(dataArr);
              let sum = 0;
              for (let i = 0; i < dataArr.length; i += 1) sum += dataArr[i];
              const avg = sum / dataArr.length;
              setMicLevel(Math.min(100, Math.round(avg * 1.4)));
              audioRafRef.current = window.requestAnimationFrame(tick);
            };
            tick();
          }
        } catch {
          // AudioContext optional
        }
      })
      .catch(() => {
        if (cancelled) return;
        setMicLive(false);
        setMediaNotice('Microphone permission denied or unavailable.');
      });

    return () => {
      cancelled = true;
      stopMic();
    };
  }, [micOn, view]);

  useEffect(() => {
    if (screenSharing && screenStreamRef.current && screenVideoRef.current) {
      screenVideoRef.current.srcObject = screenStreamRef.current;
      screenVideoRef.current.play().catch(() => undefined);
    }
  }, [screenSharing, orgSidebarTab, view]);

  // Combine live camera + mic tracks into a single MediaStream for real WebRTC peer-to-peer streaming
  const rtcLocalStream = useMemo(() => {
    if (typeof MediaStream === 'undefined') return null;
    const tracks: MediaStreamTrack[] = [];
    if (camLive && camStreamRef.current) {
      tracks.push(...camStreamRef.current.getVideoTracks().filter((t) => t.readyState === 'live'));
    }
    if (micLive && micStreamRef.current) {
      tracks.push(...micStreamRef.current.getAudioTracks().filter((t) => t.readyState === 'live'));
    }
    return tracks.length > 0 ? new MediaStream(tracks) : null;
  }, [camLive, micLive]);

  const rtcRoom = useLiveMeetRoom({
    enabled: view !== 'gateway' && Boolean(activeMeeting?.roomCode),
    roomCode: activeMeeting?.roomCode || '',
    name: view === 'org-room' ? (orgSessionUser.name || org.orgName) : (participantSession.name || 'Participant'),
    role: view === 'org-room' ? 'host' : 'participant',
    roleLabel: view === 'org-room' ? (orgSessionUser.designation || 'Host') : participantSession.role.label,
    hostToken: view === 'org-room' ? hostToken : undefined,
    localStream: rtcLocalStream,
    screenStream: screenSharing ? screenStreamRef.current : null,
    micOn: micOn && micLive,
    camOn: camOn && camLive,
    screenSharing,
    handRaised,
    onHostMute: (fromName) => {
      setMicOn(false);
      setMediaNotice(`${fromName} muted your microphone.`);
    },
  });

  const handleToggleScreenShare = async () => {
    if (screenSharing) {
      stopScreenShare();
      setOrgActionBanner('Screen sharing stopped.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      setMediaNotice('Screen sharing is not supported in this browser (requires desktop HTTPS browser).');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopScreenShare();
          setOrgActionBanner('Screen sharing ended.');
        };
      }
      setScreenSharing(true);
      setMediaNotice('');
      setOrgActionBanner('Screen sharing is now LIVE on stage.');
    } catch {
      setMediaNotice('Screen share was cancelled or permission was denied.');
    }
  };

  const handleOrganizerPdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPdfUploadError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setPdfUploadError('Only PDF files (.pdf) are supported for Live Presentation.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setPdfUploadError('PDF file size must be 15 MB or less.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setPdfUploadError('Could not read the selected PDF file.');
        return;
      }
      const nextPdf: SharedPdfDocument = {
        id: `pdf-${Date.now()}`,
        name: file.name,
        sizeLabel: formatBytes(file.size),
        dataUrl,
        uploadedBy: orgSessionUser.name,
        uploadedAt: formatTimeNow(),
      };
      setSharedPdf(nextPdf);
      setOrganizerPdfOpen(true);
      setOrganizerPdfZoom(100);
      postSync({ type: 'pdf-share', pdf: nextPdf });
      setOrgActionBanner(`PDF "${file.name}" uploaded to Slot 5 — viewers can click to open Full Screen (View Only).`);
    };
    reader.onerror = () => {
      setPdfUploadError('Failed to read PDF file. Please try again.');
    };
    reader.readAsDataURL(file);
  };

  const handleClearSharedPdf = () => {
    setSharedPdf(null);
    setOrganizerPdfOpen(false);
    setOrganizerPdfZoom(100);
    setViewerPdfFullscreen(false);
    postSync({ type: 'pdf-share', pdf: null });
    setOrgActionBanner('Presentation PDF removed from Slot 5.');
  };

  useEffect(() => {
    return () => {
      stopScreenShare();
    };
  }, [stopScreenShare]);

  const handleCopyInviteLink = async (codeOverride?: string) => {
    const code = codeOverride || orgMeetingCode;
    if (!code) {
      setOrgActionBanner('Create or start a Live Meet first to get an invite link.');
      return;
    }
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?page=live-meet&room=${encodeURIComponent(code)}`
        : `?page=live-meet&room=${encodeURIComponent(code)}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      setCopiedInvite(true);
      setOrgActionBanner(`Invite link copied! Share with participants: ${url}`);
      window.setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      setOrgActionBanner(`Share this Room Code: ${code}`);
    }
  };

  const handleFocusParticipantJoin = () => {
    setHighlightParticipantCard(true);
    participantCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      participantInputRef.current?.focus();
    }, 350);
    window.setTimeout(() => setHighlightParticipantCard(false), 2200);
  };

  // REAL Organization Host Login -> Backend bcrypt check + signed hostToken
  const handleOrgLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrgLoginError('');
    setGatewayNotice('');
    const idVal = orgLoginId.trim();
    const passVal = orgPassword.trim();
    if (!idVal) {
      setOrgLoginError('Please enter your Organization Login ID, Registration No., or Email.');
      return;
    }
    if (!passVal) {
      setOrgLoginError('Please enter your Organization Password.');
      return;
    }
    if (!org.siteSlug) {
      setOrgLoginError('Organization site slug is missing.');
      return;
    }
    setOrgLoggingIn(true);
    try {
      const res = await fetch(`/api/ngo/${encodeURIComponent(org.siteSlug)}/live-meets/host-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: idVal, password: passVal }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        hostToken?: string;
        host?: { name?: string; designation?: string; loginId?: string; registrationNumber?: string };
        meetings?: BackendLiveMeeting[];
      };
      if (!res.ok || !data.hostToken) {
        setOrgLoginError(data.error || 'Invalid Organization credentials.');
        return;
      }

      try {
        if (rememberOrg) {
          window.localStorage.setItem(rememberKey, idVal);
        } else {
          window.localStorage.removeItem(rememberKey);
        }
      } catch {
        // Ignore storage errors
      }

      const hostName = data.host?.name || org.managerName || org.orgName;
      const hostDesig = data.host?.designation || org.managerDesignation || 'Director';
      const meetingsList = Array.isArray(data.meetings) ? data.meetings : [];

      setHostToken(data.hostToken);
      setOrgSessionUser({
        name: hostName,
        designation: hostDesig,
        orgId: data.host?.loginId || idVal,
      });
      setHostMeetings(meetingsList);
      const firstLive = meetingsList.find((m) => m.status === 'live') ?? null;
      setActiveMeeting(firstLive);
      setOrgSidebarTab(firstLive ? 'live' : 'meetings');
      setAttendanceList([
        { id: 'att-host', name: hostName, role: hostDesig, joinedAt: formatTimeNow(), status: 'Host' },
      ]);
      setElapsedSeconds(0);
      setMicOn(false);
      setCamOn(false);
      setMediaNotice('');
      setOrgActionBanner(
        firstLive
          ? `Connected to active Live Meet (${firstLive.roomCode}).`
          : 'Signed in as Organization Host. Create or start a Live Meet so participants can join.',
      );
      setView('org-room');
    } catch {
      setOrgLoginError('Unable to reach server. Please try again.');
    } finally {
      setOrgLoggingIn(false);
    }
  };

  // Host Console: Create or Schedule a Live Meet in PostgreSQL
  const handleHostCreateMeeting = async (startNow: boolean, customTitle?: string) => {
    const title = (customTitle ?? newSchedTitle).trim();
    if (!title) {
      setOrgActionBanner('Please enter a meeting title.');
      return;
    }
    if (!hostToken || !org.siteSlug) {
      setOrgActionBanner('Host session expired. Please sign in again.');
      return;
    }
    setHostActionLoading(true);
    try {
      const scheduledIso =
        !startNow && newSchedDate
          ? new Date(`${newSchedDate}T${newSchedTime || '11:00'}:00`).toISOString()
          : null;
      const res = await fetch(`/api/ngo/${encodeURIComponent(org.siteSlug)}/live-meets/host-create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-live-meet-host-token': hostToken,
        },
        body: JSON.stringify({
          title,
          description: newSchedDesc.trim(),
          hostName: orgSessionUser.name,
          passcode: newSchedPasscode.trim(),
          requireVerifiedId: newSchedVerifyId,
          scheduledAt: scheduledIso,
          startNow,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; meeting?: BackendLiveMeeting };
      if (!res.ok || !data.meeting) {
        setOrgActionBanner(data.error || 'Could not create Live Meet.');
        return;
      }
      const created = data.meeting;
      setHostMeetings((prev) => [created, ...prev]);
      setNewSchedTitle('');
      setNewSchedDesc('');
      setNewSchedPasscode('');
      if (startNow) {
        setActiveMeeting(created);
        setElapsedSeconds(0);
        setOrgSidebarTab('live');
        postSync({ type: 'room-update', title: created.title, code: created.roomCode });
        setOrgActionBanner(`Live Meet started! Room Code: ${created.roomCode} — Participants can now join.`);
      } else {
        setOrgSidebarTab('meetings');
        setOrgActionBanner(`Meeting scheduled! Room Code: ${created.roomCode} — Click "Go Live" when ready.`);
      }
      void fetchPublicMeetings();
    } catch {
      setOrgActionBanner('Network error while creating Live Meet.');
    } finally {
      setHostActionLoading(false);
    }
  };

  // Host Console: Update Meeting Status (live / ended / cancelled) in PostgreSQL
  const handleHostUpdateStatus = async (meeting: BackendLiveMeeting, nextStatus: 'live' | 'ended' | 'cancelled') => {
    if (!hostToken || !org.siteSlug) return;
    setHostActionLoading(true);
    try {
      const res = await fetch(
        `/api/ngo/${encodeURIComponent(org.siteSlug)}/live-meets/${encodeURIComponent(meeting.id)}/host-status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-live-meet-host-token': hostToken,
          },
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string; meeting?: BackendLiveMeeting };
      if (!res.ok || !data.meeting) {
        setOrgActionBanner(data.error || 'Could not update meeting status.');
        return;
      }
      const updated = data.meeting;
      setHostMeetings((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      if (nextStatus === 'live') {
        setActiveMeeting(updated);
        setElapsedSeconds(0);
        setOrgSidebarTab('live');
        setOrgActionBanner(`"${updated.title}" (${updated.roomCode}) is now LIVE! Participants can join.`);
      } else {
        if (activeMeeting?.id === updated.id) {
          setActiveMeeting(null);
        }
        setOrgActionBanner(
          nextStatus === 'ended'
            ? `Ended "${updated.title}" (${updated.roomCode}). Connected participants will be removed.`
            : `Cancelled "${updated.title}" (${updated.roomCode}).`,
        );
      }
      void fetchPublicMeetings();
    } catch {
      setOrgActionBanner('Network error while updating meeting status.');
    } finally {
      setHostActionLoading(false);
    }
  };

  // REAL Participant Join -> Strictly validated by backend `/api/ngo/:slug/live-meets/join`
  const handleParticipantLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setParticipantLoginError('');
    setGatewayNotice('');

    const roomCode = selectedRoomCode.trim().toUpperCase();
    const rawId = participantIdInput.trim();

    if (!roomCode) {
      setParticipantLoginError(
        liveMeetings.length === 0
          ? 'No Live Meet is active right now. Participants cannot attend until the organization creates and starts a Live Meet.'
          : 'Please select an active Live Meet or enter the Room Code.',
      );
      return;
    }
    if (!rawId) {
      setParticipantLoginError(`Please ${activeRoleConfig.placeholder.toLowerCase()}.`);
      return;
    }
    if (!org.siteSlug) {
      setParticipantLoginError('Organization site slug is unavailable.');
      return;
    }

    setVerifyingParticipant(true);
    try {
      const res = await fetch(`/api/ngo/${encodeURIComponent(org.siteSlug)}/live-meets/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomCode,
          role: activeRoleConfig.dbRole,
          participantId: rawId,
          participantName: participantNameInput.trim(),
          passcode: participantPasscodeInput.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        meeting?: BackendLiveMeeting;
        participant?: {
          attendeeId: string;
          name: string;
          participantId: string;
          role: string;
          isVerified: boolean;
          photoUrl?: string | null;
        };
        attendees?: Array<{
          id: string;
          name: string;
          participantId: string;
          role: string;
          isVerified: boolean;
          joinedAt: string | null;
        }>;
      };

      if (!res.ok || !data.meeting || !data.participant) {
        setParticipantLoginError(
          data.error || 'Could not join Live Meet. Ensure the host has started this session.',
        );
        return;
      }

      setActiveMeeting(data.meeting);
      setParticipantSession({
        role: activeRoleConfig,
        id: data.participant.participantId,
        name: data.participant.name,
        isVerified: data.participant.isVerified,
        photoUrl: data.participant.photoUrl || undefined,
      });

      const serverAttendees: AttendanceEntry[] = (data.attendees ?? []).map((a) => ({
        id: a.id,
        name: a.name,
        role: `${a.role} • ${a.participantId}`,
        joinedAt: a.joinedAt ? new Date(a.joinedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : formatTimeNow(),
        status: a.isVerified ? 'Verified' : 'Present',
      }));
      setAttendanceList(serverAttendees);
      postSync({
        type: 'participant-join',
        entry: {
          id: data.participant.attendeeId,
          name: data.participant.name,
          role: `${activeRoleConfig.shortRole} • ${data.participant.participantId}`,
          joinedAt: formatTimeNow(),
          status: data.participant.isVerified ? 'Verified' : 'Present',
        },
      });
      setElapsedSeconds(0);
      setMicOn(false);
      setCamOn(false);
      setMediaNotice('');
      setView('participant-room');
    } catch {
      setParticipantLoginError('Network error while verifying Live Meet access. Please try again.');
    } finally {
      setVerifyingParticipant(false);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    const sender = view === 'org-room' ? `${orgSessionUser.name} (Host)` : participantSession.name;
    const msg: ChatMessage = { id: `c-${Date.now()}`, sender, time: formatTimeNow(), text };
    setChatMessages((prev) => [...prev, msg]);
    postSync({ type: 'chat', message: msg });
    setChatInput('');
  };

  const handleToggleHandRaise = () => {
    const next = !handRaised;
    setHandRaised(next);
    const actorName = view === 'org-room' ? orgSessionUser.name : participantSession.name;
    postSync({ type: 'hand-raise', name: actorName, raised: next });
  };

  const handleCreatePoll = (e: React.FormEvent) => {
    e.preventDefault();
    const q = newPollQuestion.trim();
    const cleanOpts = newPollOptions.map((o) => o.trim()).filter(Boolean);
    if (!q || cleanOpts.length < 2) return;
    const poll: LivePoll = {
      id: `poll-${Date.now()}`,
      question: q,
      active: true,
      createdBy: orgSessionUser.name,
      options: cleanOpts.map((label, idx) => ({ id: `opt-${Date.now()}-${idx}`, label, votes: 0 })),
    };
    setPolls((prev) => [poll, ...prev]);
    postSync({ type: 'poll-create', poll });
    setNewPollQuestion('');
    setNewPollOptions(['Yes, proceed', 'Need more discussion', 'Schedule follow-up']);
    setOrgActionBanner(`Live Poll launched: "${q}"`);
  };

  const handleVotePoll = (pollId: string, optionId: string) => {
    if (votedPolls[pollId]) return;
    setVotedPolls((prev) => ({ ...prev, [pollId]: optionId }));
    setPolls((prev) =>
      prev.map((p) =>
        p.id !== pollId
          ? p
          : {
              ...p,
              options: p.options.map((o) => (o.id === optionId ? { ...o, votes: o.votes + 1 } : o)),
            },
      ),
    );
    postSync({ type: 'poll-vote', pollId, optionId });
  };

  const handleExportAttendanceCsv = () => {
    const header = 'Name,Role,Joined At,Status,Hand Raised';
    const rows = attendanceList.map(
      (a) => `"${a.name.replace(/"/g, '""')}","${a.role.replace(/"/g, '""')}","${a.joinedAt}","${a.status}","${a.handRaised ? 'Yes' : 'No'}"`,
    );
    downloadTextFile(`ngo-attendance-${(orgMeetingCode || 'live').toLowerCase()}.csv`, [header, ...rows].join('\n'), 'text/csv;charset=utf-8');
    setOrgActionBanner(`Attendance CSV exported (${attendanceList.length} records).`);
  };

  const handleDownloadReport = () => {
    const lines = [
      `${org.orgName} — Live Meet Session Report`,
      `Meeting Title: ${activeMeetingTitle}`,
      `Room Code: ${orgMeetingCode || 'N/A'}`,
      `Mode: NGO Live Meet (Strictly Non-Recording)`,
      `Host: ${orgSessionUser.name} (${orgSessionUser.designation})`,
      `Elapsed Duration: ${formatDuration(elapsedSeconds)}`,
      `Participants Recorded: ${attendanceList.length}`,
      `Chat Messages: ${chatMessages.length}`,
      `Polls Conducted: ${polls.length}`,
      `Shared PDF Document: ${sharedPdf ? `${sharedPdf.name} (${sharedPdf.sizeLabel})` : 'None'}`,
      '',
      '--- Attendance ---',
      ...attendanceList.map((a, i) => `${i + 1}. ${a.name} (${a.role}) — ${a.status} @ ${a.joinedAt}`),
    ];
    downloadTextFile(`ngo-live-meet-report-${(orgMeetingCode || 'live').toLowerCase()}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
    setOrgActionBanner('Session report downloaded.');
  };

  const filteredAttendance = useMemo(() => {
    const q = attendanceSearch.trim().toLowerCase();
    if (!q) return attendanceList;
    return attendanceList.filter(
      (a) => a.name.toLowerCase().includes(q) || a.role.toLowerCase().includes(q) || a.status.toLowerCase().includes(q),
    );
  }, [attendanceList, attendanceSearch]);

  const activePoll = polls[0] ?? null;

  // =========================================================================
  // STAGE 2: ORGANIZATION HOST CONSOLE & LIVE ROOM
  // =========================================================================
  if (view === 'org-room') {
    return (
      <div className="min-h-screen bg-[#071A2F] text-white flex flex-col rounded-3xl overflow-hidden shadow-2xl">
        {/* Top Institutional Meeting Bar */}
        <header className="bg-gradient-to-r from-[#0B2847] via-[#0D3B5E] to-[#0B2847] border-b border-white/15 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-sm">
              <img src={org.logoSrc} alt={org.orgName} className="w-9 h-9 object-contain" onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }} />
              <div className="leading-tight">
                <p className="text-xs sm:text-sm font-black text-[#087A35] tracking-tight">{org.orgName.toUpperCase()}</p>
                <p className="text-[9px] font-bold text-[#0B2545] hidden sm:block">{org.tagline}</p>
              </div>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-white text-[11px] font-black tracking-wide ${
                  activeMeeting?.status === 'live' ? 'bg-red-600' : 'bg-slate-600'
                }`}>
                  <Play className="w-3 h-3 fill-white" /> {activeMeeting?.status === 'live' ? 'LIVE MEET' : 'HOST CONSOLE'}
                </span>
                {orgMeetingCode && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/15 text-emerald-200 text-[10px] font-mono font-bold">
                    {orgMeetingCode}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 border border-white/20 text-amber-200 text-[10px] font-black">
                  <ShieldCheck className="w-3 h-3" /> NON-RECORDING
                </span>
                {orgLiveStreamOn && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500 text-[#0B2545] text-[10px] font-black animate-pulse">
                    <Radio className="w-3 h-3" /> STREAMING
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-200 font-semibold mt-0.5">Verified Organization Host Room • Live Only (No Recording)</p>
            </div>
          </div>

          {/* Top Quick Toolbar */}
          <div className="hidden xl:flex items-center gap-2 text-[11px] font-bold text-slate-100">
            {[
              { label: camOn ? 'Cam On' : 'Video', icon: camOn ? Video : VideoOff, onClick: () => setCamOn((v) => !v), active: camOn },
              { label: micOn ? 'Mic On' : 'Audio', icon: micOn ? Mic : Phone, onClick: () => setMicOn((v) => !v), active: micOn },
              { label: screenSharing ? 'Stop Share' : 'Share Screen', icon: screenSharing ? MonitorOff : MonitorUp, onClick: handleToggleScreenShare, active: screenSharing },
              {
                label: sharedPdf ? (organizerPdfOpen ? 'Hide PDF' : 'Open PDF') : 'Upload PDF',
                icon: FileText,
                onClick: () => {
                  setOrgSidebarTab('live');
                  if (sharedPdf) {
                    setOrganizerPdfOpen((v) => !v);
                  } else {
                    pdfInputRef.current?.click();
                  }
                },
                active: Boolean(sharedPdf && organizerPdfOpen),
              },
              { label: 'Polls', icon: BarChart3, onClick: () => setPollModalOpen(true), active: pollModalOpen },
              { label: copiedInvite ? 'Copied!' : 'Copy Invite', icon: copiedInvite ? Check : Link2, onClick: () => handleCopyInviteLink(), active: copiedInvite },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg transition ${
                    item.active ? 'bg-emerald-500/25 text-emerald-300' : 'hover:bg-white/10 text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Host Profile */}
          <div className="flex items-center gap-2.5">
            {orgMeetingCode && (
              <button
                type="button"
                onClick={() => handleCopyInviteLink()}
                className="xl:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold"
              >
                {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedInvite ? 'Copied' : 'Invite'}
              </button>
            )}
            <div className="flex items-center gap-2 bg-white/10 rounded-full pl-2.5 pr-3 py-1">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <div className="leading-tight text-left">
                <p className="text-xs font-extrabold text-white">{orgSessionUser.name}</p>
                <p className="text-[10px] text-emerald-300 font-semibold">{orgSessionUser.designation}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Hidden PDF Input for 5th Bottom Slot */}
        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleOrganizerPdfUpload}
          className="hidden"
        />

        {(orgActionBanner || mediaNotice || pdfUploadError) && (
          <div className={`border-b px-4 py-2 text-xs font-bold flex items-center justify-between gap-2 ${
            pdfUploadError || mediaNotice
              ? 'bg-amber-950/90 border-amber-500/40 text-amber-100'
              : 'bg-emerald-900/90 border-emerald-500/40 text-emerald-100'
          }`}>
            <span>{pdfUploadError || mediaNotice || orgActionBanner}</span>
            <button
              type="button"
              onClick={() => {
                setPdfUploadError('');
                setMediaNotice('');
                setOrgActionBanner('');
              }}
              className="hover:text-white shrink-0"
              aria-label="Dismiss banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Workspace Body */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3">
          {/* Left Sidebar */}
          <aside className="lg:col-span-2 bg-[#0D2140] rounded-2xl border border-white/10 p-3 flex flex-col justify-between gap-4">
            <nav className="space-y-1.5">
              {[
                { id: 'live' as const, label: 'Live Stage', icon: Video },
                { id: 'meetings' as const, label: `My Meetings (${hostMeetings.length})`, icon: LayoutGrid },
                { id: 'schedule' as const, label: 'Create / Schedule', icon: Calendar },
                { id: 'attendance' as const, label: `Attendance (${attendanceList.length})`, icon: UserCheck },
                { id: 'reports' as const, label: 'Reports', icon: BarChart3 },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = orgSidebarTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOrgSidebarTab(tab.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-extrabold transition ${
                      active
                        ? 'bg-gradient-to-r from-[#0B8B3C] to-[#16A34A] text-white shadow-md'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="rounded-xl bg-gradient-to-b from-[#173058] to-[#0E2240] border border-white/10 p-3.5 text-center">
              <ShieldCheck className="w-7 h-7 mx-auto text-emerald-300 mb-1.5" />
              <p className="text-xs font-black text-amber-300">NGO Live Meet</p>
              <p className="text-[11px] text-slate-200 mt-1 leading-snug">
                Strictly non-recording. Upload a PDF in Slot 5 to present topics live without writing.
              </p>
            </div>
          </aside>

          {/* Center Video Stage or Sub-Tab View */}
          <main className={`${orgShowRightPanel ? 'lg:col-span-7' : 'lg:col-span-10'} flex flex-col gap-3`}>
            {orgSidebarTab === 'live' ? (
              !activeMeeting ? (
                <div className="flex-1 rounded-2xl border border-white/15 bg-[#0E2240] p-8 flex flex-col items-center justify-center text-center gap-4 min-h-[340px]">
                  <VideoOff className="w-12 h-12 text-amber-300" />
                  <div>
                    <h3 className="text-lg font-black text-white">No Live Meet Started Yet</h3>
                    <p className="text-xs text-slate-300 mt-1 max-w-md">
                      Start an instant Live Meet or go live with a scheduled session from &ldquo;My Meetings&rdquo;. Until a session is LIVE, participants cannot join.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={hostActionLoading}
                      onClick={() => void handleHostCreateMeeting(true, `${org.orgName} Live Meet`)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2.5 text-xs font-extrabold text-white"
                    >
                      <Play className="w-4 h-4 fill-white" /> Start Instant Live Meet
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrgSidebarTab('schedule')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#087A35] hover:bg-[#06622A] px-4 py-2.5 text-xs font-extrabold text-white"
                    >
                      <Calendar className="w-4 h-4" /> Create / Schedule Custom Meet
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col gap-3">
                  {/* Main Camera Stage + Optional Organizer PDF Sub-View */}
                  <div className={`grid gap-3 flex-1 ${sharedPdf && organizerPdfOpen ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1'}`}>
                    {/* Main Organizer Camera Stage */}
                    <div className={`relative rounded-2xl overflow-hidden border-2 border-emerald-400/70 bg-gradient-to-br from-[#13294B] to-[#0B1E38] min-h-[300px] flex items-center justify-center ${sharedPdf && organizerPdfOpen ? 'xl:col-span-6' : ''}`}>
                      {screenSharing ? (
                        <video
                          ref={screenVideoRef}
                          autoPlay
                          muted
                          playsInline
                          className="w-full h-full object-contain bg-black"
                        />
                      ) : camOn && camLive ? (
                        <video
                          ref={localVideoRef}
                          autoPlay
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-center p-6 gap-3">
                          <div className="w-24 h-24 rounded-full bg-white/10 border-2 border-emerald-400 flex items-center justify-center">
                            <img src={org.logoSrc} alt={org.orgName} className="w-16 h-16 object-contain" onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }} />
                          </div>
                          <div>
                            <p className="text-lg font-black text-white">{orgSessionUser.name}</p>
                            <p className="text-xs text-emerald-300 font-bold">{orgSessionUser.designation} • {org.orgName}</p>
                            <p className="text-[11px] text-slate-300 mt-1">Main Organizer Camera • Use Slot 5 below to upload a PDF topic sheet.</p>
                          </div>
                        </div>
                      )}

                      {screenSharing && camOn && camLive && (
                        <div className="absolute bottom-16 right-3 w-36 h-24 rounded-xl overflow-hidden border-2 border-emerald-400 shadow-lg bg-black">
                          <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                        </div>
                      )}

                      <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-sm text-white rounded-xl px-3 py-1.5 flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                        <span className="text-xs font-black">{activeMeeting.title}</span>
                        <span className="font-mono text-[11px] text-emerald-300">{activeMeeting.roomCode}</span>
                      </div>

                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between bg-black/70 backdrop-blur-sm rounded-xl px-3.5 py-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${
                              micOn ? (micLevel > 15 ? 'bg-emerald-400 scale-125' : 'bg-emerald-400') : 'bg-red-500'
                            } transition-transform`}
                          />
                          <div>
                            <p className="text-sm font-black text-white leading-tight">{orgSessionUser.name} (Host)</p>
                            <p className="text-[11px] text-slate-200">
                              {micOn && micLive ? `Mic Live (${micLevel > 12 ? 'Speaking' : 'Quiet'})` : 'Mic Muted'}
                            </p>
                          </div>
                        </div>
                        <Pin className="w-4 h-4 text-emerald-300" />
                      </div>
                    </div>

                    {/* Organizer PDF Sub-View (Scroll + Zoom In/Out/Reset + Replace/Remove) */}
                    {sharedPdf && organizerPdfOpen && (
                      <div className="xl:col-span-6 rounded-2xl border-2 border-amber-400/70 bg-[#0D1F3C] flex flex-col overflow-hidden min-h-[300px]">
                        <div className="bg-[#132B52] border-b border-white/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-4 h-4 text-amber-300 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-black text-white truncate" title={sharedPdf.name}>
                                Organizer PDF Sub-View — {sharedPdf.name}
                              </p>
                              <p className="text-[10px] text-emerald-300 font-semibold">
                                Viewers see this in Slot 5 (Full Screen • View Only, No Download)
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setOrganizerPdfZoom((z) => Math.max(50, z - 25))}
                              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                              title="Zoom Out"
                            >
                              <ZoomOut className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-1.5 text-[11px] font-mono font-bold text-amber-200">{organizerPdfZoom}%</span>
                            <button
                              type="button"
                              onClick={() => setOrganizerPdfZoom((z) => Math.min(250, z + 25))}
                              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                              title="Zoom In"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setOrganizerPdfZoom(100)}
                              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                              title="Reset Zoom"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => pdfInputRef.current?.click()}
                              className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-extrabold"
                              title="Replace PDF"
                            >
                              Replace
                            </button>
                            <button
                              type="button"
                              onClick={handleClearSharedPdf}
                              className="p-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white"
                              title="Remove PDF"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setOrganizerPdfOpen(false)}
                              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                              title="Minimize Sub-View"
                            >
                              <Minimize2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="flex-1 overflow-auto bg-slate-900 p-2 max-h-[380px]">
                          <div
                            style={{
                              width: `${organizerPdfZoom}%`,
                              minWidth: '100%',
                              height: `${Math.round(360 * (organizerPdfZoom / 100))}px`,
                            }}
                          >
                            <iframe
                              title={`Organizer PDF Sub-View: ${sharedPdf.name}`}
                              src={`${sharedPdf.dataUrl}#toolbar=0&navpanes=0&scrollbar=1`}
                              className="w-full h-full rounded-lg bg-white border-0"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 5-Tile Bottom Strip: 4 Co-Speaker Camera Slots + 5th Slot = PDF Upload / Presentation Board */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {rtcRoom.remotePeers.slice(4).map((extraPeer) => (
                      <NgoRemotePeerMedia key={`org-extra-audio-${extraPeer.peerId}`} peer={extraPeer} compact />
                    ))}
                    {[0, 1, 2, 3].map((slotIdx) => {
                      const remotePeer = rtcRoom.remotePeers[slotIdx];
                      const guest = !remotePeer ? attendanceList.filter((a) => a.status !== 'Host')[slotIdx] : null;
                      return (
                        <div
                          key={`org-cam-slot-${slotIdx}`}
                          className="rounded-xl border border-white/15 bg-[#0E2240] p-2.5 flex flex-col items-center justify-center text-center min-h-[96px] relative overflow-hidden"
                        >
                          {remotePeer && <NgoRemotePeerMedia peer={remotePeer} compact />}
                          <span className="absolute top-1.5 left-2 z-10 text-[9px] font-mono text-slate-300 bg-black/50 px-1.5 rounded">
                            Cam {slotIdx + 1}
                          </span>
                          {remotePeer ? (
                            <>
                              <span className="w-9 h-9 rounded-full bg-emerald-500/20 border border-emerald-400 text-emerald-200 flex items-center justify-center text-xs font-black">
                                {remotePeer.name.charAt(0).toUpperCase()}
                              </span>
                              <p className="relative z-10 text-[11px] font-extrabold text-white truncate max-w-full mt-1.5 bg-black/45 px-2 rounded">{remotePeer.name}</p>
                              <p className="relative z-10 text-[9px] text-emerald-300 truncate max-w-full bg-black/45 px-1.5 rounded">{remotePeer.roleLabel}</p>
                            </>
                          ) : guest ? (
                            <>
                              <span className="w-9 h-9 rounded-full bg-emerald-500/20 border border-emerald-400 text-emerald-200 flex items-center justify-center text-xs font-black">
                                {guest.name.charAt(0).toUpperCase()}
                              </span>
                              <p className="text-[11px] font-extrabold text-white truncate max-w-full mt-1.5">{guest.name}</p>
                              <p className="text-[9px] text-emerald-300 truncate max-w-full">{guest.role}</p>
                            </>
                          ) : (
                            <>
                              <Video className="w-5 h-5 text-slate-500 mb-1" />
                              <p className="text-[10px] font-bold text-slate-300">Speaker Slot {slotIdx + 1}</p>
                              <p className="text-[9px] text-slate-500">Waiting to join</p>
                            </>
                          )}
                        </div>
                      );
                    })}

                    {/* 5th Bottom Slot: PDF Upload & Presentation Board */}
                    <div
                      className={`rounded-xl border-2 p-2.5 flex flex-col items-center justify-center text-center min-h-[96px] relative transition ${
                        sharedPdf
                          ? 'border-amber-400 bg-gradient-to-br from-amber-500/20 to-[#132B52]'
                          : 'border-dashed border-emerald-400/70 bg-emerald-950/40 hover:bg-emerald-900/40'
                      }`}
                    >
                      <span className="absolute top-1.5 left-2 text-[9px] font-black uppercase tracking-wide text-amber-300">
                        Slot 5 • PDF
                      </span>
                      {sharedPdf ? (
                        <>
                          <FileText className="w-5 h-5 text-amber-300 mt-2" />
                          <p className="text-[11px] font-black text-white truncate max-w-full mt-1" title={sharedPdf.name}>
                            {sharedPdf.name}
                          </p>
                          <div className="flex items-center gap-1.5 mt-1.5">
                            <button
                              type="button"
                              onClick={() => setOrganizerPdfOpen((v) => !v)}
                              className="px-2 py-0.5 rounded bg-amber-400 hover:bg-amber-300 text-[#0B2545] text-[10px] font-black"
                            >
                              {organizerPdfOpen ? 'Hide View' : 'Sub-View'}
                            </button>
                            <button
                              type="button"
                              onClick={() => pdfInputRef.current?.click()}
                              className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold"
                            >
                              Change
                            </button>
                          </div>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => pdfInputRef.current?.click()}
                          className="w-full h-full flex flex-col items-center justify-center gap-1 pt-2"
                        >
                          <Upload className="w-5 h-5 text-emerald-300" />
                          <p className="text-[11px] font-black text-white">Upload PDF</p>
                          <p className="text-[9px] text-emerald-200">Present topic without writing</p>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            ) : orgSidebarTab === 'schedule' ? (
              <div className="bg-white text-[#0B2545] rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-black flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-[#087A35]" /> Create or Schedule Live Meet
                  </h3>
                  <button
                    type="button"
                    onClick={() => setOrgSidebarTab('meetings')}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0B2545] text-xs font-extrabold"
                  >
                    View My Meetings
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={newSchedTitle}
                    onChange={(e) => setNewSchedTitle(e.target.value)}
                    placeholder="Meeting Title * (e.g., Monthly Member Review)"
                    className="sm:col-span-2 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  <textarea
                    rows={2}
                    value={newSchedDesc}
                    onChange={(e) => setNewSchedDesc(e.target.value)}
                    placeholder="Agenda / Instructions (optional)"
                    className="sm:col-span-2 rounded-xl border border-slate-300 px-3.5 py-2 text-xs"
                  />
                  <input
                    type="date"
                    value={newSchedDate}
                    onChange={(e) => setNewSchedDate(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="time"
                    value={newSchedTime}
                    onChange={(e) => setNewSchedTime(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="text"
                    value={newSchedPasscode}
                    onChange={(e) => setNewSchedPasscode(e.target.value)}
                    placeholder="Optional Passcode (e.g., 2026)"
                    className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newSchedVerifyId}
                      onChange={(e) => setNewSchedVerifyId(e.target.checked)}
                      className="rounded accent-[#087A35]"
                    />
                    Require Verified NGO Member / Volunteer / Staff ID
                  </label>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={hostActionLoading}
                    onClick={() => void handleHostCreateMeeting(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-extrabold px-4 py-2.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" /> Create &amp; Start LIVE Now
                  </button>
                  <button
                    type="button"
                    disabled={hostActionLoading}
                    onClick={() => void handleHostCreateMeeting(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#087A35] hover:bg-[#06622A] disabled:opacity-60 text-white text-xs font-extrabold px-4 py-2.5"
                  >
                    <Calendar className="w-3.5 h-3.5" /> Save as Scheduled
                  </button>
                </div>
              </div>
            ) : orgSidebarTab === 'meetings' ? (
              <div className="bg-white text-[#0B2545] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-black flex items-center gap-2">
                    <LayoutGrid className="w-5 h-5 text-[#087A35]" /> My Meetings — {org.orgName}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setOrgSidebarTab('schedule')}
                    className="px-3 py-1.5 rounded-lg bg-[#087A35] text-white text-xs font-extrabold"
                  >
                    + Create / Schedule New
                  </button>
                </div>
                {hostMeetings.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                    No meetings created yet. Click &ldquo;+ Create / Schedule New&rdquo; to start a Live Meet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {hostMeetings.map((m) => (
                      <div key={m.id} className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-black text-[#0B2545]">{m.title}</p>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              m.status === 'live'
                                ? 'bg-red-100 text-red-700'
                                : m.status === 'scheduled'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-200 text-slate-600'
                            }`}>
                              {m.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Code: <span className="font-mono font-bold text-[#087A35]">{m.roomCode}</span>
                            {m.passcode ? ` • Passcode: ${m.passcode}` : ''}
                            {m.scheduledAt ? ` • ${formatDateTime(m.scheduledAt)}` : ''}
                            {' • '}{m.attendeeCount} joined
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {(m.status === 'live' || m.status === 'scheduled') && (
                            <button
                              type="button"
                              onClick={() => void handleCopyInviteLink(m.roomCode)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700"
                            >
                              <Copy className="w-3.5 h-3.5" /> Invite
                            </button>
                          )}
                          {m.status === 'scheduled' && (
                            <button
                              type="button"
                              disabled={hostActionLoading}
                              onClick={() => void handleHostUpdateStatus(m, 'live')}
                              className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold"
                            >
                              Go Live
                            </button>
                          )}
                          {m.status === 'live' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMeeting(m);
                                  setOrgSidebarTab('live');
                                }}
                                className="px-3.5 py-1.5 rounded-lg bg-[#087A35] hover:bg-[#06622A] text-white text-xs font-extrabold"
                              >
                                Open Stage
                              </button>
                              <button
                                type="button"
                                disabled={hostActionLoading}
                                onClick={() => void handleHostUpdateStatus(m, 'ended')}
                                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-extrabold"
                              >
                                End Meet
                              </button>
                            </>
                          )}
                          {m.status === 'scheduled' && (
                            <button
                              type="button"
                              disabled={hostActionLoading}
                              onClick={() => void handleHostUpdateStatus(m, 'cancelled')}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                              aria-label="Cancel meeting"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : orgSidebarTab === 'attendance' ? (
              <div className="bg-white text-[#0B2545] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-black flex items-center gap-2">
                    <UserCheck className="w-5 h-5 text-[#087A35]" /> Live Attendance Register ({attendanceList.length})
                  </h3>
                  <button
                    type="button"
                    onClick={handleExportAttendanceCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                </div>
                <div className="relative max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={attendanceSearch}
                    onChange={(e) => setAttendanceSearch(e.target.value)}
                    placeholder="Filter by name, role, or status..."
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs"
                  />
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3.5 py-2.5 font-extrabold">#</th>
                        <th className="px-3.5 py-2.5 font-extrabold">Participant</th>
                        <th className="px-3.5 py-2.5 font-extrabold">Role / ID</th>
                        <th className="px-3.5 py-2.5 font-extrabold">Joined At</th>
                        <th className="px-3.5 py-2.5 font-extrabold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAttendance.map((entry, idx) => (
                        <tr key={entry.id} className="hover:bg-slate-50">
                          <td className="px-3.5 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                          <td className="px-3.5 py-2.5 font-extrabold text-[#0B2545]">
                            {entry.name}
                            {entry.handRaised && (
                              <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">Hand Raised</span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600">{entry.role}</td>
                          <td className="px-3.5 py-2.5 font-mono text-slate-600">{entry.joinedAt}</td>
                          <td className="px-3.5 py-2.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                              {entry.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="bg-white text-[#0B2545] rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-black flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-[#087A35]" /> Live Session Report
                  </h3>
                  <button
                    type="button"
                    onClick={handleDownloadReport}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#087A35] hover:bg-[#06622A] text-white text-xs font-extrabold"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Report
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Duration', value: formatDuration(elapsedSeconds), tone: 'bg-emerald-50 border-emerald-200 text-[#087A35]' },
                    { label: 'Joined', value: String(attendanceList.length), tone: 'bg-sky-50 border-sky-200 text-sky-800' },
                    { label: 'Chat', value: String(chatMessages.length), tone: 'bg-purple-50 border-purple-200 text-purple-800' },
                    { label: 'PDF Board', value: sharedPdf ? 'LIVE' : 'None', tone: 'bg-amber-50 border-amber-200 text-amber-800' },
                  ].map((stat) => (
                    <div key={stat.label} className={`rounded-xl border p-3.5 ${stat.tone}`}>
                      <p className="text-[11px] font-bold uppercase tracking-wide opacity-80">{stat.label}</p>
                      <p className="text-xl font-black mt-1 font-mono">{stat.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Dark Meeting Control Bar */}
            <div className="rounded-2xl bg-[#0E203C] border border-white/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs sm:text-sm font-black text-white">{activeMeetingTitle}</p>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black ${activeMeeting?.status === 'live' ? 'bg-red-600' : 'bg-slate-600'}`}>
                    {activeMeeting?.status === 'live' ? 'LIVE' : 'STANDBY'}
                  </span>
                  <span className="font-mono text-xs text-slate-200">{formatDuration(elapsedSeconds)}</span>
                  {orgMeetingCode && <span className="font-mono text-[11px] text-emerald-300">{orgMeetingCode}</span>}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMicOn((v) => !v)}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold transition ${
                    micOn ? 'bg-emerald-600 text-white' : 'bg-red-600/90 text-white'
                  }`}
                >
                  {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                  <span>{micOn ? 'Mute' : 'Unmute'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCamOn((v) => !v)}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold transition ${
                    camOn ? 'bg-emerald-600 text-white' : 'bg-red-600/90 text-white'
                  }`}
                >
                  {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                  <span>{camOn ? 'Stop Video' : 'Start Video'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleScreenShare}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold transition ${
                    screenSharing ? 'bg-emerald-500 text-white' : 'bg-[#193258] text-slate-100 hover:bg-[#224375]'
                  }`}
                >
                  {screenSharing ? <MonitorOff className="w-4 h-4" /> : <MonitorUp className="w-4 h-4" />}
                  <span>{screenSharing ? 'Stop Share' : 'Share Screen'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrgSidebarTab('live');
                    if (sharedPdf) {
                      setOrganizerPdfOpen((v) => !v);
                    } else {
                      pdfInputRef.current?.click();
                    }
                  }}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold transition ${
                    sharedPdf ? 'bg-amber-500 text-[#0B2545]' : 'bg-[#193258] text-slate-100 hover:bg-[#224375]'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span>{sharedPdf ? (organizerPdfOpen ? 'Hide PDF' : 'PDF View') : 'Upload PDF'}</span>
                </button>
                {activeMeeting?.status === 'live' && (
                  <button
                    type="button"
                    disabled={hostActionLoading}
                    onClick={() => void handleHostUpdateStatus(activeMeeting, 'ended')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-[#0B2545] text-xs font-black shadow"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" /> End Meet for All
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleLeaveMeeting()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold shadow"
                >
                  <LogOut className="w-4 h-4" /> Exit Console
                </button>
              </div>
            </div>
          </main>

          {/* Right Panel: Participants + Meeting Chat */}
          {orgShowRightPanel && (
            <aside className="lg:col-span-3 flex flex-col gap-3">
              <div className="bg-white text-[#0B2545] rounded-2xl p-3.5 shadow-md flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-black">Live Roster ({attendanceList.length})</h4>
                  <button type="button" onClick={() => setOrgShowRightPanel(false)} className="text-slate-400 hover:text-slate-700">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {attendanceList.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-emerald-100 text-[#087A35] flex items-center justify-center shrink-0 font-black">
                          {p.name.charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="font-extrabold text-[#0B2545] truncate">{p.name}</p>
                          <p className="text-[10px] text-slate-500 truncate">{p.role}</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-700 shrink-0">{p.status}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white text-[#0B2545] rounded-2xl p-3.5 shadow-md flex-1 flex flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                  <h4 className="text-sm font-black">Meeting Chat ({chatMessages.length})</h4>
                  <MessageSquare className="w-4 h-4 text-[#087A35]" />
                </div>
                <div className="flex-1 space-y-2.5 max-h-44 overflow-y-auto pr-1 mb-2.5">
                  {chatMessages.length === 0 ? (
                    <p className="text-xs text-slate-400">No messages yet.</p>
                  ) : (
                    chatMessages.map((msg) => (
                      <div key={msg.id} className="text-xs">
                        <p className="font-extrabold text-[#0B2545]">
                          {msg.sender} <span className="text-[10px] font-medium text-slate-400">{msg.time}</span>
                        </p>
                        <p className="text-slate-700 leading-snug">{msg.text}</p>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleSendChat} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Type a message..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:outline-none focus:border-[#087A35]"
                  />
                  <button
                    type="submit"
                    className="p-2 rounded-xl bg-[#087A35] hover:bg-[#06622A] text-white"
                    aria-label="Send message"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </aside>
          )}
        </div>

        {/* Bottom Action Cards Strip */}
        <footer className="bg-slate-50 text-[#0B2545] px-4 py-3 border-t border-slate-200">
          <div className="max-w-7xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              {
                title: 'Start Instant Meet',
                sub: 'Go LIVE right now',
                icon: PlusCircle,
                iconBg: 'bg-red-600',
                onClick: () => void handleHostCreateMeeting(true, `${org.orgName} Live Meet`),
              },
              {
                title: 'Schedule Meeting',
                sub: 'Plan date & passcode',
                icon: Calendar,
                iconBg: 'bg-sky-600',
                onClick: () => setOrgSidebarTab('schedule'),
              },
              {
                title: 'Live Stream',
                sub: orgLiveStreamOn ? 'Streaming ON' : 'Toggle badge',
                icon: Radio,
                iconBg: 'bg-amber-600',
                onClick: () => setOrgLiveStreamOn((v) => !v),
              },
              {
                title: 'Session Reports',
                sub: 'Attendance & CSV',
                icon: BarChart3,
                iconBg: 'bg-green-600',
                onClick: () => setOrgSidebarTab('reports'),
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={card.onClick}
                  className="flex items-center gap-2.5 bg-white rounded-xl border border-slate-200 hover:border-[#087A35] px-3 py-2.5 text-left shadow-xs transition"
                >
                  <span className={`w-9 h-9 rounded-full ${card.iconBg} text-white flex items-center justify-center shrink-0`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-[#0B2545] truncate">{card.title}</p>
                    <p className="text-[10px] text-slate-500 truncate">{card.sub}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </footer>

        {/* Interactive Polls Modal */}
        {pollModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ngo-live-polls-modal-title"
            tabIndex={-1}
            onKeyDown={(e) => { if (e.key === 'Escape') setPollModalOpen(false); }}
            onClick={() => setPollModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          >
            <div onClick={(e) => e.stopPropagation()} className="bg-white text-[#0B2545] rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h4 id="ngo-live-polls-modal-title" className="text-base font-black flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[#087A35]" /> Live Polls
                </h4>
                <button type="button" aria-label="Close live polls" onClick={() => setPollModalOpen(false)}>
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <form onSubmit={handleCreatePoll} className="space-y-2.5 rounded-xl bg-slate-50 p-3.5 border border-slate-200">
                <p className="text-xs font-black text-[#087A35]">Create New Poll</p>
                <input
                  type="text"
                  required
                  value={newPollQuestion}
                  onChange={(e) => setNewPollQuestion(e.target.value)}
                  placeholder="Ask participants a question..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                {newPollOptions.map((opt, idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={opt}
                    onChange={(e) =>
                      setNewPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    placeholder={`Option ${idx + 1}`}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                ))}
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#087A35] hover:bg-[#06622A] text-white py-2 text-xs font-extrabold"
                >
                  Launch Live Poll
                </button>
              </form>
            </div>
          </div>
        )}

      </div>
    );
  }

  // =========================================================================
  // STAGE 3: PARTICIPANT LIVE MEETING ROOM (ONLY REACHABLE AFTER BACKEND /join)
  // =========================================================================
  if (view === 'participant-room' && activeMeeting) {
    const pRole = participantSession.role;

    return (
      <div className="min-h-screen bg-gradient-to-b from-[#F4F7FC] to-[#E8F5EC] flex flex-col rounded-3xl overflow-hidden shadow-2xl">
        {/* Top Purple Institutional Meeting Header */}
        <header className="bg-gradient-to-r from-[#2D146B] via-[#3F1A8A] to-[#231059] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b-4 border-amber-400">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-xl px-3 py-1.5 flex items-center gap-2 shadow">
              <img src={org.logoSrc} alt={org.orgName} className="w-9 h-9 object-contain" onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }} />
              <div className="leading-tight">
                <p className="text-xs sm:text-sm font-black text-[#087A35]">{org.orgName.toUpperCase()}</p>
                <p className="text-[9px] font-bold text-[#0B2545] hidden sm:block">{org.tagline}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Video className="w-7 h-7 text-white shrink-0" />
              <div>
                <p className="text-sm sm:text-lg font-black leading-none">{activeMeeting.title}</p>
                <p className="text-xs font-extrabold text-amber-300 mt-0.5">
                  {pRole.shortRole} Session • <span className="font-mono">{activeMeeting.roomCode}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-b from-[#22C55E] to-[#087A35] border border-emerald-200 text-xs font-black text-white shadow">
              <User className="w-4 h-4" /> {pRole.portalLabel}
            </span>
            <div className="text-right leading-tight">
              <p className="text-xs sm:text-sm font-black">
                {participantSession.name}
                {participantSession.isVerified && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-400 text-[#0B2545] text-[9px] font-black">VERIFIED</span>
                )}
              </p>
              <p className="text-[11px] font-mono text-amber-200">
                {pRole.shortRole} ID: {participantSession.id}
              </p>
            </div>
          </div>
        </header>

        {mediaNotice && (
          <div className="bg-amber-100 border-b border-amber-300 px-4 py-2 text-xs font-bold text-amber-950 flex items-center justify-between">
            <span>{mediaNotice}</span>
            <button type="button" onClick={() => setMediaNotice('')}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Meeting Grid */}
        <div className="flex-1 max-w-[1440px] w-full mx-auto p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Video Frame */}
          <div className={`${participantSidebarOpen ? 'lg:col-span-9' : 'lg:col-span-12'} bg-[#120E36] rounded-2xl border-2 border-[#2E2574] p-3 flex flex-col gap-3 shadow-xl`}>
            {/* Top Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1D1652] rounded-xl px-3 py-2 text-white">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600 text-[11px] font-black">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" /> LIVE NOW
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 border border-white/20 text-amber-200 text-[10px] font-black">
                  <ShieldCheck className="w-3 h-3" /> NON-RECORDING
                </span>
                <p className="text-xs sm:text-sm font-extrabold">{activeMeeting.title}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Wifi className="w-3.5 h-3.5" /> Connected
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300 font-mono">
                  <Clock className="w-3.5 h-3.5" /> {formatDuration(elapsedSeconds)}
                </span>
                <button
                  type="button"
                  onClick={() => handleLeaveMeeting()}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold"
                >
                  <LogOut className="w-3.5 h-3.5" /> Leave Meet
                </button>
              </div>
            </div>

            {screenSharing && (
              <div className="relative rounded-xl overflow-hidden border-2 border-emerald-400 bg-black h-64 sm:h-72">
                <video ref={screenVideoRef} autoPlay muted playsInline className="w-full h-full object-contain" />
                <div className="absolute top-2.5 right-2.5 flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-extrabold">
                    Your Shared Screen
                  </span>
                  <button
                    type="button"
                    onClick={stopScreenShare}
                    className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-extrabold"
                  >
                    Stop
                  </button>
                </div>
              </div>
            )}

            {/* Host Stage + Participant Self Video */}
            {(() => {
              const primaryHostPeer = rtcRoom.remotePeers.find((p) => p.role === 'host') ?? rtcRoom.remotePeers[0] ?? null;
              const otherRemotePeers = rtcRoom.remotePeers.filter((p) => p.peerId !== primaryHostPeer?.peerId);
              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
                  {otherRemotePeers.map((p) => (
                    <NgoRemotePeerMedia key={`part-extra-${p.peerId}`} peer={p} compact />
                  ))}
                  <div className="relative rounded-xl overflow-hidden border-2 border-white/25 bg-gradient-to-br from-[#1B2A4A] to-[#0E172E] min-h-[260px] flex flex-col items-center justify-center p-6 text-center text-white">
                    {primaryHostPeer && <NgoRemotePeerMedia peer={primaryHostPeer} />}
                    <div className="w-20 h-20 rounded-full bg-white p-2 shadow-lg flex items-center justify-center mb-3">
                      <img src={org.logoSrc} alt={org.orgName} className="w-full h-full object-contain" onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }} />
                    </div>
                    <p className="text-base font-black">{primaryHostPeer?.name || activeMeeting.hostName || org.managerName || org.orgName}</p>
                    <p className="text-xs text-emerald-300 font-bold mt-0.5">Organization Host • {org.orgName}</p>
                    {activeMeeting.description && (
                      <p className="text-xs text-slate-300 mt-2 max-w-sm">{activeMeeting.description}</p>
                    )}
                    <div className="absolute bottom-2.5 left-2.5 z-10 bg-black/70 text-white px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center ${primaryHostPeer?.micOn === false ? 'bg-rose-500' : 'bg-emerald-500'}`}>
                        <Mic className="w-3 h-3 text-white" />
                      </span>
                      Host ({primaryHostPeer?.name || activeMeeting.hostName || 'Organization'})
                    </div>
                  </div>

              <div className="relative rounded-xl overflow-hidden border-2 border-emerald-400/70 bg-gradient-to-br from-[#1C2A4D] to-[#121C36] min-h-[260px] flex items-center justify-center">
                {camOn && camLive ? (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : participantSession.photoUrl ? (
                  <img
                    src={participantSession.photoUrl}
                    alt={participantSession.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center text-center text-white p-6">
                    <div className="w-20 h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-2xl font-black mb-2">
                      {participantSession.name.charAt(0).toUpperCase()}
                    </div>
                    <p className="text-sm font-black">{participantSession.name}</p>
                    <p className="text-xs text-slate-300 mt-0.5">Camera off • Click Start Video below</p>
                  </div>
                )}
                {handRaised && (
                  <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-amber-400 text-[#0B2545] text-[11px] font-black flex items-center gap-1">
                    <Hand className="w-3.5 h-3.5" /> Hand Raised
                  </span>
                )}
                <div className="absolute bottom-2.5 left-2.5 bg-black/70 text-white px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5">
                  <span className={`w-5 h-5 rounded-full ${micOn ? 'bg-emerald-500' : 'bg-red-600'} flex items-center justify-center`}>
                    {micOn ? <Mic className="w-3 h-3 text-white" /> : <MicOff className="w-3 h-3 text-white" />}
                  </span>
                  You ({pRole.shortRole})
                  {micOn && micLive && micLevel > 12 && (
                    <span className="text-[10px] text-emerald-300 font-black">• Speaking</span>
                  )}
                </div>
              </div>
                </div>
              );
            })()}

            {/* 5-Tile Bottom Strip: 4 Co-Participant Camera Slots + Slot 5 = Live PDF Presentation Board (Click for Full Screen, View Only) */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {[0, 1, 2, 3].map((slotIdx) => {
                const peer = attendanceList.filter((a) => a.name !== participantSession.name)[slotIdx];
                return (
                  <div
                    key={`viewer-cam-slot-${slotIdx}`}
                    className="rounded-xl border border-white/15 bg-[#19134A] p-2.5 flex flex-col items-center justify-center text-center min-h-[92px] relative text-white"
                  >
                    <span className="absolute top-1.5 left-2 text-[9px] font-mono text-indigo-300">
                      Cam {slotIdx + 1}
                    </span>
                    {peer ? (
                      <>
                        <span className="w-9 h-9 rounded-full bg-indigo-500/30 border border-indigo-300 text-white flex items-center justify-center text-xs font-black">
                          {peer.name.charAt(0).toUpperCase()}
                        </span>
                        <p className="text-[11px] font-extrabold truncate max-w-full mt-1.5">{peer.name}</p>
                        <p className="text-[9px] text-emerald-300 truncate max-w-full">{peer.role}</p>
                      </>
                    ) : (
                      <>
                        <Video className="w-5 h-5 text-indigo-400/70 mb-1" />
                        <p className="text-[10px] font-bold text-indigo-200">Participant {slotIdx + 1}</p>
                        <p className="text-[9px] text-indigo-300/70">Open Slot</p>
                      </>
                    )}
                  </div>
                );
              })}

              {/* 5th Bottom Slot: Live PDF Presentation Board (View Only, Click to Open Full Screen) */}
              {sharedPdf ? (
                <button
                  type="button"
                  onClick={() => {
                    setViewerPdfZoom(100);
                    setViewerPdfFullscreen(true);
                  }}
                  className="rounded-xl border-2 border-amber-400 bg-gradient-to-br from-amber-500/25 to-[#241B63] hover:brightness-110 p-2.5 flex flex-col items-center justify-center text-center min-h-[92px] relative text-white transition group"
                >
                  <span className="absolute top-1.5 left-2 text-[9px] font-black uppercase tracking-wide text-amber-300">
                    Slot 5 • PDF
                  </span>
                  <Maximize2 className="w-3.5 h-3.5 text-amber-300 absolute top-1.5 right-2 group-hover:scale-110 transition" />
                  <FileText className="w-5 h-5 text-amber-300 mt-2" />
                  <p className="text-[11px] font-black truncate max-w-full mt-1" title={sharedPdf.name}>
                    {sharedPdf.name}
                  </p>
                  <span className="mt-1 px-2 py-0.5 rounded bg-amber-400 text-[#0B2545] text-[9px] font-black">
                    Click Full Screen (View Only)
                  </span>
                </button>
              ) : (
                <div className="rounded-xl border border-dashed border-indigo-400/50 bg-[#19134A]/80 p-2.5 flex flex-col items-center justify-center text-center min-h-[92px] relative text-indigo-200">
                  <span className="absolute top-1.5 left-2 text-[9px] font-black uppercase tracking-wide text-indigo-300">
                    Slot 5 • PDF
                  </span>
                  <FileText className="w-5 h-5 text-indigo-400/80 mt-2" />
                  <p className="text-[10px] font-bold text-white mt-1">PDF Board</p>
                  <p className="text-[9px] text-indigo-300/80">Waiting for host PDF</p>
                </div>
              )}
            </div>
          </div>

          {/* Right Info, Live Poll & Participants Sidebar */}
          {participantSidebarOpen && (
            <aside className="lg:col-span-3 flex flex-col gap-3">
              <div className="bg-white rounded-2xl border border-indigo-200 shadow-md overflow-hidden">
                <div className="bg-gradient-to-r from-[#2D146B] to-[#432096] text-white px-4 py-2.5 flex items-center gap-2">
                  <Info className="w-4 h-4 text-amber-300" />
                  <h4 className="text-sm font-black">Meeting Information</h4>
                </div>
                <div className="p-4 space-y-2.5 text-xs text-[#0B2545]">
                  <div className="flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span className="font-bold text-slate-600 w-16">Room:</span>
                    <span className="font-mono font-black text-[#087A35]">{activeMeeting.roomCode}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span className="font-bold text-slate-600 w-16">Host:</span>
                    <span className="font-extrabold">{activeMeeting.hostName || org.orgName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span className="font-bold text-slate-600 w-16">Started:</span>
                    <span className="font-extrabold">{formatDateTime(activeMeeting.startedAt)}</span>
                  </div>
                  {activeMeeting.description && (
                    <div className="flex items-start gap-2">
                      <FileText className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                      <span className="font-bold text-slate-600 w-16 shrink-0">Agenda:</span>
                      <span className="font-semibold">{activeMeeting.description}</span>
                    </div>
                  )}
                </div>
              </div>

              {activePoll && (
                <div className="bg-white rounded-2xl border border-emerald-200 shadow-md p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#087A35] flex items-center gap-1.5">
                      <BarChart3 className="w-3.5 h-3.5" /> Live Poll
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      {votedPolls[activePoll.id] ? 'Voted' : 'Tap to vote'}
                    </span>
                  </div>
                  <p className="text-xs font-extrabold text-[#0B2545]">{activePoll.question}</p>
                  <div className="space-y-1.5">
                    {activePoll.options.map((opt) => {
                      const total = activePoll.options.reduce((s, o) => s + o.votes, 0) || 1;
                      const pct = Math.round((opt.votes / total) * 100);
                      const chosen = votedPolls[activePoll.id];
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={Boolean(chosen)}
                          onClick={() => handleVotePoll(activePoll.id, opt.id)}
                          className={`w-full text-left rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                            chosen === opt.id
                              ? 'border-[#087A35] bg-emerald-50 font-extrabold'
                              : 'border-slate-200 hover:border-emerald-300'
                          }`}
                        >
                          <div className="flex justify-between">
                            <span>{opt.label}</span>
                            <span className="font-mono text-slate-500">{pct}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 mt-1 overflow-hidden">
                            <div className="h-full bg-[#087A35]" style={{ width: `${pct}%` }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-indigo-200 shadow-md overflow-hidden">
                <div className="bg-gradient-to-r from-[#2D146B] to-[#432096] text-white px-4 py-2.5 flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-300" />
                  <h4 className="text-sm font-black">Attendees ({attendanceList.length})</h4>
                </div>
                <div className="divide-y divide-slate-100 px-4 py-2 text-xs max-h-48 overflow-y-auto">
                  {attendanceList.map((item) => (
                    <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-[#0B2545] truncate">{item.name}</p>
                        <p className="text-[10px] text-slate-500 truncate">{item.role}</p>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-700 shrink-0">{item.status}</span>
                    </div>
                  ))}
                </div>
              </div>

              {participantChatOpen && (
                <div className="bg-white rounded-2xl border border-indigo-200 shadow-md p-3.5 flex flex-col">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                    <h4 className="text-xs font-black text-[#0B2545]">Meeting Chat ({chatMessages.length})</h4>
                    <button type="button" onClick={() => setParticipantChatOpen(false)}>
                      <X className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  </div>
                  <div className="space-y-2 max-h-36 overflow-y-auto mb-2">
                    {chatMessages.length === 0 ? (
                      <p className="text-[11px] text-slate-400">No messages yet.</p>
                    ) : (
                      chatMessages.map((msg) => (
                        <div key={msg.id} className="text-[11px]">
                          <p className="font-extrabold text-[#0B2545]">
                            {msg.sender} <span className="text-[10px] font-normal text-slate-400">{msg.time}</span>
                          </p>
                          <p className="text-slate-600">{msg.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={handleSendChat} className="flex gap-1.5">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Send message..."
                      className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <button type="submit" className="px-2.5 py-1.5 rounded-lg bg-[#2D146B] text-white" aria-label="Send message">
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              )}
            </aside>
          )}
        </div>

        {/* Bottom Dark Pill Control Bar */}
        <footer className="max-w-[1440px] w-full mx-auto px-3 sm:px-4 pb-4">
          <div className="bg-gradient-to-r from-[#1A1446] via-[#261D63] to-[#1A1446] rounded-full px-4 py-2.5 flex flex-wrap items-center justify-center gap-2.5 shadow-xl border border-white/15">
            <button
              type="button"
              onClick={() => setMicOn((v) => !v)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold transition ${
                micOn ? 'bg-emerald-600 text-white' : 'bg-[#2F2B5A] text-white hover:bg-[#3E3975]'
              }`}
            >
              {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4 text-red-400" />}
              {micOn ? 'Mute' : 'Unmute'}
            </button>
            <button
              type="button"
              onClick={() => setCamOn((v) => !v)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold transition ${
                camOn ? 'bg-emerald-600 text-white' : 'bg-[#2F2B5A] text-white hover:bg-[#3E3975]'
              }`}
            >
              {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              {camOn ? 'Stop Video' : 'Start Video'}
            </button>
            <button
              type="button"
              onClick={handleToggleScreenShare}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold transition ${
                screenSharing ? 'bg-emerald-600 text-white' : 'bg-[#2F2B5A] text-white hover:bg-[#3E3975]'
              }`}
            >
              {screenSharing ? <MonitorOff className="w-4 h-4" /> : <MonitorUp className="w-4 h-4" />}
              {screenSharing ? 'Stop Share' : 'Share Screen'}
            </button>
            <button
              type="button"
              onClick={() => {
                setParticipantSidebarOpen(true);
                setParticipantChatOpen((v) => !v);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#2F2B5A] hover:bg-[#3E3975] text-white text-xs font-extrabold"
            >
              <MessageSquare className="w-4 h-4" /> Chat
            </button>
            <button
              type="button"
              onClick={handleToggleHandRaise}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold transition ${
                handRaised ? 'bg-amber-400 text-[#0B2545]' : 'bg-[#2F2B5A] text-white hover:bg-[#3E3975]'
              }`}
            >
              <Hand className="w-4 h-4" /> Raise Hand
            </button>
            <button
              type="button"
              onClick={() => handleLeaveMeeting()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-black shadow"
            >
              <LogOut className="w-4 h-4" /> Leave Meet
            </button>
          </div>
        </footer>

        {/* Full-Screen View-Only PDF Modal for Viewer (Scroll + Zoom In/Out/Reset, Strictly NO Download) */}
        {viewerPdfFullscreen && sharedPdf && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Full-screen PDF viewer: ${sharedPdf.name}`}
            onContextMenu={(e) => e.preventDefault()}
            className="fixed inset-0 z-50 bg-slate-950/95 text-white flex flex-col select-none"
          >
            <div className="bg-[#13103A] border-b border-white/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-5 h-5 text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-black text-white truncate">{sharedPdf.name}</p>
                  <p className="text-[11px] text-amber-200 font-semibold">
                    Shared by {sharedPdf.uploadedBy} • Scroll &amp; Zoom Enabled • Strictly View Only (No Download)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-black">
                  <Lock className="w-3 h-3" /> VIEW ONLY • NO DOWNLOAD
                </span>
                <div className="flex items-center gap-1 bg-white/10 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => setViewerPdfZoom((z) => Math.max(50, z - 25))}
                    className="p-1.5 rounded-lg hover:bg-white/15 text-white"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="px-2 text-xs font-mono font-black text-amber-200">{viewerPdfZoom}%</span>
                  <button
                    type="button"
                    onClick={() => setViewerPdfZoom((z) => Math.min(250, z + 25))}
                    className="p-1.5 rounded-lg hover:bg-white/15 text-white"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewerPdfZoom(100)}
                    className="p-1.5 rounded-lg hover:bg-white/15 text-white"
                    title="Reset Zoom"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setViewerPdfFullscreen(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black"
                >
                  <X className="w-4 h-4" /> Close Full Screen
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-3 sm:p-5 bg-slate-900">
              <div
                className="mx-auto"
                style={{
                  width: `${viewerPdfZoom}%`,
                  minWidth: '100%',
                  height: `${Math.round(82 * (viewerPdfZoom / 100))}vh`,
                }}
              >
                <iframe
                  title={`View-Only PDF: ${sharedPdf.name}`}
                  src={`${sharedPdf.dataUrl}#toolbar=0&navpanes=0&scrollbar=1`}
                  className="w-full h-full rounded-xl bg-white border-0 shadow-2xl"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // STAGE 1: LIVE MEET GATEWAY PAGE (STRICTLY BACKEND-DRIVEN)
  // =========================================================================
  return (
    <div className="bg-gradient-to-b from-[#F4FAF6] via-white to-[#EEF7F1] min-h-screen rounded-3xl overflow-hidden border border-emerald-100 shadow-lg">
      {/* Top Institutional Credentials Strip */}
      <div className="bg-white border-b border-emerald-100">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src={org.logoSrc} alt={org.orgName} className="w-12 h-12 object-contain" onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }} />
            <div>
              <h1 className="text-lg sm:text-2xl font-black text-[#087A35] leading-tight">
                {org.orgName.toUpperCase()}
              </h1>
              <p className="text-[11px] font-bold text-[#0B2545]">{org.tagline}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="inline-block px-3.5 py-1 rounded-full bg-[#087A35] text-white text-[11px] font-extrabold">
                A Registered Non-Profit Organization
              </span>
              <p className="text-[11px] font-bold text-[#0B2545] mt-1">
                Reg. No.: {org.registrationNumber || 'Registered NGO'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 px-3 py-2 text-xs font-extrabold text-[#0B2545] transition"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#087A35]" /> Website
            </button>
          </div>
        </div>
      </div>

      {/* Meetings Fetch Error Banner */}
      {meetingsError && (
        <div className="max-w-7xl mx-auto px-4 pt-3">
          <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-rose-800 font-bold">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" /> {meetingsError}
            </span>
            <button
              type="button"
              onClick={() => void fetchPublicMeetings()}
              className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-rose-700"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Host-Ended / System Notice Banner */}
      {gatewayNotice && (
        <div className="max-w-7xl mx-auto px-4 pt-3">
          <div className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-amber-950 font-bold">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" /> {gatewayNotice}
            </span>
            <button type="button" onClick={() => setGatewayNotice('')} aria-label="Dismiss">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Invited Room Deep-Link Banner */}
      {invitedRoomCode && (
        <div className="max-w-7xl mx-auto px-4 pt-3">
          <div className="rounded-2xl bg-emerald-50 border border-emerald-300 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#0B2545] font-bold">
              <CheckCircle2 className="w-4 h-4 text-[#087A35] shrink-0" />
              <span>
                Invited Room Code: <span className="font-mono font-black text-[#087A35]">{invitedRoomCode}</span>. Join is allowed once the organization host starts this session.
              </span>
            </div>
            <button
              type="button"
              onClick={handleFocusParticipantJoin}
              className="px-3 py-1 rounded-lg bg-[#087A35] text-white font-extrabold"
            >
              Enter Details
            </button>
          </div>
        </div>
      )}

      {/* Live Meeting Notice Ticker Bar (Strictly Real Meetings) */}
      <div className="max-w-7xl mx-auto px-4 pt-3">
        <div className="bg-white rounded-full border border-amber-300 shadow-sm px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#5B21B6] to-[#7C3AED] text-white text-xs font-extrabold shrink-0">
              <Volume2 className="w-3.5 h-3.5" /> Live Meet Status
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              {tickerItems.map((item, idx) => (
                <div
                  key={`${item.title}-${idx}`}
                  className={`flex items-center gap-1.5 ${idx === tickerIndex % tickerItems.length ? 'opacity-100' : 'hidden md:flex opacity-85'}`}
                >
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${item.badgeClass}`}>
                    {item.badge}
                  </span>
                  <span className="font-extrabold text-[#0B2545]">{item.title}</span>
                  <span className="text-[11px] text-slate-600 hidden xl:inline">({item.meta})</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void fetchPublicMeetings()}
              className="w-7 h-7 rounded-full border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700"
              aria-label="Refresh meetings"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${meetingsLoading ? 'animate-spin' : ''}`} />
            </button>
            {tickerItems.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setTickerIndex((i) => (i - 1 + tickerItems.length) % tickerItems.length)}
                  className="w-7 h-7 rounded-full border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700"
                  aria-label="Previous notice"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setTickerPaused((v) => !v)}
                  className="w-7 h-7 rounded-full border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700"
                  aria-label={tickerPaused ? 'Resume ticker' : 'Pause ticker'}
                >
                  {tickerPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setTickerIndex((i) => (i + 1) % tickerItems.length)}
                  className="w-7 h-7 rounded-full border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700"
                  aria-label="Next notice"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main 3-Column Gateway Layout */}
      <div className="max-w-7xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT CARD: Organization Host Login (Real Institute Credentials) */}
        <div className="lg:col-span-4 bg-gradient-to-b from-[#EAF4FF] via-white to-white rounded-3xl border-2 border-sky-200 shadow-lg p-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-16 h-16 bg-gradient-to-bl from-orange-500 to-transparent opacity-80 rounded-bl-full" />
          <div className="flex items-start gap-3 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-[#0B2545] text-white flex items-center justify-center shrink-0 shadow">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black text-[#0B2545] leading-tight">Organization Host Login</h2>
              <p className="text-xs font-semibold text-slate-600 mt-1">
                Sign in with your Organisation / NGO Admin credentials to create, start, or end Live Meets.
              </p>
            </div>
          </div>

          <form onSubmit={handleOrgLogin} className="space-y-4">
            {orgLoginError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700">
                {orgLoginError}
              </div>
            )}
            {orgHelpNote && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-800">
                {orgHelpNote}
              </div>
            )}

            <div>
              <label className="sr-only">Organization Login ID / Registration No. / Email</label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orgLoginId}
                  onChange={(e) => setOrgLoginId(e.target.value)}
                  placeholder="Organisation Login ID / Reg. No. / Email"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-3 text-sm font-medium text-[#0B2545] focus:outline-none focus:border-[#087A35] focus:ring-2 focus:ring-emerald-100"
                />
              </div>
            </div>

            <div>
              <label className="sr-only">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showOrgPassword ? 'text' : 'password'}
                  value={orgPassword}
                  onChange={(e) => setOrgPassword(e.target.value)}
                  placeholder="Organisation Dashboard Password"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-10 py-3 text-sm font-medium text-[#0B2545] focus:outline-none focus:border-[#087A35] focus:ring-2 focus:ring-emerald-100"
                />
                <button
                  type="button"
                  onClick={() => setShowOrgPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                  aria-label="Toggle password visibility"
                >
                  {showOrgPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberOrg}
                  onChange={(e) => setRememberOrg(e.target.checked)}
                  className="rounded border-slate-300 text-[#087A35]"
                />
                Remember Me
              </label>
              <button
                type="button"
                onClick={() =>
                  setOrgHelpNote(
                    'Use your real ELTNOY Organisation / NGO Admin Login ID (or registered email) and password. You can also manage Live Meets from your Organisation Dashboard → NGO → Live Meet.',
                  )
                }
                className="font-bold text-blue-700 hover:underline"
              >
                Need Help?
              </button>
            </div>

            <button
              type="submit"
              disabled={orgLoggingIn}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#087A35] to-[#15803D] hover:brightness-105 disabled:opacity-60 text-white py-3 text-sm font-black shadow-md transition"
            >
              <LogIn className="w-4 h-4" /> {orgLoggingIn ? 'Verifying Host...' : 'Login as Organization Host'}
            </button>
          </form>
        </div>

        {/* CENTER COLUMN: NGO Branding + Live Status Board */}
        <div className="lg:col-span-4 flex flex-col items-center text-center pt-2 space-y-4">
          <img src={org.logoSrc} alt={org.orgName} className="w-20 h-20 object-contain" onError={(e) => { if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) e.currentTarget.src = '/assets/grow-india-logo.svg'; }} />
          <div>
            <h2 className="text-2xl sm:text-3xl font-black text-[#0B2545] tracking-tight">
              {org.orgName.toUpperCase()}
            </h2>
            <p className="text-xs font-bold text-[#087A35] mt-1">{org.tagline}</p>
          </div>

          {/* Real Active & Scheduled Sessions Panel */}
          <div className="w-full rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm text-left space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wide text-[#0B2545] flex items-center gap-1.5">
                <Radio className={`w-4 h-4 ${liveMeetings.length > 0 ? 'text-red-600 animate-pulse' : 'text-slate-400'}`} />
                Live &amp; Upcoming Sessions
              </h3>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                liveMeetings.length > 0 ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'
              }`}>
                {liveMeetings.length} LIVE
              </span>
            </div>

            {meetingsLoading ? (
              <p className="text-xs text-slate-500 py-3 text-center">Checking active meetings…</p>
            ) : liveMeetings.length === 0 && scheduledMeetings.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-4 text-center space-y-1.5">
                <VideoOff className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-xs font-extrabold text-slate-700">No Live Meet Active Right Now</p>
                <p className="text-[11px] text-slate-500">
                  Participants can only join after {org.orgName} creates and starts a Live Meet from the Institute Dashboard or Host Login.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                {liveMeetings.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedRoomCode(m.roomCode);
                      setParticipantLoginError('');
                      handleFocusParticipantJoin();
                    }}
                    className={`w-full text-left rounded-xl border p-3 transition ${
                      selectedRoomCode.toUpperCase() === m.roomCode.toUpperCase()
                        ? 'border-red-500 bg-red-50/60 ring-2 ring-red-200'
                        : 'border-red-200 bg-red-50/30 hover:bg-red-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-black">● LIVE NOW</span>
                      <span className="font-mono text-[11px] font-extrabold text-[#087A35]">{m.roomCode}</span>
                    </div>
                    <p className="text-xs font-black text-[#0B2545] mt-1">{m.title}</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Host: {m.hostName || org.orgName} • {m.attendeeCount} joined
                      {m.requiresPasscode ? ' • Passcode Required' : ''}
                    </p>
                  </button>
                ))}
                {scheduledMeetings.map((m) => (
                  <div key={m.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-black">SCHEDULED</span>
                      <span className="font-mono text-[11px] font-bold text-slate-600">{m.roomCode}</span>
                    </div>
                    <p className="text-xs font-black text-[#0B2545] mt-1">{m.title}</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {formatDateTime(m.scheduledAt)} • Waiting for host to Go Live
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 5 Feature Circles */}
          <div className="grid grid-cols-5 gap-2 w-full">
            {[
              { label: 'Membership', icon: Users, bg: 'bg-emerald-100 text-emerald-700', page: 'member-portal' as NgoPageId },
              { label: 'Live Meets', icon: Calendar, bg: 'bg-green-100 text-green-700', page: 'live-meet' as NgoPageId },
              { label: 'Certificates', icon: Award, bg: 'bg-blue-100 text-blue-700', page: 'member-portal' as NgoPageId },
              { label: 'Programs', icon: HeartHandshake, bg: 'bg-orange-100 text-orange-600', page: 'projects' as NgoPageId },
              { label: 'Resources', icon: BookOpen, bg: 'bg-sky-100 text-sky-700', page: 'downloads' as NgoPageId },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <button
                  key={feat.label}
                  type="button"
                  onClick={() => (feat.page === 'live-meet' ? handleFocusParticipantJoin() : onNavigate(feat.page))}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <span className={`w-11 h-11 rounded-full ${feat.bg} flex items-center justify-center shadow-xs group-hover:scale-105 transition`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="text-[10px] font-extrabold text-[#0B2545] leading-tight">
                    {feat.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT CARD: Participant Join (Strictly Gated by Active Live Meet) */}
        <div
          ref={participantCardRef}
          className={`lg:col-span-4 bg-white rounded-3xl border-2 border-[#087A35] shadow-lg overflow-hidden transition ${
            highlightParticipantCard ? 'ring-4 ring-emerald-400/70 scale-[1.01]' : ''
          }`}
        >
          <div className="bg-gradient-to-r from-[#064E23] via-[#087A35] to-[#0B662E] text-white px-5 py-4 flex items-center gap-3">
            <Users className="w-8 h-8 shrink-0 text-emerald-200" />
            <h2 className="text-sm sm:text-base font-black leading-snug">
              Member / Volunteer / Employee / Trainee / Interviewer / Candidate Join
            </h2>
          </div>

          <form onSubmit={handleParticipantLogin} className="p-5 space-y-3">
            {liveMeetings.length === 0 && !invitedRoomCode && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs font-bold text-amber-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  No Live Meet is currently LIVE. You can only join once the organization creates and starts a Live Meet.
                </span>
              </div>
            )}

            {participantLoginError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700">
                {participantLoginError}
              </div>
            )}
            {participantHelpNote && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-900">
                {participantHelpNote}
              </div>
            )}

            {/* Active Meeting Selector / Room Code */}
            <div>
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                Live Room Code *
              </label>
              {liveMeetings.length > 0 ? (
                <select
                  value={selectedRoomCode}
                  onChange={(e) => {
                    setSelectedRoomCode(e.target.value);
                    setParticipantLoginError('');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-[#0B2545] focus:outline-none focus:border-[#087A35]"
                >
                  {liveMeetings.map((m) => (
                    <option key={m.id} value={m.roomCode}>
                      ● LIVE: {m.title} ({m.roomCode})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="relative">
                  <Code2 className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={selectedRoomCode}
                    onChange={(e) => setSelectedRoomCode(e.target.value.toUpperCase())}
                    placeholder="Enter Room Code shared by host (e.g., MEET-2026-XXXXXX)"
                    className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-xs font-mono font-bold text-[#0B2545] uppercase focus:outline-none focus:border-[#087A35]"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              {LIVE_MEET_ROLES.map((role) => {
                const active = selectedRole === role.id;
                const roleAllowed =
                  !selectedMeetingObj || selectedMeetingObj.allowedRoles.includes(role.dbRole);
                return (
                  <label
                    key={role.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border cursor-pointer transition ${
                      role.rowBg
                    } ${active ? `ring-2 ${role.activeRing}` : 'hover:brightness-95'} ${
                      !roleAllowed ? 'opacity-50' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="liveMeetRole"
                        checked={active}
                        onChange={() => {
                          setSelectedRole(role.id);
                          setParticipantLoginError('');
                        }}
                        className="w-4 h-4 accent-[#087A35]"
                      />
                      <UserCheck className={`w-4 h-4 shrink-0 ${role.iconColor}`} />
                      <span className="text-xs font-extrabold text-[#0B2545]">{role.label}</span>
                    </span>
                    {!roleAllowed && (
                      <span className="text-[10px] font-bold text-rose-700">Not allowed</span>
                    )}
                  </label>
                );
              })}
            </div>

            <div className="relative">
              <IdCard className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={participantInputRef}
                type="text"
                value={participantIdInput}
                onChange={(e) => setParticipantIdInput(e.target.value)}
                placeholder={activeRoleConfig.placeholder}
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-semibold text-[#0B2545] focus:outline-none focus:border-[#087A35] focus:ring-2 focus:ring-emerald-100"
              />
            </div>

            <div className="relative">
              <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={participantNameInput}
                onChange={(e) => setParticipantNameInput(e.target.value)}
                placeholder="Your Full Name (auto-filled for verified IDs)"
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-xs font-semibold text-[#0B2545] focus:outline-none focus:border-[#087A35]"
              />
            </div>

            {(selectedMeetingObj?.requiresPasscode || !selectedMeetingObj) && (
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={participantPasscodeInput}
                  onChange={(e) => setParticipantPasscodeInput(e.target.value)}
                  placeholder={selectedMeetingObj?.requiresPasscode ? 'Meeting Passcode * (Required)' : 'Meeting Passcode (if set by host)'}
                  className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-xs font-semibold text-[#0B2545] focus:outline-none focus:border-[#087A35]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={verifyingParticipant || (liveMeetings.length === 0 && !selectedRoomCode.trim())}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#087A35] to-[#15803D] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed text-white py-3 text-sm font-black shadow-md transition"
            >
              <LogIn className="w-4 h-4" />
              {verifyingParticipant
                ? 'Verifying Live Meet...'
                : liveMeetings.length === 0 && !selectedRoomCode.trim()
                  ? 'Waiting for Host to Start Live Meet'
                  : 'Join Live Meet'}
            </button>

            <div className="text-right text-xs pt-0.5">
              <button
                type="button"
                onClick={() =>
                  setParticipantHelpNote(
                    'Ask the organization host for the active Room Code (and Passcode, if set). Members can find their Membership No. on their Certificate or Member ID Card.',
                  )
                }
                className="font-bold text-blue-700 hover:underline"
              >
                How to join?
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Bottom Quick Links Strip */}
      <div className="bg-white border-t-4 border-emerald-600 mt-4">
        <div className="max-w-7xl mx-auto px-4 py-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Upcoming Events', icon: Trophy, color: 'text-orange-500', page: 'notices' as NgoPageId },
            { label: 'Program Calendar', icon: Calendar, color: 'text-emerald-600', page: 'projects' as NgoPageId },
            { label: 'Join Live Meet', icon: Play, color: 'text-red-600', page: 'live-meet' as NgoPageId },
            { label: 'Notices & Updates', icon: Bell, color: 'text-amber-500', page: 'notices' as NgoPageId },
            { label: 'Downloads', icon: FileText, color: 'text-green-600', page: 'downloads' as NgoPageId },
            { label: 'Help & Support', icon: HelpCircle, color: 'text-emerald-700', page: 'contact' as NgoPageId },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => (item.page === 'live-meet' ? handleFocusParticipantJoin() : onNavigate(item.page))}
                className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl hover:bg-emerald-50 transition text-xs font-extrabold text-[#0B2545]"
              >
                <Icon className={`w-4 h-4 ${item.color} shrink-0`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

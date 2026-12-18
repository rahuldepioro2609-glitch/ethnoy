import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Hand,
  Headphones,
  HelpCircle,
  IdCard,
  Info,
  KeyRound,
  LayoutGrid,
  Link2,
  ListChecks,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  Pause,
  PenTool,
  Phone,
  Pin,
  PinOff,
  Play,
  PlusCircle,
  Printer,
  Radio,
  RefreshCw,
  Search,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  Signal,
  Sparkles,
  Square,
  Star,
  SwitchCamera,
  Ticket,
  Trash2,
  Unlock,
  User,
  UserCheck,
  Users,
  UserX,
  Video,
  VideoOff,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { type LiveMeetRemotePeer, useLiveMeetRoom } from '../utils/liveMeetRtc';
import { LiveMeetWhiteboard } from './LiveMeetWhiteboard';
import { LiveMeetGreenRoomModal } from './LiveMeetGreenRoomModal';

export type EltnoyLiveMeetRoleId = 'employee' | 'trainee' | 'demo';

interface DemoTicketItem {
  id: string;
  ticketNumber: string;
  fullName: string;
  mobileLoginId: string;
  demoPin: string;
  email: string;
  orgType: string;
  orgName: string;
  state: string;
  district: string;
  expectedUsers: string;
  slotDate: string;
  slotLabel: string;
  slotStartAt: string;
  slotEndAt: string;
  meetRoomCode: string;
  demoStatus: string;
  rawDemoStatus: string;
  dealStatus: string;
  dealAmountInr: number | null;
  dealPlanName: string | null;
  dealCloseReason: string | null;
  dealClosedAt: string | null;
  nextFollowupAt: string | null;
  nextFollowupNote: string | null;
  ratingStars: number | null;
  ratingFeedback: string | null;
  ratedAt: string | null;
  brochureSentAt: string | null;
  priceListSentAt: string | null;
  completionMailSentAt: string | null;
  followupCount: number;
  createdAt: string;
  updatedAt: string;
}

interface EltnoyRoleConfig {
  id: EltnoyLiveMeetRoleId;
  label: string;
  shortRole: string;
  portalLabel: string;
  placeholder: string;
  sampleId: string;
  meetingTitle: string;
  meetingType: string;
  meetingPurpose: string;
  rowBg: string;
  activeRing: string;
  iconColor: string;
}

const ELTNOY_MEET_ROLES: readonly EltnoyRoleConfig[] = [
  {
    id: 'employee',
    label: 'Eltnoy Employees',
    shortRole: 'Eltnoy Employee',
    portalLabel: 'Employee Portal',
    placeholder: 'Enter Your Employee ID',
    sampleId: 'ELT-EMP0104',
    meetingTitle: 'ELTNOY Technology — Team Standup & Engineering Sync',
    meetingType: 'Internal Team Meeting',
    meetingPurpose: 'Sprint Review, Client Delivery & Platform Operations',
    rowBg: 'bg-blue-50/90 border-blue-200',
    activeRing: 'ring-blue-600 bg-blue-100/80',
    iconColor: 'text-[#13429A]',
  },
  {
    id: 'trainee',
    label: 'Trainee',
    shortRole: 'Trainee',
    portalLabel: 'Trainee Portal',
    placeholder: 'Enter Your Trainee ID',
    sampleId: 'ELT-TRN0218',
    meetingTitle: 'ELTNOY Training & Mentorship Live Session',
    meetingType: 'Trainee Orientation',
    meetingPurpose: 'ERP Onboarding, Technical Training & Evaluation',
    rowBg: 'bg-indigo-50/90 border-indigo-200',
    activeRing: 'ring-indigo-600 bg-indigo-100/80',
    iconColor: 'text-indigo-700',
  },
  {
    id: 'demo',
    label: 'Demo Account',
    shortRole: 'Demo Client',
    portalLabel: 'Demo Account Portal',
    placeholder: 'Enter 10-digit Registered Mobile Number',
    sampleId: '9876543210',
    meetingTitle: 'ELTNOY ERP — Live Product Demo & Q&A',
    meetingType: 'Time-Slotted Product Demo',
    meetingPurpose: 'Interactive Walkthrough of NGO ERP, School ERP, Academy & Live Meet',
    rowBg: 'bg-emerald-50/90 border-emerald-200',
    activeRing: 'ring-emerald-600 bg-emerald-100/80',
    iconColor: 'text-emerald-700',
  },
];

const ELTNOY_NOTICE_ITEMS = [
  {
    badge: 'LIVE NOW',
    badgeClass: 'bg-red-600 text-white',
    title: 'Ongoing Live Meet : ELTNOY ERP Live Product Demo',
    meta: 'Time-Slotted Demo Accounts Active',
  },
  {
    badge: 'Upcoming Live Meet',
    badgeClass: 'bg-[#13429A] text-white',
    title: 'Employee & Engineering Weekly Sync',
    meta: 'Today | 05:00 PM IST',
  },
  {
    badge: 'Trainee Session',
    badgeClass: 'bg-emerald-700 text-white',
    title: 'New Trainee Onboarding & Live Orientation',
    meta: 'Tomorrow | 11:00 AM IST',
  },
];

interface EltnoyLiveMeetPortalProps {
  onHome: () => void;
  onEnquiry: () => void;
}

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function defaultNextFollowupInput(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T11:00`;
}

const QUICK_REACTIONS = ['👍', '👏', '❤️', '🎉'] as const;

interface AttendanceLogEntry {
  peerId: string;
  name: string;
  roleLabel: string;
  joinedAt: string;
  leftAt: string | null;
  status: 'In Room' | 'Left';
}

interface SessionRecordingItem {
  id: string;
  title: string;
  roomCode: string;
  createdAt: string;
  durationSeconds: number;
  url: string;
  sizeKb: number;
}

function playMeetTone(freq = 660, durationMs = 110): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000 + 0.02);
    window.setTimeout(() => { void ctx.close().catch(() => {}); }, durationMs + 80);
  } catch {
    // ignore if browser audio context is blocked
  }
}

function renderChatText(text: string): React.ReactNode {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, idx) => {
    if (/^https?:\/\/[^\s]+$/.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#13429A] underline hover:text-blue-800 break-all font-semibold"
        >
          {part}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const RemoteVideoTile: React.FC<{
  peer: LiveMeetRemotePeer;
  compact?: boolean;
  highlight?: boolean;
  pinned?: boolean;
  onTogglePin?: () => void;
}> = ({ peer, compact = false, highlight = false, pinned = false, onTogglePin }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (peer.stream) {
      if (el.srcObject !== peer.stream) {
        el.srcObject = peer.stream;
      }
      el.play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => setAutoplayBlocked(true));
    } else {
      el.srcObject = null;
      setAutoplayBlocked(false);
    }
  }, [peer.stream]);

  const hasLiveVideo = Boolean(
    peer.stream
    && peer.stream.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted)
    && (peer.camOn || peer.screenSharing),
  );

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      void document.exitFullscreen().catch(() => {});
    } else if (typeof el.requestFullscreen === 'function') {
      void el.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative rounded-xl overflow-hidden bg-gradient-to-br from-[#122D63] to-[#0A1A3A] flex flex-col items-center justify-center text-center text-white ${
        highlight ? 'border-2 border-emerald-400/80 min-h-[250px]' : compact ? 'border border-white/20 min-h-[116px]' : 'border-2 border-white/20 min-h-[250px]'
      }`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className={`w-full h-full ${
          peer.screenSharing ? 'object-contain bg-black' : 'object-cover'
        } ${hasLiveVideo ? 'block' : 'opacity-0 pointer-events-none absolute inset-0'}`}
      />

      {hasLiveVideo && (
        <button
          type="button"
          onClick={toggleFullscreen}
          title="Toggle Fullscreen"
          aria-label="Toggle Fullscreen"
          className="absolute top-2.5 left-2.5 z-10 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white transition"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      )}

      {!hasLiveVideo && (
        <div className={compact ? 'p-3' : 'p-6'}>
          <div
            className={`mx-auto grid place-items-center rounded-full bg-gradient-to-br from-[#1D63D8] to-[#0B2A6B] border-2 border-sky-300/60 font-black text-white shadow-lg ${
              compact ? 'h-10 w-10 text-sm' : 'h-20 w-20 text-2xl'
            }`}
          >
            {(peer.name || 'U').slice(0, 2).toUpperCase()}
          </div>
          <p className={`${compact ? 'mt-1.5 text-xs' : 'mt-3 text-base'} font-black text-white leading-tight`}>
            {peer.name}
          </p>
          <p className={`${compact ? 'text-[10px]' : 'text-xs'} text-sky-200 mt-0.5`}>
            {peer.roleLabel || (peer.role === 'host' ? 'ELTNOY Host' : 'Participant')}
          </p>
          <p className="text-[10px] text-emerald-300 font-semibold mt-1">
            {peer.connectionState === 'connected'
              ? peer.micOn
                ? 'Audio Live · Camera Off'
                : 'Connected · Camera Off'
              : 'Connecting live stream...'}
          </p>
        </div>
      )}

      {peer.screenSharing && (
        <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center gap-1 shadow">
          <MonitorUp className="w-3 h-3" /> Screen
        </span>
      )}
      {peer.handRaised && !peer.screenSharing && (
        <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-amber-400 text-[#0B224B] text-[10px] font-black flex items-center gap-1 shadow">
          <Hand className="w-3 h-3" /> Hand
        </span>
      )}

      {autoplayBlocked && peer.stream && (
        <button
          type="button"
          onClick={() => {
            const el = videoRef.current;
            if (el) {
              el.play()
                .then(() => setAutoplayBlocked(false))
                .catch(() => {});
            }
          }}
          className="absolute inset-0 z-10 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#071630] px-4 py-2 text-xs font-black shadow-lg">
            <Volume2 className="w-4 h-4" /> Tap to Enable Audio &amp; Video
          </span>
        </button>
      )}

      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
        <div className="bg-black/70 backdrop-blur-xs text-white px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 min-w-0 truncate">
          <span className={`w-4 h-4 rounded-full shrink-0 ${peer.micOn ? 'bg-emerald-500' : 'bg-red-600'} flex items-center justify-center`}>
            {peer.micOn ? <Mic className="w-2.5 h-2.5 text-white" /> : <MicOff className="w-2.5 h-2.5 text-white" />}
          </span>
          <span className="truncate">
            {peer.name} {peer.role === 'host' ? '(Host)' : ''}
          </span>
        </div>
        {onTogglePin && (
          <button
            type="button"
            onClick={onTogglePin}
            title={pinned ? 'Unpin speaker' : 'Pin speaker to spotlight'}
            aria-label={pinned ? 'Unpin speaker' : 'Pin speaker to spotlight'}
            className={`shrink-0 p-1.5 rounded-full transition shadow ${
              pinned ? 'bg-amber-400 text-[#0B224B]' : 'bg-black/65 hover:bg-black/85 text-white'
            }`}
          >
            {pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
          </button>
        )}
      </div>
    </div>
  );
};

export const EltnoyLiveMeetPortal: React.FC<EltnoyLiveMeetPortalProps> = ({ onHome, onEnquiry }) => {
  const [view, setView] = useState<'gateway' | 'org-room' | 'participant-room'>('gateway');

  // Ticker state
  const [tickerPaused, setTickerPaused] = useState(false);
  const [tickerIndex, setTickerIndex] = useState(0);

  // Left Card: Organization / Host Login
  const [orgLoginId, setOrgLoginId] = useState('');
  const [orgPassword, setOrgPassword] = useState('');
  const [showOrgPassword, setShowOrgPassword] = useState(false);
  const [rememberOrg, setRememberOrg] = useState(true);
  const [orgLoginError, setOrgLoginError] = useState('');
  const [orgHelpNote, setOrgHelpNote] = useState('');

  // Right Card: Eltnoy Employees / Trainee / Demo Account Login
  const [selectedRole, setSelectedRole] = useState<EltnoyLiveMeetRoleId>('employee');
  const [participantIdInput, setParticipantIdInput] = useState('');
  const [demoPinInput, setDemoPinInput] = useState('');
  const [demoLoginBusy, setDemoLoginBusy] = useState(false);
  const [participantLoginError, setParticipantLoginError] = useState('');
  const [participantHelpNote, setParticipantHelpNote] = useState('');

  // Active sessions
  const [orgSessionUser, setOrgSessionUser] = useState({
    name: 'ELTNOY Host Admin',
    designation: 'Meeting Host · ELTNOY Technology',
    orgId: 'ELTNOY-HOST',
  });
  const [participantSession, setParticipantSession] = useState<{
    role: EltnoyRoleConfig;
    id: string;
    name: string;
    ticketNumber?: string;
  }>({
    role: ELTNOY_MEET_ROLES[0],
    id: 'ELT-EMP0104',
    name: 'Eltnoy Employee',
  });
  const [activeDemoSession, setActiveDemoSession] = useState<DemoTicketItem | null>(null);

  // Host Room state
  const [orgSidebarTab, setOrgSidebarTab] = useState<'live' | 'schedule' | 'meetings' | 'recordings' | 'attendance' | 'reports'>('live');
  const [orgParticipantFilter, setOrgParticipantFilter] = useState<'all' | 'speakers' | 'host'>('all');
  const [orgParticipantSearch, setOrgParticipantSearch] = useState('');
  const [orgShowRightPanel, setOrgShowRightPanel] = useState(true);
  const [orgRightPanelTab, setOrgRightPanelTab] = useState<'demo-crm' | 'participants'>('demo-crm');
  const [orgLiveStreamOn, setOrgLiveStreamOn] = useState(false);
  const [orgMeetingCode, setOrgMeetingCode] = useState('ELT-MEET-2026');
  const [orgJoinCodeModal, setOrgJoinCodeModal] = useState(false);
  const [orgJoinCodeInput, setOrgJoinCodeInput] = useState('');
  const [orgActionBanner, setOrgActionBanner] = useState('');
  const [orgScheduledMeetings, setOrgScheduledMeetings] = useState<
    Array<{ id: string; title: string; date: string; time: string; code: string; status: string; hostName?: string }>
  >([]);
  const [schedulesLoading, setSchedulesLoading] = useState(false);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [newSchedTitle, setNewSchedTitle] = useState('');
  const [newSchedDate, setNewSchedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newSchedTime, setNewSchedTime] = useState('11:00');

  // Host Demo CRM & Docs state
  const [hostDemoTickets, setHostDemoTickets] = useState<DemoTicketItem[]>([]);
  const [hostDemoSearch, setHostDemoSearch] = useState('');
  const [hostDemoLoading, setHostDemoLoading] = useState(false);
  const [selectedTicketNumber, setSelectedTicketNumber] = useState<string>('');
  const [hostCrmFeedback, setHostCrmFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [hostActionBusy, setHostActionBusy] = useState<string | null>(null);
  const [followupAtInput, setFollowupAtInput] = useState<string>(() => defaultNextFollowupInput());
  const [followupChannel, setFollowupChannel] = useState<'Call' | 'WhatsApp' | 'Email' | 'Live Meet' | 'Visit'>('Call');
  const [followupNote, setFollowupNote] = useState('');

  // Shared interactive controls
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [handRaised, setHandRaised] = useState(false);
  const [participantChatOpen, setParticipantChatOpen] = useState(false);
  const [participantSidebarOpen, setParticipantSidebarOpen] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(1720);

  // Chat messages, room sharing, notifications, attendance & recording state
  const [chatInput, setChatInput] = useState('');
  const [participantRoomCode, setParticipantRoomCode] = useState('ELT-MEET-2026');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [attendanceLog, setAttendanceLog] = useState<AttendanceLogEntry[]>([]);
  const [peakParticipants, setPeakParticipants] = useState(1);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [sessionRecordings, setSessionRecordings] = useState<SessionRecordingItem[]>([]);
  const [localStreamState, setLocalStreamState] = useState<MediaStream | null>(null);
  const [screenStreamState, setScreenStreamState] = useState<MediaStream | null>(null);
  const [pinnedPeerId, setPinnedPeerId] = useState<string | null>(null);
  const [participantNotice, setParticipantNotice] = useState('');
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState('');
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState('');
  const [cameraFacingMode, setCameraFacingMode] = useState<'user' | 'environment'>('user');
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const [lowDataMode, setLowDataMode] = useState(false);
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [greenRoomOpen, setGreenRoomOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('ERP, LMS, Website, All Modules');
  const [pollBusy, setPollBusy] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const urlRoomSpecifiedRef = useRef(false);
  const prevChatCountRef = useRef(0);
  const prevPeerIdsRef = useRef<Set<string>>(new Set());
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingStartedAtRef = useRef<number>(0);
  const recordingsCleanupRef = useRef<SessionRecordingItem[]>([]);
  recordingsCleanupRef.current = sessionRecordings;

  const activeRoleConfig = useMemo(
    () => ELTNOY_MEET_ROLES.find((r) => r.id === selectedRole) ?? ELTNOY_MEET_ROLES[0],
    [selectedRole],
  );

  const selectedHostTicket = useMemo(
    () => hostDemoTickets.find((t) => t.ticketNumber === selectedTicketNumber) ?? hostDemoTickets[0] ?? null,
    [hostDemoTickets, selectedTicketNumber],
  );

  const activeRoomCode = useMemo(() => {
    if (view === 'org-room') {
      return (orgMeetingCode || 'ELT-MEET-2026').trim().toUpperCase();
    }
    if (view === 'participant-room') {
      return (activeDemoSession?.meetRoomCode || participantRoomCode || 'ELT-MEET-2026').trim().toUpperCase();
    }
    return '';
  }, [view, orgMeetingCode, activeDemoSession, participantRoomCode]);

  const {
    peerId: myPeerId,
    remotePeers,
    chatMessages: liveChatMessages,
    roomConnected,
    roomLocked,
    waitingRoomEnabled,
    waitingPeers,
    waitingForHost,
    polls,
    whiteboardStrokes,
    networkQuality,
    networkRttMs,
    hasTurn,
    sendRoomChat,
    moderateRoom,
    sendPollAction,
    sendWhiteboardAction,
  } = useLiveMeetRoom({
    enabled: view !== 'gateway' && activeRoomCode.length > 0,
    roomCode: activeRoomCode,
    name: view === 'org-room' ? orgSessionUser.name : participantSession.name,
    role: view === 'org-room' ? 'host' : 'participant',
    roleLabel: view === 'org-room' ? orgSessionUser.designation : participantSession.role.shortRole,
    localStream: localStreamState,
    screenStream: screenStreamState,
    micOn,
    camOn,
    screenSharing,
    handRaised,
    lowDataMode,
    onHostMute: (fromName) => {
      setMicOn(false);
      setParticipantNotice(`Host (${fromName}) ne aapka microphone mute kar diya hai.`);
    },
    onHostKick: (fromName) => {
      setMicOn(false);
      setCamOn(false);
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      setScreenStreamState(null);
      setScreenSharing(false);
      setActiveDemoSession(null);
      setParticipantNotice(`Host (${fromName}) ne aapko is meeting se remove kar diya hai.`);
      setView('gateway');
    },
    onRoomLocked: (message) => {
      setParticipantNotice(message || 'Yeh meeting room host dwara lock kar diya gaya hai.');
    },
    onWaitingRejected: (message) => {
      setMicOn(false);
      setCamOn(false);
      setActiveDemoSession(null);
      setParticipantNotice(message || 'Host ne aapki join request decline kar di hai.');
      setView('gateway');
    },
  });

  const chatMessages = useMemo(() => {
    if (liveChatMessages.length > 0) return liveChatMessages;
    return [
      {
        id: 'welcome-sys',
        sender: 'ELTNOY Live Meet',
        time: 'LIVE',
        text: `Connected to room ${activeRoomCode || 'ELT-MEET'}. Messages sent here are synced live with everyone in the room.`,
      },
    ];
  }, [liveChatMessages, activeRoomCode]);

  // Auto-launch Host Console (?hostMode=1&ticket=...&room=...) or prefill Demo Account / Room login
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const hostMode = params.get('hostMode')?.trim() ?? '';
      const room = params.get('room')?.trim() ?? '';
      const demoMobile = params.get('demoMobile')?.trim() ?? '';
      const ticket = params.get('ticket')?.trim() ?? '';
      const pin = params.get('pin')?.trim() ?? '';
      if (hostMode === '1' || hostMode === 'true') {
        if (room) {
          urlRoomSpecifiedRef.current = true;
          setOrgMeetingCode(room.toUpperCase());
        }
        if (ticket) setSelectedTicketNumber(ticket);
        setOrgSessionUser({
          name: 'Super Admin Host',
          designation: 'Live Demo Host · ELTNOY Technology',
          orgId: 'SUPER-ADMIN',
        });
        setOrgRightPanelTab('demo-crm');
        setOrgShowRightPanel(true);
        setMicOn(false);
        setCamOn(false);
        setView('org-room');
        if (ticket) {
          setOrgActionBanner(`Joined Live Demo Room ${room || 'ELT-MEET'} for Ticket ${ticket}.`);
        }
        return;
      }
      if (room) {
        setParticipantRoomCode(room.toUpperCase());
        if (!demoMobile && !ticket) {
          setParticipantHelpNote(`Invited to Live Room ${room.toUpperCase()}. Select your role and login to join.`);
        }
      }
      if (demoMobile || ticket) {
        setSelectedRole('demo');
        if (demoMobile) setParticipantIdInput(demoMobile);
        if (pin) setDemoPinInput(pin);
        if (ticket) {
          setParticipantHelpNote(`Demo Ticket ${ticket} pre-filled. Login works strictly during your booked time slot.`);
        }
      }
    } catch {
      // ignore URL parsing errors
    }
  }, []);

  // Track unread chat messages & play subtle tone on new incoming chat
  const isChatVisible = (view === 'org-room' && orgShowRightPanel && orgRightPanelTab === 'participants')
    || (view === 'participant-room' && participantSidebarOpen && participantChatOpen);

  useEffect(() => {
    if (isChatVisible || view === 'gateway') {
      setUnreadChatCount(0);
    }
  }, [isChatVisible, view]);

  useEffect(() => {
    if (view === 'gateway') {
      prevChatCountRef.current = 0;
      return;
    }
    const nextCount = liveChatMessages.length;
    if (nextCount > prevChatCountRef.current) {
      const added = nextCount - prevChatCountRef.current;
      if (!isChatVisible) {
        setUnreadChatCount((c) => c + added);
      }
      playMeetTone(780, 90);
    }
    prevChatCountRef.current = nextCount;
  }, [liveChatMessages.length, isChatVisible, view]);

  // Track live attendance log, peak concurrent count, and play join chime when a new peer enters
  useEffect(() => {
    if (view === 'gateway') {
      prevPeerIdsRef.current = new Set();
      return;
    }
    const nowStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const currentIds = new Set(remotePeers.map((p) => p.peerId));
    let hasNewJoin = false;
    for (const id of currentIds) {
      if (!prevPeerIdsRef.current.has(id)) { hasNewJoin = true; break; }
    }
    if (hasNewJoin) {
      playMeetTone(520, 100);
      window.setTimeout(() => playMeetTone(700, 130), 110);
    }
    prevPeerIdsRef.current = currentIds;
    setPeakParticipants((prev) => Math.max(prev, 1 + remotePeers.length));

    setAttendanceLog((prev) => {
      const map = new Map<string, AttendanceLogEntry>(prev.map((e) => [e.peerId, e]));
      if (view === 'org-room' && !map.has('self-host')) {
        map.set('self-host', {
          peerId: 'self-host',
          name: orgSessionUser.name,
          roleLabel: orgSessionUser.designation,
          joinedAt: nowStr,
          leftAt: null,
          status: 'In Room',
        });
      }
      for (const peer of remotePeers) {
        const existing = map.get(peer.peerId);
        if (!existing) {
          map.set(peer.peerId, {
            peerId: peer.peerId,
            name: peer.name,
            roleLabel: peer.roleLabel || (peer.role === 'host' ? 'Co-Host' : 'Participant'),
            joinedAt: nowStr,
            leftAt: null,
            status: 'In Room',
          });
        } else if (existing.status !== 'In Room') {
          map.set(peer.peerId, { ...existing, status: 'In Room', leftAt: null });
        }
      }
      for (const [id, entry] of map.entries()) {
        if (id !== 'self-host' && !currentIds.has(id) && entry.status === 'In Room') {
          map.set(id, { ...entry, status: 'Left', leftAt: nowStr });
        }
      }
      return Array.from(map.values());
    });
  }, [remotePeers, view, orgSessionUser.name, orgSessionUser.designation]);

  // Recording timer + cleanup object URLs on unmount
  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      for (const rec of recordingsCleanupRef.current) {
        URL.revokeObjectURL(rec.url);
      }
    };
  }, []);

  const loadHostDemoTickets = useCallback(async (query?: string) => {
    setHostDemoLoading(true);
    try {
      const qs = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
      const res = await fetch(`/api/public/demo-trials/live-host/tickets${qs}`, {
        credentials: 'same-origin',
      });
      const data = (await res.json().catch(() => ({}))) as { tickets?: DemoTicketItem[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not load Demo Tickets.');
      }
      const list = Array.isArray(data.tickets) ? data.tickets : [];
      setHostDemoTickets(list);
      let matchedTicket: DemoTicketItem | null = null;
      setSelectedTicketNumber((prev) => {
        if (prev) {
          const found = list.find((t) => t.ticketNumber === prev);
          if (found) {
            matchedTicket = found;
            return prev;
          }
          if (urlRoomSpecifiedRef.current) return prev;
        }
        matchedTicket = list[0] ?? null;
        return list[0]?.ticketNumber ?? '';
      });
      if (!urlRoomSpecifiedRef.current && matchedTicket && (matchedTicket as DemoTicketItem).meetRoomCode) {
        const code = (matchedTicket as DemoTicketItem).meetRoomCode.trim().toUpperCase();
        setOrgMeetingCode((prev) => (prev === 'ELT-MEET-2026' ? code : prev));
      }
    } catch (err) {
      setHostCrmFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load demo tickets.',
      });
    } finally {
      setHostDemoLoading(false);
    }
  }, []);

  useEffect(() => {
    if (view === 'org-room') {
      void loadHostDemoTickets(hostDemoSearch);
    }
  }, [view, loadHostDemoTickets]);

  useEffect(() => {
    if (tickerPaused || view !== 'gateway') return;
    const timer = window.setInterval(() => {
      setTickerIndex((i) => (i + 1) % ELTNOY_NOTICE_ITEMS.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [tickerPaused, view]);

  useEffect(() => {
    if (view === 'gateway') return;
    const slotEndMs = activeDemoSession?.slotEndAt ? Date.parse(activeDemoSession.slotEndAt) : NaN;
    const syncRemaining = () => {
      if (view !== 'participant-room') return;
      if (Number.isFinite(slotEndMs)) {
        setRemainingSeconds(Math.max(0, Math.floor((slotEndMs - Date.now()) / 1000)));
      } else {
        setRemainingSeconds((s) => (s > 0 ? s - 1 : 0));
      }
    };
    const timer = window.setInterval(() => {
      if (view === 'org-room') setElapsedSeconds((s) => s + 1);
      syncRemaining();
    }, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncRemaining();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [view, activeDemoSession?.slotEndAt]);

  // Strict time-slot expiry enforcement for Demo Account inside participant-room
  useEffect(() => {
    if (view === 'participant-room' && activeDemoSession && remainingSeconds <= 0) {
      setCamOn(false);
      setMicOn(false);
      setScreenSharing(false);
      setHandRaised(false);
      setActiveDemoSession(null);
      setSelectedRole('demo');
      setView('gateway');
      setParticipantLoginError(
        `Demo time slot (${activeDemoSession.slotLabel}) has ended. Your Demo Account is now locked and cannot log in again.`,
      );
    }
  }, [view, activeDemoSession, remainingSeconds]);

  const stopScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setScreenStreamState(null);
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setScreenSharing(false);
  }, []);

  const toggleScreenShare = useCallback(async () => {
    if (screenSharing) {
      stopScreenShare();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      setMediaError('Screen sharing is not supported in this browser or requires a secure HTTPS connection.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = stream;
      setScreenStreamState(stream);
      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.onended = () => stopScreenShare();
      }
      setMediaError('');
      setScreenSharing(true);
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        void screenVideoRef.current.play().catch(() => {});
      }
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError') {
        setMediaError('Screen sharing was cancelled or blocked by browser permissions.');
      } else {
        setMediaError(err instanceof Error ? err.message : 'Unable to start screen sharing.');
      }
      stopScreenShare();
    }
  }, [screenSharing, stopScreenShare]);

  useEffect(() => {
    if (view === 'gateway') {
      stopScreenShare();
      return;
    }
    const activeScreen = screenStreamState ?? screenStreamRef.current;
    if (screenSharing && screenVideoRef.current && activeScreen) {
      if (screenVideoRef.current.srcObject !== activeScreen) {
        screenVideoRef.current.srcObject = activeScreen;
      }
      void screenVideoRef.current.play().catch(() => {});
    }
  }, [screenSharing, screenStreamState, view, orgSidebarTab, stopScreenShare]);

  useEffect(() => {
    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const stopCurrentStream = () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      setLocalStreamState(null);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
    };

    if ((!camOn && !micOn) || view === 'gateway') {
      stopCurrentStream();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMediaError('Camera/Microphone access requires a modern browser over HTTPS.');
      setCamOn(false);
      setMicOn(false);
      return;
    }

    const videoConstraint: boolean | MediaTrackConstraints = camOn
      ? selectedVideoDeviceId
        ? { deviceId: { exact: selectedVideoDeviceId } }
        : { facingMode: cameraFacingMode }
      : false;
    const audioConstraint: boolean | MediaTrackConstraints = micOn
      ? selectedAudioDeviceId
        ? { deviceId: { exact: selectedAudioDeviceId } }
        : true
      : false;

    navigator.mediaDevices
      .getUserMedia({ video: videoConstraint, audio: audioConstraint })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const prevStream = localStreamRef.current;
        localStreamRef.current = stream;
        setLocalStreamState(stream);
        setMediaError('');
        if (prevStream && prevStream !== stream) {
          prevStream.getTracks().forEach((t) => t.stop());
        }
        if (navigator.mediaDevices?.enumerateDevices) {
          void navigator.mediaDevices.enumerateDevices().then((devices) => {
            setAudioDevices(devices.filter((d) => d.kind === 'audioinput'));
            setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
          }).catch(() => {});
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const domName = err instanceof DOMException ? err.name : '';
        if (domName === 'OverconstrainedError' && (selectedVideoDeviceId || selectedAudioDeviceId)) {
          setSelectedVideoDeviceId('');
          setSelectedAudioDeviceId('');
          return;
        }
        // If camera failed while mic is also requested, fall back to audio-only instead of killing the mic
        if (camOn && micOn && (domName === 'NotFoundError' || domName === 'DevicesNotFoundError' || domName === 'OverconstrainedError' || domName === 'NotReadableError')) {
          setMediaError('Camera is unavailable on this device — continuing with microphone audio only.');
          setCamOn(false);
          return;
        }
        if (domName === 'NotAllowedError' || domName === 'PermissionDeniedError') {
          setMediaError('Camera or microphone permission was denied. Please allow access in your browser address bar and try again.');
        } else if (domName === 'NotFoundError' || domName === 'DevicesNotFoundError') {
          setMediaError('No working camera or microphone was detected on this device.');
        } else {
          setMediaError(err instanceof Error ? err.message : 'Unable to start camera/microphone.');
        }
        if (camOn) setCamOn(false);
        if (micOn) setMicOn(false);
      });

    return () => {
      cancelled = true;
    };
  }, [camOn, micOn, view, selectedAudioDeviceId, selectedVideoDeviceId, cameraFacingMode]);

  // Enumerate connected microphones & cameras and keep list updated on hot-plug
  useEffect(() => {
    if (view === 'gateway' || typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    const loadDevices = () => {
      void navigator.mediaDevices.enumerateDevices().then((devices) => {
        setAudioDevices(devices.filter((d) => d.kind === 'audioinput'));
        setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
      }).catch(() => {});
    };
    loadDevices();
    navigator.mediaDevices.addEventListener?.('devicechange', loadDevices);
    return () => {
      navigator.mediaDevices.removeEventListener?.('devicechange', loadDevices);
    };
  }, [view]);

  // Clear pinned speaker if that peer leaves the room
  useEffect(() => {
    if (pinnedPeerId && !remotePeers.some((p) => p.peerId === pinnedPeerId)) {
      setPinnedPeerId(null);
    }
  }, [pinnedPeerId, remotePeers]);

  // Load persistent scheduled meetings from PostgreSQL when Host Console opens
  const fetchOrgSchedules = useCallback(async () => {
    setSchedulesLoading(true);
    try {
      const res = await fetch('/api/public/live-meet/schedules');
      if (!res.ok) return;
      const data = (await res.json()) as {
        schedules?: Array<{ id: string; title: string; date: string; time: string; code: string; status: string; hostName?: string }>;
      };
      if (Array.isArray(data.schedules)) {
        setOrgScheduledMeetings(data.schedules);
      }
    } catch {
      // Keep existing list on transient network error
    } finally {
      setSchedulesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (view === 'org-room') {
      void fetchOrgSchedules();
    }
  }, [view, fetchOrgSchedules]);

  // Re-attach local camera stream whenever <video ref={localVideoRef}> remounts (e.g. after stopping screen share or switching sidebar tabs)
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (camOn && !screenSharing && localStreamState) {
      if (el.srcObject !== localStreamState) {
        el.srcObject = localStreamState;
      }
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [camOn, screenSharing, localStreamState, view, orgSidebarTab]);

  const handleOrgLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setOrgLoginError('');
    const idVal = orgLoginId.trim();
    const passVal = orgPassword.trim();
    if (!idVal) {
      setOrgLoginError('Please enter your ELTNOY Host ID or Staff Email.');
      return;
    }
    if (!passVal) {
      setOrgLoginError('Please enter your Password.');
      return;
    }
    setOrgSessionUser({
      name: idVal.includes('@') ? idVal.split('@')[0] : 'ELTNOY Host Admin',
      designation: 'Meeting Host · ELTNOY Technology',
      orgId: idVal,
    });
    setMicOn(true);
    setCamOn(false);
    setOrgRightPanelTab('demo-crm');
    setOrgShowRightPanel(true);
    setView('org-room');
  };

  const handleParticipantLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setParticipantLoginError('');
    const rawId = participantIdInput.trim();
    if (!rawId) {
      setParticipantLoginError(`Please ${activeRoleConfig.placeholder.toLowerCase()}.`);
      return;
    }

    if (selectedRole === 'demo') {
      setDemoLoginBusy(true);
      try {
        const res = await fetch('/api/public/demo-trials/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            mobile: rawId,
            demoPin: demoPinInput.trim() || undefined,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          remainingSeconds?: number;
          demoSession?: DemoTicketItem;
          error?: string;
          code?: string;
        };
        if (!res.ok || !data.ok || !data.demoSession) {
          setParticipantLoginError(
            data.error || 'Demo Account could not be opened. Please check your booked time slot.',
          );
          return;
        }
        setActiveDemoSession(data.demoSession);
        setRemainingSeconds(Math.max(1, Number(data.remainingSeconds ?? 1800)));
        setParticipantSession({
          role: activeRoleConfig,
          id: data.demoSession.mobileLoginId,
          name: data.demoSession.fullName,
          ticketNumber: data.demoSession.ticketNumber,
        });
        setMicOn(true);
        setCamOn(false);
        setView('participant-room');
      } catch (err) {
        setParticipantLoginError(
          err instanceof Error ? err.message : 'Unable to connect to Demo Account server.',
        );
      } finally {
        setDemoLoginBusy(false);
      }
      return;
    }

    setActiveDemoSession(null);
    setRemainingSeconds(1720);
    setParticipantSession({
      role: activeRoleConfig,
      id: rawId.toUpperCase(),
      name: activeRoleConfig.id === 'employee' ? 'Eltnoy Team Member' : 'ELTNOY Trainee',
    });
    setMicOn(true);
    setCamOn(false);
    setView('participant-room');
  };

  const handleHostSendDoc = async (docType: 'brochure_pdf' | 'price_list') => {
    if (!selectedHostTicket) return;
    setHostActionBusy(docType);
    setHostCrmFeedback(null);
    try {
      const res = await fetch(
        `/api/public/demo-trials/live-host/${encodeURIComponent(selectedHostTicket.ticketNumber)}/send-doc`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ docType, hostName: orgSessionUser.name }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not email document.');
      }
      const msg = data.message || `${docType === 'brochure_pdf' ? 'PDF Brochure' : 'Price List'} sent to ${selectedHostTicket.email}`;
      setHostCrmFeedback({ type: 'ok', text: msg });
      setOrgActionBanner(`${selectedHostTicket.ticketNumber}: ${msg}`);
      void loadHostDemoTickets(hostDemoSearch);
    } catch (err) {
      setHostCrmFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to send document email.',
      });
    } finally {
      setHostActionBusy(null);
    }
  };

  const handleHostSaveFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHostTicket) return;
    if (!followupAtInput || !followupNote.trim()) {
      setHostCrmFeedback({ type: 'err', text: 'Next Follow-Up date/time and discussion note are required.' });
      return;
    }
    setHostActionBusy('followup');
    setHostCrmFeedback(null);
    try {
      const res = await fetch(
        `/api/public/demo-trials/live-host/${encodeURIComponent(selectedHostTicket.ticketNumber)}/followups`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            followupAt: new Date(followupAtInput).toISOString(),
            channel: followupChannel,
            note: followupNote.trim(),
            hostName: orgSessionUser.name,
          }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not save follow-up.');
      }
      const msg = data.message || `Follow-up saved to Super Admin under Ticket ${selectedHostTicket.ticketNumber}.`;
      setFollowupNote('');
      setHostCrmFeedback({ type: 'ok', text: msg });
      setOrgActionBanner(msg);
      void loadHostDemoTickets(hostDemoSearch);
    } catch (err) {
      setHostCrmFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save follow-up.',
      });
    } finally {
      setHostActionBusy(null);
    }
  };

  const handleHostCompleteDemo = async () => {
    if (!selectedHostTicket) return;
    setHostActionBusy('complete');
    setHostCrmFeedback(null);
    try {
      const res = await fetch(
        `/api/public/demo-trials/live-host/${encodeURIComponent(selectedHostTicket.ticketNumber)}/complete`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ hostName: orgSessionUser.name }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        ratingUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not complete demo.');
      }
      const msg = data.message || `Demo marked Completed & Company Rating email sent to ${selectedHostTicket.email}.`;
      setHostCrmFeedback({ type: 'ok', text: msg });
      setOrgActionBanner(`${selectedHostTicket.ticketNumber}: ${msg}`);
      void loadHostDemoTickets(hostDemoSearch);
    } catch (err) {
      setHostCrmFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to complete demo.',
      });
    } finally {
      setHostActionBusy(null);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    setChatInput('');
    void sendRoomChat(text);
  };

  const buildInviteUrl = useCallback((overrideCode?: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const code = (overrideCode || activeRoomCode || 'ELT-MEET-2026').trim().toUpperCase();
    const matchingDemo = !overrideCode && selectedHostTicket && selectedHostTicket.meetRoomCode?.trim().toUpperCase() === code
      ? selectedHostTicket
      : null;
    return matchingDemo
      ? `${origin}/live-meet?demoMobile=${encodeURIComponent(matchingDemo.mobileLoginId)}&ticket=${encodeURIComponent(matchingDemo.ticketNumber)}&pin=${encodeURIComponent(matchingDemo.demoPin)}`
      : `${origin}/live-meet?room=${encodeURIComponent(code)}`;
  }, [activeRoomCode, selectedHostTicket]);

  const copyInviteLink = useCallback(async () => {
    try {
      const inviteUrl = buildInviteUrl();
      const matchingDemo = selectedHostTicket && selectedHostTicket.meetRoomCode?.trim().toUpperCase() === activeRoomCode
        ? selectedHostTicket
        : null;
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteUrl);
      }
      setCopiedInvite(true);
      setOrgActionBanner(matchingDemo
        ? `Copied Demo Join Link for ${matchingDemo.fullName} (${matchingDemo.ticketNumber}). Paste on WhatsApp or Email!`
        : `Copied Live Room Invite Link (${activeRoomCode}). Share with participants to join directly!`);
      window.setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      setOrgActionBanner(`Room Code: ${activeRoomCode} — share /live-meet?room=${activeRoomCode}`);
    }
  }, [activeRoomCode, selectedHostTicket, buildInviteUrl]);

  const shareOnWhatsApp = useCallback((overrideCode?: string, overrideTitle?: string, overrideSchedule?: string) => {
    const code = (overrideCode || activeRoomCode || 'ELT-MEET-2026').trim().toUpperCase();
    const inviteUrl = buildInviteUrl(overrideCode);
    const lines = [
      overrideTitle ? `*${overrideTitle}*` : '*ELTNOY Technology Live Meet*',
      ...(overrideSchedule ? [`Schedule: ${overrideSchedule}`] : []),
      `Room Code: *${code}*`,
      `Join Live: ${inviteUrl}`,
    ];
    window.open(`https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener,noreferrer');
  }, [activeRoomCode, buildInviteUrl]);

  const flipCamera = useCallback(() => {
    setSelectedVideoDeviceId('');
    setCameraFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
    if (!camOn) setCamOn(true);
  }, [camOn]);

  const toggleLowDataMode = useCallback(() => {
    setLowDataMode((prev) => {
      const next = !prev;
      if (next) {
        setCamOn(false);
      }
      return next;
    });
  }, []);

  const buildSessionSummaryText = useCallback(() => {
    const lines = [
      'ELTNOY Live Meet — Session Summary',
      `Room Code: ${activeRoomCode}`,
      `Date: ${new Date().toLocaleDateString('en-IN')} · Duration: ${formatDuration(elapsedSeconds)}`,
      `Peak Participants: ${peakParticipants} · Total Unique Attendees: ${attendanceLog.length}`,
      '',
      'Attendance:',
      ...(attendanceLog.length > 0
        ? attendanceLog.map((a) => `- ${a.name} (${a.roleLabel}) | Joined: ${a.joinedAt}${a.leftAt ? ` | Left: ${a.leftAt}` : ' | Active'}`)
        : ['- Host only']),
    ];
    if (polls.length > 0) {
      lines.push('', 'Live Poll Results:');
      for (const poll of polls) {
        const total = Object.keys(poll.votes).length;
        lines.push(`Q: ${poll.question} (${total} votes)`);
        poll.options.forEach((opt, idx) => {
          const count = Object.values(poll.votes).filter((v) => v === idx).length;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          lines.push(`  - ${opt}: ${count} (${pct}%)`);
        });
      }
    }
    if (liveChatMessages.length > 0) {
      lines.push('', `Recent Chat (${liveChatMessages.length} total):`);
      liveChatMessages.slice(-15).forEach((m) => {
        lines.push(`[${m.time}] ${m.sender}: ${m.text}`);
      });
    }
    return lines.join('\n');
  }, [activeRoomCode, elapsedSeconds, peakParticipants, attendanceLog, polls, liveChatMessages]);

  const copySessionSummary = useCallback(async () => {
    try {
      const summary = buildSessionSummaryText();
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary);
      }
      setOrgActionBanner('Session Summary (Attendance + Polls + Chat) clipboard par copy ho gaya hai!');
    } catch {
      setOrgActionBanner('Clipboard unavailable — Export Summary PDF button use karein.');
    }
  }, [buildSessionSummaryText]);

  const exportSessionSummaryPdf = useCallback(() => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      setOrgActionBanner('Pop-up blocked — browser me pop-ups allow karein ya Copy Summary use karein.');
      return;
    }
    const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
    const attendanceRows = attendanceLog.length > 0
      ? attendanceLog.map((a) => `<tr><td>${esc(a.name)}</td><td>${esc(a.roleLabel)}</td><td>${esc(a.joinedAt)}</td><td>${esc(a.leftAt || 'Active')}</td></tr>`).join('')
      : '<tr><td colspan="4">Host session only</td></tr>';
    const pollBlocks = polls.length > 0
      ? polls.map((p) => {
          const total = Object.keys(p.votes).length;
          const opts = p.options.map((opt, idx) => {
            const count = Object.values(p.votes).filter((v) => v === idx).length;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            return `<li><strong>${esc(opt)}</strong>: ${count} votes (${pct}%)</li>`;
          }).join('');
          return `<div style="margin-bottom:10px;"><strong>${esc(p.question)}</strong> (${total} votes)<ul>${opts}</ul></div>`;
        }).join('')
      : '<p>No polls conducted in this session.</p>';
    const chatRows = liveChatMessages.slice(-25).map((m) => `<li><strong>[${esc(m.time)}] ${esc(m.sender)}:</strong> ${esc(m.text)}</li>`).join('') || '<li>No chat messages.</li>';
    const htmlDoc = [
      '<!doctype html><html><head>',
      `<title>ELTNOY Live Meet Summary - ${esc(activeRoomCode)}</title>`,
      '<style>body{font-family:Arial,sans-serif;padding:28px;color:#0f172a;line-height:1.5}h1{color:#0B2A6B;margin-bottom:4px}h2{color:#13429A;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin-top:20px}table{width:100%;border-collapse:collapse;margin-top:8px;font-size:13px}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}th{background:#f1f5f9}.meta{font-size:13px;color:#475569;margin-bottom:16px}</style></head><body>',
      '<h1>ELTNOY Technology — Live Meet Session Summary</h1>',
      `<div class="meta">Room: <strong>${esc(activeRoomCode)}</strong> · Date: ${esc(new Date().toLocaleDateString('en-IN'))} · Duration: ${esc(formatDuration(elapsedSeconds))} · Peak Joined: ${peakParticipants}</div>`,
      `<h2>Attendance (${attendanceLog.length})</h2><table><thead><tr><th>Name</th><th>Role</th><th>Joined</th><th>Left</th></tr></thead><tbody>${attendanceRows}</tbody></table>`,
      `<h2>Live Polls (${polls.length})</h2>${pollBlocks}`,
      `<h2>Chat Highlights (${liveChatMessages.length})</h2><ul>${chatRows}</ul>`,
      '<script>window.onload=function(){window.print();}</script></body></html>',
    ].join('');
    win.document.write(htmlDoc);
    win.document.close();
  }, [activeRoomCode, elapsedSeconds, peakParticipants, attendanceLog, polls, liveChatMessages]);

  const togglePinPeer = useCallback((peerId: string) => {
    setPinnedPeerId((prev) => (prev === peerId ? null : peerId));
  }, []);

  const orderedHostPeers = useMemo(() => {
    if (!pinnedPeerId) return remotePeers;
    const pinned = remotePeers.find((p) => p.peerId === pinnedPeerId);
    if (!pinned) return remotePeers;
    return [pinned, ...remotePeers.filter((p) => p.peerId !== pinnedPeerId)];
  }, [remotePeers, pinnedPeerId]);

  const handleCreateSchedule = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newSchedTitle.trim();
    if (!title || scheduleSaving) return;
    setScheduleSaving(true);
    try {
      const res = await fetch('/api/public/live-meet/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          date: newSchedDate,
          time: newSchedTime,
          hostName: orgSessionUser.name,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        schedule?: { id: string; title: string; date: string; time: string; code: string; status: string; hostName?: string };
      };
      if (!res.ok || !data.schedule) {
        setOrgActionBanner(data.error || 'Schedule save karne me problem aayi.');
        return;
      }
      setOrgScheduledMeetings((prev) => [data.schedule!, ...prev]);
      setNewSchedTitle('');
      setOrgActionBanner(`Meeting DB me save ho gayi! Shareable Room Code: ${data.schedule.code}`);
      setOrgSidebarTab('meetings');
    } catch {
      setOrgActionBanner('Network error: schedule save nahi ho paya.');
    } finally {
      setScheduleSaving(false);
    }
  }, [newSchedTitle, newSchedDate, newSchedTime, orgSessionUser.name, scheduleSaving]);

  const handleCancelSchedule = useCallback(async (id: string, title: string) => {
    try {
      const res = await fetch(`/api/public/live-meet/schedules/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Cancelled' }),
      });
      if (res.ok) {
        setOrgScheduledMeetings((prev) => prev.filter((item) => item.id !== id));
        setOrgActionBanner(`Scheduled meeting '${title}' cancel kar di gayi hai.`);
      }
    } catch {
      setOrgActionBanner('Schedule cancel karne me network error aaya.');
    }
  }, []);

  const stopRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
  }, []);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
      setMediaError('In-browser recording is not supported in this browser.');
      return;
    }
    const tracks: MediaStreamTrack[] = [];
    const screenVideo = screenStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live');
    const camVideo = localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live');
    const micAudio = localStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live');
    if (screenVideo) tracks.push(screenVideo);
    else if (camVideo) tracks.push(camVideo);
    if (micAudio) tracks.push(micAudio);

    if (tracks.length === 0) {
      setMediaError('Turn on Camera, Mic, or Share Screen first before starting a recording.');
      return;
    }
    try {
      const combined = new MediaStream(tracks);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(combined, { mimeType }) : new MediaRecorder(combined);
      recordedChunksRef.current = [];
      recordingStartedAtRef.current = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        if (chunks.length === 0) return;
        const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const dur = Math.max(1, Math.round((Date.now() - recordingStartedAtRef.current) / 1000));
        const item: SessionRecordingItem = {
          id: `rec-${Date.now()}`,
          title: selectedHostTicket ? `${selectedHostTicket.orgName} Demo (${selectedHostTicket.ticketNumber})` : `ELTNOY Live Meet (${activeRoomCode})`,
          roomCode: activeRoomCode,
          createdAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          durationSeconds: dur,
          url,
          sizeKb: Math.max(1, Math.round(blob.size / 1024)),
        };
        setSessionRecordings((prev) => [item, ...prev]);
        setOrgActionBanner(`Recording saved (${formatDuration(dur)}) — open the Recordings tab to play or download.`);
      };
      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsRecording(true);
      setMediaError('');
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Unable to start meeting recording.');
    }
  }, [isRecording, stopRecording, activeRoomCode, selectedHostTicket]);

  const exportAttendanceCsv = useCallback(() => {
    const header = ['Name', 'Role', 'Joined At', 'Left At', 'Status', 'Room Code'];
    const rows = attendanceLog.map((e) => [
      `"${e.name.replace(/"/g, '""')}"`,
      `"${e.roleLabel.replace(/"/g, '""')}"`,
      e.joinedAt,
      e.leftAt ?? '-',
      e.status,
      activeRoomCode,
    ].join(','));
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eltnoy-attendance-${activeRoomCode.toLowerCase()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setOrgActionBanner(`Attendance CSV exported (${attendanceLog.length} entries).`);
  }, [attendanceLog, activeRoomCode]);

  const handleLeaveMeeting = () => {
    stopRecording();
    setCamOn(false);
    setMicOn(false);
    stopScreenShare();
    setMediaError('');
    setHandRaised(false);
    setElapsedSeconds(0);
    setUnreadChatCount(0);
    setAttendanceLog([]);
    setPeakParticipants(1);
    setActiveDemoSession(null);
    setView('gateway');
  };

  const orgRoster = useMemo(
    () => [
      {
        id: 'self-host',
        name: orgSessionUser.name,
        role: 'Host · ELTNOY Technology',
        isHost: true,
        isSpeaker: true,
        mic: micOn,
        cam: camOn,
      },
      ...remotePeers.map((p) => ({
        id: p.peerId,
        name: p.name,
        role: p.roleLabel || (p.role === 'host' ? 'Co-Host' : 'Live Participant'),
        isHost: p.role === 'host',
        isSpeaker: true,
        mic: p.micOn,
        cam: p.camOn,
      })),
    ],
    [orgSessionUser, micOn, camOn, remotePeers],
  );

  const filteredOrgRoster = useMemo(() => {
    const q = orgParticipantSearch.trim().toLowerCase();
    return orgRoster.filter((p) => {
      if (orgParticipantFilter === 'host' && !p.isHost) return false;
      if (orgParticipantFilter === 'speakers' && !p.isSpeaker) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.role.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [orgRoster, orgParticipantFilter, orgParticipantSearch]);

  // =========================================================================
  // STAGE 2: ELTNOY HOST / ORGANIZATION LIVE MEET CONSOLE
  // =========================================================================
  if (view === 'org-room') {
    return (
      <div className="min-h-screen bg-[#071630] text-white flex flex-col">
        <header className="bg-gradient-to-r from-[#091D42] via-[#103272] to-[#091D42] border-b border-white/15 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-xl px-3 py-1 shadow-sm">
              <BrandLogo compact />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-black tracking-wide">
                  <Play className="w-3 h-3 fill-white" /> LIVE MEET
                </span>
                {orgLiveStreamOn && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500 text-[#0B224B] text-[10px] font-black animate-pulse">
                    <Radio className="w-3 h-3" /> STREAMING
                  </span>
                )}
              </div>
              <p className="text-[11px] text-blue-100 font-semibold mt-0.5">ELTNOY Technology Meeting &amp; Demo CRM Console</p>
            </div>
          </div>

          <div className="hidden xl:flex items-center gap-2.5 text-[11px] font-bold text-slate-100">
            {[
              { label: 'Video Meet', icon: Video, onClick: () => setCamOn((v) => !v), active: camOn },
              { label: 'Audio Meet', icon: Phone, onClick: () => setMicOn((v) => !v), active: micOn },
              { label: 'Screen Share', icon: MonitorUp, onClick: () => void toggleScreenShare(), active: screenSharing },
              {
                label: 'Demo CRM',
                icon: Ticket,
                onClick: () => {
                  setOrgShowRightPanel(true);
                  setOrgRightPanelTab('demo-crm');
                },
                active: orgShowRightPanel && orgRightPanelTab === 'demo-crm',
              },
              {
                label: 'Participants',
                icon: Users,
                onClick: () => {
                  setOrgShowRightPanel(true);
                  setOrgRightPanelTab('participants');
                },
                active: orgShowRightPanel && orgRightPanelTab === 'participants',
              },
              { label: 'Live Stream', icon: Radio, onClick: () => setOrgLiveStreamOn((v) => !v), active: orgLiveStreamOn },
              { label: 'Raise Hand', icon: Hand, onClick: () => setHandRaised((v) => !v), active: handRaised },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg transition ${
                    item.active ? 'bg-sky-500/25 text-sky-300' : 'hover:bg-white/10 text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`hidden xl:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${
                networkQuality === 'weak'
                  ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                  : networkQuality === 'fair'
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
              }`}
              title="Live WebRTC Network Signal"
            >
              <Signal className="w-3 h-3" />
              {networkQuality === 'weak' ? 'Weak' : networkQuality === 'fair' ? 'Fair' : 'Good'}
              {networkRttMs !== null ? ` · ${networkRttMs}ms` : ''}
            </span>
            <button
              type="button"
              onClick={async () => {
                const nextAction = waitingRoomEnabled ? 'waiting_off' : 'waiting_on';
                const ok = await moderateRoom(nextAction);
                if (ok) {
                  setOrgActionBanner(nextAction === 'waiting_on' ? 'Waiting Room ON — ab naye participants ko admit karna hoga.' : 'Waiting Room OFF — sabhi waiting participants admit ho gaye hain.');
                }
              }}
              className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold transition ${
                waitingRoomEnabled
                  ? 'bg-indigo-500/30 hover:bg-indigo-500/40 border-indigo-400/60 text-indigo-100'
                  : 'bg-white/10 hover:bg-white/20 border-white/20 text-slate-100'
              }`}
              title="Toggle Waiting Room (Admit / Reject Lobby)"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{waitingRoomEnabled ? 'Lobby ON' : 'Lobby'}</span>
              {waitingPeers.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-[#0B224B] text-[10px] font-black leading-none">
                  {waitingPeers.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={async () => {
                const nextAction = roomLocked ? 'unlock' : 'lock';
                const ok = await moderateRoom(nextAction);
                if (ok) {
                  setOrgActionBanner(nextAction === 'lock' ? `Room ${activeRoomCode} LOCK ho gaya — ab naye participants join nahi kar payenge.` : `Room ${activeRoomCode} UNLOCK ho gaya — ab participants join kar sakte hain.`);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold transition ${
                roomLocked
                  ? 'bg-amber-500/25 hover:bg-amber-500/35 border-amber-400/60 text-amber-200'
                  : 'bg-white/10 hover:bg-white/20 border-white/20 text-slate-100'
              }`}
              title={roomLocked ? 'Unlock room for new participants' : 'Lock room so no new participants can join'}
            >
              {roomLocked ? <Lock className="w-3.5 h-3.5 text-amber-300" /> : <Unlock className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{roomLocked ? 'LOCKED' : 'Lock Room'}</span>
            </button>
            <button
              type="button"
              onClick={() => shareOnWhatsApp()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-600/25 hover:bg-green-600/40 border border-green-400/40 text-green-200 text-xs font-extrabold transition"
              title="Share meeting link on WhatsApp"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => void copyInviteLink()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-extrabold transition"
              title="Copy shareable join link"
            >
              {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copiedInvite ? 'Copied!' : 'Copy Invite'}</span>
            </button>
            <button
              type="button"
              onClick={() => setOrgActionBanner(`Room Code: ${activeRoomCode} • Logged in as ${orgSessionUser.orgId}`)}
              className="relative p-2 rounded-full bg-white/10 hover:bg-white/20"
              aria-label="Room Info"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-red-500 text-[9px] font-black flex items-center justify-center">
                {hostDemoTickets.length}
              </span>
            </button>
            <div className="flex items-center gap-2 bg-white/10 rounded-full pl-2 pr-3 py-1">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-[#2274D8] text-xs font-black text-white">
                E
              </span>
              <div className="leading-tight text-left">
                <p className="text-xs font-extrabold text-white">{orgSessionUser.name}</p>
                <p className="text-[10px] text-sky-300 font-semibold">{orgSessionUser.designation}</p>
              </div>
            </div>
          </div>
        </header>

        {orgActionBanner && (
          <div className="bg-blue-900/90 border-b border-sky-500/40 px-4 py-2 text-xs font-bold text-sky-100 flex items-center justify-between">
            <span>{orgActionBanner}</span>
            <button type="button" onClick={() => setOrgActionBanner('')} className="hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {mediaError && (
          <div className="bg-rose-900/95 border-b border-rose-400/50 px-4 py-2 text-xs font-bold text-rose-100 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {mediaError}</span>
            <button type="button" onClick={() => setMediaError('')} className="hover:text-white" aria-label="Dismiss media error">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3">
          <aside className="lg:col-span-2 bg-[#0C2147] rounded-2xl border border-white/10 p-3 flex flex-col justify-between gap-4">
            <nav className="space-y-1.5">
              {[
                { id: 'live' as const, label: 'Live Meet', icon: Video },
                { id: 'schedule' as const, label: 'Schedule Meet', icon: Calendar },
                { id: 'meetings' as const, label: 'My Meetings', icon: LayoutGrid },
                { id: 'recordings' as const, label: 'Recordings', icon: Play },
                { id: 'attendance' as const, label: 'Attendance', icon: UserCheck },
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
                        ? 'bg-gradient-to-r from-[#13429A] to-[#2575E8] text-white shadow-md'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="rounded-xl bg-gradient-to-b from-[#17356B] to-[#0D2146] border border-white/10 p-3.5 text-center">
              <ShieldCheck className="w-8 h-8 mx-auto text-sky-300 mb-1.5" />
              <p className="text-xs font-black text-amber-300">ELTNOY Live Demo CRM</p>
              <p className="text-[11px] text-slate-200 mt-1 leading-snug">
                Send PDF, Send Price List, Log Follow-Ups &amp; Trigger Rating Mail Live
              </p>
            </div>
          </aside>

          <main className={`${orgShowRightPanel ? 'lg:col-span-6' : 'lg:col-span-10'} flex flex-col gap-3`}>
            {waitingPeers.length > 0 && (
              <div className="rounded-2xl bg-amber-500/15 border border-amber-400/60 px-4 py-3 text-xs text-amber-100 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black flex items-center gap-1.5 text-amber-200">
                    <UserCheck className="w-4 h-4" /> Waiting Room ({waitingPeers.length} waiting to join)
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await moderateRoom('admit_all');
                      if (ok) setOrgActionBanner('Sabhi waiting participants ko admit kar diya gaya hai.');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold"
                  >
                    Admit All
                  </button>
                </div>
                <div className="space-y-1.5">
                  {waitingPeers.map((wp) => (
                    <div key={wp.peerId} className="flex items-center justify-between gap-2 bg-[#0A1A3A]/70 rounded-xl px-3 py-1.5">
                      <div className="min-w-0">
                        <span className="font-extrabold text-white">{wp.name}</span>
                        <span className="text-[10px] text-sky-200 ml-2">{wp.roleLabel}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await moderateRoom('admit', wp.peerId);
                            if (ok) setOrgActionBanner(`${wp.name} ko meeting me admit kar diya gaya hai.`);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold"
                        >
                          Admit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await moderateRoom('reject', wp.peerId);
                            if (ok) setOrgActionBanner(`${wp.name} ki join request reject kar di gayi hai.`);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {orgSidebarTab === 'live' && whiteboardOpen && (
              <LiveMeetWhiteboard
                strokes={whiteboardStrokes}
                canClear
                onAddStroke={(stroke) => sendWhiteboardAction({ action: 'stroke', stroke })}
                onUndo={() => sendWhiteboardAction({ action: 'undo' })}
                onClear={() => sendWhiteboardAction({ action: 'clear' })}
                onClose={() => setWhiteboardOpen(false)}
              />
            )}
            {orgSidebarTab === 'live' ? (
              <div className={`grid grid-cols-1 ${orderedHostPeers.length > 0 && !screenSharing ? 'md:grid-cols-2' : 'md:grid-cols-12'} gap-3 flex-1`}>
                {orderedHostPeers.length > 0 && !screenSharing && (
                  <div className="flex flex-col gap-2.5 min-h-[340px]">
                    <div className="flex-1 grid grid-cols-1 gap-2.5">
                      <RemoteVideoTile
                        peer={orderedHostPeers[0]}
                        highlight
                        pinned={pinnedPeerId === orderedHostPeers[0].peerId}
                        onTogglePin={() => togglePinPeer(orderedHostPeers[0].peerId)}
                      />
                    </div>
                    {orderedHostPeers.length > 1 && (
                      <div className="grid grid-cols-2 gap-2">
                        {orderedHostPeers.slice(1).map((peer) => (
                          <RemoteVideoTile
                            key={peer.peerId}
                            peer={peer}
                            compact
                            pinned={pinnedPeerId === peer.peerId}
                            onTogglePin={() => togglePinPeer(peer.peerId)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className={`${remotePeers.length > 0 && !screenSharing ? '' : 'md:col-span-8'} relative rounded-2xl overflow-hidden border-2 border-sky-400/70 bg-gradient-to-br from-[#102958] via-[#0B1F44] to-[#081530] min-h-[340px] flex items-center justify-center`}>
                  {screenSharing ? (
                    <video ref={screenVideoRef} autoPlay muted playsInline className="w-full h-full object-contain bg-black" />
                  ) : camOn ? (
                    <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-full object-cover -scale-x-100" />
                  ) : (
                    <div className="text-center p-6">
                      <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-[#1E6CE0] to-[#0B2A6B] border-4 border-sky-300/50 text-3xl font-black text-white shadow-xl">
                        {orgSessionUser.name.slice(0, 1).toUpperCase()}
                      </div>
                      <p className="mt-4 text-lg font-black text-white">{orgSessionUser.name}</p>
                      <p className="text-xs font-semibold text-sky-200">
                        ELTNOY Technology · Room {activeRoomCode}
                      </p>
                      {selectedHostTicket && (
                        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-[11px] font-bold text-emerald-200">
                          <Ticket className="w-3.5 h-3.5" />
                          Active Demo: {selectedHostTicket.fullName} ({selectedHostTicket.ticketNumber})
                        </p>
                      )}
                    </div>
                  )}

                  {screenSharing && (
                    <div className="absolute top-3 right-3 bg-emerald-600 text-white px-3 py-1 rounded-full text-[11px] font-extrabold flex items-center gap-1.5 shadow">
                      <MonitorUp className="w-3.5 h-3.5" /> Presenting Screen
                    </div>
                  )}

                  {handRaised && (
                    <div className="absolute top-14 right-3 bg-amber-400 text-[#0B224B] px-3 py-1 rounded-full text-[11px] font-black flex items-center gap-1 shadow">
                      <Hand className="w-3.5 h-3.5" /> Hand Raised
                    </div>
                  )}

                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between bg-black/60 backdrop-blur-sm rounded-xl px-3.5 py-2">
                    <div className="flex items-center gap-2.5">
                      <span className={`w-2.5 h-2.5 rounded-full ${micOn ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'}`} />
                      <div>
                        <p className="text-sm font-black text-white leading-tight">{orgSessionUser.name} (You)</p>
                        <p className="text-[11px] text-slate-200">{orgSessionUser.designation}</p>
                      </div>
                    </div>
                    <Pin className="w-4 h-4 text-sky-300" />
                  </div>
                </div>

                {(orderedHostPeers.length === 0 || screenSharing) && (
                  <div className="md:col-span-4 flex flex-col gap-2.5">
                    {orderedHostPeers.length > 0 ? (
                      orderedHostPeers.map((peer) => (
                        <RemoteVideoTile
                          key={peer.peerId}
                          peer={peer}
                          compact
                          pinned={pinnedPeerId === peer.peerId}
                          onTogglePin={() => togglePinPeer(peer.peerId)}
                        />
                      ))
                    ) : (
                      <div className="flex-1 rounded-2xl border border-dashed border-sky-400/40 bg-[#0D2146]/80 p-5 flex flex-col items-center justify-center text-center gap-2">
                        <span className="w-12 h-12 rounded-full bg-sky-500/20 text-sky-300 flex items-center justify-center">
                          <Users className="w-6 h-6 animate-pulse" />
                        </span>
                        <p className="text-sm font-black text-white">Waiting for Participant...</p>
                        <p className="text-xs text-sky-200/90 leading-relaxed">
                          Room <span className="font-mono font-black text-amber-300">{activeRoomCode}</span> is live.
                          Jaise hi visitor join karega, unka live video &amp; audio yahan automatically dikhne lagega.
                        </p>
                        <button
                          type="button"
                          onClick={() => void copyInviteLink()}
                          className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#13429A] text-white px-3.5 py-1.5 text-xs font-extrabold shadow transition"
                        >
                          {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedInvite ? 'Join Link Copied!' : 'Copy Join Link'}
                        </button>
                        <span className="mt-0.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-[10px] font-bold text-emerald-200">
                          <Wifi className="w-3 h-3" /> {roomConnected ? 'Signaling Connected' : 'Connecting Room...'}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : orgSidebarTab === 'schedule' ? (
              <div className="bg-white text-[#0B224B] rounded-2xl p-6 space-y-4">
                <h3 className="text-lg font-black flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-[#13429A]" /> Schedule a New ELTNOY Live Meet
                </h3>
                <form
                  onSubmit={(e) => void handleCreateSchedule(e)}
                  className="grid sm:grid-cols-3 gap-3"
                >
                  <input
                    type="text"
                    required
                    value={newSchedTitle}
                    onChange={(e) => setNewSchedTitle(e.target.value)}
                    placeholder="Meeting Title (e.g., Client ERP Demo)"
                    className="sm:col-span-3 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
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
                  <button
                    type="submit"
                    disabled={scheduleSaving}
                    className="rounded-xl bg-[#13429A] hover:bg-[#0D3278] disabled:opacity-60 text-white text-sm font-extrabold px-4 py-2.5 inline-flex items-center justify-center gap-1.5"
                  >
                    {scheduleSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                    {scheduleSaving ? 'Saving...' : 'Create Schedule'}
                  </button>
                </form>
              </div>
            ) : orgSidebarTab === 'recordings' ? (
              <div className="bg-white text-[#0B224B] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-black flex items-center gap-2">
                    <Play className="w-5 h-5 text-pink-600" /> Session Recordings ({sessionRecordings.length})
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleRecording}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold text-white ${isRecording ? 'bg-red-600 animate-pulse' : 'bg-pink-600 hover:bg-pink-700'}`}
                    >
                      {isRecording ? <Square className="w-3.5 h-3.5 fill-white" /> : <Circle className="w-3.5 h-3.5 fill-white" />}
                      {isRecording ? `Stop REC (${formatDuration(recordingSeconds)})` : 'Start Recording'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrgSidebarTab('live')}
                      className="px-3 py-1.5 rounded-lg bg-[#13429A] text-white text-xs font-extrabold"
                    >
                      Back to Live Room
                    </button>
                  </div>
                </div>
                {sessionRecordings.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-600 space-y-1">
                    <p className="font-extrabold text-[#0B224B]">No recordings saved in this session yet.</p>
                    <p>Turn on Camera, Mic, or Share Screen and click <strong>Record</strong> to save a downloadable WebM clip.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {sessionRecordings.map((rec) => (
                      <div key={rec.id} className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-black text-[#0B224B]">{rec.title}</p>
                            <p className="text-xs text-slate-500">
                              Saved at {rec.createdAt} · Duration {formatDuration(rec.durationSeconds)} · {rec.sizeKb} KB
                            </p>
                          </div>
                          <a
                            href={rec.url}
                            download={`eltnoy-meet-${rec.roomCode.toLowerCase()}-${rec.id}.webm`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                          >
                            <Download className="w-3.5 h-3.5" /> Download .webm
                          </a>
                        </div>
                        <video src={rec.url} controls className="w-full max-h-56 rounded-lg bg-black" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : orgSidebarTab === 'attendance' ? (
              <div className="bg-white text-[#0B224B] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-black flex items-center gap-2">
                    <UserCheck className="w-5 h-5 text-[#13429A]" /> Live Attendance Log ({attendanceLog.length})
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={attendanceLog.length === 0}
                      onClick={exportAttendanceCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold"
                    >
                      <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrgSidebarTab('live')}
                      className="px-3 py-1.5 rounded-lg bg-[#13429A] text-white text-xs font-extrabold"
                    >
                      Back to Live Room
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2">Participant</th>
                        <th className="px-3 py-2">Role</th>
                        <th className="px-3 py-2">Joined</th>
                        <th className="px-3 py-2">Left</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {attendanceLog.map((entry) => (
                        <tr key={entry.peerId}>
                          <td className="px-3 py-2 font-extrabold text-[#0B224B]">{entry.name}</td>
                          <td className="px-3 py-2 text-slate-600">{entry.roleLabel}</td>
                          <td className="px-3 py-2 font-mono">{entry.joinedAt}</td>
                          <td className="px-3 py-2 font-mono">{entry.leftAt ?? '—'}</td>
                          <td className="px-3 py-2">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${entry.status === 'In Room' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                              {entry.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : orgSidebarTab === 'reports' ? (
              <div className="bg-white text-[#0B224B] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-black flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-emerald-600" /> Live Session Report — {activeRoomCode}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copySessionSummary()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0B224B] text-xs font-extrabold"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Summary
                    </button>
                    <button
                      type="button"
                      onClick={exportSessionSummaryPdf}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                    >
                      <Printer className="w-3.5 h-3.5" /> Export PDF Summary
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrgSidebarTab('live')}
                      className="px-3 py-1.5 rounded-lg bg-[#13429A] text-white text-xs font-extrabold"
                    >
                      Back to Live Room
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Live Duration', value: formatDuration(elapsedSeconds), tone: 'bg-blue-50 text-[#13429A]' },
                    { label: 'Active Now', value: String(orgRoster.length), tone: 'bg-emerald-50 text-emerald-700' },
                    { label: 'Peak Joined', value: String(peakParticipants), tone: 'bg-indigo-50 text-indigo-700' },
                    { label: 'Chat Messages', value: String(liveChatMessages.length), tone: 'bg-purple-50 text-purple-700' },
                  ].map((stat) => (
                    <div key={stat.label} className={`rounded-xl p-3.5 ${stat.tone}`}>
                      <p className="text-[11px] font-bold opacity-80">{stat.label}</p>
                      <p className="text-xl font-black mt-1 font-mono">{stat.value}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-1.5">
                  <p><strong>Signaling Status:</strong> {roomConnected ? 'Connected (Live WebRTC)' : 'Connecting...'}</p>
                  <p><strong>Live Network Quality:</strong> {networkQuality.toUpperCase()}{networkRttMs !== null ? ` (${networkRttMs} ms RTT)` : ''} {lowDataMode ? '· Low-Data Mode ON' : ''}</p>
                  <p>
                    <strong>ICE / Network Relay:</strong>{' '}
                    <span className={hasTurn ? 'text-emerald-700 font-extrabold' : 'text-amber-700 font-bold'}>
                      {hasTurn ? 'TURN Relay Active (Firewall/NAT Traversal)' : 'STUN Direct (Configure LIVE_MEET_TURN_URLS for TURN relay)'}
                    </span>
                  </p>
                  <p><strong>Room Security:</strong> {roomLocked ? 'Locked (New Joins Blocked)' : 'Open'} · <strong>Waiting Room:</strong> {waitingRoomEnabled ? 'Enabled' : 'Off'}</p>
                  <p><strong>Total Unique Attendees:</strong> {attendanceLog.length} · <strong>Live Polls Run:</strong> {polls.length}</p>
                  <p><strong>Saved Recordings:</strong> {sessionRecordings.length}</p>
                  {selectedHostTicket && (
                    <p><strong>Active Demo Ticket:</strong> {selectedHostTicket.ticketNumber} — {selectedHostTicket.fullName} ({selectedHostTicket.demoStatus})</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-white text-[#0B224B] rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-black">My Meetings — ELTNOY Technology</h3>
                  <button
                    type="button"
                    onClick={() => setOrgSidebarTab('live')}
                    className="px-3 py-1.5 rounded-lg bg-[#13429A] text-white text-xs font-extrabold"
                  >
                    Back to Live Room
                  </button>
                </div>
                <div className="space-y-2.5">
                  {schedulesLoading && orgScheduledMeetings.length === 0 && (
                    <p className="text-xs text-slate-500 flex items-center gap-2 py-4">
                      <Loader2 className="w-4 h-4 animate-spin" /> Loading scheduled meetings...
                    </p>
                  )}
                  {!schedulesLoading && orgScheduledMeetings.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                      No scheduled meetings yet. Use the <strong>Schedule Meet</strong> tab to create one.
                    </div>
                  )}
                  {orgScheduledMeetings.map((m) => (
                    <div key={m.id} className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-black text-[#0B224B]">{m.title}</p>
                        <p className="text-xs text-slate-600">
                          {m.date} • {m.time} • Code: <span className="font-mono font-bold text-[#13429A]">{m.code}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => shareOnWhatsApp(m.code, m.title, `${m.date} at ${m.time}`)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                          title="Share on WhatsApp"
                        >
                          <Share2 className="w-3.5 h-3.5" /> WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOrgMeetingCode(m.code);
                            setOrgSidebarTab('live');
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-[#13429A] hover:bg-[#0D3278] text-white text-xs font-extrabold"
                        >
                          {m.status === 'LIVE' ? 'Join Live' : 'Open Room'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCancelSchedule(m.id, m.title)}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                          title="Cancel scheduled meeting"
                          aria-label="Cancel scheduled meeting"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {deviceMenuOpen && (
              <div className="rounded-2xl bg-[#0D2044] border border-sky-400/40 px-4 py-3 grid sm:grid-cols-3 gap-2.5 items-end text-xs shadow-lg">
                <div>
                  <label className="block text-[10px] font-bold text-sky-200 mb-1">Microphone</label>
                  <select
                    value={selectedAudioDeviceId}
                    onChange={(e) => setSelectedAudioDeviceId(e.target.value)}
                    className="w-full rounded-lg bg-[#081530] border border-white/20 text-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Default Microphone</option>
                    {audioDevices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Microphone ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-sky-200 mb-1">Camera</label>
                  <select
                    value={selectedVideoDeviceId}
                    onChange={(e) => setSelectedVideoDeviceId(e.target.value)}
                    className="w-full rounded-lg bg-[#081530] border border-white/20 text-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Default Camera ({cameraFacingMode === 'user' ? 'Front' : 'Back'})</option>
                    {videoDevices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Camera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={flipCamera}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white px-3 py-1.5 text-xs font-extrabold"
                  >
                    <SwitchCamera className="w-3.5 h-3.5" /> Flip Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeviceMenuOpen(false)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
                    aria-label="Close device settings"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-[#0D2044] border border-white/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs sm:text-sm font-black text-white">ELTNOY Technology Live Meet</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="px-2 py-0.5 rounded bg-red-600 text-[10px] font-black">LIVE</span>
                  <span className="font-mono text-xs text-slate-200">{formatDuration(elapsedSeconds)}</span>
                  <span className="text-xs text-blue-200 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> {orgRoster.length} Active
                  </span>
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
                  onClick={flipCamera}
                  className="flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold bg-[#19356A] text-slate-100 hover:bg-[#22478C] transition"
                  title="Switch Front / Back Camera"
                >
                  <SwitchCamera className="w-4 h-4" />
                  <span>Flip Cam</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeviceMenuOpen((v) => !v)}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold transition ${
                    deviceMenuOpen ? 'bg-sky-600 text-white' : 'bg-[#19356A] text-slate-100 hover:bg-[#22478C]'
                  }`}
                  title="Select Microphone & Camera"
                >
                  <Settings className="w-4 h-4" />
                  <span>Devices</span>
                </button>
                <button
                  type="button"
                  onClick={() => void toggleScreenShare()}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold transition ${
                    screenSharing ? 'bg-emerald-500 text-white' : 'bg-[#19356A] text-slate-100 hover:bg-[#22478C]'
                  }`}
                >
                  <MonitorUp className="w-4 h-4" />
                  <span>{screenSharing ? 'Stop Share' : 'Share Screen'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrgSidebarTab('live');
                    setWhiteboardOpen((v) => !v);
                  }}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold transition ${
                    whiteboardOpen ? 'bg-sky-500 text-white' : 'bg-[#19356A] text-slate-100 hover:bg-[#22478C]'
                  }`}
                  title="Open Live Interactive Whiteboard"
                >
                  <PenTool className="w-4 h-4" />
                  <span>Board</span>
                </button>
                <button
                  type="button"
                  onClick={toggleLowDataMode}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold transition ${
                    lowDataMode ? 'bg-amber-500 text-[#0B224B]' : 'bg-[#19356A] text-slate-100 hover:bg-[#22478C]'
                  }`}
                  title="Audio-Only / Low Bandwidth Mode"
                >
                  {lowDataMode ? <WifiOff className="w-4 h-4" /> : <Signal className="w-4 h-4" />}
                  <span>{lowDataMode ? 'Low Data' : 'HD Mode'}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleRecording}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold transition ${
                    isRecording ? 'bg-rose-600 text-white animate-pulse' : 'bg-[#19356A] text-slate-100 hover:bg-[#22478C]'
                  }`}
                >
                  {isRecording ? <Square className="w-4 h-4 fill-white" /> : <Circle className="w-4 h-4 text-rose-400 fill-rose-400" />}
                  <span>{isRecording ? formatDuration(recordingSeconds) : 'Record'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrgShowRightPanel(true);
                    setOrgRightPanelTab('demo-crm');
                  }}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold transition ${
                    orgShowRightPanel && orgRightPanelTab === 'demo-crm'
                      ? 'bg-purple-600 text-white'
                      : 'bg-[#19356A] text-slate-100 hover:bg-[#22478C]'
                  }`}
                >
                  <Ticket className="w-4 h-4" />
                  <span>Demo CRM</span>
                </button>
                <button
                  type="button"
                  onClick={handleLeaveMeeting}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold shadow"
                >
                  <LogOut className="w-4 h-4" /> Leave
                </button>
              </div>
            </div>
          </main>

          {orgShowRightPanel && (
            <aside className="lg:col-span-4 flex flex-col gap-3">
              {/* Right Panel 2-Tab Switcher: Demo CRM & Docs | Participants & Chat */}
              <div className="bg-[#0C2147] rounded-2xl border border-white/15 p-1.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setOrgRightPanelTab('demo-crm')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
                    orgRightPanelTab === 'demo-crm'
                      ? 'bg-gradient-to-r from-[#5B21B6] to-[#7C3AED] text-white shadow'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Ticket className="w-3.5 h-3.5" /> Demo CRM &amp; Docs
                </button>
                <button
                  type="button"
                  onClick={() => setOrgRightPanelTab('participants')}
                  className={`relative flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
                    orgRightPanelTab === 'participants'
                      ? 'bg-[#13429A] text-white shadow'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" /> Participants &amp; Chat
                  {unreadChatCount > 0 && orgRightPanelTab !== 'participants' && (
                    <span className="ml-1 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none">
                      {unreadChatCount}
                    </span>
                  )}
                </button>
              </div>

              {orgRightPanelTab === 'demo-crm' ? (
                <div className="bg-white text-[#0B224B] rounded-2xl p-4 shadow-md flex-1 flex flex-col gap-3 overflow-y-auto max-h-[calc(100vh-195px)]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-[#1E1046] flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-purple-600" /> Live Demo CRM &amp; Docs
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Send PDF / Price List, schedule Follow-Up to Super Admin, or end demo
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadHostDemoTickets(hostDemoSearch)}
                      disabled={hostDemoLoading}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                      title="Refresh Demo Tickets"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${hostDemoLoading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  {/* Search & Select Demo Ticket */}
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={hostDemoSearch}
                        onChange={(e) => setHostDemoSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void loadHostDemoTickets(hostDemoSearch);
                          }
                        }}
                        placeholder="Search Ticket, Name, Mobile..."
                        className="w-full rounded-xl border border-slate-200 pl-8 pr-2.5 py-1.5 text-xs focus:outline-none focus:border-purple-600"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadHostDemoTickets(hostDemoSearch)}
                      className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold"
                    >
                      Find
                    </button>
                  </div>

                  {hostCrmFeedback && (
                    <div
                      className={`rounded-xl px-3 py-2 text-xs font-bold flex items-start gap-2 ${
                        hostCrmFeedback.type === 'ok'
                          ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                          : 'bg-rose-50 border border-rose-200 text-rose-700'
                      }`}
                    >
                      {hostCrmFeedback.type === 'ok' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span>{hostCrmFeedback.text}</span>
                    </div>
                  )}

                  {hostDemoTickets.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-600">
                      {hostDemoLoading
                        ? 'Loading Demo Tickets...'
                        : 'No booked Demo Tickets found yet. Book a demo from /visitor-enquiry to test live CRM.'}
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                          Select Active Demo Ticket ({hostDemoTickets.length})
                        </label>
                        <select
                          value={selectedHostTicket?.ticketNumber ?? ''}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setSelectedTicketNumber(nextVal);
                            setHostCrmFeedback(null);
                            const chosen = hostDemoTickets.find((t) => t.ticketNumber === nextVal);
                            if (chosen?.meetRoomCode) {
                              setOrgMeetingCode(chosen.meetRoomCode.trim().toUpperCase());
                              setOrgActionBanner(`Switched Live Room to ${chosen.meetRoomCode.trim().toUpperCase()} for Ticket ${chosen.ticketNumber}.`);
                            }
                          }}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-[#0B224B] focus:outline-none focus:border-purple-600"
                        >
                          {hostDemoTickets.map((t) => (
                            <option key={t.ticketNumber} value={t.ticketNumber}>
                              {t.ticketNumber} — {t.fullName} ({t.mobileLoginId}) · {t.demoStatus}
                            </option>
                          ))}
                        </select>
                      </div>

                      {selectedHostTicket && (
                        <>
                          {/* Selected Ticket Summary Card */}
                          <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-3 space-y-1.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-black text-purple-900">
                                {selectedHostTicket.ticketNumber}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-purple-700 text-white text-[10px] font-black uppercase">
                                {selectedHostTicket.demoStatus}
                              </span>
                            </div>
                            <p className="font-black text-[#0B224B] text-sm leading-tight">
                              {selectedHostTicket.fullName}
                            </p>
                            <p className="text-[11px] font-semibold text-slate-700">
                              {selectedHostTicket.orgName} ({selectedHostTicket.orgType})
                            </p>
                            <div className="grid grid-cols-2 gap-1 pt-1 text-[11px] text-slate-600">
                              <span>
                                <strong className="text-slate-800">Mobile:</strong> {selectedHostTicket.mobileLoginId}
                              </span>
                              <span>
                                <strong className="text-slate-800">PIN:</strong> {selectedHostTicket.demoPin}
                              </span>
                              <span className="col-span-2 truncate">
                                <strong className="text-slate-800">Email:</strong> {selectedHostTicket.email}
                              </span>
                              <span className="col-span-2">
                                <strong className="text-slate-800">Slot:</strong> {selectedHostTicket.slotDate} · {selectedHostTicket.slotLabel}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {selectedHostTicket.brochureSentAt && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                  ✓ PDF Sent
                                </span>
                              )}
                              {selectedHostTicket.priceListSentAt && (
                                <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-bold">
                                  ✓ Price List Sent
                                </span>
                              )}
                              {selectedHostTicket.completionMailSentAt && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold">
                                  ✓ Rating Mail Sent
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-800 text-[10px] font-bold">
                                Follow-ups: {selectedHostTicket.followupCount}
                              </span>
                            </div>
                          </div>

                          {/* One-Click Document Mail Actions */}
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-black uppercase tracking-wide text-slate-600">
                              One-Click Document Mail to Client
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                disabled={hostActionBusy !== null}
                                onClick={() => void handleHostSendDoc('brochure_pdf')}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] hover:brightness-110 disabled:opacity-60 text-white py-2.5 px-3 text-xs font-black shadow-sm transition"
                              >
                                {hostActionBusy === 'brochure_pdf' ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <FileText className="w-3.5 h-3.5" />
                                )}
                                Send PDF
                              </button>
                              <button
                                type="button"
                                disabled={hostActionBusy !== null}
                                onClick={() => void handleHostSendDoc('price_list')}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#059669] hover:brightness-110 disabled:opacity-60 text-white py-2.5 px-3 text-xs font-black shadow-sm transition"
                              >
                                {hostActionBusy === 'price_list' ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <FileSpreadsheet className="w-3.5 h-3.5" />
                                )}
                                Send Price List
                              </button>
                            </div>
                          </div>

                          {/* Live Next Follow-Up Form (Saves directly to Super Admin) */}
                          <form
                            onSubmit={(e) => void handleHostSaveFollowup(e)}
                            className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
                          >
                            <p className="text-[11px] font-black uppercase tracking-wide text-[#13429A] flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5" /> Next Follow-Up (Saves to Super Admin)
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                  Follow-Up Date &amp; Time *
                                </label>
                                <input
                                  type="datetime-local"
                                  required
                                  value={followupAtInput}
                                  onChange={(e) => setFollowupAtInput(e.target.value)}
                                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                  Mode / Channel *
                                </label>
                                <select
                                  value={followupChannel}
                                  onChange={(e) =>
                                    setFollowupChannel(
                                      e.target.value as 'Call' | 'WhatsApp' | 'Email' | 'Live Meet' | 'Visit',
                                    )
                                  }
                                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold"
                                >
                                  <option value="Call">Call</option>
                                  <option value="WhatsApp">WhatsApp</option>
                                  <option value="Email">Email</option>
                                  <option value="Live Meet">Live Meet</option>
                                  <option value="Visit">Visit</option>
                                </select>
                              </div>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                Demo Notes / Next Follow-Up Details *
                              </label>
                              <textarea
                                rows={2}
                                required
                                value={followupNote}
                                onChange={(e) => setFollowupNote(e.target.value)}
                                placeholder="Client requirements, pricing discussion, next call agenda..."
                                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#13429A]"
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={hostActionBusy !== null}
                              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#13429A] hover:bg-[#0D3278] disabled:opacity-60 text-white py-2 text-xs font-black transition"
                            >
                              {hostActionBusy === 'followup' ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                              Save Follow-Up to Super Admin
                            </button>
                          </form>

                          {/* End Demo & Send Company Rating Mail */}
                          <button
                            type="button"
                            disabled={hostActionBusy !== null}
                            onClick={() => void handleHostCompleteDemo()}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-105 disabled:opacity-60 text-[#1E1046] py-2.5 px-3 text-xs font-black shadow transition"
                          >
                            {hostActionBusy === 'complete' ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Star className="w-4 h-4 fill-current" />
                            )}
                            End Demo &amp; Send Company Rating Mail
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <>
                  <div className="bg-white text-[#0B224B] rounded-2xl p-3.5 shadow-md flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-black">Participants ({orgRoster.length})</h4>
                      <div className="flex items-center gap-1.5">
                        {remotePeers.length > 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await moderateRoom('mute_all');
                              if (ok) setOrgActionBanner('Sabhi participants ko mute kar diya gaya hai.');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-extrabold"
                            title="Mute all participants"
                          >
                            <MicOff className="w-3 h-3" /> Mute All
                          </button>
                        )}
                        <button type="button" onClick={() => setOrgShowRightPanel(false)} className="text-slate-400 hover:text-slate-700">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={orgParticipantSearch}
                        onChange={(e) => setOrgParticipantSearch(e.target.value)}
                        placeholder="Search participant..."
                        className="w-full rounded-xl border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-[#13429A]"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[11px] font-extrabold">
                      {[
                        { id: 'all' as const, label: `All (${orgRoster.length})` },
                        { id: 'speakers' as const, label: 'Speakers' },
                        { id: 'host' as const, label: `Host (${orgRoster.filter((p) => p.isHost).length})` },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setOrgParticipantFilter(f.id)}
                          className={`py-1 rounded-lg transition ${
                            orgParticipantFilter === f.id ? 'bg-[#13429A] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                      {filteredOrgRoster.map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="grid w-7 h-7 rounded-full bg-blue-100 text-[#13429A] place-items-center text-[11px] font-black shrink-0">
                              {p.name.slice(0, 1)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-extrabold text-[#0B224B] truncate">
                                {p.name} {p.isHost && <span className="text-red-600 text-[10px]">(Host)</span>}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate">{p.role}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {p.mic ? <Mic className="w-3.5 h-3.5 text-emerald-600" /> : <MicOff className="w-3.5 h-3.5 text-slate-400" />}
                            {p.cam ? <Video className="w-3.5 h-3.5 text-[#13429A]" /> : <VideoOff className="w-3.5 h-3.5 text-slate-400" />}
                            {p.id !== 'self-host' && !p.isHost && (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await moderateRoom('mute', p.id);
                                    if (ok) setOrgActionBanner(`${p.name} ko mute kar diya gaya hai.`);
                                  }}
                                  className="p-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-700"
                                  title={`Mute ${p.name}`}
                                  aria-label={`Mute ${p.name}`}
                                >
                                  <MicOff className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await moderateRoom('kick', p.id);
                                    if (ok) setOrgActionBanner(`${p.name} ko meeting se remove kar diya gaya hai.`);
                                  }}
                                  className="p-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700"
                                  title={`Remove ${p.name}`}
                                  aria-label={`Remove ${p.name}`}
                                >
                                  <UserX className="w-3 h-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white text-[#0B224B] rounded-2xl p-3.5 shadow-md flex-1 flex flex-col">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                      <h4 className="text-sm font-black">Meeting Chat</h4>
                      <MessageSquare className="w-4 h-4 text-[#13429A]" />
                    </div>
                    <div className="flex-1 space-y-2.5 max-h-44 overflow-y-auto pr-1 mb-2.5">
                      {chatMessages.map((msg) => (
                        <div key={msg.id} className="text-xs">
                          <p className="font-extrabold text-[#0B224B]">
                            {msg.sender} <span className="text-[10px] font-medium text-slate-400">{msg.time}</span>
                          </p>
                          <p className="text-slate-700 leading-snug break-words">{renderChatText(msg.text)}</p>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 mb-2">
                      <button
                        type="button"
                        onClick={() => void sendRoomChat(`Join Live Meet: ${buildInviteUrl()}`)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#13429A] text-[10px] font-extrabold"
                      >
                        <Link2 className="w-3 h-3" /> Join Link
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendRoomChat(`Book Your Free ELTNOY Demo: ${window.location.origin}/book-demo`)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 text-[10px] font-extrabold"
                      >
                        <Link2 className="w-3 h-3" /> Book Demo
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendRoomChat(`ELTNOY ERP & LMS Pricing: ${window.location.origin}/pricing`)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-extrabold"
                      >
                        <Link2 className="w-3 h-3" /> Pricing
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 mb-2">
                      {QUICK_REACTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => void sendRoomChat(emoji)}
                          className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-sm transition"
                          title={`Send ${emoji}`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                    <form onSubmit={handleSendChat} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Type a message or paste URL..."
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:outline-none focus:border-[#13429A]"
                      />
                      <button
                        type="submit"
                        className="p-2 rounded-xl bg-[#13429A] hover:bg-[#0D3278] text-white"
                        aria-label="Send message"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>

                  <div className="bg-white text-[#0B224B] rounded-2xl p-3.5 shadow-md space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <h4 className="text-sm font-black flex items-center gap-1.5">
                        <ListChecks className="w-4 h-4 text-[#13429A]" /> Live Polls ({polls.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setPollQuestion('Kaunsa ELTNOY module sabse pehle chahiye?');
                          setPollOptionsText('ERP, LMS, Website, All-in-One');
                        }}
                        className="text-[10px] font-extrabold text-[#13429A] hover:underline"
                      >
                        Quick Preset
                      </button>
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const q = pollQuestion.trim();
                        const opts = pollOptionsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6);
                        if (!q || opts.length < 2 || pollBusy) return;
                        setPollBusy(true);
                        const ok = await sendPollAction({ action: 'create', question: q, options: opts });
                        setPollBusy(false);
                        if (ok) {
                          setPollQuestion('');
                          setOrgActionBanner('Live Poll sabhi participants ko bhej diya gaya hai!');
                        }
                      }}
                      className="space-y-1.5"
                    >
                      <input
                        type="text"
                        value={pollQuestion}
                        onChange={(e) => setPollQuestion(e.target.value)}
                        placeholder="Poll question..."
                        className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={pollOptionsText}
                        onChange={(e) => setPollOptionsText(e.target.value)}
                        placeholder="Options (comma separated)"
                        className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={pollBusy || !pollQuestion.trim()}
                        className="w-full rounded-xl bg-[#13429A] hover:bg-[#0D3278] disabled:opacity-50 text-white py-1.5 text-xs font-extrabold"
                      >
                        {pollBusy ? 'Launching...' : 'Launch Live Poll'}
                      </button>
                    </form>
                    {polls.length > 0 && (
                      <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                        {polls.map((poll) => {
                          const totalVotes = Object.keys(poll.votes).length;
                          return (
                            <div key={poll.id} className="rounded-xl border border-slate-200 p-2.5 text-xs space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-extrabold text-[#0B224B] leading-snug">{poll.question}</p>
                                {!poll.closed ? (
                                  <button
                                    type="button"
                                    onClick={() => void sendPollAction({ action: 'close', pollId: poll.id })}
                                    className="shrink-0 text-[10px] font-extrabold text-rose-600 hover:underline"
                                  >
                                    Close
                                  </button>
                                ) : (
                                  <span className="shrink-0 text-[10px] font-bold text-slate-400">Closed</span>
                                )}
                              </div>
                              {poll.options.map((opt, idx) => {
                                const count = Object.values(poll.votes).filter((v) => v === idx).length;
                                const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                                return (
                                  <div key={idx} className="space-y-0.5">
                                    <div className="flex justify-between text-[11px]">
                                      <span className="font-semibold text-slate-700">{opt}</span>
                                      <span className="font-mono font-bold text-[#13429A]">{count} ({pct}%)</span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                      <div className="h-full bg-[#13429A] rounded-full transition-all" style={{ width: `${pct}%` }} />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </aside>
          )}
        </div>

        <footer className="bg-slate-50 text-[#0B224B] px-4 py-3 border-t border-slate-200">
          <div className="max-w-7xl mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {[
              {
                title: 'Create Meeting',
                sub: 'Start a new live meeting',
                icon: PlusCircle,
                iconBg: 'bg-[#13429A]',
                onClick: () => {
                  const code = `ELT-LIVE-${Math.floor(1000 + Math.random() * 9000)}`;
                  setOrgMeetingCode(code);
                  setOrgSidebarTab('live');
                  setOrgActionBanner(`New live meeting started! Share code: ${code}`);
                },
              },
              {
                title: 'Schedule Meeting',
                sub: 'Plan for later',
                icon: Calendar,
                iconBg: 'bg-sky-600',
                onClick: () => setOrgSidebarTab('schedule'),
              },
              {
                title: 'Join with Code',
                sub: 'Enter meeting code',
                icon: Code2,
                iconBg: 'bg-indigo-600',
                onClick: () => setOrgJoinCodeModal(true),
              },
              {
                title: 'Demo CRM & Docs',
                sub: 'Send PDF / Price List',
                icon: Ticket,
                iconBg: 'bg-purple-700',
                onClick: () => {
                  setOrgShowRightPanel(true);
                  setOrgRightPanelTab('demo-crm');
                },
              },
              {
                title: 'Recordings',
                sub: 'View past meetings',
                icon: Play,
                iconBg: 'bg-pink-600',
                onClick: () => setOrgSidebarTab('recordings'),
              },
              {
                title: 'Reports',
                sub: 'Attendance & analytics',
                icon: BarChart3,
                iconBg: 'bg-emerald-600',
                onClick: () => setOrgSidebarTab('reports'),
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={card.onClick}
                  className="flex items-center gap-2.5 bg-white rounded-xl border border-slate-200 hover:border-[#13429A] px-3 py-2.5 text-left shadow-xs transition"
                >
                  <span className={`w-9 h-9 rounded-full ${card.iconBg} text-white flex items-center justify-center shrink-0`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-[#0B224B] truncate">{card.title}</p>
                    <p className="text-[10px] text-slate-500 truncate">{card.sub}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </footer>

        {orgJoinCodeModal && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white text-[#0B224B] rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h4 className="text-base font-black">Join Meeting with Code</h4>
                <button type="button" onClick={() => setOrgJoinCodeModal(false)}>
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <input
                type="text"
                value={orgJoinCodeInput}
                onChange={(e) => setOrgJoinCodeInput(e.target.value)}
                placeholder="Enter Code (e.g., ELT-MEET-2026)"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase"
              />
              <button
                type="button"
                onClick={() => {
                  if (orgJoinCodeInput.trim()) setOrgMeetingCode(orgJoinCodeInput.trim().toUpperCase());
                  setOrgJoinCodeModal(false);
                  setOrgSidebarTab('live');
                  setOrgActionBanner(`Connected to room ${orgJoinCodeInput.trim().toUpperCase() || orgMeetingCode}.`);
                }}
                className="w-full rounded-xl bg-[#13429A] hover:bg-[#0D3278] text-white py-2.5 text-sm font-extrabold"
              >
                Join Room
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // STAGE 3: ELTNOY EMPLOYEES / TRAINEE / DEMO ACCOUNT LIVE MEETING ROOM
  // =========================================================================
  if (view === 'participant-room') {
    const pRole = participantSession.role;
    const primaryRemotePeer =
      (pinnedPeerId ? remotePeers.find((p) => p.peerId === pinnedPeerId) : null)
      ?? remotePeers.find((p) => p.role === 'host')
      ?? remotePeers[0]
      ?? null;
    const extraRemotePeers = primaryRemotePeer
      ? remotePeers.filter((p) => p.peerId !== primaryRemotePeer.peerId)
      : [];
    const totalParticipantsCount = 1 + remotePeers.length;

    return (
      <div className="min-h-screen bg-gradient-to-b from-[#EEF5FF] to-[#E6F0FC] flex flex-col">
        <header className="bg-gradient-to-r from-[#0B2A6B] via-[#13429A] to-[#0A255E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b-4 border-sky-400">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-xl px-3 py-1 shadow">
              <BrandLogo compact />
            </div>
            <div className="flex items-center gap-2">
              <Video className="w-7 h-7 text-sky-300 shrink-0" />
              <div>
                <p className="text-sm sm:text-lg font-black leading-none">ELTNOY Live Meeting Room</p>
                <p className="text-xs font-extrabold text-amber-300 mt-0.5">
                  {activeDemoSession ? `Demo Ticket: ${activeDemoSession.ticketNumber}` : `${pRole.label} Session`}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-b from-[#2575E8] to-[#13429A] border border-sky-300/60 text-xs font-black text-white shadow">
              <User className="w-4 h-4" /> {pRole.portalLabel}
            </span>
            <div className="text-right leading-tight">
              <p className="text-xs sm:text-sm font-black">Welcome, {participantSession.name}</p>
              <p className="text-[11px] font-mono text-sky-200">
                {activeDemoSession ? `Mobile ID: ${activeDemoSession.mobileLoginId}` : `ID: ${participantSession.id}`}
              </p>
            </div>
          </div>
        </header>

        <div className="flex-1 max-w-[1440px] w-full mx-auto p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className={`${participantSidebarOpen ? 'lg:col-span-9' : 'lg:col-span-12'} bg-[#0A1936] rounded-2xl border-2 border-[#1B3B7A] p-3 flex flex-col gap-3 shadow-xl`}>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#112752] rounded-xl px-3 py-2 text-white">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600 text-[11px] font-black">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" /> Live Meet
                </span>
                <p className="text-xs sm:text-sm font-extrabold">
                  {activeDemoSession
                    ? `${activeDemoSession.orgName} — ELTNOY Live Product Demo`
                    : pRole.meetingTitle}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                <span className={`inline-flex items-center gap-1 ${
                  networkQuality === 'weak' ? 'text-rose-400' : networkQuality === 'fair' ? 'text-amber-300' : 'text-emerald-400'
                }`}>
                  <Signal className="w-3.5 h-3.5" />{' '}
                  {waitingForHost
                    ? 'Waiting for Host'
                    : roomConnected
                      ? `${networkQuality === 'weak' ? 'Weak' : networkQuality === 'fair' ? 'Fair' : 'Good'}${networkRttMs !== null ? ` (${networkRttMs}ms)` : ''}`
                      : 'Connecting...'}
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300 font-mono">
                  <Clock className="w-3.5 h-3.5" /> Slot Time Left: {formatDuration(remainingSeconds)}
                </span>
                <button
                  type="button"
                  onClick={handleLeaveMeeting}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold"
                >
                  <LogOut className="w-3.5 h-3.5" /> Leave Meet
                </button>
              </div>
            </div>

            {waitingForHost && (
              <div className="rounded-xl bg-indigo-500/20 border border-indigo-400/60 px-4 py-3.5 text-center text-white space-y-1">
                <p className="text-sm font-black text-indigo-200 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Waiting Room — Host Approval Pending
                </p>
                <p className="text-xs text-slate-200">
                  Host ko aapki join request mil gayi hai. Jaise hi Host <strong>Admit</strong> karenge, aap seedha live meeting me enter ho jayenge.
                </p>
              </div>
            )}
            {participantNotice && (
              <div className="rounded-xl bg-amber-500/20 border border-amber-400/60 px-3 py-2 text-xs font-bold text-amber-100 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0 text-amber-300" /> {participantNotice}</span>
                <button type="button" onClick={() => setParticipantNotice('')} className="hover:text-white" aria-label="Dismiss notice">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            {mediaError && (
              <div className="rounded-xl bg-rose-900/95 border border-rose-400/50 px-3 py-2 text-xs font-bold text-rose-100 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {mediaError}</span>
                <button type="button" onClick={() => setMediaError('')} className="hover:text-white" aria-label="Dismiss media error">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            {whiteboardOpen && !waitingForHost && (
              <LiveMeetWhiteboard
                strokes={whiteboardStrokes}
                canClear={false}
                onAddStroke={(stroke) => sendWhiteboardAction({ action: 'stroke', stroke })}
                onUndo={() => sendWhiteboardAction({ action: 'undo' })}
                onClear={async () => false}
                onClose={() => setWhiteboardOpen(false)}
              />
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
              {primaryRemotePeer ? (
                <RemoteVideoTile
                  peer={primaryRemotePeer}
                  highlight
                  pinned={pinnedPeerId === primaryRemotePeer.peerId}
                  onTogglePin={() => togglePinPeer(primaryRemotePeer.peerId)}
                />
              ) : (
                <div className="relative rounded-xl overflow-hidden border-2 border-dashed border-sky-400/40 bg-gradient-to-br from-[#122D63] to-[#0A1A3A] min-h-[250px] flex flex-col items-center justify-center p-6 text-center text-white">
                  <div className="grid h-20 w-20 place-items-center rounded-full bg-[#1D63D8] border-4 border-sky-300/60 text-2xl font-black shadow-lg animate-pulse">
                    ET
                  </div>
                  <p className="mt-3 text-base font-black">Waiting for ELTNOY Host...</p>
                  <p className="text-xs text-sky-200 mt-1 max-w-xs">
                    Room <span className="font-mono font-black text-amber-300">{activeRoomCode}</span> me connected hain. Jaise hi Admin Host join karenge, unka live video &amp; audio yahan start ho jayega.
                  </p>
                </div>
              )}

              <div className="relative rounded-xl overflow-hidden border-2 border-sky-400/70 bg-gradient-to-br from-[#152F60] to-[#0C1C3C] min-h-[250px] flex flex-col items-center justify-center text-center text-white">
                {screenSharing ? (
                  <video ref={screenVideoRef} autoPlay muted playsInline className="w-full h-full object-contain bg-black" />
                ) : camOn ? (
                  <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-full object-cover -scale-x-100" />
                ) : (
                  <div className="p-6">
                    <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-emerald-600 border-4 border-emerald-300/50 text-2xl font-black shadow-lg">
                      {participantSession.name.slice(0, 1).toUpperCase()}
                    </div>
                    <p className="mt-3 text-base font-black">{participantSession.name}</p>
                    <p className="text-xs text-blue-200 font-mono">{participantSession.id}</p>
                  </div>
                )}
                {handRaised && (
                  <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-amber-400 text-[#0B224B] text-[11px] font-black flex items-center gap-1">
                    <Hand className="w-3.5 h-3.5" /> Hand Raised
                  </span>
                )}
                <div className="absolute bottom-2.5 left-2.5 bg-black/70 text-white px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5">
                  <span className={`w-5 h-5 rounded-full ${micOn ? 'bg-emerald-500' : 'bg-red-600'} flex items-center justify-center`}>
                    {micOn ? <Mic className="w-3 h-3 text-white" /> : <MicOff className="w-3 h-3 text-white" />}
                  </span>
                  You ({pRole.shortRole})
                </div>
              </div>
            </div>

            {extraRemotePeers.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {extraRemotePeers.map((peer) => (
                  <RemoteVideoTile
                    key={peer.peerId}
                    peer={peer}
                    compact
                    pinned={pinnedPeerId === peer.peerId}
                    onTogglePin={() => togglePinPeer(peer.peerId)}
                  />
                ))}
              </div>
            )}
          </div>

          {participantSidebarOpen && (
            <aside className="lg:col-span-3 flex flex-col gap-3">
              {polls.length > 0 && (
                <div className="bg-white rounded-2xl border border-indigo-200 shadow-md overflow-hidden">
                  <div className="bg-gradient-to-r from-[#312E81] to-[#4F46E5] text-white px-4 py-2.5 flex items-center gap-2">
                    <ListChecks className="w-4 h-4 text-amber-300" />
                    <h4 className="text-sm font-black">Live Polls ({polls.length})</h4>
                  </div>
                  <div className="p-3 space-y-2.5 max-h-56 overflow-y-auto">
                    {polls.map((poll) => {
                      const totalVotes = Object.keys(poll.votes).length;
                      const myVote = poll.votes[myPeerId];
                      return (
                        <div key={poll.id} className="rounded-xl border border-slate-200 p-2.5 text-xs space-y-1.5">
                          <p className="font-extrabold text-[#0B224B] leading-snug">{poll.question}</p>
                          {poll.options.map((opt, idx) => {
                            const count = Object.values(poll.votes).filter((v) => v === idx).length;
                            const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                            const chosen = myVote === idx;
                            return (
                              <button
                                key={idx}
                                type="button"
                                disabled={poll.closed}
                                onClick={() => void sendPollAction({ action: 'vote', pollId: poll.id, optionIndex: idx })}
                                className={`w-full text-left rounded-lg border px-2.5 py-1.5 transition ${
                                  chosen
                                    ? 'border-[#13429A] bg-blue-50 text-[#0B224B]'
                                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                                }`}
                              >
                                <div className="flex justify-between text-[11px] font-bold">
                                  <span>{opt}</span>
                                  <span className="font-mono text-[#13429A]">{pct}%</span>
                                </div>
                                <div className="h-1.5 mt-1 rounded-full bg-slate-100 overflow-hidden">
                                  <div className="h-full bg-[#13429A] rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="bg-white rounded-2xl border border-blue-200 shadow-md overflow-hidden">
                <div className="bg-gradient-to-r from-[#0B2A6B] to-[#13429A] text-white px-4 py-2.5 flex items-center gap-2">
                  <Info className="w-4 h-4 text-sky-300" />
                  <h4 className="text-sm font-black">Meeting Information</h4>
                </div>
                <div className="p-4 space-y-2.5 text-xs text-[#0B224B]">
                  {activeDemoSession ? (
                    <>
                      <div className="flex items-center gap-2">
                        <Ticket className="w-4 h-4 text-purple-700 shrink-0" />
                        <span className="font-bold text-slate-600 w-16">Ticket:</span>
                        <span className="font-mono font-black text-purple-900">{activeDemoSession.ticketNumber}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#13429A] shrink-0" />
                        <span className="font-bold text-slate-600 w-16">Org:</span>
                        <span className="font-extrabold">{activeDemoSession.orgName}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#13429A] shrink-0" />
                        <span className="font-bold text-slate-600 w-16">Slot:</span>
                        <span className="font-extrabold">
                          {activeDemoSession.slotDate} · {activeDemoSession.slotLabel}
                        </span>
                      </div>
                      <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] font-semibold text-amber-900">
                        This Demo Account automatically locks after your booked slot ends.
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#13429A] shrink-0" />
                        <span className="font-bold text-slate-600 w-16">Date:</span>
                        <span className="font-extrabold">{new Date().toLocaleDateString('en-IN')}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-[#13429A] shrink-0" />
                        <span className="font-bold text-slate-600 w-16">Support:</span>
                        <span className="font-extrabold">IVR 08062180615</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-[#13429A] shrink-0" />
                        <span className="font-bold text-slate-600 w-16">Type:</span>
                        <span className="font-extrabold">{pRole.meetingType}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <FileText className="w-4 h-4 text-[#13429A] shrink-0 mt-0.5" />
                        <span className="font-bold text-slate-600 w-16 shrink-0">Purpose:</span>
                        <span className="font-extrabold">{pRole.meetingPurpose}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-blue-200 shadow-md overflow-hidden">
                <div className="bg-gradient-to-r from-[#0B2A6B] to-[#13429A] text-white px-4 py-2.5 flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-300" />
                  <h4 className="text-sm font-black">Participants ({totalParticipantsCount})</h4>
                </div>
                <div className="divide-y divide-slate-100 px-4 py-2 text-xs">
                  {[
                    ...remotePeers.map((p) => ({
                      key: p.peerId,
                      name: p.name,
                      tag: p.role === 'host' ? '(Host)' : '',
                      mic: p.micOn,
                      cam: p.camOn,
                    })),
                    {
                      key: 'self',
                      name: `You (${pRole.shortRole})`,
                      tag: '',
                      mic: micOn,
                      cam: camOn,
                    },
                  ].map((item) => (
                    <div key={item.key} className="py-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-blue-50 text-[#13429A] flex items-center justify-center shrink-0">
                          <User className="w-3.5 h-3.5" />
                        </span>
                        <span className="font-bold text-[#0B224B] truncate">
                          {item.name} {item.tag && <span className="text-rose-600 font-extrabold">{item.tag}</span>}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.mic ? <Mic className="w-3.5 h-3.5 text-emerald-600" /> : <MicOff className="w-3.5 h-3.5 text-red-500" />}
                        {item.cam ? <Video className="w-3.5 h-3.5 text-[#13429A]" /> : <VideoOff className="w-3.5 h-3.5 text-slate-400" />}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {participantChatOpen && (
                <div className="bg-white rounded-2xl border border-blue-200 shadow-md p-3.5 flex flex-col">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                    <h4 className="text-xs font-black text-[#0B224B]">Meeting Chat</h4>
                    <button type="button" onClick={() => setParticipantChatOpen(false)}>
                      <X className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  </div>
                  <div className="space-y-2 max-h-36 overflow-y-auto mb-2">
                    {chatMessages.map((msg) => (
                      <div key={msg.id} className="text-[11px]">
                        <p className="font-extrabold text-[#0B224B]">{msg.sender}</p>
                        <p className="text-slate-600 break-words">{renderChatText(msg.text)}</p>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 mb-2">
                    {QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => void sendRoomChat(emoji)}
                        className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-sm transition"
                        title={`Send ${emoji}`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={handleSendChat} className="flex gap-1.5">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Send message..."
                      className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <button type="submit" className="px-2.5 py-1.5 rounded-lg bg-[#13429A] text-white">
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              )}
            </aside>
          )}
        </div>

        <footer className="max-w-[1440px] w-full mx-auto px-3 sm:px-4 pb-4 space-y-2">
          {deviceMenuOpen && (
            <div className="rounded-2xl bg-[#0B224B] border border-sky-400/40 px-4 py-3 grid sm:grid-cols-3 gap-2.5 items-end text-xs shadow-xl text-white">
              <div>
                <label className="block text-[10px] font-bold text-sky-200 mb-1">Microphone</label>
                <select
                  value={selectedAudioDeviceId}
                  onChange={(e) => setSelectedAudioDeviceId(e.target.value)}
                  className="w-full rounded-lg bg-[#081530] border border-white/20 text-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">Default Microphone</option>
                  {audioDevices.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId}>
                      {d.label || `Microphone ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-sky-200 mb-1">Camera</label>
                <select
                  value={selectedVideoDeviceId}
                  onChange={(e) => setSelectedVideoDeviceId(e.target.value)}
                  className="w-full rounded-lg bg-[#081530] border border-white/20 text-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">Default Camera ({cameraFacingMode === 'user' ? 'Front' : 'Back'})</option>
                  {videoDevices.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId}>
                      {d.label || `Camera ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={flipCamera}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white px-3 py-1.5 text-xs font-extrabold"
                >
                  <SwitchCamera className="w-3.5 h-3.5" /> Flip Camera
                </button>
                <button
                  type="button"
                  onClick={() => setDeviceMenuOpen(false)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
                  aria-label="Close device settings"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
          <div className="bg-gradient-to-r from-[#0B224B] via-[#133A85] to-[#0B224B] rounded-full px-4 py-2.5 flex flex-wrap items-center justify-center gap-2.5 shadow-xl border border-white/15">
            <button
              type="button"
              onClick={() => setMicOn((v) => !v)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold transition ${
                micOn ? 'bg-emerald-600 text-white' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4 text-red-400" />}
              {micOn ? 'Mute' : 'Unmute'}
            </button>
            <button
              type="button"
              onClick={() => setCamOn((v) => !v)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold transition ${
                camOn ? 'bg-emerald-600 text-white' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              {camOn ? 'Stop Video' : 'Start Video'}
            </button>
            <button
              type="button"
              onClick={flipCamera}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold"
              title="Switch Front / Back Camera"
            >
              <SwitchCamera className="w-4 h-4" /> Flip
            </button>
            <button
              type="button"
              onClick={() => setDeviceMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-extrabold transition ${
                deviceMenuOpen ? 'bg-sky-500 text-white' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
              title="Select Microphone & Camera"
            >
              <Settings className="w-4 h-4" /> Devices
            </button>
            <button
              type="button"
              onClick={() => void toggleScreenShare()}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold transition ${
                screenSharing ? 'bg-emerald-600 text-white' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              <MonitorUp className="w-4 h-4" /> {screenSharing ? 'Stop Share' : 'Share Screen'}
            </button>
            <button
              type="button"
              onClick={() => setWhiteboardOpen((v) => !v)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-extrabold transition ${
                whiteboardOpen ? 'bg-sky-500 text-white' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
              title="Live Interactive Whiteboard"
            >
              <PenTool className="w-4 h-4" /> Board
              {whiteboardStrokes.length > 0 && !whiteboardOpen && (
                <span className="w-2 h-2 rounded-full bg-amber-400" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleLowDataMode}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-extrabold transition ${
                lowDataMode ? 'bg-amber-400 text-[#0B224B]' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
              title="Audio-Only / Low Bandwidth Mode"
            >
              {lowDataMode ? <WifiOff className="w-4 h-4" /> : <Signal className="w-4 h-4" />}
              {lowDataMode ? 'Low Data' : 'HD'}
            </button>
            <button
              type="button"
              onClick={() => setParticipantSidebarOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold"
            >
              <Users className="w-4 h-4" /> Participants ({totalParticipantsCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setParticipantSidebarOpen(true);
                setParticipantChatOpen((v) => !v);
              }}
              className="relative inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold"
            >
              <MessageSquare className="w-4 h-4" /> Chat
              {unreadChatCount > 0 && !participantChatOpen && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none">
                  {unreadChatCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setHandRaised((v) => !v)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold transition ${
                handRaised ? 'bg-amber-400 text-[#0B224B]' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              <Hand className="w-4 h-4" /> Raise Hand
            </button>
            <button
              type="button"
              onClick={handleLeaveMeeting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-black shadow"
            >
              <LogOut className="w-4 h-4" /> Leave Meet
            </button>
          </div>
        </footer>
      </div>
    );
  }

  // =========================================================================
  // STAGE 1: ELTNOY TECHNOLOGY LIVE MEET LOGIN GATEWAY
  // =========================================================================
  return (
    <div className="bg-gradient-to-b from-[#EEF5FF] via-white to-[#EAF2FC] min-h-screen flex flex-col">
      {/* Top ELTNOY Technology Bar */}
      <header className="bg-white border-b border-blue-100 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-extrabold text-[#0B2A6B] hover:bg-blue-100 transition"
            >
              <ArrowLeft className="h-4 w-4" /> Home
            </button>
            <BrandLogo />
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[#0B224B]">
            <a
              href="tel:08062180615"
              className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3.5 py-1.5 hover:bg-blue-100"
            >
              <Phone className="h-3.5 w-3.5 text-[#13429A]" />
              <span>IVR: 08062180615</span>
            </a>
            <a
              href="mailto:support@eltnoy.com"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-slate-50 border border-slate-200 px-3.5 py-1.5 hover:bg-slate-100"
            >
              <Mail className="h-3.5 w-3.5 text-[#13429A]" />
              <span>support@eltnoy.com</span>
            </a>
          </div>
        </div>
      </header>

      {/* Live Meeting Notice Ticker */}
      <div className="max-w-7xl w-full mx-auto px-4 pt-4">
        <div className="bg-white rounded-full border border-blue-200 shadow-sm px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#0B2A6B] to-[#1D63D8] text-white text-xs font-extrabold shrink-0">
              <Volume2 className="w-3.5 h-3.5" /> Live Meeting Notice
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              {ELTNOY_NOTICE_ITEMS.map((item, idx) => (
                <div
                  key={item.title}
                  className={`flex items-center gap-1.5 ${idx === tickerIndex ? 'opacity-100' : 'hidden md:flex opacity-85'}`}
                >
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${item.badgeClass}`}>
                    {item.badge}
                  </span>
                  <span className="font-extrabold text-[#0B224B]">{item.title}</span>
                  <span className="text-[11px] text-slate-600 hidden xl:inline">({item.meta})</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setTickerIndex((i) => (i - 1 + ELTNOY_NOTICE_ITEMS.length) % ELTNOY_NOTICE_ITEMS.length)}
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
              onClick={() => setTickerIndex((i) => (i + 1) % ELTNOY_NOTICE_ITEMS.length)}
              className="w-7 h-7 rounded-full border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700"
              aria-label="Next notice"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main 3-Column Gateway Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT CARD: Organization / Host Login */}
        <div className="lg:col-span-4 bg-gradient-to-b from-[#EAF4FF] via-white to-white rounded-3xl border-2 border-blue-200 shadow-lg p-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-16 h-16 bg-gradient-to-bl from-[#1D63D8] to-transparent opacity-80 rounded-bl-full" />
          <div className="flex items-start gap-3 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-[#0B2A6B] text-white flex items-center justify-center shrink-0 shadow">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black text-[#0B224B] leading-tight">Organization / Host Login</h2>
              <p className="text-xs font-semibold text-slate-600 mt-1">
                For ELTNOY Admins, Product Hosts, Demo Presenters &amp; Meeting Organizers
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
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-900">
                {orgHelpNote}
              </div>
            )}

            <div>
              <label className="sr-only">Host ID / Official Email</label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orgLoginId}
                  onChange={(e) => setOrgLoginId(e.target.value)}
                  placeholder="Host ID / Official Email"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-3 text-sm font-medium text-[#0B224B] focus:outline-none focus:border-[#13429A] focus:ring-2 focus:ring-blue-100"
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
                  placeholder="Password"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-10 py-3 text-sm font-medium text-[#0B224B] focus:outline-none focus:border-[#13429A] focus:ring-2 focus:ring-blue-100"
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
                  className="rounded border-slate-300 text-[#13429A]"
                />
                Remember Me
              </label>
              <button
                type="button"
                onClick={() =>
                  setOrgHelpNote(
                    'Enter your ELTNOY Host ID or official email & password to launch the Host Live Meet & Demo CRM console. Need help? Call 08062180615.',
                  )
                }
                className="font-bold text-[#13429A] hover:underline"
              >
                Forgot Password?
              </button>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B2A6B] to-[#1D63D8] hover:brightness-105 text-white py-3 text-sm font-black shadow-md transition"
            >
              <LogIn className="w-4 h-4" /> Login as Host
            </button>
          </form>
        </div>

        {/* CENTER COLUMN: ELTNOY Branding + Meeting Room Badge + Feature Highlights */}
        <div className="lg:col-span-4 flex flex-col items-center text-center pt-2">
          <div className="rounded-2xl bg-white border border-blue-100 px-5 py-3 shadow-sm">
            <BrandLogo />
          </div>
          <h1 className="mt-4 text-2xl sm:text-3xl font-black text-[#0B224B] tracking-tight">
            ELTNOY Live Meet
          </h1>
          <p className="text-xs font-bold text-[#13429A] mt-1">
            Secure HD Video Conferencing · Time-Slotted Product Demos · Team Rooms
          </p>

          <div className="mt-3 inline-flex items-center gap-2 px-6 py-2 rounded-full bg-gradient-to-r from-[#DC2626] to-[#EA580C] text-white text-sm font-black shadow-md">
            <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
            <Video className="w-4 h-4" /> Live Meeting Room
          </div>

          <div className="grid grid-cols-3 gap-3 mt-6 w-full">
            {[
              { label: 'Eltnoy Employees', desc: 'Daily Sync & Ops', icon: Briefcase, bg: 'bg-blue-100 text-[#13429A]' },
              { label: 'Trainee Sessions', desc: 'Mentorship & LMS', icon: GraduationCap, bg: 'bg-indigo-100 text-indigo-700' },
              { label: 'Demo Account', desc: 'Time-Slotted Demo', icon: Sparkles, bg: 'bg-emerald-100 text-emerald-700' },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.label}
                  className="flex flex-col items-center gap-1.5 rounded-2xl border border-blue-100 bg-white p-3.5 shadow-xs"
                >
                  <span className={`w-10 h-10 rounded-full ${feat.bg} flex items-center justify-center`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-extrabold text-[#0B224B] leading-tight">{feat.label}</span>
                  <span className="text-[10px] text-slate-500">{feat.desc}</span>
                </div>
              );
            })}
          </div>

          <div className="mt-5 w-full rounded-2xl border border-blue-200 bg-gradient-to-br from-[#0B2A6B] via-[#13429A] to-[#1D63D8] p-5 text-white shadow-md text-left">
            <p className="text-xs font-extrabold uppercase tracking-wider text-sky-200">Need a Free Product Demo?</p>
            <p className="mt-1 text-sm font-bold leading-snug">
              Verify your Email via OTP, choose your time slot, and your Mobile Number becomes your Demo Account Login ID.
            </p>
            <button
              type="button"
              onClick={onEnquiry}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-black text-[#0B2A6B] hover:bg-blue-50 transition"
            >
              Book a Free Demo Slot
            </button>
          </div>
        </div>

        {/* RIGHT CARD: Eltnoy Employees / Trainee / Demo Account Login */}
        <div className="lg:col-span-4 bg-white rounded-3xl border-2 border-[#13429A] shadow-lg overflow-hidden">
          <div className="bg-gradient-to-r from-[#0B2A6B] via-[#13429A] to-[#1D63D8] text-white px-5 py-4 flex items-center gap-3">
            <Users className="w-8 h-8 shrink-0 text-sky-200" />
            <h2 className="text-sm sm:text-base font-black leading-snug">
              Eltnoy Employees / Trainee / Demo Account Login
            </h2>
          </div>

          <form onSubmit={(e) => void handleParticipantLogin(e)} className="p-5 space-y-4">
            <div className="text-center">
              <span className="inline-block px-4 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs font-extrabold text-[#0B2A6B]">
                Select Your Login Type
              </span>
            </div>

            {participantLoginError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2.5 text-xs font-bold text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{participantLoginError}</span>
              </div>
            )}
            {participantHelpNote && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-900">
                {participantHelpNote}
              </div>
            )}

            <div className="space-y-2.5">
              {ELTNOY_MEET_ROLES.map((role) => {
                const active = selectedRole === role.id;
                return (
                  <label
                    key={role.id}
                    className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border cursor-pointer transition ${
                      role.rowBg
                    } ${active ? `ring-2 ${role.activeRing}` : 'hover:brightness-95'}`}
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="eltnoyLiveMeetRole"
                        checked={active}
                        onChange={() => {
                          setSelectedRole(role.id);
                          setParticipantLoginError('');
                          setParticipantHelpNote('');
                        }}
                        className="w-4 h-4 accent-[#13429A]"
                      />
                      <UserCheck className={`w-4 h-4 shrink-0 ${role.iconColor}`} />
                      <span className="text-sm font-extrabold text-[#0B224B]">
                        {role.label}
                      </span>
                    </span>
                    {role.id === 'demo' && (
                      <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-black text-white">
                        Slot Only
                      </span>
                    )}
                  </label>
                );
              })}
            </div>

            <div className="space-y-2.5 pt-1">
              <div className="relative">
                {selectedRole === 'demo' ? (
                  <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                ) : (
                  <IdCard className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                )}
                <input
                  type="text"
                  value={participantIdInput}
                  onChange={(e) => setParticipantIdInput(e.target.value)}
                  placeholder={activeRoleConfig.placeholder}
                  className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-3 text-sm font-semibold text-[#0B224B] focus:outline-none focus:border-[#13429A] focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {selectedRole === 'demo' && (
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={demoPinInput}
                    onChange={(e) => setDemoPinInput(e.target.value)}
                    placeholder="6-Digit Demo PIN (optional if from confirmation email)"
                    className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-semibold text-[#0B224B] focus:outline-none focus:border-[#13429A] focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              )}
            </div>

            {selectedRole === 'demo' && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[11px] font-semibold text-emerald-900 space-y-1.5">
                <p>
                  <strong>Strict Time-Slot Access:</strong> Your Demo Account opens strictly during your booked time slot — neither before nor after expiry.
                </p>
                <button
                  type="button"
                  onClick={onEnquiry}
                  className="font-extrabold text-[#13429A] underline hover:text-[#0B2A6B]"
                >
                  New user? Register &amp; book your Demo Slot →
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={demoLoginBusy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B2A6B] to-[#1D63D8] hover:brightness-105 disabled:opacity-60 text-white py-3 text-sm font-black shadow-md transition"
            >
              {demoLoginBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              {selectedRole === 'demo' ? 'Open Demo Account' : 'Login to Live Meet'}
            </button>
            <button
              type="button"
              onClick={() => setGreenRoomOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-[#0B2A6B] py-2.5 text-xs font-extrabold transition"
            >
              <Video className="w-4 h-4 text-[#13429A]" /> Test Camera &amp; Mic (Green Room Preview)
            </button>

            <div className="text-center">
              <button
                type="button"
                onClick={() =>
                  setParticipantHelpNote(
                    selectedRole === 'demo'
                      ? 'Use the 10-digit Mobile Number you registered during Demo Booking. Demo details & PIN are sent to your verified email.'
                      : `Example ${activeRoleConfig.label} ID: ${activeRoleConfig.sampleId}. For ID assistance contact HR / Support at 08062180615.`,
                  )
                }
                className="text-xs font-bold text-[#13429A] hover:underline"
              >
                {selectedRole === 'demo' ? 'Need help with Demo Account?' : `Forgot ${activeRoleConfig.shortRole} ID?`}
              </button>
            </div>
          </form>
        </div>
      </main>

      {/* Bottom Quick Strip */}
      <footer className="bg-white border-t-4 border-[#13429A] mt-4">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3 text-xs font-extrabold text-[#0B224B]">
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={onHome} className="inline-flex items-center gap-1.5 hover:text-[#13429A]">
              <ArrowLeft className="w-4 h-4 text-[#13429A]" /> Back to ELTNOY Home
            </button>
            <button type="button" onClick={onEnquiry} className="inline-flex items-center gap-1.5 hover:text-[#13429A]">
              <Calendar className="w-4 h-4 text-emerald-600" /> Schedule Product Demo
            </button>
            <a href="tel:08062180615" className="inline-flex items-center gap-1.5 hover:text-[#13429A]">
              <Headphones className="w-4 h-4 text-blue-600" /> IVR Support: 08062180615
            </a>
            <a href="mailto:support@eltnoy.com" className="inline-flex items-center gap-1.5 hover:text-[#13429A]">
              <HelpCircle className="w-4 h-4 text-amber-600" /> support@eltnoy.com
            </a>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            © {new Date().getFullYear()} ELTNOY Technology
          </span>
        </div>
      </footer>
      <LiveMeetGreenRoomModal
        open={greenRoomOpen}
        initialMicOn={micOn}
        initialCamOn={camOn}
        confirmLabel="Save Devices & Ready to Join"
        onConfirm={({ micOn: m, camOn: c, audioDeviceId, videoDeviceId }) => {
          setMicOn(m);
          setCamOn(c);
          setSelectedAudioDeviceId(audioDeviceId);
          setSelectedVideoDeviceId(videoDeviceId);
          setGreenRoomOpen(false);
        }}
        onClose={() => setGreenRoomOpen(false)}
      />
    </div>
  );
};

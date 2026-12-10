import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
  LayoutGrid,
  Link2,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  Pause,
  Phone,
  Pin,
  Play,
  PlusCircle,
  Radio,
  Search,
  Send,
  Square,
  Trash2,
  Trophy,
  User,
  UserCheck,
  Users,
  Video,
  VideoOff,
  Volume2,
  Wifi,
  X,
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

interface ScheduledMeeting {
  id: string;
  title: string;
  date: string;
  time: string;
  code: string;
  status: 'LIVE' | 'Scheduled';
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

interface RecordingItem {
  id: string;
  title: string;
  roomCode: string;
  recordedAt: string;
  durationLabel: string;
  sizeLabel: string;
  blobUrl?: string;
}

interface AttendanceEntry {
  id: string;
  name: string;
  role: string;
  joinedAt: string;
  status: 'Present' | 'Host' | 'Panelist';
  handRaised?: boolean;
}

type SyncEvent =
  | { type: 'chat'; message: ChatMessage }
  | { type: 'poll-create'; poll: LivePoll }
  | { type: 'poll-vote'; pollId: string; optionId: string }
  | { type: 'hand-raise'; name: string; raised: boolean }
  | { type: 'participant-join'; entry: AttendanceEntry }
  | { type: 'room-update'; title: string; code: string };

const LIVE_MEET_ROLES: readonly LiveMeetRoleConfig[] = [
  {
    id: 'member',
    label: 'Member Login',
    shortRole: 'Member',
    portalLabel: 'Member Portal',
    placeholder: 'Enter Your Member ID',
    sampleId: 'GI-M000125',
    meetingTitle: 'Monthly Member Review & Welfare Briefing',
    meetingType: 'Member Interaction',
    meetingPurpose: 'Annual Welfare & Membership Briefing',
    rowBg: 'bg-emerald-50/90 border-emerald-200',
    activeRing: 'ring-emerald-500 bg-emerald-100/80',
    iconColor: 'text-emerald-700',
  },
  {
    id: 'volunteer',
    label: 'Volunteer Login',
    shortRole: 'Volunteer',
    portalLabel: 'Volunteer Portal',
    placeholder: 'Enter Your Volunteer ID',
    sampleId: 'GI-VOL0248',
    meetingTitle: 'Volunteer Orientation – Field Coordination Meet',
    meetingType: 'Volunteer Orientation',
    meetingPurpose: 'Field Drive & Community Outreach Planning',
    rowBg: 'bg-orange-50/90 border-orange-200',
    activeRing: 'ring-orange-500 bg-orange-100/80',
    iconColor: 'text-orange-600',
  },
  {
    id: 'employee',
    label: 'Employee Login',
    shortRole: 'Employee',
    portalLabel: 'Employee Portal',
    placeholder: 'Enter Your Employee ID',
    sampleId: 'GI-EMP0104',
    meetingTitle: 'Staff Operations & Project Sync',
    meetingType: 'Employee Review',
    meetingPurpose: 'District Program Execution & KPI Review',
    rowBg: 'bg-sky-50/90 border-sky-200',
    activeRing: 'ring-sky-500 bg-sky-100/80',
    iconColor: 'text-sky-700',
  },
  {
    id: 'internship',
    label: 'Internship Trainee Login',
    shortRole: 'Trainee',
    portalLabel: 'Trainee Portal',
    placeholder: 'Enter Your Trainee ID',
    sampleId: 'GI-INT0319',
    meetingTitle: 'Internship Mentorship & Assessment Meet',
    meetingType: 'Internship Review',
    meetingPurpose: 'Weekly Project Evaluation & Mentorship',
    rowBg: 'bg-purple-50/90 border-purple-200',
    activeRing: 'ring-purple-500 bg-purple-100/80',
    iconColor: 'text-purple-700',
  },
  {
    id: 'interviewer',
    label: 'Interviewer Login',
    shortRole: 'Interviewer',
    portalLabel: 'Interviewer Portal',
    placeholder: 'Enter Your Interviewer ID',
    sampleId: 'GI-PNL0012',
    meetingTitle: 'Selection Panel – Candidate Evaluation',
    meetingType: 'Panel Interview',
    meetingPurpose: 'Volunteer & Scholarship Selection Panel',
    rowBg: 'bg-pink-50/90 border-pink-200',
    activeRing: 'ring-pink-500 bg-pink-100/80',
    iconColor: 'text-pink-600',
  },
  {
    id: 'candidate',
    label: 'Candidate Login',
    shortRole: 'Candidate',
    portalLabel: 'Candidate Portal',
    placeholder: 'Enter Your Candidate ID',
    sampleId: 'GINDC026541',
    meetingTitle: 'Volunteer Orientation – Candidate Interaction',
    meetingType: 'Candidate Interaction',
    meetingPurpose: 'Volunteer Selection Interview',
    rowBg: 'bg-blue-50/90 border-blue-200',
    activeRing: 'ring-blue-500 bg-blue-100/80',
    iconColor: 'text-blue-700',
  },
];

const NOTICE_ITEMS = [
  {
    badge: 'LIVE NOW',
    badgeClass: 'bg-red-600 text-white',
    title: 'Ongoing Live Meet : Monthly Review Meeting',
    meta: 'Active Room • Code: GI-MEET-2026',
  },
  {
    badge: 'Upcoming Live Meet',
    badgeClass: 'bg-[#087A35] text-white',
    title: 'Scholarship Program Briefing',
    meta: '12 Dec 2026 | 04:00 PM',
  },
  {
    badge: 'Upcoming Meet',
    badgeClass: 'bg-indigo-700 text-white',
    title: 'Volunteer Orientation',
    meta: '15 Dec 2026 | 11:00 AM',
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

  // Ticker state
  const [tickerPaused, setTickerPaused] = useState(false);
  const [tickerIndex, setTickerIndex] = useState(0);

  // Left Card: Organization Login
  const [orgLoginId, setOrgLoginId] = useState('');
  const [orgPassword, setOrgPassword] = useState('');
  const [showOrgPassword, setShowOrgPassword] = useState(false);
  const [rememberOrg, setRememberOrg] = useState(true);
  const [orgLoginError, setOrgLoginError] = useState('');
  const [orgHelpNote, setOrgHelpNote] = useState('');

  // Right Card: Participant Login
  const [selectedRole, setSelectedRole] = useState<LiveMeetRoleId>('member');
  const [participantIdInput, setParticipantIdInput] = useState('');
  const [participantLoginError, setParticipantLoginError] = useState('');
  const [participantHelpNote, setParticipantHelpNote] = useState('');
  const [verifyingParticipant, setVerifyingParticipant] = useState(false);
  const [highlightParticipantCard, setHighlightParticipantCard] = useState(false);
  const participantInputRef = useRef<HTMLInputElement | null>(null);
  const participantCardRef = useRef<HTMLDivElement | null>(null);

  // Deep-link invited room code (?page=live-meet&room=CODE)
  const [invitedRoomCode, setInvitedRoomCode] = useState<string>('');

  // Active session info
  const [orgSessionUser, setOrgSessionUser] = useState({
    name: org.managerName || 'Director',
    designation: org.managerDesignation || 'Director',
    orgId: org.registrationNumber || 'ORG-ADMIN',
  });
  const [participantSession, setParticipantSession] = useState<{
    role: LiveMeetRoleConfig;
    id: string;
    name: string;
    photoUrl?: string;
  }>({
    role: LIVE_MEET_ROLES[5],
    id: 'GINDC026541',
    name: 'Rahul Sharma',
  });

  // Organization Room state
  const [orgSidebarTab, setOrgSidebarTab] = useState<'live' | 'schedule' | 'meetings' | 'attendings' | 'attendance' | 'reports'>('live');
  const [orgParticipantFilter, setOrgParticipantFilter] = useState<'all' | 'speakers' | 'host'>('all');
  const [orgParticipantSearch, setOrgParticipantSearch] = useState('');
  const [orgShowRightPanel, setOrgShowRightPanel] = useState(true);
  const [orgLiveStreamOn, setOrgLiveStreamOn] = useState(false);
  const [orgMeetingCode, setOrgMeetingCode] = useState('GI-MEET-2026');
  const [activeMeetingTitle, setActiveMeetingTitle] = useState('NGO Monthly Review Meeting');
  const [orgJoinCodeModal, setOrgJoinCodeModal] = useState(false);
  const [orgJoinCodeInput, setOrgJoinCodeInput] = useState('');
  const [orgActionBanner, setOrgActionBanner] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [orgScheduledMeetings, setOrgScheduledMeetings] = useState<ScheduledMeeting[]>([
    { id: 'm1', title: 'NGO Monthly Review Meeting', date: '10 Dec 2026', time: '10:00 AM', code: 'GI-MEET-2026', status: 'LIVE' },
    { id: 'm2', title: 'Scholarship Program Briefing', date: '12 Dec 2026', time: '04:00 PM', code: 'GI-SCH-2026', status: 'Scheduled' },
    { id: 'm3', title: 'Volunteer Orientation', date: '15 Dec 2026', time: '11:00 AM', code: 'GI-VOL-2026', status: 'Scheduled' },
  ]);
  const [newSchedTitle, setNewSchedTitle] = useState('');
  const [newSchedDate, setNewSchedDate] = useState('2026-12-18');
  const [newSchedTime, setNewSchedTime] = useState('11:00');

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
  const [remainingSeconds, setRemainingSeconds] = useState(1800); // 30:00

  // Recording (MediaRecorder)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordings, setRecordings] = useState<RecordingItem[]>([
    {
      id: 'rec-sample-1',
      title: 'Previous Monthly Review Briefing (Archive)',
      roomCode: 'GI-MEET-2025',
      recordedAt: '01 Dec 2026 • 10:00 AM',
      durationLabel: '00:42:18',
      sizeLabel: 'Cloud Archive',
    },
  ]);
  const [previewRecording, setPreviewRecording] = useState<RecordingItem | null>(null);

  // Interactive Polls
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [newPollQuestion, setNewPollQuestion] = useState('');
  const [newPollOptions, setNewPollOptions] = useState(['Yes, proceed', 'Need more discussion', 'Schedule follow-up']);
  const [polls, setPolls] = useState<LivePoll[]>([
    {
      id: 'poll-1',
      question: 'Which outreach camp should we prioritize next week?',
      active: true,
      createdBy: org.managerName || 'Host',
      options: [
        { id: 'opt-1', label: 'Free Health & Eye Checkup Camp', votes: 18 },
        { id: 'opt-2', label: 'Rural Scholarship Registration Drive', votes: 29 },
        { id: 'opt-3', label: 'Women Skill Development Workshop', votes: 14 },
      ],
    },
  ]);
  const [votedPolls, setVotedPolls] = useState<Record<string, string>>({});

  // Attendance register
  const [attendanceList, setAttendanceList] = useState<AttendanceEntry[]>([
    { id: 'att-host', name: org.managerName || 'Director', role: org.managerDesignation || 'Director', joinedAt: '10:00 AM', status: 'Host' },
    { id: 'att-1', name: 'Dr. Neha Sharma', role: 'Vice President', joinedAt: '10:02 AM', status: 'Panelist' },
    { id: 'att-2', name: 'Rakesh Verma', role: 'Program Head', joinedAt: '10:03 AM', status: 'Panelist' },
    { id: 'att-3', name: 'Priya Singh', role: 'Project Manager', joinedAt: '10:05 AM', status: 'Panelist' },
    { id: 'att-4', name: 'Amit Chauhan', role: 'Volunteer Coordinator', joinedAt: '10:06 AM', status: 'Panelist' },
  ]);
  const [attendanceSearch, setAttendanceSearch] = useState('');

  // Chat messages
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    { id: 'c1', sender: 'Suman Gupta', time: '10:15 AM', text: 'Please share the project report.' },
    { id: 'c2', sender: 'Rohit Meena', time: '10:17 AM', text: 'Next meeting date?' },
    { id: 'c3', sender: 'Anita Joshi', time: '10:18 AM', text: 'The scholarship campaign is ready. We can launch next week.' },
  ]);

  // Media refs
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioRafRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingStartSecRef = useRef<number>(0);
  const broadcastRef = useRef<BroadcastChannel | null>(null);

  const activeRoleConfig = useMemo(
    () => LIVE_MEET_ROLES.find((r) => r.id === selectedRole) ?? LIVE_MEET_ROLES[0],
    [selectedRole],
  );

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
      setOrgMeetingCode(roomParam);
    }
  }, [rememberKey]);

  // BroadcastChannel real-time cross-tab sync between Host & Participant tabs
  const postSync = useCallback((event: SyncEvent) => {
    try {
      broadcastRef.current?.postMessage(event);
    } catch {
      // Channel closed or unavailable
    }
  }, []);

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
      } else if (msg.type === 'room-update') {
        setActiveMeetingTitle(msg.title);
        setOrgMeetingCode(msg.code);
      }
    };
    return () => {
      channel.close();
      broadcastRef.current = null;
    };
  }, [org.siteSlug]);

  // Gateway ticker auto-rotate
  useEffect(() => {
    if (tickerPaused || view !== 'gateway') return;
    const timer = window.setInterval(() => {
      setTickerIndex((i) => (i + 1) % NOTICE_ITEMS.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [tickerPaused, view]);

  // Meeting timers
  useEffect(() => {
    if (view === 'gateway') return;
    const timer = window.setInterval(() => {
      if (view === 'org-room') setElapsedSeconds((s) => s + 1);
      if (view === 'participant-room') setRemainingSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [view]);

  // Recording timer
  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  // Real Camera stream management (never leaves a black box on permission failure)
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

  // Re-attach camera stream if video element mounts after stream became live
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
        setMediaNotice('Microphone permission denied or unavailable. Unmute after allowing mic access in browser settings.');
      });

    return () => {
      cancelled = true;
      stopMic();
    };
  }, [micOn, view]);

  // Attach screen-share stream to screenVideoRef whenever screenSharing turns on
  useEffect(() => {
    if (screenSharing && screenStreamRef.current && screenVideoRef.current) {
      screenVideoRef.current.srcObject = screenStreamRef.current;
      screenVideoRef.current.play().catch(() => undefined);
    }
  }, [screenSharing, orgSidebarTab, view]);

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

  // Real browser MediaRecorder (Start / Stop Recording)
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  const handleToggleRecording = () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setMediaNotice('Browser recording (MediaRecorder) is not supported on this device.');
      return;
    }
    const tracks: MediaStreamTrack[] = [];
    if (screenStreamRef.current) {
      tracks.push(...screenStreamRef.current.getVideoTracks());
    } else if (camStreamRef.current) {
      tracks.push(...camStreamRef.current.getVideoTracks());
    }
    if (micStreamRef.current) {
      tracks.push(...micStreamRef.current.getAudioTracks());
    }
    if (tracks.length === 0) {
      setMediaNotice('Please turn ON Camera, Microphone, or Share Screen before starting recording.');
      return;
    }
    try {
      const combined = new MediaStream(tracks);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(combined, { mimeType }) : new MediaRecorder(combined);
      recordedChunksRef.current = [];
      recordingStartSecRef.current = 0;
      setRecordingSeconds(0);
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: mimeType || 'video/webm' });
        const blobUrl = URL.createObjectURL(blob);
        const dur = formatDuration(recordingStartSecRef.current || 1);
        const newRec: RecordingItem = {
          id: `rec-${Date.now()}`,
          title: `${activeMeetingTitle} (${orgMeetingCode})`,
          roomCode: orgMeetingCode,
          recordedAt: `Today • ${formatTimeNow()}`,
          durationLabel: dur,
          sizeLabel: formatBytes(blob.size),
          blobUrl,
        };
        setRecordings((prev) => [newRec, ...prev]);
        setOrgActionBanner(`Recording saved (${dur}, ${newRec.sizeLabel}) — open Recordings tab to play or download.`);
      };
      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setMediaNotice('');
      setOrgActionBanner('Recording started. Click Stop REC anytime to save .webm video.');
    } catch {
      setMediaNotice('Could not start recording with the current media tracks.');
    }
  };

  useEffect(() => {
    recordingStartSecRef.current = recordingSeconds;
  }, [recordingSeconds]);

  // Clean up all streams on unmount
  useEffect(() => {
    return () => {
      stopScreenShare();
      stopRecording();
    };
  }, [stopScreenShare, stopRecording]);

  const handleCopyInviteLink = async (codeOverride?: string) => {
    const code = codeOverride || orgMeetingCode;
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

  const handleOrgLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setOrgLoginError('');
    const idVal = orgLoginId.trim();
    const passVal = orgPassword.trim();
    if (!idVal) {
      setOrgLoginError('Please enter your Organization ID / Registration No.');
      return;
    }
    if (!passVal) {
      setOrgLoginError('Please enter your Password.');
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
    const hostName = org.managerName || org.orgName;
    const hostDesig = org.managerDesignation || 'Director';
    setOrgSessionUser({
      name: hostName,
      designation: hostDesig,
      orgId: idVal,
    });
    setAttendanceList((prev) => [
      { id: 'att-host', name: hostName, role: hostDesig, joinedAt: formatTimeNow(), status: 'Host' },
      ...prev.filter((a) => a.id !== 'att-host'),
    ]);
    setElapsedSeconds(0);
    setMicOn(false);
    setCamOn(false);
    setMediaNotice('');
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

    let resolvedName = `${activeRoleConfig.shortRole} (${rawId.toUpperCase()})`;
    let resolvedPhoto: string | undefined;

    if (activeRoleConfig.id === 'member' && org.siteSlug) {
      setVerifyingParticipant(true);
      try {
        const res = await fetch(
          `/api/ngo/${encodeURIComponent(org.siteSlug)}/memberships/verify?code=${encodeURIComponent(rawId)}`,
        );
        if (res.ok) {
          const data = (await res.json()) as { member?: { applicantName?: string; photoDataUrl?: string } };
          if (data.member?.applicantName) {
            resolvedName = data.member.applicantName;
            resolvedPhoto = data.member.photoDataUrl || undefined;
          }
        }
      } catch {
        // Fallback to entered ID if offline
      } finally {
        setVerifyingParticipant(false);
      }
    } else if (activeRoleConfig.id === 'candidate' && rawId.toUpperCase() === 'GINDC026541') {
      resolvedName = 'Rahul Sharma';
    }

    const cleanId = rawId.toUpperCase();
    setParticipantSession({
      role: activeRoleConfig,
      id: cleanId,
      name: resolvedName,
      photoUrl: resolvedPhoto,
    });
    const newEntry: AttendanceEntry = {
      id: `att-${cleanId}-${Date.now()}`,
      name: resolvedName,
      role: `${activeRoleConfig.shortRole} • ${cleanId}`,
      joinedAt: formatTimeNow(),
      status: 'Present',
    };
    setAttendanceList((prev) => [...prev, newEntry]);
    postSync({ type: 'participant-join', entry: newEntry });
    setRemainingSeconds(1800);
    setMicOn(false);
    setCamOn(false);
    setMediaNotice('');
    setView('participant-room');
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
    downloadTextFile(`ngo-attendance-${orgMeetingCode.toLowerCase()}.csv`, [header, ...rows].join('\n'), 'text/csv;charset=utf-8');
    setOrgActionBanner(`Attendance CSV exported (${attendanceList.length} records).`);
  };

  const handleDownloadReport = () => {
    const lines = [
      `${org.orgName} — Live Meet Session Report`,
      `Meeting Title: ${activeMeetingTitle}`,
      `Room Code: ${orgMeetingCode}`,
      `Host: ${orgSessionUser.name} (${orgSessionUser.designation})`,
      `Elapsed Duration: ${formatDuration(elapsedSeconds)}`,
      `Participants Recorded: ${attendanceList.length}`,
      `Chat Messages: ${chatMessages.length}`,
      `Polls Conducted: ${polls.length}`,
      `Recordings Saved: ${recordings.length}`,
      '',
      '--- Attendance ---',
      ...attendanceList.map((a, i) => `${i + 1}. ${a.name} (${a.role}) — ${a.status} @ ${a.joinedAt}`),
      '',
      '--- Poll Summary ---',
      ...polls.map((p) => {
        const total = p.options.reduce((acc, o) => acc + o.votes, 0);
        return `Q: ${p.question} (${total} votes)\n` + p.options.map((o) => `  - ${o.label}: ${o.votes}`).join('\n');
      }),
    ];
    downloadTextFile(`ngo-live-meet-report-${orgMeetingCode.toLowerCase()}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
    setOrgActionBanner('Session report downloaded.');
  };

  const handleLeaveMeeting = () => {
    stopRecording();
    stopScreenShare();
    setCamOn(false);
    setMicOn(false);
    setHandRaised(false);
    setPollModalOpen(false);
    setMediaNotice('');
    setOrgActionBanner('');
    setView('gateway');
  };

  const orgRoster = useMemo(
    () => [
      { name: orgSessionUser.name, role: orgSessionUser.designation, isHost: true, isSpeaker: true, mic: micOn, cam: camLive, photo: '/assets/team-dharmendra.jpg' },
      { name: 'Dr. Neha Sharma', role: 'Vice President', isHost: false, isSpeaker: true, mic: false, cam: true, photo: '/assets/team-ankit.jpg' },
      { name: 'Rakesh Verma', role: 'Program Head', isHost: false, isSpeaker: true, mic: false, cam: true, photo: '/assets/team-mahendra.jpg' },
      { name: 'Priya Singh', role: 'Project Manager', isHost: false, isSpeaker: true, mic: false, cam: true, photo: '/assets/team-deevan.jpg' },
      { name: 'Amit Chauhan', role: 'Volunteer Coordinator', isHost: false, isSpeaker: true, mic: false, cam: true, photo: '/assets/team-ankit.jpg' },
    ],
    [orgSessionUser, micOn, camLive],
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

  const filteredAttendance = useMemo(() => {
    const q = attendanceSearch.trim().toLowerCase();
    if (!q) return attendanceList;
    return attendanceList.filter(
      (a) => a.name.toLowerCase().includes(q) || a.role.toLowerCase().includes(q) || a.status.toLowerCase().includes(q),
    );
  }, [attendanceList, attendanceSearch]);

  const activePoll = polls[0] ?? null;

  // =========================================================================
  // STAGE 2: ORGANIZATION LIVE MEET PLATFORM
  // =========================================================================
  if (view === 'org-room') {
    return (
      <div className="min-h-screen bg-[#071A2F] text-white flex flex-col rounded-3xl overflow-hidden shadow-2xl">
        {/* Top Institutional Meeting Bar */}
        <header className="bg-gradient-to-r from-[#0B2847] via-[#0D3B5E] to-[#0B2847] border-b border-white/15 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-sm">
              <img src={org.logoSrc} alt={org.orgName} className="w-9 h-9 object-contain" />
              <div className="leading-tight">
                <p className="text-xs sm:text-sm font-black text-[#087A35] tracking-tight">{org.orgName.toUpperCase()}</p>
                <p className="text-[9px] font-bold text-[#0B2545] hidden sm:block">{org.tagline}</p>
              </div>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-black tracking-wide">
                  <Play className="w-3 h-3 fill-white" /> LIVE MEET
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/15 text-emerald-200 text-[10px] font-mono font-bold">
                  {orgMeetingCode}
                </span>
                {isRecording && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black animate-pulse">
                    REC {formatDuration(recordingSeconds)}
                  </span>
                )}
                {orgLiveStreamOn && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500 text-[#0B2545] text-[10px] font-black animate-pulse">
                    <Radio className="w-3 h-3" /> STREAMING
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-200 font-semibold mt-0.5">NGO Online Meeting Platform</p>
            </div>
          </div>

          {/* Top Quick Toolbar */}
          <div className="hidden xl:flex items-center gap-2 text-[11px] font-bold text-slate-100">
            {[
              { label: camOn ? 'Cam On' : 'Video Meet', icon: camOn ? Video : VideoOff, onClick: () => setCamOn((v) => !v), active: camOn },
              { label: micOn ? 'Mic On' : 'Audio Meet', icon: micOn ? Mic : Phone, onClick: () => setMicOn((v) => !v), active: micOn },
              { label: screenSharing ? 'Stop Share' : 'Screen Share', icon: screenSharing ? MonitorOff : MonitorUp, onClick: handleToggleScreenShare, active: screenSharing },
              { label: isRecording ? 'Stop REC' : 'Record', icon: isRecording ? Square : Radio, onClick: handleToggleRecording, active: isRecording },
              { label: 'Polls', icon: BarChart3, onClick: () => setPollModalOpen(true), active: pollModalOpen },
              { label: 'Raise Hand', icon: Hand, onClick: handleToggleHandRaise, active: handRaised },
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
            <button
              type="button"
              onClick={() => handleCopyInviteLink()}
              className="xl:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold"
            >
              {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedInvite ? 'Copied' : 'Invite'}
            </button>
            <button
              type="button"
              onClick={() => setOrgActionBanner(`Room Code: ${orgMeetingCode} • Logged in as ${orgSessionUser.orgId}`)}
              className="relative p-2 rounded-full bg-white/10 hover:bg-white/20"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-red-500 text-[9px] font-black flex items-center justify-center">
                {attendanceList.filter((a) => a.handRaised).length || 1}
              </span>
            </button>
            <div className="flex items-center gap-2 bg-white/10 rounded-full pl-1.5 pr-3 py-1">
              <img
                src="/assets/team-dharmendra.jpg"
                alt={orgSessionUser.name}
                className="w-8 h-8 rounded-full object-cover border border-emerald-400"
              />
              <div className="leading-tight text-left">
                <p className="text-xs font-extrabold text-white">{orgSessionUser.name}</p>
                <p className="text-[10px] text-emerald-300 font-semibold">{orgSessionUser.designation}</p>
              </div>
            </div>
          </div>
        </header>

        {(orgActionBanner || mediaNotice) && (
          <div className={`border-b px-4 py-2 text-xs font-bold flex items-center justify-between gap-2 ${
            mediaNotice
              ? 'bg-amber-950/90 border-amber-500/40 text-amber-100'
              : 'bg-emerald-900/90 border-emerald-500/40 text-emerald-100'
          }`}>
            <span>{mediaNotice || orgActionBanner}</span>
            <button
              type="button"
              onClick={() => {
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
                { id: 'live' as const, label: 'Live Meet', icon: Video },
                { id: 'schedule' as const, label: 'Schedule Meet', icon: Calendar },
                { id: 'meetings' as const, label: 'My Meetings', icon: LayoutGrid },
                { id: 'attendings' as const, label: `Recordings (${recordings.length})`, icon: Play },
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
              <Users className="w-8 h-8 mx-auto text-emerald-300 mb-1.5" />
              <p className="text-xs font-black text-amber-300">NGO Collaboration</p>
              <p className="text-[11px] text-slate-200 mt-1 leading-snug">
                Meet, Plan, Execute for Greater Impact
              </p>
              <div className="mt-2.5 h-1.5 rounded-full bg-gradient-to-r from-orange-500 via-white to-emerald-500" />
            </div>
          </aside>

          {/* Center Video Stage or Sub-Tab View */}
          <main className={`${orgShowRightPanel ? 'lg:col-span-7' : 'lg:col-span-10'} flex flex-col gap-3`}>
            {orgSidebarTab === 'live' ? (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 flex-1">
                {/* Primary Host Speaker / Screen Share Video */}
                <div className="md:col-span-9 relative rounded-2xl overflow-hidden border-2 border-emerald-400/70 bg-gradient-to-br from-[#13294B] to-[#0B1E38] min-h-[340px] flex items-center justify-center">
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
                    <>
                      <img
                        src="/assets/team-dharmendra.jpg"
                        alt={orgSessionUser.name}
                        className="w-full h-full object-cover object-top"
                      />
                      <div className="absolute top-3 left-3 bg-white/95 text-[#0B2545] rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-md">
                        <img src={org.logoSrc} alt={org.orgName} className="w-6 h-6 object-contain" />
                        <span className="text-[11px] font-black text-[#087A35]">{org.orgName.toUpperCase()}</span>
                      </div>
                    </>
                  )}

                  {/* Picture-in-picture self webcam when screen sharing + cam on */}
                  {screenSharing && camOn && camLive && (
                    <div className="absolute bottom-16 right-3 w-36 h-24 rounded-xl overflow-hidden border-2 border-emerald-400 shadow-lg bg-black">
                      <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                    </div>
                  )}

                  {screenSharing && (
                    <div className="absolute top-3 right-3 flex items-center gap-2">
                      <span className="bg-emerald-600 text-white px-3 py-1 rounded-full text-[11px] font-extrabold flex items-center gap-1.5 shadow">
                        <MonitorUp className="w-3.5 h-3.5" /> Presenting Screen
                      </span>
                      <button
                        type="button"
                        onClick={stopScreenShare}
                        className="bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 rounded-full text-[11px] font-extrabold shadow"
                      >
                        Stop
                      </button>
                    </div>
                  )}

                  {handRaised && (
                    <div className="absolute top-14 right-3 bg-amber-400 text-[#0B2545] px-3 py-1 rounded-full text-[11px] font-black flex items-center gap-1 shadow">
                      <Hand className="w-3.5 h-3.5" /> Hand Raised
                    </div>
                  )}

                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between bg-black/70 backdrop-blur-sm rounded-xl px-3.5 py-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          micOn ? (micLevel > 15 ? 'bg-emerald-400 scale-125' : 'bg-emerald-400') : 'bg-red-500'
                        } transition-transform`}
                      />
                      <div>
                        <p className="text-sm font-black text-white leading-tight">{orgSessionUser.name}</p>
                        <p className="text-[11px] text-slate-200">
                          {orgSessionUser.designation}, {org.orgName}
                          {micOn && micLive && (
                            <span className="ml-2 text-emerald-300 font-bold">
                              • Mic Live ({micLevel > 12 ? 'Speaking' : 'Quiet'})
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <Pin className="w-4 h-4 text-emerald-300" />
                  </div>
                </div>

                {/* Right Vertical Strip of 4 Co-Panelists */}
                <div className="md:col-span-3 grid grid-cols-2 md:grid-cols-1 gap-2.5">
                  {orgRoster.slice(1).map((person) => (
                    <div
                      key={person.name}
                      className="relative rounded-xl overflow-hidden border border-white/15 bg-[#102544] min-h-[100px]"
                    >
                      <img src={person.photo} alt={person.name} className="w-full h-full object-cover object-top" />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-2 flex items-end justify-between">
                        <div>
                          <p className="text-[11px] font-extrabold text-white leading-tight">{person.name}</p>
                          <p className="text-[9px] text-slate-200">{person.role}</p>
                        </div>
                        <span className="w-5 h-5 rounded-full bg-red-600/90 flex items-center justify-center shrink-0">
                          <MicOff className="w-3 h-3 text-white" />
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : orgSidebarTab === 'schedule' ? (
              <div className="bg-white text-[#0B2545] rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-black flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-[#087A35]" /> Schedule a New Live Meeting
                  </h3>
                  <button
                    type="button"
                    onClick={() => setOrgSidebarTab('live')}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0B2545] text-xs font-extrabold"
                  >
                    Back to Live Room
                  </button>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newSchedTitle.trim()) return;
                    const code = `GI-${Math.floor(1000 + Math.random() * 9000)}`;
                    const created: ScheduledMeeting = {
                      id: `m-${Date.now()}`,
                      title: newSchedTitle.trim(),
                      date: newSchedDate,
                      time: newSchedTime,
                      code,
                      status: 'Scheduled',
                    };
                    setOrgScheduledMeetings((prev) => [created, ...prev]);
                    setNewSchedTitle('');
                    setOrgActionBanner(`Meeting scheduled! Room Code: ${code} — click "Copy Invite" in My Meetings.`);
                    setOrgSidebarTab('meetings');
                  }}
                  className="grid sm:grid-cols-3 gap-3"
                >
                  <input
                    type="text"
                    required
                    value={newSchedTitle}
                    onChange={(e) => setNewSchedTitle(e.target.value)}
                    placeholder="Meeting Title (e.g., District Review)"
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
                    className="rounded-xl bg-[#087A35] hover:bg-[#06622A] text-white text-sm font-extrabold px-4 py-2.5"
                  >
                    Create Schedule
                  </button>
                </form>
              </div>
            ) : orgSidebarTab === 'meetings' ? (
              <div className="bg-white text-[#0B2545] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-black flex items-center gap-2">
                    <LayoutGrid className="w-5 h-5 text-[#087A35]" /> My Meetings — {org.orgName}
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOrgSidebarTab('schedule')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 text-[#087A35] border border-emerald-200 text-xs font-extrabold"
                    >
                      + Schedule New
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrgSidebarTab('live')}
                      className="px-3 py-1.5 rounded-lg bg-[#087A35] text-white text-xs font-extrabold"
                    >
                      Back to Live Room
                    </button>
                  </div>
                </div>
                <div className="space-y-2.5">
                  {orgScheduledMeetings.map((m) => (
                    <div key={m.id} className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-black text-[#0B2545]">{m.title}</p>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            m.status === 'LIVE' ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {m.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {m.date} • {m.time} • Code: <span className="font-mono font-bold text-[#087A35]">{m.code}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyInviteLink(m.code)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700"
                        >
                          <Copy className="w-3.5 h-3.5" /> Invite
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOrgMeetingCode(m.code);
                            setActiveMeetingTitle(m.title);
                            postSync({ type: 'room-update', title: m.title, code: m.code });
                            setOrgSidebarTab('live');
                            setOrgActionBanner(`Switched active room to "${m.title}" (${m.code}).`);
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-[#087A35] hover:bg-[#06622A] text-white text-xs font-extrabold"
                        >
                          {m.status === 'LIVE' ? 'Open Live' : 'Start Room'}
                        </button>
                        {m.status !== 'LIVE' && (
                          <button
                            type="button"
                            onClick={() => setOrgScheduledMeetings((prev) => prev.filter((item) => item.id !== m.id))}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                            aria-label="Delete meeting"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : orgSidebarTab === 'attendings' ? (
              <div className="bg-white text-[#0B2545] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-black flex items-center gap-2">
                    <Play className="w-5 h-5 text-purple-600" /> Meeting Recordings ({recordings.length})
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOrgSidebarTab('live');
                        handleToggleRecording();
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold text-white ${
                        isRecording ? 'bg-red-600' : 'bg-purple-600 hover:bg-purple-700'
                      }`}
                    >
                      {isRecording ? <Square className="w-3.5 h-3.5" /> : <Radio className="w-3.5 h-3.5" />}
                      {isRecording ? 'Stop Recording' : 'Start New Recording'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrgSidebarTab('live')}
                      className="px-3 py-1.5 rounded-lg bg-[#087A35] text-white text-xs font-extrabold"
                    >
                      Back to Live Room
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-600">
                  Turn ON your Camera, Mic, or Share Screen and click <strong>Record</strong> to save a downloadable <code className="font-mono">.webm</code> recording of your NGO meeting.
                </p>
                <div className="space-y-2.5">
                  {recordings.map((rec) => (
                    <div key={rec.id} className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-black text-[#0B2545]">{rec.title}</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {rec.recordedAt} • Duration: <span className="font-mono font-bold">{rec.durationLabel}</span> • {rec.sizeLabel}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {rec.blobUrl ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setPreviewRecording(rec)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold"
                            >
                              <Play className="w-3.5 h-3.5" /> Play
                            </button>
                            <a
                              href={rec.blobUrl}
                              download={`${rec.roomCode.toLowerCase()}-recording.webm`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#087A35] hover:bg-[#06622A] text-white text-xs font-extrabold"
                            >
                              <Download className="w-3.5 h-3.5" /> Download
                            </a>
                          </>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">
                            Sample Archive
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : orgSidebarTab === 'attendance' ? (
              <div className="bg-white text-[#0B2545] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-black flex items-center gap-2">
                    <UserCheck className="w-5 h-5 text-[#087A35]" /> Live Attendance Register ({attendanceList.length})
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportAttendanceCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                    >
                      <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrgSidebarTab('live')}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0B2545] text-xs font-extrabold"
                    >
                      Back to Live Room
                    </button>
                  </div>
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
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              entry.status === 'Host'
                                ? 'bg-red-100 text-red-700'
                                : entry.status === 'Panelist'
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-emerald-100 text-emerald-800'
                            }`}>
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
                    <BarChart3 className="w-5 h-5 text-[#087A35]" /> Live Session Analytics &amp; Reports
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadReport}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#087A35] hover:bg-[#06622A] text-white text-xs font-extrabold"
                    >
                      <Download className="w-3.5 h-3.5" /> Download Report
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrgSidebarTab('live')}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0B2545] text-xs font-extrabold"
                    >
                      Back to Live Room
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Duration', value: formatDuration(elapsedSeconds), tone: 'bg-emerald-50 border-emerald-200 text-[#087A35]' },
                    { label: 'Participants', value: String(attendanceList.length), tone: 'bg-sky-50 border-sky-200 text-sky-800' },
                    { label: 'Chat Messages', value: String(chatMessages.length), tone: 'bg-purple-50 border-purple-200 text-purple-800' },
                    { label: 'Recordings', value: String(recordings.length), tone: 'bg-amber-50 border-amber-200 text-amber-800' },
                  ].map((stat) => (
                    <div key={stat.label} className={`rounded-xl border p-3.5 ${stat.tone}`}>
                      <p className="text-[11px] font-bold uppercase tracking-wide opacity-80">{stat.label}</p>
                      <p className="text-xl font-black mt-1 font-mono">{stat.value}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-black text-[#0B2545]">Live Poll Results ({polls.length})</h4>
                    <button
                      type="button"
                      onClick={() => setPollModalOpen(true)}
                      className="text-xs font-extrabold text-[#087A35] hover:underline"
                    >
                      + Launch Poll
                    </button>
                  </div>
                  {polls.map((poll) => {
                    const total = poll.options.reduce((s, o) => s + o.votes, 0) || 1;
                    return (
                      <div key={poll.id} className="space-y-1.5 border-t border-slate-100 pt-2.5 first:border-t-0 first:pt-0">
                        <p className="text-xs font-extrabold text-[#0B2545]">{poll.question}</p>
                        {poll.options.map((opt) => {
                          const pct = Math.round((opt.votes / total) * 100);
                          return (
                            <div key={opt.id} className="text-[11px]">
                              <div className="flex justify-between font-semibold text-slate-700">
                                <span>{opt.label}</span>
                                <span>{opt.votes} ({pct}%)</span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-100 overflow-hidden mt-0.5">
                                <div className="h-full bg-[#087A35] rounded-full" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Dark Meeting Control Bar */}
            <div className="rounded-2xl bg-[#0E203C] border border-white/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div>
                  <p className="text-xs sm:text-sm font-black text-white">{activeMeetingTitle}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-0.5">
                    <span className="px-2 py-0.5 rounded bg-red-600 text-[10px] font-black">LIVE</span>
                    <span className="font-mono text-xs text-slate-200">{formatDuration(elapsedSeconds)}</span>
                    <span className="font-mono text-[11px] text-emerald-300">{orgMeetingCode}</span>
                    <span className="text-xs text-slate-300 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> {attendanceList.length} Active
                    </span>
                  </div>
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
                  onClick={handleToggleRecording}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold transition ${
                    isRecording ? 'bg-rose-600 text-white animate-pulse' : 'bg-[#193258] text-slate-100 hover:bg-[#224375]'
                  }`}
                >
                  {isRecording ? <Square className="w-4 h-4" /> : <Radio className="w-4 h-4" />}
                  <span>{isRecording ? 'Stop REC' : 'Record'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPollModalOpen(true)}
                  className="flex flex-col items-center px-3 py-1.5 rounded-xl bg-[#193258] hover:bg-[#224375] text-[10px] font-bold text-slate-100"
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>Polls</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleHandRaise}
                  className={`flex flex-col items-center px-3 py-1.5 rounded-xl text-[10px] font-bold transition ${
                    handRaised ? 'bg-amber-400 text-[#0B2545]' : 'bg-[#193258] text-slate-100 hover:bg-[#224375]'
                  }`}
                >
                  <Hand className="w-4 h-4" />
                  <span>Raise Hand</span>
                </button>
                <button
                  type="button"
                  onClick={handleLeaveMeeting}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold shadow"
                >
                  <LogOut className="w-4 h-4" /> Leave Meeting
                </button>
              </div>
            </div>
          </main>

          {/* Right Panel: Participants + Meeting Chat */}
          {orgShowRightPanel && (
            <aside className="lg:col-span-3 flex flex-col gap-3">
              {/* Participants Card */}
              <div className="bg-white text-[#0B2545] rounded-2xl p-3.5 shadow-md flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-black">Participants ({attendanceList.length})</h4>
                  <button type="button" onClick={() => setOrgShowRightPanel(false)} className="text-slate-400 hover:text-slate-700">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orgParticipantSearch}
                    onChange={(e) => setOrgParticipantSearch(e.target.value)}
                    placeholder="Search participant..."
                    className="w-full rounded-xl border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-[#087A35]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-extrabold">
                  {[
                    { id: 'all' as const, label: `All (${orgRoster.length})` },
                    { id: 'speakers' as const, label: `Speakers (${orgRoster.length})` },
                    { id: 'host' as const, label: 'Host (1)' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setOrgParticipantFilter(f.id)}
                      className={`py-1 rounded-lg transition ${
                        orgParticipantFilter === f.id ? 'bg-[#087A35] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {filteredOrgRoster.map((p) => (
                    <div key={p.name} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <img src={p.photo} alt={p.name} className="w-7 h-7 rounded-full object-cover shrink-0" />
                        <div className="min-w-0">
                          <p className="font-extrabold text-[#0B2545] truncate">
                            {p.name}{' '}
                            {p.isHost && <span className="text-red-600 text-[10px]">(Host)</span>}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate">{p.role}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {p.mic ? <Mic className="w-3.5 h-3.5 text-emerald-600" /> : <MicOff className="w-3.5 h-3.5 text-slate-400" />}
                        {p.cam ? <Video className="w-3.5 h-3.5 text-emerald-600" /> : <VideoOff className="w-3.5 h-3.5 text-slate-400" />}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Meeting Chat Card */}
              <div className="bg-white text-[#0B2545] rounded-2xl p-3.5 shadow-md flex-1 flex flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                  <h4 className="text-sm font-black">Meeting Chat ({chatMessages.length})</h4>
                  <MessageSquare className="w-4 h-4 text-[#087A35]" />
                </div>
                <div className="flex-1 space-y-2.5 max-h-44 overflow-y-auto pr-1 mb-2.5">
                  {chatMessages.map((msg) => (
                    <div key={msg.id} className="text-xs">
                      <p className="font-extrabold text-[#0B2545]">
                        {msg.sender} <span className="text-[10px] font-medium text-slate-400">{msg.time}</span>
                      </p>
                      <p className="text-slate-700 leading-snug">{msg.text}</p>
                    </div>
                  ))}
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

        {/* Bottom 6 Action Cards Strip */}
        <footer className="bg-slate-50 text-[#0B2545] px-4 py-3 border-t border-slate-200">
          <div className="max-w-7xl mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {[
              {
                title: 'Create Meeting',
                sub: 'Start a new live meeting',
                icon: PlusCircle,
                iconBg: 'bg-emerald-600',
                onClick: () => {
                  const code = `GI-LIVE-${Math.floor(1000 + Math.random() * 9000)}`;
                  const title = `Instant NGO Live Meet (${code})`;
                  setOrgMeetingCode(code);
                  setActiveMeetingTitle(title);
                  setElapsedSeconds(0);
                  setOrgScheduledMeetings((prev) => [
                    { id: `m-${Date.now()}`, title, date: 'Today', time: formatTimeNow(), code, status: 'LIVE' },
                    ...prev,
                  ]);
                  postSync({ type: 'room-update', title, code });
                  setOrgSidebarTab('live');
                  setOrgActionBanner(`New live meeting started! Room Code: ${code}`);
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
                title: 'Live Stream',
                sub: orgLiveStreamOn ? 'Streaming ON' : 'Stream to public',
                icon: Radio,
                iconBg: 'bg-red-600',
                onClick: () => {
                  setOrgLiveStreamOn((v) => {
                    const next = !v;
                    setOrgActionBanner(next ? `Public Live Stream started for room ${orgMeetingCode}.` : 'Public Live Stream stopped.');
                    return next;
                  });
                },
              },
              {
                title: 'Recordings',
                sub: `${recordings.length} saved clips`,
                icon: Play,
                iconBg: 'bg-purple-600',
                onClick: () => setOrgSidebarTab('attendings'),
              },
              {
                title: 'Reports',
                sub: 'Attendance & analytics',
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

        {/* Join with Code Modal */}
        {orgJoinCodeModal && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white text-[#0B2545] rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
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
                placeholder="Enter Code (e.g., GI-MEET-2026)"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase"
              />
              <button
                type="button"
                onClick={() => {
                  const cleanCode = orgJoinCodeInput.trim().toUpperCase() || orgMeetingCode;
                  const match = orgScheduledMeetings.find((m) => m.code.toUpperCase() === cleanCode);
                  setOrgMeetingCode(cleanCode);
                  if (match) setActiveMeetingTitle(match.title);
                  setOrgJoinCodeModal(false);
                  setOrgSidebarTab('live');
                  setOrgActionBanner(`Connected to room ${cleanCode}.`);
                }}
                className="w-full rounded-xl bg-[#087A35] hover:bg-[#06622A] text-white py-2.5 text-sm font-extrabold"
              >
                Join Room
              </button>
            </div>
          </div>
        )}

        {/* Interactive Polls Modal */}
        {pollModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
            <div className="bg-white text-[#0B2545] rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h4 className="text-base font-black flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[#087A35]" /> Live Polls
                </h4>
                <button type="button" onClick={() => setPollModalOpen(false)}>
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

              <div className="space-y-3">
                {polls.map((poll) => {
                  const total = poll.options.reduce((s, o) => s + o.votes, 0) || 1;
                  const chosen = votedPolls[poll.id];
                  return (
                    <div key={poll.id} className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                      <p className="text-xs font-black text-[#0B2545]">{poll.question}</p>
                      <div className="space-y-1.5">
                        {poll.options.map((opt) => {
                          const pct = Math.round((opt.votes / total) * 100);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={Boolean(chosen)}
                              onClick={() => handleVotePoll(poll.id, opt.id)}
                              className={`w-full text-left rounded-lg border px-3 py-2 text-xs transition ${
                                chosen === opt.id
                                  ? 'border-[#087A35] bg-emerald-50 font-extrabold'
                                  : 'border-slate-200 hover:border-emerald-300'
                              }`}
                            >
                              <div className="flex justify-between">
                                <span>{opt.label}</span>
                                <span className="font-mono text-slate-600">{opt.votes} ({pct}%)</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-100 mt-1 overflow-hidden">
                                <div className="h-full bg-[#087A35]" style={{ width: `${pct}%` }} />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Recording Playback Modal */}
        {previewRecording?.blobUrl && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" onClick={() => setPreviewRecording(null)}>
            <div className="bg-white text-[#0B2545] rounded-2xl max-w-2xl w-full p-4 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black">{previewRecording.title}</h4>
                <button type="button" onClick={() => setPreviewRecording(null)}>
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <video src={previewRecording.blobUrl} controls autoPlay className="w-full max-h-[65vh] rounded-xl bg-black" />
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // STAGE 3: PARTICIPANT LIVE MEETING ROOM
  // =========================================================================
  if (view === 'participant-room') {
    const pRole = participantSession.role;
    const panelMembers = [
      { label: 'Panel Member 1', photo: '/assets/team-ankit.jpg' },
      { label: 'Panel Member 2', photo: '/assets/team-mahendra.jpg' },
      { label: 'Panel Member 3', photo: '/assets/team-deevan.jpg' },
      { label: 'Observer', photo: '/assets/team-dharmendra.jpg' },
    ];
    const participantRoster = [
      { name: 'Interviewer (Panel)', tag: '(Host)', mic: true },
      { name: 'Panel Member 1', tag: '', mic: false },
      { name: 'Panel Member 2', tag: '', mic: false },
      { name: 'Panel Member 3', tag: '', mic: false },
      { name: 'Observer', tag: '', mic: false },
      { name: `You (${pRole.shortRole})`, tag: '', mic: micOn },
    ];

    return (
      <div className="min-h-screen bg-gradient-to-b from-[#F4F7FC] to-[#E8F5EC] flex flex-col rounded-3xl overflow-hidden shadow-2xl">
        {/* Top Purple Institutional Meeting Header */}
        <header className="bg-gradient-to-r from-[#2D146B] via-[#3F1A8A] to-[#231059] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b-4 border-amber-400">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-xl px-3 py-1.5 flex items-center gap-2 shadow">
              <img src={org.logoSrc} alt={org.orgName} className="w-9 h-9 object-contain" />
              <div className="leading-tight">
                <p className="text-xs sm:text-sm font-black text-[#087A35]">{org.orgName.toUpperCase()}</p>
                <p className="text-[9px] font-bold text-[#0B2545] hidden sm:block">{org.tagline}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Video className="w-7 h-7 text-white shrink-0" />
              <div>
                <p className="text-sm sm:text-lg font-black leading-none">Live Meeting Room</p>
                <p className="text-xs font-extrabold text-amber-300 mt-0.5">
                  {pRole.shortRole} Meeting • <span className="font-mono">{orgMeetingCode}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-b from-[#22C55E] to-[#087A35] border border-emerald-200 text-xs font-black text-white shadow">
              <User className="w-4 h-4" /> {pRole.portalLabel}
            </span>
            <div className="text-right leading-tight">
              <p className="text-xs sm:text-sm font-black">Welcome, {participantSession.name}</p>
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
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" /> Live Meet
                </span>
                <p className="text-xs sm:text-sm font-extrabold">{pRole.meetingTitle}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Wifi className="w-3.5 h-3.5" /> Good Connection
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300 font-mono">
                  <Clock className="w-3.5 h-3.5" /> Time Left: {formatDuration(remainingSeconds)}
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

            {/* Active Screen Share Stage if Participant is Sharing */}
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

            {/* Top 2 Large Video Feeds: Interviewer (Panel) + You */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
              {/* Interviewer / Host Feed */}
              <div className="relative rounded-xl overflow-hidden border-2 border-white/25 bg-[#1B2A4A] min-h-[250px]">
                <img
                  src="/assets/team-dharmendra.jpg"
                  alt="Interviewer Panel"
                  className="w-full h-full object-cover object-top"
                />
                <div className="absolute top-3 right-3 bg-white/95 rounded-lg px-2.5 py-1 flex items-center gap-1.5 shadow">
                  <img src={org.logoSrc} alt={org.orgName} className="w-5 h-5 object-contain" />
                  <span className="text-[10px] font-black text-[#087A35]">{org.orgName}</span>
                </div>
                <div className="absolute bottom-2.5 left-2.5 bg-black/70 text-white px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center">
                    <Mic className="w-3 h-3 text-white" />
                  </span>
                  Interviewer (Panel)
                </div>
              </div>

              {/* Participant (You) Feed */}
              <div className="relative rounded-xl overflow-hidden border-2 border-emerald-400/70 bg-gradient-to-br from-[#1C2A4D] to-[#121C36] min-h-[250px] flex items-center justify-center">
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
                  <img
                    src="/assets/mission-students.png"
                    alt={participantSession.name}
                    className="w-full h-full object-cover object-top"
                  />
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

            {/* Bottom 4 Panelist Tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {panelMembers.map((pm) => (
                <div
                  key={pm.label}
                  className="relative rounded-xl overflow-hidden border border-white/20 bg-[#1B2548] h-28 sm:h-32"
                >
                  <img src={pm.photo} alt={pm.label} className="w-full h-full object-cover object-top" />
                  <div className="absolute bottom-1.5 left-1.5 bg-black/70 text-white px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1">
                    <span className="w-4 h-4 rounded-full bg-red-600 flex items-center justify-center">
                      <MicOff className="w-2.5 h-2.5 text-white" />
                    </span>
                    {pm.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Info, Live Poll & Participants Sidebar */}
          {participantSidebarOpen && (
            <aside className="lg:col-span-3 flex flex-col gap-3">
              {/* Meeting Information Card */}
              <div className="bg-white rounded-2xl border border-indigo-200 shadow-md overflow-hidden">
                <div className="bg-gradient-to-r from-[#2D146B] to-[#432096] text-white px-4 py-2.5 flex items-center gap-2">
                  <Info className="w-4 h-4 text-amber-300" />
                  <h4 className="text-sm font-black">Meeting Information</h4>
                </div>
                <div className="p-4 space-y-2.5 text-xs text-[#0B2545]">
                  <div className="flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span className="font-bold text-slate-600 w-16">Room:</span>
                    <span className="font-mono font-black text-[#087A35]">{orgMeetingCode}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span className="font-bold text-slate-600 w-16">Date:</span>
                    <span className="font-extrabold">15 Dec 2026</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span className="font-bold text-slate-600 w-16">Time:</span>
                    <span className="font-extrabold">11:00 AM – 11:30 AM</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span className="font-bold text-slate-600 w-16">Type:</span>
                    <span className="font-extrabold">{pRole.meetingType}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <FileText className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                    <span className="font-bold text-slate-600 w-16 shrink-0">Purpose:</span>
                    <span className="font-extrabold">{pRole.meetingPurpose}</span>
                  </div>
                </div>
              </div>

              {/* Active Live Poll Card */}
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

              {/* Participants Card */}
              <div className="bg-white rounded-2xl border border-indigo-200 shadow-md overflow-hidden">
                <div className="bg-gradient-to-r from-[#2D146B] to-[#432096] text-white px-4 py-2.5 flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-300" />
                  <h4 className="text-sm font-black">Participants ({participantRoster.length})</h4>
                </div>
                <div className="divide-y divide-slate-100 px-4 py-2 text-xs">
                  {participantRoster.map((item) => (
                    <div key={item.name} className="py-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-slate-100 text-[#0B2545] flex items-center justify-center shrink-0">
                          <User className="w-3.5 h-3.5" />
                        </span>
                        <span className="font-bold text-[#0B2545] truncate">
                          {item.name} {item.tag && <span className="text-rose-600 font-extrabold">{item.tag}</span>}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.mic ? <Mic className="w-3.5 h-3.5 text-emerald-600" /> : <MicOff className="w-3.5 h-3.5 text-red-500" />}
                        <Video className="w-3.5 h-3.5 text-indigo-700" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Optional Chat Drawer */}
              {participantChatOpen && (
                <div className="bg-white rounded-2xl border border-indigo-200 shadow-md p-3.5 flex flex-col">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                    <h4 className="text-xs font-black text-[#0B2545]">Meeting Chat ({chatMessages.length})</h4>
                    <button type="button" onClick={() => setParticipantChatOpen(false)}>
                      <X className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  </div>
                  <div className="space-y-2 max-h-36 overflow-y-auto mb-2">
                    {chatMessages.map((msg) => (
                      <div key={msg.id} className="text-[11px]">
                        <p className="font-extrabold text-[#0B2545]">
                          {msg.sender} <span className="text-[10px] font-normal text-slate-400">{msg.time}</span>
                        </p>
                        <p className="text-slate-600">{msg.text}</p>
                      </div>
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
              onClick={() => setParticipantSidebarOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#2F2B5A] hover:bg-[#3E3975] text-white text-xs font-extrabold"
            >
              <Users className="w-4 h-4" /> Participants ({participantRoster.length})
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
  // STAGE 1: LIVE MEET GATEWAY PAGE
  // =========================================================================
  return (
    <div className="bg-gradient-to-b from-[#F4FAF6] via-white to-[#EEF7F1] min-h-screen rounded-3xl overflow-hidden border border-emerald-100 shadow-lg">
      {/* Top Institutional Credentials Strip */}
      <div className="bg-white border-b border-emerald-100">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src={org.logoSrc} alt={org.orgName} className="w-12 h-12 object-contain" />
            <div>
              <h1 className="text-lg sm:text-2xl font-black text-[#087A35] leading-tight">
                {org.orgName.toUpperCase()}
              </h1>
              <p className="text-[11px] font-bold text-[#0B2545]">{org.tagline}</p>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-2.5 text-[11px] font-bold text-slate-700">
            <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200">Government of India</span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[#0B2545]">NITI Aayog</span>
            <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[#0B2545]">Ministry of MSME</span>
            <span className="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[#EA580C]">NGO DARPAN</span>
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

      {/* Invited Room Deep-Link Banner */}
      {invitedRoomCode && (
        <div className="max-w-7xl mx-auto px-4 pt-3">
          <div className="rounded-2xl bg-emerald-50 border border-emerald-300 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#0B2545] font-bold">
              <CheckCircle2 className="w-4 h-4 text-[#087A35] shrink-0" />
              <span>
                You are invited to Live Meet Room <span className="font-mono font-black text-[#087A35]">{invitedRoomCode}</span>. Login below as Organization Host or Participant to join immediately.
              </span>
            </div>
            <button
              type="button"
              onClick={handleFocusParticipantJoin}
              className="px-3 py-1 rounded-lg bg-[#087A35] text-white font-extrabold"
            >
              Join Now
            </button>
          </div>
        </div>
      )}

      {/* Live Meeting Notice Ticker Bar */}
      <div className="max-w-7xl mx-auto px-4 pt-3">
        <div className="bg-white rounded-full border border-amber-300 shadow-sm px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#5B21B6] to-[#7C3AED] text-white text-xs font-extrabold shrink-0">
              <Volume2 className="w-3.5 h-3.5" /> Live Meeting Notice
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              {NOTICE_ITEMS.map((item, idx) => (
                <div
                  key={item.title}
                  className={`flex items-center gap-1.5 ${idx === tickerIndex ? 'opacity-100' : 'hidden md:flex opacity-85'}`}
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
              onClick={() => setTickerIndex((i) => (i - 1 + NOTICE_ITEMS.length) % NOTICE_ITEMS.length)}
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
              onClick={() => setTickerIndex((i) => (i + 1) % NOTICE_ITEMS.length)}
              className="w-7 h-7 rounded-full border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700"
              aria-label="Next notice"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main 3-Column Gateway Layout */}
      <div className="max-w-7xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT CARD: Organization Login */}
        <div className="lg:col-span-4 bg-gradient-to-b from-[#EAF4FF] via-white to-white rounded-3xl border-2 border-sky-200 shadow-lg p-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-16 h-16 bg-gradient-to-bl from-orange-500 to-transparent opacity-80 rounded-bl-full" />
          <div className="flex items-start gap-3 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-[#0B2545] text-white flex items-center justify-center shrink-0 shadow">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black text-[#0B2545] leading-tight">Organization Login</h2>
              <p className="text-xs font-semibold text-slate-600 mt-1">
                For Registered Institutions / Partners / CSR / Donors / Collaborators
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
              <label className="sr-only">Organization ID / Registration No.</label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orgLoginId}
                  onChange={(e) => setOrgLoginId(e.target.value)}
                  placeholder="Organization ID / Registration No."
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
                  placeholder="Password"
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
                onClick={() => setOrgHelpNote(`Use your registered Organization ID (${org.registrationNumber || 'ORG-ID'}) and NGO password to open the Organization Live Meet console.`)}
                className="font-bold text-blue-700 hover:underline"
              >
                Forgot Password?
              </button>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#087A35] to-[#15803D] hover:brightness-105 text-white py-3 text-sm font-black shadow-md transition"
            >
              <LogIn className="w-4 h-4" /> Login to Organization
            </button>

            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setOrgLoginId(org.registrationNumber || 'GROW/2024/000487');
                  setOrgPassword('demo1234');
                  setOrgLoginError('');
                }}
                className="text-[11px] font-bold text-[#087A35] hover:underline"
              >
                Fill Demo Host Credentials
              </button>
            </div>
          </form>
        </div>

        {/* CENTER COLUMN: NGO Branding + Meeting Room Pill + 5 Quick Icons + Youth Banner */}
        <div className="lg:col-span-4 flex flex-col items-center text-center pt-2">
          <img src={org.logoSrc} alt={org.orgName} className="w-20 h-20 object-contain" />
          <h2 className="mt-2 text-2xl sm:text-3xl font-black text-[#0B2545] tracking-tight">
            {org.orgName.toUpperCase()}
          </h2>
          <p className="text-xs font-bold text-[#087A35] mt-1">{org.tagline}</p>

          <button
            type="button"
            onClick={handleFocusParticipantJoin}
            className="mt-3 inline-flex items-center gap-2 px-6 py-2 rounded-full bg-gradient-to-r from-[#087A35] to-[#16A34A] hover:brightness-105 text-white text-sm font-black shadow-md transition"
          >
            <Video className="w-4 h-4" /> Meeting Room
          </button>

          {/* 5 Feature Circles */}
          <div className="grid grid-cols-5 gap-2 mt-5 w-full">
            {[
              { label: 'Manage Membership', icon: Users, bg: 'bg-emerald-100 text-emerald-700', page: 'member-portal' as NgoPageId },
              { label: 'Join Live Meets', icon: Calendar, bg: 'bg-green-100 text-green-700', page: 'live-meet' as NgoPageId },
              { label: 'Download Certificates', icon: Award, bg: 'bg-blue-100 text-blue-700', page: 'member-portal' as NgoPageId },
              { label: 'Participate in Programs', icon: HeartHandshake, bg: 'bg-orange-100 text-orange-600', page: 'projects' as NgoPageId },
              { label: 'Access Resources', icon: BookOpen, bg: 'bg-sky-100 text-sky-700', page: 'downloads' as NgoPageId },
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

          <div className="mt-5 w-full rounded-2xl overflow-hidden border border-emerald-200 shadow-sm bg-white">
            <img
              src="/assets/mission-students.png"
              alt="Live Meet Community"
              className="w-full h-44 object-cover object-top"
            />
          </div>
        </div>

        {/* RIGHT CARD: Member / Volunteer / Employees / Internship Trainee / Interviewer / Candidate Login */}
        <div
          ref={participantCardRef}
          className={`lg:col-span-4 bg-white rounded-3xl border-2 border-[#087A35] shadow-lg overflow-hidden transition ${
            highlightParticipantCard ? 'ring-4 ring-emerald-400/70 scale-[1.01]' : ''
          }`}
        >
          <div className="bg-gradient-to-r from-[#064E23] via-[#087A35] to-[#0B662E] text-white px-5 py-4 flex items-center gap-3">
            <Users className="w-8 h-8 shrink-0 text-emerald-200" />
            <h2 className="text-sm sm:text-base font-black leading-snug">
              Member / Volunteer / Employees / Internship Trainee / Interviewer / Candidate Login
            </h2>
          </div>

          <form onSubmit={handleParticipantLogin} className="p-5 space-y-3.5">
            <div className="text-center">
              <span className="inline-block px-4 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-[#087A35]">
                Select Your Login Type
              </span>
            </div>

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

            <div className="space-y-2">
              {LIVE_MEET_ROLES.map((role) => {
                const active = selectedRole === role.id;
                return (
                  <label
                    key={role.id}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer transition ${
                      role.rowBg
                    } ${active ? `ring-2 ${role.activeRing}` : 'hover:brightness-95'}`}
                  >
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
                    <span className="text-xs sm:text-sm font-extrabold text-[#0B2545]">
                      {role.label}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="relative pt-1">
              <IdCard className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 mt-0.5" />
              <input
                ref={participantInputRef}
                type="text"
                value={participantIdInput}
                onChange={(e) => setParticipantIdInput(e.target.value)}
                placeholder={activeRoleConfig.placeholder}
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-semibold text-[#0B2545] focus:outline-none focus:border-[#087A35] focus:ring-2 focus:ring-emerald-100"
              />
            </div>

            <button
              type="submit"
              disabled={verifyingParticipant}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#087A35] to-[#15803D] hover:brightness-105 disabled:opacity-60 text-white py-3 text-sm font-black shadow-md transition"
            >
              <LogIn className="w-4 h-4" /> {verifyingParticipant ? 'Entering Meeting Room...' : 'Login'}
            </button>

            <div className="flex items-center justify-between text-xs pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setParticipantIdInput(activeRoleConfig.sampleId);
                  setParticipantLoginError('');
                }}
                className="font-bold text-[#087A35] hover:underline"
              >
                Use Sample {activeRoleConfig.shortRole} ID
              </button>
              <button
                type="button"
                onClick={() =>
                  setParticipantHelpNote(
                    `Example ${activeRoleConfig.shortRole} ID: ${activeRoleConfig.sampleId}. Members can find their Membership No. on their Certificate or ID Card.`,
                  )
                }
                className="font-bold text-blue-700 hover:underline"
              >
                Forgot {activeRoleConfig.shortRole} ID?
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

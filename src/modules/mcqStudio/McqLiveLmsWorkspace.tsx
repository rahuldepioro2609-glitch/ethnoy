import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Radio,
  Users,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Plus,
  CheckCircle2,
  XCircle,
  BarChart3,
  MessageSquare,
  HelpCircle,
  Download,
  Copy,
  Pin,
  Trash2,
  ShieldCheck,
  RefreshCw,
  Wifi,
  WifiOff,
  GraduationCap,
  BookOpen,
  Calendar,
  Megaphone,
  FileText,
  Film,
  Tv,
  Search,
  ClipboardCheck,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { acquireCameraStream, formatMediaError } from './cameraHelper';

export interface LmsBatchItem {
  id: string;
  teacherId: string;
  teacherName: string;
  title: string;
  subject: string;
  examCategory: string;
  description: string;
  pricePaise: number;
  validityDays: number;
  maxStudents: number;
  autoApproveFree: boolean;
  status: string;
  enrolledCount: number;
  pendingCount: number;
  liveSessionCount: number;
}

interface EnrollmentRow {
  id: string;
  batchId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  status: string;
  paymentMode: string;
  amountPaise: number;
  utrNumber: string | null;
  expiresAt: string | null;
  enrolledAt: string;
}

interface BroadcastTokenResponse {
  sessionId: string;
  streamMode: string;
  streamPath: string;
  publishToken: string;
  expiresAt: string;
  whipUrl: string;
  whepPreviewUrl: string;
  hlsPreviewUrl: string;
  rtmpServerUrl: string;
  rtmpStreamKey: string;
  recommendedPreset: {
    videoWidth: number;
    videoHeight: number;
    frameRate: number;
    maxVideoBitrateKbps: number;
    audioBitrateKbps: number;
  };
}

interface LivePollItem {
  id: string;
  sessionId: string;
  questionText: string;
  options: string[];
  status: string;
  correctIndex: number | null;
  counts: number[];
  totalVotes: number;
}

interface LiveChatItem {
  id: string;
  senderRole: string;
  senderName: string;
  message: string;
  isDoubt: boolean;
  isPinned: boolean;
  isResolved: boolean;
  createdAt: string;
}

interface AttendanceRow {
  studentId: string;
  studentName: string;
  joinedAt: string;
  lastPingAt: string;
  watchSeconds: number;
  isOnline: boolean;
}

export interface McqLiveLmsWorkspaceProps {
  existingSessions?: Array<{ id: string; title: string; subject: string; status: string }>;
  onSessionCreated?: () => void;
  onNavigateTab?: (tabId: string) => void;
}

type QualityPreset = 'saver_480p' | 'hd_720p' | 'audio_only';

const QUALITY_CONFIG: Record<QualityPreset, { label: string; width: number; height: number; fps: number; maxBitrate: number; desc: string }> = {
  saver_480p: { label: '480p Data Saver (Recommended)', width: 854, height: 480, fps: 24, maxBitrate: 700_000, desc: '~700 kbps · Best for 50–100 students' },
  hd_720p: { label: '720p Crisp Board', width: 1280, height: 720, fps: 24, maxBitrate: 1_200_000, desc: '~1.2 Mbps · Best for 20–40 students' },
  audio_only: { label: 'Audio + MCQ Board Only', width: 0, height: 0, fps: 0, maxBitrate: 64_000, desc: '~64 kbps · Lowest bandwidth (100+ students)' },
};

type LmsSubTab = 'overview' | 'live' | 'students' | 'attendance' | 'engagement' | 'content';
const VALID_LMS_SUBTABS = new Set<LmsSubTab>(['overview', 'live', 'students', 'attendance', 'engagement', 'content']);

export const McqLiveLmsWorkspace: React.FC<McqLiveLmsWorkspaceProps> = ({
  existingSessions = [],
  onSessionCreated,
  onNavigateTab,
}) => {
  const [subTab, setSubTabRaw] = useState<LmsSubTab>(() => {
    const param = new URLSearchParams(window.location.search).get('lmsTab') as LmsSubTab | null;
    return param && VALID_LMS_SUBTABS.has(param) ? param : 'overview';
  });
  const subTabRef = useRef<LmsSubTab>(subTab);
  subTabRef.current = subTab;

  const setSubTab = useCallback((next: LmsSubTab) => {
    if (next === subTabRef.current) return;
    subTabRef.current = next;
    setSubTabRaw(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', 'live-lms');
    if (next === 'overview') url.searchParams.delete('lmsTab');
    else url.searchParams.set('lmsTab', next);
    window.history.pushState(
      { ...(window.history.state || {}), mcqStudioTab: 'live-lms', lmsSubTab: next },
      '',
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, []);

  useEffect(() => {
    const onPopState = (ev: PopStateEvent) => {
      const stateSub = ev.state?.lmsSubTab as LmsSubTab | undefined;
      const querySub = new URLSearchParams(window.location.search).get('lmsTab') as LmsSubTab | null;
      const target: LmsSubTab =
        stateSub && VALID_LMS_SUBTABS.has(stateSub)
          ? stateSub
          : querySub && VALID_LMS_SUBTABS.has(querySub)
            ? querySub
            : 'overview';
      if (target !== subTabRef.current) {
        subTabRef.current = target;
        setSubTabRaw(target);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [showCreateBatch, setShowCreateBatch] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [announcementText, setAnnouncementText] = useState('');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Batches state
  const [batches, setBatches] = useState<LmsBatchItem[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);

  // Create batch form
  const [bTitle, setBTitle] = useState('');
  const [bSubject, setBSubject] = useState('General Studies');
  const [bExam, setBExam] = useState('SSC / UPSC / State PSC');
  const [bDesc, setBDesc] = useState('');
  const [bPriceInr, setBPriceInr] = useState('0');
  const [bValidityDays, setBValidityDays] = useState('90');
  const [bMaxStudents, setBMaxStudents] = useState('100');
  const [addStudentEmail, setAddStudentEmail] = useState('');
  const [addStudentName, setAddStudentName] = useState('');

  // Create Live Class form
  const [classTitle, setClassTitle] = useState('');
  const [classSubject, setClassSubject] = useState('General Studies');
  const [classBatchId, setClassBatchId] = useState('');
  const [streamMode, setStreamMode] = useState<'eltnoy_live' | 'audio_board' | 'youtube'>('eltnoy_live');
  const [accessMode, setAccessMode] = useState<'batch_only' | 'invite_code' | 'public_youtube'>('batch_only');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [maxViewers, setMaxViewers] = useState('60');
  const [createdSessionId, setCreatedSessionId] = useState<string>('');

  // Active Broadcast / Classroom state
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [broadcastInfo, setBroadcastInfo] = useState<BroadcastTokenResponse | null>(null);
  const [qualityPreset, setQualityPreset] = useState<QualityPreset>('saver_480p');
  const [broadcastStatus, setBroadcastStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [sharingScreen, setSharingScreen] = useState(false);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);

  // Live Classroom Control Deck (Polls, Chat, Attendance)
  const [polls, setPolls] = useState<LivePollItem[]>([]);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOpts, setPollOpts] = useState(['Option A', 'Option B', 'Option C', 'Option D']);
  const [pollCorrectIdx, setPollCorrectIdx] = useState<number>(0);

  const [chatMessages, setChatMessages] = useState<LiveChatItem[]>([]);
  const [teacherReply, setTeacherReply] = useState('');
  const [doubtsOnly, setDoubtsOnly] = useState(false);

  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [activeViewerCount, setActiveViewerCount] = useState(0);

  const showNotice = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice((prev) => (prev?.text === text ? null : prev)), 5000);
  };

  const loadBatches = useCallback(async () => {
    setLoadingBatches(true);
    try {
      const res = await apiRequest<{ batches: LmsBatchItem[] }>('/api/mcq-studio/live-lms/batches');
      setBatches(res.batches || []);
      if (!selectedBatchId && res.batches?.[0]) {
        setSelectedBatchId(res.batches[0].id);
        setClassBatchId(res.batches[0].id);
      }
    } catch (e) {
      showNotice('err', e instanceof Error ? e.message : 'Failed to load LMS batches.');
    } finally {
      setLoadingBatches(false);
    }
  }, [selectedBatchId]);

  const loadEnrollments = useCallback(async (batchId: string) => {
    if (!batchId) return;
    try {
      const res = await apiRequest<{ enrollments: EnrollmentRow[] }>(
        `/api/mcq-studio/live-lms/batches/${encodeURIComponent(batchId)}/enrollments`,
      );
      setEnrollments(res.enrollments || []);
    } catch {
      setEnrollments([]);
    }
  }, []);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  useEffect(() => {
    if (selectedBatchId) void loadEnrollments(selectedBatchId);
  }, [selectedBatchId, loadEnrollments]);

  // Load classroom polls, chat, attendance & SSE when activeSessionId changes
  const refreshClassroomData = useCallback(async (sessionId: string) => {
    if (!sessionId) return;
    const [pRes, cRes, aRes] = await Promise.all([
      apiRequest<{ polls: LivePollItem[] }>(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(sessionId)}/polls`).catch(() => ({ polls: [] })),
      apiRequest<{ messages: LiveChatItem[] }>(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(sessionId)}/chat`).catch(() => ({ messages: [] })),
      apiRequest<{ activeViewers: number; attendance: AttendanceRow[] }>(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(sessionId)}/attendance`).catch(() => ({ activeViewers: 0, attendance: [] })),
    ]);
    setPolls(pRes.polls || []);
    setChatMessages(cRes.messages || []);
    setAttendance(aRes.attendance || []);
    setActiveViewerCount(aRes.activeViewers || 0);
  }, []);

  useEffect(() => {
    if (!activeSessionId) return;
    void refreshClassroomData(activeSessionId);
    const es = new EventSource(`/api/public/mcq-studio/sessions/${encodeURIComponent(activeSessionId)}/stream`);
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.type === 'poll_opened' || data.type === 'poll_updated' || data.type === 'poll_closed') {
          setPolls((prev) => {
            const exists = prev.some((p) => p.id === data.poll.id);
            return exists ? prev.map((p) => (p.id === data.poll.id ? data.poll : p)) : [data.poll, ...prev];
          });
        } else if (data.type === 'chat_message') {
          setChatMessages((prev) => [...prev.slice(-99), data.message]);
        } else if (data.type === 'chat_moderated') {
          setChatMessages((prev) =>
            data.isDeleted
              ? prev.filter((m) => m.id !== data.messageId)
              : prev.map((m) => (m.id === data.messageId ? { ...m, isPinned: data.isPinned, isResolved: data.isResolved } : m)),
          );
        }
      } catch {
        // ignore keepalive
      }
    };
    const attTimer = window.setInterval(() => {
      void apiRequest<{ activeViewers: number; attendance: AttendanceRow[] }>(
        `/api/mcq-studio/live-lms/sessions/${encodeURIComponent(activeSessionId)}/attendance`,
      )
        .then((a) => {
          setAttendance(a.attendance || []);
          setActiveViewerCount(a.activeViewers || 0);
        })
        .catch(() => undefined);
    }, 15_000);

    return () => {
      es.close();
      window.clearInterval(attTimer);
    };
  }, [activeSessionId, refreshClassroomData]);

  // Cleanup WebRTC on unmount
  const stopBroadcast = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = null;
    }
    setBroadcastStatus('idle');
    setSharingScreen(false);
  }, []);

  useEffect(() => () => stopBroadcast(), [stopBroadcast]);

  // Handlers
  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const pricePaise = Math.max(0, Math.round(Number(bPriceInr || 0) * 100));
      const res = await apiRequest<{ batch: LmsBatchItem }>('/api/mcq-studio/live-lms/batches', {
        method: 'POST',
        body: JSON.stringify({
          title: bTitle,
          subject: bSubject,
          examCategory: bExam,
          description: bDesc,
          pricePaise,
          validityDays: Number(bValidityDays) || 90,
          maxStudents: Number(bMaxStudents) || 100,
          autoApproveFree: true,
        }),
      });
      setBTitle('');
      setBDesc('');
      setShowCreateBatch(false);
      setSelectedBatchId(res.batch.id);
      setClassBatchId(res.batch.id);
      await loadBatches();
      showNotice('ok', `Coaching Batch "${res.batch.title}" created.`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Failed to create batch.');
    }
  };

  const handleTeacherAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId || !addStudentEmail.trim()) return;
    try {
      await apiRequest(`/api/mcq-studio/live-lms/batches/${encodeURIComponent(selectedBatchId)}/enrollments/add`, {
        method: 'POST',
        body: JSON.stringify({ studentEmail: addStudentEmail.trim(), studentName: addStudentName.trim() || undefined }),
      });
      setAddStudentEmail('');
      setAddStudentName('');
      await Promise.all([loadEnrollments(selectedBatchId), loadBatches()]);
      showNotice('ok', 'Student directly enrolled and approved for this batch.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Could not add student.');
    }
  };

  const handleEnrollmentDecision = async (enrollmentId: string, status: 'approved' | 'rejected' | 'revoked') => {
    try {
      await apiRequest(`/api/mcq-studio/live-lms/enrollments/${encodeURIComponent(enrollmentId)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      await Promise.all([loadEnrollments(selectedBatchId), loadBatches()]);
      showNotice('ok', `Enrollment marked ${status}.`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Decision failed.');
    }
  };

  const handleCreateLiveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ session: { id: string; title: string; inviteCode?: string } }>(
        '/api/mcq-studio/live-lms/sessions',
        {
          method: 'POST',
          body: JSON.stringify({
            batchId: accessMode === 'batch_only' ? classBatchId : classBatchId || null,
            title: classTitle,
            subject: classSubject,
            streamMode,
            accessMode,
            youtubeUrl: streamMode === 'youtube' ? youtubeUrl : null,
            maxConcurrentViewers: Number(maxViewers) || 60,
            allowChat: true,
            allowPolls: true,
          }),
        },
      );
      setCreatedSessionId(res.session.id);
      setActiveSessionId(res.session.id);
      setClassTitle('');
      onSessionCreated?.();
      showNotice('ok', `LMS Live Class created (${res.session.id}). Ready to broadcast!`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Failed to schedule live class.');
    }
  };

  const startSelfHostedWhipBroadcast = async (useScreen: boolean) => {
    if (!activeSessionId) {
      showNotice('err', 'Select or create a Live Class first.');
      return;
    }
    stopBroadcast();
    setBroadcastStatus('connecting');
    try {
      const tokenInfo = await apiRequest<BroadcastTokenResponse>(
        `/api/mcq-studio/live-lms/sessions/${encodeURIComponent(activeSessionId)}/broadcast-token`,
        { method: 'POST' },
      );
      setBroadcastInfo(tokenInfo);

      const preset = QUALITY_CONFIG[qualityPreset];
      let stream: MediaStream;
      if (qualityPreset === 'audio_only') {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Microphone requires HTTPS (https://eltnoy.com) and a supported browser.');
        }
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      } else if (useScreen) {
        const screen = await navigator.mediaDevices.getDisplayMedia({
          video: { width: { ideal: preset.width }, height: { ideal: preset.height }, frameRate: { ideal: preset.fps } },
          audio: true,
        });
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }).catch(() => null);
        stream = new MediaStream([
          ...screen.getVideoTracks(),
          ...(mic ? mic.getAudioTracks() : screen.getAudioTracks()),
        ]);
        setSharingScreen(true);
      } else {
        const acquired = await acquireCameraStream({
          width: preset.width,
          height: preset.height,
          frameRate: preset.fps,
          audio: true,
          audioConstraints: { echoCancellation: true, noiseSuppression: true },
          allowVideoOnlyFallback: true,
          allowAudioOnlyFallback: true,
        });
        stream = acquired.stream;
        if (acquired.warning) {
          showNotice('ok', acquired.warning);
        }
      }

      localStreamRef.current = stream;
      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = stream;
      }

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      pcRef.current = pc;

      for (const track of stream.getTracks()) {
        const sender = pc.addTrack(track, stream);
        if (track.kind === 'video' && preset.maxBitrate > 0) {
          const params = sender.getParameters();
          params.encodings = [{ maxBitrate: preset.maxBitrate, maxFramerate: preset.fps }];
          await sender.setParameters(params).catch(() => undefined);
        }
      }

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') setBroadcastStatus('live');
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') setBroadcastStatus('error');
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // Wait briefly for ICE gathering so WHIP server gets candidates immediately
      await new Promise<void>((resolve) => {
        if (pc.iceGatheringState === 'complete') return resolve();
        const timeout = window.setTimeout(resolve, 1800);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') {
            window.clearTimeout(timeout);
            resolve();
          }
        };
      });

      const whipResp = await fetch(tokenInfo.whipUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/sdp' },
        body: pc.localDescription?.sdp || offer.sdp || '',
      });
      if (!whipResp.ok) {
        throw new Error(`ELTNOY Live Server (MediaMTX) rejected WHIP publish (${whipResp.status}). Ensure MediaMTX is running.`);
      }
      const answerSdp = await whipResp.text();
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
      setBroadcastStatus('live');
      showNotice('ok', 'LIVE on ELTNOY Self-Hosted Server! Enrolled batch students can watch now.');
    } catch (err) {
      stopBroadcast();
      setBroadcastStatus('error');
      showNotice('err', formatMediaError(err));
    }
  };

  const toggleMic = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setMicMuted(!track.enabled);
    }
  };

  const toggleCam = () => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setCamOff(!track.enabled);
    }
  };

  const handleLaunchPoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSessionId || !pollQuestion.trim()) return;
    const validOpts = pollOpts.map((o) => o.trim()).filter(Boolean);
    if (validOpts.length < 2) return;
    try {
      await apiRequest(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(activeSessionId)}/polls`, {
        method: 'POST',
        body: JSON.stringify({
          questionText: pollQuestion.trim(),
          options: validOpts,
          correctIndex: pollCorrectIdx < validOpts.length ? pollCorrectIdx : 0,
        }),
      });
      setPollQuestion('');
      showNotice('ok', 'Live Poll pushed to all students!');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Failed to launch poll.');
    }
  };

  const handleClosePoll = async (pollId: string) => {
    try {
      await apiRequest(`/api/mcq-studio/live-lms/polls/${encodeURIComponent(pollId)}/close`, { method: 'POST' });
      showNotice('ok', 'Poll closed & correct answer revealed to students.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Could not close poll.');
    }
  };

  const handleSendTeacherChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSessionId || !teacherReply.trim()) return;
    try {
      await apiRequest(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(activeSessionId)}/chat`, {
        method: 'POST',
        body: JSON.stringify({ message: teacherReply.trim(), isDoubt: false }),
      });
      setTeacherReply('');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Failed to send message.');
    }
  };

  const handleModerateChat = async (msgId: string, patch: { isPinned?: boolean; isResolved?: boolean; isDeleted?: boolean }) => {
    try {
      await apiRequest(`/api/mcq-studio/live-lms/chat/${encodeURIComponent(msgId)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    } catch {
      // ignore
    }
  };

  const exportAttendanceCsv = () => {
    const header = 'Student Name,Joined At,Last Active,Watch Minutes,Online\n';
    const body = attendance
      .map((a) => `"${a.studentName.replace(/"/g, '""')}",${a.joinedAt},${a.lastPingAt},${(a.watchSeconds / 60).toFixed(1)},${a.isOnline ? 'Yes' : 'No'}`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendance-${activeSessionId || 'live'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSessionId || !announcementText.trim()) {
      showNotice('err', 'Select an active live class first to post a pinned announcement.');
      return;
    }
    try {
      const res = await apiRequest<{ message?: { id: string } }>(
        `/api/mcq-studio/live-lms/sessions/${encodeURIComponent(activeSessionId)}/chat`,
        {
          method: 'POST',
          body: JSON.stringify({ message: `📣 Announcement: ${announcementText.trim()}`, isDoubt: false }),
        },
      );
      if (res?.message?.id) {
        await apiRequest(`/api/mcq-studio/live-lms/chat/${encodeURIComponent(res.message.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ isPinned: true }),
        }).catch(() => undefined);
      }
      setAnnouncementText('');
      showNotice('ok', 'Announcement posted & pinned for all students in the live classroom.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Could not post announcement.');
    }
  };

  const visibleChat = doubtsOnly ? chatMessages.filter((m) => m.isDoubt) : chatMessages;
  const totalEnrolled = batches.reduce((acc, b) => acc + (b.enrolledCount || 0), 0);
  const totalPending = batches.reduce((acc, b) => acc + (b.pendingCount || 0), 0);
  const liveSessionsCount = existingSessions.filter((s) => s.status === 'live').length + (broadcastStatus === 'live' ? 1 : 0);
  const selectedBatch = batches.find((b) => b.id === selectedBatchId) || null;
  const searchLower = studentSearch.trim().toLowerCase();
  const filteredEnrollments = searchLower
    ? enrollments.filter(
        (enr) =>
          enr.studentName.toLowerCase().includes(searchLower) ||
          enr.studentEmail.toLowerCase().includes(searchLower) ||
          (enr.utrNumber || '').toLowerCase().includes(searchLower) ||
          enr.status.toLowerCase().includes(searchLower),
      )
    : enrollments;
  const pendingEnrollments = filteredEnrollments.filter((enr) => enr.status === 'pending');
  const approvedEnrollments = filteredEnrollments.filter((enr) => enr.status === 'approved');
  const otherEnrollments = filteredEnrollments.filter((enr) => enr.status !== 'pending' && enr.status !== 'approved');
  const avgWatchMins =
    attendance.length > 0
      ? Math.max(1, Math.round(attendance.reduce((sum, r) => sum + (r.watchSeconds || 0), 0) / attendance.length / 60))
      : 0;

  return (
    <div className="space-y-5">
      {/* ================= CLASSPLUS-STYLE COACHING LMS HEADER ================= */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-bold text-indigo-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              ELTNOY Academy LMS · Coaching Batch &amp; Live Classroom Portal
            </div>
            <h2 className="mt-2 text-xl font-extrabold tracking-tight text-slate-900">
              Batches, Live Classes &amp; Student Management
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Run private coaching batches with direct Eltnoy Server live classes, student approvals, attendance tracking, live polls, and study material.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSubTab('overview');
                setShowCreateBatch(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" /> Create New Batch
            </button>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('studio')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800"
              >
                <Tv className="h-3.5 w-3.5 text-emerald-400" /> Open Live Studio
              </button>
            )}
          </div>
        </div>

        {/* 4 Classplus KPI Summary Cards */}
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setSubTab('overview')}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Active Batches</span>
              <GraduationCap className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{batches.length}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">Private coaching cohorts</p>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('students')}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Enrolled Students</span>
              <Users className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{totalEnrolled}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">Verified batch members</p>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('students')}
            className={`rounded-xl border p-3.5 text-left transition ${
              totalPending > 0
                ? 'border-amber-300 bg-amber-50/70 hover:bg-amber-50'
                : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Pending Approvals</span>
              <ClipboardCheck className={`h-4 w-4 ${totalPending > 0 ? 'text-amber-600' : 'text-slate-400'}`} />
            </div>
            <p className={`mt-1.5 text-2xl font-extrabold ${totalPending > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
              {totalPending}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {totalPending > 0 ? 'UPI requests awaiting review' : 'All admission requests cleared'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('live')}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition hover:border-rose-300 hover:bg-rose-50/40"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Live Classes Now</span>
              <Radio className={`h-4 w-4 ${liveSessionsCount > 0 ? 'animate-pulse text-rose-600' : 'text-slate-400'}`} />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{liveSessionsCount}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {activeViewerCount > 0 ? `${activeViewerCount} students watching` : 'Ready to go live anytime'}
            </p>
          </button>
        </div>

        {/* 6-Tab Classplus Navigation Bar */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-slate-100 pt-4">
          {([
            { id: 'overview', label: 'Overview', icon: BookOpen },
            { id: 'live', label: 'Live Classes', icon: Radio },
            { id: 'students', label: `Students${totalPending > 0 ? ` (${totalPending})` : ''}`, icon: Users },
            { id: 'attendance', label: 'Attendance', icon: ClipboardCheck },
            { id: 'engagement', label: 'Polls & Doubts', icon: BarChart3 },
            { id: 'content', label: 'Study Material & Notices', icon: Megaphone },
          ] as const).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* ================= TAB 1: OVERVIEW (BATCHES DIRECTORY + CREATE DRAWER) ================= */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          {showCreateBatch && (
            <form onSubmit={handleCreateBatch} className="space-y-4 rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <Plus className="h-4 w-4 text-indigo-600" />
                  Create New Coaching Batch
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreateBatch(false)}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                >
                  Close
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Batch Name *</label>
                  <input
                    required
                    value={bTitle}
                    onChange={(e) => setBTitle(e.target.value)}
                    placeholder="e.g., SSC CGL 2027 Foundation Live Batch"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Subject</label>
                  <input value={bSubject} onChange={(e) => setBSubject(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Target Exam / Course</label>
                  <input value={bExam} onChange={(e) => setBExam(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Course Fee (₹ · 0 for Free)</label>
                  <input type="number" min="0" value={bPriceInr} onChange={(e) => setBPriceInr(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Validity (Days)</label>
                    <input type="number" min="1" value={bValidityDays} onChange={(e) => setBValidityDays(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Seat Limit</label>
                    <input type="number" min="1" max="5000" value={bMaxStudents} onChange={(e) => setBMaxStudents(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Batch Syllabus &amp; Highlights</label>
                <textarea rows={2} value={bDesc} onChange={(e) => setBDesc(e.target.value)} placeholder="Daily live classes, live MCQ polls, doubt solving, and PDF notes..." className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreateBatch(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                  Cancel
                </button>
                <button type="submit" className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700">
                  Publish Coaching Batch
                </button>
              </div>
            </form>
          )}

          {/* Batches Grid */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Your Coaching Batches ({batches.length})</h3>
                <p className="text-[11px] text-slate-500">Select any batch to manage students, schedule live classes, or track attendance.</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadBatches()}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingBatches ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                {!showCreateBatch && (
                  <button
                    type="button"
                    onClick={() => setShowCreateBatch(true)}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> New Batch
                  </button>
                )}
              </div>
            </div>

            {batches.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
                <GraduationCap className="mx-auto h-9 w-9 text-indigo-400" />
                <p className="mt-2 text-sm font-bold text-slate-800">No Coaching Batches Created Yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Create your first batch to enroll students, run private live classes, and share notes.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateBatch(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" /> Create Your First Batch
                </button>
              </div>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {batches.map((b) => {
                  const isSelected = selectedBatchId === b.id;
                  return (
                    <div
                      key={b.id}
                      className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/40 ring-1 ring-indigo-500/30'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold text-indigo-800">
                            {b.examCategory || b.subject}
                          </span>
                          <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold text-white">
                            {b.pricePaise > 0 ? `₹${(b.pricePaise / 100).toFixed(0)}` : 'FREE'}
                          </span>
                        </div>
                        <h4 className="mt-2.5 text-sm font-extrabold text-slate-900">{b.title}</h4>
                        <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                          {b.subject} · {b.validityDays} days validity
                        </p>
                        {b.description && (
                          <p className="mt-2 line-clamp-2 text-xs text-slate-600">{b.description}</p>
                        )}
                      </div>

                      <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                          <span>{b.enrolledCount} / {b.maxStudents} Students</span>
                          {b.pendingCount > 0 ? (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              {b.pendingCount} pending
                            </span>
                          ) : (
                            <span className="text-emerald-600">All approved</span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBatchId(b.id);
                              setClassBatchId(b.id);
                              setSubTab('students');
                            }}
                            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                          >
                            Manage Students
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBatchId(b.id);
                              setClassBatchId(b.id);
                              setSubTab('live');
                            }}
                            className="rounded-xl bg-indigo-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700"
                          >
                            Schedule Live
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: LIVE CLASSES (SCHEDULE + DIRECT BROADCASTER) ================= */}
      {subTab === 'live' && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Schedule Live Class Card */}
          <form onSubmit={handleCreateLiveClass} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <Calendar className="h-4 w-4 text-indigo-600" />
                Schedule Live Class
              </h3>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                Direct Server
              </span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Class Topic / Title *</label>
              <input required value={classTitle} onChange={(e) => setClassTitle(e.target.value)} placeholder="e.g., Fundamental Rights Live MCQ Class #1" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Coaching Batch *</label>
                <select value={classBatchId} onChange={(e) => setClassBatchId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs">
                  <option value="">-- Select Batch --</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>{b.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Subject</label>
                <input value={classSubject} onChange={(e) => setClassSubject(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Broadcast Mode</label>
                <select
                  value={streamMode}
                  onChange={(e) => {
                    const m = e.target.value as 'eltnoy_live' | 'audio_board' | 'youtube';
                    setStreamMode(m);
                    if (m !== 'youtube' && accessMode === 'public_youtube') setAccessMode('batch_only');
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="eltnoy_live">Eltnoy Direct Live (Video + Audio)</option>
                  <option value="audio_board">Eltnoy Audio + MCQ Board</option>
                  <option value="youtube">YouTube Live (Optional)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Classroom Access</label>
                <select value={accessMode} onChange={(e) => setAccessMode(e.target.value as 'batch_only' | 'invite_code' | 'public_youtube')} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs">
                  <option value="batch_only">Enrolled Batch Students Only</option>
                  <option value="invite_code">Private Invite Code</option>
                  {streamMode === 'youtube' && <option value="public_youtube">Public (YouTube Only)</option>}
                </select>
              </div>
            </div>
            {streamMode === 'youtube' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700">YouTube Live URL</label>
                <input required value={youtubeUrl} onChange={(e) => setYoutubeUrl(e.target.value)} placeholder="https://youtube.com/live/..." className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700">Classroom Seat Limit (Concurrent Students)</label>
                <input type="number" min="1" max="250" value={maxViewers} onChange={(e) => setMaxViewers(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
            )}
            <button type="submit" className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700">
              Create &amp; Select Live Class
            </button>

            {existingSessions.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <label className="block text-xs font-semibold text-slate-700">Or Select an Existing Class Session</label>
                <select value={activeSessionId} onChange={(e) => setActiveSessionId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs">
                  <option value="">-- Choose Session --</option>
                  {createdSessionId && !existingSessions.some((s) => s.id === createdSessionId) && (
                    <option value={createdSessionId}>New Session ({createdSessionId})</option>
                  )}
                  {existingSessions.map((s) => (
                    <option key={s.id} value={s.id}>[{s.status.toUpperCase()}] {s.title}</option>
                  ))}
                </select>
              </div>
            )}
          </form>

          {/* Direct Eltnoy Server Broadcaster + OBS Digital Board Key */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <Radio className={`h-4 w-4 ${broadcastStatus === 'live' ? 'animate-pulse text-rose-600' : 'text-indigo-600'}`} />
                  Direct Live Broadcast Console
                </h3>
                <p className="text-[11px] text-slate-500">Stream directly to your batch students with low-latency video or open the MCQ Circle-Cam Studio.</p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  broadcastStatus === 'live'
                    ? 'bg-rose-100 text-rose-700'
                    : broadcastStatus === 'connecting'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {broadcastStatus === 'live' ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {broadcastStatus === 'live' ? 'LIVE ON AIR' : broadcastStatus.toUpperCase()}
              </span>
            </div>

            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-slate-950">
              <video ref={previewVideoRef} autoPlay muted playsInline className="h-full w-full object-contain" />
              {broadcastStatus === 'idle' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center text-slate-400">
                  <Video className="h-8 w-8 opacity-60" />
                  <p className="mt-2 text-xs font-medium text-slate-300">Select a scheduled class and quality preset, then click Go Live.</p>
                  {onNavigateTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('studio')}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-white/20"
                    >
                      <Tv className="h-3.5 w-3.5" /> Want MCQ Board + Circle Teacher Cam? Open Live Studio
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              {(Object.keys(QUALITY_CONFIG) as QualityPreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  disabled={broadcastStatus === 'live'}
                  onClick={() => setQualityPreset(key)}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    qualityPreset === key ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900">{QUALITY_CONFIG[key].label}</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">{QUALITY_CONFIG[key].desc}</p>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {broadcastStatus !== 'live' ? (
                <>
                  <button
                    type="button"
                    disabled={!activeSessionId || broadcastStatus === 'connecting'}
                    onClick={() => void startSelfHostedWhipBroadcast(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    <Radio className="h-3.5 w-3.5" /> Go Live (Camera + Mic)
                  </button>
                  <button
                    type="button"
                    disabled={!activeSessionId || broadcastStatus === 'connecting'}
                    onClick={() => void startSelfHostedWhipBroadcast(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Monitor className="h-3.5 w-3.5" /> Go Live (Screen + Mic)
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={toggleMic} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800">
                    {micMuted ? <MicOff className="h-3.5 w-3.5 text-rose-600" /> : <Mic className="h-3.5 w-3.5 text-emerald-600" />}
                    {micMuted ? 'Unmute Mic' : 'Mute Mic'}
                  </button>
                  <button type="button" onClick={toggleCam} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800">
                    {camOff ? <VideoOff className="h-3.5 w-3.5 text-rose-600" /> : <Video className="h-3.5 w-3.5 text-emerald-600" />}
                    {camOff ? 'Turn On Video' : 'Pause Video'}
                  </button>
                  <button type="button" onClick={stopBroadcast} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white">
                    {sharingScreen ? <MonitorOff className="h-3.5 w-3.5" /> : <Radio className="h-3.5 w-3.5" />}
                    End Broadcast
                  </button>
                </>
              )}
            </div>

            {broadcastInfo && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-700">
                <p className="font-bold text-slate-900">OBS Studio / Digital Board Stream Details:</p>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <code className="truncate rounded bg-white px-2 py-1 text-slate-800">{broadcastInfo.rtmpServerUrl}</code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(broadcastInfo.rtmpStreamKey);
                      showNotice('ok', 'OBS Stream Key copied to clipboard!');
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold hover:bg-slate-100"
                  >
                    <Copy className="h-3 w-3" /> Copy Stream Key
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 3: STUDENTS & ADMISSIONS ================= */}
      {subTab === 'students' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Student Roster &amp; Admission Approvals
              </h3>
              <p className="text-[11px] text-slate-500">
                {selectedBatch ? `Managing batch: ${selectedBatch.title}` : 'Choose a batch below to view and approve enrolled students.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedBatchId}
                onChange={(e) => {
                  setSelectedBatchId(e.target.value);
                  setClassBatchId(e.target.value);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="">-- Select Batch --</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.enrolledCount}/{b.maxStudents})
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search name, email or UTR..."
                  className="rounded-xl border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
            </div>
          </div>

          {selectedBatchId ? (
            <>
              {/* Direct Add Student Bar */}
              <form onSubmit={handleTeacherAddStudent} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <span className="text-xs font-bold text-slate-700">Add Student Directly:</span>
                <input
                  type="email"
                  required
                  value={addStudentEmail}
                  onChange={(e) => setAddStudentEmail(e.target.value)}
                  placeholder="Student email address..."
                  className="min-w-[200px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  value={addStudentName}
                  onChange={(e) => setAddStudentName(e.target.value)}
                  placeholder="Student name (optional)"
                  className="w-44 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <button type="submit" className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">
                  + Add to Batch
                </button>
              </form>

              {/* Pending UPI Approvals */}
              {pendingEnrollments.length > 0 && (
                <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
                  <p className="text-xs font-extrabold text-amber-900">
                    Pending Admission Requests ({pendingEnrollments.length})
                  </p>
                  {pendingEnrollments.map((enr) => (
                    <div key={enr.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs">
                      <div>
                        <p className="font-bold text-slate-900">
                          {enr.studentName} <span className="font-normal text-slate-500">({enr.studentEmail})</span>
                        </p>
                        <p className="text-[11px] text-amber-700">
                          {enr.utrNumber ? `UPI UTR: ${enr.utrNumber}` : `Mode: ${enr.paymentMode}`}
                          {enr.amountPaise > 0 ? ` · ₹${(enr.amountPaise / 100).toFixed(0)}` : ''}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => void handleEnrollmentDecision(enr.id, 'approved')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> Approve
                        </button>
                        <button type="button" onClick={() => void handleEnrollmentDecision(enr.id, 'rejected')} className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700">
                          <XCircle className="h-3 w-3" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Approved Students Table */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  Enrolled Students ({approvedEnrollments.length})
                </p>
                <div className="max-h-96 space-y-1.5 overflow-y-auto">
                  {approvedEnrollments.map((enr) => (
                    <div key={enr.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {enr.studentName} <span className="font-normal text-slate-500">({enr.studentEmail})</span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          <span className="font-semibold text-emerald-600">Active</span>
                          {enr.utrNumber ? ` · UTR: ${enr.utrNumber}` : ` · ${enr.paymentMode}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleEnrollmentDecision(enr.id, 'revoked')}
                        className="rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        Remove Access
                      </button>
                    </div>
                  ))}
                  {otherEnrollments.map((enr) => (
                    <div key={enr.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2 text-xs">
                      <div>
                        <p className="font-semibold text-slate-700">
                          {enr.studentName} <span className="font-normal text-slate-500">({enr.studentEmail})</span>
                        </p>
                        <p className="text-[11px] text-rose-600">Status: {enr.status}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleEnrollmentDecision(enr.id, 'approved')}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        Re-Approve
                      </button>
                    </div>
                  ))}
                  {approvedEnrollments.length === 0 && otherEnrollments.length === 0 && pendingEnrollments.length === 0 && (
                    <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
                      No students found in this batch yet. Add a student above or share your batch link.
                    </p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
              Create or select a coaching batch first to manage student enrollments.
            </p>
          )}
        </div>
      )}

      {/* ================= TAB 4: ATTENDANCE REPORT & CSV EXPORT ================= */}
      {subTab === 'attendance' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <ClipboardCheck className="h-4 w-4 text-emerald-600" />
                Live Class Attendance Register
              </h3>
              <p className="text-[11px] text-slate-500">Automatic join-time and watch-duration tracking for every live class.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeSessionId}
                onChange={(e) => setActiveSessionId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="">-- Select Class Session --</option>
                {createdSessionId && !existingSessions.some((s) => s.id === createdSessionId) && (
                  <option value={createdSessionId}>New Session ({createdSessionId})</option>
                )}
                {existingSessions.map((s) => (
                  <option key={s.id} value={s.id}>[{s.status.toUpperCase()}] {s.title}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={attendance.length === 0}
                onClick={exportAttendanceCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" /> Export Attendance CSV
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <p className="text-[11px] font-semibold text-emerald-700">Online Right Now</p>
              <p className="mt-1 text-xl font-extrabold text-emerald-900">{activeViewerCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold text-slate-600">Total Present</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">{attendance.length}</p>
            </div>
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
              <p className="text-[11px] font-semibold text-indigo-700">Avg. Watch Time</p>
              <p className="mt-1 text-xl font-extrabold text-indigo-900">{avgWatchMins} min</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-600">
                <tr>
                  <th className="px-3.5 py-2.5">Student</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Joined At</th>
                  <th className="px-3.5 py-2.5 text-right">Watch Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attendance.map((row) => (
                  <tr key={row.studentId} className="hover:bg-slate-50/60">
                    <td className="px-3.5 py-2.5 font-semibold text-slate-900">{row.studentName}</td>
                    <td className="px-3.5 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          row.isOnline ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${row.isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                        {row.isOnline ? 'Online' : 'Left'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-500">
                      {row.joinedAt ? new Date(row.joinedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-semibold text-slate-700">
                      {Math.max(1, Math.round(row.watchSeconds / 60))} min
                    </td>
                  </tr>
                ))}
                {attendance.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-xs text-slate-400">
                      {activeSessionId
                        ? 'Attendance records appear automatically as batch students join this live class.'
                        : 'Select a live class session above to view its attendance register.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= TAB 5: POLLS & DOUBTS ================= */}
      {subTab === 'engagement' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <span className="text-xs font-bold text-slate-700">Active Live Classroom Session:</span>
            <select
              value={activeSessionId}
              onChange={(e) => setActiveSessionId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="">-- Select Class Session --</option>
              {createdSessionId && !existingSessions.some((s) => s.id === createdSessionId) && (
                <option value={createdSessionId}>New Session ({createdSessionId})</option>
              )}
              {existingSessions.map((s) => (
                <option key={s.id} value={s.id}>[{s.status.toUpperCase()}] {s.title}</option>
              ))}
            </select>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Live MCQ Polls */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <BarChart3 className="h-4 w-4 text-indigo-600" />
                Live MCQ Polls
              </h3>
              <form onSubmit={handleLaunchPoll} className="space-y-2">
                <input
                  required
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="Type a quick MCQ poll question..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  {pollOpts.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        name="correctPollOpt"
                        checked={pollCorrectIdx === idx}
                        onChange={() => setPollCorrectIdx(idx)}
                        title="Mark correct option"
                      />
                      <input
                        value={opt}
                        onChange={(e) => setPollOpts((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
                      />
                    </div>
                  ))}
                </div>
                <button type="submit" disabled={!activeSessionId} className="w-full rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50">
                  Launch Live Poll to Students
                </button>
              </form>

              <div className="max-h-80 space-y-2 overflow-y-auto pt-2">
                {polls.map((p) => (
                  <div key={p.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-slate-900">{p.questionText}</p>
                      {p.status === 'open' && (
                        <button type="button" onClick={() => void handleClosePoll(p.id)} className="shrink-0 rounded-lg bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                          Close &amp; Reveal
                        </button>
                      )}
                    </div>
                    <div className="mt-2 space-y-1">
                      {p.options.map((opt, idx) => {
                        const pct = p.totalVotes > 0 ? Math.round(((p.counts[idx] || 0) / p.totalVotes) * 100) : 0;
                        const isCorrect = p.correctIndex === idx;
                        return (
                          <div key={idx} className="space-y-0.5">
                            <div className="flex justify-between text-[11px]">
                              <span className={isCorrect ? 'font-bold text-emerald-700' : 'text-slate-700'}>{opt}</span>
                              <span className="font-semibold text-slate-600">{pct}% ({p.counts[idx] || 0})</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div className={`h-full ${isCorrect ? 'bg-emerald-500' : 'bg-indigo-500'}`} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {polls.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-400">No polls launched in this session yet.</p>
                )}
              </div>
            </div>

            {/* Live Chat & Doubt Queue */}
            <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <MessageSquare className="h-4 w-4 text-emerald-600" />
                  Classroom Chat &amp; Doubt Queue
                </h3>
                <button
                  type="button"
                  onClick={() => setDoubtsOnly((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                    doubtsOnly ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <HelpCircle className="h-3 w-3" /> Doubts Only
                </button>
              </div>

              <div className="my-3 max-h-80 flex-1 space-y-2 overflow-y-auto">
                {visibleChat.map((m) => (
                  <div key={m.id} className={`rounded-xl border p-2.5 text-xs ${m.isPinned ? 'border-indigo-300 bg-indigo-50/60' : m.isDoubt ? 'border-amber-200 bg-amber-50/50' : 'border-slate-200'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {m.senderName}
                        {m.senderRole === 'teacher' && <span className="ml-1 rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] text-white">FACULTY</span>}
                        {m.isDoubt && <span className="ml-1 rounded bg-amber-500 px-1.5 py-0.5 text-[9px] text-white">{m.isResolved ? 'RESOLVED' : 'DOUBT'}</span>}
                      </span>
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => void handleModerateChat(m.id, { isPinned: !m.isPinned })} title="Pin" className="text-slate-400 hover:text-indigo-600">
                          <Pin className="h-3 w-3" />
                        </button>
                        {m.isDoubt && !m.isResolved && (
                          <button type="button" onClick={() => void handleModerateChat(m.id, { isResolved: true })} title="Mark Resolved" className="text-slate-400 hover:text-emerald-600">
                            <CheckCircle2 className="h-3 w-3" />
                          </button>
                        )}
                        <button type="button" onClick={() => void handleModerateChat(m.id, { isDeleted: true })} title="Delete" className="text-slate-400 hover:text-rose-600">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 text-slate-700">{m.message}</p>
                  </div>
                ))}
                {visibleChat.length === 0 && <p className="py-8 text-center text-xs text-slate-400">No student messages or doubts yet.</p>}
              </div>

              <form onSubmit={handleSendTeacherChat} className="flex gap-2">
                <input
                  value={teacherReply}
                  onChange={(e) => setTeacherReply(e.target.value)}
                  placeholder="Reply to students..."
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button type="submit" disabled={!activeSessionId} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                  Send
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 6: STUDY MATERIAL & NOTICES (CLASSPLUS CONTENT HUB) ================= */}
      {subTab === 'content' && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Pinned Class Announcement Composer */}
          <form onSubmit={handleSendAnnouncement} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Megaphone className="h-4 w-4 text-indigo-600" />
              Send Class Announcement
            </h3>
            <p className="text-xs text-slate-500">
              Post a pinned notice directly into your active live classroom so every student sees schedule updates, homework, or exam alerts.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Target Live Class</label>
              <select
                value={activeSessionId}
                onChange={(e) => setActiveSessionId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">-- Select Class Session --</option>
                {existingSessions.map((s) => (
                  <option key={s.id} value={s.id}>[{s.status.toUpperCase()}] {s.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Notice Message *</label>
              <textarea
                required
                rows={4}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="e.g., Today's Polity PDF notes are uploaded in PDF Mart. Mock test starts tomorrow at 8:00 PM."
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={!activeSessionId || !announcementText.trim()}
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              Pin &amp; Broadcast Announcement
            </button>
          </form>

          {/* Classplus-Style Quick Access Content Modules */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <h3 className="text-sm font-extrabold text-slate-900">Batch Content &amp; Teaching Tools</h3>
            <p className="text-xs text-slate-500">
              Jump directly to your connected study material, MCQ tests, class recordings, or the live MCQ teaching studio.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onNavigateTab?.('pdf-mart')}
                className="flex items-start gap-3 rounded-2xl border border-slate-200 p-4 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <div className="rounded-xl bg-indigo-100 p-2.5 text-indigo-700">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900">PDF Notes &amp; Study Material</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Upload chapter PDFs, DPP sheets, and paid or free notes.</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab?.('mcq-question-bank')}
                className="flex items-start gap-3 rounded-2xl border border-slate-200 p-4 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40"
              >
                <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-700">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900">MCQ Question Bank &amp; Tests</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Create chapter-wise MCQ tests, PYQs, and timed mock exams.</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab?.('recordings')}
                className="flex items-start gap-3 rounded-2xl border border-slate-200 p-4 text-left transition hover:border-amber-300 hover:bg-amber-50/40"
              >
                <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700">
                  <Film className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900">Recorded Lectures Vault</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Manage auto-compressed class replays for student revision.</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab?.('studio')}
                className="flex items-start gap-3 rounded-2xl border border-slate-200 p-4 text-left transition hover:border-rose-300 hover:bg-rose-50/40"
              >
                <div className="rounded-xl bg-rose-100 p-2.5 text-rose-700">
                  <Tv className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900">Live MCQ Studio (Circle Cam)</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Teach live MCQs on screen with floating circular teacher video.</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  Bookmark,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudUpload,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Film,
  FolderOpen,
  HelpCircle,
  KeyRound,
  Layers,
  ListChecks,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MoreHorizontal,
  Palette,
  Paperclip,
  Pause,
  PenTool,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Server,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Square,
  Upload,
  Users,
  Video,
  VideoOff,
  Wand2,
  Wifi,
  Youtube,
} from 'lucide-react';
import { LiveWhiteboardCanvas } from './LiveWhiteboardCanvas';
import {
  MCQ_PLATFORM_COMMISSION_PERCENT,
  MCQ_THEMES,
  type McqChannelProfile,
  type McqPdfMartItem,
  type McqQuestionBankFolder,
  type McqQuestionView,
  type McqSessionDetail,
  type McqSessionSummary,
  type McqThemeKey,
  type McqThemePreset,
  type McqWallet,
} from './types';
import { TeacherCamChromaBox } from './TeacherCamChromaBox';
import { acquireCameraStream, formatMediaError } from './cameraHelper';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

type BroadcastLayoutMode = 'mcq-focus' | 'split' | 'camera-focus' | 'presentation' | 'custom';
type AspectRatioMode = '16:9' | '4:3' | '1:1';

const formatTimerMMSS = (secs: number): string => {
  const safe = Math.max(0, Math.floor(secs));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const formatStorageBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

export interface McqTeachingStudioViewProps {
  activeSession: McqSessionDetail | null;
  mySessions: McqSessionSummary[];
  myChannel: McqChannelProfile | null;
  wallet: McqWallet | null;
  currentQ: McqQuestionView | null;
  activeTheme: McqThemePreset;
  stageRef: React.RefObject<HTMLDivElement | null>;
  webcamVideoRef: React.RefObject<HTMLVideoElement | null>;
  webcamStream: MediaStream | null;
  micMuted: boolean;
  isFullscreen: boolean;
  isRecording: boolean;
  lastRecordedBlob: { blob: Blob; filename?: string } | null;
  uploadingRecording: boolean;
  timerDuration: number;
  timeLeft: number;
  timerRunning: boolean;
  liveTickerEdit: string;
  pdfMartItems: McqPdfMartItem[];
  selectedMartIdForSession: string;
  noteTitle: string;
  noteUrl: string;
  notePriceInr: string;
  onSetTimerDuration: (secs: number) => void;
  onSetTimeLeft: (secs: number) => void;
  onSetTimerRunning: (running: boolean) => void;
  onSetLiveTickerEdit: (text: string) => void;
  onOpenTeacherSession: (sessionId: string) => void;
  onGoLive: (sessionId: string) => Promise<boolean> | void;
  onEndSession: () => void;
  onSendControl: (
    payload: {
      action: 'goto' | 'select_option' | 'clear_selection' | 'toggle_explanation' | 'set_theme' | 'set_ticker' | 'set_timer';
      questionIndex?: number;
      optionIndex?: number;
      themeKey?: McqThemeKey;
      tickerText?: string;
      timerSeconds?: number;
    },
    opts?: { keepTimerRunning?: boolean },
  ) => void;
  onToggleWebcam: () => void;
  onToggleMic: () => void;
  onToggleFullscreen: () => void;
  onToggleLocalRecording: () => void;
  onUploadRecordingToCloud: () => void;
  onShareClass: () => void;
  onSelectMartForSession: (martId: string) => void;
  onSetNoteTitle: (v: string) => void;
  onSetNoteUrl: (v: string) => void;
  onSetNotePriceInr: (v: string) => void;
  onAttachNote: () => void;
  onNavigateTab: (tab: string) => void;
  onBackToDashboard?: () => void;
  questionBankFolders?: McqQuestionBankFolder[];
  onReloadActiveSession?: () => void;
  onNotify: (kind: 'ok' | 'err', msg: string) => void;
}

export const McqTeachingStudioView: React.FC<McqTeachingStudioViewProps> = ({
  activeSession,
  mySessions,
  myChannel,
  wallet,
  currentQ,
  activeTheme,
  stageRef,
  webcamVideoRef,
  webcamStream,
  micMuted,
  isFullscreen,
  isRecording,
  lastRecordedBlob,
  uploadingRecording,
  timerDuration,
  timeLeft,
  timerRunning,
  liveTickerEdit,
  pdfMartItems,
  selectedMartIdForSession,
  noteTitle,
  noteUrl,
  notePriceInr,
  onSetTimerDuration,
  onSetTimeLeft,
  onSetTimerRunning,
  onSetLiveTickerEdit,
  onOpenTeacherSession,
  onGoLive,
  onEndSession,
  onSendControl,
  onToggleWebcam,
  onToggleMic,
  onToggleFullscreen,
  onToggleLocalRecording,
  onUploadRecordingToCloud,
  onShareClass,
  onSelectMartForSession,
  onSetNoteTitle,
  onSetNoteUrl,
  onSetNotePriceInr,
  onAttachNote,
  onNavigateTab,
  onBackToDashboard,
  questionBankFolders = [],
  onReloadActiveSession,
  onNotify,
}) => {
  const [layoutMode, setLayoutMode] = useState<BroadcastLayoutMode>('mcq-focus');
  const [camOverlayMode, setCamOverlayMode] = useState<'circle-sm' | 'circle-lg' | 'side-card'>('circle-sm');
  const [camCorner, setCamCorner] = useState<'bottom-right' | 'top-right' | 'bottom-left'>('bottom-right');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioMode>('16:9');
  const [autoNext, setAutoNext] = useState(true);
  const [shuffleMode, setShuffleMode] = useState(false);
  const [chromaActive, setChromaActive] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [camShape, setCamShape] = useState<'circle' | 'rect'>('circle');
  const [camSizePx, setCamSizePx] = useState<number>(148);
  const [camOffset, setCamOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const camDragRef = useRef<{ dragging: boolean; startX: number; startY: number; origX: number; origY: number }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCamId, setSelectedCamId] = useState<string>('');
  const [netRttMs, setNetRttMs] = useState<number | null>(null);

  // Sync camera overlay preset size when toggling between Circle Cam & Big Circle
  useEffect(() => {
    if (camOverlayMode === 'circle-lg') setCamSizePx(204);
    else if (camOverlayMode === 'circle-sm') setCamSizePx(148);
  }, [camOverlayMode]);

  // Enumerate available camera devices for camera switching
  useEffect(() => {
    let active = true;
    const loadCams = async () => {
      try {
        if (!navigator.mediaDevices?.enumerateDevices) return;
        const devs = await navigator.mediaDevices.enumerateDevices();
        if (!active) return;
        const cams = devs.filter((d) => d.kind === 'videoinput');
        setVideoDevices(cams);
        if (cams.length > 0) {
          setSelectedCamId((prev) => prev || cams[0].deviceId);
        }
      } catch {
        // Ignore permission-gated enumeration errors
      }
    };
    void loadCams();
    return () => {
      active = false;
    };
  }, [webcamStream]);

  // Live network quality (RTT) monitor
  useEffect(() => {
    let active = true;
    const measure = async () => {
      const start = performance.now();
      try {
        await fetch('/api/health', { method: 'GET', cache: 'no-store' });
        if (active) setNetRttMs(Math.round(performance.now() - start));
      } catch {
        if (active) setNetRttMs(null);
      }
    };
    void measure();
    const timer = window.setInterval(() => void measure(), 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Prevent accidental page unload/navigation while live broadcast is active
  useEffect(() => {
    const isLive = activeSession?.status === 'live';
    if (!isLive) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [activeSession?.status]);
  const [tickerPaused, setTickerPaused] = useState(false);
  const [showTickerEditor, setShowTickerEditor] = useState(false);
  const [showStatusPopover, setShowStatusPopover] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showTopicSummaryModal, setShowTopicSummaryModal] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [qPageOffset, setQPageOffset] = useState(0);
  const autoAdvanceLockRef = useRef(false);
  const chromaCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Direct Eltnoy Live Server (MediaMTX WebRTC WHIP) + Optional YouTube Live state
  const [broadcastMode, setBroadcastMode] = useState<'eltnoy_server' | 'youtube_optional'>('eltnoy_server');
  const [broadcastSource, setBroadcastSource] = useState<'camera' | 'screen'>('camera');
  const [serverStreamStatus, setServerStreamStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [serverStreamError, setServerStreamError] = useState<string | null>(null);
  const [serverLiveSeconds, setServerLiveSeconds] = useState(0);
  const [obsCredentials, setObsCredentials] = useState<{ rtmpServerUrl: string; rtmpStreamKey: string; expiresAt: string } | null>(null);
  const [showObsPanel, setShowObsPanel] = useState(false);
  const [loadingObsKey, setLoadingObsKey] = useState(false);
  const [copiedField, setCopiedField] = useState<'url' | 'key' | null>(null);
  const [youtubeOptionalUrl, setYoutubeOptionalUrl] = useState('');
  const whipPcRef = useRef<RTCPeerConnection | null>(null);
  const ownBroadcastStreamRef = useRef<MediaStream | null>(null);
  const [localCamStream, setLocalCamStream] = useState<MediaStream | null>(null);
  const [importFolderId, setImportFolderId] = useState('');
  const [importingSeries, setImportingSeries] = useState(false);
  const effectiveWebcamStream = webcamStream || localCamStream;

  useEffect(() => {
    const video = webcamVideoRef.current;
    if (!video) return;
    if (effectiveWebcamStream) {
      if (video.srcObject !== effectiveWebcamStream) {
        video.srcObject = effectiveWebcamStream;
      }
      void video.play().catch(() => undefined);
    } else {
      video.srcObject = null;
    }
  }, [effectiveWebcamStream, webcamVideoRef, layoutMode, camOverlayMode]);

  const handleQuickImportSeries = async () => {
    if (!activeSession) return;
    const fid =
      importFolderId ||
      questionBankFolders.find((f) => f.questionCount > 0)?.id ||
      questionBankFolders[0]?.id ||
      '';
    if (!fid) {
      onNotify('err', 'Please select an MCQ Series to import.');
      return;
    }
    setImportingSeries(true);
    try {
      const res = await fetch(
        `/api/mcq-studio/live-lms/sessions/${encodeURIComponent(activeSession.id)}/import-folder`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ folderId: fid, replaceExisting: true }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Unable to import MCQ Series.');
      onNotify(
        'ok',
        `Imported ${data.importedCount ?? 0} MCQs from "${data.folderName || 'Series'}" into live class.`,
      );
      onReloadActiveSession?.();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Unable to import MCQ Series.');
    } finally {
      setImportingSeries(false);
    }
  };

  useEffect(() => {
    setYoutubeOptionalUrl(activeSession?.youtubeUrl ?? '');
  }, [activeSession?.id, activeSession?.youtubeUrl]);

  useEffect(() => {
    if (serverStreamStatus !== 'live') return;
    const id = window.setInterval(() => {
      setServerLiveSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [serverStreamStatus]);

  const stopDirectServerBroadcast = (alsoEndSession = false) => {
    try {
      whipPcRef.current?.close();
    } catch {
      // ignore close errors
    }
    whipPcRef.current = null;
    if (ownBroadcastStreamRef.current) {
      for (const track of ownBroadcastStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      ownBroadcastStreamRef.current = null;
    }
    setLocalCamStream(null);
    setServerStreamStatus('idle');
    setServerLiveSeconds(0);
    if (alsoEndSession && activeSession?.status === 'live') {
      onEndSession();
    }
  };

  useEffect(() => {
    return () => {
      try {
        whipPcRef.current?.close();
      } catch {
        // ignore
      }
      if (ownBroadcastStreamRef.current) {
        for (const track of ownBroadcastStreamRef.current.getTracks()) {
          try {
            track.stop();
          } catch {
            // ignore
          }
        }
      }
    };
  }, []);

  const fetchBroadcastToken = async (sessionId: string) => {
    const res = await fetch(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(sessionId)}/broadcast-token`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const data = (await res.json().catch(() => ({}))) as {
      whipUrl?: string;
      rtmpServerUrl?: string;
      rtmpStreamKey?: string;
      expiresAt?: string;
      error?: string;
    };
    if (!res.ok || !data.whipUrl) {
      throw new Error(data.error || `Unable to initialize live broadcast (${res.status}).`);
    }
    return {
      whipUrl: data.whipUrl,
      rtmpServerUrl: data.rtmpServerUrl ?? '',
      rtmpStreamKey: data.rtmpStreamKey ?? '',
      expiresAt: data.expiresAt ?? '',
    };
  };

  const startDirectServerBroadcast = async (sourceOverride?: 'camera' | 'screen') => {
    if (!activeSession) {
      onNotify?.('err', 'Select or create a session first to go live.');
      return;
    }
    if (activeSession.status !== 'live' && (!activeSession.questions || activeSession.questions.length === 0)) {
      const msg = 'Import an MCQ Series (at least 1 question) before going live.';
      setServerStreamError(msg);
      setServerStreamStatus('error');
      onNotify?.('err', msg);
      return;
    }
    const source = sourceOverride ?? broadcastSource;
    setServerStreamError(null);
    setServerStreamStatus('connecting');
    try {
      if (activeSession.status !== 'live') {
        const started = await onGoLive(activeSession.id);
        if (started === false) {
          setServerStreamStatus('idle');
          return;
        }
      }
      const tokenData = await fetchBroadcastToken(activeSession.id);
      setObsCredentials({
        rtmpServerUrl: tokenData.rtmpServerUrl,
        rtmpStreamKey: tokenData.rtmpStreamKey,
        expiresAt: tokenData.expiresAt,
      });

      let mediaStream: MediaStream;
      if (source === 'screen') {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 20, max: 30 } },
          audio: true,
        });
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          for (const t of micStream.getAudioTracks()) displayStream.addTrack(t);
        } catch {
          // Proceed with display audio or silent screen share
        }
        mediaStream = displayStream;
        ownBroadcastStreamRef.current = displayStream;
      } else if (webcamStream && webcamStream.getVideoTracks().some((t) => t.readyState === 'live')) {
        const liveVideoTracks = webcamStream.getVideoTracks().filter((t) => t.readyState === 'live');
        const liveAudioTracks = webcamStream.getAudioTracks().filter((t) => t.readyState === 'live');
        if (liveAudioTracks.length > 0) {
          mediaStream = webcamStream;
        } else {
          const combined = new MediaStream([...liveVideoTracks]);
          try {
            const micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            for (const t of micStream.getAudioTracks()) combined.addTrack(t);
            ownBroadcastStreamRef.current = micStream;
          } catch {
            // Proceed with video-only if mic unavailable
          }
          mediaStream = combined;
        }
      } else {
        const acquired = await acquireCameraStream({
          width: 854,
          height: 480,
          frameRate: 24,
          deviceId: selectedCamId || undefined,
          audio: true,
          allowVideoOnlyFallback: true,
          allowAudioOnlyFallback: true,
        });
        mediaStream = acquired.stream;
        ownBroadcastStreamRef.current = acquired.stream;
        if (acquired.hasVideo) {
          setLocalCamStream(acquired.stream);
        }
        if (acquired.warning) {
          onNotify?.('ok', acquired.warning);
        }
      }

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      whipPcRef.current = pc;

      for (const track of mediaStream.getTracks()) {
        const sender = pc.addTrack(track, mediaStream);
        if (track.kind === 'video') {
          try {
            const params = sender.getParameters();
            if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
            params.encodings[0].maxBitrate = 750_000;
            await sender.setParameters(params);
          } catch {
            // Some browsers restrict bitrate parameters before negotiation
          }
        }
      }

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
          setServerStreamError('Connection interrupted. Click Start Direct Server Live to reconnect.');
          setServerStreamStatus('error');
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      await new Promise<void>((resolve) => {
        if (pc.iceGatheringState === 'complete') {
          resolve();
          return;
        }
        const timeout = window.setTimeout(resolve, 2000);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') {
            window.clearTimeout(timeout);
            resolve();
          }
        };
      });

      const localSdp = pc.localDescription?.sdp || offer.sdp || '';
      const whipResp = await fetch(tokenData.whipUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/sdp' },
        body: localSdp,
      });
      if (!whipResp.ok) {
        const errText = await whipResp.text().catch(() => '');
        throw new Error(errText || `Live server rejected stream (${whipResp.status}).`);
      }
      const answerSdp = await whipResp.text();
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });

      setServerLiveSeconds(0);
      setServerStreamStatus('live');
      onNotify?.('ok', 'You are now LIVE on Eltnoy Direct Server (Low-Latency LMS).');
    } catch (err) {
      stopDirectServerBroadcast(false);
      const msg = formatMediaError(err);
      setServerStreamError(msg);
      setServerStreamStatus('error');
      onNotify?.('err', msg);
    }
  };

  const handleLoadObsCredentials = async () => {
    if (!activeSession) return;
    if (showObsPanel && obsCredentials) {
      setShowObsPanel(false);
      return;
    }
    setLoadingObsKey(true);
    try {
      const tokenData = await fetchBroadcastToken(activeSession.id);
      setObsCredentials({
        rtmpServerUrl: tokenData.rtmpServerUrl,
        rtmpStreamKey: tokenData.rtmpStreamKey,
        expiresAt: tokenData.expiresAt,
      });
      setShowObsPanel(true);
    } catch (err) {
      onNotify?.('err', err instanceof Error ? err.message : 'Failed to generate OBS stream key.');
    } finally {
      setLoadingObsKey(false);
    }
  };

  const copyStudioField = (field: 'url' | 'key', value: string) => {
    void navigator.clipboard.writeText(value);
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1800);
  };

  // Reset auto-advance lock whenever timeLeft rises above 0
  useEffect(() => {
    if (timeLeft > 0) {
      autoAdvanceLockRef.current = false;
    }
  }, [timeLeft]);

  // Auto-advance to next question when timer hits 0 and Auto Next Question is enabled
  useEffect(() => {
    if (!autoNext || !timerRunning || timeLeft > 0 || !activeSession) return;
    if (autoAdvanceLockRef.current) return;
    const len = activeSession.questions.length;
    if (len <= 1) {
      onSetTimerRunning(false);
      return;
    }
    const cur = activeSession.currentQuestionIndex;
    if (shuffleMode) {
      autoAdvanceLockRef.current = true;
      let nextIdx = cur;
      while (nextIdx === cur) {
        nextIdx = Math.floor(Math.random() * len);
      }
      onSetTimeLeft(timerDuration);
      onSendControl({ action: 'goto', questionIndex: nextIdx }, { keepTimerRunning: true });
    } else if (cur < len - 1) {
      autoAdvanceLockRef.current = true;
      onSetTimeLeft(timerDuration);
      onSendControl({ action: 'goto', questionIndex: cur + 1 }, { keepTimerRunning: true });
    } else {
      onSetTimerRunning(false);
    }
  }, [timeLeft, autoNext, timerRunning, activeSession, shuffleMode, timerDuration, onSendControl, onSetTimeLeft, onSetTimerRunning]);

  // Live green-screen chroma key processing on active effectiveWebcamStream when chromaActive is ON
  useEffect(() => {
    if (!effectiveWebcamStream || !chromaActive) return;
    let rafId = 0;
    const renderChroma = () => {
      const video = webcamVideoRef.current;
      const canvas = chromaCanvasRef.current;
      if (video && canvas && video.readyState >= 2) {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.drawImage(video, 0, 0, w, h);
          const frame = ctx.getImageData(0, 0, w, h);
          const data = frame.data;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            if (g > 75 && g - r > 38 && g - b > 30) {
              data[i + 3] = 0;
            }
          }
          ctx.putImageData(frame, 0, 0);
        }
      }
      rafId = requestAnimationFrame(renderChroma);
    };
    rafId = requestAnimationFrame(renderChroma);
    return () => cancelAnimationFrame(rafId);
  }, [effectiveWebcamStream, chromaActive, webcamVideoRef]);

  const academyName = myChannel?.channelName || activeSession?.teacherName || 'ELTNOY Academy';
  const academyInitial = (academyName.trim()[0] || 'E').toUpperCase();

  const totalQs = activeSession?.questions.length ?? 0;
  const currentIdx = activeSession?.currentQuestionIndex ?? 0;
  const visibleQCount = 20;
  const maxQOffset = Math.max(0, totalQs - visibleQCount);
  const safeQOffset = Math.min(qPageOffset, maxQOffset);

  // Keep bottom pagination strip synced with currentIdx when navigating past Q.20
  useEffect(() => {
    if (currentIdx < qPageOffset || currentIdx >= qPageOffset + visibleQCount) {
      const targetOffset = Math.min(maxQOffset, Math.floor(currentIdx / visibleQCount) * visibleQCount);
      setQPageOffset(Math.max(0, targetOffset));
    }
  }, [currentIdx, qPageOffset, maxQOffset]);

  // Dynamic background class respecting user's selected MCQ theme inside the neon frame
  const innerMcqThemeBg =
    activeSession?.themeKey === 'emerald'
      ? 'bg-gradient-to-br from-[#06281E] via-[#0B4635] to-[#071F1A]'
      : activeSession?.themeKey === 'midnight'
        ? 'bg-gradient-to-br from-[#07122B] via-[#0F214A] to-[#070E22]'
        : activeSession?.themeKey === 'classroom'
          ? 'bg-gradient-to-br from-[#F8FAFC] via-[#EEF2FF] to-[#E2E8F0] text-slate-900'
          : 'bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.28),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(168,85,247,0.22),transparent_55%),linear-gradient(180deg,#120B2E_0%,#0B061E_100%)]';

  const isLightTheme = activeSession?.themeKey === 'classroom';

  const toggleBookmark = (qId: string) => {
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      return next;
    });
  };

  const handleGoToNext = () => {
    if (!activeSession || activeSession.questions.length === 0) return;
    if (shuffleMode && activeSession.questions.length > 1) {
      let pick = currentIdx;
      while (pick === currentIdx) {
        pick = Math.floor(Math.random() * activeSession.questions.length);
      }
      onSendControl({ action: 'goto', questionIndex: pick });
      return;
    }
    if (currentIdx < activeSession.questions.length - 1) {
      onSendControl({ action: 'goto', questionIndex: currentIdx + 1 });
    }
  };

  return (
    <div className="overflow-hidden rounded-[26px] border border-purple-500/30 bg-[radial-gradient(ellipse_at_top,rgba(124,58,237,0.22),transparent_55%),linear-gradient(180deg,#0D071E_0%,#080414_100%)] text-white shadow-[0_24px_60px_rgba(4,2,14,0.65)]">
      {/* ==================== 1. TOP STUDIO HEADER BAR ==================== */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-500/20 bg-[#120A29]/90 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          {onBackToDashboard && (
            <button
              type="button"
              onClick={onBackToDashboard}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-purple-400/30 bg-white/5 px-3 text-xs font-bold text-purple-100 transition hover:border-purple-400/60 hover:bg-purple-500/20 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Live Studio</span>
            </button>
          )}
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9] text-white shadow-[0_0_16px_rgba(139,92,246,0.6)]">
            <Radio className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-black tracking-wider text-white">ELTNOY</span>
              <span className="text-purple-400/50">|</span>
              <h1 className="truncate text-sm font-black text-white sm:text-base">MCQ Teaching Studio</h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                  activeSession?.status === 'live'
                    ? 'bg-rose-600 text-white shadow-[0_0_12px_rgba(225,29,72,0.75)]'
                    : activeSession?.status === 'ended'
                      ? 'bg-slate-600 text-slate-100'
                      : 'bg-amber-500/90 text-slate-950'
                }`}
              >
                {activeSession?.status === 'live' && <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />}
                {activeSession?.status === 'live' ? 'LIVE' : activeSession?.status === 'ended' ? 'ENDED' : 'PREVIEW'}
              </span>
            </div>
            <p className="truncate text-[10.5px] font-medium text-purple-200/70">
              Direct Eltnoy Live Server · Optional YouTube Live · Instant Student Sync · Auto-Recording
            </p>
          </div>
        </div>

        {/* Top Right Navigation Pills + Go Live + Academy Pill */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('my-channel')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/25 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-purple-100 transition hover:border-purple-400/60 hover:bg-purple-500/15 cursor-pointer"
          >
            <Video className="h-3.5 w-3.5 text-purple-300" /> My Classes
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('recordings')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/25 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-purple-100 transition hover:border-purple-400/60 hover:bg-purple-500/15 cursor-pointer"
          >
            <Film className="h-3.5 w-3.5 text-purple-300" /> Recordings
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('pdf-mart')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/25 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-purple-100 transition hover:border-purple-400/60 hover:bg-purple-500/15 cursor-pointer"
          >
            <FolderOpen className="h-3.5 w-3.5 text-purple-300" /> Resources
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('exam-analytics')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/25 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-purple-100 transition hover:border-purple-400/60 hover:bg-purple-500/15 cursor-pointer"
          >
            <BarChart3 className="h-3.5 w-3.5 text-emerald-400" /> Analytics
          </button>

          {activeSession && serverStreamStatus !== 'live' && activeSession.status !== 'live' && (
            <button
              type="button"
              disabled={serverStreamStatus === 'connecting'}
              onClick={() => {
                if (broadcastMode === 'eltnoy_server') {
                  void startDirectServerBroadcast();
                } else {
                  onGoLive(activeSession.id);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-fuchsia-600 px-3.5 py-1.5 text-[11px] font-black text-white shadow-[0_0_16px_rgba(225,29,72,0.55)] hover:brightness-110 disabled:opacity-60 cursor-pointer"
            >
              {broadcastMode === 'eltnoy_server' ? <Radio className="h-3.5 w-3.5" /> : <Youtube className="h-3.5 w-3.5" />}
              {serverStreamStatus === 'connecting'
                ? 'Connecting...'
                : broadcastMode === 'eltnoy_server'
                  ? 'Go Live · Eltnoy Server'
                  : 'Go Live · YouTube'}
            </button>
          )}

          {activeSession && (activeSession.status === 'live' || serverStreamStatus === 'live') && (
            <button
              type="button"
              onClick={() => setConfirmEndOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/60 bg-rose-600/90 px-3 py-1.5 text-[11px] font-black text-white shadow-[0_0_14px_rgba(225,29,72,0.5)] hover:bg-rose-500 cursor-pointer"
            >
              <Square className="h-3 w-3 fill-current" />
              {serverStreamStatus === 'live' ? `End Broadcast (${formatTimerMMSS(serverLiveSeconds)})` : 'End Live'}
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigateTab('converter')}
            className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] px-3 py-1.5 text-[11px] font-black text-white shadow-[0_0_14px_rgba(139,92,246,0.45)] hover:brightness-110 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> New Session
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowStatusPopover((v) => !v)}
              title="Studio Status & Alerts"
              className="relative flex h-8 w-8 items-center justify-center rounded-full border border-purple-400/25 bg-white/5 text-purple-200 hover:bg-purple-500/20 cursor-pointer"
            >
              <Bell className="h-3.5 w-3.5" />
              {activeSession?.status === 'live' && (
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-rose-500" />
              )}
            </button>
            {showStatusPopover && (
              <div className="absolute right-0 top-10 z-50 w-64 rounded-2xl border border-purple-400/35 bg-[#150B32] p-3.5 text-left shadow-2xl">
                <div className="flex items-center justify-between border-b border-purple-400/20 pb-2">
                  <span className="text-xs font-black text-white">Studio Status</span>
                  <button
                    type="button"
                    onClick={() => setShowStatusPopover(false)}
                    className="text-[10px] font-bold text-purple-300 hover:text-white cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <div className="mt-2.5 space-y-1.5 text-[11px] text-purple-100">
                  <p>Session: <strong className="text-white">{activeSession ? activeSession.title : 'None selected'}</strong></p>
                  <p>Broadcast: <strong className="uppercase text-amber-300">{activeSession?.status ?? 'idle'}</strong></p>
                  <p>Progress: <strong className="text-emerald-300">Q.{currentIdx + 1} / {Math.max(1, totalQs)}</strong></p>
                  <p>Attached PDFs: <strong className="text-white">{activeSession?.notes?.length ?? 0}</strong></p>
                  <p>Recording: <strong className="text-white">{isRecording ? 'Recording active' : 'Idle'}</strong></p>
                </div>
                {activeSession && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowStatusPopover(false);
                      onShareClass();
                    }}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-purple-600 py-1.5 text-[11px] font-extrabold text-white hover:bg-purple-500 cursor-pointer"
                  >
                    <Share2 className="h-3 w-3" /> Copy / Share Live Link
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-purple-400/30 bg-[#1B113A] py-1 pl-1 pr-3 sm:flex">
            {myChannel?.logoUrl ? (
              <img src={myChannel.logoUrl} alt={academyName} className="h-6 w-6 rounded-full object-cover" />
            ) : (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#EC4899] text-[11px] font-black text-white">
                {academyInitial}
              </span>
            )}
            <span className="max-w-[110px] truncate text-[11px] font-bold text-purple-100">{academyName}</span>
          </div>
        </div>
      </header>

      {/* ==================== 2. EMPTY SESSION PICKER ==================== */}
      {!activeSession ? (
        <div className="p-8 text-center">
          <div className="mx-auto max-w-2xl rounded-3xl border border-dashed border-purple-400/35 bg-[#150C30]/80 p-8">
            <Radio className="mx-auto h-10 w-10 text-purple-400" />
            <p className="mt-3 text-base font-black text-white">
              Select a Teaching Session or Create a New MCQ Deck
            </p>
            <p className="mt-1 text-xs text-purple-200/70">
              Pick any saved class below to launch the live neon broadcast stage with camera, timer &amp; instant student sync.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {mySessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onOpenTeacherSession(s.id)}
                  className="rounded-xl border border-purple-400/35 bg-purple-500/15 px-3.5 py-2 text-xs font-bold text-purple-100 transition hover:border-purple-400 hover:bg-purple-500/30 cursor-pointer"
                >
                  {s.title} ({s.questionCount} Qs · {s.status})
                </button>
              ))}
              <button
                type="button"
                onClick={() => onNavigateTab('converter')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] px-4 py-2 text-xs font-extrabold text-white shadow-[0_0_18px_rgba(139,92,246,0.5)] hover:brightness-110 cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Open MCQ Converter
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3 p-3.5 sm:p-4">
          {/* ==================== 3. LIVE CLASS QUICK IMPORT BAR (TEST + PDF + GO LIVE) ==================== */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-fuchsia-500/30 bg-gradient-to-r from-[#1A0E3D]/95 via-[#140B2E]/95 to-[#1B0E3B]/95 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-fuchsia-200">
                <Sparkles className="h-3.5 w-3.5 text-fuchsia-400" /> Live Class Tools
              </span>

              {/* 1-Click Import Test / MCQ Series */}
              <div className="flex items-center gap-1.5 rounded-xl border border-purple-400/35 bg-[#0D0722] px-2 py-1">
                <Layers className="h-3.5 w-3.5 shrink-0 text-purple-300" />
                {questionBankFolders.length > 0 ? (
                  <>
                    <select
                      value={
                        importFolderId ||
                        questionBankFolders.find((f) => f.questionCount > 0)?.id ||
                        questionBankFolders[0]?.id ||
                        ''
                      }
                      onChange={(e) => setImportFolderId(e.target.value)}
                      aria-label="Select MCQ Test Series to import"
                      className="max-w-[180px] truncate bg-transparent text-[11px] font-bold text-purple-100 outline-none cursor-pointer"
                    >
                      {questionBankFolders.map((f) => (
                        <option key={f.id} value={f.id} className="bg-[#140B2E] text-white">
                          {f.name} ({f.questionCount} Qs)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={importingSeries}
                      onClick={() => void handleQuickImportSeries()}
                      className="rounded-lg bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] px-2.5 py-1 text-[10.5px] font-black text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                    >
                      {importingSeries ? 'Importing…' : 'Import Test'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('question-bank')}
                    className="text-[11px] font-bold text-purple-200 hover:text-white cursor-pointer"
                  >
                    + Import Test
                  </button>
                )}
              </div>

              {/* 1-Click Import PDF */}
              <div className="flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-[#0D0722] px-2 py-1">
                <FileText className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                {pdfMartItems.length > 0 ? (
                  <>
                    <select
                      value={selectedMartIdForSession}
                      onChange={(e) => onSelectMartForSession(e.target.value)}
                      aria-label="Select PDF from PDF Mart"
                      className="max-w-[170px] truncate bg-transparent text-[11px] font-bold text-purple-100 outline-none cursor-pointer"
                    >
                      <option value="" className="bg-[#140B2E] text-white">
                        Select PDF ({pdfMartItems.length})…
                      </option>
                      {pdfMartItems.map((item) => (
                        <option key={item.id} value={item.id} className="bg-[#140B2E] text-white">
                          {item.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (!noteTitle.trim() || !noteUrl.trim()) {
                          onNotify('err', 'Select a PDF from the dropdown first.');
                          return;
                        }
                        onAttachNote();
                      }}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-[10.5px] font-black text-white hover:bg-rose-500 cursor-pointer"
                    >
                      Import PDF
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('pdf-mart')}
                    className="text-[11px] font-bold text-rose-200 hover:text-white cursor-pointer"
                  >
                    + Import PDF
                  </button>
                )}
              </div>
            </div>

            {/* Prominent Go Live CTA right in the live class toolbar */}
            {serverStreamStatus !== 'live' && activeSession.status !== 'live' && (
              <button
                type="button"
                disabled={serverStreamStatus === 'connecting'}
                onClick={() => {
                  if (broadcastMode === 'eltnoy_server') {
                    void startDirectServerBroadcast();
                  } else {
                    onGoLive(activeSession.id);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 via-fuchsia-600 to-purple-600 px-3.5 py-1.5 text-[11px] font-black text-white shadow-[0_0_16px_rgba(225,29,72,0.55)] hover:brightness-110 disabled:opacity-60 cursor-pointer"
              >
                <Radio className="h-3.5 w-3.5" />
                {serverStreamStatus === 'connecting' ? 'Connecting…' : 'Go Live Now'}
              </button>
            )}
          </div>

          {/* ==================== 3B. STUDIO LAYOUT + ASPECT RATIO + TIMER PRESET RIBBON ==================== */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-purple-500/20 bg-[#140B2E]/90 px-3.5 py-2">
            {/* Studio Layout Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-bold text-purple-200/80">Studio Layout :</span>
              {(
                [
                  { id: 'mcq-focus', label: 'MCQ Focus', Icon: LayoutIcon },
                  { id: 'split', label: 'Split (MCQ + Camera)', Icon: Layers },
                  { id: 'camera-focus', label: 'Camera Focus', Icon: Camera },
                  { id: 'presentation', label: 'Presentation', Icon: Monitor },
                  { id: 'custom', label: 'Custom', Icon: Palette },
                ] as const
              ).map((lay) => {
                const active = layoutMode === lay.id;
                const IconComp = lay.Icon;
                return (
                  <button
                    key={lay.id}
                    type="button"
                    onClick={() => setLayoutMode(lay.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] text-white shadow-[0_0_16px_rgba(139,92,246,0.65)] ring-1 ring-purple-300/60'
                        : 'border border-purple-400/20 bg-white/5 text-purple-200/85 hover:bg-purple-500/15'
                    }`}
                  >
                    <IconComp className="h-3 w-3" /> {lay.label}
                  </button>
                );
              })}
            </div>

            {/* Aspect Ratio + Timer Presets */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1">
                <span className="text-[11px] font-bold text-purple-200/75">Aspect Ratio :</span>
                {(['16:9', '4:3', '1:1'] as const).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setAspectRatio(ar)}
                    className={`rounded-lg px-2 py-1 text-[10.5px] font-black transition cursor-pointer ${
                      aspectRatio === ar
                        ? 'bg-[#8B5CF6] text-white shadow-[0_0_12px_rgba(139,92,246,0.6)]'
                        : 'border border-purple-400/20 bg-white/5 text-purple-200/80 hover:bg-purple-500/15'
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <span className="text-[11px] font-bold text-purple-200/75">Timer Preset :</span>
                {[15, 30, 45, 60, 90].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      onSetTimerDuration(sec);
                      onSetTimeLeft(sec);
                      onSendControl({ action: 'set_timer', timerSeconds: sec });
                    }}
                    className={`rounded-lg px-2 py-1 text-[10.5px] font-black transition cursor-pointer ${
                      timerDuration === sec
                        ? 'bg-[#8B5CF6] text-white shadow-[0_0_12px_rgba(139,92,246,0.6)]'
                        : 'border border-purple-400/20 bg-white/5 text-purple-200/80 hover:bg-purple-500/15'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* ==================== 4. MAIN STUDIO WORKSPACE (LEFT 9 COLS STAGE + RIGHT 3 COLS DOCK) ==================== */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* LEFT 9 COLS: NEON BROADCAST STAGE + TRANSPORT + QUESTION STRIP */}
            <div className="space-y-3 xl:col-span-9 min-w-0">
              {/* NEON-BORDERED BROADCAST STAGE */}
              <div
                ref={stageRef}
                className={`relative mx-auto overflow-hidden rounded-[22px] border-2 border-[#A855F7]/85 bg-[#0C0720] shadow-[0_0_32px_rgba(168,85,247,0.38),inset_0_0_24px_rgba(139,92,246,0.14)] ${
                  aspectRatio === '4:3' ? 'max-w-4xl' : aspectRatio === '1:1' ? 'max-w-2xl' : 'w-full'
                }`}
              >
                {/* Free Trial Watermark */}
                {(activeSession.isFreeTrial || (wallet?.creditsSeconds ?? 0) === 0) && (
                  <div className="pointer-events-none absolute bottom-14 right-4 z-20 flex items-center gap-1.5 rounded-xl border border-purple-300/30 bg-[#0B061E]/85 px-2.5 py-1 text-white shadow-lg backdrop-blur-xs">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <span className="text-[10.5px] font-black tracking-wide">MCQCast</span>
                    <span className="rounded bg-amber-400 px-1 py-0.5 text-[8.5px] font-black text-slate-950">DEMO</span>
                  </div>
                )}

                {/* INTERACTIVE LIVE WHITEBOARD & PDF/MCQ ANNOTATION OVERLAY */}
                <LiveWhiteboardCanvas
                  open={whiteboardOpen}
                  defaultBackground="transparent"
                  pdfOverlayUrl={activeSession.notes?.[0]?.fileUrl ?? null}
                  pdfOverlayTitle={activeSession.notes?.[0]?.title ?? null}
                  onClose={() => setWhiteboardOpen(false)}
                />

                {/* STAGE TOP HUD BAR */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-400/20 bg-[#130A2E]/90 px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {myChannel?.logoUrl ? (
                      <img
                        src={myChannel.logoUrl}
                        alt={academyName}
                        className="h-8 w-8 rounded-full border-2 border-amber-300 bg-white object-cover shadow-sm"
                      />
                    ) : (
                      <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-amber-300 bg-gradient-to-br from-[#6D28D9] to-[#1D4ED8] text-xs font-black text-white">
                        {academyInitial}
                      </span>
                    )}
                    <span className="text-xs font-black uppercase tracking-wider text-white">
                      {academyName}
                    </span>
                    <span className="rounded-full bg-[#FACC15] px-3 py-1 text-[10.5px] font-black uppercase tracking-wide text-[#18100A] shadow-xs">
                      {activeSession.subject || 'GENERAL SCIENCE'} – LIVE CLASS
                    </span>
                    {/* Live Network Quality Indicator */}
                    <span
                      title="Live connection RTT to ELTNOY server"
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                        netRttMs === null
                          ? 'border-purple-400/30 bg-white/5 text-purple-200'
                          : netRttMs < 180
                            ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                            : netRttMs < 450
                              ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                              : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                      }`}
                    >
                      <Wifi className="h-3 w-3" />
                      {netRttMs === null ? 'Net: checking' : netRttMs < 180 ? `Good · ${netRttMs}ms` : netRttMs < 450 ? `Fair · ${netRttMs}ms` : `Poor · ${netRttMs}ms`}
                    </span>
                    {/* Remaining Streaming Time Pill */}
                    {wallet && (
                      <span
                        title="Remaining streaming time / trial allowance"
                        className="inline-flex items-center gap-1 rounded-full border border-purple-400/30 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold text-purple-100"
                      >
                        <Clock className="h-3 w-3 text-purple-300" />
                        {wallet.freeTrialsRemaining > 0
                          ? `${wallet.freeTrialsRemaining} trial${wallet.freeTrialsRemaining === 1 ? '' : 's'} · 30m`
                          : `${Math.max(0, Math.floor((wallet.creditsSeconds - serverLiveSeconds) / 60))}m left`}
                      </span>
                    )}
                    {/* Camera Shape & Size Quick Controls when floating overlay is active */}
                    {layoutMode !== 'camera-focus' && camOverlayMode !== 'side-card' && (
                      <div className="hidden items-center gap-1 rounded-full border border-purple-400/25 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-purple-100 md:inline-flex">
                        <button
                          type="button"
                          onClick={() => setCamShape((s) => (s === 'circle' ? 'rect' : 'circle'))}
                          className="rounded px-1.5 py-0.5 hover:bg-purple-500/30 cursor-pointer"
                          title="Toggle Circular / Rectangular teacher camera"
                        >
                          {camShape === 'circle' ? '● Circle' : '▭ Rect'}
                        </button>
                        <span className="text-purple-400/40">|</span>
                        <input
                          type="range"
                          min={112}
                          max={240}
                          step={8}
                          value={camSizePx}
                          onChange={(e) => setCamSizePx(Number(e.target.value))}
                          aria-label="Teacher camera size"
                          className="h-1.5 w-14 accent-purple-400 cursor-pointer"
                        />
                        {videoDevices.length > 1 && (
                          <>
                            <span className="text-purple-400/40">|</span>
                            <select
                              value={selectedCamId}
                              onChange={(e) => setSelectedCamId(e.target.value)}
                              aria-label="Switch camera device"
                              className="max-w-[90px] truncate bg-transparent text-[10px] font-bold text-purple-100 outline-none cursor-pointer"
                            >
                              {videoDevices.map((d, idx) => (
                                <option key={d.deviceId || idx} value={d.deviceId} className="bg-[#140B2E] text-white">
                                  {d.label || `Cam ${idx + 1}`}
                                </option>
                              ))}
                            </select>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/25 bg-white/5 px-2.5 py-1 text-[10.5px] font-bold text-purple-100">
                      <Users className="h-3 w-3 text-purple-300" />
                      {(myChannel?.followerCount ?? 0).toLocaleString('en-IN')} Followers
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/25 bg-white/5 px-2.5 py-1 text-[10.5px] font-bold text-purple-100">
                      <MessageSquare className="h-3 w-3 text-purple-300" />
                      {activeSession.notes?.length ?? 0} Notes
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/85 px-2.5 py-1 text-[10.5px] font-black text-white shadow-xs">
                      Q {currentIdx + 1}/{Math.max(1, totalQs)}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-black ${
                        timeLeft === 0
                          ? 'border-rose-400 bg-rose-950/90 text-rose-200 animate-pulse'
                          : 'border-amber-400/80 bg-[#1B1206]/90 text-amber-300'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {timeLeft === 0 ? '00:00' : formatTimerMMSS(timeLeft)}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10.5px] font-black uppercase tracking-wider ${
                        serverStreamStatus === 'live' || activeSession.status === 'live'
                          ? 'bg-rose-600 text-white shadow-[0_0_16px_rgba(225,29,72,0.75)]'
                          : activeSession.status === 'ended'
                            ? 'bg-slate-600 text-slate-100'
                            : 'bg-amber-500 text-slate-950'
                      }`}
                    >
                      {(serverStreamStatus === 'live' || activeSession.status === 'live') && <Radio className="h-3 w-3 animate-pulse" />}
                      {serverStreamStatus === 'live'
                        ? `LIVE ON AIR · ${formatTimerMMSS(serverLiveSeconds)}`
                        : activeSession.status === 'live'
                          ? 'LIVE ON AIR'
                          : activeSession.status === 'ended'
                            ? 'CLASS ENDED'
                            : 'PREVIEW MODE'}
                    </span>
                    {layoutMode === 'presentation' && (
                      <button
                        type="button"
                        onClick={() => setLayoutMode('mcq-focus')}
                        className="inline-flex items-center gap-1 rounded-full border border-purple-300/60 bg-purple-600/85 px-2.5 py-1 text-[10.5px] font-black text-white hover:bg-purple-500 cursor-pointer"
                      >
                        <Minimize2 className="h-3 w-3" /> Exit MCQ Full
                      </button>
                    )}
                  </div>
                </div>

                {/* STAGE CENTER CONTENT (MCQ GLASS CARD + TEACHER CAMERA OVERLAY / SPLIT) */}
                <div className="relative grid grid-cols-1 gap-3.5 p-3.5 lg:grid-cols-12">
                  {/* LEFT / FULL MCQ QUESTION GLASS CARD */}
                  {layoutMode !== 'camera-focus' && (
                    <div
                      className={`${
                        layoutMode === 'presentation' || camOverlayMode !== 'side-card'
                          ? 'lg:col-span-12'
                          : layoutMode === 'split'
                            ? 'lg:col-span-6'
                            : layoutMode === 'custom'
                              ? 'lg:col-span-8'
                              : 'lg:col-span-7'
                      } relative flex min-h-[360px] flex-col justify-between overflow-hidden rounded-2xl border border-purple-400/50 p-4 sm:p-5 shadow-[0_0_24px_rgba(139,92,246,0.22),inset_0_0_24px_rgba(139,92,246,0.12)] ${innerMcqThemeBg}`}
                    >
                      {/* Subtle Neon Wave Accent at Bottom of Question Card */}
                      {!isLightTheme && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 opacity-35"
                          style={{
                            background:
                              'radial-gradient(ellipse 80% 90% at 50% 100%, rgba(168,85,247,0.65), transparent 72%)',
                          }}
                        />
                      )}

                      {currentQ ? (
                        <div className="relative z-10 flex flex-1 flex-col justify-between space-y-4">
                          {/* Question Header: Yellow Q.1 pill + Large Question + Bookmark */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                              <span className="mt-0.5 shrink-0 rounded-full bg-[#FACC15] px-3 py-1 text-xs font-black text-[#1A1205] shadow-sm">
                                Q.{currentIdx + 1}
                              </span>
                              <h2
                                className={`text-lg font-extrabold leading-snug sm:text-2xl ${
                                  isLightTheme ? 'text-slate-900' : activeTheme.questionTextClass || 'text-white'
                                }`}
                              >
                                {currentQ.questionText}
                              </h2>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleBookmark(currentQ.id)}
                              title="Bookmark question"
                              className={`shrink-0 rounded-lg p-1.5 transition cursor-pointer ${
                                bookmarkedIds.has(currentQ.id)
                                  ? 'text-amber-400 bg-amber-400/15'
                                  : isLightTheme
                                    ? 'text-slate-400 hover:text-slate-700'
                                    : 'text-purple-200/70 hover:text-white'
                              }`}
                            >
                              <Bookmark className={`h-5 w-5 ${bookmarkedIds.has(currentQ.id) ? 'fill-current' : ''}`} />
                            </button>
                          </div>

                          {/* 4 Option Pills (Emerald Neon Glow when Revealed/Selected) */}
                          <div className="space-y-2.5">
                            {currentQ.options.map((opt, idx) => {
                              const isSelected = activeSession.revealedOptionIndex === idx;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() =>
                                    onSendControl(
                                      isSelected
                                        ? { action: 'clear_selection' }
                                        : { action: 'select_option', optionIndex: idx },
                                    )
                                  }
                                  className={`group flex w-full items-center gap-3.5 rounded-2xl border-2 px-4 py-3 text-left text-sm font-extrabold transition-all duration-200 cursor-pointer sm:text-base ${
                                    isSelected
                                      ? 'border-emerald-400 bg-gradient-to-r from-emerald-600/45 via-emerald-500/35 to-emerald-600/25 text-white shadow-[0_0_24px_rgba(16,185,129,0.48)]'
                                      : isLightTheme
                                        ? 'border-slate-300 bg-white/90 text-slate-800 hover:border-purple-400'
                                        : 'border-indigo-400/35 bg-[#12193A]/75 text-white/95 hover:border-purple-400/70 hover:bg-[#1B224D]/90'
                                  }`}
                                >
                                  <span
                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-black ${
                                      isSelected
                                        ? 'border-emerald-300 bg-emerald-500/40 text-white'
                                        : isLightTheme
                                          ? 'border-slate-300 bg-slate-100 text-slate-700'
                                          : 'border-indigo-300/40 bg-white/5 text-purple-100'
                                    }`}
                                  >
                                    {OPTION_LETTERS[idx]}
                                  </span>
                                  <span className="flex-1">{opt}</span>
                                  {isSelected && (
                                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-emerald-600 shadow-sm">
                                      <Check className="h-4 w-4 stroke-[3]" />
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          {/* Optional Explanation Callout */}
                          {activeSession.showExplanation && currentQ.explanation && (
                            <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/65 px-3.5 py-2.5 text-xs text-emerald-100">
                              <strong className="text-emerald-300">Explanation:</strong> {currentQ.explanation}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-1 items-center justify-center text-sm text-purple-200/70">
                          No questions in this session.
                        </div>
                      )}
                    </div>
                  )}

                  {/* TEACHER CAMERA (PW/UNACADEMY CIRCLE OVERLAY OR SIDE CARD / FULL) + VIEW MODE + QUICK CONTROLS */}
                  {layoutMode !== 'presentation' && (
                    <div
                      className={`${
                        layoutMode === 'camera-focus' || camOverlayMode !== 'side-card'
                          ? 'lg:col-span-12'
                          : layoutMode === 'split'
                            ? 'lg:col-span-6'
                            : layoutMode === 'custom'
                              ? 'lg:col-span-4'
                              : 'lg:col-span-5'
                      } flex flex-col justify-between gap-2.5`}
                    >
                      {/* Teacher Camera Preview Box — Draggable, Resizable, Circular/Rectangular Overlay, Side Card, and Full Screen */}
                      <div
                        onPointerDown={(e) => {
                          if (layoutMode === 'camera-focus' || camOverlayMode === 'side-card') return;
                          camDragRef.current = {
                            dragging: true,
                            startX: e.clientX,
                            startY: e.clientY,
                            origX: camOffset.x,
                            origY: camOffset.y,
                          };
                          e.currentTarget.setPointerCapture(e.pointerId);
                        }}
                        onPointerMove={(e) => {
                          if (!camDragRef.current.dragging) return;
                          setCamOffset({
                            x: camDragRef.current.origX + (e.clientX - camDragRef.current.startX),
                            y: camDragRef.current.origY + (e.clientY - camDragRef.current.startY),
                          });
                        }}
                        onPointerUp={() => {
                          camDragRef.current.dragging = false;
                        }}
                        style={
                          layoutMode !== 'camera-focus' && camOverlayMode !== 'side-card'
                            ? {
                                width: `${camShape === 'rect' ? Math.round(camSizePx * 1.45) : camSizePx}px`,
                                height: `${camSizePx}px`,
                                transform: `translate(${camOffset.x}px, ${camOffset.y}px)`,
                              }
                            : undefined
                        }
                        title={layoutMode !== 'camera-focus' && camOverlayMode !== 'side-card' ? 'Drag to reposition camera' : undefined}
                        className={
                          layoutMode !== 'camera-focus' && camOverlayMode !== 'side-card'
                            ? `group absolute z-20 cursor-grab active:cursor-grabbing overflow-hidden ${
                                camShape === 'rect' ? 'rounded-2xl' : 'rounded-full'
                              } border-[3px] border-fuchsia-400/90 bg-[#140B2E] shadow-[0_0_28px_rgba(217,70,239,0.55)] ring-4 ring-purple-500/25 ${
                                camCorner === 'top-right'
                                  ? 'right-6 top-6'
                                  : camCorner === 'bottom-left'
                                    ? 'bottom-20 left-6'
                                    : 'bottom-20 right-6'
                              }`
                            : 'relative overflow-hidden rounded-2xl border border-purple-400/40 bg-[#140B2E] shadow-lg'
                        }
                      >
                        <div className={`relative ${layoutMode !== 'camera-focus' && camOverlayMode !== 'side-card' ? 'h-full w-full' : ''}`}>
                          {effectiveWebcamStream ? (
                            <div
                              className={`relative overflow-hidden bg-gradient-to-br from-[#1A0E3D] via-[#0F172A] to-[#0B061E] ${
                                layoutMode !== 'camera-focus' && camOverlayMode !== 'side-card'
                                  ? 'h-full w-full'
                                  : 'aspect-video w-full'
                              }`}
                            >
                              <video
                                ref={webcamVideoRef}
                                autoPlay
                                muted
                                playsInline
                                className={`h-full w-full object-cover ${chromaActive ? 'opacity-0' : ''}`}
                              />
                              {chromaActive && (
                                <canvas
                                  ref={chromaCanvasRef}
                                  width={480}
                                  height={270}
                                  className="absolute inset-0 h-full w-full object-cover"
                                />
                              )}
                            </div>
                          ) : (
                            <div className={layoutMode !== 'camera-focus' && camOverlayMode !== 'side-card' ? 'flex h-full w-full items-center justify-center' : ''}>
                              <TeacherCamChromaBox
                                academyName={academyName}
                                academyLogoUrl={myChannel?.logoUrl}
                                onRequestCamera={onToggleWebcam}
                              />
                            </div>
                          )}

                          {/* Status Pill */}
                          <span
                            className={`pointer-events-none absolute inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black uppercase shadow-sm ${
                              layoutMode !== 'camera-focus' && camOverlayMode !== 'side-card'
                                ? 'bottom-2 left-1/2 -translate-x-1/2'
                                : 'left-2.5 top-2.5'
                            } ${
                              activeSession.status === 'live' || serverStreamStatus === 'live'
                                ? 'bg-rose-600 text-white'
                                : activeSession.status === 'ended'
                                  ? 'bg-slate-600 text-white'
                                  : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            {(activeSession.status === 'live' || serverStreamStatus === 'live') && (
                              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                            )}
                            {activeSession.status === 'live' || serverStreamStatus === 'live' ? 'LIVE' : activeSession.status === 'ended' ? 'ENDED' : 'PREVIEW'}
                          </span>
                          {(layoutMode === 'camera-focus' || camOverlayMode === 'side-card') && (
                            <button
                              type="button"
                              onClick={onToggleFullscreen}
                              title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
                              className="absolute right-2.5 top-2.5 rounded-lg bg-black/55 p-1.5 text-white hover:bg-black/80 cursor-pointer"
                            >
                              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Teacher Camera Frame & View Mode Switcher (PW / Unacademy Circle + Large + Side + Full) */}
                      <div className="rounded-xl border border-purple-400/20 bg-black/25 p-2.5">
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-purple-200/80">
                            Teacher Camera Frame &amp; View Mode
                          </p>
                          {layoutMode !== 'camera-focus' && camOverlayMode !== 'side-card' && (
                            <div className="flex items-center gap-1 text-[9.5px] font-bold text-purple-200">
                              <span className="text-purple-300/75">Corner:</span>
                              {(
                                [
                                  { id: 'bottom-right', label: 'Bottom Right' },
                                  { id: 'top-right', label: 'Top Right' },
                                  { id: 'bottom-left', label: 'Bottom Left' },
                                ] as const
                              ).map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => setCamCorner(c.id)}
                                  className={`rounded-md px-1.5 py-0.5 transition cursor-pointer ${
                                    camCorner === c.id
                                      ? 'bg-fuchsia-600 text-white'
                                      : 'bg-white/10 text-purple-200 hover:bg-white/20'
                                  }`}
                                >
                                  {c.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                          <button
                            type="button"
                            onClick={() => {
                              setLayoutMode('mcq-focus');
                              setCamOverlayMode('circle-sm');
                            }}
                            className={`inline-flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[10.5px] font-extrabold transition cursor-pointer ${
                              layoutMode !== 'camera-focus' && camOverlayMode === 'circle-sm'
                                ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow-[0_0_12px_rgba(217,70,239,0.5)]'
                                : 'border border-purple-400/25 bg-white/5 text-purple-100 hover:bg-purple-500/15'
                            }`}
                          >
                            ● Circle Cam
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLayoutMode('mcq-focus');
                              setCamOverlayMode('circle-lg');
                            }}
                            className={`inline-flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[10.5px] font-extrabold transition cursor-pointer ${
                              layoutMode !== 'camera-focus' && camOverlayMode === 'circle-lg'
                                ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow-[0_0_12px_rgba(217,70,239,0.5)]'
                                : 'border border-purple-400/25 bg-white/5 text-purple-100 hover:bg-purple-500/15'
                            }`}
                          >
                            ⬤ Big Circle
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLayoutMode('mcq-focus');
                              setCamOverlayMode('side-card');
                            }}
                            className={`inline-flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[10.5px] font-extrabold transition cursor-pointer ${
                              layoutMode !== 'camera-focus' && camOverlayMode === 'side-card'
                                ? 'bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] text-white shadow-[0_0_12px_rgba(139,92,246,0.5)]'
                                : 'border border-purple-400/25 bg-white/5 text-purple-100 hover:bg-purple-500/15'
                            }`}
                          >
                            ▭ Side Card
                          </button>
                          <button
                            type="button"
                            onClick={() => setLayoutMode('presentation')}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-purple-400/25 bg-white/5 px-2 py-1.5 text-[10.5px] font-extrabold text-purple-100 transition hover:bg-purple-500/15 cursor-pointer"
                          >
                            <Monitor className="h-3 w-3" /> MCQ Only
                          </button>
                          <button
                            type="button"
                            onClick={() => setLayoutMode(layoutMode === 'camera-focus' ? 'mcq-focus' : 'camera-focus')}
                            className={`inline-flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[10.5px] font-extrabold transition cursor-pointer ${
                              layoutMode === 'camera-focus'
                                ? 'bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] text-white shadow-[0_0_16px_rgba(139,92,246,0.55)] ring-1 ring-purple-300/60'
                                : 'border border-purple-400/25 bg-white/5 text-purple-100 hover:bg-purple-500/15'
                            }`}
                          >
                            <Camera className="h-3 w-3" /> {layoutMode === 'camera-focus' ? 'Exit Full' : 'Full Cam'}
                          </button>
                        </div>
                      </div>

                      {/* Quick Controls Row (Mic, Camera, Screen, Board, Green, More) */}
                      <div className="relative">
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-purple-200/75">
                          Quick Controls
                        </p>
                        <div className="grid grid-cols-6 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (!webcamStream && localCamStream) {
                                const audioTracks = localCamStream.getAudioTracks();
                                if (audioTracks.length === 0) {
                                  onNotify('err', 'No microphone audio track active on this live stream.');
                                  return;
                                }
                                const nextEnabled = !audioTracks[0].enabled;
                                audioTracks.forEach((t) => {
                                  t.enabled = nextEnabled;
                                });
                                onNotify('ok', nextEnabled ? 'Live microphone unmuted.' : 'Live microphone muted.');
                                return;
                              }
                              onToggleMic();
                            }}
                            className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[9.5px] font-bold transition cursor-pointer ${
                              micMuted || !effectiveWebcamStream
                                ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                                : 'border-purple-400/25 bg-white/5 text-purple-100 hover:bg-purple-500/15'
                            }`}
                          >
                            {micMuted || !effectiveWebcamStream ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-emerald-400" />}
                            <span>Mic</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!webcamStream && localCamStream) {
                                const videoTracks = localCamStream.getVideoTracks();
                                if (videoTracks.length > 0) {
                                  const nextEnabled = !videoTracks[0].enabled;
                                  videoTracks.forEach((t) => {
                                    t.enabled = nextEnabled;
                                  });
                                  onNotify('ok', nextEnabled ? 'Live camera resumed.' : 'Live camera paused.');
                                  return;
                                }
                              }
                              onToggleWebcam();
                            }}
                            className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[9.5px] font-bold transition cursor-pointer ${
                              effectiveWebcamStream
                                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                                : 'border-purple-400/25 bg-white/5 text-purple-100 hover:bg-purple-500/15'
                            }`}
                          >
                            {effectiveWebcamStream ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
                            <span>Camera</span>
                          </button>
                          <button
                            type="button"
                            onClick={onToggleFullscreen}
                            className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[9.5px] font-bold transition cursor-pointer ${
                              isFullscreen
                                ? 'border-purple-400 bg-purple-500/25 text-white'
                                : 'border-purple-400/25 bg-white/5 text-purple-100 hover:bg-purple-500/15'
                            }`}
                          >
                            <Monitor className="h-3.5 w-3.5" />
                            <span>Screen</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setWhiteboardOpen((v) => !v)}
                            className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[9.5px] font-bold transition cursor-pointer ${
                              whiteboardOpen
                                ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                                : 'border-purple-400/25 bg-white/5 text-purple-100 hover:bg-purple-500/15'
                            }`}
                          >
                            <PenTool className="h-3.5 w-3.5" />
                            <span>Board</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!effectiveWebcamStream) {
                                onNotify('err', 'Turn on Camera first to activate Green Screen chroma key.');
                                return;
                              }
                              const next = !chromaActive;
                              setChromaActive(next);
                              onNotify('ok', next ? 'Green screen chroma key active on camera.' : 'Green screen chroma key off.');
                            }}
                            className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[9.5px] font-bold transition cursor-pointer ${
                              chromaActive && effectiveWebcamStream
                                ? 'border-emerald-400 bg-emerald-600/35 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.35)]'
                                : 'border-purple-400/25 bg-white/5 text-purple-100 hover:bg-purple-500/15'
                            }`}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Green</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowMoreMenu((v) => !v)}
                            className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[9.5px] font-bold transition cursor-pointer ${
                              showMoreMenu
                                ? 'border-purple-400 bg-purple-500/25 text-white'
                                : 'border-purple-400/25 bg-white/5 text-purple-100 hover:bg-purple-500/15'
                            }`}
                            title="More Studio Actions"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                            <span>More</span>
                          </button>
                        </div>
                        {showMoreMenu && (
                          <div className="absolute bottom-14 right-0 z-40 w-52 rounded-2xl border border-purple-400/35 bg-[#150B32] p-2 text-left shadow-2xl space-y-1">
                            <button
                              type="button"
                              onClick={() => {
                                setShowMoreMenu(false);
                                onShareClass();
                              }}
                              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-500/20 cursor-pointer"
                            >
                              <Share2 className="h-3.5 w-3.5 text-purple-300" /> Share Live Class Link
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowMoreMenu(false);
                                onSendControl({ action: 'goto', questionIndex: 0 });
                              }}
                              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-500/20 cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5 text-amber-300" /> Restart from Q.1
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowMoreMenu(false);
                                setShowTickerEditor(true);
                              }}
                              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-500/20 cursor-pointer"
                            >
                              <PenTool className="h-3.5 w-3.5 text-emerald-300" /> Edit Ticker Text
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowMoreMenu(false);
                                onNavigateTab('converter');
                              }}
                              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-500/20 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5 text-purple-300" /> Open Session Builder
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* STAGE BOTTOM LIVE UPDATES MARQUEE TICKER */}
                <div className="border-t border-purple-400/30 bg-[#12092B]/95 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white shadow-[0_0_10px_rgba(225,29,72,0.6)]">
                      <Radio className="h-3 w-3" /> LIVE UPDATES
                    </span>

                    <div className="relative min-w-[180px] flex-1 overflow-hidden">
                      <style>{`@keyframes mcqStudioTicker{0%{transform:translateX(100%)}100%{transform:translateX(-100%)}}`}</style>
                      <div
                        className="inline-block whitespace-nowrap text-xs font-bold text-purple-100"
                        style={{
                          animation: tickerPaused ? 'none' : 'mcqStudioTicker 24s linear infinite',
                        }}
                      >
                        {activeSession.tickerText ||
                          `Practice Set – ${activeSession.subject || 'General Science'} is now LIVE  |  Next Question in ${timerDuration}s  |  PDF Notes Updated  |  Powered by ELTNOY Technology`}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setTickerPaused((p) => !p)}
                        title={tickerPaused ? 'Resume Ticker' : 'Pause Ticker'}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-purple-400/25 bg-white/5 text-purple-100 hover:bg-purple-500/20 cursor-pointer"
                      >
                        {tickerPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowTickerEditor((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] px-3 py-1.5 text-[10.5px] font-extrabold text-white shadow-[0_0_14px_rgba(139,92,246,0.5)] hover:brightness-110 cursor-pointer"
                      >
                        <PenTool className="h-3 w-3" /> Manage Updates
                      </button>
                    </div>
                  </div>

                  {showTickerEditor && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-purple-400/20 pt-2">
                      <input
                        value={liveTickerEdit}
                        onChange={(e) => onSetLiveTickerEdit(e.target.value)}
                        placeholder="Type live ticker announcement..."
                        className="min-w-[200px] flex-1 rounded-xl border border-purple-400/35 bg-[#0B061E] px-3 py-1.5 text-xs text-white placeholder:text-purple-300/50 focus:border-purple-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onSendControl({ action: 'set_ticker', tickerText: liveTickerEdit });
                          setShowTickerEditor(false);
                        }}
                        className="rounded-xl bg-[#FACC15] px-3.5 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300 cursor-pointer"
                      >
                        Save Ticker
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* ==================== 5. TRANSPORT & PLAYBACK CONTROLS BAR ==================== */}
              <div className="space-y-3 rounded-2xl border border-purple-500/20 bg-[#130A2B]/90 p-3.5">
                {/* Row 1: Timer Controls + Auto Next + Shuffle + Record Locally */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-purple-200">
                      <Clock className="h-3.5 w-3.5 text-purple-400" /> Timer
                    </span>
                    <select
                      value={timerDuration}
                      onChange={(e) => {
                        const secs = Number(e.target.value);
                        onSetTimerDuration(secs);
                        onSetTimeLeft(secs);
                        onSetTimerRunning(false);
                        onSendControl({ action: 'set_timer', timerSeconds: secs });
                      }}
                      className="rounded-xl border border-purple-400/30 bg-[#0B061E] px-2.5 py-1 text-xs font-bold text-white"
                    >
                      {[15, 30, 45, 60, 90, 120].map((s) => (
                        <option key={s} value={s}>
                          {s}s
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (timeLeft <= 0) {
                          onSetTimeLeft(timerDuration);
                        }
                        onSetTimerRunning(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/60 bg-emerald-600/25 px-3 py-1 text-xs font-extrabold text-emerald-200 hover:bg-emerald-600/40 cursor-pointer"
                    >
                      <Play className="h-3 w-3" /> Start
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetTimerRunning(false)}
                      className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] px-3 py-1 text-xs font-extrabold text-white shadow-xs hover:brightness-110 cursor-pointer"
                    >
                      <Pause className="h-3 w-3" /> Pause
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSetTimerRunning(false);
                        onSetTimeLeft(timerDuration);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-purple-400/25 bg-white/5 px-3 py-1 text-xs font-bold text-purple-100 hover:bg-purple-500/15 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-purple-100">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={autoNext}
                        onClick={() => setAutoNext((v) => !v)}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition cursor-pointer ${
                          autoNext ? 'bg-[#8B5CF6]' : 'bg-white/15'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                            autoNext ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                      <span className="text-[11px]">Auto Next Question</span>
                    </label>

                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shuffleMode}
                        onChange={(e) => setShuffleMode(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[#8B5CF6]"
                      />
                      <span className="text-[11px]">Shuffle Questions</span>
                    </label>

                    <button
                      type="button"
                      onClick={onToggleLocalRecording}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                        isRecording
                          ? 'border-rose-400 bg-rose-600 text-white animate-pulse'
                          : 'border-purple-400/25 bg-white/5 text-purple-100 hover:bg-purple-500/20'
                      }`}
                    >
                      {isRecording ? <Square className="h-3 w-3" /> : <CloudUpload className="h-3.5 w-3.5 text-purple-300" />}
                      {isRecording ? 'Stop & Save Recording' : 'Recordings auto-saved'}
                    </button>
                  </div>
                </div>

                {/* Row 2: Big Previous | Glowing Reveal Answer | Next Question */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <button
                    type="button"
                    disabled={currentIdx <= 0}
                    onClick={() => onSendControl({ action: 'goto', questionIndex: currentIdx - 1 })}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-purple-400/30 bg-[#1B1238] py-3 text-xs font-extrabold text-purple-100 transition hover:border-purple-400/60 hover:bg-purple-500/20 disabled:opacity-35 cursor-pointer sm:col-span-3"
                  >
                    <ArrowLeft className="h-4 w-4" /> Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentQ || typeof currentQ.correctIndex !== 'number') {
                        onNotify('err', 'No correct answer is set for this question.');
                        return;
                      }
                      if (activeSession.revealedOptionIndex === currentQ.correctIndex) {
                        onSendControl({ action: 'clear_selection' });
                      } else {
                        onSendControl({ action: 'select_option', optionIndex: currentQ.correctIndex });
                      }
                    }}
                    className={`inline-flex items-center justify-center gap-2 rounded-2xl border py-3 text-sm font-black text-white transition hover:brightness-110 cursor-pointer sm:col-span-6 ${
                      currentQ && activeSession.revealedOptionIndex === currentQ.correctIndex
                        ? 'border-emerald-300/70 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600 shadow-[0_0_24px_rgba(16,185,129,0.55)]'
                        : 'border-purple-300/60 bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#7C3AED] shadow-[0_0_24px_rgba(139,92,246,0.65)]'
                    }`}
                  >
                    {currentQ && activeSession.revealedOptionIndex === currentQ.correctIndex ? (
                      <>
                        <EyeOff className="h-4 w-4" /> Hide Answer
                      </>
                    ) : (
                      <>
                        <Eye className="h-4 w-4" /> Reveal Answer
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={!shuffleMode && currentIdx >= totalQs - 1}
                    onClick={handleGoToNext}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-purple-400/30 bg-[#1B1238] py-3 text-xs font-extrabold text-purple-100 transition hover:border-purple-400/60 hover:bg-purple-500/20 disabled:opacity-35 cursor-pointer sm:col-span-3"
                  >
                    Next Question <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Row 3: Numbered Question Pagination Strip (1 .. 20) */}
                <div className="flex items-center gap-2 border-t border-purple-500/15 pt-2.5">
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-bold text-purple-200/80">
                    <ListChecks className="h-3.5 w-3.5 text-purple-400" />
                    Questions ({totalQs})
                  </span>
                  <button
                    type="button"
                    disabled={safeQOffset <= 0}
                    onClick={() => setQPageOffset((o) => Math.max(0, o - 10))}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-purple-400/25 bg-white/5 text-purple-200 hover:bg-purple-500/20 disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <div className="flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
                    {activeSession.questions.slice(safeQOffset, safeQOffset + visibleQCount).map((q, i) => {
                      const qNum = safeQOffset + i;
                      const active = qNum === currentIdx;
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => onSendControl({ action: 'goto', questionIndex: qNum })}
                          className={`flex h-7 min-w-[28px] shrink-0 items-center justify-center rounded-lg px-1.5 text-[11px] font-black transition cursor-pointer ${
                            active
                              ? 'bg-gradient-to-br from-[#9333EA] to-[#7C3AED] text-white shadow-[0_0_14px_rgba(147,51,234,0.75)] ring-1 ring-purple-300/70'
                              : 'border border-purple-400/20 bg-white/5 text-purple-200/80 hover:border-purple-400/50 hover:text-white'
                          }`}
                        >
                          {qNum + 1}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={safeQOffset >= maxQOffset}
                    onClick={() => setQPageOffset((o) => Math.min(maxQOffset, o + 10))}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-purple-400/25 bg-white/5 text-purple-200 hover:bg-purple-500/20 disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT 3 COLS: DARK GLASS STUDIO CONTROL CARDS */}
            <div className="space-y-3 xl:col-span-3">
              {/* 0. Direct Broadcast Engine (Eltnoy Server Default + Optional YouTube) */}
              <div className="rounded-2xl border border-fuchsia-500/35 bg-gradient-to-b from-[#1B0E3B]/95 to-[#120929]/95 p-3.5 shadow-[0_0_24px_rgba(139,92,246,0.18)]">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-black text-white">
                    <Server className="h-3.5 w-3.5 text-fuchsia-400" /> Broadcast Engine
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${
                      serverStreamStatus === 'live'
                        ? 'border border-emerald-400/40 bg-emerald-500/25 text-emerald-300'
                        : 'border border-purple-400/30 bg-purple-500/20 text-purple-200'
                    }`}
                  >
                    <Wifi className="h-2.5 w-2.5" />
                    {serverStreamStatus === 'live' ? 'Direct Live' : broadcastMode === 'eltnoy_server' ? 'LMS Server' : 'YouTube Opt.'}
                  </span>
                </div>

                {/* Mode Switcher: Eltnoy Direct Server vs Optional YouTube Live */}
                <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl border border-purple-400/20 bg-black/30 p-1">
                  <button
                    type="button"
                    onClick={() => setBroadcastMode('eltnoy_server')}
                    className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[10.5px] font-extrabold transition cursor-pointer ${
                      broadcastMode === 'eltnoy_server'
                        ? 'bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] text-white shadow-xs'
                        : 'text-purple-200/75 hover:text-white'
                    }`}
                  >
                    <Radio className="h-3 w-3" /> Eltnoy Server
                  </button>
                  <button
                    type="button"
                    onClick={() => setBroadcastMode('youtube_optional')}
                    className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[10.5px] font-extrabold transition cursor-pointer ${
                      broadcastMode === 'youtube_optional'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-purple-200/75 hover:text-white'
                    }`}
                  >
                    <Youtube className="h-3 w-3" /> YouTube (Opt.)
                  </button>
                </div>

                {broadcastMode === 'eltnoy_server' ? (
                  <div className="mt-2.5 space-y-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={serverStreamStatus === 'live'}
                        onClick={() => setBroadcastSource('camera')}
                        className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-bold transition cursor-pointer disabled:opacity-50 ${
                          broadcastSource === 'camera'
                            ? 'border-purple-400/70 bg-purple-500/25 text-white'
                            : 'border-purple-400/15 bg-white/5 text-purple-200/75 hover:text-white'
                        }`}
                      >
                        <Camera className="h-3 w-3" /> Camera + Mic
                      </button>
                      <button
                        type="button"
                        disabled={serverStreamStatus === 'live'}
                        onClick={() => setBroadcastSource('screen')}
                        className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-bold transition cursor-pointer disabled:opacity-50 ${
                          broadcastSource === 'screen'
                            ? 'border-purple-400/70 bg-purple-500/25 text-white'
                            : 'border-purple-400/15 bg-white/5 text-purple-200/75 hover:text-white'
                        }`}
                      >
                        <Monitor className="h-3 w-3" /> Screen Share
                      </button>
                    </div>

                    {serverStreamStatus !== 'live' ? (
                      <button
                        type="button"
                        disabled={serverStreamStatus === 'connecting'}
                        onClick={() => void startDirectServerBroadcast()}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 via-fuchsia-600 to-purple-600 px-3 py-2 text-[11px] font-black text-white shadow-[0_0_16px_rgba(217,70,239,0.4)] hover:brightness-110 disabled:opacity-60 cursor-pointer"
                      >
                        <Radio className="h-3.5 w-3.5" />
                        {serverStreamStatus === 'connecting' ? 'Connecting to Eltnoy Server...' : 'Start Direct Server Live'}
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-1 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1.5 text-[10px] font-bold text-emerald-200">
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck className="h-3 w-3 text-emerald-400" /> LMS Gated · 480p HD
                          </span>
                          <span className="font-mono text-emerald-300">{formatTimerMMSS(serverLiveSeconds)}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => stopDirectServerBroadcast(false)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-600/85 px-3 py-1.5 text-[11px] font-black text-white hover:bg-rose-500 cursor-pointer"
                        >
                          <Square className="h-3 w-3 fill-current" /> Stop Server Stream
                        </button>
                      </div>
                    )}

                    {serverStreamError && (
                      <p className="rounded-lg border border-rose-400/30 bg-rose-950/50 px-2.5 py-1.5 text-[10px] font-semibold text-rose-200">
                        {serverStreamError}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleLoadObsCredentials()}
                      className="flex w-full items-center justify-between rounded-lg border border-purple-400/20 bg-white/5 px-2.5 py-1.5 text-[10px] font-bold text-purple-200 hover:bg-purple-500/15 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <KeyRound className="h-3 w-3 text-purple-300" /> OBS Studio / Digital Board Key
                      </span>
                      <span className="text-[9.5px] text-purple-300">{loadingObsKey ? '...' : showObsPanel ? 'Hide' : 'Show'}</span>
                    </button>

                    {showObsPanel && obsCredentials && (
                      <div className="space-y-1.5 rounded-xl border border-purple-400/25 bg-black/40 p-2.5 text-[10px]">
                        <div>
                          <div className="flex items-center justify-between text-purple-300">
                            <span className="font-bold">RTMP Server</span>
                            <button
                              type="button"
                              onClick={() => copyStudioField('url', obsCredentials.rtmpServerUrl)}
                              className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer"
                            >
                              <Copy className="h-2.5 w-2.5" /> {copiedField === 'url' ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                          <p className="mt-0.5 truncate font-mono text-[9.5px] text-purple-100">{obsCredentials.rtmpServerUrl}</p>
                        </div>
                        <div>
                          <div className="flex items-center justify-between text-purple-300">
                            <span className="font-bold">Stream Key (Signed)</span>
                            <button
                              type="button"
                              onClick={() => copyStudioField('key', obsCredentials.rtmpStreamKey)}
                              className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer"
                            >
                              <Copy className="h-2.5 w-2.5" /> {copiedField === 'key' ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                          <p className="mt-0.5 truncate font-mono text-[9.5px] text-purple-100">••••••••••••••••••••••••</p>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    <p className="text-[10px] leading-relaxed text-purple-200/80">
                      Optional YouTube Live mode for academies streaming to open/public YouTube audiences.
                    </p>
                    <input
                      type="url"
                      value={youtubeOptionalUrl}
                      onChange={(e) => setYoutubeOptionalUrl(e.target.value)}
                      placeholder="https://youtube.com/live/..."
                      className="w-full rounded-xl border border-purple-400/25 bg-black/35 px-2.5 py-1.5 text-[10.5px] text-white placeholder:text-purple-300/45 focus:border-rose-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void (async () => {
                          const trimmedUrl = youtubeOptionalUrl.trim();
                          if (trimmedUrl && trimmedUrl !== (activeSession.youtubeUrl || '')) {
                            try {
                              await fetch(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(activeSession.id)}`, {
                                method: 'PATCH',
                                credentials: 'include',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ streamMode: 'youtube', youtubeUrl: trimmedUrl }),
                              });
                            } catch {
                              // Continue to go live check below
                            }
                          }
                          await onGoLive(activeSession.id);
                        })();
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-[11px] font-black text-white hover:bg-rose-500 cursor-pointer"
                    >
                      <Youtube className="h-3.5 w-3.5" />
                      {activeSession.status === 'live' ? 'YouTube Class is Live' : 'Go Live via YouTube'}
                    </button>
                  </div>
                )}
              </div>

              {/* 1. MCQ Background */}
              <div className="rounded-2xl border border-purple-500/25 bg-[#130A2B]/90 p-3.5">
                <h3 className="flex items-center gap-1.5 text-xs font-black text-white">
                  <Layers className="h-3.5 w-3.5 text-purple-400" /> MCQ Background
                </h3>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {MCQ_THEMES.map((preset) => {
                    const selected = activeSession.themeKey === preset.key;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => onSendControl({ action: 'set_theme', themeKey: preset.key })}
                        className={`flex items-center justify-between gap-1.5 rounded-xl border px-2 py-2 text-left transition cursor-pointer ${
                          selected
                            ? 'border-[#A855F7] bg-purple-500/25 shadow-[0_0_12px_rgba(168,85,247,0.35)]'
                            : 'border-purple-400/20 bg-white/5 hover:border-purple-400/45'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`h-5 w-5 shrink-0 rounded-md ${preset.swatchClass}`} />
                          <span className="truncate text-[10.5px] font-bold text-purple-100">{preset.label}</span>
                        </div>
                        {selected && (
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white text-[#6D28D9]">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Teacher Answer Key (Private · Off-Screen) */}
              {currentQ && (
                <div className="rounded-2xl border border-emerald-400/35 bg-[#101C28]/90 p-3.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <h3 className="flex items-center gap-1.5 text-xs font-black text-white">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Teacher Answer Key
                    </h3>
                    <span className="rounded-full bg-emerald-500/25 px-2 py-0.5 text-[8.5px] font-black uppercase tracking-wider text-emerald-300">
                      PRIVATE · OFF-SCREEN
                    </span>
                  </div>
                  <div className="mt-2.5 overflow-hidden rounded-xl border border-emerald-400/30">
                    <div className="flex items-center justify-between bg-emerald-100 px-3 py-1.5 text-[11px] font-black text-emerald-950">
                      <span className="truncate">
                        ✓ Correct Answer :{' '}
                        {typeof currentQ.correctIndex === 'number'
                          ? `${OPTION_LETTERS[currentQ.correctIndex] ?? '—'} (${currentQ.options[currentQ.correctIndex] ?? ''})`
                          : '—'}
                      </span>
                    </div>
                    <div className="bg-amber-100/95 px-3 py-1.5 text-[10.5px] font-semibold text-amber-950">
                      <strong>Explanation :</strong>{' '}
                      {currentQ.explanation?.trim() || 'No explanation saved for this question.'}
                    </div>
                  </div>
                </div>
              )}

              {/* 3. Question Queue + 1-Click Import MCQ Series */}
              <div className="rounded-2xl border border-purple-500/25 bg-[#130A2B]/90 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-black text-white">
                    <ListChecks className="h-3.5 w-3.5 text-purple-400" />
                    Question Queue ({totalQs})
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('question-bank')}
                    className="rounded-full bg-purple-500/25 px-2.5 py-0.5 text-[10px] font-extrabold text-purple-200 hover:bg-purple-500/40 cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
                {questionBankFolders.length > 0 && (
                  <div className="mt-2 flex items-center gap-1.5">
                    <select
                      value={
                        importFolderId ||
                        questionBankFolders.find((f) => f.questionCount > 0)?.id ||
                        questionBankFolders[0]?.id ||
                        ''
                      }
                      onChange={(e) => setImportFolderId(e.target.value)}
                      className="min-w-0 flex-1 rounded-xl border border-purple-400/35 bg-[#1D1142] px-2 py-1.5 text-[10.5px] font-bold text-purple-100"
                    >
                      {questionBankFolders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} ({f.questionCount} Qs)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={importingSeries}
                      onClick={() => void handleQuickImportSeries()}
                      className="shrink-0 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] px-2.5 py-1.5 text-[10.5px] font-extrabold text-white shadow-xs hover:brightness-110 disabled:opacity-50 cursor-pointer"
                    >
                      {importingSeries ? '...' : 'Import'}
                    </button>
                  </div>
                )}
                <div className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {activeSession.questions.map((q, idx) => {
                    const isCurrent = idx === currentIdx;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => onSendControl({ action: 'goto', questionIndex: idx })}
                        className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11px] font-bold transition cursor-pointer ${
                          isCurrent
                            ? 'bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white shadow-[0_0_12px_rgba(124,58,237,0.45)]'
                            : 'bg-white/5 text-purple-200/85 hover:bg-white/10'
                        }`}
                      >
                        <span className="font-mono text-[10px] font-black opacity-80">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="flex-1 truncate">{q.questionText}</span>
                        <span className={`shrink-0 text-[9.5px] font-black ${isCurrent ? 'text-emerald-300' : 'text-purple-300/55'}`}>
                          {isCurrent ? '• Current' : 'Pending'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. PDF Mart Notes */}
              <div className="space-y-2 rounded-2xl border border-purple-500/25 bg-[#130A2B]/90 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-black text-white">
                    <ShoppingBag className="h-3.5 w-3.5 text-purple-400" /> PDF Mart Notes
                  </h3>
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-black text-emerald-300">
                    {100 - MCQ_PLATFORM_COMMISSION_PERCENT}% Yours · {MCQ_PLATFORM_COMMISSION_PERCENT}% Fee
                  </span>
                </div>

                {pdfMartItems.length > 0 ? (
                  <select
                    value={selectedMartIdForSession}
                    onChange={(e) => onSelectMartForSession(e.target.value)}
                    className="w-full rounded-xl border border-purple-400/35 bg-[#1D1142] px-2.5 py-2 text-[11px] font-bold text-purple-100"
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
                    onClick={() => onNavigateTab('pdf-mart')}
                    className="w-full rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] px-3 py-2 text-[11px] font-extrabold text-white shadow-xs hover:brightness-110 cursor-pointer"
                  >
                    + Add reusable PDFs in PDF Mart tab
                  </button>
                )}

                <input
                  value={noteTitle}
                  onChange={(e) => onSetNoteTitle(e.target.value)}
                  placeholder="Notes Title (e.g., Science Chapter PDF)"
                  className="w-full rounded-xl border border-purple-400/25 bg-[#0B061E] px-2.5 py-1.5 text-[11px] text-white placeholder:text-purple-300/45 focus:border-purple-400 focus:outline-none"
                />
                <div className="relative">
                  <Paperclip className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/60" />
                  <input
                    value={noteUrl}
                    onChange={(e) => onSetNoteUrl(e.target.value)}
                    placeholder="PDF Upload / Link (Optional)"
                    className="w-full rounded-xl border border-purple-400/25 bg-[#0B061E] py-1.5 pl-8 pr-2.5 text-[11px] text-white placeholder:text-purple-300/45 focus:border-purple-400 focus:outline-none"
                  />
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="0"
                    value={notePriceInr}
                    onChange={(e) => onSetNotePriceInr(e.target.value)}
                    placeholder="Price ₹"
                    className="w-20 rounded-xl border border-purple-400/25 bg-[#0B061E] px-2.5 py-1.5 text-[11px] font-bold text-white"
                  />
                  <button
                    type="button"
                    onClick={onAttachNote}
                    className="flex-1 rounded-xl border border-purple-400/40 bg-purple-500/25 py-1.5 text-[11px] font-extrabold text-white hover:bg-purple-500/40 cursor-pointer"
                  >
                    Attach to Video
                  </button>
                </div>

                {lastRecordedBlob && (
                  <button
                    type="button"
                    disabled={uploadingRecording}
                    onClick={onUploadRecordingToCloud}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingRecording
                      ? 'Uploading to Cloud…'
                      : `Upload Recording (${formatStorageBytes(lastRecordedBlob.blob.size)})`}
                  </button>
                )}
              </div>

              {/* 5. AI Teaching Assistant */}
              <div className="rounded-2xl border border-purple-500/30 bg-[#130A2B]/90 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-black text-white">
                    <Sparkles className="h-3.5 w-3.5 text-purple-400" /> AI Teaching Assistant
                  </h3>
                  <span className="rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] px-2 py-0.5 text-[9px] font-black text-white">
                    Live
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('create-mcq-ai')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-400/25 bg-white/5 px-2 py-2 text-[10.5px] font-bold text-purple-100 hover:border-purple-400/60 hover:bg-purple-500/20 cursor-pointer"
                  >
                    <Wand2 className="h-3.5 w-3.5 text-purple-300" /> Generate MCQs
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendControl({ action: 'toggle_explanation' })}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-400/25 bg-white/5 px-2 py-2 text-[10.5px] font-bold text-purple-100 hover:border-purple-400/60 hover:bg-purple-500/20 cursor-pointer"
                  >
                    {activeSession.showExplanation ? (
                      <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                    ) : (
                      <BookOpen className="h-3.5 w-3.5 text-purple-300" />
                    )}
                    Explain Answer
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('pdf-mart')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-400/25 bg-white/5 px-2 py-2 text-[10.5px] font-bold text-purple-100 hover:border-purple-400/60 hover:bg-purple-500/20 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 text-purple-300" /> Create Notes
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTopicSummaryModal((v) => !v)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-400/25 bg-white/5 px-2 py-2 text-[10.5px] font-bold text-purple-100 hover:border-purple-400/60 hover:bg-purple-500/20 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-purple-300" /> Summarize Topic
                  </button>
                </div>
                {showTopicSummaryModal && (
                  <div className="mt-2.5 rounded-xl border border-purple-400/35 bg-[#0B061E] p-3 text-[11px] text-purple-100 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-amber-300">Quick Topic Brief</span>
                      <button
                        type="button"
                        onClick={() => setShowTopicSummaryModal(false)}
                        className="text-[10px] font-bold text-purple-300 hover:text-white cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <p><strong>Subject:</strong> {activeSession.subject || 'General'}</p>
                    <p><strong>Session:</strong> {activeSession.title} ({currentIdx + 1}/{totalQs} Qs · {bookmarkedIds.size} bookmarked)</p>
                    {currentQ && (
                      <>
                        <p className="text-emerald-300">
                          <strong>Key Answer:</strong>{' '}
                          {typeof currentQ.correctIndex === 'number'
                            ? `${OPTION_LETTERS[currentQ.correctIndex]} — ${currentQ.options[currentQ.correctIndex] ?? ''}`
                            : 'Not set'}
                        </p>
                        <p className="text-purple-200/85">
                          <strong>Concept Note:</strong>{' '}
                          {currentQ.explanation?.trim() || 'Add an explanation in Question Bank to show detailed teaching notes here.'}
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 6. BOTTOM ELTNOY TECHNOLOGY STUDIO FOOTER ==================== */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-purple-500/20 bg-[#0A0518] px-4 py-2.5 text-[11px] text-purple-200/75">
        <div className="flex items-center gap-2 font-black text-white">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9] text-[10px]">
            E
          </span>
          <span>ELTNOY Technology</span>
        </div>
        <p className="text-[10.5px] font-semibold text-purple-200/70">
          MCQCast – Create · Teach · Broadcast · Track Performance
        </p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigateTab('my-channel')}
            className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5 text-purple-400" /> Help &amp; Support
          </button>
          <button
            type="button"
            onClick={onShareClass}
            className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5 text-purple-400" /> Share Class
          </button>
        </div>
      </footer>

      {/* Explicit End Class Confirmation Modal */}
      {confirmEndOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-purple-500/30 bg-[#140B2D] p-6 text-white shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
                <Square className="h-5 w-5 fill-current" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">End live class?</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-purple-200/80">
                  This will stop the live broadcast for all connected students, save your session state, and auto-publish the class MCQ Test Series for practice.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmEndOpen(false)}
                className="inline-flex h-11 items-center rounded-xl border border-purple-400/30 bg-white/5 px-4 text-xs font-bold text-purple-100 transition hover:bg-white/10 cursor-pointer"
              >
                Keep teaching
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmEndOpen(false);
                  stopDirectServerBroadcast(true);
                }}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-rose-500 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                End live class
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* Small helper icon for MCQ Focus pill */
const LayoutIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
    <rect x="2" y="2.5" width="12" height="11" rx="2" />
    <line x1="8.5" y1="2.5" x2="8.5" y2="13.5" />
  </svg>
);

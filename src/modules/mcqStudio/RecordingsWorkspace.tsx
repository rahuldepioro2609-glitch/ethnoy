import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Bookmark,
  BookmarkPlus,
  Flag,
  Keyboard,
  Maximize2,
  Check,
  Clock,
  Cloud,
  Copy,
  Download,
  Edit3,
  Film,
  Globe,
  HardDrive,
  LayoutGrid,
  List,
  Lock,
  Mic,
  MicOff,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  RotateCcw,
  RotateCw,
  Search,
  Share2,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  MCQ_STORAGE_PACKS,
  type McqRecordingItem,
  type McqStorageOrder,
  type McqStoragePack,
  type McqTeacherAccount,
  type McqWallet,
} from './types';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { buildUpiUri } from '../../utils/subscription';

export interface StagedLocalRecording {
  blob: Blob;
  durationSec: number;
  preset: string;
  mimeType: string;
  title: string;
  subject: string;
  sessionId: string | null;
}

interface QualityPreset {
  id: string;
  label: string;
  hint: string;
  videoBps: number;
  audioBps: number;
  mbPerHourEst: number;
}

const QUALITY_PRESETS: readonly QualityPreset[] = [
  {
    id: 'saver-350k',
    label: 'Data Saver',
    hint: '350 kbps · ~160 MB/hr',
    videoBps: 350_000,
    audioBps: 48_000,
    mbPerHourEst: 160,
  },
  {
    id: 'hd-650k',
    label: 'Standard HD',
    hint: '650 kbps · ~290 MB/hr',
    videoBps: 650_000,
    audioBps: 64_000,
    mbPerHourEst: 290,
  },
  {
    id: 'crisp-1200k',
    label: 'Crisp 1080p',
    hint: '1.2 Mbps · ~540 MB/hr',
    videoBps: 1_200_000,
    audioBps: 96_000,
    mbPerHourEst: 540,
  },
];

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2] as const;

const QUICK_SUBJECTS = [
  'Mathematics',
  'General Science',
  'General Studies',
  'Reasoning',
  'English',
  'Hindi',
  'SSC / Railway',
  'CTET / TET',
  'NEET / JEE',
];

const MAX_UPLOAD_BYTES = 180 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatDateShort(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function formatInrFromPaise(paise: number): string {
  return `₹${(Math.round(paise) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function pickBestMimeType(): { mimeType: string; codecTag: string } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', codecTag: 'webm' };
  }
  const candidates: Array<{ mimeType: string; codecTag: string }> = [
    { mimeType: 'video/webm;codecs=vp9,opus', codecTag: 'vp9' },
    { mimeType: 'video/webm;codecs=vp8,opus', codecTag: 'vp8' },
    { mimeType: 'video/webm', codecTag: 'webm' },
    { mimeType: 'video/mp4', codecTag: 'mp4' },
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
    } catch {
      // ignore browser capability check error
    }
  }
  return { mimeType: '', codecTag: 'auto' };
}

function probeVideoDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    let settled = false;
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    const done = (secs: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(secs) && secs > 0 ? Math.round(secs) : 0);
    };
    const timer = window.setTimeout(() => done(0), 4000);
    video.onloadedmetadata = () => done(video.duration);
    video.onerror = () => done(0);
    video.src = url;
  });
}

function toAbsoluteUrl(url: string): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;
  }
  return url;
}

interface WatchProgressEntry {
  time: number;
  duration: number;
  updatedAt: number;
}

interface RecordingBookmark {
  id: string;
  timeSec: number;
  label: string;
}

const WATCH_PROGRESS_KEY = 'mcqcast_watch_progress_v1';
const BOOKMARKS_KEY = 'mcqcast_rec_bookmarks_v1';

function loadWatchProgressMap(): Record<string, WatchProgressEntry> {
  try {
    const raw = window.localStorage.getItem(WATCH_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, WatchProgressEntry>) : {};
  } catch {
    return {};
  }
}

function saveWatchProgressMap(map: Record<string, WatchProgressEntry>): void {
  try {
    const entries = Object.entries(map)
      .sort((a, b) => (b[1]?.updatedAt ?? 0) - (a[1]?.updatedAt ?? 0))
      .slice(0, 120);
    window.localStorage.setItem(WATCH_PROGRESS_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota or private mode error
  }
}

function loadBookmarksMap(): Record<string, RecordingBookmark[]> {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, RecordingBookmark[]>) : {};
  } catch {
    return {};
  }
}

function saveBookmarksMap(map: Record<string, RecordingBookmark[]>): void {
  try {
    window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota or private mode error
  }
}

export interface RecordingsWorkspaceProps {
  isSignedIn: boolean;
  teacherAccount: McqTeacherAccount | null;
  wallet: McqWallet | null;
  myRecordings: McqRecordingItem[];
  publicRecordings: McqRecordingItem[];
  storageOrders: McqStorageOrder[];
  selectedStoragePack: McqStoragePack['code'];
  setSelectedStoragePack: (code: McqStoragePack['code']) => void;
  storageUtrInput: string;
  setStorageUtrInput: (v: string) => void;
  testUpiId: string;
  testUpiPayeeName: string;
  lastRecordedBlob: StagedLocalRecording | null;
  setLastRecordedBlob: (rec: StagedLocalRecording | null) => void;
  activeReplayVideo: McqRecordingItem | null;
  setActiveReplayVideo: (rec: McqRecordingItem | null) => void;
  onOrderStoragePack: () => Promise<void>;
  onUpdateRecording: (
    recId: string,
    payload: { title?: string; subject?: string; isPublic?: boolean },
  ) => Promise<boolean>;
  onToggleVisibility: (rec: McqRecordingItem) => Promise<void>;
  onArchiveRecording: (rec: McqRecordingItem) => Promise<void>;
  onRefreshAfterUpload: () => Promise<void>;
  onRequireLogin: () => void;
  onShare: (label: string, path: string, text: string) => void;
  onNotify: (type: 'ok' | 'err', msg: string) => void;
}

export const RecordingsWorkspace: React.FC<RecordingsWorkspaceProps> = ({
  isSignedIn,
  teacherAccount,
  wallet,
  myRecordings,
  publicRecordings,
  storageOrders,
  selectedStoragePack,
  setSelectedStoragePack,
  storageUtrInput,
  setStorageUtrInput,
  testUpiId,
  testUpiPayeeName,
  lastRecordedBlob,
  setLastRecordedBlob,
  activeReplayVideo,
  setActiveReplayVideo,
  onOrderStoragePack,
  onUpdateRecording,
  onToggleVisibility,
  onArchiveRecording,
  onRefreshAfterUpload,
  onRequireLogin,
  onShare,
  onNotify,
}) => {
  // Navigation & Library Filters
  const [subTab, setSubTab] = useState<'my' | 'public' | 'storage'>(isSignedIn ? 'my' : 'public');
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [visFilter, setVisFilter] = useState<'all' | 'public' | 'private'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'longest' | 'smallest' | 'title'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Pro Replay Video Player State
  const playerRef = useRef<HTMLVideoElement | null>(null);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [watchProgressMap, setWatchProgressMap] = useState<Record<string, WatchProgressEntry>>(() => loadWatchProgressMap());
  const [bookmarksMap, setBookmarksMap] = useState<Record<string, RecordingBookmark[]>>(() => loadBookmarksMap());
  const [bookmarkNoteInput, setBookmarkNoteInput] = useState('');
  const [resumedNoticeSec, setResumedNoticeSec] = useState<number | null>(null);
  const [showShortcutsHint, setShowShortcutsHint] = useState(false);
  const lastProgressSaveMsRef = useRef<number>(0);

  // Built-in Pro Recorder Engine State
  const [recorderOpen, setRecorderOpen] = useState(false);
  const [qualityId, setQualityId] = useState<string>('hd-650k');
  const [includeMic, setIncludeMic] = useState<boolean>(true);
  const [countdownEnabled, setCountdownEnabled] = useState<boolean>(true);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recElapsedSec, setRecElapsedSec] = useState(0);
  const [recBufferedBytes, setRecBufferedBytes] = useState(0);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [liveMarkers, setLiveMarkers] = useState<RecordingBookmark[]>([]);
  const [liveMarkerInput, setLiveMarkerInput] = useState('');
  const [stagedMarkers, setStagedMarkers] = useState<RecordingBookmark[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const vuRafRef = useRef<number | null>(null);
  const countdownCancelledRef = useRef<boolean>(false);
  const liveMarkersRef = useRef<RecordingBookmark[]>([]);
  const chunksRef = useRef<Blob[]>([]);
  const activeStartMsRef = useRef<number>(0);
  const accumulatedMsRef = useRef<number>(0);
  const wasPausedRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);

  // Staged Upload State (works for freshly recorded OR picked .webm/.mp4)
  const [stagedTitle, setStagedTitle] = useState('');
  const [stagedSubject, setStagedSubject] = useState('General');
  const [stagedPublic, setStagedPublic] = useState(true);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [showLocalPreview, setShowLocalPreview] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Real XHR Upload Progress + Cancel
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{
    active: boolean;
    percent: number;
    loaded: number;
    total: number;
  }>({ active: false, percent: 0, loaded: 0, total: 0 });

  // Edit Recording Modal State
  const [editingRec, setEditingRec] = useState<McqRecordingItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editPublic, setEditPublic] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  // Sync staged metadata whenever lastRecordedBlob changes
  useEffect(() => {
    if (lastRecordedBlob) {
      setStagedTitle(lastRecordedBlob.title);
      setStagedSubject(lastRecordedBlob.subject || 'General');
      setStagedPublic(true);
      const objUrl = URL.createObjectURL(lastRecordedBlob.blob);
      setLocalPreviewUrl(objUrl);
      setShowLocalPreview(false);
      return () => {
        URL.revokeObjectURL(objUrl);
      };
    }
    setLocalPreviewUrl(null);
    setShowLocalPreview(false);
    return undefined;
  }, [lastRecordedBlob]);

  // Apply playback rate whenever player or rate changes
  useEffect(() => {
    if (playerRef.current) {
      playerRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, activeReplayVideo?.id]);

  // Live Recording Elapsed Clock
  useEffect(() => {
    if (recState !== 'recording') return;
    const id = window.setInterval(() => {
      const totalMs = accumulatedMsRef.current + (Date.now() - activeStartMsRef.current);
      setRecElapsedSec(Math.max(0, Math.floor(totalMs / 1000)));
    }, 500);
    return () => window.clearInterval(id);
  }, [recState]);

  // Protect against accidental tab close during active recording or upload
  useEffect(() => {
    if (recState === 'idle' && !uploadProgress.active) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [recState, uploadProgress.active]);

  const cleanupHardwareStreams = useCallback(() => {
    if (vuRafRef.current !== null) {
      window.cancelAnimationFrame(vuRafRef.current);
      vuRafRef.current = null;
    }
    analyserRef.current = null;
    if (isMountedRef.current) setAudioLevel(0);
    if (displayStreamRef.current) {
      for (const t of displayStreamRef.current.getTracks()) t.stop();
      displayStreamRef.current = null;
    }
    if (micStreamRef.current) {
      for (const t of micStreamRef.current.getTracks()) t.stop();
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
  }, []);

  // Keyboard shortcuts for Pro Replay Player
  useEffect(() => {
    if (!activeReplayVideo) return;
    setResumedNoticeSec(null);
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const v = playerRef.current;
      if (!v) return;
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (v.paused) void v.play().catch(() => undefined);
        else v.pause();
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        v.currentTime = Math.max(0, v.currentTime - 10);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        v.currentTime = Math.min(v.duration || Number.MAX_SAFE_INTEGER, v.currentTime + 10);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        v.muted = !v.muted;
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => undefined);
        } else {
          void v.requestFullscreen?.().catch(() => undefined);
        }
      } else if (e.key === '>') {
        e.preventDefault();
        setPlaybackRate((cur) => {
          const idx = PLAYBACK_RATES.indexOf(cur as (typeof PLAYBACK_RATES)[number]);
          return PLAYBACK_RATES[Math.min(PLAYBACK_RATES.length - 1, idx + 1)] ?? 1;
        });
      } else if (e.key === '<') {
        e.preventDefault();
        setPlaybackRate((cur) => {
          const idx = PLAYBACK_RATES.indexOf(cur as (typeof PLAYBACK_RATES)[number]);
          return PLAYBACK_RATES[Math.max(0, idx - 1)] ?? 1;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeReplayVideo?.id]);

  // Ensure hardware streams & XHR are cleaned up on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupHardwareStreams();
      xhrRef.current?.abort();
    };
  }, [cleanupHardwareStreams]);

  const startProRecording = async () => {
    if (recState !== 'idle') return;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      onNotify('err', 'Screen recording is not supported on this browser.');
      return;
    }

    const preset = QUALITY_PRESETS.find((p) => p.id === qualityId) ?? QUALITY_PRESETS[1];
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 30 } },
        audio: true,
      });
      displayStreamRef.current = displayStream;

      let micStream: MediaStream | null = null;
      if (includeMic && navigator.mediaDevices?.getUserMedia) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: false,
          });
          micStreamRef.current = micStream;
        } catch {
          onNotify('err', 'Microphone permission denied — continuing with screen audio only.');
        }
      }

      // Mix display audio + mic audio cleanly via Web Audio API
      const composedTracks: MediaStreamTrack[] = [...displayStream.getVideoTracks()];
      const displayAudioTracks = displayStream.getAudioTracks();
      const micAudioTracks = micStream ? micStream.getAudioTracks() : [];

      const startVuMeter = (ctx: AudioContext, streamForMeter: MediaStream) => {
        try {
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          ctx.createMediaStreamSource(streamForMeter).connect(analyser);
          analyserRef.current = analyser;
          const data = new Uint8Array(analyser.frequencyBinCount);
          let lastEmit = 0;
          const tick = (now: number) => {
            if (!analyserRef.current) return;
            if (now - lastEmit >= 75) {
              lastEmit = now;
              analyserRef.current.getByteTimeDomainData(data);
              let sumSq = 0;
              for (let i = 0; i < data.length; i++) {
                const norm = (data[i] - 128) / 128;
                sumSq += norm * norm;
              }
              const rms = Math.sqrt(sumSq / data.length);
              const pct = Math.min(100, Math.round(rms * 280));
              if (isMountedRef.current) setAudioLevel(pct);
            }
            vuRafRef.current = window.requestAnimationFrame(tick);
          };
          vuRafRef.current = window.requestAnimationFrame(tick);
        } catch {
          // VU meter is non-critical
        }
      };

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (displayAudioTracks.length > 0 && micAudioTracks.length > 0) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => undefined);
        }
        audioCtxRef.current = ctx;
        const dest = ctx.createMediaStreamDestination();
        ctx.createMediaStreamSource(new MediaStream(displayAudioTracks)).connect(dest);
        const micOnlyStream = new MediaStream(micAudioTracks);
        ctx.createMediaStreamSource(micOnlyStream).connect(dest);
        startVuMeter(ctx, micOnlyStream);
        for (const t of dest.stream.getAudioTracks()) composedTracks.push(t);
      } else if (micAudioTracks.length > 0) {
        for (const t of micAudioTracks) composedTracks.push(t);
        try {
          const ctx = new AudioCtx();
          if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
          audioCtxRef.current = ctx;
          startVuMeter(ctx, new MediaStream(micAudioTracks));
        } catch {
          // ignore
        }
      } else if (displayAudioTracks.length > 0) {
        for (const t of displayAudioTracks) composedTracks.push(t);
      }

      const combinedStream = new MediaStream(composedTracks);
      const { mimeType, codecTag } = pickBestMimeType();
      const presetTag = `${preset.id}-${codecTag}`;

      const recorderOptions: MediaRecorderOptions = {
        videoBitsPerSecond: preset.videoBps,
        audioBitsPerSecond: preset.audioBps,
      };
      if (mimeType) recorderOptions.mimeType = mimeType;
      const recorder = new MediaRecorder(combinedStream, recorderOptions);

      // Optional 3-2-1 pre-flight countdown so teacher can switch to slides
      if (countdownEnabled) {
        countdownCancelledRef.current = false;
        for (const sec of [3, 2, 1]) {
          if (countdownCancelledRef.current || !isMountedRef.current) {
            setCountdownSec(null);
            cleanupHardwareStreams();
            return;
          }
          setCountdownSec(sec);
          await new Promise<void>((res) => window.setTimeout(res, 900));
        }
        setCountdownSec(null);
        if (countdownCancelledRef.current || !isMountedRef.current) {
          cleanupHardwareStreams();
          return;
        }
      }

      chunksRef.current = [];
      accumulatedMsRef.current = 0;
      wasPausedRef.current = false;
      liveMarkersRef.current = [];
      setLiveMarkers([]);
      setLiveMarkerInput('');
      activeStartMsRef.current = Date.now();
      setRecElapsedSec(0);
      setRecBufferedBytes(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
          setRecBufferedBytes((prev) => prev + ev.data.size);
        }
      };

      recorder.onerror = () => {
        onNotify('err', 'Recording interrupted by browser media engine.');
        cleanupHardwareStreams();
        setRecState('idle');
      };

      recorder.onstop = () => {
        const finalMs = wasPausedRef.current
          ? accumulatedMsRef.current
          : accumulatedMsRef.current + Math.max(0, Date.now() - activeStartMsRef.current);
        const durationSec = Math.max(1, Math.round(finalMs / 1000));
        const resolvedMime = (recorder.mimeType || mimeType || 'video/webm').split(';')[0].trim().toLowerCase();
        const baseMime = resolvedMime === 'video/mp4' ? 'video/mp4' : 'video/webm';
        const blob = new Blob(chunksRef.current, { type: baseMime });

        cleanupHardwareStreams();
        mediaRecorderRef.current = null;
        wasPausedRef.current = false;
        if (isMountedRef.current) setRecState('idle');

        if (blob.size === 0) {
          onNotify('err', 'Recording was empty and could not be saved.');
          return;
        }

        // Trigger instant local backup download (zero data loss)
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = `mcqcast-class-${Date.now()}.${baseMime.includes('mp4') ? 'mp4' : 'webm'}`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);

        if (isMountedRef.current) {
          setStagedMarkers(liveMarkersRef.current);
        }
        setLastRecordedBlob({
          blob,
          durationSec,
          preset: presetTag,
          mimeType: baseMime,
          title: `MCQCast Class ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`,
          subject: 'General',
          sessionId: null,
        });
        onNotify(
          'ok',
          `Recording saved locally (${formatBytes(blob.size)} · ${formatDuration(durationSec)})! Review & upload to Cloud below.`,
        );
      };

      displayStream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      });

      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      setRecState('recording');
      onNotify(
        'ok',
        `Pro Recording started (${preset.label} · ${micStream ? 'Screen + Mic' : 'Screen Audio'}).`,
      );
    } catch {
      cleanupHardwareStreams();
      setRecState('idle');
      onNotify('err', 'Screen recording cancelled or blocked by browser.');
    }
  };

  const pauseOrResumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      accumulatedMsRef.current += Math.max(0, Date.now() - activeStartMsRef.current);
      wasPausedRef.current = true;
      rec.pause();
      setRecState('paused');
    } else if (rec.state === 'paused') {
      activeStartMsRef.current = Date.now();
      wasPausedRef.current = false;
      rec.resume();
      setRecState('recording');
    }
  };

  const stopProRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  };

  const stageLocalVideoFile = async (file: File) => {
    const isVideo =
      file.type === 'video/webm' ||
      file.type === 'video/mp4' ||
      /\.(webm|mp4)$/i.test(file.name);
    if (!isVideo) {
      onNotify('err', 'Only .webm or .mp4 video files are supported.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      onNotify('err', `Video is ${formatBytes(file.size)} — max single-video upload limit is 180 MB.`);
      return;
    }
    const durationSec = await probeVideoDuration(file);
    setLastRecordedBlob({
      blob: file,
      durationSec,
      preset: 'uploaded-video',
      mimeType: file.type === 'video/mp4' || /\.mp4$/i.test(file.name) ? 'video/mp4' : 'video/webm',
      title: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
      subject: 'General',
      sessionId: null,
    });
  };

  const handleUploadStagedWithProgress = () => {
    if (!lastRecordedBlob) return;
    if (!isSignedIn) {
      onRequireLogin();
      return;
    }
    if (!stagedTitle.trim()) {
      onNotify('err', 'Please enter a title for your recording.');
      return;
    }
    if (lastRecordedBlob.blob.size > MAX_UPLOAD_BYTES) {
      onNotify('err', 'Video exceeds the 180 MB single-video limit.');
      return;
    }

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    setUploadProgress({
      active: true,
      percent: 0,
      loaded: 0,
      total: lastRecordedBlob.blob.size,
    });

    xhr.open('POST', '/api/mcq-studio/recordings', true);
    xhr.withCredentials = true;
    const uploadContentType = lastRecordedBlob.mimeType?.toLowerCase().includes('mp4') ? 'video/mp4' : 'video/webm';
    xhr.setRequestHeader('Content-Type', uploadContentType);
    xhr.setRequestHeader('X-Recording-Title', encodeURIComponent(stagedTitle.trim()));
    xhr.setRequestHeader('X-Recording-Subject', encodeURIComponent(stagedSubject.trim() || 'General'));
    xhr.setRequestHeader('X-Recording-Session-Id', lastRecordedBlob.sessionId ?? '');
    xhr.setRequestHeader('X-Recording-Duration', String(lastRecordedBlob.durationSec));
    xhr.setRequestHeader('X-Recording-Original-Bytes', String(lastRecordedBlob.blob.size));
    xhr.setRequestHeader('X-Recording-Preset', lastRecordedBlob.preset);
    xhr.setRequestHeader('X-Recording-Public', stagedPublic ? 'true' : 'false');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        setUploadProgress({
          active: true,
          percent: Math.min(99, Math.round((ev.loaded / ev.total) * 100)),
          loaded: ev.loaded,
          total: ev.total,
        });
      }
    };

    xhr.onload = () => {
      xhrRef.current = null;
      let json: { error?: string; message?: string; recording?: McqRecordingItem } = {};
      try {
        json = JSON.parse(xhr.responseText || '{}');
      } catch {
        // ignore parse error
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        if (json.recording?.id && stagedMarkers.length > 0) {
          const recId = json.recording.id;
          setBookmarksMap((prev) => {
            const next = { ...prev, [recId]: [...stagedMarkers] };
            saveBookmarksMap(next);
            return next;
          });
          setStagedMarkers([]);
        }
        setUploadProgress({ active: false, percent: 100, loaded: 0, total: 0 });
        setLastRecordedBlob(null);
        onNotify('ok', json.message || 'Recording uploaded to Cloud Storage!');
        void onRefreshAfterUpload();
      } else {
        setUploadProgress({ active: false, percent: 0, loaded: 0, total: 0 });
        onNotify('err', json.error || `Upload failed (${xhr.status}).`);
      }
    };

    xhr.onerror = () => {
      xhrRef.current = null;
      setUploadProgress({ active: false, percent: 0, loaded: 0, total: 0 });
      onNotify('err', 'Network error while uploading recording. Check your connection and retry.');
    };

    xhr.onabort = () => {
      xhrRef.current = null;
      setUploadProgress({ active: false, percent: 0, loaded: 0, total: 0 });
      onNotify('err', 'Cloud upload cancelled.');
    };

    xhr.send(lastRecordedBlob.blob);
  };

  const handleCancelUpload = () => {
    xhrRef.current?.abort();
  };

  const handleDownloadLocalStaged = () => {
    if (!lastRecordedBlob || !localPreviewUrl) return;
    const ext = lastRecordedBlob.mimeType.includes('mp4') ? 'mp4' : 'webm';
    const safeTitle = (stagedTitle.trim() || 'mcqcast-recording').replace(/[^a-zA-Z0-9._-]+/g, '_');
    const a = document.createElement('a');
    a.href = localPreviewUrl;
    a.download = `${safeTitle}.${ext}`;
    a.click();
  };

  const handleCopyStreamLink = (rec: McqRecordingItem) => {
    const abs = toAbsoluteUrl(rec.streamUrl);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(abs);
      setCopiedId(rec.id);
      onNotify('ok', `Copied replay link for "${rec.title}"!`);
      window.setTimeout(() => setCopiedId((cur) => (cur === rec.id ? null : cur)), 2000);
    }
  };

  const openEditModal = (rec: McqRecordingItem) => {
    setEditingRec(rec);
    setEditTitle(rec.title);
    setEditSubject(rec.subject || 'General');
    setEditPublic(rec.isPublic);
  };

  const handleSaveEdit = async () => {
    if (!editingRec) return;
    if (!editTitle.trim()) {
      onNotify('err', 'Recording title cannot be empty.');
      return;
    }
    setSavingEdit(true);
    try {
      const ok = await onUpdateRecording(editingRec.id, {
        title: editTitle.trim(),
        subject: editSubject.trim() || 'General',
        isPublic: editPublic,
      });
      if (ok) setEditingRec(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const seekPlayer = (deltaSec: number) => {
    const v = playerRef.current;
    if (!v) return;
    const next = Math.max(0, Math.min(v.duration || Number.MAX_SAFE_INTEGER, v.currentTime + deltaSec));
    v.currentTime = next;
  };

  const togglePiP = async () => {
    const v = playerRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (typeof v.requestPictureInPicture === 'function') {
        await v.requestPictureInPicture();
      }
    } catch {
      onNotify('err', 'Picture-in-Picture is unavailable on this browser.');
    }
  };

  const handleAddLiveMarker = () => {
    if (recState === 'idle') return;
    const totalMs = wasPausedRef.current
      ? accumulatedMsRef.current
      : accumulatedMsRef.current + Math.max(0, Date.now() - activeStartMsRef.current);
    const timeSec = Math.max(0, Math.floor(totalMs / 1000));
    const label = liveMarkerInput.trim() || `Topic #${liveMarkersRef.current.length + 1}`;
    const nextItem: RecordingBookmark = {
      id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timeSec,
      label,
    };
    const nextList = [...liveMarkersRef.current, nextItem];
    liveMarkersRef.current = nextList;
    setLiveMarkers(nextList);
    setLiveMarkerInput('');
    onNotify('ok', `Marked "${label}" at ${formatDuration(timeSec)}.`);
  };

  const handlePlayerLoadedMetadata = () => {
    const v = playerRef.current;
    if (!v || !activeReplayVideo) return;
    v.playbackRate = playbackRate;
    const saved = watchProgressMap[activeReplayVideo.id];
    const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : activeReplayVideo.durationSeconds;
    if (saved && saved.time >= 5 && (!dur || saved.time < dur * 0.95)) {
      v.currentTime = saved.time;
      setResumedNoticeSec(Math.floor(saved.time));
    }
  };

  const handlePlayerTimeUpdate = () => {
    const v = playerRef.current;
    if (!v || !activeReplayVideo) return;
    const now = Date.now();
    if (now - lastProgressSaveMsRef.current < 3000) return;
    lastProgressSaveMsRef.current = now;
    const cur = v.currentTime || 0;
    const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : activeReplayVideo.durationSeconds;
    setWatchProgressMap((prev) => {
      const next = { ...prev };
      if (dur > 0 && cur >= dur * 0.95) {
        delete next[activeReplayVideo.id];
      } else if (cur >= 3) {
        next[activeReplayVideo.id] = { time: Math.floor(cur), duration: Math.floor(dur || 0), updatedAt: now };
      }
      saveWatchProgressMap(next);
      return next;
    });
  };

  const handleAddPlayerBookmark = () => {
    const v = playerRef.current;
    if (!v || !activeReplayVideo) return;
    const timeSec = Math.max(0, Math.floor(v.currentTime || 0));
    const existing = bookmarksMap[activeReplayVideo.id] ?? [];
    const label = bookmarkNoteInput.trim() || `Bookmark @ ${formatDuration(timeSec)}`;
    const nextItem: RecordingBookmark = {
      id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timeSec,
      label,
    };
    const nextList = [...existing, nextItem].sort((a, b) => a.timeSec - b.timeSec);
    setBookmarksMap((prev) => {
      const next = { ...prev, [activeReplayVideo.id]: nextList };
      saveBookmarksMap(next);
      return next;
    });
    setBookmarkNoteInput('');
    onNotify('ok', `Saved bookmark at ${formatDuration(timeSec)}.`);
  };

  const handleRemovePlayerBookmark = (recId: string, bmId: string) => {
    setBookmarksMap((prev) => {
      const nextList = (prev[recId] ?? []).filter((b) => b.id !== bmId);
      const next = { ...prev, [recId]: nextList };
      saveBookmarksMap(next);
      return next;
    });
  };

  const jumpToBookmark = (timeSec: number) => {
    const v = playerRef.current;
    if (!v) return;
    v.currentTime = timeSec;
    void v.play().catch(() => undefined);
  };

  const activeList = subTab === 'my' ? myRecordings : publicRecordings;

  const subjects = useMemo(
    () => Array.from(new Set(activeList.map((r) => r.subject || 'General').filter(Boolean))),
    [activeList],
  );

  const filteredRecordings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeList.filter((r) => {
      if (subjectFilter !== 'ALL' && (r.subject || 'General') !== subjectFilter) return false;
      if (subTab === 'my') {
        if (visFilter === 'public' && !r.isPublic) return false;
        if (visFilter === 'private' && r.isPublic) return false;
      }
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.subject || '').toLowerCase().includes(q) ||
        (r.teacherName || '').toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === 'longest') {
      sorted.sort((a, b) => (b.durationSeconds || 0) - (a.durationSeconds || 0));
    } else if (sortBy === 'smallest') {
      sorted.sort((a, b) => (a.sizeBytes || 0) - (b.sizeBytes || 0));
    } else if (sortBy === 'title') {
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return sorted;
  }, [activeList, searchQuery, subjectFilter, visFilter, sortBy, subTab]);

  const quotaPct =
    wallet && wallet.storageQuotaBytes > 0
      ? Math.min(100, Math.round((wallet.storageUsedBytes / wallet.storageQuotaBytes) * 100))
      : 0;
  const remainingBytes = wallet ? Math.max(0, wallet.storageQuotaBytes - wallet.storageUsedBytes) : 0;
  const estHoursLeft = Math.floor(remainingBytes / (220 * 1024 * 1024));

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* ==================== 1. PRO REPLAY VIDEO PLAYER ==================== */}
      {activeReplayVideo && (
        <section className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 text-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                  {activeReplayVideo.subject}
                </span>
                <span className="text-[11px] font-semibold text-slate-300">
                  {activeReplayVideo.teacherName}
                </span>
                <span className="text-[11px] text-slate-400">
                  · {formatBytes(activeReplayVideo.sizeBytes)}
                  {activeReplayVideo.durationSeconds > 0 ? ` · ${formatDuration(activeReplayVideo.durationSeconds)}` : ''}
                </span>
                {!activeReplayVideo.isPublic && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-200">
                    <Lock className="h-2.5 w-2.5" /> Private
                  </span>
                )}
              </div>
              <h2 className="mt-1 truncate text-sm font-black sm:text-base">{activeReplayVideo.title}</h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <a
                href={activeReplayVideo.streamUrl}
                download
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
              >
                <Download className="h-3.5 w-3.5" /> Download
              </a>
              {activeReplayVideo.isPublic && (
                <button
                  type="button"
                  onClick={() => handleCopyStreamLink(activeReplayVideo)}
                  className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                >
                  {copiedId === activeReplayVideo.id ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy Link
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveReplayVideo(null)}
                className="rounded-xl bg-white/10 p-1.5 text-slate-300 hover:bg-white/20 hover:text-white cursor-pointer"
                aria-label="Close player"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          <div className="aspect-video w-full bg-black">
            <video
              ref={playerRef}
              key={activeReplayVideo.id}
              src={activeReplayVideo.streamUrl}
              controls
              autoPlay
              playsInline
              onLoadedMetadata={handlePlayerLoadedMetadata}
              onTimeUpdate={handlePlayerTimeUpdate}
              className="h-full w-full"
            />
          </div>

          {/* Pro Player Control Strip: -10s / +10s / PiP / Fullscreen / Speed / Shortcuts */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-900/90 px-5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => seekPlayer(-10)}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold hover:bg-white/20 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" /> -10s
              </button>
              <button
                type="button"
                onClick={() => seekPlayer(10)}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold hover:bg-white/20 cursor-pointer"
              >
                +10s <RotateCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void togglePiP()}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold hover:bg-white/20 cursor-pointer"
              >
                <PictureInPicture2 className="h-3.5 w-3.5" /> PiP
              </button>
              <button
                type="button"
                onClick={() => void playerRef.current?.requestFullscreen?.().catch(() => undefined)}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold hover:bg-white/20 cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" /> Full
              </button>
              <button
                type="button"
                onClick={() => setShowShortcutsHint((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                  showShortcutsHint ? 'bg-purple-500/30 text-purple-200' : 'bg-white/10 text-slate-300 hover:bg-white/20'
                }`}
              >
                <Keyboard className="h-3.5 w-3.5" /> Keys
              </button>
              {resumedNoticeSec !== null && (
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-300">
                  Resumed @ {formatDuration(resumedNoticeSec)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <span className="mr-1 text-[10.5px] font-bold text-slate-400">Speed:</span>
              {PLAYBACK_RATES.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setPlaybackRate(rate)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-black transition cursor-pointer ${
                    playbackRate === rate
                      ? 'bg-[#00C896] text-[#0B1942]'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>
          </div>

          {showShortcutsHint && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/10 bg-slate-950/90 px-5 py-2 text-[10.5px] text-slate-300">
              <span><kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-white">Space/K</kbd> Play/Pause</span>
              <span><kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-white">J/←</kbd> -10s</span>
              <span><kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-white">L/→</kbd> +10s</span>
              <span><kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-white">M</kbd> Mute</span>
              <span><kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-white">F</kbd> Fullscreen</span>
              <span><kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-white">&lt; / &gt;</kbd> Speed</span>
            </div>
          )}

          {/* Timestamped Study Bookmarks Bar */}
          <div className="border-t border-white/10 bg-slate-950 px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-emerald-300">
                <Bookmark className="h-3.5 w-3.5" /> Study Bookmarks
              </span>
              <input
                type="text"
                value={bookmarkNoteInput}
                onChange={(e) => setBookmarkNoteInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddPlayerBookmark();
                }}
                placeholder="Optional note (e.g. Q12 Shortcut, Important Formula)..."
                className="min-w-[200px] flex-1 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddPlayerBookmark}
                className="inline-flex items-center gap-1 rounded-xl bg-[#00C896] px-3 py-1.5 text-[11px] font-black text-[#0B1942] hover:bg-emerald-300 cursor-pointer"
              >
                <BookmarkPlus className="h-3.5 w-3.5" /> Bookmark Now
              </button>
            </div>
            {(bookmarksMap[activeReplayVideo.id]?.length ?? 0) > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {(bookmarksMap[activeReplayVideo.id] ?? []).map((bm) => (
                  <div
                    key={bm.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 pl-2.5 pr-1.5 py-1 text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => jumpToBookmark(bm.timeSec)}
                      className="inline-flex items-center gap-1.5 font-bold text-white hover:text-emerald-300 cursor-pointer"
                    >
                      <span className="font-mono text-[10.5px] font-black text-emerald-300">
                        {formatDuration(bm.timeSec)}
                      </span>
                      <span className="max-w-[200px] truncate">{bm.label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemovePlayerBookmark(activeReplayVideo.id, bm.id)}
                      className="rounded-full p-0.5 text-slate-400 hover:bg-white/15 hover:text-rose-300 cursor-pointer"
                      aria-label="Delete bookmark"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ==================== 2. STUDIO HERO & STORAGE TELEMETRY ==================== */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0B1942] via-[#1E1B4B] to-[#064E3B] p-6 text-white shadow-sm">
        <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10.5px] font-black uppercase tracking-wider text-emerald-200">
              <Cloud className="h-3.5 w-3.5" /> Broadcast Recording Studio &amp; Cloud Vault
            </span>
            <h1 className="mt-2 text-2xl font-black tracking-tight">Recordings &amp; Cloud Replay Vault</h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">
              Record classes with Screen + Mic mixing, Pause/Resume, and zero-loss local backup — then publish to Cloud Storage with live upload progress for instant student replay.
            </p>
          </div>

          {isSignedIn && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRecorderOpen((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black shadow-sm transition cursor-pointer ${
                  recState !== 'idle'
                    ? 'bg-rose-600 text-white animate-pulse'
                    : 'bg-white text-[#0B1942] hover:bg-purple-50'
                }`}
              >
                <Radio className="h-4 w-4 text-rose-500" />
                {recState !== 'idle'
                  ? `Recording ${formatDuration(recElapsedSec)}`
                  : recorderOpen
                    ? 'Hide Recorder'
                    : 'New Screen Recording'}
              </button>

              <label className="inline-flex items-center gap-1.5 rounded-2xl bg-[#00C896] px-4 py-2.5 text-xs font-black text-[#0B1942] shadow-sm hover:bg-emerald-300 cursor-pointer">
                <Upload className="h-4 w-4" />
                Upload Video
                <input
                  type="file"
                  accept="video/webm,video/mp4"
                  disabled={uploadProgress.active}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void stageLocalVideoFile(file);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
          )}
        </div>

        {/* Storage Quota Telemetry Strip */}
        {isSignedIn && wallet && (
          <div className="relative mt-5 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-black">
                  <HardDrive className="h-4 w-4 text-emerald-300" />
                  {formatBytes(wallet.storageUsedBytes)} / {formatBytes(wallet.storageQuotaBytes)}
                </span>
                {wallet.storageQuotaBytes > 0 ? (
                  <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[10.5px] font-extrabold text-emerald-200">
                    {quotaPct}% used · ~{estHoursLeft} hrs space left
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10.5px] font-extrabold text-amber-200">
                    Free Local Recording Mode (No Cloud Pack Active)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSubTab('storage')}
                className="text-[11px] font-black text-emerald-300 underline-offset-2 hover:underline cursor-pointer"
              >
                {wallet.storageQuotaBytes > 0 ? 'Upgrade Storage Pack →' : 'Activate Cloud Storage →'}
              </button>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className={`h-full rounded-full transition-all ${
                  quotaPct >= 90 ? 'bg-rose-400' : quotaPct >= 70 ? 'bg-amber-400' : 'bg-[#00C896]'
                }`}
                style={{ width: `${quotaPct}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* ==================== 3. BUILT-IN PRO RECORDER STUDIO PANEL ==================== */}
      {isSignedIn && (recorderOpen || recState !== 'idle') && (
        <section className="rounded-3xl border border-purple-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-black text-[#0B1942]">
                <Video className="h-4 w-4 text-[#6D28D9]" /> Pro Screen + Mic Recorder
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Auto-saves a local backup the instant you stop. Tab-close warning stays active while recording.
              </p>
            </div>

            {recState !== 'idle' && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    recState === 'recording' ? 'bg-rose-600 animate-pulse' : 'bg-amber-500'
                  }`}
                />
                <span className="font-mono text-sm font-black text-rose-900">
                  {formatDuration(recElapsedSec)}
                </span>
                <span className="text-[11px] font-bold text-rose-700">
                  · {formatBytes(recBufferedBytes)}
                </span>
                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-black uppercase text-rose-700">
                  {recState}
                </span>
              </div>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* Quality Presets */}
            <div className="space-y-2 md:col-span-7">
              <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500">
                <SlidersHorizontal className="h-3.5 w-3.5" /> Compression &amp; Quality Preset
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {QUALITY_PRESETS.map((p) => {
                  const active = qualityId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={recState !== 'idle'}
                      onClick={() => setQualityId(p.id)}
                      className={`rounded-2xl border-2 p-3 text-left transition cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'border-[#6D28D9] bg-purple-50/70'
                          : 'border-slate-200 bg-slate-50/50 hover:border-purple-200'
                      }`}
                    >
                      <p className="text-xs font-black text-[#0B1942]">{p.label}</p>
                      <p className="mt-0.5 text-[10.5px] font-semibold text-slate-500">{p.hint}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Audio Toggle + Action Buttons */}
            <div className="flex flex-col justify-between gap-3 md:col-span-5">
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  {includeMic ? (
                    <Mic className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <MicOff className="h-4 w-4 text-slate-400" />
                  )}
                  <div>
                    <p className="text-xs font-extrabold text-[#0B1942]">Mix Teacher Microphone</p>
                    <p className="text-[10.5px] text-slate-500">Noise-suppressed voice + screen audio</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={recState !== 'idle'}
                  onClick={() => setIncludeMic((v) => !v)}
                  className={`rounded-xl px-3 py-1 text-[11px] font-black transition cursor-pointer disabled:opacity-50 ${
                    includeMic ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {includeMic ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2">
                <span className="text-[11px] font-extrabold text-[#0B1942]">3-2-1 Pre-Flight Countdown</span>
                <button
                  type="button"
                  disabled={recState !== 'idle' || countdownSec !== null}
                  onClick={() => setCountdownEnabled((v) => !v)}
                  className={`rounded-xl px-2.5 py-1 text-[10.5px] font-black transition cursor-pointer disabled:opacity-50 ${
                    countdownEnabled ? 'bg-[#6D28D9] text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {countdownEnabled ? '3s ON' : 'OFF'}
                </button>
              </div>

              {recState !== 'idle' && (
                <div className="rounded-2xl border border-slate-200 bg-slate-950 px-3.5 py-2 text-white">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-300">
                    <span>LIVE MIC VU METER</span>
                    <span className="font-mono text-emerald-300">{audioLevel}%</span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-12 gap-1">
                    {Array.from({ length: 12 }).map((_, i) => {
                      const threshold = (i + 1) * 8;
                      const lit = audioLevel >= threshold;
                      const color = i >= 10 ? 'bg-rose-500' : i >= 7 ? 'bg-amber-400' : 'bg-emerald-400';
                      return (
                        <div
                          key={i}
                          className={`h-2 rounded-xs transition-opacity ${lit ? color : 'bg-white/15'}`}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {countdownSec !== null ? (
                  <div className="flex flex-1 items-center justify-between rounded-2xl border-2 border-purple-400 bg-purple-50 px-4 py-2">
                    <span className="text-xs font-black text-[#5B21B6]">
                      Starting in <span className="font-mono text-base text-rose-600">{countdownSec}</span>... Switch to slides!
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        countdownCancelledRef.current = true;
                        setCountdownSec(null);
                      }}
                      className="rounded-xl bg-white px-3 py-1 text-[11px] font-black text-rose-700 border border-rose-200 hover:bg-rose-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : recState === 'idle' ? (
                  <button
                    type="button"
                    onClick={() => void startProRecording()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-2.5 text-xs font-black text-white shadow-sm hover:bg-rose-700 cursor-pointer"
                  >
                    <Radio className="h-4 w-4" /> Start Screen Recording
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={pauseOrResumeRecording}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-black text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      {recState === 'paused' ? (
                        <>
                          <Play className="h-4 w-4" /> Resume
                        </>
                      ) : (
                        <>
                          <Pause className="h-4 w-4" /> Pause
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={stopProRecording}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#0B1942] px-4 py-2.5 text-xs font-black text-white hover:bg-slate-800 cursor-pointer"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" /> Stop &amp; Save
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Live Topic / Chapter Markers Bar (auto-attaches as Study Bookmarks on upload) */}
          {recState !== 'idle' && (
            <div className="mt-4 rounded-2xl border border-purple-200 bg-purple-50/60 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-[#5B21B6]">
                  <Flag className="h-3.5 w-3.5" /> Live Topic Markers
                </span>
                <input
                  type="text"
                  value={liveMarkerInput}
                  onChange={(e) => setLiveMarkerInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddLiveMarker();
                  }}
                  placeholder="Optional label (e.g. Q10 Explanation)..."
                  className="min-w-[180px] flex-1 rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-[#6D28D9] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddLiveMarker}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#6D28D9] px-3 py-1.5 text-xs font-black text-white hover:bg-[#5B21B6] cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5" /> Mark @ {formatDuration(recElapsedSec)}
                </button>
              </div>
              {liveMarkers.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {liveMarkers.map((mk) => (
                    <span
                      key={mk.id}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0B1942] border border-purple-200"
                    >
                      <span className="font-mono text-[#6D28D9]">{formatDuration(mk.timeSec)}</span>
                      <span>{mk.label}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ==================== 4. STAGED RECORDING / CLOUD UPLOAD CARD ==================== */}
      {isSignedIn && lastRecordedBlob && (
        <section className="rounded-3xl border-2 border-emerald-200 bg-emerald-50/40 p-5 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-emerald-800">
                Ready for Cloud Upload
              </span>
              <h2 className="mt-1 text-base font-black text-[#0B1942]">Review &amp; Publish Recording</h2>
              <p className="text-xs text-slate-600">
                Size: <strong>{formatBytes(lastRecordedBlob.blob.size)}</strong>
                {lastRecordedBlob.durationSec > 0 ? ` · Duration: ${formatDuration(lastRecordedBlob.durationSec)}` : ''} · Preset:{' '}
                <span className="font-mono">{lastRecordedBlob.preset}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {localPreviewUrl && (
                <button
                  type="button"
                  onClick={() => setShowLocalPreview((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-extrabold text-[#0B1942] hover:bg-slate-50 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 text-[#6D28D9]" />
                  {showLocalPreview ? 'Hide Preview' : 'Preview Locally'}
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadLocalStaged}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Save Copy
              </button>
              {!uploadProgress.active && (
                <button
                  type="button"
                  onClick={() => setLastRecordedBlob(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-white hover:text-rose-600 cursor-pointer"
                  title="Dismiss staged video"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {showLocalPreview && localPreviewUrl && (
            <div className="mt-4 overflow-hidden rounded-2xl bg-black">
              <video src={localPreviewUrl} controls playsInline className="max-h-72 w-full" />
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="text-[11px] font-bold text-slate-600">Recording Title *</label>
              <input
                value={stagedTitle}
                onChange={(e) => setStagedTitle(e.target.value)}
                disabled={uploadProgress.active}
                placeholder="e.g., SSC CGL Percentage Part 1"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="text-[11px] font-bold text-slate-600">Subject</label>
              <input
                value={stagedSubject}
                onChange={(e) => setStagedSubject(e.target.value)}
                disabled={uploadProgress.active}
                placeholder="e.g., Mathematics"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="text-[11px] font-bold text-slate-600">Visibility</label>
              <button
                type="button"
                disabled={uploadProgress.active}
                onClick={() => setStagedPublic((v) => !v)}
                className={`mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold cursor-pointer ${
                  stagedPublic
                    ? 'border-emerald-300 bg-white text-emerald-800'
                    : 'border-slate-300 bg-white text-slate-700'
                }`}
              >
                {stagedPublic ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                {stagedPublic ? 'Public on Channel' : 'Private Only'}
              </button>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap gap-1">
            {QUICK_SUBJECTS.map((s) => (
              <button
                key={s}
                type="button"
                disabled={uploadProgress.active}
                onClick={() => setStagedSubject(s)}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                  stagedSubject === s
                    ? 'bg-[#6D28D9] text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-purple-50'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Live XHR Progress Bar */}
          {uploadProgress.active ? (
            <div className="mt-4 rounded-2xl border border-purple-200 bg-white p-3.5">
              <div className="flex items-center justify-between text-xs font-extrabold text-[#0B1942]">
                <span>Uploading to Cloud Vault… {uploadProgress.percent}%</span>
                <span className="text-[11px] text-slate-500">
                  {formatBytes(uploadProgress.loaded)} / {formatBytes(uploadProgress.total)}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#6D28D9] transition-all"
                  style={{ width: `${uploadProgress.percent}%` }}
                />
              </div>
              <div className="mt-2.5 flex justify-end">
                <button
                  type="button"
                  onClick={handleCancelUpload}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  Cancel Upload
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              {wallet && wallet.storageQuotaBytes <= 0 ? (
                <p className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  Activate a Cloud Storage pack below to upload online (local copy is already free).
                </p>
              ) : (
                <span className="text-[11px] font-semibold text-slate-500">
                  Max 180 MB per video · Instant HTTP Range streaming for students
                </span>
              )}
              <button
                type="button"
                onClick={handleUploadStagedWithProgress}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#6D28D9] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-[#5B21B6] cursor-pointer"
              >
                <Upload className="h-4 w-4" /> Upload to Cloud Now
              </button>
            </div>
          )}
        </section>
      )}

      {/* ==================== 5. MAIN TAB BAR (MY RECORDINGS | PUBLIC | STORAGE PLANS) ==================== */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {isSignedIn && (
            <button
              type="button"
              onClick={() => {
                setSubTab('my');
                setSubjectFilter('ALL');
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer ${
                subTab === 'my'
                  ? 'bg-[#0B1942] text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Film className="h-3.5 w-3.5" /> My Cloud Recordings ({myRecordings.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSubTab('public');
              setSubjectFilter('ALL');
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer ${
              subTab === 'public'
                ? 'bg-[#6D28D9] text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Globe className="h-3.5 w-3.5" /> Public Classes ({publicRecordings.length})
          </button>
          {isSignedIn && (
            <button
              type="button"
              onClick={() => setSubTab('storage')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer ${
                subTab === 'storage'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" /> Cloud Storage Plans
            </button>
          )}
        </div>
      </div>

      {/* ==================== 6. STORAGE PLANS TAB ==================== */}
      {subTab === 'storage' && isSignedIn ? (
        <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs">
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
                  <p className="text-[11px] font-black text-[#0B1942]">
                    Scan &amp; Pay ₹{activeStorage.amountInr} ({activeStorage.gb} GB)
                  </p>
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
                        onNotify('ok', `UPI ID copied: ${upiId}`);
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
                      onClick={() => void onOrderStoragePack()}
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
                <div
                  key={o.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs"
                >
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
      ) : (
        /* ==================== 7. RECORDINGS LIBRARY (MY / PUBLIC) ==================== */
        <section className="space-y-4">
          {/* Drag-and-drop quick upload strip on My Recordings */}
          {subTab === 'my' && isSignedIn && !lastRecordedBlob && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void stageLocalVideoFile(f);
              }}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed px-5 py-3.5 transition ${
                dragActive
                  ? 'border-[#6D28D9] bg-purple-50'
                  : 'border-slate-200 bg-white hover:border-purple-200'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-purple-50 text-[#6D28D9]">
                  <Upload className="h-4.5 w-4.5" />
                </div>
                <div>
                  <p className="text-xs font-black text-[#0B1942]">Drag &amp; drop any .webm or .mp4 class video here</p>
                  <p className="text-[11px] text-slate-500">Auto-detects duration · Up to 180 MB per video · Instant student streaming</p>
                </div>
              </div>
              <label className="rounded-xl border border-purple-200 bg-purple-50 px-3.5 py-1.5 text-xs font-extrabold text-[#5B21B6] hover:bg-purple-100 cursor-pointer">
                Browse Video
                <input
                  type="file"
                  accept="video/webm,video/mp4"
                  disabled={uploadProgress.active}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void stageLocalVideoFile(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {/* Search / Filter / Sort Toolbar */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative min-w-[210px] flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search recordings by title, subject, or educator..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {subTab === 'my' && (
                  <div className="inline-flex rounded-xl bg-slate-100 p-1">
                    {(['all', 'public', 'private'] as const).map((vf) => (
                      <button
                        key={vf}
                        type="button"
                        onClick={() => setVisFilter(vf)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold capitalize cursor-pointer ${
                          visFilter === vf ? 'bg-white text-[#0B1942] shadow-2xs' : 'text-slate-600'
                        }`}
                      >
                        {vf}
                      </button>
                    ))}
                  </div>
                )}

                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5">
                  <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="bg-transparent text-[11px] font-bold text-slate-700 focus:outline-none cursor-pointer"
                  >
                    <option value="newest">Newest First</option>
                    <option value="longest">Longest Duration</option>
                    <option value="smallest">Smallest Size</option>
                    <option value="title">Title: A–Z</option>
                  </select>
                </div>

                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`rounded-lg p-1.5 cursor-pointer ${
                      viewMode === 'grid' ? 'bg-white text-[#6D28D9] shadow-2xs' : 'text-slate-400'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`rounded-lg p-1.5 cursor-pointer ${
                      viewMode === 'list' ? 'bg-white text-[#6D28D9] shadow-2xs' : 'text-slate-400'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {subjects.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  onClick={() => setSubjectFilter('ALL')}
                  className={`rounded-full px-3 py-1 text-[11px] font-extrabold cursor-pointer ${
                    subjectFilter === 'ALL' ? 'bg-[#0B1942] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All ({activeList.length})
                </button>
                {subjects.map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSubjectFilter(subj)}
                    className={`rounded-full px-3 py-1 text-[11px] font-extrabold cursor-pointer ${
                      subjectFilter === subj ? 'bg-[#6D28D9] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {subj}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Recording Cards or List */}
          {filteredRecordings.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
              <Film className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-black text-[#0B1942]">
                {activeList.length === 0
                  ? subTab === 'my'
                    ? 'No Cloud Recordings Yet'
                    : 'No Public Recorded Classes Yet'
                  : 'No recordings match your filter'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {subTab === 'my'
                  ? 'Click "New Screen Recording" above or drag-and-drop a .webm / .mp4 file to build your replay vault.'
                  : 'Check back soon as educators publish recorded MCQ classes.'}
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredRecordings.map((rec) => {
                const isOwnerView = subTab === 'my' && isSignedIn;
                return (
                  <article
                    key={rec.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    {/* Visual Video Thumbnail Header */}
                    <button
                      type="button"
                      onClick={() => setActiveReplayVideo(rec)}
                      className="relative flex h-32 w-full flex-col justify-between bg-gradient-to-br from-[#0B1942] via-[#1E1B4B] to-[#0F766E] p-4 text-left text-white cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-lg bg-white/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider backdrop-blur-xs">
                          {rec.subject}
                        </span>
                        {isOwnerView && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                              rec.isPublic ? 'bg-emerald-400/25 text-emerald-100' : 'bg-slate-950/60 text-slate-200'
                            }`}
                          >
                            {rec.isPublic ? <Globe className="h-2.5 w-2.5" /> : <Lock className="h-2.5 w-2.5" />}
                            {rec.isPublic ? 'Public' : 'Private'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-end justify-between gap-2">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#0B1942] shadow transition group-hover:scale-110">
                          <Play className="h-4.5 w-4.5 fill-current ml-0.5" />
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-black/50 px-2 py-0.5 font-mono text-[10.5px] font-bold">
                            {rec.durationSeconds > 0 ? formatDuration(rec.durationSeconds) : 'VIDEO'}
                          </span>
                          <span className="rounded bg-black/50 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                            {formatBytes(rec.sizeBytes)}
                          </span>
                        </div>
                      </div>
                      {(() => {
                        const wp = watchProgressMap[rec.id];
                        const dur = wp?.duration || rec.durationSeconds || 0;
                        const pct = wp && dur > 0 ? Math.min(100, Math.round((wp.time / dur) * 100)) : 0;
                        if (pct < 3) return null;
                        return (
                          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                            <div className="h-full bg-[#00C896]" style={{ width: `${pct}%` }} />
                          </div>
                        );
                      })()}
                    </button>

                    {/* Body */}
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <h3 className="line-clamp-2 text-sm font-black text-[#0B1942]">{rec.title}</h3>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-500">
                          <span>By {rec.teacherName}</span>
                          {rec.createdAt && <span>· {formatDateShort(rec.createdAt)}</span>}
                        </p>
                      </div>

                      <div className="mt-3.5 flex items-center justify-between gap-1.5 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => setActiveReplayVideo(rec)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0B1942] py-2 text-xs font-extrabold text-white hover:bg-[#1A2D66] cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" /> Watch
                        </button>

                        {isOwnerView ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              title="Edit title, subject or visibility"
                              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:border-purple-300 hover:text-[#6D28D9] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onToggleVisibility(rec)}
                              title={rec.isPublic ? 'Set Private' : 'Make Public'}
                              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:border-emerald-300 hover:text-emerald-700 cursor-pointer"
                            >
                              {rec.isPublic ? <Globe className="h-3.5 w-3.5 text-emerald-600" /> : <Lock className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Archive "${rec.title}" and permanently free ${formatBytes(rec.sizeBytes)} of Cloud Storage?`,
                                  )
                                ) {
                                  void onArchiveRecording(rec);
                                }
                              }}
                              title="Archive & Free Storage"
                              className="rounded-xl border border-slate-200 p-2 text-rose-500 hover:border-rose-200 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <a
                              href={rec.streamUrl}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Download video"
                              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:border-emerald-300 hover:text-emerald-700"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                onShare(
                                  'Recorded MCQ Class',
                                  rec.sessionId ? `/mcq-studio?session=${encodeURIComponent(rec.sessionId)}` : rec.streamUrl,
                                  `Watch "${rec.title}" by ${rec.teacherName} on MCQCast:`,
                                )
                              }
                              title="Share class"
                              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:border-purple-300 hover:text-[#6D28D9] cursor-pointer"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-black uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Recording</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Duration &amp; Size</th>
                    <th className="px-4 py-3">Visibility</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecordings.map((rec) => {
                    const isOwnerView = subTab === 'my' && isSignedIn;
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-black text-[#0B1942]">{rec.title}</p>
                          <p className="text-[11px] text-slate-500">
                            {rec.teacherName} · {formatDateShort(rec.createdAt)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#5B21B6]">
                            {rec.subject}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[11px] font-semibold text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-slate-400" />
                            {rec.durationSeconds > 0 ? formatDuration(rec.durationSeconds) : 'Video'}
                          </span>
                          <span className="ml-2 text-slate-400">· {formatBytes(rec.sizeBytes)}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                              rec.isPublic ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {rec.isPublic ? 'Public' : 'Private'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setActiveReplayVideo(rec)}
                              className="rounded-lg bg-[#0B1942] px-2.5 py-1.5 text-[11px] font-extrabold text-white cursor-pointer"
                            >
                              Play
                            </button>
                            {isOwnerView && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(rec)}
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:text-[#6D28D9] cursor-pointer"
                                  title="Edit"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Archive "${rec.title}" and free ${formatBytes(rec.sizeBytes)}?`,
                                      )
                                    ) {
                                      void onArchiveRecording(rec);
                                    }
                                  }}
                                  className="rounded-lg border border-slate-200 p-1.5 text-rose-500 hover:bg-rose-50 cursor-pointer"
                                  title="Archive"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ==================== 8. EDIT RECORDING METADATA MODAL ==================== */}
      {editingRec && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Recording Details"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          onClick={() => !savingEdit && setEditingRec(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-sm font-black text-[#0B1942]">Edit Recording Details</h2>
              <button
                type="button"
                onClick={() => setEditingRec(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="space-y-3.5 p-6">
              <div>
                <label className="text-[11px] font-bold text-slate-600">Title</label>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Subject</label>
                <input
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Channel Visibility</label>
                <button
                  type="button"
                  onClick={() => setEditPublic((v) => !v)}
                  className={`mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold cursor-pointer ${
                    editPublic
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-slate-100 text-slate-600'
                  }`}
                >
                  {editPublic ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  {editPublic ? 'Public on Channel Page' : 'Private (Owner Only)'}
                </button>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRec(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => void handleSaveEdit()}
                  className="rounded-xl bg-[#6D28D9] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

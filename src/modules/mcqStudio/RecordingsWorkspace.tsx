import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  BarChart3,
  Bookmark,
  BookmarkPlus,
  Check,
  Clock,
  Cloud,
  Copy,
  Download,
  Edit3,
  Film,
  FolderPlus,
  Globe,
  HardDrive,
  Layers,
  LayoutGrid,
  Link2,
  List,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Monitor,
  MoreVertical,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  RotateCcw,
  RotateCw,
  Search,
  Share2,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  MCQ_STORAGE_PACKS,
  type McqRecordingBatchOption,
  type McqRecordingItem,
  type McqRecordingStorageState,
  type McqStorageOrder,
  type McqStoragePack,
  type McqTeacherAccount,
  type McqWallet,
} from './types';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { buildUpiUri } from '../../utils/subscription';
import {
  CloudLockedIllustration,
  FirstVisitStudioIllustration,
  RecordingThumbPlaceholder,
} from './recordings/RecordingsIllustrations';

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
}

const QUALITY_PRESETS: readonly QualityPreset[] = [
  { id: 'saver-350k', label: 'Data Saver', hint: '350 kbps · ~160 MB/hr', videoBps: 350_000, audioBps: 48_000 },
  { id: 'hd-650k', label: 'Standard HD', hint: '650 kbps · ~290 MB/hr', videoBps: 650_000, audioBps: 64_000 },
  { id: 'crisp-1200k', label: 'Crisp 1080p', hint: '1.2 Mbps · ~540 MB/hr', videoBps: 1_200_000, audioBps: 96_000 },
];

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2] as const;
const MAX_VIDEO_BYTES = 180 * 1024 * 1024;
const WATCH_PROGRESS_KEY = 'eltnoy_mcq_rec_progress_v1';
const BOOKMARKS_KEY = 'eltnoy_mcq_rec_bookmarks_v1';

interface WatchProgressEntry {
  positionSec: number;
  durationSec: number;
  updatedAt: number;
}

interface RecordingBookmark {
  id: string;
  timeSec: number;
  label: string;
}

interface RecordingAnalyticsData {
  recordingId: string;
  source: string;
  externalMetricsNote: string | null;
  uniqueViewers: number;
  totalWatchSeconds: number;
  completedViewers: number;
  avgWatchSeconds: number;
  avgCompletionPercent: number;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

function formatDateShort(isoStr: string): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatInrFromPaise(paise: number): string {
  return `₹${Math.round((paise || 0) / 100).toLocaleString('en-IN')}`;
}

function pickBestMimeType(): { mimeType: string; codecTag: string } {
  if (typeof MediaRecorder === 'undefined') return { mimeType: 'video/webm', codecTag: 'webm' };
  const candidates = [
    { mimeType: 'video/webm;codecs=vp9,opus', codecTag: 'VP9 + Opus' },
    { mimeType: 'video/webm;codecs=vp8,opus', codecTag: 'VP8 + Opus' },
    { mimeType: 'video/webm', codecTag: 'WebM' },
    { mimeType: 'video/mp4', codecTag: 'MP4' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported?.(c.mimeType)) return c;
  }
  return { mimeType: 'video/webm', codecTag: 'WebM' };
}

function probeVideoDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    let settled = false;
    const done = (secs: number) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(secs) && secs > 0 ? Math.round(secs) : 0);
    };
    const timer = window.setTimeout(() => done(0), 4000);
    v.onloadedmetadata = () => {
      window.clearTimeout(timer);
      done(v.duration);
    };
    v.onerror = () => {
      window.clearTimeout(timer);
      done(0);
    };
    v.src = url;
  });
}

function loadWatchProgressMap(): Record<string, WatchProgressEntry> {
  try {
    const raw = window.localStorage.getItem(WATCH_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, WatchProgressEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveWatchProgressMap(map: Record<string, WatchProgressEntry>): void {
  try {
    const entries = Object.entries(map).sort((a, b) => (b[1]?.updatedAt ?? 0) - (a[1]?.updatedAt ?? 0)).slice(0, 120);
    window.localStorage.setItem(WATCH_PROGRESS_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota errors
  }
}

function loadBookmarksMap(): Record<string, RecordingBookmark[]> {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, RecordingBookmark[]>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveBookmarksMap(map: Record<string, RecordingBookmark[]>): void {
  try {
    window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function getStatusBadge(rec: McqRecordingItem): { label: string; className: string } {
  if (rec.deletedAt) return { label: 'In Trash', className: 'bg-rose-50 text-rose-700 border-rose-200' };
  if (rec.mediaState === 'processing' || rec.mediaState === 'uploading') {
    return { label: 'Processing', className: 'bg-amber-50 text-amber-700 border-amber-200' };
  }
  if (rec.mediaState === 'failed') {
    return { label: 'Failed', className: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  const vis = rec.visibility ?? (rec.isPublic ? 'public' : 'private');
  if (vis === 'public' && rec.publicationState !== 'draft') {
    return { label: 'Published', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (vis === 'batches' && rec.publicationState !== 'draft') {
    return { label: 'Published to batch', className: 'bg-[#F3EEFF] text-[#6D28D9] border-purple-200' };
  }
  return { label: 'Private', className: 'bg-slate-100 text-slate-600 border-slate-200' };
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
  onNotify: (kind: 'ok' | 'err', msg: string) => void;
}

export const RecordingsWorkspace: React.FC<RecordingsWorkspaceProps> = ({
  isSignedIn,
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
  const [subTab, setSubTab] = useState<'my' | 'public' | 'trash'>('my');
  const [searchQuery, setSearchQuery] = useState('');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title' | 'longest' | 'smallest'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  // Enhanced server-backed metadata (batches, storage state, trash)
  const [storageState, setStorageState] = useState<McqRecordingStorageState | null>(null);
  const [enhancedMyRecordings, setEnhancedMyRecordings] = useState<McqRecordingItem[] | null>(null);
  const [trashRecordings, setTrashRecordings] = useState<McqRecordingItem[]>([]);
  const [batches, setBatches] = useState<McqRecordingBatchOption[]>([]);

  // Modals
  const [showRecorderModal, setShowRecorderModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadModalTab, setUploadModalTab] = useState<'file' | 'youtube'>('file');
  const [showPlansModal, setShowPlansModal] = useState(false);
  const [editingRec, setEditingRec] = useState<McqRecordingItem | null>(null);
  const [batchModalRec, setBatchModalRec] = useState<McqRecordingItem | null>(null);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [analyticsModalRec, setAnalyticsModalRec] = useState<McqRecordingItem | null>(null);
  const [analyticsData, setAnalyticsData] = useState<RecordingAnalyticsData | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  // YouTube Link form state
  const [ytTitle, setYtTitle] = useState('');
  const [ytSubject, setYtSubject] = useState('General');
  const [ytUrl, setYtUrl] = useState('');
  const [ytSubmitting, setYtSubmitting] = useState(false);

  // Edit details state
  const [editTitle, setEditTitle] = useState('');
  const [editSubject, setEditSubject] = useState('General');
  const [editCourse, setEditCourse] = useState('');
  const [editChapter, setEditChapter] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editVisibility, setEditVisibility] = useState<'private' | 'batches' | 'public'>('private');
  const [editSaving, setEditSaving] = useState(false);

  // Recording Engine State
  const [recQualityId, setRecQualityId] = useState<string>('saver-350k');
  const [recMicEnabled, setRecMicEnabled] = useState(true);
  const [recSystemAudioEnabled, setRecSystemAudioEnabled] = useState(true);
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recElapsedSec, setRecElapsedSec] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [recorderError, setRecorderError] = useState<string | null>(null);
  const [stagedTitle, setStagedTitle] = useState('Recorded MCQ Class');
  const [stagedSubject, setStagedSubject] = useState('General');
  const [stagedPublic, setStagedPublic] = useState(false);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ active: boolean; pct: number; loaded: number; total: number; error: string | null }>({
    active: false,
    pct: 0,
    loaded: 0,
    total: 0,
    error: null,
  });

  // Player state
  const playerVideoRef = useRef<HTMLVideoElement | null>(null);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [watchProgressMap, setWatchProgressMap] = useState<Record<string, WatchProgressEntry>>(() => loadWatchProgressMap());
  const [bookmarksMap, setBookmarksMap] = useState<Record<string, RecordingBookmark[]>>(() => loadBookmarksMap());
  const [newBookmarkLabel, setNewBookmarkLabel] = useState('');
  const [playerError, setPlayerError] = useState<string | null>(null);
  const lastProgressSyncRef = useRef<number>(0);

  // Media refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vuRafRef = useRef<number | null>(null);
  const recStartRef = useRef<number>(0);
  const recAccumulatedMsRef = useRef<number>(0);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  const selectedPreset = useMemo(
    () => QUALITY_PRESETS.find((p) => p.id === recQualityId) ?? QUALITY_PRESETS[0],
    [recQualityId],
  );

  // Load enhanced library + storage telemetry when signed in
  const loadEnhancedLibrary = useCallback(async () => {
    if (!isSignedIn) {
      setStorageState(null);
      setEnhancedMyRecordings(null);
      setBatches([]);
      setTrashRecordings([]);
      return;
    }
    try {
      const [storageRes, libRes, trashRes] = await Promise.all([
        fetch('/api/mcq-studio/recordings/storage', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
        fetch('/api/mcq-studio/recordings/library?limit=60', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
        fetch('/api/mcq-studio/recordings/library?trash=true&limit=60', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
      ]);
      if (storageRes) setStorageState(storageRes as McqRecordingStorageState);
      if (libRes) {
        if (Array.isArray(libRes.recordings)) setEnhancedMyRecordings(libRes.recordings as McqRecordingItem[]);
        if (Array.isArray(libRes.batches)) setBatches(libRes.batches as McqRecordingBatchOption[]);
      }
      if (trashRes && Array.isArray(trashRes.recordings)) {
        setTrashRecordings(trashRes.recordings as McqRecordingItem[]);
      }
    } catch {
      // Fallback gracefully to props passed by McqStudioPage
    }
  }, [isSignedIn]);

  useEffect(() => {
    void loadEnhancedLibrary();
  }, [loadEnhancedLibrary, myRecordings.length]);

  useEffect(() => {
    if (!lastRecordedBlob?.blob) {
      setStagedPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(lastRecordedBlob.blob);
    setStagedPreviewUrl(url);
    setStagedTitle(lastRecordedBlob.title || 'Recorded MCQ Class');
    setStagedSubject(lastRecordedBlob.subject || 'General');
    return () => URL.revokeObjectURL(url);
  }, [lastRecordedBlob]);

  // Close overflow menu on outside click
  useEffect(() => {
    if (!openMenuId) return;
    const onDocClick = () => setOpenMenuId(null);
    window.addEventListener('click', onDocClick);
    return () => window.removeEventListener('click', onDocClick);
  }, [openMenuId]);

  // Recorder elapsed clock
  useEffect(() => {
    if (recState !== 'recording') return;
    const id = window.setInterval(() => {
      const elapsedMs = recAccumulatedMsRef.current + (Date.now() - recStartRef.current);
      setRecElapsedSec(Math.floor(elapsedMs / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [recState]);

  const cleanupMediaTracks = useCallback(() => {
    if (vuRafRef.current) {
      cancelAnimationFrame(vuRafRef.current);
      vuRafRef.current = null;
    }
    displayStreamRef.current?.getTracks().forEach((t) => t.stop());
    displayStreamRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => undefined);
    }
    audioCtxRef.current = null;
    setMicLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      cleanupMediaTracks();
      xhrRef.current?.abort();
    };
  }, [cleanupMediaTracks]);

  const quotaBytes = storageState?.quotaBytes ?? wallet?.storageQuotaBytes ?? 0;
  const usedBytes = storageState?.usedBytes ?? wallet?.storageUsedBytes ?? 0;
  const reservedBytes = storageState?.reservedBytes ?? wallet?.storageReservedBytes ?? 0;
  const hasCloudPlan = quotaBytes > 0;
  const usedPct = quotaBytes > 0 ? Math.min(100, Math.round(((usedBytes + reservedBytes) / quotaBytes) * 100)) : 0;

  const myListSource = enhancedMyRecordings ?? myRecordings;
  const showFirstVisitLayout = !hasCloudPlan && myListSource.length === 0 && subTab === 'my' && !lastRecordedBlob;

  const activeList = useMemo(() => {
    if (subTab === 'public') return publicRecordings;
    if (subTab === 'trash') return trashRecordings;
    return myListSource;
  }, [subTab, publicRecordings, trashRecordings, myListSource]);

  const filteredRecordings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeList.filter((r) => {
      if (batchFilter !== 'ALL') {
        const ids = r.batchIds ?? [];
        if (batchFilter === 'UNFILED' && ids.length > 0) return false;
        if (batchFilter !== 'UNFILED' && !ids.includes(batchFilter)) return false;
      }
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.subject ?? '').toLowerCase().includes(q) ||
        (r.teacherName ?? '').toLowerCase().includes(q) ||
        (r.courseName ?? '').toLowerCase().includes(q) ||
        (r.chapterName ?? '').toLowerCase().includes(q) ||
        (r.batchTitles ?? []).some((bt) => bt.toLowerCase().includes(q))
      );
    });
    const sorted = [...list];
    if (sortBy === 'newest') sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    else if (sortBy === 'oldest') sorted.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    else if (sortBy === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortBy === 'longest') sorted.sort((a, b) => (b.durationSeconds ?? 0) - (a.durationSeconds ?? 0));
    else if (sortBy === 'smallest') sorted.sort((a, b) => (a.sizeBytes ?? 0) - (b.sizeBytes ?? 0));
    return sorted;
  }, [activeList, batchFilter, searchQuery, sortBy]);

  // ---- Screen Recording Logic ----
  const startScreenRecording = async () => {
    setRecorderError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setRecorderError('Screen recording is not supported in this browser. Use Upload video as a fallback.');
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 24, max: 30 } },
        audio: recSystemAudioEnabled,
      });
      displayStreamRef.current = displayStream;

      let micStream: MediaStream | null = null;
      if (recMicEnabled && navigator.mediaDevices.getUserMedia) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          micStreamRef.current = micStream;
        } catch {
          onNotify('err', 'Microphone denied. Recording screen audio only.');
        }
      }

      const audioTracks: MediaStreamTrack[] = [];
      const hasDisplayAudio = displayStream.getAudioTracks().length > 0;
      const hasMicAudio = Boolean(micStream && micStream.getAudioTracks().length > 0);
      if (hasDisplayAudio || hasMicAudio) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const dest = ctx.createMediaStreamDestination();
        if (hasDisplayAudio) ctx.createMediaStreamSource(displayStream).connect(dest);
        if (micStream && hasMicAudio) {
          const micSource = ctx.createMediaStreamSource(micStream);
          micSource.connect(dest);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          micSource.connect(analyser);
          const buf = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') return;
            analyser.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i += 1) {
              const norm = (buf[i] - 128) / 128;
              sum += norm * norm;
            }
            setMicLevel(Math.min(100, Math.round(Math.sqrt(sum / buf.length) * 320)));
            vuRafRef.current = requestAnimationFrame(tick);
          };
          vuRafRef.current = requestAnimationFrame(tick);
        }
        audioTracks.push(...dest.stream.getAudioTracks());
      }

      const combinedStream = new MediaStream([...displayStream.getVideoTracks(), ...audioTracks]);
      const { mimeType } = pickBestMimeType();
      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: selectedPreset.videoBps,
        audioBitsPerSecond: selectedPreset.audioBps,
      });
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const totalMs = recAccumulatedMsRef.current + (recState === 'recording' ? Date.now() - recStartRef.current : 0);
        const durationSec = Math.max(1, Math.round(totalMs / 1000));
        const blob = new Blob(chunksRef.current, { type: (recorder.mimeType || mimeType || 'video/webm').split(';')[0] });
        cleanupMediaTracks();
        setRecState('idle');
        if (blob.size <= 0) {
          onNotify('err', 'Recording was empty and could not be saved.');
          return;
        }
        setLastRecordedBlob({
          blob,
          durationSec,
          preset: selectedPreset.id,
          mimeType: blob.type || 'video/webm',
          title: stagedTitle.trim() || `Class Recording ${new Date().toLocaleDateString('en-IN')}`,
          subject: stagedSubject.trim() || 'General',
          sessionId: null,
        });
        setShowRecorderModal(false);
        onNotify('ok', `Saved locally (${formatBytes(blob.size)} · ${formatDuration(durationSec)}). Preview or download anytime.`);
      };

      // Handle browser "Stop sharing" button cleanly
      displayStream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      });

      mediaRecorderRef.current = recorder;
      recAccumulatedMsRef.current = 0;
      recStartRef.current = Date.now();
      setRecElapsedSec(0);
      recorder.start(1000);
      setRecState('recording');
    } catch (err) {
      cleanupMediaTracks();
      setRecState('idle');
      const msg = err instanceof Error ? err.message : 'Screen capture permission denied.';
      setRecorderError(msg);
      onNotify('err', msg);
    }
  };

  const pauseOrResumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      recAccumulatedMsRef.current += Date.now() - recStartRef.current;
      setRecState('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      recStartRef.current = Date.now();
      setRecState('recording');
    }
  };

  const stopScreenRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    if (rec.state === 'recording') recAccumulatedMsRef.current += Date.now() - recStartRef.current;
    rec.stop();
  };

  const discardRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.onstop = () => {
        cleanupMediaTracks();
        setRecState('idle');
        chunksRef.current = [];
      };
      rec.stop();
    } else {
      cleanupMediaTracks();
      setRecState('idle');
    }
    setRecElapsedSec(0);
    setShowRecorderModal(false);
  };

  // ---- File Staging & Upload ----
  const stageLocalVideoFile = async (file: File) => {
    if (!file.type.startsWith('video/')) {
      onNotify('err', 'Please select an MP4 or WebM video file.');
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      onNotify('err', `File is ${formatBytes(file.size)}. Maximum single video size is 180 MB.`);
      return;
    }
    const durationSec = await probeVideoDuration(file);
    const cleanName = file.name.replace(/\.(mp4|webm|mov|mkv)$/i, '').replace(/[_-]+/g, ' ').trim();
    setLastRecordedBlob({
      blob: file,
      durationSec,
      preset: 'upload-direct',
      mimeType: file.type === 'video/mp4' ? 'video/mp4' : 'video/webm',
      title: cleanName || 'Uploaded MCQ Class',
      subject: stagedSubject || 'General',
      sessionId: null,
    });
    setShowUploadModal(false);
    onNotify('ok', hasCloudPlan ? 'Video staged. Review details and click Upload to Cloud.' : 'Video loaded for local preview & download.');
  };

  const handleUploadStagedToCloud = () => {
    if (!lastRecordedBlob) return;
    if (!isSignedIn) {
      onRequireLogin();
      return;
    }
    if (!hasCloudPlan) {
      setShowPlansModal(true);
      return;
    }
    if (lastRecordedBlob.blob.size > MAX_VIDEO_BYTES) {
      onNotify('err', 'Video exceeds the 180 MB single-file limit.');
      return;
    }
    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open('POST', '/api/mcq-studio/recordings');
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', lastRecordedBlob.mimeType === 'video/mp4' ? 'video/mp4' : 'video/webm');
    xhr.setRequestHeader('X-Recording-Title', encodeURIComponent(stagedTitle.trim() || 'Recorded MCQ Class'));
    xhr.setRequestHeader('X-Recording-Subject', encodeURIComponent(stagedSubject.trim() || 'General'));
    xhr.setRequestHeader('X-Recording-Session-Id', lastRecordedBlob.sessionId ?? '');
    xhr.setRequestHeader('X-Recording-Duration', String(lastRecordedBlob.durationSec));
    xhr.setRequestHeader('X-Recording-Original-Bytes', String(lastRecordedBlob.blob.size));
    xhr.setRequestHeader('X-Recording-Preset', lastRecordedBlob.preset);
    xhr.setRequestHeader('X-Recording-Public', stagedPublic ? 'true' : 'false');

    setUploadProgress({ active: true, pct: 0, loaded: 0, total: lastRecordedBlob.blob.size, error: null });

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setUploadProgress({ active: true, pct: Math.round((ev.loaded / ev.total) * 100), loaded: ev.loaded, total: ev.total, error: null });
      }
    };
    xhr.onload = async () => {
      xhrRef.current = null;
      let json: { error?: string; message?: string } = {};
      try {
        json = JSON.parse(xhr.responseText || '{}');
      } catch {
        // ignore
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        setUploadProgress({ active: false, pct: 100, loaded: 0, total: 0, error: null });
        setLastRecordedBlob(null);
        onNotify('ok', json.message || 'Recording uploaded to Cloud Storage.');
        await Promise.all([onRefreshAfterUpload(), loadEnhancedLibrary()]);
      } else {
        const msg = json.error || json.message || `Upload failed (HTTP ${xhr.status}). Your local copy is still safe.`;
        setUploadProgress({ active: false, pct: 0, loaded: 0, total: 0, error: msg });
        onNotify('err', msg);
      }
    };
    xhr.onerror = () => {
      xhrRef.current = null;
      const msg = 'Network error during upload. Your local copy is still safe.';
      setUploadProgress({ active: false, pct: 0, loaded: 0, total: 0, error: msg });
      onNotify('err', msg);
    };
    xhr.onabort = () => {
      xhrRef.current = null;
      setUploadProgress({ active: false, pct: 0, loaded: 0, total: 0, error: null });
    };
    xhr.send(lastRecordedBlob.blob);
  };

  const handleDownloadLocalStaged = () => {
    if (!lastRecordedBlob || !stagedPreviewUrl) return;
    const ext = lastRecordedBlob.mimeType === 'video/mp4' ? 'mp4' : 'webm';
    const safeTitle = (stagedTitle.trim() || 'mcqcast-recording').replace(/[^a-zA-Z0-9._-]+/g, '_');
    const a = document.createElement('a');
    a.href = stagedPreviewUrl;
    a.download = `${safeTitle}.${ext}`;
    a.click();
  };

  // ---- YouTube Link Submit ----
  const handleCreateYouTubeLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireLogin();
      return;
    }
    setYtSubmitting(true);
    try {
      const res = await fetch('/api/mcq-studio/recordings/links', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: ytTitle.trim(),
          subject: ytSubject.trim() || 'General',
          youtubeUrl: ytUrl.trim(),
          visibility: 'private',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) throw new Error(data.error || data.message || 'Could not link YouTube lesson.');
      setYtTitle('');
      setYtUrl('');
      setShowUploadModal(false);
      onNotify('ok', data.message || 'YouTube lesson linked (0 B cloud storage used).');
      await Promise.all([onRefreshAfterUpload(), loadEnhancedLibrary()]);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to link YouTube URL.');
    } finally {
      setYtSubmitting(false);
    }
  };

  // ---- Actions (Edit, Batches, Trash/Restore, Analytics) ----
  const openEditModal = (rec: McqRecordingItem) => {
    setEditingRec(rec);
    setEditTitle(rec.title);
    setEditSubject(rec.subject || 'General');
    setEditCourse(rec.courseName || '');
    setEditChapter(rec.chapterName || '');
    setEditDescription(rec.description || '');
    setEditVisibility(rec.visibility ?? (rec.isPublic ? 'public' : 'private'));
    setOpenMenuId(null);
  };

  const handleSaveDetails = async () => {
    if (!editingRec) return;
    setEditSaving(true);
    try {
      const res = await fetch(`/api/mcq-studio/recordings/${encodeURIComponent(editingRec.id)}/details`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: editingRec.version,
          title: editTitle.trim(),
          subject: editSubject.trim() || 'General',
          courseName: editCourse.trim(),
          chapterName: editChapter.trim(),
          description: editDescription.trim(),
          visibility: editVisibility,
        }),
      });
      if (res.ok) {
        setEditingRec(null);
        onNotify('ok', 'Recording details updated.');
        await Promise.all([onRefreshAfterUpload(), loadEnhancedLibrary()]);
        return;
      }
      // Fallback to legacy PATCH endpoint if migration isn't applied on DB yet
      const ok = await onUpdateRecording(editingRec.id, {
        title: editTitle.trim(),
        subject: editSubject.trim() || 'General',
        isPublic: editVisibility === 'public',
      });
      if (ok) {
        setEditingRec(null);
        await loadEnhancedLibrary();
      }
    } finally {
      setEditSaving(false);
    }
  };

  const openBatchModal = (rec: McqRecordingItem) => {
    setBatchModalRec(rec);
    setSelectedBatchIds(rec.batchIds ?? []);
    setOpenMenuId(null);
  };

  const handleSaveBatches = async () => {
    if (!batchModalRec) return;
    try {
      const res = await fetch(`/api/mcq-studio/recordings/${encodeURIComponent(batchModalRec.id)}/batches`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batchIds: selectedBatchIds }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not update batch assignments.');
      setBatchModalRec(null);
      onNotify('ok', 'Batch assignments updated.');
      await loadEnhancedLibrary();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Batch assignment failed.');
    }
  };

  const handleMoveToTrash = async (rec: McqRecordingItem) => {
    setOpenMenuId(null);
    if (!window.confirm(`Move "${rec.title}" to Trash? You can restore it within 30 days.`)) return;
    try {
      const res = await fetch(`/api/mcq-studio/recordings/${encodeURIComponent(rec.id)}/trash`, {
        method: 'POST',
        credentials: 'include',
      });
      if (res.ok) {
        onNotify('ok', `Moved "${rec.title}" to Trash.`);
        await Promise.all([onRefreshAfterUpload(), loadEnhancedLibrary()]);
        return;
      }
    } catch {
      // fall through
    }
    await onArchiveRecording(rec);
    await loadEnhancedLibrary();
  };

  const handleRestore = async (rec: McqRecordingItem) => {
    setOpenMenuId(null);
    try {
      const res = await fetch(`/api/mcq-studio/recordings/${encodeURIComponent(rec.id)}/restore`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not restore recording.');
      onNotify('ok', data.message || 'Recording restored as Private.');
      await Promise.all([onRefreshAfterUpload(), loadEnhancedLibrary()]);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Restore failed.');
    }
  };

  const openAnalytics = async (rec: McqRecordingItem) => {
    setOpenMenuId(null);
    setAnalyticsModalRec(rec);
    setAnalyticsLoading(true);
    setAnalyticsData(null);
    try {
      const res = await fetch(`/api/mcq-studio/recordings/${encodeURIComponent(rec.id)}/analytics`, { credentials: 'include' });
      if (res.ok) {
        setAnalyticsData((await res.json()) as RecordingAnalyticsData);
      }
    } finally {
      setAnalyticsLoading(false);
    }
  };

  // ---- Player progress sync ----
  const handlePlayerTimeUpdate = () => {
    const v = playerVideoRef.current;
    if (!v || !activeReplayVideo) return;
    const pos = Math.floor(v.currentTime || 0);
    const dur = Math.floor(v.duration || activeReplayVideo.durationSeconds || 0);
    const next = { ...watchProgressMap, [activeReplayVideo.id]: { positionSec: pos, durationSec: dur, updatedAt: Date.now() } };
    setWatchProgressMap(next);
    saveWatchProgressMap(next);

    const now = Date.now();
    if (isSignedIn && now - lastProgressSyncRef.current >= 15_000) {
      lastProgressSyncRef.current = now;
      void fetch(`/api/mcq-studio/recordings/${encodeURIComponent(activeReplayVideo.id)}/progress`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ positionSeconds: pos, watchedDeltaSeconds: 15, durationSeconds: dur }),
      }).catch(() => undefined);
    }
  };

  const activeStoragePack = MCQ_STORAGE_PACKS.find((p) => p.code === selectedStoragePack) ?? MCQ_STORAGE_PACKS[0];
  const upiUri = testUpiId
    ? buildUpiUri({
        upiId: testUpiId,
        payeeName: testUpiPayeeName || 'ELTNOY Technology',
        amountPaise: activeStoragePack.amountInr * 100,
        note: `${activeStoragePack.code} Cloud Storage`,
      })
    : '';
  const qrSvg = upiUri ? generateQrSvgMarkup(upiUri, 150) : '';

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 bg-[#F6F8FC] pb-12 text-[#111B3C]">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-extrabold tracking-tight text-[#111B3C]">Recordings</h1>

        <div className="flex flex-wrap items-center gap-2.5">
          {showFirstVisitLayout ? (
            <button
              type="button"
              onClick={() => setShowPlansModal(true)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border border-[#6D28D9]/40 bg-white px-4 py-2 text-[13px] font-bold text-[#6D28D9] shadow-2xs transition hover:bg-[#F3EEFF] cursor-pointer"
            >
              <Cloud className="h-4 w-4" />
              View cloud plans
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setShowRecorderModal(true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border border-[#CBD5E1] bg-white px-4 py-2 text-[13px] font-bold text-[#111B3C] shadow-2xs transition hover:bg-slate-50 cursor-pointer"
              >
                <Monitor className="h-4 w-4 text-slate-600" />
                Record screen
              </button>
              <button
                type="button"
                onClick={() => {
                  setUploadModalTab('file');
                  setShowUploadModal(true);
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] bg-[#6D28D9] px-4 py-2 text-[13px] font-bold text-white shadow-sm transition hover:bg-[#5B21B6] cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                Upload video
              </button>
            </>
          )}
        </div>
      </div>

      {/* Slim Cloud Storage Strip (Populated / Cloud-active mode) */}
      {!showFirstVisitLayout && hasCloudPlan && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-[#E2E8F0] bg-white px-5 py-3.5 shadow-2xs">
          <div className="flex flex-1 flex-wrap items-center gap-4 min-w-[240px]">
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="grid h-9 w-9 place-items-center rounded-[10px] bg-[#F3EEFF] text-[#6D28D9]">
                <Cloud className="h-4.5 w-4.5" />
              </div>
              <span className="text-[14px] font-bold text-[#111B3C]">Cloud storage</span>
            </div>

            <div className="flex flex-1 items-center gap-3 min-w-[160px]">
              <div
                className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#EDE9FE]"
                role="progressbar"
                aria-valuenow={usedPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Cloud storage usage"
              >
                <div className="h-full rounded-full bg-[#6D28D9] transition-all" style={{ width: `${usedPct}%` }} />
              </div>
              <span className="text-[13px] font-bold text-[#475569] tabular-nums">{usedPct}%</span>
            </div>
          </div>

          <div className="flex items-center gap-5 border-l border-[#E2E8F0] pl-5 text-[13px] max-sm:border-l-0 max-sm:pl-0">
            <span className="text-[#475569] font-medium">
              {formatBytes(usedBytes)} of {formatBytes(quotaBytes)} used
              {reservedBytes > 0 ? ` (${formatBytes(reservedBytes)} reserved)` : ''}
            </span>
            <button
              type="button"
              onClick={() => setShowPlansModal(true)}
              className="inline-flex items-center gap-1 font-bold text-[#6D28D9] hover:text-[#5B21B6] cursor-pointer whitespace-nowrap"
            >
              Manage plan
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Staged Local Recording Review Banner */}
      {lastRecordedBlob && stagedPreviewUrl && (
        <div className="rounded-[14px] border border-purple-200 bg-white p-5 shadow-sm">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <video
                src={stagedPreviewUrl}
                controls
                className="aspect-video w-full rounded-[10px] bg-slate-950 object-contain"
              />
            </div>
            <div className="flex flex-col justify-between gap-4 lg:col-span-7">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3EEFF] px-3 py-1 text-[11px] font-bold text-[#6D28D9]">
                    <HardDrive className="h-3 w-3" />
                    Saved on this device · {formatBytes(lastRecordedBlob.blob.size)} · {formatDuration(lastRecordedBlob.durationSec)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLastRecordedBlob(null)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                    aria-label="Dismiss staged recording"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[11px] font-bold text-[#475569]">Title</span>
                    <input
                      value={stagedTitle}
                      onChange={(e) => setStagedTitle(e.target.value)}
                      className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-bold text-[#475569]">Subject</span>
                    <input
                      value={stagedSubject}
                      onChange={(e) => setStagedSubject(e.target.value)}
                      className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none"
                    />
                  </label>
                </div>

                {hasCloudPlan && (
                  <label className="inline-flex items-center gap-2 text-[12px] font-medium text-[#475569] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={stagedPublic}
                      onChange={(e) => setStagedPublic(e.target.checked)}
                      className="rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9]"
                    />
                    Publish publicly (unchecked keeps it Private by default)
                  </label>
                )}

                {uploadProgress.active && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-bold text-[#6D28D9]">
                      <span>Uploading to Cloud Storage… {uploadProgress.pct}%</span>
                      <span>{formatBytes(uploadProgress.loaded)} / {formatBytes(uploadProgress.total)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#EDE9FE]">
                      <div className="h-full rounded-full bg-[#6D28D9] transition-all" style={{ width: `${uploadProgress.pct}%` }} />
                    </div>
                  </div>
                )}

                {uploadProgress.error && (
                  <p className="flex items-center gap-1.5 rounded-[10px] bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {uploadProgress.error}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadLocalStaged}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border border-[#E2E8F0] bg-white px-4 py-2 text-[13px] font-bold text-[#111B3C] hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Download locally
                </button>
                {uploadProgress.active ? (
                  <button
                    type="button"
                    onClick={() => xhrRef.current?.abort()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border border-rose-200 bg-rose-50 px-4 py-2 text-[13px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    Cancel upload
                  </button>
                ) : hasCloudPlan ? (
                  <button
                    type="button"
                    onClick={handleUploadStagedToCloud}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] bg-[#6D28D9] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#5B21B6] cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    Upload to Cloud
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowPlansModal(true)}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] bg-[#F3EEFF] px-4 py-2 text-[13px] font-bold text-[#6D28D9] hover:bg-purple-100 cursor-pointer"
                  >
                    <Cloud className="h-4 w-4" />
                    Explore storage plans
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FIRST VISIT / LOCAL MODE HERO PANEL (Matches Mockup 1) */}
      {showFirstVisitLayout && (
        <div className="relative overflow-hidden rounded-[18px] border border-[#DDD6FE]/70 bg-gradient-to-r from-[#EFEAFE] via-[#F3EEFF] to-[#E9E2FD] px-6 py-7 sm:px-9 sm:py-8">
          <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
            <div className="space-y-3.5 md:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-[12px] font-semibold text-[#5B21B6] shadow-2xs">
                <Monitor className="h-3.5 w-3.5" />
                On this device
              </span>
              <h2 className="text-[28px] font-extrabold leading-tight tracking-tight text-[#111B3C] sm:text-[32px]">
                Record your first class
              </h2>
              <p className="max-w-md text-[14px] leading-relaxed text-[#475569]">
                Capture your screen and voice, then save the video to this device.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowRecorderModal(true)}
                  className="inline-flex min-h-[44px] items-center gap-2.5 rounded-[12px] bg-[#6D28D9] px-5 py-2.5 text-[14px] font-bold text-white shadow-sm transition hover:bg-[#5B21B6] cursor-pointer"
                >
                  <Video className="h-4.5 w-4.5" />
                  Start screen recording
                </button>
              </div>
            </div>
            <div className="flex justify-center md:col-span-5 md:justify-end">
              <FirstVisitStudioIllustration className="h-auto w-full max-w-[300px]" />
            </div>
          </div>
        </div>
      )}

      {/* Tabs: My recordings | Public classes | Trash */}
      <div className="flex flex-wrap items-center gap-6 border-b border-[#E2E8F0]">
        <button
          type="button"
          onClick={() => {
            setSubTab('my');
            setBatchFilter('ALL');
          }}
          className={`inline-flex min-h-[42px] items-center gap-2 border-b-2 pb-2.5 text-[14px] font-bold transition cursor-pointer ${
            subTab === 'my'
              ? 'border-[#6D28D9] text-[#6D28D9]'
              : 'border-transparent text-[#475569] hover:text-[#111B3C]'
          }`}
        >
          <Video className="h-4 w-4" />
          My recordings
        </button>

        <button
          type="button"
          onClick={() => {
            setSubTab('public');
            setBatchFilter('ALL');
          }}
          className={`inline-flex min-h-[42px] items-center gap-2 border-b-2 pb-2.5 text-[14px] font-bold transition cursor-pointer ${
            subTab === 'public'
              ? 'border-[#6D28D9] text-[#6D28D9]'
              : 'border-transparent text-[#475569] hover:text-[#111B3C]'
          }`}
        >
          <Globe className="h-4 w-4" />
          Public classes
        </button>

        {trashRecordings.length > 0 && (
          <button
            type="button"
            onClick={() => setSubTab('trash')}
            className={`inline-flex min-h-[42px] items-center gap-2 border-b-2 pb-2.5 text-[14px] font-bold transition cursor-pointer ${
              subTab === 'trash'
                ? 'border-[#6D28D9] text-[#6D28D9]'
                : 'border-transparent text-[#475569] hover:text-[#111B3C]'
            }`}
          >
            <Trash2 className="h-4 w-4" />
            Trash ({trashRecordings.length})
          </button>
        )}
      </div>

      {/* FIRST VISIT: Compact Two-Column Upload + Cloud Locked Panel (Matches Mockup 1) */}
      {showFirstVisitLayout ? (
        <div className="grid grid-cols-1 overflow-hidden rounded-[16px] border border-[#E2E8F0] bg-white shadow-2xs md:grid-cols-2">
          <div className="space-y-4 p-6 sm:p-7">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-[12px] bg-[#F3EEFF] text-[#6D28D9]">
                <Upload className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-[16px] font-extrabold text-[#111B3C]">Upload a video</h3>
                <p className="text-[13px] text-[#64748B]">MP4 or WebM · Up to 180 MB (local preview only)</p>
              </div>
            </div>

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
              className={`flex flex-col items-center justify-center rounded-[14px] border-2 border-dashed px-6 py-8 text-center transition ${
                dragActive ? 'border-[#6D28D9] bg-[#F3EEFF]' : 'border-[#CBD5E1] bg-[#FAFBFD]'
              }`}
            >
              <FolderPlus className="h-8 w-8 text-[#7C3AED]" />
              <label className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-[10px] border border-[#DDD6FE] bg-white px-5 py-2 text-[13px] font-bold text-[#6D28D9] shadow-2xs transition hover:bg-[#F3EEFF]">
                Choose video
                <input
                  type="file"
                  accept="video/mp4,video/webm"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void stageLocalVideoFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <p className="mt-2.5 text-[12px] text-[#64748B]">or drop a file here</p>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center border-t border-[#E2E8F0] p-6 text-center sm:p-7 md:border-l md:border-t-0">
            <CloudLockedIllustration className="h-20 w-auto" />
            <h3 className="mt-3 text-[18px] font-extrabold text-[#111B3C]">Cloud storage is off</h3>
            <p className="mt-1.5 max-w-xs text-[13px] leading-relaxed text-[#64748B]">
              Choose a plan to save recordings online and share them with a batch.
            </p>
            <button
              type="button"
              onClick={() => setShowPlansModal(true)}
              className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-[#6D28D9] hover:text-[#5B21B6] cursor-pointer"
            >
              Explore storage plans
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        /* POPULATED LIBRARY VIEW (Matches Mockup 2) */
        <div className="space-y-5">
          {/* Search + Batch + Sort + View Toggle Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[220px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search recordings by title, subject or batch..."
                aria-label="Search recordings"
                className="min-h-[42px] w-full rounded-[12px] border border-[#E2E8F0] bg-white pl-10 pr-4 text-[13px] text-[#111B3C] placeholder:text-slate-400 focus:border-[#6D28D9] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {subTab === 'my' && (
                <div className="relative inline-flex items-center rounded-[12px] border border-[#E2E8F0] bg-white px-3 py-2">
                  <Layers className="mr-2 h-4 w-4 text-slate-500" />
                  <select
                    value={batchFilter}
                    onChange={(e) => setBatchFilter(e.target.value)}
                    aria-label="Filter by batch"
                    className="bg-transparent text-[13px] font-semibold text-[#111B3C] focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All batches</option>
                    <option value="UNFILED">Unfiled</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>{b.title}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="relative inline-flex items-center rounded-[12px] border border-[#E2E8F0] bg-white px-3 py-2">
                <ArrowUpDown className="mr-2 h-4 w-4 text-slate-500" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  aria-label="Sort recordings"
                  className="bg-transparent text-[13px] font-semibold text-[#111B3C] focus:outline-none cursor-pointer"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="title">Title: A–Z</option>
                  <option value="longest">Longest duration</option>
                  <option value="smallest">Smallest size</option>
                </select>
              </div>

              <div className="inline-flex rounded-[12px] border border-[#E2E8F0] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={`rounded-[8px] p-1.5 transition cursor-pointer ${
                    viewMode === 'grid' ? 'bg-[#F3EEFF] text-[#6D28D9]' : 'text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`rounded-[8px] p-1.5 transition cursor-pointer ${
                    viewMode === 'list' ? 'bg-[#F3EEFF] text-[#6D28D9]' : 'text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Empty state / Filtered zero results */}
          {filteredRecordings.length === 0 ? (
            <div className="rounded-[16px] border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
              <Film className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-[15px] font-bold text-[#111B3C]">
                {activeList.length === 0
                  ? subTab === 'public'
                    ? 'No public classes available yet'
                    : subTab === 'trash'
                      ? 'Trash is empty'
                      : 'No recordings in your library yet'
                  : 'No recordings match your current filters'}
              </p>
              <p className="mt-1 text-[13px] text-[#64748B]">
                {activeList.length === 0
                  ? subTab === 'my'
                    ? 'Record your screen or upload an MP4/WebM class video to get started.'
                    : ''
                  : 'Try clearing your search or selecting All batches.'}
              </p>
              {activeList.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setBatchFilter('ALL');
                  }}
                  className="mt-4 inline-flex items-center rounded-[10px] border border-[#E2E8F0] px-4 py-2 text-[13px] font-bold text-[#6D28D9] hover:bg-[#F3EEFF] cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            /* 3-col desktop, 2-col tablet, 1-col mobile grid */
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredRecordings.map((rec) => {
                const badge = getStatusBadge(rec);
                const metaSubtitle = [
                  rec.subject || 'General',
                  ...(rec.batchTitles && rec.batchTitles.length > 0 ? [rec.batchTitles[0]] : []),
                ].join(' • ');
                const isOwner = subTab !== 'public';

                return (
                  <article
                    key={rec.id}
                    className="group relative flex flex-col rounded-[14px] border border-[#E2E8F0] bg-white shadow-2xs transition hover:border-purple-200 hover:shadow-md"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPlayerError(null);
                        setActiveReplayVideo(rec);
                      }}
                      className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] rounded-t-[13px] cursor-pointer"
                    >
                      <RecordingThumbPlaceholder
                        title={rec.title}
                        subject={rec.subject || 'General'}
                        durationLabel={rec.durationSeconds > 0 ? formatDuration(rec.durationSeconds) : undefined}
                        thumbnailUrl={rec.thumbnailUrl}
                      />
                    </button>

                    <div className="flex flex-1 items-start justify-between gap-2 p-4">
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-[15px] font-bold text-[#111B3C]" title={rec.title}>
                          {rec.title}
                        </h3>
                        <p className="mt-1 truncate text-[12.5px] text-[#64748B]" title={metaSubtitle}>
                          {metaSubtitle}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${badge.className}`}>
                          {badge.label}
                        </span>

                        {isOwner && (
                          <div className="relative">
                            <button
                              type="button"
                              aria-label={`Actions for ${rec.title}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId((cur) => (cur === rec.id ? null : rec.id));
                              }}
                              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-[#111B3C] cursor-pointer"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>

                            {openMenuId === rec.id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 bottom-9 z-30 w-48 overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white py-1 shadow-lg text-[13px]"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setActiveReplayVideo(rec);
                                  }}
                                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[#111B3C] hover:bg-slate-50 cursor-pointer"
                                >
                                  <Play className="h-3.5 w-3.5 text-slate-500" /> Preview
                                </button>
                                {subTab !== 'trash' ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(rec)}
                                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[#111B3C] hover:bg-slate-50 cursor-pointer"
                                    >
                                      <Edit3 className="h-3.5 w-3.5 text-slate-500" /> Edit details
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openBatchModal(rec)}
                                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[#111B3C] hover:bg-slate-50 cursor-pointer"
                                    >
                                      <Layers className="h-3.5 w-3.5 text-slate-500" /> Assign batches
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        void onToggleVisibility(rec);
                                      }}
                                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[#111B3C] hover:bg-slate-50 cursor-pointer"
                                    >
                                      {rec.isPublic ? <Lock className="h-3.5 w-3.5 text-slate-500" /> : <Globe className="h-3.5 w-3.5 text-slate-500" />}
                                      {rec.isPublic ? 'Make Private' : 'Publish Public'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        onShare(rec.title, `/mcq-cast?recording=${encodeURIComponent(rec.id)}`, `Watch "${rec.title}" on ELTNOY MCQ Cast`);
                                      }}
                                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[#111B3C] hover:bg-slate-50 cursor-pointer"
                                    >
                                      <Share2 className="h-3.5 w-3.5 text-slate-500" /> Copy page link
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void openAnalytics(rec)}
                                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[#111B3C] hover:bg-slate-50 cursor-pointer"
                                    >
                                      <BarChart3 className="h-3.5 w-3.5 text-slate-500" /> Analytics
                                    </button>
                                    <div className="my-1 border-t border-slate-100" />
                                    <button
                                      type="button"
                                      onClick={() => void handleMoveToTrash(rec)}
                                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-rose-600 hover:bg-rose-50 cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" /> Move to Trash
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => void handleRestore(rec)}
                                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* List View */
            <div className="overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white shadow-2xs">
              <div className="divide-y divide-[#E2E8F0]">
                {filteredRecordings.map((rec) => {
                  const badge = getStatusBadge(rec);
                  return (
                    <div key={rec.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/70">
                      <button
                        type="button"
                        onClick={() => setActiveReplayVideo(rec)}
                        className="flex min-w-0 flex-1 items-center gap-3.5 text-left cursor-pointer"
                      >
                        <div className="grid h-11 w-18 shrink-0 place-items-center rounded-[8px] bg-[#111B3C] text-white">
                          <Play className="h-4 w-4 fill-white" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-bold text-[#111B3C]">{rec.title}</p>
                          <p className="mt-0.5 text-[12px] text-[#64748B]">
                            {rec.subject || 'General'}
                            {rec.batchTitles && rec.batchTitles.length > 0 ? ` • ${rec.batchTitles.join(', ')}` : ''}
                            {rec.durationSeconds > 0 ? ` • ${formatDuration(rec.durationSeconds)}` : ''}
                            {rec.createdAt ? ` • ${formatDateShort(rec.createdAt)}` : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${badge.className}`}>{badge.label}</span>
                        {subTab === 'my' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-[12px] font-bold text-[#475569] hover:bg-slate-100 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openBatchModal(rec)}
                              className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-[12px] font-bold text-[#6D28D9] hover:bg-[#F3EEFF] cursor-pointer"
                            >
                              Batches
                            </button>
                          </>
                        )}
                        {subTab === 'trash' && (
                          <button
                            type="button"
                            onClick={() => void handleRestore(rec)}
                            className="rounded-lg bg-emerald-50 px-3 py-1.5 text-[12px] font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---------------- MODAL: Screen Recorder ---------------- */}
      {showRecorderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-[18px] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className={`grid h-9 w-9 place-items-center rounded-[10px] ${recState === 'recording' ? 'bg-rose-50 text-rose-600' : 'bg-[#F3EEFF] text-[#6D28D9]'}`}>
                  <Radio className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-[17px] font-extrabold text-[#111B3C]">
                    {recState === 'recording' ? `Recording · ${formatDuration(recElapsedSec)}` : recState === 'paused' ? `Paused · ${formatDuration(recElapsedSec)}` : 'Record screen'}
                  </h2>
                  <p className="text-[12px] text-[#64748B]">Local capture uses zero live minutes.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={discardRecording}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="Close recorder"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {recorderError && (
              <div className="mt-4 rounded-[12px] border border-rose-200 bg-rose-50 p-3 text-[12.5px] text-rose-700">
                <p className="font-bold">{recorderError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setShowRecorderModal(false);
                    setShowUploadModal(true);
                  }}
                  className="mt-2 font-bold text-[#6D28D9] underline cursor-pointer"
                >
                  Upload a video file instead
                </button>
              </div>
            )}

            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {QUALITY_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={recState !== 'idle'}
                    onClick={() => setRecQualityId(p.id)}
                    className={`rounded-[12px] border p-2.5 text-left transition cursor-pointer disabled:opacity-60 ${
                      recQualityId === p.id ? 'border-[#6D28D9] bg-[#F3EEFF]' : 'border-[#E2E8F0] hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-[12px] font-bold text-[#111B3C]">{p.label}</p>
                    <p className="mt-0.5 text-[10.5px] text-[#64748B]">{p.hint}</p>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 rounded-[12px] border border-[#E2E8F0] bg-[#FAFBFD] p-3">
                <button
                  type="button"
                  disabled={recState !== 'idle'}
                  onClick={() => setRecMicEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[12px] font-bold cursor-pointer ${
                    recMicEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {recMicEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                  Mic {recMicEnabled ? 'ON' : 'OFF'}
                </button>

                <button
                  type="button"
                  disabled={recState !== 'idle'}
                  onClick={() => setRecSystemAudioEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[12px] font-bold cursor-pointer ${
                    recSystemAudioEnabled ? 'bg-[#F3EEFF] text-[#6D28D9]' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  System audio {recSystemAudioEnabled ? 'ON' : 'OFF'}
                </button>

                {recState !== 'idle' && (
                  <div className="ml-auto flex items-center gap-1.5">
                    <span className="text-[10.5px] font-bold text-slate-500">Mic</span>
                    <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-200">
                      <div className="h-full bg-emerald-500 transition-all" style={{ width: `${micLevel}%` }} />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                {recState === 'idle' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowRecorderModal(false)}
                      className="min-h-[42px] rounded-[10px] border border-[#E2E8F0] px-4 py-2 text-[13px] font-bold text-[#475569] hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void startScreenRecording()}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-[10px] bg-[#6D28D9] px-5 py-2 text-[13px] font-bold text-white hover:bg-[#5B21B6] cursor-pointer"
                    >
                      <Video className="h-4 w-4" />
                      Start screen recording
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={pauseOrResumeRecording}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-[10px] border border-[#E2E8F0] px-4 py-2 text-[13px] font-bold text-[#111B3C] hover:bg-slate-50 cursor-pointer"
                    >
                      {recState === 'recording' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      {recState === 'recording' ? 'Pause' : 'Resume'}
                    </button>
                    <button
                      type="button"
                      onClick={stopScreenRecording}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-[10px] bg-rose-600 px-5 py-2 text-[13px] font-bold text-white hover:bg-rose-700 cursor-pointer"
                    >
                      <Square className="h-4 w-4 fill-white" />
                      Stop &amp; Save
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- MODAL: Upload Video or Link YouTube ---------------- */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-[18px] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-extrabold text-[#111B3C]">Add Recording</h2>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close upload modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex gap-2 border-b border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setUploadModalTab('file')}
                className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 px-2 text-[13px] font-bold cursor-pointer ${
                  uploadModalTab === 'file' ? 'border-[#6D28D9] text-[#6D28D9]' : 'border-transparent text-[#64748B]'
                }`}
              >
                <Upload className="h-4 w-4" /> Upload MP4 / WebM
              </button>
              <button
                type="button"
                onClick={() => setUploadModalTab('youtube')}
                className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 px-2 text-[13px] font-bold cursor-pointer ${
                  uploadModalTab === 'youtube' ? 'border-[#6D28D9] text-[#6D28D9]' : 'border-transparent text-[#64748B]'
                }`}
              >
                <Link2 className="h-4 w-4" /> Link YouTube (0 B)
              </button>
            </div>

            {uploadModalTab === 'file' ? (
              <div className="mt-5">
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
                  className={`flex flex-col items-center justify-center rounded-[14px] border-2 border-dashed px-6 py-10 text-center ${
                    dragActive ? 'border-[#6D28D9] bg-[#F3EEFF]' : 'border-[#CBD5E1] bg-[#FAFBFD]'
                  }`}
                >
                  <FolderPlus className="h-9 w-9 text-[#7C3AED]" />
                  <p className="mt-2.5 text-[14px] font-bold text-[#111B3C]">Drop your class video here</p>
                  <p className="mt-1 text-[12px] text-[#64748B]">
                    MP4 or WebM · Max 180 MB per file · Starts Private
                  </p>
                  <label className="mt-4 inline-flex min-h-[42px] cursor-pointer items-center rounded-[10px] bg-[#6D28D9] px-5 py-2 text-[13px] font-bold text-white hover:bg-[#5B21B6]">
                    Choose video file
                    <input
                      type="file"
                      accept="video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void stageLocalVideoFile(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateYouTubeLink} className="mt-5 space-y-3.5">
                <p className="text-[12px] text-[#64748B]">
                  Links use YouTube&apos;s official embed player and consume 0 B of cloud storage. Private by default.
                </p>
                <label className="block">
                  <span className="text-[12px] font-bold text-[#475569]">Title *</span>
                  <input
                    required
                    value={ytTitle}
                    onChange={(e) => setYtTitle(e.target.value)}
                    placeholder="e.g. Fundamental Rights — Lecture 1"
                    className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[12px] font-bold text-[#475569]">Subject</span>
                  <input
                    value={ytSubject}
                    onChange={(e) => setYtSubject(e.target.value)}
                    placeholder="e.g. Indian Polity"
                    className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[12px] font-bold text-[#475569]">YouTube URL *</span>
                  <input
                    required
                    type="url"
                    value={ytUrl}
                    onChange={(e) => setYtUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none"
                  />
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(false)}
                    className="rounded-[10px] border border-[#E2E8F0] px-4 py-2 text-[13px] font-bold text-[#475569] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={ytSubmitting}
                    className="rounded-[10px] bg-[#6D28D9] px-5 py-2 text-[13px] font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
                  >
                    {ytSubmitting ? 'Saving…' : 'Link lesson'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ---------------- MODAL: Cloud Storage Plans ---------------- */}
      {showPlansModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[18px] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[20px] font-extrabold text-[#111B3C]">Cloud Storage Plans</h2>
                <p className="text-[12.5px] text-[#64748B]">Separate from live class minutes. Local recording is always free.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPlansModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {MCQ_STORAGE_PACKS.map((p) => {
                const selected = selectedStoragePack === p.code;
                return (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => setSelectedStoragePack(p.code)}
                    className={`rounded-[14px] border-2 p-4 text-left transition cursor-pointer ${
                      selected ? 'border-[#6D28D9] bg-[#F3EEFF]' : 'border-[#E2E8F0] hover:border-purple-200'
                    }`}
                  >
                    <p className="text-[12px] font-bold text-[#6D28D9]">{p.gb} GB Cloud</p>
                    <p className="mt-1 text-[22px] font-extrabold text-[#111B3C]">{formatInrFromPaise(p.amountPaise)}</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">{p.label}</p>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 rounded-[14px] border border-[#E2E8F0] bg-[#FAFBFD] p-4 sm:grid-cols-12">
              {qrSvg && (
                <div className="flex flex-col items-center justify-center sm:col-span-4">
                  <div className="rounded-[10px] border border-[#E2E8F0] bg-white p-2" dangerouslySetInnerHTML={{ __html: qrSvg }} />
                  <p className="mt-1.5 text-[11px] font-semibold text-[#64748B]">Scan via UPI</p>
                </div>
              )}
              <div className={`space-y-3 ${qrSvg ? 'sm:col-span-8' : 'sm:col-span-12'}`}>
                <p className="text-[13px] font-bold text-[#111B3C]">
                  Pay {formatInrFromPaise(activeStoragePack.amountPaise)} for {activeStoragePack.gb} GB
                </p>
                {testUpiId && (
                  <p className="text-[12px] text-[#475569]">
                    UPI ID: <span className="font-mono font-bold text-[#111B3C]">{testUpiId}</span>
                  </p>
                )}
                <input
                  value={storageUtrInput}
                  onChange={(e) => setStorageUtrInput(e.target.value)}
                  placeholder="Enter 12-digit UPI UTR / Transaction ID"
                  className="w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void onOrderStoragePack()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] bg-[#6D28D9] px-5 py-2 text-[13px] font-bold text-white hover:bg-[#5B21B6] cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  Submit UTR for Verification
                </button>
              </div>
            </div>

            {storageOrders.length > 0 && (
              <div className="mt-5">
                <p className="text-[12px] font-bold text-[#475569]">Recent storage orders</p>
                <div className="mt-2 divide-y divide-[#E2E8F0] rounded-[12px] border border-[#E2E8F0]">
                  {storageOrders.slice(0, 5).map((o) => (
                    <div key={o.id} className="flex items-center justify-between px-3.5 py-2.5 text-[12px]">
                      <span className="font-bold text-[#111B3C]">{o.gb} GB · {formatInrFromPaise(o.amountPaise)}</span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold capitalize text-[#475569]">{o.status.replace('_', ' ')}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- MODAL: Edit Details ---------------- */}
      {editingRec && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-[18px] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-extrabold text-[#111B3C]">Edit recording details</h2>
              <button type="button" onClick={() => setEditingRec(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="text-[12px] font-bold text-[#475569]">Title</span>
                <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none" />
              </label>
              <label className="block">
                <span className="text-[12px] font-bold text-[#475569]">Subject</span>
                <input value={editSubject} onChange={(e) => setEditSubject(e.target.value)} className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[12px] font-bold text-[#475569]">Course</span>
                  <input value={editCourse} onChange={(e) => setEditCourse(e.target.value)} placeholder="Optional" className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none" />
                </label>
                <label className="block">
                  <span className="text-[12px] font-bold text-[#475569]">Chapter</span>
                  <input value={editChapter} onChange={(e) => setEditChapter(e.target.value)} placeholder="Optional" className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none" />
                </label>
              </div>
              <label className="block">
                <span className="text-[12px] font-bold text-[#475569]">Audience</span>
                <select value={editVisibility} onChange={(e) => setEditVisibility(e.target.value as typeof editVisibility)} className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none">
                  <option value="private">Private (only you)</option>
                  <option value="batches">Assigned batches</option>
                  <option value="public">Public (anyone)</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[12px] font-bold text-[#475569]">Description</span>
                <textarea rows={2} value={editDescription} onChange={(e) => setEditDescription(e.target.value)} className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none" />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setEditingRec(null)} className="rounded-[10px] border border-[#E2E8F0] px-4 py-2 text-[13px] font-bold text-[#475569] cursor-pointer">Cancel</button>
              <button type="button" disabled={editSaving} onClick={() => void handleSaveDetails()} className="rounded-[10px] bg-[#6D28D9] px-5 py-2 text-[13px] font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer">
                {editSaving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- MODAL: Assign Batches ---------------- */}
      {batchModalRec && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-[18px] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-extrabold text-[#111B3C]">Assign batches</h2>
              <button type="button" onClick={() => setBatchModalRec(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-[12.5px] text-[#64748B]">{batchModalRec.title}</p>
            <div className="mt-4 max-h-60 space-y-2 overflow-y-auto">
              {batches.length === 0 ? (
                <p className="rounded-[12px] bg-slate-50 p-4 text-center text-[12.5px] text-[#64748B]">
                  No LMS batches found. Create a batch in the Batches section first.
                </p>
              ) : (
                batches.map((b) => {
                  const checked = selectedBatchIds.includes(b.id);
                  return (
                    <label
                      key={b.id}
                      className={`flex cursor-pointer items-center gap-3 rounded-[12px] border p-3 ${
                        checked ? 'border-[#6D28D9] bg-[#F3EEFF]' : 'border-[#E2E8F0] hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setSelectedBatchIds((prev) =>
                            e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id),
                          );
                        }}
                      />
                      <div>
                        <p className="text-[13px] font-bold text-[#111B3C]">{b.title}</p>
                        {b.subject && <p className="text-[11px] text-[#64748B]">{b.subject}</p>}
                      </div>
                    </label>
                  );
                })
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setBatchModalRec(null)} className="rounded-[10px] border border-[#E2E8F0] px-4 py-2 text-[13px] font-bold text-[#475569] cursor-pointer">Cancel</button>
              <button type="button" onClick={() => void handleSaveBatches()} className="rounded-[10px] bg-[#6D28D9] px-5 py-2 text-[13px] font-bold text-white hover:bg-[#5B21B6] cursor-pointer">Save batches</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- MODAL: Analytics ---------------- */}
      {analyticsModalRec && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-[18px] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-extrabold text-[#111B3C]">Recording analytics</h2>
              <button type="button" onClick={() => setAnalyticsModalRec(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-[12.5px] text-[#64748B]">{analyticsModalRec.title}</p>
            {analyticsLoading ? (
              <p className="py-8 text-center text-[13px] text-[#64748B]">Loading metrics…</p>
            ) : analyticsData ? (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-[12px] border border-[#E2E8F0] bg-[#FAFBFD] p-3">
                    <p className="text-[11px] font-bold text-[#64748B]">Unique viewers</p>
                    <p className="mt-1 text-[22px] font-extrabold text-[#111B3C]">{analyticsData.uniqueViewers}</p>
                  </div>
                  <div className="rounded-[12px] border border-[#E2E8F0] bg-[#FAFBFD] p-3">
                    <p className="text-[11px] font-bold text-[#64748B]">Avg completion</p>
                    <p className="mt-1 text-[22px] font-extrabold text-[#6D28D9]">{analyticsData.avgCompletionPercent}%</p>
                  </div>
                  <div className="rounded-[12px] border border-[#E2E8F0] bg-[#FAFBFD] p-3">
                    <p className="text-[11px] font-bold text-[#64748B]">Total watch time</p>
                    <p className="mt-1 text-[18px] font-extrabold text-[#111B3C]">{formatDuration(analyticsData.totalWatchSeconds)}</p>
                  </div>
                  <div className="rounded-[12px] border border-[#E2E8F0] bg-[#FAFBFD] p-3">
                    <p className="text-[11px] font-bold text-[#64748B]">Completed viewers</p>
                    <p className="mt-1 text-[18px] font-extrabold text-emerald-700">{analyticsData.completedViewers}</p>
                  </div>
                </div>
                {analyticsData.externalMetricsNote && (
                  <p className="rounded-[10px] bg-amber-50 p-2.5 text-[11.5px] text-amber-800">{analyticsData.externalMetricsNote}</p>
                )}
              </div>
            ) : (
              <p className="py-6 text-center text-[13px] text-[#64748B]">Analytics are unavailable until the database migration is applied.</p>
            )}
          </div>
        </div>
      )}

      {/* ---------------- MODAL: Accessible Video Player ---------------- */}
      {activeReplayVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-4xl overflow-hidden rounded-[18px] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="truncate text-[16px] font-extrabold text-[#111B3C]">{activeReplayVideo.title}</h2>
                <p className="text-[12px] text-[#64748B]">
                  {activeReplayVideo.subject} · {activeReplayVideo.teacherName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveReplayVideo(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="Close player"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="bg-slate-950">
              {activeReplayVideo.externalProvider === 'youtube' && activeReplayVideo.externalVideoId ? (
                <iframe
                  title={activeReplayVideo.title}
                  src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeReplayVideo.externalVideoId)}?rel=0`}
                  className="aspect-video w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video
                  ref={playerVideoRef}
                  src={activeReplayVideo.streamUrl}
                  controls
                  playsInline
                  onTimeUpdate={handlePlayerTimeUpdate}
                  onLoadedMetadata={() => {
                    const saved = watchProgressMap[activeReplayVideo.id];
                    if (saved && saved.positionSec > 5 && playerVideoRef.current) {
                      playerVideoRef.current.currentTime = saved.positionSec;
                    }
                  }}
                  onError={() => setPlayerError('Video could not be played. Access may have changed or expired.')}
                  className="aspect-video w-full bg-black object-contain"
                />
              )}
            </div>

            {playerError && (
              <p className="bg-rose-50 px-5 py-2 text-[12px] font-semibold text-rose-700">{playerError}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[12px]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (playerVideoRef.current) playerVideoRef.current.currentTime = Math.max(0, playerVideoRef.current.currentTime - 10);
                  }}
                  className="inline-flex items-center gap-1 rounded-[8px] border border-[#E2E8F0] px-2.5 py-1.5 font-bold text-[#111B3C] hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> 10s
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (playerVideoRef.current) playerVideoRef.current.currentTime += 10;
                  }}
                  className="inline-flex items-center gap-1 rounded-[8px] border border-[#E2E8F0] px-2.5 py-1.5 font-bold text-[#111B3C] hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" /> 10s
                </button>
                <select
                  value={playbackRate}
                  onChange={(e) => {
                    const rate = Number(e.target.value);
                    setPlaybackRate(rate);
                    if (playerVideoRef.current) playerVideoRef.current.playbackRate = rate;
                  }}
                  className="rounded-[8px] border border-[#E2E8F0] px-2 py-1.5 font-bold text-[#111B3C] cursor-pointer"
                  aria-label="Playback speed"
                >
                  {PLAYBACK_RATES.map((r) => (
                    <option key={r} value={r}>{r}x</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (playerVideoRef.current && document.pictureInPictureEnabled) {
                      void playerVideoRef.current.requestPictureInPicture().catch(() => undefined);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-[8px] border border-[#E2E8F0] px-2.5 py-1.5 font-bold text-[#475569] hover:bg-slate-50 cursor-pointer"
                  aria-label="Picture in Picture"
                >
                  <PictureInPicture2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void playerVideoRef.current?.requestFullscreen?.().catch(() => undefined)}
                  className="inline-flex items-center gap-1 rounded-[8px] border border-[#E2E8F0] px-2.5 py-1.5 font-bold text-[#475569] hover:bg-slate-50 cursor-pointer"
                  aria-label="Fullscreen"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  value={newBookmarkLabel}
                  onChange={(e) => setNewBookmarkLabel(e.target.value)}
                  placeholder="Bookmark note..."
                  className="w-36 rounded-[8px] border border-[#E2E8F0] px-2.5 py-1.5 text-[12px] focus:border-[#6D28D9] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const t = Math.floor(playerVideoRef.current?.currentTime || 0);
                    const nextItem: RecordingBookmark = {
                      id: `bm-${Date.now()}`,
                      timeSec: t,
                      label: newBookmarkLabel.trim() || `At ${formatDuration(t)}`,
                    };
                    const nextMap = { ...bookmarksMap, [activeReplayVideo.id]: [...(bookmarksMap[activeReplayVideo.id] ?? []), nextItem] };
                    setBookmarksMap(nextMap);
                    saveBookmarksMap(nextMap);
                    setNewBookmarkLabel('');
                  }}
                  className="inline-flex items-center gap-1 rounded-[8px] bg-[#F3EEFF] px-3 py-1.5 font-bold text-[#6D28D9] hover:bg-purple-100 cursor-pointer"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" /> Save
                </button>
              </div>
            </div>

            {(bookmarksMap[activeReplayVideo.id] ?? []).length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] bg-[#FAFBFD] px-5 py-2.5">
                <Bookmark className="h-3.5 w-3.5 text-[#6D28D9]" />
                {(bookmarksMap[activeReplayVideo.id] ?? []).map((bm) => (
                  <button
                    key={bm.id}
                    type="button"
                    onClick={() => {
                      if (playerVideoRef.current) playerVideoRef.current.currentTime = bm.timeSec;
                    }}
                    className="rounded-full border border-purple-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#5B21B6] hover:bg-[#F3EEFF] cursor-pointer"
                  >
                    {formatDuration(bm.timeSec)} · {bm.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

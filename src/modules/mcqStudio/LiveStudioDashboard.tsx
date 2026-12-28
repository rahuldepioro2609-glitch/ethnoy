import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderOpen,
  Layers,
  Loader2,
  MoreVertical,
  Pencil,
  Play,
  Plus,
  Presentation,
  Radio,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
  XCircle,
  Youtube,
} from 'lucide-react';
import type {
  LiveStudioSessionItem,
  McqPdfMartItem,
  McqQuestionBankFolder,
  McqQuestionView,
  McqRecordingItem,
} from './types';
import type { LiveStudioBatchOption } from './ScheduleClassModal';

type ScheduleTab = 'upcoming' | 'live' | 'completed' | 'drafts' | 'cancelled';

interface LiveStudioDashboardProps {
  sessions: LiveStudioSessionItem[];
  loadingSessions: boolean;
  batches: LiveStudioBatchOption[];
  recordings: McqRecordingItem[];
  questionBankFolders?: McqQuestionBankFolder[];
  pdfMartItems?: McqPdfMartItem[];
  onStartClassWithFolder?: (folder: McqQuestionBankFolder) => Promise<void> | void;
  onRefreshSessions: () => void;
  onScheduleNew: () => void;
  onStartInstantClass: () => void;
  onOpenStudio: (session: LiveStudioSessionItem) => void;
  onEditSession: (session: LiveStudioSessionItem) => void;
  onRescheduleSession: (session: LiveStudioSessionItem) => void;
  onOpenTestCameraMic: () => void;
  onNavigateTool: (
    tool:
      | 'create_mcq'
      | 'select_mcq'
      | 'import_pdf'
      | 'import_word'
      | 'ai_mcq'
      | 'whiteboard'
      | 'upload_material'
      | 'view_recordings',
  ) => void;
  onPlayRecording?: (rec: McqRecordingItem) => void;
}

const DATE_BADGE_TONES = [
  'bg-[#EDE9FE] text-[#6D28D9]',
  'bg-[#D1FAE5] text-[#047857]',
  'bg-[#FEF3C7] text-[#B45309]',
  'bg-[#DBEAFE] text-[#1D4ED8]',
];

const RECORDING_GRADIENTS = [
  'from-[#5B21B6] via-[#6D28D9] to-[#4338CA]',
  'from-[#047857] via-[#0D9488] to-[#0E7490]',
  'from-[#1E3A8A] via-[#3730A3] to-[#5B21B6]',
];

function formatCountdown(iso: string | null, status: string, nowMs: number): string {
  if (status === 'live') return 'LIVE NOW';
  if (!iso) return 'Ready to start';
  const target = new Date(iso).getTime();
  if (!Number.isFinite(target)) return 'Scheduled';
  const diffMin = Math.round((target - nowMs) / 60_000);
  if (diffMin <= 0 && diffMin > -15) return 'Starting now';
  if (diffMin <= -15) return 'Scheduled time passed';
  if (diffMin < 60) return `Starts in ${diffMin} min`;
  const hrs = Math.floor(diffMin / 60);
  const rem = diffMin % 60;
  if (hrs < 24) return rem > 0 ? `Starts in ${hrs}h ${rem}m` : `Starts in ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`;
}

function formatDateBadge(iso: string | null): { day: string; month: string } {
  if (!iso) return { day: '—', month: 'DRAFT' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { day: '—', month: 'TBD' };
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: d.toLocaleString('en-IN', { month: 'short' }).toUpperCase(),
  };
}

function formatHeroDateTime(iso: string | null): string {
  if (!iso) return 'Not scheduled yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Scheduled';
  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const time = d.toLocaleString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  if (isToday) return `Today, ${time}`;
  const datePart = d.toLocaleString('en-IN', { day: '2-digit', month: 'short' });
  return `${datePart}, ${time}`;
}

function formatDurationClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const LiveStudioDashboard: React.FC<LiveStudioDashboardProps> = ({
  sessions,
  loadingSessions,
  batches,
  recordings,
  questionBankFolders = [],
  pdfMartItems = [],
  onStartClassWithFolder,
  onRefreshSessions,
  onScheduleNew,
  onStartInstantClass,
  onOpenStudio,
  onEditSession,
  onRescheduleSession,
  onOpenTestCameraMic,
  onNavigateTool,
  onPlayRecording,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [scheduleTab, setScheduleTab] = useState<ScheduleTab>('upcoming');
  const [searchQuery, setSearchQuery] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [showMoreTools, setShowMoreTools] = useState(false);

  // Action feedback & modals
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LiveStudioSessionItem | null>(null);
  const [previewSession, setPreviewSession] = useState<LiveStudioSessionItem | null>(null);
  const [previewQuestions, setPreviewQuestions] = useState<McqQuestionView[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [targetSessionId, setTargetSessionId] = useState('');
  const [importingSeries, setImportingSeries] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [selectedPdfId, setSelectedPdfId] = useState('');
  const [customPdfTitle, setCustomPdfTitle] = useState('');
  const [customPdfUrl, setCustomPdfUrl] = useState('');
  const [pdfTargetSessionId, setPdfTargetSessionId] = useState('');
  const [attachingPdf, setAttachingPdf] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setPage(1);
  }, [scheduleTab, searchQuery, batchFilter]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3200);
  };

  // Pick hero session: active live class first, else nearest upcoming scheduled class
  const heroSession = useMemo(() => {
    const live = sessions.find((s) => s.status === 'live');
    if (live) return live;
    const upcoming = sessions
      .filter((s) => s.status === 'draft' && Boolean(s.scheduledAt))
      .sort((a, b) => new Date(a.scheduledAt || 0).getTime() - new Date(b.scheduledAt || 0).getTime());
    return upcoming[0] ?? null;
  }, [sessions]);

  const counts = useMemo(() => {
    let upcoming = 0;
    let live = 0;
    let completed = 0;
    let drafts = 0;
    let cancelled = 0;
    for (const s of sessions) {
      if (s.status === 'live') live += 1;
      else if (s.status === 'ended') completed += 1;
      else if (s.status === 'cancelled') cancelled += 1;
      else if (s.scheduledAt) upcoming += 1;
      else drafts += 1;
    }
    return { upcoming, live, completed, drafts, cancelled };
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (scheduleTab === 'live' && s.status !== 'live') return false;
      if (scheduleTab === 'completed' && s.status !== 'ended') return false;
      if (scheduleTab === 'cancelled' && s.status !== 'cancelled') return false;
      if (scheduleTab === 'upcoming' && !(s.status === 'draft' && Boolean(s.scheduledAt))) return false;
      if (scheduleTab === 'drafts' && !(s.status === 'draft' && !s.scheduledAt)) return false;

      if (batchFilter && s.batchId !== batchFilter) return false;
      if (q) {
        const hay = `${s.title} ${s.subject} ${s.chapter} ${s.batchName || ''} ${s.teacherName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sessions, scheduleTab, searchQuery, batchFilter]);

  const PAGE_SIZE = 5;
  const totalPages = Math.max(1, Math.ceil(filteredSessions.length / PAGE_SIZE));
  const pagedSessions = filteredSessions.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openMcqPreview = async (session: LiveStudioSessionItem) => {
    setPreviewSession(session);
    setPreviewQuestions([]);
    setLoadingPreview(true);
    try {
      const res = await fetch(`/api/mcq-studio/sessions/${encodeURIComponent(session.id)}/teacher`, {
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        setPreviewQuestions(Array.isArray(data.session?.questions) ? data.session.questions : []);
      }
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDuplicate = async (s: LiveStudioSessionItem) => {
    setOpenMenuId(null);
    setActionBusyId(s.id);
    try {
      const res = await fetch(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(s.id)}/duplicate`, {
        method: 'POST',
        credentials: 'include',
      });
      if (res.ok) {
        showToast(`Duplicated "${s.title}" to Drafts.`);
        onRefreshSessions();
      } else {
        const d = await res.json().catch(() => ({}));
        showToast(d.error || 'Unable to duplicate class.');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCancelClass = async (s: LiveStudioSessionItem) => {
    setOpenMenuId(null);
    setActionBusyId(s.id);
    try {
      const res = await fetch(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(s.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled' }),
      });
      if (res.ok) {
        showToast(`Cancelled "${s.title}".`);
        onRefreshSessions();
      } else {
        const d = await res.json().catch(() => ({}));
        showToast(d.error || 'Unable to cancel class.');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setActionBusyId(target.id);
    try {
      const res = await fetch(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (res.ok) {
        showToast(`Deleted "${target.title}".`);
        setDeleteTarget(null);
        onRefreshSessions();
      } else {
        const d = await res.json().catch(() => ({}));
        showToast(d.error || 'Unable to delete class.');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleShareClass = async (s: LiveStudioSessionItem) => {
    setOpenMenuId(null);
    const url = `${window.location.origin}/mcq-studio?tab=live-lms&sessionId=${encodeURIComponent(s.id)}${
      s.inviteCode ? `&invite=${encodeURIComponent(s.inviteCode)}` : ''
    }`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(s.inviteCode ? `Join link copied (Invite code: ${s.inviteCode})` : 'Class join link copied to clipboard.');
    } catch {
      showToast('Join link ready: ' + url);
    }
  };

  const recentRecordings = useMemo(() => recordings.slice(0, 3), [recordings]);
  const importableSessions = useMemo(
    () => sessions.filter((s) => s.status === 'live' || s.status === 'draft'),
    [sessions],
  );

  const openImportSeriesModal = () => {
    const defaultFolder = questionBankFolders.find((f) => f.questionCount > 0) || questionBankFolders[0];
    setSelectedFolderId(defaultFolder?.id || '');
    setTargetSessionId(heroSession?.id || importableSessions[0]?.id || '');
    setImportModalOpen(true);
  };

  const handleImportIntoSelectedSession = async () => {
    if (!selectedFolderId || !targetSessionId) return;
    const target = importableSessions.find((s) => s.id === targetSessionId);
    if (!target) return;
    setImportingSeries(true);
    try {
      const res = await fetch(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(target.id)}/import-folder`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderId: selectedFolderId, replaceExisting: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Unable to import MCQ Series.');
        return;
      }
      showToast(`Imported ${data.importedCount ?? 0} MCQs into "${target.title}".`);
      setImportModalOpen(false);
      onRefreshSessions();
      onOpenStudio(target);
    } finally {
      setImportingSeries(false);
    }
  };

  const handleStartNewClassWithSelectedSeries = async () => {
    const folder = questionBankFolders.find((f) => f.id === selectedFolderId);
    if (!folder || !onStartClassWithFolder) return;
    setImportingSeries(true);
    try {
      await onStartClassWithFolder(folder);
      setImportModalOpen(false);
    } finally {
      setImportingSeries(false);
    }
  };

  const openImportPdfModal = () => {
    setSelectedPdfId(pdfMartItems[0]?.id || '');
    setCustomPdfTitle('');
    setCustomPdfUrl('');
    setPdfTargetSessionId(heroSession?.id || importableSessions[0]?.id || '');
    setPdfModalOpen(true);
  };

  const handleAttachPdfToSession = async () => {
    const target = importableSessions.find((s) => s.id === pdfTargetSessionId);
    if (!target) {
      showToast('Select or create a Live / Upcoming class first.');
      return;
    }
    const pickedPdf = pdfMartItems.find((p) => p.id === selectedPdfId);
    const title = customPdfTitle.trim() || pickedPdf?.title || '';
    const rawFileUrl = customPdfUrl.trim() || pickedPdf?.fileUrl || '';
    if (!title || !rawFileUrl) {
      showToast('Choose a saved PDF or enter a PDF title and URL.');
      return;
    }
    const fileUrl = rawFileUrl.startsWith('/') ? `${window.location.origin}${rawFileUrl}` : rawFileUrl;
    setAttachingPdf(true);
    try {
      const res = await fetch(`/api/mcq-studio/sessions/${encodeURIComponent(target.id)}/notes`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, fileUrl, priceInr: 0 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Unable to attach PDF to live class.');
        return;
      }
      showToast(`Attached \"${title}\" to \"${target.title}\".`);
      setPdfModalOpen(false);
      onRefreshSessions();
      onOpenStudio(target);
    } finally {
      setAttachingPdf(false);
    }
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#111B3C] px-4 py-3 text-xs font-medium text-white shadow-lg">
          <Check className="h-4 w-4 text-[#10B981]" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Row: Title + Primary Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111B3C]">Live Studio</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Schedule classes, manage live MCQs, and broadcast directly to your students.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onScheduleNew}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#6D28D9] bg-white px-4 text-sm font-semibold text-[#6D28D9] transition-all duration-200 hover:bg-[#6D28D9]/5"
          >
            <Plus className="h-4 w-4" />
            Schedule class
          </button>
          <button
            type="button"
            onClick={onStartInstantClass}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#6D28D9] px-5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-[#5B21B6]"
          >
            <Video className="h-4 w-4" />
            Start instant class
          </button>
        </div>
      </div>

      {/* Phase 4: Upcoming Class Hero Banner (or clean Onboarding Empty State) */}
      {heroSession ? (
        <div className="relative overflow-hidden rounded-2xl border border-[#DDD6FE] bg-gradient-to-r from-[#F3F0FF] via-[#EEF0FF] to-[#E6E2FF] p-5 sm:p-7">
          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#6D28D9] shadow-xs">
                {heroSession.status === 'live' ? (
                  <>
                    <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                    <span className="text-rose-600">LIVE NOW</span>
                  </>
                ) : (
                  <>
                    <Clock className="h-3.5 w-3.5 text-[#6D28D9]" />
                    <span>{formatCountdown(heroSession.scheduledAt, heroSession.status, nowMs)}</span>
                  </>
                )}
              </div>

              <h2 className="mt-3 text-xl font-bold tracking-tight text-[#111B3C] sm:text-2xl">
                {heroSession.title}
              </h2>

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#475569]">
                <span className="font-medium text-[#111B3C]">
                  {heroSession.batchName || heroSession.subject}
                </span>
                <span className="text-[#CBD5E1]">|</span>
                <span>{formatHeroDateTime(heroSession.scheduledAt)}</span>
                <span className="text-[#CBD5E1]">|</span>
                <span>{heroSession.durationMinutes || 30} min</span>
                <span className="text-[#CBD5E1]">|</span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9]">
                  {heroSession.streamMode === 'youtube' ? (
                    <>
                      <Youtube className="h-3.5 w-3.5 text-rose-600" /> YouTube Live
                    </>
                  ) : (
                    <>
                      <Radio className="h-3.5 w-3.5" /> ELTNOY Server
                    </>
                  )}
                </span>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenStudio(heroSession)}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#6D28D9] px-5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-[#5B21B6]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Open studio
                </button>
                <button
                  type="button"
                  onClick={() => void openMcqPreview(heroSession)}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#111B3C] transition-all duration-200 hover:border-[#6D28D9] hover:text-[#6D28D9]"
                >
                  <Layers className="h-4 w-4 text-[#6D28D9]" />
                  Preview {heroSession.questionCount} MCQs
                </button>
              </div>
            </div>

            {/* Clean Subject Vector Illustration (matches reference composition) */}
            <div className="hidden shrink-0 lg:block" aria-hidden="true">
              <svg width="268" height="156" viewBox="0 0 268 156" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="26" y="14" width="164" height="114" rx="16" fill="#4C1D95" />
                <rect x="34" y="22" width="148" height="98" rx="11" fill="#5B21B6" />
                <text x="48" y="45" fill="#FFFFFF" fontSize="14" fontWeight="700" fontFamily="Inter, sans-serif">
                  Q.
                </text>
                <rect x="70" y="36" width="96" height="8" rx="4" fill="#A78BFA" fillOpacity="0.6" />
                <rect x="46" y="54" width="124" height="16" rx="8" fill="#FFFFFF" fillOpacity="0.14" />
                <circle cx="56" cy="62" r="5" fill="#DDD6FE" />
                <rect x="46" y="76" width="124" height="18" rx="9" fill="#FFFFFF" />
                <circle cx="57" cy="85" r="5.5" fill="#10B981" />
                <rect x="68" y="82" width="70" height="6" rx="3" fill="#CBD5E1" />
                <circle cx="158" cy="85" r="6" fill="#10B981" />
                <path d="M155 85L157.2 87.2L161.2 83" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="46" y="100" width="124" height="14" rx="7" fill="#FFFFFF" fillOpacity="0.14" />
                {/* Books motif */}
                <rect x="150" y="114" width="66" height="14" rx="4" fill="#F97316" />
                <rect x="156" y="128" width="68" height="14" rx="4" fill="#6D28D9" />
                {/* Soft dome silhouette */}
                <path d="M210 142V104C210 92 222 84 234 84C246 84 258 92 258 104V142H210Z" fill="#DDD6FE" fillOpacity="0.7" />
                <circle cx="14" cy="116" r="5" fill="#6D28D9" fillOpacity="0.55" />
                <circle cx="242" cy="30" r="6" fill="#8B5CF6" fillOpacity="0.35" />
              </svg>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#DDD6FE] bg-gradient-to-r from-[#F3F0FF] via-[#EEF0FF] to-[#F6F8FC] p-6 sm:p-7">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5" />
                Ready for your next live class
              </span>
              <h2 className="mt-2.5 text-xl font-bold text-[#111B3C]">
                No upcoming live class scheduled yet
              </h2>
              <p className="mt-1 max-w-xl text-sm text-[#64748B]">
                Schedule a class with an attached MCQ deck from your Question Bank, or start an instant broadcast directly on ELTNOY Live Server.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onScheduleNew}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#6D28D9] px-5 text-sm font-semibold text-white hover:bg-[#5B21B6]"
              >
                <Plus className="h-4 w-4" />
                Schedule first class
              </button>
              <button
                type="button"
                onClick={onStartInstantClass}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#111B3C] hover:border-[#6D28D9] hover:text-[#6D28D9]"
              >
                <Video className="h-4 w-4" />
                Start instant class
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column Section: Class Schedule (Left 8) + Teaching Tools (Right 4) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Phase 5: Class Schedule Card */}
        <section className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Calendar className="h-5 w-5 text-[#111B3C]" />
              <h2 className="text-base font-bold text-[#111B3C]">Class schedule</h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  showFilters || searchQuery || batchFilter
                    ? 'border-[#6D28D9] bg-[#6D28D9]/5 text-[#6D28D9]'
                    : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#CBD5E1] hover:text-[#111B3C]'
                }`}
                aria-label="Filter class schedule"
              >
                <Filter className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Filter</span>
              </button>
            </div>
          </div>

          {/* 5 Schedule Tabs */}
          <div className="mt-4 flex items-center gap-1 overflow-x-auto border-b border-[#E2E8F0]">
            {(
              [
                { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
                { id: 'live', label: 'Live', count: counts.live },
                { id: 'completed', label: 'Completed', count: counts.completed },
                { id: 'drafts', label: 'Drafts', count: counts.drafts },
                { id: 'cancelled', label: 'Cancelled', count: counts.cancelled },
              ] as const
            ).map((t) => {
              const active = scheduleTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setScheduleTab(t.id)}
                  className={`relative flex shrink-0 items-center gap-1.5 px-3.5 pb-2.5 pt-1 text-sm font-semibold transition-colors ${
                    active ? 'text-[#6D28D9]' : 'text-[#64748B] hover:text-[#111B3C]'
                  }`}
                >
                  <span>{t.label}</span>
                  {t.count > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                        active
                          ? 'bg-[#6D28D9]/10 text-[#6D28D9]'
                          : t.id === 'live'
                            ? 'bg-rose-100 text-rose-600'
                            : 'bg-[#F1F5F9] text-[#64748B]'
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                  {active && <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#6D28D9]" />}
                </button>
              );
            })}
          </div>

          {/* Search & Batch Filter Bar */}
          {showFilters && (
            <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div className="relative sm:col-span-7">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search class title, subject, or chapter..."
                  className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] pl-9 pr-3 text-xs text-[#111B3C] outline-none focus:border-[#6D28D9] focus:bg-white"
                />
              </div>
              <div className="sm:col-span-5">
                <select
                  value={batchFilter}
                  onChange={(e) => setBatchFilter(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] px-3 text-xs text-[#111B3C] outline-none focus:border-[#6D28D9] focus:bg-white"
                >
                  <option value="">All Batches</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Schedule Rows */}
          <div className="mt-3 flex-1 divide-y divide-[#F1F5F9]">
            {loadingSessions ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#64748B]">
                <Loader2 className="h-4 w-4 animate-spin text-[#6D28D9]" />
                Loading class schedule...
              </div>
            ) : pagedSessions.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-semibold text-[#111B3C]">
                  No {scheduleTab} classes found
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  {scheduleTab === 'upcoming'
                    ? 'Click "+ Schedule class" above to plan your next live session.'
                    : 'Switch tabs or clear filters to see your other sessions.'}
                </p>
              </div>
            ) : (
              pagedSessions.map((s, idx) => {
                const badge = formatDateBadge(s.scheduledAt || s.startedAt || s.createdAt);
                const tone = DATE_BADGE_TONES[idx % DATE_BADGE_TONES.length];
                const timeText = s.scheduledAt
                  ? new Date(s.scheduledAt).toLocaleString('en-IN', {
                      hour: 'numeric',
                      minute: '2-digit',
                      hour12: true,
                    })
                  : s.startedAt
                    ? new Date(s.startedAt).toLocaleString('en-IN', {
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })
                    : 'Draft';

                return (
                  <div
                    key={s.id}
                    className="relative flex flex-col gap-3 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div
                        className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl font-bold leading-tight ${tone}`}
                      >
                        <span className="text-sm">{badge.day}</span>
                        <span className="text-[10px] tracking-wide">{badge.month}</span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenStudio(s)}
                            className="truncate text-left text-sm font-bold text-[#111B3C] hover:text-[#6D28D9]"
                          >
                            {s.title}
                          </button>
                          {s.status === 'live' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-600">
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-600" />
                              LIVE
                            </span>
                          )}
                          {s.status === 'cancelled' && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                              Cancelled
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                          <span>{s.batchName || s.subject}</span>
                          {s.chapter && (
                            <>
                              <span>•</span>
                              <span className="truncate">{s.chapter}</span>
                            </>
                          )}
                          <span>•</span>
                          <span>{s.teacherName}</span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            {s.streamMode === 'youtube' ? (
                              <>
                                <Youtube className="h-3 w-3 text-rose-500" /> YouTube
                              </>
                            ) : (
                              <>
                                <Radio className="h-3 w-3 text-[#6D28D9]" /> ELTNOY
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
                        <Clock className="h-3.5 w-3.5 text-[#94A3B8]" />
                        <span>
                          {timeText} ({s.durationMinutes || 30} min)
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditSession(s)}
                          title="Edit class"
                          aria-label={`Edit ${s.title}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] transition-colors hover:border-[#6D28D9] hover:text-[#6D28D9]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        <div className="relative">
                          <button
                            type="button"
                            disabled={actionBusyId === s.id}
                            onClick={() => setOpenMenuId((cur) => (cur === s.id ? null : s.id))}
                            title="More actions"
                            aria-label={`More actions for ${s.title}`}
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-transparent text-[#64748B] transition-colors hover:bg-[#F6F8FC] hover:text-[#111B3C]"
                          >
                            {actionBusyId === s.id ? (
                              <Loader2 className="h-4 w-4 animate-spin text-[#6D28D9]" />
                            ) : (
                              <MoreVertical className="h-4 w-4" />
                            )}
                          </button>

                          {openMenuId === s.id && (
                            <div className="absolute right-0 top-10 z-30 w-48 rounded-xl border border-[#E2E8F0] bg-white py-1.5 shadow-xl">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onOpenStudio(s);
                                }}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-[#111B3C] hover:bg-[#F6F8FC]"
                              >
                                <Play className="h-3.5 w-3.5 text-[#6D28D9]" />
                                Open Studio
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onEditSession(s);
                                }}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-[#111B3C] hover:bg-[#F6F8FC]"
                              >
                                <Pencil className="h-3.5 w-3.5 text-[#64748B]" />
                                Edit details
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onRescheduleSession(s);
                                }}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-[#111B3C] hover:bg-[#F6F8FC]"
                              >
                                <Calendar className="h-3.5 w-3.5 text-[#64748B]" />
                                Reschedule
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDuplicate(s)}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-[#111B3C] hover:bg-[#F6F8FC]"
                              >
                                <Copy className="h-3.5 w-3.5 text-[#64748B]" />
                                Duplicate
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleShareClass(s)}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-[#111B3C] hover:bg-[#F6F8FC]"
                              >
                                <Share2 className="h-3.5 w-3.5 text-[#64748B]" />
                                Share class link
                              </button>
                              {s.status === 'draft' && (
                                <button
                                  type="button"
                                  onClick={() => void handleCancelClass(s)}
                                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-amber-700 hover:bg-amber-50"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Cancel class
                                </button>
                              )}
                              {s.status !== 'live' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setDeleteTarget(s);
                                  }}
                                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-xs text-[#64748B]">
              <span>
                Page {page} of {totalPages} ({filteredSessions.length} classes)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#111B3C] hover:bg-[#F6F8FC] disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#111B3C] hover:bg-[#F6F8FC] disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Phase 6: Teaching Tools Card */}
        <section className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BookOpen className="h-5 w-5 text-[#111B3C]" />
              <h2 className="text-base font-bold text-[#111B3C]">Teaching tools</h2>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {/* Primary 3 tools: Import Test / MCQ Series, Import PDF, Test camera & mic */}
            <button
              type="button"
              onClick={openImportSeriesModal}
              className="flex w-full items-center justify-between rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-left transition-all duration-200 hover:border-[#6D28D9]/40 hover:bg-[#F6F8FC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D28D9]">
                  <Layers className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-[#111B3C]">Import Test / MCQ Series</div>
                  <div className="text-xs text-[#64748B]">Load saved MCQ test directly into live class</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#94A3B8]" />
            </button>

            <button
              type="button"
              onClick={openImportPdfModal}
              className="flex w-full items-center justify-between rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-left transition-all duration-200 hover:border-[#6D28D9]/40 hover:bg-[#F6F8FC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEE2E2] text-rose-600">
                  <FileText className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-[#111B3C]">Import PDF</div>
                  <div className="text-xs text-[#64748B]">Attach PDF notes directly into live class</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#94A3B8]" />
            </button>

            <button
              type="button"
              onClick={onOpenTestCameraMic}
              className="flex w-full items-center justify-between rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-left transition-all duration-200 hover:border-[#6D28D9]/40 hover:bg-[#F6F8FC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#059669]">
                  <Camera className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-[#111B3C]">Test camera & mic</div>
                  <div className="text-xs text-[#64748B]">Preview video, audio & latency</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#94A3B8]" />
            </button>

            {/* Additional real tools toggle */}
            {showMoreTools && (
              <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                {(
                  [
                    { id: 'create_mcq', label: 'Create new MCQ deck', icon: Layers, color: 'text-[#6D28D9]' },
                    { id: 'select_mcq', label: 'Browse MCQ Bank', icon: FolderOpen, color: 'text-[#6D28D9]' },
                    { id: 'import_word', label: 'Import Word / Excel / TXT', icon: FileSpreadsheet, color: 'text-blue-600' },
                    { id: 'ai_mcq', label: 'Generate MCQ using AI', icon: Sparkles, color: 'text-amber-600' },
                    { id: 'whiteboard', label: 'Open Whiteboard in Studio', icon: Presentation, color: 'text-emerald-600' },
                    { id: 'upload_material', label: 'Upload study material', icon: Upload, color: 'text-rose-600' },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigateTool(item.id)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#111B3C] transition-colors hover:bg-[#F6F8FC]"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 ${item.color}`} />
                        {item.label}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" />
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowMoreTools((v) => !v)}
              className="w-full rounded-xl py-2 text-center text-xs font-semibold text-[#6D28D9] transition-colors hover:bg-[#6D28D9]/5"
            >
              {showMoreTools ? 'Show fewer tools' : 'More teaching tools (AI MCQ, Word/TXT, Whiteboard)'}
            </button>
          </div>
        </section>
      </div>

      {/* Phase 12: Recent Recordings Strip */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Video className="h-5 w-5 text-[#111B3C]" />
            <h2 className="text-base font-bold text-[#111B3C]">Recent recordings</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTool('view_recordings')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9] hover:text-[#5B21B6]"
          >
            View all <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {recentRecordings.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F6F8FC] px-4 py-8 text-center">
            <p className="text-sm font-semibold text-[#111B3C]">No recorded classes yet</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Enable auto-recording when starting a Live Studio session and your compressed VOD replays will appear here.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {recentRecordings.map((rec, i) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => (onPlayRecording ? onPlayRecording(rec) : onNavigateTool('view_recordings'))}
                className="group flex items-center gap-3.5 rounded-xl border border-[#E2E8F0] bg-white p-2.5 text-left transition-all duration-200 hover:border-[#6D28D9]/40 hover:shadow-xs"
              >
                <div
                  className={`relative flex h-20 w-32 shrink-0 flex-col justify-between overflow-hidden rounded-lg bg-gradient-to-br p-2.5 text-white ${
                    RECORDING_GRADIENTS[i % RECORDING_GRADIENTS.length]
                  }`}
                >
                  <span className="line-clamp-2 text-xs font-bold leading-snug">{rec.title}</span>
                  <div className="flex items-center justify-between">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 backdrop-blur-xs transition-transform group-hover:scale-105">
                      <Play className="h-3 w-3 fill-current" />
                    </span>
                    <span className="rounded bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-semibold">
                      {formatDurationClock(rec.durationSeconds)}
                    </span>
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-[#111B3C] group-hover:text-[#6D28D9]">
                    {rec.title}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-[#64748B]">{rec.subject}</div>
                  <div className="mt-1.5 flex items-center gap-1 text-[11px] text-[#64748B]">
                    <Calendar className="h-3 w-3" />
                    {new Date(rec.createdAt).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Mobile Sticky Start Class CTA (Phase 14) */}
      <div className="fixed bottom-0 left-0 right-0 z-30 flex items-center gap-2.5 border-t border-[#E2E8F0] bg-white/95 px-4 py-3 backdrop-blur-sm lg:hidden">
        <button
          type="button"
          onClick={onScheduleNew}
          className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#6D28D9] bg-white text-sm font-semibold text-[#6D28D9]"
        >
          <Plus className="h-4 w-4" />
          Schedule
        </button>
        <button
          type="button"
          onClick={onStartInstantClass}
          className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#6D28D9] text-sm font-semibold text-white"
        >
          <Video className="h-4 w-4" />
          Start class
        </button>
      </div>

      {/* Preview MCQs Modal */}
      {previewSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#111B3C]">{previewSession.title}</h3>
                <p className="text-xs text-[#64748B]">
                  Attached MCQ Deck ({previewQuestions.length} questions)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSession(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#64748B] hover:bg-[#F6F8FC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {loadingPreview ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#64748B]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#6D28D9]" />
                  Loading attached MCQs...
                </div>
              ) : previewQuestions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F6F8FC] p-6 text-center text-sm text-[#64748B]">
                  No MCQs attached to this class yet. Click <strong>Open studio</strong> to add or import questions.
                </div>
              ) : (
                <div className="space-y-3">
                  {previewQuestions.map((q, i) => (
                    <div key={q.id || i} className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] p-3.5">
                      <p className="text-sm font-semibold text-[#111B3C]">
                        Q{i + 1}. {q.questionText}
                      </p>
                      <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {q.options.map((opt, oi) => (
                          <div
                            key={oi}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                              q.correctIndex === oi
                                ? 'border-[#10B981] bg-[#D1FAE5]/60 font-semibold text-[#065F46]'
                                : 'border-[#E2E8F0] bg-white text-[#475569]'
                            }`}
                          >
                            {String.fromCharCode(65 + oi)}. {opt}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setPreviewSession(null)}
                className="h-10 rounded-xl border border-[#E2E8F0] px-4 text-xs font-semibold text-[#111B3C]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = previewSession;
                  setPreviewSession(null);
                  onOpenStudio(target);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 text-xs font-semibold text-white hover:bg-[#5B21B6]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Open studio
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-[#111B3C]">Delete scheduled class?</h3>
                <p className="mt-1 text-xs text-[#64748B]">
                  <strong>{deleteTarget.title}</strong> and its attached session queue will be permanently removed. This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-10 rounded-xl border border-[#E2E8F0] px-4 text-xs font-semibold text-[#111B3C] hover:bg-[#F6F8FC]"
              >
                Keep class
              </button>
              <button
                type="button"
                disabled={actionBusyId === deleteTarget.id}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {actionBusyId === deleteTarget.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import MCQ Series Modal */}
      {importModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D28D9]">
                  <Layers className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-[#111B3C]">Import MCQ Series</h3>
                  <p className="text-xs text-[#64748B]">Select a saved MCQ series to load directly into Live Studio</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#64748B] hover:bg-[#F6F8FC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {questionBankFolders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F6F8FC] p-6 text-center">
                  <p className="text-sm font-semibold text-[#111B3C]">No saved MCQ Series found yet</p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Create or import an MCQ Series in MCQ Mart / Question Bank first, then load it here in 1 click.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setImportModalOpen(false);
                      onNavigateTool('create_mcq');
                    }}
                    className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 text-xs font-semibold text-white hover:bg-[#5B21B6]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Go to Question Bank
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-[#111B3C]">1. Choose Saved MCQ Series</label>
                    <div className="mt-2 max-h-52 space-y-2 overflow-y-auto pr-1">
                      {questionBankFolders.map((folder) => {
                        const selected = selectedFolderId === folder.id;
                        return (
                          <button
                            key={folder.id}
                            type="button"
                            onClick={() => setSelectedFolderId(folder.id)}
                            className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition cursor-pointer ${
                              selected
                                ? 'border-[#6D28D9] bg-[#F5F3FF] ring-1 ring-[#6D28D9]/30'
                                : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate text-sm font-bold text-[#111B3C]">{folder.name}</div>
                              <div className="mt-0.5 text-xs text-[#64748B]">
                                {folder.subject || 'General'} {folder.examLevel ? `• ${folder.examLevel}` : ''}
                              </div>
                            </div>
                            <span className="ml-3 shrink-0 rounded-full bg-[#EDE9FE] px-2.5 py-1 text-xs font-bold text-[#6D28D9]">
                              {folder.questionCount} Qs
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {importableSessions.length > 0 && (
                    <div>
                      <label className="block text-xs font-bold text-[#111B3C]">
                        2. Target Live / Upcoming Class (optional)
                      </label>
                      <select
                        value={targetSessionId}
                        onChange={(e) => setTargetSessionId(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] px-3 text-xs font-semibold text-[#111B3C] outline-none focus:border-[#6D28D9] focus:bg-white"
                      >
                        {importableSessions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title} ({s.status.toUpperCase()} · {s.questionCount} Qs)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </>
              )}
            </div>

            {questionBankFolders.length > 0 && (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] px-5 py-3.5">
                {importableSessions.length > 0 && (
                  <button
                    type="button"
                    disabled={importingSeries || !selectedFolderId || !targetSessionId}
                    onClick={() => void handleImportIntoSelectedSession()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#6D28D9] bg-white px-4 text-xs font-semibold text-[#6D28D9] hover:bg-[#F5F3FF] disabled:opacity-50"
                  >
                    {importingSeries && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Import into Class &amp; Open Studio
                  </button>
                )}
                {onStartClassWithFolder && (
                  <button
                    type="button"
                    disabled={importingSeries || !selectedFolderId}
                    onClick={() => void handleStartNewClassWithSelectedSeries()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 text-xs font-semibold text-white hover:bg-[#5B21B6] disabled:opacity-50"
                  >
                    {importingSeries ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                    Start Live Class with Series
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Import PDF Modal */}
      {pdfModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEE2E2] text-rose-600">
                  <FileText className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-[#111B3C]">Import PDF into Live Class</h3>
                  <p className="text-xs text-[#64748B]">Attach saved PDF notes or a direct PDF URL to your live class</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPdfModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#64748B] hover:bg-[#F6F8FC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {pdfMartItems.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-[#111B3C]">1. Choose Saved PDF from PDF Mart</label>
                  <div className="mt-2 max-h-44 space-y-2 overflow-y-auto pr-1">
                    {pdfMartItems.map((pdf) => {
                      const selected = selectedPdfId === pdf.id && !customPdfUrl.trim();
                      return (
                        <button
                          key={pdf.id}
                          type="button"
                          onClick={() => {
                            setSelectedPdfId(pdf.id);
                            setCustomPdfTitle('');
                            setCustomPdfUrl('');
                          }}
                          className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition cursor-pointer ${
                            selected
                              ? 'border-rose-500 bg-rose-50/70 ring-1 ring-rose-500/25'
                              : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-[#111B3C]">{pdf.title}</div>
                            <div className="mt-0.5 text-xs text-[#64748B]">
                              {pdf.subject || 'Study Material'}{pdf.pageCount ? ` • ${pdf.pageCount} pages` : ''}
                            </div>
                          </div>
                          <span className="ml-3 shrink-0 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700">
                            PDF
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] p-3.5">
                <div className="text-xs font-bold text-[#111B3C]">
                  {pdfMartItems.length > 0 ? 'Or paste a direct PDF link' : 'Paste a direct PDF link'}
                </div>
                <div className="mt-2 space-y-2">
                  <input
                    type="text"
                    value={customPdfTitle}
                    onChange={(e) => setCustomPdfTitle(e.target.value)}
                    placeholder="PDF Title (e.g. Chapter 4 Revision Notes)"
                    className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs text-[#111B3C] outline-none focus:border-rose-500"
                  />
                  <input
                    type="url"
                    value={customPdfUrl}
                    onChange={(e) => setCustomPdfUrl(e.target.value)}
                    placeholder="https://...pdf"
                    className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs text-[#111B3C] outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              {importableSessions.length > 0 ? (
                <div>
                  <label className="block text-xs font-bold text-[#111B3C]">Target Live / Upcoming Class</label>
                  <select
                    value={pdfTargetSessionId}
                    onChange={(e) => setPdfTargetSessionId(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] px-3 text-xs font-semibold text-[#111B3C] outline-none focus:border-rose-500 focus:bg-white"
                  >
                    {importableSessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} ({s.status.toUpperCase()} · {s.questionCount} Qs)
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F6F8FC] p-4 text-center text-xs text-[#64748B]">
                  No live or upcoming class yet. Click <strong>Start instant class</strong> or <strong>Schedule class</strong> first.
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] px-5 py-3.5">
              <button
                type="button"
                onClick={() => {
                  setPdfModalOpen(false);
                  onNavigateTool('import_pdf');
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#111B3C] hover:bg-[#F6F8FC]"
              >
                <Upload className="h-3.5 w-3.5 text-rose-600" />
                Upload New PDF in PDF Mart
              </button>
              <button
                type="button"
                disabled={attachingPdf || !pdfTargetSessionId || (!selectedPdfId && (!customPdfTitle.trim() || !customPdfUrl.trim()))}
                onClick={() => void handleAttachPdfToSession()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {attachingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                Attach PDF &amp; Open Studio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

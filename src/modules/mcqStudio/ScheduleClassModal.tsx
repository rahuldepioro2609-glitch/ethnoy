import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  Radio,
  Shield,
  Users,
  Video,
  X,
  Youtube,
} from 'lucide-react';
import type { LiveStudioSessionItem, McqPdfMartItem, McqQuestionBankFolder } from './types';

export interface LiveStudioBatchOption {
  id: string;
  title: string;
  subject: string;
  enrolledCount?: number;
}

interface ScheduleClassModalProps {
  open: boolean;
  mode: 'create' | 'edit' | 'reschedule';
  initialSession?: LiveStudioSessionItem | null;
  teacherName: string;
  batches: LiveStudioBatchOption[];
  questionBankFolders: McqQuestionBankFolder[];
  pdfMartItems: McqPdfMartItem[];
  onClose: () => void;
  onSaved: (session: LiveStudioSessionItem, openStudioAfter?: boolean) => void;
}

const STEPS = [
  { id: 1, label: 'Class Details', short: 'Details' },
  { id: 2, label: 'Schedule', short: 'Schedule' },
  { id: 3, label: 'Teaching Material', short: 'Material' },
  { id: 4, label: 'Streaming Settings', short: 'Streaming' },
  { id: 5, label: 'Review & Confirm', short: 'Confirm' },
] as const;

const SUBJECT_PRESETS = [
  'Indian Polity',
  'Quantitative Aptitude',
  'General Science',
  'English Grammar',
  'Indian Geography',
  'Modern History',
  'Reasoning',
  'Current Affairs',
  'Physics',
  'Chemistry',
  'Biology',
  'General',
];

function extractYoutubeId(url: string): string | null {
  const m = url.trim().match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/live\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/);
  return m?.[1] ?? null;
}

function toLocalDateInput(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 30 * 60_000);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toLocalTimeInput(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 30 * 60_000);
  if (Number.isNaN(d.getTime())) return '17:00';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
}

export const ScheduleClassModal: React.FC<ScheduleClassModalProps> = ({
  open,
  mode,
  initialSession,
  teacherName,
  batches,
  questionBankFolders,
  pdfMartItems,
  onClose,
  onSaved,
}) => {
  const [step, setStep] = useState<number>(mode === 'reschedule' ? 2 : 1);

  // Step 1: Class Details
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Indian Polity');
  const [chapter, setChapter] = useState('');
  const [description, setDescription] = useState('');
  const [batchId, setBatchId] = useState<string>('');

  // Step 2: Schedule
  const [scheduleMode, setScheduleMode] = useState<'scheduled' | 'draft'>('scheduled');
  const [dateStr, setDateStr] = useState(() => toLocalDateInput(null));
  const [timeStr, setTimeStr] = useState(() => toLocalTimeInput(null));
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [recurringRule, setRecurringRule] = useState<'none' | 'daily' | 'weekdays' | 'weekly'>('none');

  // Step 3: Teaching Material
  const [questionBankFolderId, setQuestionBankFolderId] = useState<string>('');
  const [attachedPdfId, setAttachedPdfId] = useState<string>('');

  // Step 4: Streaming Settings
  const [streamMode, setStreamMode] = useState<'eltnoy_live' | 'youtube'>('eltnoy_live');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [accessMode, setAccessMode] = useState<'batch_only' | 'invite_code' | 'public_youtube'>('invite_code');
  const [maxConcurrentViewers, setMaxConcurrentViewers] = useState(60);
  const [recordingEnabled, setRecordingEnabled] = useState(true);
  const [allowChat, setAllowChat] = useState(true);
  const [allowPolls, setAllowPolls] = useState(true);

  // Submission & conflict state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [conflicts, setConflicts] = useState<Array<{ id: string; title: string; scheduledAt: string; durationMinutes: number }>>([]);

  useEffect(() => {
    if (!open) return;
    setError('');
    setConflicts([]);
    setStep(mode === 'reschedule' ? 2 : 1);

    if (initialSession && (mode === 'edit' || mode === 'reschedule')) {
      setTitle(initialSession.title || '');
      setSubject(initialSession.subject || 'General');
      setChapter(initialSession.chapter || '');
      setDescription(initialSession.description || '');
      setBatchId(initialSession.batchId || '');
      setScheduleMode(initialSession.scheduledAt ? 'scheduled' : 'draft');
      setDateStr(toLocalDateInput(initialSession.scheduledAt));
      setTimeStr(toLocalTimeInput(initialSession.scheduledAt));
      setDurationMinutes(initialSession.durationMinutes || 30);
      setTimezone(initialSession.timezone || 'Asia/Kolkata');
      setRecurringRule((initialSession.recurringRule as 'none' | 'daily' | 'weekdays' | 'weekly') || 'none');
      setQuestionBankFolderId('');
      setAttachedPdfId(initialSession.attachedPdfId || '');
      setStreamMode(initialSession.streamMode === 'youtube' ? 'youtube' : 'eltnoy_live');
      setYoutubeUrl(initialSession.youtubeUrl || '');
      setAccessMode(
        initialSession.accessMode === 'batch_only'
          ? 'batch_only'
          : initialSession.accessMode === 'public_youtube'
            ? 'public_youtube'
            : 'invite_code',
      );
      setMaxConcurrentViewers(initialSession.maxConcurrentViewers || 60);
      setRecordingEnabled(initialSession.recordingEnabled ?? true);
      setAllowChat(initialSession.allowChat ?? true);
      setAllowPolls(initialSession.allowPolls ?? true);
    } else {
      setTitle('');
      setSubject('Indian Polity');
      setChapter('');
      setDescription('');
      const defaultBatch = batches[0]?.id || '';
      setBatchId(defaultBatch);
      setScheduleMode('scheduled');
      setDateStr(toLocalDateInput(null));
      setTimeStr(toLocalTimeInput(null));
      setDurationMinutes(30);
      setTimezone('Asia/Kolkata');
      setRecurringRule('none');
      setQuestionBankFolderId('');
      setAttachedPdfId('');
      setStreamMode('eltnoy_live');
      setYoutubeUrl('');
      setAccessMode(defaultBatch ? 'batch_only' : 'invite_code');
      setMaxConcurrentViewers(60);
      setRecordingEnabled(true);
      setAllowChat(true);
      setAllowPolls(true);
    }
  }, [open, mode, initialSession, batches]);

  // Keep accessMode valid when batchId or streamMode changes
  useEffect(() => {
    if (streamMode === 'eltnoy_live' && accessMode === 'public_youtube') {
      setAccessMode(batchId ? 'batch_only' : 'invite_code');
    }
    if (accessMode === 'batch_only' && !batchId) {
      setAccessMode('invite_code');
    }
  }, [batchId, streamMode, accessMode]);

  const ytVideoId = useMemo(() => extractYoutubeId(youtubeUrl), [youtubeUrl]);
  const selectedBatch = useMemo(() => batches.find((b) => b.id === batchId) || null, [batches, batchId]);
  const selectedDeck = useMemo(
    () => questionBankFolders.find((f) => f.id === questionBankFolderId) || null,
    [questionBankFolders, questionBankFolderId],
  );
  const selectedPdf = useMemo(
    () => pdfMartItems.find((p) => p.id === attachedPdfId) || null,
    [pdfMartItems, attachedPdfId],
  );

  const computedScheduledAtIso = useMemo(() => {
    if (scheduleMode !== 'scheduled' || !dateStr || !timeStr) return null;
    const d = new Date(`${dateStr}T${timeStr}:00`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }, [scheduleMode, dateStr, timeStr]);

  if (!open) return null;

  const validateStep = (targetStep: number): string | null => {
    if (targetStep === 1) {
      if (title.trim().length < 3) return 'Enter a class title (at least 3 characters).';
      if (subject.trim().length < 2) return 'Enter a subject name.';
    }
    if (targetStep === 2 && scheduleMode === 'scheduled') {
      if (!dateStr || !timeStr) return 'Select both date and start time for the scheduled class.';
      if (!computedScheduledAtIso) return 'Invalid date or time selected.';
    }
    if (targetStep === 4) {
      if (streamMode === 'youtube' && !ytVideoId) {
        return 'Enter a valid YouTube Live URL (youtube.com/watch?v=..., youtube.com/live/..., or youtu.be/...).';
      }
      if (accessMode === 'batch_only' && !batchId) {
        return 'Select a batch in Step 1 or switch student access to Invite Code.';
      }
    }
    return null;
  };

  const handleNext = () => {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setStep((s) => Math.min(5, s + 1));
  };

  const handleSubmit = async (forceOverlap = false, openStudioAfter = false) => {
    for (const s of [1, 2, 4]) {
      const err = validateStep(s);
      if (err) {
        setStep(s);
        setError(err);
        return;
      }
    }
    setSubmitting(true);
    setError('');
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        subject: subject.trim(),
        chapter: chapter.trim(),
        description: description.trim(),
        batchId: batchId || null,
        scheduledAt: computedScheduledAtIso,
        durationMinutes,
        timezone,
        recurringRule,
        streamMode,
        accessMode,
        youtubeUrl: streamMode === 'youtube' ? youtubeUrl.trim() : null,
        maxConcurrentViewers,
        recordingEnabled,
        allowChat,
        allowPolls,
        attachedPdfId: attachedPdfId || null,
        forceOverlap,
      };
      if (mode === 'create' && questionBankFolderId) {
        payload.questionBankFolderId = questionBankFolderId;
      }

      const isEdit = (mode === 'edit' || mode === 'reschedule') && initialSession?.id;
      const endpoint = isEdit
        ? `/api/mcq-studio/live-lms/sessions/${encodeURIComponent(initialSession.id)}`
        : '/api/mcq-studio/live-lms/sessions';

      const res = await fetch(endpoint, {
        method: isEdit ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 409 && data.code === 'SCHEDULE_CONFLICT') {
        setConflicts(Array.isArray(data.conflicts) ? data.conflicts : []);
        setError(data.error || 'This class overlaps with another scheduled class.');
        return;
      }
      if (!res.ok) {
        setError(data.error || 'Unable to save class schedule.');
        return;
      }

      onSaved(data.session as LiveStudioSessionItem, openStudioAfter);
      onClose();
    } catch {
      setError('Network error while saving class schedule. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-class-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 sm:px-6">
          <div>
            <h2 id="schedule-class-title" className="text-lg font-bold text-[#111B3C]">
              {mode === 'reschedule'
                ? 'Reschedule Live Class'
                : mode === 'edit'
                  ? 'Edit Live Class'
                  : 'Schedule Live Class'}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Step {step} of {STEPS.length} — {STEPS[step - 1].label}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#64748B] transition-colors hover:bg-[#F6F8FC] hover:text-[#111B3C]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stepper */}
        <div className="border-b border-[#E2E8F0] bg-[#F6F8FC] px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-1">
            {STEPS.map((s, idx) => {
              const active = step === s.id;
              const done = step > s.id;
              return (
                <React.Fragment key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (s.id < step) {
                        setError('');
                        setStep(s.id);
                      }
                    }}
                    className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#6D28D9]/10 text-[#6D28D9]'
                        : done
                          ? 'text-[#10B981] hover:bg-white'
                          : 'text-[#64748B]'
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        active
                          ? 'bg-[#6D28D9] text-white'
                          : done
                            ? 'bg-[#10B981] text-white'
                            : 'border border-[#CBD5E1] bg-white text-[#64748B]'
                      }`}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : s.id}
                    </span>
                    <span className="hidden sm:inline">{s.short}</span>
                  </button>
                  {idx < STEPS.length - 1 && (
                    <div className={`h-0.5 flex-1 rounded-full ${done ? 'bg-[#10B981]' : 'bg-[#E2E8F0]'}`} />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div className="flex-1">
                <p className="font-medium">{error}</p>
                {conflicts.length > 0 && (
                  <div className="mt-2 space-y-1 text-xs text-rose-700">
                    {conflicts.map((c) => (
                      <div key={c.id} className="rounded-lg bg-white/80 px-2.5 py-1.5">
                        <span className="font-semibold">{c.title}</span> —{' '}
                        {new Date(c.scheduledAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}{' '}
                        ({c.durationMinutes} min)
                      </div>
                    ))}
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSubmit(true, false)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      Schedule anyway (allow overlap)
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 1: CLASS DETAILS */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  Class Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Indian Polity • Fundamental Rights"
                  className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#111B3C] outline-none transition-colors focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    Subject *
                  </label>
                  <input
                    type="text"
                    list="eltnoy-subject-presets"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., Indian Polity"
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                  />
                  <datalist id="eltnoy-subject-presets">
                    {SUBJECT_PRESETS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    Chapter / Topic
                  </label>
                  <input
                    type="text"
                    value={chapter}
                    onChange={(e) => setChapter(e.target.value)}
                    placeholder="e.g., Articles 12–35"
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    Target Batch
                  </label>
                  <select
                    value={batchId}
                    onChange={(e) => {
                      const next = e.target.value;
                      setBatchId(next);
                      if (next && accessMode === 'invite_code') setAccessMode('batch_only');
                    }}
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9]"
                  >
                    <option value="">No Batch (Invite Code / Open Class)</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title} ({b.subject})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    Educator
                  </label>
                  <input
                    type="text"
                    value={teacherName}
                    disabled
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] px-3.5 text-sm text-[#64748B]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  Class Description & Agenda
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Key topics, PYQs, or instructions students should read before joining..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                />
              </div>
            </div>
          )}

          {/* STEP 2: SCHEDULE */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setScheduleMode('scheduled')}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                    scheduleMode === 'scheduled'
                      ? 'border-[#6D28D9] bg-[#6D28D9]/5 text-[#111B3C]'
                      : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#CBD5E1]'
                  }`}
                >
                  <Calendar className={`h-5 w-5 ${scheduleMode === 'scheduled' ? 'text-[#6D28D9]' : 'text-[#64748B]'}`} />
                  <div>
                    <div className="text-sm font-semibold">Schedule Date & Time</div>
                    <div className="text-xs text-[#64748B]">Shows countdown & upcoming banner</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleMode('draft')}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                    scheduleMode === 'draft'
                      ? 'border-[#6D28D9] bg-[#6D28D9]/5 text-[#111B3C]'
                      : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#CBD5E1]'
                  }`}
                >
                  <Clock className={`h-5 w-5 ${scheduleMode === 'draft' ? 'text-[#6D28D9]' : 'text-[#64748B]'}`} />
                  <div>
                    <div className="text-sm font-semibold">Save as Draft</div>
                    <div className="text-xs text-[#64748B]">Prepare now, set time later</div>
                  </div>
                </button>
              </div>

              {scheduleMode === 'scheduled' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                      Date *
                    </label>
                    <input
                      type="date"
                      value={dateStr}
                      onChange={(e) => setDateStr(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                      Start Time *
                    </label>
                    <input
                      type="time"
                      value={timeStr}
                      onChange={(e) => setTimeStr(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9]"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    Duration (min)
                  </label>
                  <select
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9]"
                  >
                    {[15, 30, 45, 60, 90, 120, 180].map((m) => (
                      <option key={m} value={m}>
                        {m} minutes
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    Timezone
                  </label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9]"
                  >
                    <option value="Asia/Kolkata">IST (Asia/Kolkata)</option>
                    <option value="UTC">UTC</option>
                    <option value="Asia/Dubai">GST (Asia/Dubai)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    Recurring
                  </label>
                  <select
                    value={recurringRule}
                    onChange={(e) => setRecurringRule(e.target.value as 'none' | 'daily' | 'weekdays' | 'weekly')}
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9]"
                  >
                    <option value="none">Does not repeat</option>
                    <option value="daily">Daily</option>
                    <option value="weekdays">Mon–Fri</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: TEACHING MATERIAL */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    <Layers className="h-4 w-4 text-[#6D28D9]" />
                    Attach MCQ Deck (from your Question Bank)
                  </label>
                  {mode !== 'create' && (
                    <span className="text-[11px] text-[#64748B]">
                      Manage existing MCQs inside Live Studio
                    </span>
                  )}
                </div>
                {mode === 'create' ? (
                  questionBankFolders.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F6F8FC] p-4 text-center text-xs text-[#64748B]">
                      No saved MCQ decks found in your Question Bank yet. You can still schedule this class and add MCQs inside Live Studio.
                    </div>
                  ) : (
                    <select
                      value={questionBankFolderId}
                      onChange={(e) => setQuestionBankFolderId(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9]"
                    >
                      <option value="">None — I will add/load MCQs in Studio</option>
                      {questionBankFolders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} — {f.subject} ({f.questionCount} MCQs)
                        </option>
                      ))}
                    </select>
                  )
                ) : (
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] px-4 py-3 text-xs text-[#64748B]">
                    Current class has <strong className="text-[#111B3C]">{initialSession?.questionCount ?? 0}</strong> attached MCQs. Open Studio to add or reorder questions.
                  </div>
                )}
              </div>

              <div>
                <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  <FileText className="h-4 w-4 text-rose-500" />
                  Attach Study Material / PDF (from PDF Mart)
                </label>
                {pdfMartItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F6F8FC] p-4 text-center text-xs text-[#64748B]">
                    No PDFs uploaded in PDF Mart yet. Upload PDFs in the PDF Mart tab anytime.
                  </div>
                ) : (
                  <select
                    value={attachedPdfId}
                    onChange={(e) => setAttachedPdfId(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9]"
                  >
                    <option value="">No PDF attached</option>
                    {pdfMartItems.map((pdf) => (
                      <option key={pdf.id} value={pdf.id}>
                        {pdf.title} ({pdf.subject})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] p-3.5 text-xs text-[#64748B]">
                <span className="font-semibold text-[#111B3C]">Interactive Whiteboard & Screen Share:</span> Built directly into Live Studio — switch between MCQ Focus, Circle Cam, Split View, and Screen Share anytime during the class.
              </div>
            </div>
          )}

          {/* STEP 4: STREAMING SETTINGS */}
          {step === 4 && (
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  Streaming Platform
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setStreamMode('eltnoy_live')}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                      streamMode === 'eltnoy_live'
                        ? 'border-[#6D28D9] bg-[#6D28D9]/5'
                        : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                    }`}
                  >
                    <Radio className={`mt-0.5 h-5 w-5 shrink-0 ${streamMode === 'eltnoy_live' ? 'text-[#6D28D9]' : 'text-[#64748B]'}`} />
                    <div>
                      <div className="text-sm font-semibold text-[#111B3C]">ELTNOY Live Server</div>
                      <div className="mt-0.5 text-xs text-[#64748B]">
                        Direct browser broadcast (WHIP / LL-HLS), signed tokens & single-device lock.
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStreamMode('youtube')}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                      streamMode === 'youtube'
                        ? 'border-[#6D28D9] bg-[#6D28D9]/5'
                        : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                    }`}
                  >
                    <Youtube className={`mt-0.5 h-5 w-5 shrink-0 ${streamMode === 'youtube' ? 'text-rose-600' : 'text-[#64748B]'}`} />
                    <div>
                      <div className="text-sm font-semibold text-[#111B3C]">YouTube Live (Optional)</div>
                      <div className="mt-0.5 text-xs text-[#64748B]">
                        Embed an Unlisted or Public YouTube Live stream with synced live MCQs.
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {streamMode === 'youtube' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    YouTube Live URL *
                  </label>
                  <input
                    type="url"
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://www.youtube.com/live/..."
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9]"
                  />
                  {youtubeUrl.trim() && (
                    <p className={`mt-1.5 text-xs font-medium ${ytVideoId ? 'text-[#10B981]' : 'text-rose-600'}`}>
                      {ytVideoId ? `Valid YouTube stream detected (ID: ${ytVideoId})` : 'Enter a valid YouTube watch, live, or youtu.be link.'}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    Student Access
                  </label>
                  <select
                    value={accessMode}
                    onChange={(e) => setAccessMode(e.target.value as 'batch_only' | 'invite_code' | 'public_youtube')}
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9]"
                  >
                    <option value="batch_only" disabled={!batchId}>
                      Enrolled Batch Students Only {!batchId ? '(select batch in Step 1)' : ''}
                    </option>
                    <option value="invite_code">Invite Code Gated (Private Link)</option>
                    {streamMode === 'youtube' && (
                      <option value="public_youtube">Open / Public (YouTube Live)</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    Max Concurrent Viewers
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={250}
                    value={maxConcurrentViewers}
                    onChange={(e) => setMaxConcurrentViewers(Math.max(1, Math.min(250, Number(e.target.value) || 60)))}
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#111B3C] outline-none focus:border-[#6D28D9]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] px-3.5 py-3 text-xs font-medium text-[#111B3C]">
                  <input
                    type="checkbox"
                    checked={recordingEnabled}
                    onChange={(e) => setRecordingEnabled(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#6D28D9]"
                  />
                  <Video className="h-4 w-4 text-[#6D28D9]" />
                  Auto-record class
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] px-3.5 py-3 text-xs font-medium text-[#111B3C]">
                  <input
                    type="checkbox"
                    checked={allowChat}
                    onChange={(e) => setAllowChat(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#6D28D9]"
                  />
                  <MessageSquare className="h-4 w-4 text-[#6D28D9]" />
                  Student chat & doubts
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] px-3.5 py-3 text-xs font-medium text-[#111B3C]">
                  <input
                    type="checkbox"
                    checked={allowPolls}
                    onChange={(e) => setAllowPolls(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#6D28D9]"
                  />
                  <Users className="h-4 w-4 text-[#6D28D9]" />
                  Live MCQ polls
                </label>
              </div>
            </div>
          )}

          {/* STEP 5: REVIEW & CONFIRM */}
          {step === 5 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F6F8FC] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#6D28D9]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9]">
                      {subject}
                      {chapter ? ` • ${chapter}` : ''}
                    </span>
                    <h3 className="mt-2 text-base font-bold text-[#111B3C]">{title}</h3>
                    {description && <p className="mt-1 text-xs text-[#64748B]">{description}</p>}
                  </div>
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-[#10B981]" />
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-[#E2E8F0] pt-3.5 text-xs sm:grid-cols-2">
                  <div className="flex items-center gap-2 text-[#111B3C]">
                    <Calendar className="h-4 w-4 text-[#6D28D9]" />
                    <span>
                      {computedScheduledAtIso
                        ? new Date(computedScheduledAtIso).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })
                        : 'Saved as Draft (unscheduled)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[#111B3C]">
                    <Clock className="h-4 w-4 text-[#6D28D9]" />
                    <span>
                      {durationMinutes} min • {timezone}
                      {recurringRule !== 'none' ? ` • Repeats ${recurringRule}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[#111B3C]">
                    <BookOpen className="h-4 w-4 text-[#6D28D9]" />
                    <span>Batch: {selectedBatch ? selectedBatch.title : 'Invite Code / Standalone'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#111B3C]">
                    <Shield className="h-4 w-4 text-[#6D28D9]" />
                    <span>
                      {streamMode === 'youtube' ? 'YouTube Live' : 'ELTNOY Live Server'} •{' '}
                      {accessMode === 'batch_only'
                        ? 'Enrolled Batch Only'
                        : accessMode === 'public_youtube'
                          ? 'Public YouTube'
                          : 'Invite Code'}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-3 text-[11px] font-medium text-[#64748B]">
                  <span className="rounded-lg bg-white px-2.5 py-1 border border-[#E2E8F0]">
                    MCQ Deck: {selectedDeck ? `${selectedDeck.name} (${selectedDeck.questionCount})` : mode === 'create' ? 'None' : `${initialSession?.questionCount ?? 0} existing`}
                  </span>
                  <span className="rounded-lg bg-white px-2.5 py-1 border border-[#E2E8F0]">
                    PDF: {selectedPdf ? selectedPdf.title : 'None'}
                  </span>
                  <span className="rounded-lg bg-white px-2.5 py-1 border border-[#E2E8F0]">
                    Recording: {recordingEnabled ? 'Enabled' : 'Off'}
                  </span>
                  <span className="rounded-lg bg-white px-2.5 py-1 border border-[#E2E8F0]">
                    Chat: {allowChat ? 'On' : 'Off'} • Polls: {allowPolls ? 'On' : 'Off'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-white px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep((s) => s - 1) : onClose())}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#E2E8F0] px-4 text-sm font-semibold text-[#111B3C] transition-colors hover:bg-[#F6F8FC]"
          >
            {step > 1 ? (
              <>
                <ChevronLeft className="h-4 w-4" /> Back
              </>
            ) : (
              'Cancel'
            )}
          </button>

          <div className="flex items-center gap-2.5">
            {step < 5 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#6D28D9] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#5B21B6]"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit(false, false)}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#6D28D9] px-4 text-sm font-semibold text-[#6D28D9] transition-colors hover:bg-[#6D28D9]/5 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {mode === 'create' ? 'Save Schedule' : 'Update Class'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit(false, true)}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#6D28D9] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#5B21B6] disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save & Open Studio
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

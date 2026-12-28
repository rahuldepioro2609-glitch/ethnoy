import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  Bot,
  CheckCircle2,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { ApiError } from '../../api';
import {
  MENTOR_MODES,
  archiveMentorSession,
  createMentorSession,
  fetchMentorSessionDetail,
  fetchMentorSessions,
  formatBalaTalentError,
  sendMentorMessage,
  type AgeBand,
  type BalaTalentMentorMessage,
  type BalaTalentMentorProviderStatus,
  type BalaTalentMentorSession,
  type MentorMode,
} from './api';

export interface CareerMentorPanelProps {
  ageBand: AgeBand;
  initialPrompt?: string | null;
  onInitialPromptConsumed?: () => void;
}

const MENTOR_MODE_LABELS: Record<MentorMode, string> = {
  study_coach: 'Study Coach',
  career_mentor: 'Career Mentor',
  coding_hint: 'Coding Hint',
  exam_prep: 'Exam Prep',
};

const MENTOR_MODE_DESCRIPTIONS: Record<MentorMode, string> = {
  study_coach: 'Structured study plans, concept breakdowns, and revision routines.',
  career_mentor: 'Skill roadmaps, academic pathways, and learning goal planning.',
  coding_hint: 'Step-by-step algorithmic hints and debugging guidance without spoilers.',
  exam_prep: 'Topic strategy, practice pacing, and weak-area diagnostics.',
};

const QUICK_PROMPTS_BY_MODE: Record<MentorMode, string[]> = {
  study_coach: [
    'Create a 7-day revision plan for my weak topics.',
    'Explain time complexity with simple real-world analogies.',
    'Quiz me with 3 conceptual questions and check my reasoning.',
  ],
  career_mentor: [
    'Map out a 90-day skill roadmap for my target domain.',
    'Which core projects will strengthen my verified portfolio?',
    'How should I prioritize assessments vs. coding practice?',
  ],
  coding_hint: [
    'Give me a small hint without spoiling the full solution.',
    'Help me spot edge cases in my current approach.',
    'How can I optimize my O(n^2) solution to O(n log n)?',
  ],
  exam_prep: [
    'Build a 30-minute daily pacing strategy for upcoming exams.',
    'Summarize the highest-yield topics to revise first.',
    'How do I avoid careless mistakes under time pressure?',
  ],
};

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'No messages yet';
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatAgeGuardrailLabel(ageBand: AgeBand): string {
  return ageBand === 'adult_18_plus'
    ? '18+ Adult Career & Study Mode'
    : 'Youth-Safe Learning Mode (No Recruitment)';
}

export function CareerMentorPanel({ ageBand, initialPrompt, onInitialPromptConsumed }: CareerMentorPanelProps) {
  const [providerStatus, setProviderStatus] = useState<BalaTalentMentorProviderStatus | null>(null);
  const [sessions, setSessions] = useState<BalaTalentMentorSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [selectedSession, setSelectedSession] = useState<BalaTalentMentorSession | null>(null);
  const [messages, setMessages] = useState<BalaTalentMentorMessage[]>([]);

  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Session search & new session form
  const [sessionSearch, setSessionSearch] = useState('');
  const [newMode, setNewMode] = useState<MentorMode>('study_coach');
  const [newTitle, setNewTitle] = useState('');
  const [creatingSession, setCreatingSession] = useState(false);
  const [createStatus, setCreateStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const filteredSessions = useMemo(() => {
    const q = sessionSearch.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        MENTOR_MODE_LABELS[s.mode].toLowerCase().includes(q),
    );
  }, [sessions, sessionSearch]);

  // Composer & archive actions
  const [draftMessage, setDraftMessage] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [archivingSession, setArchivingSession] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{
    kind: 'error' | 'unavailable';
    message: string;
  } | null>(null);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    setListError(null);
    try {
      const res = await fetchMentorSessions();
      setSessions(res.sessions);
      setProviderStatus(res.providerStatus);
      setSelectedSessionId((current) => {
        if (current && res.sessions.some((s) => s.id === current)) return current;
        return res.sessions[0]?.id ?? null;
      });
    } catch (error) {
      setListError(formatBalaTalentError(error));
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  const loadSessionDetail = useCallback(async (sessionId: string) => {
    setLoadingDetail(true);
    setDetailError(null);
    setSendFeedback(null);
    try {
      const detail = await fetchMentorSessionDetail(sessionId);
      setSelectedSession(detail.session);
      setMessages(detail.messages);
      setProviderStatus(detail.providerStatus);
    } catch (error) {
      setDetailError(formatBalaTalentError(error));
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    const trimmed = initialPrompt?.trim();
    if (!trimmed) return;
    setDraftMessage(trimmed);
    setNewTitle((prev) => (prev.trim() ? prev : trimmed.slice(0, 160)));
    onInitialPromptConsumed?.();
  }, [initialPrompt, onInitialPromptConsumed]);

  useEffect(() => {
    if (!selectedSessionId) {
      setSelectedSession(null);
      setMessages([]);
      return;
    }
    void loadSessionDetail(selectedSessionId);
  }, [selectedSessionId, loadSessionDetail]);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (trimmed.length < 2) {
      setCreateStatus({ kind: 'error', message: 'Please enter a session title (at least 2 characters).' });
      return;
    }
    setCreatingSession(true);
    setCreateStatus(null);
    try {
      const { session } = await createMentorSession({ mode: newMode, title: trimmed });
      setSessions((prev) => [session, ...prev]);
      setSelectedSessionId(session.id);
      setSelectedSession(session);
      setMessages([]);
      setNewTitle('');
      setCreateStatus({
        kind: 'success',
        message: `Created ${MENTOR_MODE_LABELS[session.mode]} session "${session.title}".`,
      });
    } catch (error) {
      setCreateStatus({ kind: 'error', message: formatBalaTalentError(error) });
    } finally {
      setCreatingSession(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession || selectedSession.status === 'archived') return;
    const trimmed = draftMessage.trim();
    if (!trimmed) return;

    setSendingMessage(true);
    setSendFeedback(null);
    try {
      const res = await sendMentorMessage(selectedSession.id, { content: trimmed });
      setSelectedSession(res.session);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      setSessions((prev) =>
        prev.map((item) => (item.id === res.session.id ? res.session : item)),
      );
      setDraftMessage('');
    } catch (error) {
      const isUnavailable =
        error instanceof ApiError &&
        (error.code === 'AI_UNAVAILABLE' || error.status === 503);
      setSendFeedback({
        kind: isUnavailable ? 'unavailable' : 'error',
        message: formatBalaTalentError(error),
      });
    } finally {
      setSendingMessage(false);
    }
  };

  const handleArchiveSession = async () => {
    if (!selectedSession || selectedSession.status === 'archived') return;
    setArchivingSession(true);
    setSendFeedback(null);
    try {
      const { session } = await archiveMentorSession(selectedSession.id);
      setSelectedSession(session);
      setSessions((prev) => prev.map((item) => (item.id === session.id ? session : item)));
    } catch (error) {
      setSendFeedback({ kind: 'error', message: formatBalaTalentError(error) });
    } finally {
      setArchivingSession(false);
    }
  };

  const isYouthSafeMode = ageBand !== 'adult_18_plus';
  const isArchived = selectedSession?.status === 'archived';

  return (
    <section aria-labelledby="bt-mentor-heading" className="space-y-4">
      {/* Header & Honest Provider / Youth-Safety Status */}
      <div className="rounded-2xl border border-[#D0D7DE] bg-white p-5 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#2EB4F0] text-white shadow-xs">
              <Bot className="h-5 w-5" />
            </span>
            <div>
              <h2 id="bt-mentor-heading" className="text-base font-black text-[#1F2328] dark:text-white">
                AI Career Mentor &amp; Study Coach
              </h2>
              <p className="text-xs text-[#656D76] dark:text-[#8B949E]">
                Always available for verified BalaTalent accounts. Server-enforced youth safety and 30-turn daily quota.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                isYouthSafeMode
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border border-[#2EB4F0]/30 bg-[#2EB4F0]/10 text-[#0969DA] dark:text-[#2EB4F0]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {formatAgeGuardrailLabel(ageBand)}
            </span>

            {providerStatus && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                  providerStatus.configured
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {providerStatus.configured
                  ? `Gemini Live (${providerStatus.model})`
                  : 'AI Provider Not Configured'}
              </span>
            )}

            <button
              type="button"
              onClick={() => void loadSessions()}
              disabled={loadingSessions}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D7DE] bg-white px-3 py-1 text-xs font-semibold text-[#1F2328] hover:bg-[#F6F8FA] disabled:opacity-50 dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#E6EDF3] dark:hover:bg-[#22272E]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingSessions ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {/* ADR-004 Honest Degraded-Mode Banner */}
        {providerStatus && !providerStatus.configured && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-950"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <strong className="font-bold">Live Gemini AI is currently unconfigured on this server.</strong>{' '}
              You can create, browse, and archive study sessions now, but sending a message will return an honest{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">503 AI_UNAVAILABLE</code>{' '}
              status until <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">GEMINI_API_KEY</code>{' '}
              is configured by the platform administrator. BalaTalent never fabricates synthetic AI answers.
            </div>
          </div>
        )}

        {isYouthSafeMode && (
          <p className="mt-3 rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] px-3.5 py-2 text-[11px] leading-5 text-[#656D76] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#8B949E]">
            <strong className="text-[#1F2328] dark:text-white">Youth-Safety Guardrail:</strong> Your current profile is in{' '}
            <strong className="text-[#1F2328] dark:text-white">{formatAgeGuardrailLabel(ageBand)}</strong>. The AI Mentor provides study planning, concept explanations,
            coding hints, and exam prep only — employer outreach, job applications, and external recruitment links are disabled.
          </p>
        )}
      </div>

      {listError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{listError}</span>
        </div>
      )}

      {/* Main Split Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: New Session & Session List */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-[#D0D7DE] bg-white p-5 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]">
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="h-4 w-4 text-[#2EB4F0]" />
              <h3 className="text-sm font-black text-[#1F2328] dark:text-white">Start New Mentor Session</h3>
            </div>

            {createStatus && (
              <div
                role={createStatus.kind === 'error' ? 'alert' : 'status'}
                className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                  createStatus.kind === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'border-red-200 bg-red-50 text-red-900 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-200'
                }`}
              >
                {createStatus.kind === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                )}
                <span>{createStatus.message}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleCreateSession(e)} className="mt-4 space-y-3">
              <div>
                <label htmlFor="bt-mentor-mode" className="block text-xs font-bold text-[#1F2328] dark:text-[#E6EDF3]">
                  Coaching Mode
                </label>
                <select
                  id="bt-mentor-mode"
                  value={newMode}
                  onChange={(e) => setNewMode(e.target.value as MentorMode)}
                  className="mt-1 w-full rounded-lg border border-[#D0D7DE] bg-white px-3 py-2 text-xs font-medium text-[#1F2328] focus:border-[#2EB4F0] focus:outline-none focus:ring-2 focus:ring-[#2EB4F0]/25 dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#E6EDF3]"
                >
                  {MENTOR_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {MENTOR_MODE_LABELS[mode]}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[#656D76] dark:text-[#8B949E]">{MENTOR_MODE_DESCRIPTIONS[newMode]}</p>
              </div>

              <div>
                <label htmlFor="bt-mentor-title" className="block text-xs font-bold text-[#1F2328] dark:text-[#E6EDF3]">
                  Session Topic / Title
                </label>
                <input
                  id="bt-mentor-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Dynamic Programming Revision Plan"
                  className="mt-1 w-full rounded-lg border border-[#D0D7DE] bg-white px-3 py-2 text-xs text-[#1F2328] placeholder:text-[#8B949E] focus:border-[#2EB4F0] focus:outline-none focus:ring-2 focus:ring-[#2EB4F0]/25 dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#E6EDF3]"
                />
              </div>

              <button
                type="submit"
                disabled={creatingSession}
                className="w-full rounded-lg bg-[#2EB4F0] px-4 py-2 text-xs font-bold text-white hover:bg-[#1A9CD6] disabled:opacity-50"
              >
                {creatingSession ? 'Creating…' : 'Create Mentor Session'}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-[#D0D7DE] bg-white p-5 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
                Your Sessions ({sessions.length})
              </h3>
            </div>

            {sessions.length > 0 && (
              <div className="relative mt-3">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#656D76] dark:text-[#8B949E]" />
                <input
                  type="search"
                  value={sessionSearch}
                  onChange={(e) => setSessionSearch(e.target.value)}
                  placeholder="Search sessions…"
                  aria-label="Search mentor sessions"
                  className="w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] py-1.5 pl-8 pr-3 text-xs text-[#1F2328] placeholder:text-[#8B949E] focus:border-[#2EB4F0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2EB4F0]/25 dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#E6EDF3] dark:focus:bg-[#1C2128]"
                />
              </div>
            )}

            {loadingSessions && sessions.length === 0 ? (
              <p className="mt-3 text-xs text-[#656D76] dark:text-[#8B949E]">Loading sessions…</p>
            ) : sessions.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-[#D0D7DE] bg-[#F6F8FA] p-4 text-center text-xs text-[#656D76] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#8B949E]">
                No mentor sessions yet. Start one above to organize your study or career questions.
              </p>
            ) : filteredSessions.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-[#D0D7DE] bg-[#F6F8FA] p-4 text-center text-xs text-[#656D76] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#8B949E]">
                No sessions match &ldquo;{sessionSearch.trim()}&rdquo;.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {filteredSessions.map((session) => {
                  const active = session.id === selectedSessionId;
                  return (
                    <li key={session.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedSessionId(session.id)}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          active
                            ? 'border-[#2EB4F0] bg-[#2EB4F0]/10 shadow-xs'
                            : 'border-[#D0D7DE] bg-white hover:bg-[#F6F8FA] dark:border-[#2D333B] dark:bg-[#1C2128] dark:hover:bg-[#22272E]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-[#1F2328] dark:text-white">
                            {session.title}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              session.status === 'active'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-200 text-slate-700 dark:bg-[#2D333B] dark:text-[#8B949E]'
                            }`}
                          >
                            {session.status}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                          <span className="font-semibold text-[#0969DA] dark:text-[#2EB4F0]">
                            {MENTOR_MODE_LABELS[session.mode]}
                          </span>
                          <span>
                            {session.messageCount} {session.messageCount === 1 ? 'msg' : 'msgs'} ·{' '}
                            {formatTimestamp(session.lastMessageAt)}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right Column: Active Session Transcript & Composer */}
        <div className="flex flex-col rounded-2xl border border-[#D0D7DE] bg-white shadow-xs dark:border-[#2D333B] dark:bg-[#161B22] lg:col-span-8">
          {!selectedSession ? (
            <div className="grid flex-1 place-items-center p-10 text-center">
              <div className="max-w-sm space-y-2">
                <Bot className="mx-auto h-10 w-10 text-[#8B949E]" />
                <h3 className="text-sm font-black text-[#1F2328] dark:text-white">Select or Create a Session</h3>
                <p className="text-xs leading-5 text-[#656D76] dark:text-[#8B949E]">
                  Choose an existing AI Mentor session on the left, or start a new one to ask study, coding, or career-planning questions.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D0D7DE] px-5 py-4 dark:border-[#2D333B]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-sm font-black text-[#1F2328] dark:text-white">
                      {selectedSession.title}
                    </h3>
                    <span className="rounded-full border border-[#2EB4F0]/30 bg-[#2EB4F0]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#0969DA] dark:text-[#2EB4F0]">
                      {MENTOR_MODE_LABELS[selectedSession.mode]}
                    </span>
                    <span className="rounded-full bg-[#F6F8FA] px-2.5 py-0.5 text-[10px] font-semibold text-[#656D76] dark:bg-[#1C2128] dark:text-[#8B949E]">
                      {formatAgeGuardrailLabel(selectedSession.ageBandSnapshot)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                    {selectedSession.messageCount} recorded messages · Updated {formatTimestamp(selectedSession.updatedAt)}
                  </p>
                </div>

                {selectedSession.status === 'active' ? (
                  <button
                    type="button"
                    onClick={() => void handleArchiveSession()}
                    disabled={archivingSession}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D7DE] bg-white px-3 py-1.5 text-xs font-semibold text-[#1F2328] hover:bg-[#F6F8FA] disabled:opacity-50 dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#E6EDF3] dark:hover:bg-[#22272E]"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    {archivingSession ? 'Archiving…' : 'Archive Session'}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-3 py-1 text-[11px] font-bold text-slate-700 dark:bg-[#2D333B] dark:text-[#8B949E]">
                    <Archive className="h-3 w-3" /> Archived (Read-Only)
                  </span>
                )}
              </div>

              {/* Transcript Area */}
              <div className="flex-1 space-y-3 overflow-y-auto p-5 min-h-[320px] max-h-[480px]">
                {detailError && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-200"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                    <span>{detailError}</span>
                  </div>
                )}

                {loadingDetail ? (
                  <p className="text-xs text-[#656D76] dark:text-[#8B949E]">Loading conversation history…</p>
                ) : messages.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#D0D7DE] bg-[#F6F8FA] p-6 text-center dark:border-[#2D333B] dark:bg-[#1C2128]">
                    <p className="text-xs font-medium text-[#656D76] dark:text-[#8B949E]">
                      No messages in this session yet. Pick a quick starter or ask your own question below.
                    </p>
                    {!isArchived && (
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        {QUICK_PROMPTS_BY_MODE[selectedSession.mode].map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            onClick={() => setDraftMessage(prompt)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#D0D7DE] bg-white px-3 py-1.5 text-[11px] font-medium text-[#1F2328] transition hover:border-[#2EB4F0] hover:text-[#0969DA] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#E6EDF3] dark:hover:border-[#2EB4F0] dark:hover:text-[#2EB4F0]"
                          >
                            <Sparkles className="h-3 w-3 shrink-0 text-[#2EB4F0]" />
                            <span>{prompt}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    return (
                      <article
                        key={msg.id}
                        className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                      >
                        {!isUser && (
                          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#2EB4F0] text-white">
                            <Bot className="h-4 w-4" />
                          </span>
                        )}
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-6 ${
                            isUser
                              ? 'bg-[#2EB4F0] text-white'
                              : 'border border-[#D0D7DE] bg-[#F6F8FA] text-[#1F2328] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#E6EDF3]'
                          }`}
                        >
                          <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                          <div
                            className={`mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] ${
                              isUser ? 'text-white/80' : 'text-[#656D76] dark:text-[#8B949E]'
                            }`}
                          >
                            <span>{formatTimestamp(msg.createdAt)}</span>
                            {!isUser && msg.modelName && (
                              <span className="font-mono">
                                · {msg.provider}/{msg.modelName}
                              </span>
                            )}
                            {!isUser && msg.outputTokens !== null && (
                              <span>· {msg.outputTokens} tok</span>
                            )}
                          </div>
                        </div>
                        {isUser && (
                          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#D0D7DE] text-[#1F2328] dark:bg-[#2D333B] dark:text-[#E6EDF3]">
                            <User className="h-4 w-4" />
                          </span>
                        )}
                      </article>
                    );
                  })
                )}
              </div>

              {/* Composer */}
              <div className="border-t border-[#D0D7DE] p-4 space-y-3 dark:border-[#2D333B]">
                {sendFeedback && (
                  <div
                    role="alert"
                    className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                      sendFeedback.kind === 'unavailable'
                        ? 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200'
                        : 'border-red-200 bg-red-50 text-red-900 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-200'
                    }`}
                  >
                    {sendFeedback.kind === 'unavailable' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    )}
                    <span>{sendFeedback.message}</span>
                  </div>
                )}

                {isArchived ? (
                  <p className="rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] px-3.5 py-2.5 text-xs text-[#656D76] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#8B949E]">
                    This session is archived and read-only. Create a new session on the left to continue.
                  </p>
                ) : (
                  <form onSubmit={(e) => void handleSendMessage(e)} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="bt-mentor-message" className="text-xs font-bold text-[#1F2328] dark:text-[#E6EDF3]">
                        Your Question
                      </label>
                      <span className="text-[11px] text-[#656D76] dark:text-[#8B949E]">
                        Enter to send · Shift+Enter for newline · {draftMessage.length}/4000
                      </span>
                    </div>
                    <textarea
                      id="bt-mentor-message"
                      rows={3}
                      maxLength={4000}
                      value={draftMessage}
                      disabled={sendingMessage}
                      onChange={(e) => setDraftMessage(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          if (!sendingMessage && draftMessage.trim()) {
                            void handleSendMessage(e as unknown as React.FormEvent);
                          }
                        }
                      }}
                      placeholder="Ask for a study plan, concept explanation, coding hint, or exam strategy…"
                      className="w-full rounded-xl border border-[#D0D7DE] bg-white px-3.5 py-2.5 text-xs text-[#1F2328] placeholder:text-[#8B949E] focus:border-[#2EB4F0] focus:outline-none focus:ring-2 focus:ring-[#2EB4F0]/25 disabled:bg-[#F6F8FA] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#E6EDF3] dark:disabled:bg-[#161B22]"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#656D76] dark:text-[#8B949E]">
                        {providerStatus?.viaEgressProxy
                          ? 'Routed via verified server egress proxy.'
                          : 'Routed via server-side Gemini API client.'}
                      </span>
                      <button
                        type="submit"
                        disabled={sendingMessage || !draftMessage.trim()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2EB4F0] px-4 py-2 text-xs font-bold text-white hover:bg-[#1A9CD6] disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {sendingMessage ? 'Sending…' : 'Send Message'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

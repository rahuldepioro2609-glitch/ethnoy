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
  ageBand?: AgeBand;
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
  career_mentor: 'Skill roadmaps, resume tips, interview prep, and career planning.',
  coding_hint: 'Step-by-step algorithmic hints and debugging guidance.',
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
    'How can I improve my resume for tech internships?',
    'Give me 5 common interview questions for my role.',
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

export function CareerMentorPanel({ initialPrompt, onInitialPromptConsumed }: CareerMentorPanelProps) {
  const [providerStatus, setProviderStatus] = useState<BalaTalentMentorProviderStatus | null>(null);
  const [sessions, setSessions] = useState<BalaTalentMentorSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [selectedSession, setSelectedSession] = useState<BalaTalentMentorSession | null>(null);
  const [messages, setMessages] = useState<BalaTalentMentorMessage[]>([]);

  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [sessionSearch, setSessionSearch] = useState('');
  const [newMode, setNewMode] = useState<MentorMode>('career_mentor');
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
        message: `Started "${session.title}".`,
      });
    } catch (error) {
      setCreateStatus({ kind: 'error', message: formatBalaTalentError(error) });
    } finally {
      setCreatingSession(false);
    }
  };

  const sendPrompt = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    if (selectedSession && selectedSession.status === 'archived') return;

    setSendingMessage(true);
    setSendFeedback(null);
    try {
      let targetSession = selectedSession;
      if (!targetSession) {
        const autoTitle = trimmed.length >= 2 ? trimmed.slice(0, 80) : 'AI Assistant Chat';
        const { session } = await createMentorSession({ mode: newMode, title: autoTitle });
        targetSession = session;
        setSessions((prev) => [session, ...prev]);
        setSelectedSessionId(session.id);
        setSelectedSession(session);
        setMessages([]);
      }

      const res = await sendMentorMessage(targetSession.id, { content: trimmed });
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

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendPrompt(draftMessage);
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

  const activeMode = selectedSession?.mode ?? newMode;
  const isArchived = selectedSession?.status === 'archived';

  return (
    <section aria-labelledby="bt-mentor-heading" className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black text-white shadow-xs dark:bg-white dark:text-black">
              <Bot className="h-5 w-5" />
            </span>
            <div>
              <h2 id="bt-mentor-heading" className="text-base font-black text-black dark:text-white">
                AI Career Assistant
              </h2>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                Ask anything about jobs, resumes, coding, interviews, or study plans.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {providerStatus && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${
                  providerStatus.configured
                    ? 'border-neutral-300 bg-neutral-100 text-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white'
                    : 'border-amber-400/50 bg-amber-500/10 text-amber-900 dark:text-amber-200'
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
              onClick={() => {
                setSelectedSessionId(null);
                setSelectedSession(null);
                setMessages([]);
                setSendFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-black px-3 py-1.5 text-xs font-bold text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" /> New Chat
            </button>

            <button
              type="button"
              onClick={() => void loadSessions()}
              disabled={loadingSessions}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:border-black disabled:opacity-50 dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:hover:border-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingSessions ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {/* Honest Degraded-Mode Banner */}
        {providerStatus && !providerStatus.configured && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-400/50 bg-amber-500/10 px-4 py-3 text-xs leading-5 text-amber-950 dark:text-amber-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <strong className="font-bold">Live Gemini AI is currently unconfigured on this server.</strong>{' '}
              Configure <code className="rounded bg-black/10 px-1 py-0.5 font-mono text-[11px] dark:bg-white/10">GEMINI_API_KEY</code>{' '}
              on the server to enable AI replies.
            </div>
          </div>
        )}
      </div>

      {listError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-400/50 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-900 dark:text-red-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{listError}</span>
        </div>
      )}

      {/* Main Split Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Mode & Sessions */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="h-4 w-4 text-black dark:text-white" />
              <h3 className="text-sm font-black text-black dark:text-white">Start New Chat</h3>
            </div>

            {createStatus && (
              <div
                role={createStatus.kind === 'error' ? 'alert' : 'status'}
                className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                  createStatus.kind === 'success'
                    ? 'border-neutral-300 bg-neutral-100 text-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white'
                    : 'border-red-400/50 bg-red-500/10 text-red-900 dark:text-red-200'
                }`}
              >
                {createStatus.kind === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                )}
                <span>{createStatus.message}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleCreateSession(e)} className="mt-4 space-y-3">
              <div>
                <label htmlFor="bt-mentor-mode" className="block text-xs font-bold text-black dark:text-neutral-200">
                  Assistant Mode
                </label>
                <select
                  id="bt-mentor-mode"
                  value={newMode}
                  onChange={(e) => setNewMode(e.target.value as MentorMode)}
                  className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-xs font-medium text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                >
                  {MENTOR_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {MENTOR_MODE_LABELS[mode]}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-neutral-600 dark:text-neutral-400">{MENTOR_MODE_DESCRIPTIONS[newMode]}</p>
              </div>

              <div>
                <label htmlFor="bt-mentor-title" className="block text-xs font-bold text-black dark:text-neutral-200">
                  Topic / Title
                </label>
                <input
                  id="bt-mentor-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Frontend Interview Prep"
                  className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-xs text-black placeholder:text-neutral-500 focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                />
              </div>

              <button
                type="submit"
                disabled={creatingSession}
                className="w-full rounded-lg bg-black px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
              >
                {creatingSession ? 'Creating…' : 'Create Chat'}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                Your Chats ({sessions.length})
              </h3>
            </div>

            {sessions.length > 0 && (
              <div className="relative mt-3">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                <input
                  type="search"
                  value={sessionSearch}
                  onChange={(e) => setSessionSearch(e.target.value)}
                  placeholder="Search chats…"
                  aria-label="Search chats"
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-100 py-1.5 pl-8 pr-3 text-xs text-black placeholder:text-neutral-500 focus:border-black focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                />
              </div>
            )}

            {loadingSessions && sessions.length === 0 ? (
              <p className="mt-3 text-xs text-neutral-600 dark:text-neutral-400">Loading chats…</p>
            ) : sessions.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-neutral-200 bg-neutral-100 p-4 text-center text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-400">
                No chats yet. Type your first question on the right to start immediately.
              </p>
            ) : filteredSessions.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-neutral-200 bg-neutral-100 p-4 text-center text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-400">
                No chats match &ldquo;{sessionSearch.trim()}&rdquo;.
              </p>
            ) : (
              <ul className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {filteredSessions.map((session) => {
                  const active = session.id === selectedSessionId;
                  return (
                    <li key={session.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedSessionId(session.id)}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          active
                            ? 'border-black bg-neutral-100 shadow-xs dark:border-white dark:bg-[#141414]'
                            : 'border-neutral-200 bg-white hover:bg-neutral-50 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:hover:bg-[#141414]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-black dark:text-white">
                            {session.title}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              session.status === 'active'
                                ? 'bg-black text-white dark:bg-white dark:text-black'
                                : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-400'
                            }`}
                          >
                            {session.status}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                          <span className="font-semibold text-black dark:text-neutral-200">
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

        {/* Right Column: Instant Chat Transcript & Composer */}
        <div className="flex flex-col rounded-2xl border border-neutral-200 bg-white shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A] lg:col-span-8">
          {/* Thread Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-sm font-black text-black dark:text-white">
                  {selectedSession ? selectedSession.title : 'New AI Assistant Chat'}
                </h3>
                <span className="rounded-full border border-neutral-300 bg-neutral-100 px-2.5 py-0.5 text-[10px] font-bold text-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white">
                  {MENTOR_MODE_LABELS[activeMode]}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
                {selectedSession
                  ? `${selectedSession.messageCount} messages · Updated ${formatTimestamp(selectedSession.updatedAt)}`
                  : 'Just type a message below or click a quick starter to begin.'}
              </p>
            </div>

            {selectedSession &&
              (selectedSession.status === 'active' ? (
                <button
                  type="button"
                  onClick={() => void handleArchiveSession()}
                  disabled={archivingSession}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:border-black disabled:opacity-50 dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:hover:border-white"
                >
                  <Archive className="h-3.5 w-3.5" />
                  {archivingSession ? 'Archiving…' : 'Archive'}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-neutral-200 px-3 py-1 text-[11px] font-bold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-400">
                  <Archive className="h-3 w-3" /> Archived (Read-Only)
                </span>
              ))}
          </div>

          {/* Transcript Area */}
          <div className="min-h-[320px] max-h-[480px] flex-1 space-y-3 overflow-y-auto p-5">
            {detailError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-red-400/50 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-900 dark:text-red-200"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                <span>{detailError}</span>
              </div>
            )}

            {loadingDetail ? (
              <p className="text-xs text-neutral-600 dark:text-neutral-400">Loading conversation history…</p>
            ) : messages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-6 text-center dark:border-neutral-800 dark:bg-[#141414]">
                <Bot className="mx-auto h-8 w-8 text-black dark:text-white" />
                <p className="mt-2 text-xs font-bold text-black dark:text-white">
                  How can I help you today?
                </p>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  Pick a quick starter below or type your own question.
                </p>
                {!isArchived && (
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {QUICK_PROMPTS_BY_MODE[activeMode].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={sendingMessage}
                        onClick={() => void sendPrompt(prompt)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-3 py-1.5 text-[11px] font-medium text-black transition hover:border-black disabled:opacity-50 dark:border-neutral-700 dark:bg-[#0A0A0A] dark:text-white dark:hover:border-white"
                      >
                        <Sparkles className="h-3 w-3 shrink-0" />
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
                      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-black text-white dark:bg-white dark:text-black">
                        <Bot className="h-4 w-4" />
                      </span>
                    )}
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-6 ${
                        isUser
                          ? 'bg-black text-white dark:bg-white dark:text-black'
                          : 'border border-neutral-200 bg-neutral-100 text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-100'
                      }`}
                    >
                      <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                      <div
                        className={`mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] ${
                          isUser ? 'opacity-75' : 'text-neutral-500 dark:text-neutral-400'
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
                      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-neutral-300 bg-neutral-100 text-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white">
                        <User className="h-4 w-4" />
                      </span>
                    )}
                  </article>
                );
              })
            )}
          </div>

          {/* Composer */}
          <div className="space-y-3 border-t border-neutral-200 p-4 dark:border-neutral-800">
            {sendFeedback && (
              <div
                role="alert"
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  sendFeedback.kind === 'unavailable'
                    ? 'border-amber-400/50 bg-amber-500/10 text-amber-950 dark:text-amber-200'
                    : 'border-red-400/50 bg-red-500/10 text-red-900 dark:text-red-200'
                }`}
              >
                {sendFeedback.kind === 'unavailable' ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                )}
                <span>{sendFeedback.message}</span>
              </div>
            )}

            {isArchived ? (
              <p className="rounded-xl border border-neutral-200 bg-neutral-100 px-3.5 py-2.5 text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-400">
                This chat is archived and read-only. Click <strong>New Chat</strong> above to start a fresh conversation.
              </p>
            ) : (
              <form onSubmit={(e) => void handleSendMessage(e)} className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="bt-mentor-message" className="text-xs font-bold text-black dark:text-neutral-200">
                    Your Question
                  </label>
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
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
                        void sendPrompt(draftMessage);
                      }
                    }
                  }}
                  placeholder="Ask for a study plan, resume feedback, coding hint, or career advice…"
                  className="w-full rounded-xl border border-neutral-200 bg-neutral-100 px-3.5 py-2.5 text-xs text-black placeholder:text-neutral-500 focus:border-black focus:bg-white focus:outline-none disabled:opacity-60 dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="submit"
                    disabled={sendingMessage || !draftMessage.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-black px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {sendingMessage ? 'Sending…' : 'Send Message'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

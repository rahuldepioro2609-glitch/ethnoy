import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleDot,
  Clock,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  Radio,
  Sparkles,
  Square,
  Trash2,
  Tv,
  Video,
  VideoOff,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../../api';
import {
  MCQ_RECHARGE_PACKS,
  type McqAttemptResult,
  type McqQuestionInput,
  type McqQuestionView,
  type McqSessionDetail,
  type McqSessionSummary,
  type McqTestSeriesSummary,
  type McqWallet,
} from './types';

interface McqStudioPageProps {
  onHome: () => void;
  onLogin: () => void;
  loggedInUser: { name: string; role: string; id: string } | null;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function buildYouTubeEmbedSrc(videoId: string): string {
  const host = ['www', 'youtube-nocookie', 'com'].join('.');
  return `https://${host}/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`;
}

function parseBulkQuestions(raw: string): McqQuestionInput[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const parsed: McqQuestionInput[] = [];
  for (const line of lines) {
    const parts = line.split('|').map((p) => p.trim());
    if (parts.length < 6) continue;
    const [questionText, optA, optB, optC, optD, correctRaw, explanation = ''] = parts;
    const num = Number(correctRaw);
    const letterIdx = OPTION_LETTERS.indexOf(correctRaw.toUpperCase());
    const correctIndex = Number.isInteger(num) && num >= 1 && num <= 4
      ? num - 1
      : letterIdx >= 0 && letterIdx < 4
        ? letterIdx
        : 0;
    parsed.push({
      questionText,
      options: [optA, optB, optC, optD].filter(Boolean),
      correctIndex,
      explanation,
    });
  }
  return parsed;
}

export const McqStudioPage: React.FC<McqStudioPageProps> = ({
  onHome,
  onLogin,
  loggedInUser,
}) => {
  const [tab, setTab] = useState<'catalog' | 'teacher' | 'viewer' | 'test'>('catalog');
  const [sessions, setSessions] = useState<McqSessionSummary[]>([]);
  const [testSeriesList, setTestSeriesList] = useState<McqTestSeriesSummary[]>([]);
  const [mySessions, setMySessions] = useState<McqSessionSummary[]>([]);
  const [wallet, setWallet] = useState<McqWallet | null>(null);
  const [activeSession, setActiveSession] = useState<McqSessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Builder state
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('General Knowledge');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [description, setDescription] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [draftQuestions, setDraftQuestions] = useState<McqQuestionInput[]>([
    {
      questionText: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      explanation: '',
    },
  ]);

  // Note attach state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteUrl, setNoteUrl] = useState('');
  const [notePriceInr, setNotePriceInr] = useState('49');
  const [endSeriesPriceInr, setEndSeriesPriceInr] = useState('0');

  // Recharge modal
  const [showRecharge, setShowRecharge] = useState(false);
  const [selectedPack, setSelectedPack] = useState<string>('PACK_199_30H');
  const [utrInput, setUtrInput] = useState('');

  // Viewer fullscreen
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Teacher Webcam PiP
  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const [webcamStream, setWebcamStream] = useState<MediaStream | null>(null);

  // Local Screen Recording (browser only, zero server storage)
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const [isRecording, setIsRecording] = useState(false);

  // Test Series Runner state
  const [activeTestSeries, setActiveTestSeries] = useState<McqTestSeriesSummary | null>(null);
  const [testQuestions, setTestQuestions] = useState<McqQuestionView[]>([]);
  const [testAnswers, setTestAnswers] = useState<Record<string, number>>({});
  const [testResult, setTestResult] = useState<McqAttemptResult | null>(null);

  const notify = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 5000);
  }, []);

  const loadCatalog = useCallback(async () => {
    try {
      const data = await apiRequest<{ sessions: McqSessionSummary[]; testSeries: McqTestSeriesSummary[] }>(
        '/api/public/mcq-studio/sessions',
      );
      setSessions(data.sessions);
      setTestSeriesList(data.testSeries);
    } catch {
      // ignore initial error if migration pending
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTeacherData = useCallback(async () => {
    if (!loggedInUser) return;
    try {
      const [wRes, mRes] = await Promise.all([
        apiRequest<{ wallet: McqWallet }>('/api/mcq-studio/wallet'),
        apiRequest<{ sessions: McqSessionSummary[] }>('/api/mcq-studio/my-sessions'),
      ]);
      setWallet(wRes.wallet);
      setMySessions(mRes.sessions);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not load wallet.');
    }
  }, [loggedInUser, notify]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (loggedInUser) {
      void loadTeacherData();
    }
  }, [loggedInUser, loadTeacherData]);

  // Real-time SSE subscription when viewing a live session as a student
  useEffect(() => {
    if (tab !== 'viewer' || !activeSession) return;
    const es = new EventSource(`/api/public/mcq-studio/sessions/${encodeURIComponent(activeSession.id)}/stream`);
    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as { type?: string; session?: McqSessionDetail };
        if (msg.type === 'snapshot' && msg.session) {
          setActiveSession(msg.session);
        }
      } catch {
        // ignore malformed frame
      }
    };
    return () => {
      es.close();
    };
  }, [tab, activeSession?.id]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Attach webcam stream when toggled
  useEffect(() => {
    if (webcamVideoRef.current && webcamStream) {
      webcamVideoRef.current.srcObject = webcamStream;
    }
    return () => {
      if (webcamStream) {
        for (const track of webcamStream.getTracks()) track.stop();
      }
    };
  }, [webcamStream]);

  const toggleFullscreen = async () => {
    if (!stageRef.current) return;
    if (!document.fullscreenElement) {
      await stageRef.current.requestFullscreen().catch(() => undefined);
    } else {
      await document.exitFullscreen().catch(() => undefined);
    }
  };

  const toggleWebcam = async () => {
    if (webcamStream) {
      for (const track of webcamStream.getTracks()) track.stop();
      setWebcamStream(null);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      setWebcamStream(stream);
    } catch {
      notify('err', 'Camera permission denied or unavailable.');
    }
  };

  const toggleLocalRecording = async () => {
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(displayStream, { mimeType: 'video/webm' });
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `mcq-live-class-${Date.now()}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        for (const t of displayStream.getTracks()) t.stop();
        notify('ok', 'Recording saved locally to your device (0 bytes uploaded to server).');
      };
      displayStream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (recorder.state !== 'inactive') {
          recorder.stop();
          setIsRecording(false);
        }
      });
      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      notify('ok', 'Local screen recording started! Stop anytime to download .webm.');
    } catch {
      notify('err', 'Screen recording cancelled or blocked by browser.');
    }
  };

  const openStudentViewer = async (sessionId: string) => {
    try {
      const res = await apiRequest<{ session: McqSessionDetail }>(`/api/public/mcq-studio/sessions/${encodeURIComponent(sessionId)}`);
      setActiveSession(res.session);
      setTab('viewer');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not open live class.');
    }
  };

  const openTeacherSession = async (sessionId: string) => {
    if (!loggedInUser) {
      onLogin();
      return;
    }
    try {
      const res = await apiRequest<{ session: McqSessionDetail }>(`/api/mcq-studio/sessions/${encodeURIComponent(sessionId)}/teacher`);
      setActiveSession(res.session);
      setTab('teacher');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not load teacher controls.');
    }
  };

  const handleBulkImport = () => {
    const parsed = parseBulkQuestions(bulkText);
    if (parsed.length === 0) {
      notify('err', 'Format: Question | Opt A | Opt B | Opt C | Opt D | Correct(1-4) | Explanation');
      return;
    }
    setDraftQuestions((prev) => {
      const cleanPrev = prev.filter((q) => q.questionText.trim().length > 0);
      return [...cleanPrev, ...parsed];
    });
    setBulkText('');
    notify('ok', `Added ${parsed.length} MCQs from bulk paste!`);
  };

  const handleCreateSession = async () => {
    if (!loggedInUser) {
      onLogin();
      return;
    }
    const validQuestions = draftQuestions.filter(
      (q) => q.questionText.trim().length >= 2 && q.options.filter((o) => o.trim()).length >= 2,
    );
    if (!title.trim() || validQuestions.length === 0) {
      notify('err', 'Add a session title and at least 1 complete MCQ.');
      return;
    }
    try {
      const res = await apiRequest<{ session: McqSessionDetail }>('/api/mcq-studio/sessions', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          subject: subject.trim() || 'General',
          description: description.trim(),
          youtubeUrl: youtubeUrl.trim(),
          questions: validQuestions.map((q) => ({
            ...q,
            options: q.options.map((o) => o.trim()).filter(Boolean),
          })),
        }),
      });
      setActiveSession(res.session);
      setTitle('');
      setYoutubeUrl('');
      setDescription('');
      setDraftQuestions([{ questionText: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' }]);
      await Promise.all([loadCatalog(), loadTeacherData()]);
      notify('ok', 'Session ready! Click "Go Live" to start teaching.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to create session.');
    }
  };

  const handleGoLive = async (sessionId: string) => {
    try {
      const res = await apiRequest<{ session: McqSessionDetail; wallet: McqWallet }>(
        `/api/mcq-studio/sessions/${encodeURIComponent(sessionId)}/start`,
        { method: 'POST' },
      );
      setActiveSession(res.session);
      setWallet(res.wallet);
      await loadCatalog();
      notify('ok', res.session.isFreeTrial ? 'LIVE started (Free Trial: 30 min max)!' : 'LIVE session started!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not start live session.');
    }
  };

  const sendControl = async (payload: Record<string, unknown>) => {
    if (!activeSession) return;
    try {
      const res = await apiRequest<{ session: McqSessionDetail }>(
        `/api/mcq-studio/sessions/${encodeURIComponent(activeSession.id)}/control`,
        { method: 'POST', body: JSON.stringify(payload) },
      );
      setActiveSession(res.session);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Live control failed.');
    }
  };

  const handleEndSession = async () => {
    if (!activeSession) return;
    try {
      const res = await apiRequest<{ session: McqSessionDetail; message: string }>(
        `/api/mcq-studio/sessions/${encodeURIComponent(activeSession.id)}/end`,
        { method: 'POST', body: JSON.stringify({ testSeriesPriceInr: Number(endSeriesPriceInr) || 0 }) },
      );
      setActiveSession(res.session);
      await Promise.all([loadCatalog(), loadTeacherData()]);
      notify('ok', res.message || 'Session ended & Test Series created!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not end session.');
    }
  };

  const handleAttachNote = async () => {
    if (!activeSession || !noteTitle.trim() || !noteUrl.trim()) {
      notify('err', 'Enter note title and PDF/Drive link.');
      return;
    }
    try {
      const res = await apiRequest<{ note: McqSessionDetail['notes'][number] }>(
        `/api/mcq-studio/sessions/${encodeURIComponent(activeSession.id)}/notes`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: noteTitle.trim(),
            fileUrl: noteUrl.trim(),
            priceInr: Number(notePriceInr) || 0,
          }),
        },
      );
      setActiveSession((prev) => (prev ? { ...prev, notes: [res.note, ...prev.notes] } : prev));
      setNoteTitle('');
      setNoteUrl('');
      notify('ok', 'PDF notes attached below session! Platform commission: 15%.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not attach notes.');
    }
  };

  const handleRecharge = async () => {
    if (!utrInput.trim() || utrInput.trim().length < 6) {
      notify('err', 'Enter valid UTR / UPI Transaction ID (min 6 chars).');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>('/api/mcq-studio/recharge', {
        method: 'POST',
        body: JSON.stringify({ packCode: selectedPack, utrNumber: utrInput.trim() }),
      });
      setShowRecharge(false);
      setUtrInput('');
      notify('ok', res.message);
      void loadTeacherData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Recharge request failed.');
    }
  };

  const openTestSeries = async (tsId: string) => {
    if (!loggedInUser) {
      onLogin();
      return;
    }
    try {
      const res = await apiRequest<{ testSeries: McqTestSeriesSummary; questions: McqQuestionView[] }>(
        `/api/mcq-studio/test-series/${encodeURIComponent(tsId)}`,
      );
      setActiveTestSeries(res.testSeries);
      setTestQuestions(res.questions);
      setTestAnswers({});
      setTestResult(null);
      setTab('test');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not open test series.');
    }
  };

  const submitTestAttempt = async () => {
    if (!activeTestSeries) return;
    try {
      const res = await apiRequest<{ result: McqAttemptResult }>(
        `/api/mcq-studio/test-series/${encodeURIComponent(activeTestSeries.id)}/attempt`,
        { method: 'POST', body: JSON.stringify({ answers: testAnswers }) },
      );
      setTestResult(res.result);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not submit test.');
    }
  };

  const currentQ = activeSession?.questions[activeSession.currentQuestionIndex] ?? null;

  return (
    <div className="min-h-screen bg-[#F5F1FF] text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-purple-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-bold text-[#231059] hover:bg-purple-100 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> ELTNOY
            </button>
            <div>
              <h1 className="flex items-center gap-2 text-base font-black text-[#1B0C47] sm:text-lg">
                <Radio className="h-4 w-4 text-rose-600" />
                MCQ Live Studio
              </h1>
              <p className="text-[11px] font-medium text-slate-500">
                Zero video storage · YouTube Live embed · Auto Test Series · PDF Notes
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('catalog')}
              className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                tab === 'catalog' || tab === 'viewer' || tab === 'test'
                  ? 'bg-[#341282] text-white'
                  : 'bg-purple-50 text-[#231059] hover:bg-purple-100'
              }`}
            >
              Live &amp; Test Series
            </button>
            <button
              type="button"
              onClick={() => (loggedInUser ? setTab('teacher') : onLogin())}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                tab === 'teacher'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
              }`}
            >
              <Tv className="h-3.5 w-3.5" /> Teacher Studio
            </button>
            {wallet && (
              <button
                type="button"
                onClick={() => setShowRecharge(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5" />
                {wallet.freeTrialsRemaining > 0
                  ? `${wallet.freeTrialsRemaining} Free (30m)`
                  : `${Math.floor(wallet.creditsMinutes / 60)}h ${wallet.creditsMinutes % 60}m`}
              </button>
            )}
            {!loggedInUser && (
              <button
                type="button"
                onClick={onLogin}
                className="rounded-xl bg-[#5B21B6] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#4C1D95] cursor-pointer"
              >
                Login / Register
              </button>
            )}
          </div>
        </div>
      </header>

      {toast && (
        <div
          className={`fixed right-4 top-20 z-50 flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-bold shadow-lg ${
            toast.kind === 'ok' ? 'bg-emerald-700 text-white' : 'bg-rose-700 text-white'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Close toast">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* ================= CATALOG TAB ================= */}
        {tab === 'catalog' && (
          <div className="space-y-6">
            {/* Hero Banner */}
            <div className="rounded-3xl bg-gradient-to-r from-[#2E0F74] via-[#4C1D95] to-[#6D28D9] p-6 text-white shadow-md sm:p-8">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="max-w-2xl">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    No Interactive Panel Needed · Teach Live MCQs from Laptop
                  </span>
                  <h2 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">
                    Go Live with MCQs, Auto-Build Test Series &amp; Sell Notes
                  </h2>
                  <p className="mt-2 text-sm text-purple-100">
                    Connect YouTube Live (zero streaming cost), highlight answers live on student screens,
                    record locally to your computer, and automatically turn every session into a Test Series.
                  </p>
                </div>
                <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => (loggedInUser ? setTab('teacher') : onLogin())}
                    className="rounded-xl bg-amber-400 px-5 py-3 text-sm font-black text-[#1B0C47] hover:bg-amber-300 cursor-pointer"
                  >
                    Start 3 Free Live Classes
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRecharge(true)}
                    className="rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-bold text-white hover:bg-white/20 cursor-pointer"
                  >
                    View Recharge Plans
                  </button>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {MCQ_RECHARGE_PACKS.map((p) => (
                  <div
                    key={p.code}
                    className={`rounded-2xl border p-3.5 ${
                      p.highlight
                        ? 'border-amber-300/80 bg-white/15'
                        : 'border-white/20 bg-white/10'
                    }`}
                  >
                    <p className="text-xs font-bold text-amber-200">{p.label}</p>
                    <p className="mt-0.5 text-xl font-black">₹{p.amountInr} <span className="text-xs font-semibold text-purple-100">/ {p.hours} Hours</span></p>
                  </div>
                ))}
              </div>
            </div>

            {/* Live & Upcoming Sessions */}
            <section>
              <h3 className="mb-3 flex items-center gap-2 text-lg font-black text-[#1B0C47]">
                <CircleDot className="h-5 w-5 text-rose-600" />
                Live &amp; Recent MCQ Sessions
              </h3>
              {loading ? (
                <p className="text-sm text-slate-500">Loading sessions…</p>
              ) : sessions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-purple-200 bg-white p-8 text-center">
                  <p className="text-sm font-bold text-slate-700">No MCQ live sessions yet.</p>
                  <button
                    type="button"
                    onClick={() => (loggedInUser ? setTab('teacher') : onLogin())}
                    className="mt-3 rounded-xl bg-[#5B21B6] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Create First Live Session
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-col justify-between rounded-2xl border border-purple-100 bg-white p-4 shadow-xs transition hover:border-purple-300 hover:shadow-md"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-black uppercase ${
                              s.status === 'live'
                                ? 'bg-rose-100 text-rose-700'
                                : s.status === 'ended'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {s.status === 'live' && <span className="h-1.5 w-1.5 rounded-full bg-rose-600 animate-pulse" />}
                            {s.status}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500">{s.subject}</span>
                        </div>
                        <h4 className="mt-2 line-clamp-2 text-sm font-extrabold text-[#1B0C47]">{s.title}</h4>
                        <p className="mt-1 text-xs text-slate-500">
                          By <span className="font-semibold text-slate-700">{s.teacherName}</span> · {s.questionCount} MCQs · {s.noteCount} Notes
                        </p>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void openStudentViewer(s.id)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#5B21B6] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#4C1D95] cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" />
                          {s.status === 'live' ? 'Join Live Class' : 'Open Session'}
                        </button>
                        {s.testSeriesId && (
                          <button
                            type="button"
                            onClick={() => void openTestSeries(s.testSeriesId!)}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                          >
                            <BookOpen className="h-3.5 w-3.5" /> Test Series
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Auto-Generated Test Series */}
            {testSeriesList.length > 0 && (
              <section>
                <h3 className="mb-3 flex items-center gap-2 text-lg font-black text-[#1B0C47]">
                  <BookOpen className="h-5 w-5 text-emerald-600" />
                  Auto-Generated Test Series
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {testSeriesList.map((ts) => (
                    <div key={ts.id} className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-xs">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700">
                        {ts.subject} · {ts.questionCount} Qs
                      </span>
                      <h4 className="mt-2 text-sm font-extrabold text-[#1B0C47]">{ts.title}</h4>
                      <p className="mt-1 text-xs text-slate-500">Educator: {ts.teacherName}</p>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-sm font-black text-emerald-700">
                          {ts.pricePaise > 0 ? `₹${(ts.pricePaise / 100).toFixed(0)}` : 'Free'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void openTestSeries(ts.id)}
                          className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          Attempt Now
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* ================= STUDENT LIVE VIEWER ================= */}
        {tab === 'viewer' && activeSession && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setTab('catalog')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-xs font-bold text-[#231059] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Sessions
              </button>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-3 py-1 text-[11px] font-black text-rose-700 uppercase">
                  {activeSession.status === 'live' && <span className="h-2 w-2 rounded-full bg-rose-600 animate-pulse" />}
                  {activeSession.status}
                </span>
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#341282] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#4C1D95] cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
                </button>
              </div>
            </div>

            {/* Full-Screen MCQ Canvas + Corner YouTube Live Embed */}
            <div
              ref={stageRef}
              className="relative flex min-h-[460px] flex-col justify-between overflow-hidden rounded-3xl border border-purple-200 bg-white p-6 shadow-md sm:p-8"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-100 pb-3">
                  <div>
                    <p className="text-xs font-bold text-purple-700">{activeSession.subject}</p>
                    <h2 className="text-lg font-black text-[#1B0C47]">{activeSession.title}</h2>
                  </div>
                  <span className="rounded-xl bg-purple-50 px-3 py-1 text-xs font-black text-[#341282]">
                    Q {activeSession.currentQuestionIndex + 1} / {activeSession.questions.length || 1}
                  </span>
                </div>

                {currentQ ? (
                  <div className="mt-6 max-w-4xl space-y-4">
                    <p className="text-lg font-extrabold leading-relaxed text-slate-900 sm:text-2xl">
                      {currentQ.questionText}
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {currentQ.options.map((opt, idx) => {
                        const isRevealed = activeSession.revealedOptionIndex === idx;
                        const isCorrect = currentQ.correctIndex === idx;
                        const highlight = isRevealed && isCorrect
                          ? 'border-emerald-500 bg-emerald-500 text-white shadow-md'
                          : isRevealed
                            ? 'border-amber-500 bg-amber-400 text-slate-950 shadow-md'
                            : isCorrect && activeSession.revealedOptionIndex !== null
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                              : 'border-purple-200 bg-[#FAF8FF] text-slate-800';
                        return (
                          <div
                            key={idx}
                            className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-sm font-bold transition-all sm:text-base ${highlight}`}
                          >
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/80 text-xs font-black text-[#1B0C47]">
                              {OPTION_LETTERS[idx] ?? idx + 1}
                            </span>
                            <span>{opt}</span>
                          </div>
                        );
                      })}
                    </div>

                    {activeSession.showExplanation && currentQ.explanation && (
                      <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
                        <p className="text-xs font-black uppercase tracking-wider text-emerald-700">Explanation</p>
                        <p className="mt-1 whitespace-pre-wrap leading-relaxed">{currentQ.explanation}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="mt-10 text-sm font-semibold text-slate-500">Waiting for teacher to display a question…</p>
                )}
              </div>

              {/* Corner YouTube Live Embed (zero streaming cost!) */}
              {activeSession.youtubeVideoId && (
                <div className="mt-6 w-full max-w-[300px] overflow-hidden rounded-2xl border-2 border-purple-300 bg-black shadow-xl lg:absolute lg:bottom-5 lg:right-5 lg:mt-0">
                  <div className="aspect-video w-full">
                    <iframe
                      title="YouTube Live Class"
                      src={buildYouTubeEmbedSrc(activeSession.youtubeVideoId)}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="h-full w-full"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Below-stage: Auto-generated Test Series & PDF Notes Marketplace */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-emerald-200 bg-white p-5">
                <h3 className="flex items-center gap-2 text-base font-black text-[#1B0C47]">
                  <BookOpen className="h-5 w-5 text-emerald-600" />
                  Session Test Series
                </h3>
                {activeSession.testSeries ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 p-4">
                    <div>
                      <p className="text-sm font-extrabold text-emerald-950">{activeSession.testSeries.title}</p>
                      <p className="text-xs text-emerald-800">{activeSession.testSeries.questionCount} MCQs · Auto-generated</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openTestSeries(activeSession.testSeries!.id)}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      {activeSession.testSeries.pricePaise > 0
                        ? `Buy / Attempt (₹${(activeSession.testSeries.pricePaise / 100).toFixed(0)})`
                        : 'Attempt Free'}
                    </button>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    Test Series will be auto-generated the moment the teacher completes this live session.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-purple-200 bg-white p-5">
                <h3 className="flex items-center gap-2 text-base font-black text-[#1B0C47]">
                  <FileText className="h-5 w-5 text-[#5B21B6]" />
                  Topic Notes &amp; PDFs
                </h3>
                {activeSession.notes.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No PDF notes attached to this session yet.</p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {activeSession.notes.map((n) => (
                      <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-100 bg-[#FAF8FF] p-3">
                        <div>
                          <p className="text-xs font-extrabold text-[#1B0C47]">{n.title}</p>
                          <p className="text-[11px] text-slate-500">
                            {n.pricePaise > 0 ? `₹${(n.pricePaise / 100).toFixed(0)} PDF Notes` : 'Free PDF'}
                          </p>
                        </div>
                        <a
                          href={n.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#5B21B6] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#4C1D95]"
                        >
                          Open PDF <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= TEACHER STUDIO ================= */}
        {tab === 'teacher' && (
          <div className="space-y-6">
            {/* Active Teaching Controls */}
            {activeSession && (
              <section className="rounded-3xl border-2 border-emerald-300 bg-white p-5 shadow-md">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 pb-3">
                  <div>
                    <p className="text-xs font-bold text-emerald-700">Teaching Stage · {activeSession.status.toUpperCase()}</p>
                    <h2 className="text-lg font-black text-[#1B0C47]">{activeSession.title}</h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleWebcam()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-[#231059] cursor-pointer"
                    >
                      {webcamStream ? <VideoOff className="h-3.5 w-3.5" /> : <Video className="h-3.5 w-3.5" />}
                      {webcamStream ? 'Hide Cam' : 'Corner Cam'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleLocalRecording()}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer ${
                        isRecording
                          ? 'bg-rose-600 text-white animate-pulse'
                          : 'border border-amber-300 bg-amber-50 text-amber-900'
                      }`}
                    >
                      {isRecording ? <Square className="h-3.5 w-3.5" /> : <Film className="h-3.5 w-3.5" />}
                      {isRecording ? 'Stop & Save Local Video' : 'Record Locally'}
                    </button>
                    {activeSession.status !== 'live' && (
                      <button
                        type="button"
                        onClick={() => void handleGoLive(activeSession.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700 cursor-pointer"
                      >
                        <Radio className="h-3.5 w-3.5" /> Go Live Now
                      </button>
                    )}
                    {activeSession.status === 'live' && (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          value={endSeriesPriceInr}
                          onChange={(e) => setEndSeriesPriceInr(e.target.value)}
                          placeholder="Series ₹"
                          className="w-24 rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                          title="Auto-generated Test Series price (₹0 for free)"
                        />
                        <button
                          type="button"
                          onClick={() => void handleEndSession()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> End &amp; Publish Test Series
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Teacher Interactive MCQ Board */}
                {currentQ && (
                  <div className="relative mt-4 rounded-2xl bg-[#FAF8FF] p-5">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-[#341282]">
                        Question {activeSession.currentQuestionIndex + 1} of {activeSession.questions.length}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={activeSession.currentQuestionIndex <= 0}
                          onClick={() => void sendControl({ action: 'goto', questionIndex: activeSession.currentQuestionIndex - 1 })}
                          className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-white px-2.5 py-1 text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowLeft className="h-3 w-3" /> Prev
                        </button>
                        <button
                          type="button"
                          disabled={activeSession.currentQuestionIndex >= activeSession.questions.length - 1}
                          onClick={() => void sendControl({ action: 'goto', questionIndex: activeSession.currentQuestionIndex + 1 })}
                          className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-white px-2.5 py-1 text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Next <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <p className="text-base font-extrabold text-slate-900 sm:text-lg">{currentQ.questionText}</p>
                    <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {currentQ.options.map((opt, idx) => {
                        const isSelected = activeSession.revealedOptionIndex === idx;
                        const isCorrect = currentQ.correctIndex === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => void sendControl({ action: 'select_option', optionIndex: idx })}
                            className={`flex items-center gap-2.5 rounded-xl border-2 px-3.5 py-3 text-left text-xs font-bold transition cursor-pointer ${
                              isSelected
                                ? 'border-emerald-600 bg-emerald-500 text-white'
                                : isCorrect
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                  : 'border-purple-200 bg-white text-slate-800 hover:border-purple-400'
                            }`}
                          >
                            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white/80 text-[11px] font-black text-[#1B0C47]">
                              {OPTION_LETTERS[idx]}
                            </span>
                            <span>{opt}</span>
                            {isCorrect && <span className="ml-auto text-[10px] font-black uppercase">Ans</span>}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void sendControl({ action: 'toggle_explanation' })}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B21B6] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4C1D95] cursor-pointer"
                      >
                        {activeSession.showExplanation ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        {activeSession.showExplanation ? 'Hide Explanation' : 'Show Explanation to Students'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendControl({ action: 'clear_selection' })}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                      >
                        Clear Highlight
                      </button>
                    </div>

                    {/* Teacher Corner Webcam Bubble */}
                    {webcamStream && (
                      <div className="absolute bottom-3 right-3 h-28 w-40 overflow-hidden rounded-2xl border-2 border-emerald-400 bg-black shadow-lg">
                        <video ref={webcamVideoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
                      </div>
                    )}
                  </div>
                )}

                {/* Attach Topic Notes / PDF */}
                <div className="mt-4 grid grid-cols-1 gap-2 rounded-2xl border border-purple-100 bg-purple-50/40 p-4 sm:grid-cols-4">
                  <input
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="PDF Notes Title"
                    className="rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    value={noteUrl}
                    onChange={(e) => setNoteUrl(e.target.value)}
                    placeholder="PDF / Google Drive Link"
                    className="rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs sm:col-span-2"
                  />
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="0"
                      value={notePriceInr}
                      onChange={(e) => setNotePriceInr(e.target.value)}
                      placeholder="₹"
                      className="w-20 rounded-xl border border-purple-200 bg-white px-2 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAttachNote()}
                      className="flex-1 rounded-xl bg-[#341282] px-3 py-2 text-xs font-extrabold text-white cursor-pointer"
                    >
                      Attach PDF
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Create New Session + Pre-Session MCQ Builder */}
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="space-y-4 rounded-3xl border border-purple-200 bg-white p-5 lg:col-span-2">
                <h3 className="text-base font-black text-[#1B0C47]">Create New Live MCQ Session</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Session Title (e.g., SSC CGL Polity 30 MCQs)"
                    className="rounded-xl border border-purple-200 px-3 py-2.5 text-xs font-medium"
                  />
                  <input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Subject"
                    className="rounded-xl border border-purple-200 px-3 py-2.5 text-xs font-medium"
                  />
                </div>
                <input
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="YouTube Live Stream URL (optional — zero streaming cost!)"
                  className="w-full rounded-xl border border-purple-200 px-3 py-2.5 text-xs font-medium"
                />

                {/* Bulk Paste MCQs */}
                <div className="rounded-2xl border border-dashed border-purple-300 bg-purple-50/40 p-3.5">
                  <p className="text-[11px] font-bold text-[#341282]">
                    Quick Bulk Paste (1 MCQ per line): Question | Opt A | Opt B | Opt C | Opt D | Correct(1-4) | Explanation
                  </p>
                  <textarea
                    rows={3}
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    placeholder="Capital of India? | Mumbai | New Delhi | Kolkata | Chennai | 2 | New Delhi is the capital of India."
                    className="mt-2 w-full rounded-xl border border-purple-200 bg-white p-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleBulkImport}
                    className="mt-2 rounded-xl bg-[#5B21B6] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    Add Bulk MCQs
                  </button>
                </div>

                {/* Manual Questions List */}
                <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                  {draftQuestions.map((q, qIdx) => (
                    <div key={qIdx} className="rounded-2xl border border-purple-100 bg-[#FAF8FF] p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-[#341282]">MCQ #{qIdx + 1}</span>
                        {draftQuestions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setDraftQuestions((prev) => prev.filter((_, i) => i !== qIdx))}
                            className="text-rose-600 hover:text-rose-800 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <input
                        value={q.questionText}
                        onChange={(e) =>
                          setDraftQuestions((prev) => prev.map((it, i) => (i === qIdx ? { ...it, questionText: e.target.value } : it)))
                        }
                        placeholder="Enter question text"
                        className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs"
                      />
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {q.options.map((opt, oIdx) => (
                          <div key={oIdx} className="flex items-center gap-1.5">
                            <input
                              type="radio"
                              name={`correct-${qIdx}`}
                              checked={q.correctIndex === oIdx}
                              onChange={() =>
                                setDraftQuestions((prev) => prev.map((it, i) => (i === qIdx ? { ...it, correctIndex: oIdx } : it)))
                              }
                            />
                            <input
                              value={opt}
                              onChange={(e) =>
                                setDraftQuestions((prev) =>
                                  prev.map((it, i) =>
                                    i === qIdx
                                      ? { ...it, options: it.options.map((v, j) => (j === oIdx ? e.target.value : v)) }
                                      : it,
                                  ),
                                )
                              }
                              placeholder={`Option ${OPTION_LETTERS[oIdx]}`}
                              className="flex-1 rounded-xl border border-purple-200 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                      <input
                        value={q.explanation}
                        onChange={(e) =>
                          setDraftQuestions((prev) => prev.map((it, i) => (i === qIdx ? { ...it, explanation: e.target.value } : it)))
                        }
                        placeholder="Explanation (shown when you click Show Explanation)"
                        className="w-full rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftQuestions((prev) => [
                        ...prev,
                        { questionText: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300 bg-purple-50 px-4 py-2 text-xs font-extrabold text-[#231059] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add MCQ
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreateSession()}
                    className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    Save Session ({draftQuestions.length} MCQs)
                  </button>
                </div>
              </div>

              {/* My Sessions List */}
              <div className="space-y-3 rounded-3xl border border-purple-200 bg-white p-5">
                <h3 className="text-base font-black text-[#1B0C47]">My Sessions</h3>
                {mySessions.length === 0 ? (
                  <p className="text-xs text-slate-500">No sessions created yet.</p>
                ) : (
                  <div className="space-y-2">
                    {mySessions.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => void openTeacherSession(s.id)}
                        className="w-full rounded-xl border border-purple-100 bg-[#FAF8FF] p-3 text-left transition hover:border-purple-300 cursor-pointer"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-[#1B0C47] line-clamp-1">{s.title}</span>
                          <span className="text-[10px] font-black uppercase text-purple-700">{s.status}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">{s.questionCount} MCQs · {s.subject}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ================= TEST SERIES RUNNER ================= */}
        {tab === 'test' && activeTestSeries && (
          <div className="mx-auto max-w-3xl space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setTab('catalog')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-xs font-bold text-[#231059] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
              <span className="text-xs font-bold text-emerald-700">{activeTestSeries.questionCount} Questions</span>
            </div>

            <div className="rounded-3xl border border-purple-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-black text-[#1B0C47]">{activeTestSeries.title}</h2>
              {testResult && (
                <div className="mt-4 rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
                  <p className="text-lg font-black text-emerald-800">
                    Score: {testResult.score} / {testResult.total} ({testResult.percentage}%)
                  </p>
                </div>
              )}

              <div className="mt-6 space-y-5">
                {testQuestions.map((q, idx) => {
                  const resItem = testResult?.breakdown.find((b) => b.questionId === q.id);
                  return (
                    <div key={q.id} className="rounded-2xl border border-purple-100 bg-[#FAF8FF] p-4">
                      <p className="text-sm font-extrabold text-slate-900">
                        {idx + 1}. {q.questionText}
                      </p>
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {q.options.map((opt, oIdx) => {
                          const selected = testAnswers[q.id] === oIdx;
                          const isCorrectAns = resItem?.correctIndex === oIdx;
                          const isWrongSelected = resItem && selected && !resItem.isCorrect;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={Boolean(testResult)}
                              onClick={() => setTestAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold cursor-pointer ${
                                isCorrectAns
                                  ? 'border-emerald-500 bg-emerald-500 text-white'
                                  : isWrongSelected
                                    ? 'border-rose-500 bg-rose-500 text-white'
                                    : selected
                                      ? 'border-[#5B21B6] bg-purple-100 text-[#1B0C47]'
                                      : 'border-purple-200 bg-white text-slate-800'
                              }`}
                            >
                              <span className="font-black">{OPTION_LETTERS[oIdx]}.</span>
                              <span>{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                      {resItem?.explanation && (
                        <p className="mt-2.5 text-xs text-emerald-800 bg-emerald-50 rounded-lg p-2">
                          <strong>Explanation:</strong> {resItem.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {!testResult && (
                <button
                  type="button"
                  onClick={() => void submitTestAttempt()}
                  className="mt-6 w-full rounded-xl bg-emerald-600 py-3 text-sm font-black text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Submit Test &amp; View Solutions
                </button>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Recharge Hours Modal */}
      {showRecharge && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-[#1B0C47]">Recharge Live Teaching Hours</h3>
              <button type="button" onClick={() => setShowRecharge(false)} className="cursor-pointer">
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              First <strong>3 live sessions (30 min each)</strong> are free. After that, choose an hour pack:
            </p>
            <div className="mt-4 space-y-2.5">
              {MCQ_RECHARGE_PACKS.map((p) => (
                <button
                  key={p.code}
                  type="button"
                  onClick={() => setSelectedPack(p.code)}
                  className={`flex w-full items-center justify-between rounded-2xl border-2 px-4 py-3 text-left cursor-pointer ${
                    selectedPack === p.code ? 'border-[#5B21B6] bg-purple-50' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold text-[#5B21B6]">{p.label}</p>
                    <p className="text-sm font-black text-[#1B0C47]">{p.hours} Hours Live Teaching</p>
                  </div>
                  <span className="text-lg font-black text-emerald-700">₹{p.amountInr}</span>
                </button>
              ))}
            </div>
            <input
              value={utrInput}
              onChange={(e) => setUtrInput(e.target.value)}
              placeholder="Enter UPI UTR / Transaction ID"
              className="mt-4 w-full rounded-xl border border-purple-200 px-3 py-2.5 text-xs"
            />
            <button
              type="button"
              onClick={() => void handleRecharge()}
              className="mt-3 w-full rounded-xl bg-[#5B21B6] py-2.5 text-xs font-black text-white hover:bg-[#4C1D95] cursor-pointer"
            >
              Submit Recharge Request
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

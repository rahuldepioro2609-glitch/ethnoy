import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Radio,
  Lock,
  CheckCircle2,
  MessageSquare,
  HelpCircle,
  BarChart3,
  Users,
  GraduationCap,
  PlayCircle,
  AlertTriangle,
} from 'lucide-react';
import { apiRequest } from '../../api';

interface PublicBatch {
  id: string;
  teacherName: string;
  title: string;
  subject: string;
  examCategory: string;
  description: string;
  pricePaise: number;
  validityDays: number;
  maxStudents: number;
  enrolledCount: number;
  liveSessionCount: number;
  myEnrollmentStatus: string | null;
}

interface EnrolledSession {
  id: string;
  batchId: string | null;
  teacherName: string;
  title: string;
  subject: string;
  streamMode: string;
  accessMode: string;
  status: string;
  activeViewers: number;
  maxConcurrentViewers: number;
  youtubeVideoId: string | null;
}

interface WatchTokenResponse {
  sessionId: string;
  streamMode: string;
  status: string;
  youtubeVideoId: string | null;
  whepUrl: string;
  hlsUrl: string;
  deviceSessionId: string;
  activeViewers: number;
  maxConcurrentViewers: number;
  allowChat: boolean;
  allowPolls: boolean;
}

interface StudentPoll {
  id: string;
  questionText: string;
  options: string[];
  status: string;
  correctIndex: number | null;
  counts: number[];
  totalVotes: number;
}

interface StudentChatMsg {
  id: string;
  senderRole: string;
  senderName: string;
  message: string;
  isDoubt: boolean;
  isPinned: boolean;
  isResolved: boolean;
}

export const McqLiveStudentClassroom: React.FC<{ isLoggedIn: boolean; onRequireLogin?: () => void }> = ({
  isLoggedIn,
  onRequireLogin,
}) => {
  const [discoverBatches, setDiscoverBatches] = useState<PublicBatch[]>([]);
  const [mySessions, setMySessions] = useState<EnrolledSession[]>([]);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({});

  // Active live classroom state
  const [activeWatch, setActiveWatch] = useState<WatchTokenResponse | null>(null);
  const [activeTitle, setActiveTitle] = useState('');
  const [playerState, setPlayerState] = useState<'idle' | 'connecting' | 'playing' | 'fallback_hls' | 'superseded' | 'error'>('idle');
  const [audioMutedByAutoplay, setAudioMutedByAutoplay] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);

  // Synced Live MCQ Stage + PW/Unacademy Circle Cam mode
  const [liveMcqSnap, setLiveMcqSnap] = useState<{
    currentQuestionIndex: number;
    revealedOptionIndex?: number | null;
    selectedOptionIndex?: number | null;
    showExplanation: boolean;
    tickerText?: string;
    questions: Array<{
      id: string;
      questionText: string;
      options: string[];
      correctIndex?: number | null;
      explanation?: string;
    }>;
  } | null>(null);
  const [studentViewMode, setStudentViewMode] = useState<'circle-sm' | 'circle-lg' | 'split' | 'full-video'>('circle-sm');
  const [studentAnswers, setStudentAnswers] = useState<Record<string, number>>({});

  // Polls & Chat
  const [polls, setPolls] = useState<StudentPoll[]>([]);
  const [votedMap, setVotedMap] = useState<Record<string, number>>({});
  const [chatMsgs, setChatMsgs] = useState<StudentChatMsg[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [markAsDoubt, setMarkAsDoubt] = useState(false);

  const showNotice = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice((prev) => (prev?.text === text ? null : prev)), 5000);
  };

  const attachRemoteStream = useCallback(() => {
    const video = videoRef.current;
    const stream = remoteStreamRef.current;
    if (!video || !stream) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    video.playsInline = true;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise
        .then(() => {
          if (!video.muted) setAudioMutedByAutoplay(false);
        })
        .catch(() => {
          video.muted = true;
          setAudioMutedByAutoplay(true);
          void video.play().catch(() => undefined);
        });
    }
  }, []);

  const loadBatchesAndClasses = useCallback(async () => {
    try {
      const pub = await apiRequest<{ batches: PublicBatch[] }>('/api/public/mcq-studio/live-lms/batches');
      setDiscoverBatches(pub.batches || []);
    } catch {
      // ignore
    }
    if (isLoggedIn) {
      try {
        const mine = await apiRequest<{ sessions: EnrolledSession[] }>('/api/mcq-studio/live-lms/my-batches');
        setMySessions(mine.sessions || []);
      } catch {
        setMySessions([]);
      }
    }
  }, [isLoggedIn]);

  useEffect(() => {
    void loadBatchesAndClasses();
  }, [loadBatchesAndClasses]);

  const leaveClassroom = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    remoteStreamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
      videoRef.current.removeAttribute('src');
    }
    setActiveWatch(null);
    setLiveMcqSnap(null);
    setStudentAnswers({});
    setAudioMutedByAutoplay(false);
    setPlayerState('idle');
  }, []);

  useEffect(() => () => leaveClassroom(), [leaveClassroom]);

  // Connect WebRTC WHEP with automatic HLS fallback (runs after <video> mounts)
  const connectStream = useCallback(async (watch: WatchTokenResponse) => {
    if (watch.streamMode === 'youtube') {
      setPlayerState('playing');
      return;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    setPlayerState('connecting');
    setAudioMutedByAutoplay(false);
    const combinedStream = new MediaStream();
    remoteStreamRef.current = combinedStream;

    try {
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      pcRef.current = pc;
      pc.addTransceiver('video', { direction: 'recvonly' });
      pc.addTransceiver('audio', { direction: 'recvonly' });

      pc.ontrack = (ev) => {
        if (!remoteStreamRef.current) {
          remoteStreamRef.current = new MediaStream();
        }
        const incomingTracks = ev.streams?.[0]?.getTracks()?.length ? ev.streams[0].getTracks() : [ev.track];
        for (const track of incomingTracks) {
          if (track && !remoteStreamRef.current.getTracks().some((t) => t.id === track.id)) {
            remoteStreamRef.current.addTrack(track);
          }
        }
        attachRemoteStream();
        setPlayerState('playing');
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await new Promise<void>((resolve) => {
        if (pc.iceGatheringState === 'complete') return resolve();
        const t = window.setTimeout(resolve, 1500);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') {
            window.clearTimeout(t);
            resolve();
          }
        };
      });

      const resp = await fetch(watch.whepUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/sdp' },
        body: pc.localDescription?.sdp || offer.sdp || '',
      });
      if (!resp.ok) throw new Error('WHEP unavailable');
      const answerSdp = await resp.text();
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
    } catch {
      // Graceful LL-HLS fallback (works natively on Safari/iOS)
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }
      remoteStreamRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
        videoRef.current.src = watch.hlsUrl;
        void videoRef.current.play().catch(() => {
          if (videoRef.current) {
            videoRef.current.muted = true;
            setAudioMutedByAutoplay(true);
            void videoRef.current.play().catch(() => undefined);
          }
        });
      }
      setPlayerState('fallback_hls');
    }
  }, [attachRemoteStream]);

  // Trigger WebRTC/HLS stream connection AFTER activeWatch mounts <video ref={videoRef} />
  useEffect(() => {
    if (!activeWatch) return;
    void connectStream(activeWatch);
  }, [activeWatch, connectStream]);

  // Re-attach remote MediaStream whenever view mode or video element updates
  useEffect(() => {
    if (!activeWatch || activeWatch.streamMode === 'youtube') return;
    attachRemoteStream();
  }, [activeWatch, studentViewMode, playerState, liveMcqSnap?.questions?.length, attachRemoteStream]);

  // SSE + 15s Attendance Heartbeat while inside a classroom
  useEffect(() => {
    if (!activeWatch) return;
    const sid = activeWatch.sessionId;
    const fetchLiveSnapshot = () =>
      apiRequest<{ session?: typeof liveMcqSnap }>(`/api/public/mcq-studio/sessions/${encodeURIComponent(sid)}`)
        .then((r) => {
          if (r.session) setLiveMcqSnap(r.session);
        })
        .catch(() => undefined);

    void Promise.all([
      apiRequest<{ polls: StudentPoll[] }>(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(sid)}/polls`).then((r) => setPolls(r.polls || [])).catch(() => undefined),
      apiRequest<{ messages: StudentChatMsg[] }>(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(sid)}/chat`).then((r) => setChatMsgs(r.messages || [])).catch(() => undefined),
      fetchLiveSnapshot(),
    ]);

    const es = new EventSource(`/api/public/mcq-studio/sessions/${encodeURIComponent(sid)}/stream`);
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.type === 'snapshot' && data.session) {
          setLiveMcqSnap(data.session);
        } else if (data.type === 'questions_imported') {
          void fetchLiveSnapshot();
        } else if (data.type === 'poll_opened' || data.type === 'poll_updated' || data.type === 'poll_closed') {
          setPolls((prev) => {
            const exists = prev.some((p) => p.id === data.poll.id);
            return exists ? prev.map((p) => (p.id === data.poll.id ? data.poll : p)) : [data.poll, ...prev];
          });
        } else if (data.type === 'chat_message') {
          setChatMsgs((prev) => [...prev.slice(-99), data.message]);
        } else if (data.type === 'chat_moderated') {
          setChatMsgs((prev) =>
            data.isDeleted
              ? prev.filter((m) => m.id !== data.messageId)
              : prev.map((m) => (m.id === data.messageId ? { ...m, isPinned: data.isPinned, isResolved: data.isResolved } : m)),
          );
        }
      } catch {
        // ignore
      }
    };

    const hb = window.setInterval(() => {
      void apiRequest(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(sid)}/heartbeat`, {
        method: 'POST',
        body: JSON.stringify({ deviceSessionId: activeWatch.deviceSessionId, deltaSeconds: 15 }),
      }).catch((err) => {
        if (err instanceof Error && err.message.toLowerCase().includes('another device')) {
          setPlayerState('superseded');
          if (pcRef.current) pcRef.current.close();
        }
      });
    }, 15_000);

    return () => {
      es.close();
      window.clearInterval(hb);
    };
  }, [activeWatch]);

  const handleEnroll = async (batch: PublicBatch) => {
    if (!isLoggedIn) {
      onRequireLogin?.();
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>(`/api/mcq-studio/live-lms/batches/${encodeURIComponent(batch.id)}/enroll`, {
        method: 'POST',
        body: JSON.stringify({ utrNumber: batch.pricePaise > 0 ? (utrInputs[batch.id] || '').trim() : undefined }),
      });
      showNotice('ok', res.message || 'Enrollment submitted.');
      await loadBatchesAndClasses();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Enrollment failed.');
    }
  };

  const handleJoinClass = async (sess: EnrolledSession) => {
    if (!isLoggedIn) {
      onRequireLogin?.();
      return;
    }
    try {
      const watch = await apiRequest<WatchTokenResponse>(
        `/api/mcq-studio/live-lms/sessions/${encodeURIComponent(sess.id)}/watch-token`,
        { method: 'POST', body: JSON.stringify({}) },
      );
      setActiveTitle(sess.title);
      setActiveWatch(watch);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Cannot join live class.');
    }
  };

  const handleVotePoll = async (pollId: string, selectedIndex: number) => {
    try {
      await apiRequest(`/api/mcq-studio/live-lms/polls/${encodeURIComponent(pollId)}/vote`, {
        method: 'POST',
        body: JSON.stringify({ selectedIndex, responseMs: 1200 }),
      });
      setVotedMap((prev) => ({ ...prev, [pollId]: selectedIndex }));
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Vote failed.');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWatch || !chatInput.trim()) return;
    try {
      await apiRequest(`/api/mcq-studio/live-lms/sessions/${encodeURIComponent(activeWatch.sessionId)}/chat`, {
        method: 'POST',
        body: JSON.stringify({ message: chatInput.trim(), isDoubt: markAsDoubt }),
      });
      setChatInput('');
      setMarkAsDoubt(false);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Message failed.');
    }
  };

  // Active Live Classroom View
  if (activeWatch) {
    const openPoll = polls.find((p) => p.status === 'open') || polls[0];
    const activeMcqQ =
      liveMcqSnap && liveMcqSnap.questions?.length > 0
        ? liveMcqSnap.questions[liveMcqSnap.currentQuestionIndex] ?? liveMcqSnap.questions[0]
        : null;
    const hasLiveMcq = Boolean(activeMcqQ);
    const effectiveMode = hasLiveMcq ? studentViewMode : 'full-video';
    const isCircle = effectiveMode === 'circle-sm' || effectiveMode === 'circle-lg';
    const optLetters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const teacherRevealedIdx =
      typeof liveMcqSnap?.revealedOptionIndex === 'number'
        ? liveMcqSnap.revealedOptionIndex
        : typeof liveMcqSnap?.selectedOptionIndex === 'number'
          ? liveMcqSnap.selectedOptionIndex
          : null;
    const studentSelectedIdx = activeMcqQ ? studentAnswers[activeMcqQ.id] : undefined;
    const revealedCorrectIdx =
      teacherRevealedIdx !== null
        ? teacherRevealedIdx
        : typeof activeMcqQ?.correctIndex === 'number'
          ? activeMcqQ.correctIndex
          : null;

    const answeredCount = Object.keys(studentAnswers).length;
    const scoredCorrect = (liveMcqSnap?.questions ?? []).reduce((acc, q) => {
      const picked = studentAnswers[q.id];
      if (picked === undefined) return acc;
      const keyIdx =
        typeof q.correctIndex === 'number'
          ? q.correctIndex
          : activeMcqQ?.id === q.id && teacherRevealedIdx !== null
            ? teacherRevealedIdx
            : null;
      return keyIdx !== null && picked === keyIdx ? acc + 1 : acc;
    }, 0);

    const handleSelectLiveOption = (idx: number) => {
      if (!activeMcqQ) return;
      if (teacherRevealedIdx !== null && studentAnswers[activeMcqQ.id] !== undefined) return;
      setStudentAnswers((prev) => ({ ...prev, [activeMcqQ.id]: idx }));
      if (openPoll && openPoll.status === 'open' && votedMap[openPoll.id] === undefined && idx < openPoll.options.length) {
        void handleVotePoll(openPoll.id, idx);
      }
    };

    const handleUnmuteVideo = () => {
      if (videoRef.current) {
        videoRef.current.muted = false;
        void videoRef.current.play().catch(() => undefined);
      }
      setAudioMutedByAutoplay(false);
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 px-5 py-3 text-white">
          <div className="flex flex-wrap items-center gap-2.5">
            <Radio className="h-4 w-4 animate-pulse text-rose-500" />
            <h3 className="text-sm font-bold">{activeTitle}</h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px]">
              <Users className="h-3 w-3" /> {activeWatch.activeViewers}/{activeWatch.maxConcurrentViewers}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {hasLiveMcq && (
              <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 p-1 text-[10.5px] font-bold">
                {(
                  [
                    { id: 'circle-sm', label: '● Circle' },
                    { id: 'circle-lg', label: '⬤ Big Circle' },
                    { id: 'split', label: '▭ Split' },
                    { id: 'full-video', label: 'Full Video' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setStudentViewMode(m.id)}
                    className={`rounded-lg px-2 py-1 transition cursor-pointer ${
                      studentViewMode === m.id ? 'bg-fuchsia-600 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
            <button type="button" onClick={leaveClassroom} className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer">
              Leave Classroom
            </button>
          </div>
        </div>

        {playerState === 'superseded' && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Your account opened this live class on another device. Single-device protection paused this stream.
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-12">
          {/* Live Stage (PW/Unacademy Live MCQ + Circle/Big/Full Teacher Video) + Live Poll */}
          <div className="space-y-4 lg:col-span-8">
            <div
              className={`relative overflow-hidden rounded-2xl border border-purple-500/35 bg-[#0C0620] shadow-xl ${
                effectiveMode === 'split' ? 'grid grid-cols-1 gap-3 p-3.5 md:grid-cols-12' : ''
              }`}
            >
              {/* Live Synced Interactive MCQ Board (shown in Circle & Split modes when teacher has MCQs) */}
              {hasLiveMcq && effectiveMode !== 'full-video' && activeMcqQ && (
                <div
                  className={`${
                    effectiveMode === 'split' ? 'md:col-span-7' : 'min-h-[380px] p-5 sm:p-6'
                  } flex flex-col justify-between rounded-2xl border border-purple-400/30 bg-gradient-to-br from-[#160B36] via-[#0F0828] to-[#0B061E] p-4 text-white`}
                >
                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-black text-slate-950">
                        Q.{(liveMcqSnap?.currentQuestionIndex ?? 0) + 1} / {liveMcqSnap?.questions.length ?? 1}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {answeredCount > 0 && (
                          <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-200">
                            Score: {scoredCorrect}/{answeredCount}
                          </span>
                        )}
                        <span className="rounded-full border border-fuchsia-400/40 bg-fuchsia-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-fuchsia-200">
                          LIVE MCQ · TAP TO ANSWER
                        </span>
                      </div>
                    </div>
                    <h4 className="text-base font-extrabold leading-snug text-white sm:text-lg">
                      {activeMcqQ.questionText}
                    </h4>
                    <div className="mt-4 space-y-2">
                      {activeMcqQ.options.map((opt, idx) => {
                        const isStudentPick = studentSelectedIdx === idx;
                        const isRevealed = teacherRevealedIdx !== null;
                        const isCorrectOpt = isRevealed && revealedCorrectIdx === idx;
                        const isWrongStudentPick = isRevealed && isStudentPick && revealedCorrectIdx !== null && revealedCorrectIdx !== idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleSelectLiveOption(idx)}
                            className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition cursor-pointer sm:text-sm ${
                              isCorrectOpt
                                ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 shadow-[0_0_16px_rgba(16,185,129,0.28)]'
                                : isWrongStudentPick
                                  ? 'border-rose-400 bg-rose-500/25 text-rose-100'
                                  : isStudentPick
                                    ? 'border-fuchsia-400 bg-fuchsia-500/25 text-white shadow-[0_0_14px_rgba(217,70,239,0.25)]'
                                    : 'border-purple-400/25 bg-white/5 text-purple-100 hover:border-fuchsia-400/60 hover:bg-white/10'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                                  isCorrectOpt
                                    ? 'bg-emerald-400 text-slate-950'
                                    : isWrongStudentPick
                                      ? 'bg-rose-400 text-slate-950'
                                      : isStudentPick
                                        ? 'bg-fuchsia-400 text-slate-950'
                                        : 'bg-white/10 text-purple-200'
                                }`}
                              >
                                {optLetters[idx] ?? idx + 1}
                              </span>
                              <span>{opt}</span>
                            </div>
                            <span className="shrink-0 text-[10px] font-black uppercase">
                              {isCorrectOpt && isStudentPick
                                ? '✓ Correct'
                                : isCorrectOpt
                                  ? '✓ Answer'
                                  : isWrongStudentPick
                                    ? '✗ Your Pick'
                                    : isStudentPick
                                      ? 'Your Answer'
                                      : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                      {studentSelectedIdx === undefined ? (
                        <span className="text-purple-200/80">
                          Tap any option ({optLetters.slice(0, activeMcqQ.options.length).join('/')}) to submit your live answer.
                        </span>
                      ) : teacherRevealedIdx === null ? (
                        <span className="text-fuchsia-200">
                          Your Answer: <strong>{optLetters[studentSelectedIdx]}</strong> · Waiting for teacher to reveal answer…
                        </span>
                      ) : revealedCorrectIdx === studentSelectedIdx ? (
                        <span className="text-emerald-300">✓ Correct Answer! Great job.</span>
                      ) : (
                        <span className="text-rose-300">
                          ✗ Incorrect · Correct Answer is <strong>{revealedCorrectIdx !== null ? optLetters[revealedCorrectIdx] : '—'}</strong>
                        </span>
                      )}
                    </div>

                    {liveMcqSnap?.showExplanation && activeMcqQ.explanation && (
                      <div className="mt-3 rounded-xl border border-emerald-400/40 bg-emerald-950/60 px-3.5 py-2 text-xs text-emerald-100">
                        <strong className="text-emerald-300">Explanation:</strong> {activeMcqQ.explanation}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Teacher Live Video — single persistent video element morphing smoothly between PW Circle, Big Circle, Split, and Full Video */}
              <div
                className={
                  isCircle
                    ? `absolute bottom-4 right-4 z-20 overflow-hidden rounded-full border-[3px] border-fuchsia-400 bg-black shadow-[0_0_28px_rgba(217,70,239,0.55)] ring-4 ring-purple-500/25 transition-all duration-200 ${
                        effectiveMode === 'circle-lg' ? 'h-40 w-40 sm:h-48 sm:w-48' : 'h-28 w-28 sm:h-36 sm:w-36'
                      }`
                    : effectiveMode === 'split'
                      ? 'relative aspect-video w-full overflow-hidden rounded-xl bg-black md:col-span-5 md:aspect-auto md:min-h-[320px]'
                      : 'relative aspect-video w-full overflow-hidden bg-black'
                }
              >
                {activeWatch.streamMode === 'youtube' && activeWatch.youtubeVideoId ? (
                  <iframe
                    title={activeTitle}
                    src={`https://www.youtube-nocookie.com/embed/${activeWatch.youtubeVideoId}?autoplay=1`}
                    className="h-full w-full"
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      controls={!isCircle}
                      className={`h-full w-full ${isCircle ? 'object-cover' : 'object-contain'}`}
                    />
                    {playerState === 'connecting' && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/70 text-[10px] font-bold text-purple-200">
                        Connecting video…
                      </div>
                    )}
                    {audioMutedByAutoplay && (
                      <button
                        type="button"
                        onClick={handleUnmuteVideo}
                        className="absolute bottom-2 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-black text-slate-950 shadow-lg hover:bg-amber-300 cursor-pointer"
                      >
                        Tap to Unmute
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {openPoll && (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-800">
                    <BarChart3 className="h-3.5 w-3.5" />
                    {openPoll.status === 'open' ? 'LIVE POLL — Tap to Vote' : 'Poll Result'}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600">{openPoll.totalVotes} votes</span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-slate-900">{openPoll.questionText}</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {openPoll.options.map((opt, idx) => {
                    const voted = votedMap[openPoll.id] !== undefined;
                    const pct = openPoll.totalVotes > 0 ? Math.round(((openPoll.counts[idx] || 0) / openPoll.totalVotes) * 100) : 0;
                    const isCorrect = openPoll.correctIndex === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={openPoll.status !== 'open' || voted}
                        onClick={() => void handleVotePoll(openPoll.id, idx)}
                        className={`rounded-xl border p-2.5 text-left text-xs transition ${
                          isCorrect
                            ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-900'
                            : votedMap[openPoll.id] === idx
                              ? 'border-indigo-500 bg-indigo-100 font-bold text-indigo-900'
                              : 'border-slate-200 bg-white hover:border-indigo-400'
                        }`}
                      >
                        <div className="flex justify-between">
                          <span>{opt}</span>
                          {(voted || openPoll.status === 'closed') && <span>{pct}%</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Live Chat & Ask Doubt */}
          <div className="flex h-[520px] flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-4">
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
              Live Classroom Chat &amp; Doubts
            </h4>
            <div className="my-3 flex-1 space-y-2 overflow-y-auto">
              {chatMsgs.map((m) => (
                <div key={m.id} className={`rounded-xl border p-2 text-xs ${m.isPinned ? 'border-indigo-300 bg-indigo-50' : m.isDoubt ? 'border-amber-200 bg-amber-50/50' : 'border-slate-100 bg-slate-50'}`}>
                  <p className="font-bold text-slate-900">
                    {m.senderName}
                    {m.senderRole === 'teacher' && <span className="ml-1 rounded bg-indigo-600 px-1 text-[9px] text-white">TEACHER</span>}
                    {m.isDoubt && <span className="ml-1 rounded bg-amber-500 px-1 text-[9px] text-white">{m.isResolved ? 'SOLVED' : 'DOUBT'}</span>}
                  </p>
                  <p className="mt-0.5 text-slate-700">{m.message}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleSendChat} className="space-y-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700">
                <input type="checkbox" checked={markAsDoubt} onChange={(e) => setMarkAsDoubt(e.target.checked)} />
                <HelpCircle className="h-3 w-3" /> Tag as Doubt for Teacher
              </label>
              <div className="flex gap-2">
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask a doubt or chat..."
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button type="submit" className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white">
                  Send
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Batches & Enrolled Classes Discovery View
  return (
    <div className="space-y-5">
      {notice && (
        <div className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${notice.kind === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
          {notice.text}
        </div>
      )}

      {/* My Enrolled Live Classes */}
      {isLoggedIn && mySessions.length > 0 && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <PlayCircle className="h-4 w-4 text-emerald-600" />
            My Enrolled LMS Live Classes
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mySessions.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${s.status === 'live' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                    {s.status.toUpperCase()}
                  </span>
                  <span className="text-[11px] text-slate-500">{s.activeViewers}/{s.maxConcurrentViewers} watching</span>
                </div>
                <h4 className="mt-2 text-xs font-bold text-slate-900">{s.title}</h4>
                <p className="mt-0.5 text-[11px] text-slate-500">{s.teacherName} · {s.subject}</p>
                <button
                  type="button"
                  onClick={() => void handleJoinClass(s)}
                  className="mt-3 w-full rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Join Live Classroom
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Discover Gated LMS Batches */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <GraduationCap className="h-4 w-4 text-indigo-600" />
          LMS Live Batches (Enroll to Unlock Self-Hosted Live Classes)
        </h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {discoverBatches.map((b) => (
            <div key={b.id} className="flex flex-col justify-between rounded-xl border border-slate-200 p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700">{b.subject}</span>
                  <span className="text-xs font-extrabold text-slate-900">{b.pricePaise > 0 ? `₹${(b.pricePaise / 100).toFixed(0)}` : 'FREE'}</span>
                </div>
                <h4 className="mt-2 text-sm font-bold text-slate-900">{b.title}</h4>
                <p className="mt-0.5 text-[11px] text-slate-500">By {b.teacherName} · {b.validityDays} days · {b.enrolledCount}/{b.maxStudents} seats</p>
                {b.description && <p className="mt-2 line-clamp-2 text-xs text-slate-600">{b.description}</p>}
              </div>

              <div className="mt-4">
                {b.myEnrollmentStatus === 'approved' ? (
                  <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Enrolled
                  </div>
                ) : b.myEnrollmentStatus === 'pending' ? (
                  <div className="rounded-xl bg-amber-50 px-3 py-2 text-center text-xs font-bold text-amber-700">
                    Pending Teacher Approval
                  </div>
                ) : (
                  <div className="space-y-2">
                    {b.pricePaise > 0 && (
                      <input
                        value={utrInputs[b.id] || ''}
                        onChange={(e) => setUtrInputs((prev) => ({ ...prev, [b.id]: e.target.value }))}
                        placeholder="Enter UPI UTR after payment..."
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => void handleEnroll(b)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      {b.pricePaise > 0 ? 'Submit UTR & Enroll' : 'Enroll Free'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {discoverBatches.length === 0 && (
            <p className="col-span-3 rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
              No active LMS Live Batches published yet.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

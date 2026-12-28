import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flag,
  LayoutGrid,
  List,
  Lock,
  RotateCcw,
  Share2,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { buildUpiUri } from '../../utils/subscription';
import {
  MCQ_STUDENT_FREE_TESTS,
  MCQ_STUDENT_MONTHLY_PASS_INR,
  type McqAttemptResult,
  type McqLeaderboardEntry,
  type McqQuestionView,
  type McqStudentAccount,
  type McqStudentPassOrder,
  type McqTestSeriesSummary,
} from './types';
import { parsePassageQuestion } from './mcqFormats';

interface McqTestRunnerProps {
  testSeries: McqTestSeriesSummary;
  questions: McqQuestionView[];
  requiresPass: boolean;
  upiId: string;
  upiPayeeName: string;
  initialLeaderboard: McqLeaderboardEntry[];
  studentAccount: McqStudentAccount | null;
  studentPassOrders: McqStudentPassOrder[];
  studentPassUtr: string;
  studentPassBusy: boolean;
  onChangePassUtr: (val: string) => void;
  onSubmitPassOrder: (ev: React.FormEvent) => void;
  onStudentUpdated: (student: McqStudentAccount) => void;
  onBack: () => void;
  onShare: (label: string, sharePath: string, text: string) => void;
  notify: (kind: 'ok' | 'err', text: string) => void;
}

type SolutionFilter = 'all' | 'wrong' | 'correct' | 'skipped';

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const CBT_DRAFT_PREFIX = 'mcqcast_cbt_draft_v1_';

export const McqTestRunner: React.FC<McqTestRunnerProps> = ({
  testSeries,
  questions,
  requiresPass,
  upiId,
  upiPayeeName,
  initialLeaderboard,
  studentAccount,
  studentPassOrders,
  studentPassUtr,
  studentPassBusy,
  onChangePassUtr,
  onSubmitPassOrder,
  onStudentUpdated,
  onBack,
  onShare,
  notify,
}) => {
  const totalDurationSeconds = useMemo(
    () =>
      testSeries.durationMinutes && testSeries.durationMinutes > 0
        ? testSeries.durationMinutes * 60
        : Math.max(5 * 60, questions.length * 60),
    [testSeries.durationMinutes, questions.length],
  );

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [markedReview, setMarkedReview] = useState<Set<string>>(() => new Set());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [timeLeft, setTimeLeft] = useState(totalDurationSeconds);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [result, setResult] = useState<McqAttemptResult | null>(null);
  const [solutionFilter, setSolutionFilter] = useState<SolutionFilter>('all');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const autoSubmittedRef = useRef(false);
  const [reportingQuestion, setReportingQuestion] = useState<{ questionId: string; questionNumber: number; questionText: string } | null>(null);
  const [reportReason, setReportReason] = useState('Wrong Answer Key');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportedQuestionIds, setReportedQuestionIds] = useState<Set<string>>(() => new Set());

  const handleSubmitQuestionReport = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!reportingQuestion) return;
    setReportBusy(true);
    try {
      await apiRequest('/api/public/mcq-studio/question-reports', {
        method: 'POST',
        body: JSON.stringify({
          testId: testSeries.id,
          questionId: reportingQuestion.questionId,
          questionNumber: reportingQuestion.questionNumber,
          reason: reportReason,
          details: reportDetails.trim(),
          reporterName: studentAccount?.fullName || 'Student',
        }),
      });
      setReportedQuestionIds((prev) => {
        const next = new Set(prev);
        next.add(reportingQuestion.questionId);
        return next;
      });
      notify('ok', `Question #${reportingQuestion.questionNumber} reported to the teacher.`);
      setReportingQuestion(null);
      setReportDetails('');
      setReportReason('Wrong Answer Key');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not submit question report.');
    } finally {
      setReportBusy(false);
    }
  };

  const isLocked = Boolean(
    requiresPass ||
      (studentAccount && !studentAccount.hasActivePass && studentAccount.freeTestsRemaining <= 0),
  );

  const draftStorageKey = `${CBT_DRAFT_PREFIX}${testSeries.id}`;

  const clearCbtDraft = useCallback(() => {
    try {
      window.sessionStorage.removeItem(draftStorageKey);
    } catch {
      // Ignore storage quota/private-mode errors
    }
  }, [draftStorageKey]);

  // Reset state whenever testSeries changes (and auto-restore any active in-progress CBT draft)
  useEffect(() => {
    let restoredAnswers: Record<string, number> = {};
    let restoredMarked = new Set<string>();
    let restoredIndex = 0;
    let restoredTimeLeft = totalDurationSeconds;
    let didRestore = false;
    try {
      const raw = window.sessionStorage.getItem(draftStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          answers?: Record<string, number>;
          markedReview?: string[];
          currentIndex?: number;
          timeLeft?: number;
        };
        const validIds = new Set(questions.map((q) => q.id));
        const cleanAnswers: Record<string, number> = {};
        if (parsed.answers && typeof parsed.answers === 'object') {
          for (const [qid, optIdx] of Object.entries(parsed.answers)) {
            if (validIds.has(qid) && typeof optIdx === 'number' && Number.isInteger(optIdx) && optIdx >= 0) {
              cleanAnswers[qid] = optIdx;
            }
          }
        }
        const cleanMarked = new Set(
          Array.isArray(parsed.markedReview) ? parsed.markedReview.filter((id) => validIds.has(id)) : [],
        );
        const hasProgress = Object.keys(cleanAnswers).length > 0 || cleanMarked.size > 0;
        if (hasProgress && typeof parsed.timeLeft === 'number' && parsed.timeLeft > 5 && parsed.timeLeft <= totalDurationSeconds) {
          restoredAnswers = cleanAnswers;
          restoredMarked = cleanMarked;
          restoredIndex =
            typeof parsed.currentIndex === 'number' && parsed.currentIndex >= 0 && parsed.currentIndex < questions.length
              ? parsed.currentIndex
              : 0;
          restoredTimeLeft = Math.floor(parsed.timeLeft);
          didRestore = true;
        }
      }
    } catch {
      // Ignore malformed storage
    }
    setAnswers(restoredAnswers);
    setMarkedReview(restoredMarked);
    setCurrentIndex(restoredIndex);
    setTimeLeft(restoredTimeLeft);
    setResult(null);
    setShowConfirmModal(false);
    setSolutionFilter('all');
    setReportingQuestion(null);
    setReportDetails('');
    setReportReason('Wrong Answer Key');
    setReportedQuestionIds(new Set());
    submittingRef.current = false;
    autoSubmittedRef.current = false;
    if (didRestore) {
      notify('ok', `Restored your in-progress test (${Object.keys(restoredAnswers).length} answered).`);
    }
  }, [testSeries.id, totalDurationSeconds, draftStorageKey, questions.length]);

  const gradeLocallyForGuest = useCallback(
    (timeTakenSeconds: number): McqAttemptResult | null => {
      if (questions.length === 0 || !questions.every((q) => typeof q.correctIndex === 'number')) {
        return null;
      }
      const defaultMarks = testSeries.marksPerQuestion ?? 1;
      const defaultNeg = testSeries.negativeMarks ?? 0;
      let correctCount = 0;
      let wrongCount = 0;
      let skippedCount = 0;
      let rawMarks = 0;
      let rawMaxMarks = 0;
      const breakdown = questions.map((q) => {
        const qMarks = q.points ?? defaultMarks;
        const qNeg = q.negativeMarks ?? defaultNeg;
        const correctIndex = Number(q.correctIndex ?? 0);
        const selectedIndex = answers[q.id] !== undefined ? Number(answers[q.id]) : null;
        const isCorrect = selectedIndex !== null && selectedIndex === correctIndex;
        rawMaxMarks += qMarks;
        if (selectedIndex === null) {
          skippedCount += 1;
        } else if (isCorrect) {
          correctCount += 1;
          rawMarks += qMarks;
        } else {
          wrongCount += 1;
          rawMarks -= qNeg;
        }
        return {
          questionId: q.id,
          selectedIndex,
          correctIndex,
          isCorrect,
          explanation: q.explanation ?? '',
        };
      });
      const marksObtained = Math.round(rawMarks * 100) / 100;
      const maxMarks = Math.round(rawMaxMarks * 100) / 100;
      const percentage = maxMarks > 0 ? Math.max(0, Math.round((marksObtained / maxMarks) * 100)) : 0;
      const attempted = correctCount + wrongCount;
      const accuracy = attempted > 0 ? Math.round((correctCount / attempted) * 100) : 0;
      return {
        score: correctCount,
        total: questions.length,
        marksObtained,
        maxMarks,
        marksPerQuestion: defaultMarks,
        negativeMarks: defaultNeg,
        percentage,
        correctCount,
        wrongCount,
        skippedCount,
        accuracy,
        timeTakenSeconds,
        rank: null,
        totalParticipants: 0,
        percentile: null,
        leaderboard: [],
        breakdown,
      };
    },
    [questions, answers, testSeries.marksPerQuestion, testSeries.negativeMarks],
  );

  const submittingRef = useRef(false);

  const handleSubmit = useCallback(
    async (isAuto = false) => {
      if (submittingRef.current || submitting || result || isLocked) return;
      submittingRef.current = true;
      setSubmitting(true);
      setShowConfirmModal(false);
      const timeTakenSeconds = Math.max(1, totalDurationSeconds - timeLeft);
      try {
        const res = await apiRequest<{
          result: McqAttemptResult;
          student?: McqStudentAccount | null;
          academyShareCreditedPaise?: number;
        }>(`/api/mcq-studio/test-series/${encodeURIComponent(testSeries.id)}/attempt`, {
          method: 'POST',
          body: JSON.stringify({ answers, timeTakenSeconds }),
        });
        clearCbtDraft();
        setResult(res.result);
        if (res.student) {
          onStudentUpdated(res.student);
        }
        notify(
          'ok',
          isAuto
            ? `Time up! Test auto-submitted — Score: ${res.result.score}/${res.result.total} (${res.result.percentage}%).`
            : `Test submitted! Score: ${res.result.score}/${res.result.total} (${res.result.percentage}%).`,
        );
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Could not submit test.';
        // Never bypass scheduled launch lock (even for guests) or Student Pass paywall with local grading
        const isHardBlock =
          /launch/i.test(errMsg) ||
          (Boolean(studentAccount) && /pass|recharge|free tests are used/i.test(errMsg));
        const localResult = !isHardBlock ? gradeLocallyForGuest(timeTakenSeconds) : null;
        if (localResult) {
          clearCbtDraft();
          setResult(localResult);
          notify(
            'ok',
            isAuto
              ? `Time up! Scorecard ready — ${localResult.marksObtained}/${localResult.maxMarks} Marks (${localResult.percentage}%).`
              : `Scorecard ready — ${localResult.marksObtained}/${localResult.maxMarks} Marks (${localResult.percentage}%). Sign in to save rank.`,
          );
        } else {
          notify('err', errMsg);
        }
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [submitting, result, isLocked, totalDurationSeconds, timeLeft, testSeries.id, answers, studentAccount, onStudentUpdated, notify, gradeLocallyForGuest],
  );

  const handleSubmitRef = useRef(handleSubmit);
  handleSubmitRef.current = handleSubmit;

  // Countdown timer (stable interval without per-second recreation)
  useEffect(() => {
    if (isLocked || result || questions.length === 0) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isLocked, result, questions.length]);

  // Auto-submit once when timer hits 0
  useEffect(() => {
    if (timeLeft === 0 && !isLocked && !result && questions.length > 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      void handleSubmitRef.current(true);
    }
  }, [timeLeft, isLocked, result, questions.length]);

  const handleRetake = () => {
    if (studentAccount && !studentAccount.hasActivePass && studentAccount.freeTestsRemaining <= 0) {
      notify('err', `Your ${MCQ_STUDENT_FREE_TESTS} free tests are used. Recharge ₹${MCQ_STUDENT_MONTHLY_PASS_INR}/month pass to continue.`);
      return;
    }
    clearCbtDraft();
    setAnswers({});
    setMarkedReview(new Set());
    setCurrentIndex(0);
    setTimeLeft(totalDurationSeconds);
    setResult(null);
    setSolutionFilter('all');
    setShowConfirmModal(false);
    submittingRef.current = false;
    autoSubmittedRef.current = false;
  };

  const toggleReview = (qId: string) => {
    setMarkedReview((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      return next;
    });
  };

  const clearAnswer = (qId: string) => {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[qId];
      return next;
    });
  };

  const answeredCount = Object.keys(answers).length;
  const markedCount = markedReview.size;
  const unansweredCount = Math.max(0, questions.length - answeredCount);

  const upiUri = useMemo(
    () =>
      buildUpiUri({
        upiId,
        payeeName: upiPayeeName,
        amountPaise: MCQ_STUDENT_MONTHLY_PASS_INR * 100,
        note: `MCQCast Student Pass ${studentAccount?.email || ''}`.trim(),
      }),
    [upiId, upiPayeeName, studentAccount?.email],
  );

  const upiQrSvg = useMemo(() => generateQrSvgMarkup(upiUri, 2), [upiUri]);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedUpi(true);
      notify('ok', `UPI ID copied: ${upiId}`);
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      notify('err', 'Could not copy UPI ID.');
    }
  };

  const sharePath = `/mcq-studio?test=${encodeURIComponent(testSeries.id)}`;

  const handleWhatsAppShareScore = () => {
    if (!result) return;
    const rankLine = result.rank ? ` | Rank #${result.rank}/${result.totalParticipants}` : '';
    const msg = `I scored ${result.score}/${result.total} (${result.percentage}%${rankLine}) in "${testSeries.title}" on MCQCast! Try this test: ${window.location.origin}${sharePath}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const leaderboardToShow = result?.leaderboard ?? initialLeaderboard;
  const currentQ = questions[currentIndex] ?? null;

  // Auto-save in-progress CBT attempt to sessionStorage so accidental refresh never wipes answers
  useEffect(() => {
    if (isLocked || result || questions.length === 0) return;
    if (answeredCount === 0 && markedCount === 0) return;
    try {
      window.sessionStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          answers,
          markedReview: Array.from(markedReview),
          currentIndex,
          timeLeft,
          savedAt: Date.now(),
        }),
      );
    } catch {
      // Ignore storage errors
    }
  }, [isLocked, result, questions.length, answeredCount, markedCount, draftStorageKey, answers, markedReview, currentIndex, timeLeft]);

  // Accidental browser close / reload guard during active CBT exam
  useEffect(() => {
    if (isLocked || result || answeredCount === 0) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isLocked, result, answeredCount]);

  // Pro CBT keyboard shortcuts (Testbook / NTA style): A-D or 1-4 select, ArrowLeft/Right navigate, R review, C clear
  useEffect(() => {
    if (isLocked || result || viewMode !== 'single' || showConfirmModal || reportingQuestion || !currentQ) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'arrowright') {
        e.preventDefault();
        setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1));
        return;
      }
      if (key === 'arrowleft') {
        e.preventDefault();
        setCurrentIndex((prev) => Math.max(0, prev - 1));
        return;
      }
      const optMap: Record<string, number> = { '1': 0, a: 0, '2': 1, b: 1, '3': 2, c: 2, '4': 3, d: 3 };
      if (key in optMap) {
        const idx = optMap[key];
        if (idx < currentQ.options.length) {
          e.preventDefault();
          setAnswers((prev) => ({ ...prev, [currentQ.id]: idx }));
        }
        return;
      }
      if (key === 'r') {
        e.preventDefault();
        toggleReview(currentQ.id);
        return;
      }
      if (key === 'c' && answers[currentQ.id] !== undefined) {
        e.preventDefault();
        clearAnswer(currentQ.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLocked, result, viewMode, showConfirmModal, reportingQuestion, currentQ, questions.length, answers]);

  const handleSafeBack = () => {
    if (!result && !isLocked && answeredCount > 0) {
      const ok = window.confirm(
        `You have ${answeredCount} answered question(s) in this test. Exit anyway? (Your progress is auto-saved for this browser session.)`,
      );
      if (!ok) return;
    }
    onBack();
  };

  // Section-wise performance analytics for multi-section tests (Testbook / PW style scorecard)
  const sectionStats = useMemo(() => {
    if (!result) return [];
    const map = new Map<
      string,
      { name: string; total: number; attempted: number; correct: number; wrong: number; skipped: number; marks: number; maxMarks: number }
    >();
    const breakdownById = new Map(result.breakdown.map((b) => [b.questionId, b]));
    const defMarks = testSeries.marksPerQuestion ?? 1;
    const defNeg = testSeries.negativeMarks ?? 0;
    for (const q of questions) {
      const sec = (q.sectionName || 'Section A').trim() || 'Section A';
      const cur = map.get(sec) || { name: sec, total: 0, attempted: 0, correct: 0, wrong: 0, skipped: 0, marks: 0, maxMarks: 0 };
      const qMarks = q.points ?? defMarks;
      const qNeg = q.negativeMarks ?? defNeg;
      const b = breakdownById.get(q.id);
      cur.total += 1;
      cur.maxMarks += qMarks;
      if (!b || b.selectedIndex === null) {
        cur.skipped += 1;
      } else if (b.isCorrect) {
        cur.attempted += 1;
        cur.correct += 1;
        cur.marks += qMarks;
      } else {
        cur.attempted += 1;
        cur.wrong += 1;
        cur.marks -= qNeg;
      }
      map.set(sec, cur);
    }
    return map.size >= 2
      ? Array.from(map.values()).map((s) => ({
          ...s,
          marks: Math.round(s.marks * 100) / 100,
          maxMarks: Math.round(s.maxMarks * 100) / 100,
          accuracy: s.attempted > 0 ? Math.round((s.correct / s.attempted) * 100) : 0,
        }))
      : [];
  }, [result, questions, testSeries.marksPerQuestion, testSeries.negativeMarks]);

  const filteredQuestionsForResult = useMemo(() => {
    if (!result) return [];
    return questions
      .map((q, idx) => ({
        q,
        idx,
        breakdown: result.breakdown.find((b) => b.questionId === q.id),
      }))
      .filter(({ breakdown }) => {
        if (!breakdown) return true;
        if (solutionFilter === 'all') return true;
        if (solutionFilter === 'correct') return breakdown.isCorrect;
        if (solutionFilter === 'skipped') return breakdown.selectedIndex === null;
        return breakdown.selectedIndex !== null && !breakdown.isCorrect;
      });
  }, [questions, result, solutionFilter]);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={handleSafeBack}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#0B1942] hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-black text-[#0B1942] sm:text-base">{testSeries.title}</h2>
            <p className="text-[11px] font-semibold text-slate-500">
              {testSeries.subject} · {testSeries.teacherName} · {testSeries.questionCount} MCQs
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isLocked && !result && questions.length > 0 && (
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-xs font-black ${
                timeLeft <= 60
                  ? 'animate-pulse bg-rose-100 text-rose-700 ring-1 ring-rose-300'
                  : 'bg-[#0B1942] text-white'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {formatClock(timeLeft)}
            </div>
          )}

          {studentAccount && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-black ${
                studentAccount.hasActivePass
                  ? 'bg-emerald-100 text-emerald-800'
                  : studentAccount.freeTestsRemaining > 0
                    ? 'bg-purple-100 text-purple-800'
                    : 'bg-rose-100 text-rose-700'
              }`}
            >
              {studentAccount.hasActivePass
                ? `Active Pass${studentAccount.passExpiresAt ? ` till ${new Date(studentAccount.passExpiresAt).toLocaleDateString('en-IN')}` : ''}`
                : `${studentAccount.freeTestsRemaining} / ${MCQ_STUDENT_FREE_TESTS} Free Tests Left`}
            </span>
          )}

          <button
            type="button"
            onClick={() =>
              onShare(
                'Test Series',
                sharePath,
                `Attempt "${testSeries.title}" (${testSeries.questionCount} MCQs) on MCQCast (Powered by ELTNOY Technology):`,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" /> Share
          </button>
        </div>
      </div>

      {/* ================= LOCKED STATE: 0 FREE TESTS LEFT -> BUILT-IN UPI QR PASS BOX ================= */}
      {isLocked ? (
        <div className="overflow-hidden rounded-3xl border-2 border-amber-300 bg-white shadow-sm">
          <div className="bg-gradient-to-r from-[#0B1942] via-[#2E1065] to-[#0D9488] px-6 py-5 text-white">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-0.5 text-[11px] font-black text-[#0B1942]">
              <Lock className="h-3.5 w-3.5" /> Free Limit Reached ({MCQ_STUDENT_FREE_TESTS}/{MCQ_STUDENT_FREE_TESTS} Used)
            </div>
            <h3 className="mt-2.5 text-xl font-black">
              Unlock Unlimited Tests with ₹{MCQ_STUDENT_MONTHLY_PASS_INR}/Month Student Pass
            </h3>
            <p className="mt-1 text-xs text-slate-200">
              Scan the official UPI QR below, pay ₹{MCQ_STUDENT_MONTHLY_PASS_INR} for 30 days of unlimited MCQ tests across all academies, and enter your UTR number. Every paid test also credits a revenue share directly to the academy&apos;s Wallet 2.
            </p>
          </div>

          <div className="grid gap-6 p-6 md:grid-cols-12">
            {/* Scannable UPI QR Code */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50/70 p-5 md:col-span-5">
              <div
                className="h-44 w-44 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: upiQrSvg }}
              />
              <p className="mt-3 text-xs font-black text-[#0B1942]">Scan with PhonePe / GPay / Paytm</p>
              <p className="text-[11px] font-bold text-emerald-700">Amount: ₹{MCQ_STUDENT_MONTHLY_PASS_INR} · 30 Days Validity</p>
              <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-mono font-bold text-slate-700">
                <span>{upiId}</span>
                <button
                  type="button"
                  onClick={() => void handleCopyUpi()}
                  className="rounded-md p-1 text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                  title="Copy UPI ID"
                >
                  {copiedUpi ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {/* UTR Submission Form */}
            <div className="flex flex-col justify-center space-y-4 md:col-span-7">
              <div>
                <h4 className="text-base font-black text-[#0B1942]">Step 2: Submit UPI Transaction / UTR Number</h4>
                <p className="mt-1 text-xs text-slate-600">
                  Payment ke baad 12-digit UTR / Reference Number yahan enter karein. Verify hote hi aapka 30-day unlimited pass active ho jayega.
                </p>
              </div>

              <form onSubmit={onSubmitPassOrder} className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-slate-700">UPI UTR / Reference Number *</label>
                  <input
                    required
                    value={studentPassUtr}
                    onChange={(e) => onChangePassUtr(e.target.value)}
                    placeholder="e.g. 435612987654"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs font-bold text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={studentPassBusy || studentPassUtr.trim().length < 6}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B1942] to-[#0D9488] py-2.5 text-xs font-black text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  {studentPassBusy ? 'Submitting Pass Request…' : `Submit ₹${MCQ_STUDENT_MONTHLY_PASS_INR}/Month Pass UTR`}
                </button>
              </form>

              {studentPassOrders.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <p className="font-black">Recent Pass Request</p>
                  <p className="mt-0.5">
                    UTR: <span className="font-mono font-bold">{studentPassOrders[0].utrNumber}</span> · Status:{' '}
                    <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-black uppercase">
                      {studentPassOrders[0].status.replace('_', ' ')}
                    </span>
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : result ? (
        /* ================= RESULT SCORECARD + LEADERBOARD + SOLUTIONS ================= */
        <div className="space-y-5">
          {/* Top Scorecard Hero */}
          <div className="overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-sm">
            <div className="bg-gradient-to-r from-[#0B1942] via-[#1E1B4B] to-[#065F46] p-6 text-white">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-0.5 text-[11px] font-black text-emerald-200">
                    <Trophy className="h-3.5 w-3.5" /> Test Completed · Official Scorecard
                  </span>
                  <h3 className="mt-2 text-2xl font-black sm:text-3xl">
                    {result.score} / {result.total} Correct{' '}
                    <span className="text-lg font-extrabold text-emerald-300">({result.percentage}%)</span>
                  </h3>
                  {result.marksObtained !== undefined && result.maxMarks !== undefined && (
                    <p className="mt-0.5 text-xs font-extrabold text-emerald-100">
                      Net Marks: {result.marksObtained} / {result.maxMarks}
                      {(result.negativeMarks ?? 0) > 0 ? ` (Negative: -${result.negativeMarks})` : ''}
                    </p>
                  )}
                  {result.rank && result.totalParticipants ? (
                    <p className="mt-1 text-xs font-bold text-amber-300">
                      🏆 Rank #{result.rank} out of {result.totalParticipants} students · Top {Math.max(1, 100 - (result.percentile ?? 50) + 1)}% ({result.percentile}th Percentile)
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleWhatsAppShareScore}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-4 py-2 text-xs font-black text-white shadow-xs hover:brightness-105 cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" /> Share on WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-black text-[#0B1942] shadow-xs hover:bg-slate-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Retake Test
                  </button>
                </div>
              </div>
            </div>

            {/* 4 Key Metrics */}
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:p-5">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-center">
                <p className="text-[11px] font-bold text-emerald-700">Correct</p>
                <p className="mt-1 text-xl font-black text-emerald-800">{result.correctCount ?? result.score}</p>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 text-center">
                <p className="text-[11px] font-bold text-rose-700">Wrong</p>
                <p className="mt-1 text-xl font-black text-rose-700">{result.wrongCount ?? 0}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-center">
                <p className="text-[11px] font-bold text-slate-600">Skipped</p>
                <p className="mt-1 text-xl font-black text-slate-800">{result.skippedCount ?? 0}</p>
              </div>
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-center">
                <p className="text-[11px] font-bold text-indigo-700">Accuracy · Speed</p>
                <p className="mt-1 text-lg font-black text-indigo-900">
                  {result.accuracy ?? result.percentage}% · {formatClock(result.timeTakenSeconds ?? 0)}
                </p>
                <p className="text-[10px] font-bold text-indigo-600">
                  ~{Math.max(1, Math.round((result.timeTakenSeconds ?? 0) / Math.max(1, result.total)))}s / Q
                </p>
              </div>
            </div>
          </div>

          {/* Section-Wise Performance Analysis (auto-shown for multi-section exams) */}
          {sectionStats.length >= 2 && (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-[#0B1942]">Section-Wise Performance</h3>
                <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-bold text-[#6D28D9]">
                  {sectionStats.length} Sections
                </span>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      <th className="py-2 pr-3">Section</th>
                      <th className="py-2 pr-3 text-center">Attempted</th>
                      <th className="py-2 pr-3 text-center">Correct</th>
                      <th className="py-2 pr-3 text-center">Wrong</th>
                      <th className="py-2 pr-3 text-center">Accuracy</th>
                      <th className="py-2 text-right">Marks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sectionStats.map((sec) => (
                      <tr key={sec.name}>
                        <td className="py-2.5 pr-3 font-extrabold text-[#0B1942]">{sec.name}</td>
                        <td className="py-2.5 pr-3 text-center font-bold text-slate-700">
                          {sec.attempted} / {sec.total}
                        </td>
                        <td className="py-2.5 pr-3 text-center font-extrabold text-emerald-700">{sec.correct}</td>
                        <td className="py-2.5 pr-3 text-center font-extrabold text-rose-600">{sec.wrong}</td>
                        <td className="py-2.5 pr-3 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className={`h-full rounded-full ${sec.accuracy >= 70 ? 'bg-emerald-500' : sec.accuracy >= 40 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                style={{ width: `${Math.min(100, sec.accuracy)}%` }}
                              />
                            </div>
                            <span className="font-extrabold text-slate-800">{sec.accuracy}%</span>
                          </div>
                        </td>
                        <td className="py-2.5 text-right font-black text-[#0B1942]">
                          {sec.marks} / {sec.maxMarks}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Top 10 Rank Leaderboard */}
          {leaderboardToShow.length > 0 && (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-2 text-sm font-black text-[#0B1942]">
                  <Award className="h-4 w-4 text-amber-500" /> Top Rankers Leaderboard
                </h3>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                  Best attempt per student
                </span>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      <th className="py-2 pr-3">Rank</th>
                      <th className="py-2 pr-3">Student</th>
                      <th className="py-2 pr-3 text-center">Score</th>
                      <th className="py-2 pr-3 text-center">%</th>
                      <th className="py-2 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {leaderboardToShow.map((row) => (
                      <tr
                        key={`${row.rank}-${row.studentName}-${row.timeTakenSeconds}`}
                        className={row.isCurrentUser ? 'bg-emerald-50/80 font-black text-emerald-950' : ''}
                      >
                        <td className="py-2 pr-3 font-black text-[#0B1942]">
                          {row.rank === 1 ? '🥇 #1' : row.rank === 2 ? '🥈 #2' : row.rank === 3 ? '🥉 #3' : `#${row.rank}`}
                        </td>
                        <td className="py-2 pr-3 font-bold">
                          {row.studentName} {row.isCurrentUser && <span className="ml-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] text-white">YOU</span>}
                        </td>
                        <td className="py-2 pr-3 text-center font-extrabold">
                          {row.score} / {row.total}
                        </td>
                        <td className="py-2 pr-3 text-center font-bold text-indigo-700">{row.percentage}%</td>
                        <td className="py-2 text-right font-mono text-slate-600">{formatClock(row.timeTakenSeconds)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Solution Review with Filters */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-[#0B1942]">Detailed Solutions &amp; Explanations</h3>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
                {(
                  [
                    { id: 'all', label: `All (${questions.length})` },
                    { id: 'wrong', label: `Wrong (${result.wrongCount ?? 0})` },
                    { id: 'correct', label: `Correct (${result.correctCount ?? result.score})` },
                    { id: 'skipped', label: `Skipped (${result.skippedCount ?? 0})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSolutionFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                      solutionFilter === f.id ? 'bg-white text-[#0B1942] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-4">
              {filteredQuestionsForResult.length === 0 ? (
                <p className="rounded-2xl bg-slate-50 p-6 text-center text-xs font-semibold text-slate-500">
                  No questions match this filter.
                </p>
              ) : (
                filteredQuestionsForResult.map(({ q, idx, breakdown }) => {
                  const parsedQ = parsePassageQuestion(q.questionText);
                  return (
                  <div key={q.id} className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                    {parsedQ.passageGroupId && parsedQ.passageText && (
                      <div className="mb-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 space-y-1">
                        <p className="text-[10.5px] font-black uppercase tracking-wider text-indigo-800">
                          {parsedQ.passageTitle || 'Reading Passage'}
                        </p>
                        <p className="whitespace-pre-wrap text-xs font-medium leading-relaxed text-slate-700">
                          {parsedQ.passageText}
                        </p>
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-extrabold text-slate-900">
                        Q{idx + 1}. {parsedQ.questionBody}
                      </p>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReportingQuestion({ questionId: q.id, questionNumber: idx + 1, questionText: parsedQ.questionBody });
                            setReportReason('Wrong Answer Key');
                            setReportDetails('');
                          }}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                            reportedQuestionIds.has(q.id)
                              ? 'border-amber-300 bg-amber-50 text-amber-800'
                              : 'border-rose-200 bg-white text-rose-600 hover:bg-rose-50'
                          }`}
                        >
                          <AlertTriangle className="h-3 w-3" />
                          {reportedQuestionIds.has(q.id) ? 'Reported' : 'Report'}
                        </button>
                        {breakdown?.selectedIndex === null ? (
                          <span className="shrink-0 rounded-full bg-slate-200 px-2.5 py-0.5 text-[10px] font-black text-slate-700">
                            Skipped
                          </span>
                        ) : breakdown?.isCorrect ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" /> Correct
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-black text-rose-700">
                            <XCircle className="h-3 w-3" /> Wrong
                          </span>
                        )}
                      </div>
                    </div>
                    {q.questionImageUrl && (
                      <img
                        src={q.questionImageUrl}
                        alt={`Question ${idx + 1}`}
                        className="mt-2 max-h-48 rounded-xl border border-slate-200 object-contain"
                      />
                    )}

                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oIdx) => {
                        const isCorrectAns = breakdown?.correctIndex === oIdx;
                        const isWrongSelected = breakdown && breakdown.selectedIndex === oIdx && !breakdown.isCorrect;
                        const optImg = q.optionImages?.[oIdx];
                        return (
                          <div
                            key={oIdx}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                              isCorrectAns
                                ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                                : isWrongSelected
                                  ? 'border-rose-400 bg-rose-50 text-rose-900'
                                  : 'border-slate-200 bg-white text-slate-700'
                            }`}
                          >
                            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-slate-100 font-black text-[#0B1942]">
                              {String.fromCharCode(65 + oIdx)}
                            </span>
                            <div className="flex-1 space-y-1">
                              {opt && <span>{opt}</span>}
                              {optImg && <img src={optImg} alt={`Option ${String.fromCharCode(65 + oIdx)}`} className="max-h-20 rounded-lg border border-slate-200 object-contain" />}
                            </div>
                            {isCorrectAns && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                            {isWrongSelected && <XCircle className="h-4 w-4 shrink-0 text-rose-600" />}
                          </div>
                        );
                      })}
                    </div>

                    {breakdown?.explanation && (
                      <div className="mt-2.5 rounded-xl border border-indigo-100 bg-indigo-50/60 px-3 py-2 text-xs text-indigo-950">
                        <strong>Explanation:</strong> {breakdown.explanation}
                      </div>
                    )}
                  </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : (
        /* ================= ACTIVE CBT EXAM INTERFACE ================= */
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Main Question Area */}
          <div className="space-y-4 lg:col-span-8">
            {/* Exam Instructions Banner (if teacher added instructions) */}
            {testSeries.description && testSeries.description.trim() && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 px-4 py-3 text-xs text-emerald-950">
                <p className="text-[11px] font-black uppercase tracking-wider text-emerald-800">Exam Instructions</p>
                <p className="mt-1 whitespace-pre-line font-medium leading-relaxed">{testSeries.description}</p>
              </div>
            )}

            {/* Section Tabs Bar (auto-shown when test has 2+ non-empty sections) */}
            {(() => {
              const secMap = new Map<string, { firstIdx: number; count: number }>();
              questions.forEach((q, idx) => {
                const sec = (q.sectionName || 'Section A').trim() || 'Section A';
                const existing = secMap.get(sec);
                if (existing) existing.count += 1;
                else secMap.set(sec, { firstIdx: idx, count: 1 });
              });
              if (secMap.size <= 1) return null;
              const activeSecName = (currentQ?.sectionName || 'Section A').trim() || 'Section A';
              return (
                <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#D8C7FF] bg-[#F5F0FF]/80 px-3.5 py-2">
                  <span className="mr-1 text-[10px] font-black uppercase tracking-wider text-[#6D28D9]">Sections:</span>
                  {Array.from(secMap.entries()).map(([secName, info]) => {
                    const isCur = activeSecName === secName;
                    return (
                      <button
                        key={secName}
                        type="button"
                        onClick={() => {
                          setViewMode('single');
                          setCurrentIndex(info.firstIdx);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-extrabold transition cursor-pointer ${
                          isCur
                            ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs'
                            : 'border-[#D8C7FF] bg-white text-[#2E1065] hover:bg-[#EDE6FF]'
                        }`}
                      >
                        <span>{secName}</span>
                        <span className={`rounded-full px-1.5 text-[10px] ${isCur ? 'bg-white/20 text-white' : 'bg-[#F5F0FF] text-[#6D28D9]'}`}>
                          {info.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            {/* Mode Switcher Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5">
              <p className="text-xs font-extrabold text-slate-700">
                {viewMode === 'single'
                  ? `Question ${currentIndex + 1} of ${questions.length}`
                  : `Showing all ${questions.length} questions`}
              </p>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setViewMode('single')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 cursor-pointer ${
                    viewMode === 'single' ? 'bg-white text-[#0B1942] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <LayoutGrid className="h-3 w-3" /> CBT Mode
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('all')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 cursor-pointer ${
                    viewMode === 'all' ? 'bg-white text-[#0B1942] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <List className="h-3 w-3" /> All Questions
                </button>
              </div>
            </div>

            {questions.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-xs font-semibold text-slate-500">
                No active questions found in this test series yet.
              </div>
            ) : viewMode === 'single' && currentQ ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {currentQ.sectionName && (
                      <span className="rounded-lg bg-[#EDE6FF] px-2.5 py-1 text-[11px] font-black text-[#6D28D9]">
                        {currentQ.sectionName}
                      </span>
                    )}
                    <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-black text-indigo-800">
                      Q.{currentIndex + 1} · +{currentQ.points ?? testSeries.marksPerQuestion ?? 1} Mark{(currentQ.points ?? testSeries.marksPerQuestion ?? 1) > 1 ? 's' : ''} ·{' '}
                      {(currentQ.negativeMarks ?? testSeries.negativeMarks ?? 0) > 0
                        ? `-${currentQ.negativeMarks ?? testSeries.negativeMarks} Negative`
                        : 'No Negative Marking'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const parsedCur = parsePassageQuestion(currentQ.questionText);
                        setReportingQuestion({
                          questionId: currentQ.id,
                          questionNumber: currentIndex + 1,
                          questionText: parsedCur.questionBody,
                        });
                        setReportReason('Wrong Answer Key');
                        setReportDetails('');
                      }}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                        reportedQuestionIds.has(currentQ.id)
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : 'border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100'
                      }`}
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {reportedQuestionIds.has(currentQ.id) ? 'Reported' : 'Report Question'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleReview(currentQ.id)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                        markedReview.has(currentQ.id)
                          ? 'border-purple-500 bg-purple-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-purple-50'
                      }`}
                    >
                      <Flag className="h-3 w-3" />
                      {markedReview.has(currentQ.id) ? 'Marked for Review' : 'Mark for Review'}
                    </button>
                  </div>
                </div>

                {(() => {
                  const parsedCur = parsePassageQuestion(currentQ.questionText);
                  return (
                    <>
                      {parsedCur.passageGroupId && parsedCur.passageText && (
                        <div className="mt-4 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-1.5">
                          <p className="text-[11px] font-black uppercase tracking-wider text-indigo-800">
                            {parsedCur.passageTitle || 'Reading Passage / Directions'}
                          </p>
                          <p className="whitespace-pre-wrap text-xs sm:text-sm font-medium leading-relaxed text-slate-800">
                            {parsedCur.passageText}
                          </p>
                        </div>
                      )}
                      <h3 className="mt-4 text-base font-black leading-relaxed text-slate-900 sm:text-lg">
                        {parsedCur.questionBody}
                      </h3>
                    </>
                  );
                })()}
                {currentQ.questionImageUrl && (
                  <img
                    src={currentQ.questionImageUrl}
                    alt={`Question ${currentIndex + 1}`}
                    className="mt-3 max-h-56 rounded-2xl border border-slate-200 object-contain"
                  />
                )}

                <div className="mt-5 space-y-2.5">
                  {currentQ.options.map((opt, oIdx) => {
                    const selected = answers[currentQ.id] === oIdx;
                    const optImg = currentQ.optionImages?.[oIdx];
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: oIdx }))}
                        className={`flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-xs font-bold transition cursor-pointer sm:text-sm ${
                          selected
                            ? 'border-[#6D28D9] bg-purple-50 text-[#231059] shadow-xs'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`grid h-7 w-7 shrink-0 place-items-center rounded-xl text-xs font-black ${
                            selected ? 'bg-[#6D28D9] text-white' : 'bg-slate-100 text-[#0B1942]'
                          }`}
                        >
                          {String.fromCharCode(65 + oIdx)}
                        </span>
                        <span className="flex-1 space-y-1">
                          {opt && <span className="block">{opt}</span>}
                          {optImg && <img src={optImg} alt={`Option ${String.fromCharCode(65 + oIdx)}`} className="max-h-24 rounded-lg border border-slate-200 object-contain" />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* CBT Footer Controls */}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentIndex === 0}
                      onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" /> Previous
                    </button>
                    {answers[currentQ.id] !== undefined && (
                      <button
                        type="button"
                        onClick={() => clearAnswer(currentQ.id)}
                        className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        Clear Response
                      </button>
                    )}
                  </div>

                  {currentIndex < questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1))}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1942] px-5 py-2 text-xs font-black text-white hover:bg-[#162B66] cursor-pointer"
                    >
                      Save &amp; Next <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setShowConfirmModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-black text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Finish &amp; Submit
                    </button>
                  )}
                </div>
                <p className="mt-2.5 hidden text-[10px] font-semibold text-slate-400 sm:block">
                  Shortcuts: <span className="font-bold text-slate-500">A–D / 1–4</span> select option ·{' '}
                  <span className="font-bold text-slate-500">← / →</span> prev/next ·{' '}
                  <span className="font-bold text-slate-500">R</span> mark review ·{' '}
                  <span className="font-bold text-slate-500">C</span> clear
                </p>
              </div>
            ) : (
              /* All Questions Vertical View */
              <div className="space-y-4">
                {questions.map((q, idx) => {
                  const parsedQ = parsePassageQuestion(q.questionText);
                  return (
                  <div key={q.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
                    {parsedQ.passageGroupId && parsedQ.passageText && (
                      <div className="mb-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5 space-y-1">
                        <p className="text-[10.5px] font-black uppercase tracking-wider text-indigo-800">
                          {parsedQ.passageTitle || 'Reading Passage / Directions'}
                        </p>
                        <p className="whitespace-pre-wrap text-xs font-medium leading-relaxed text-slate-700">
                          {parsedQ.passageText}
                        </p>
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-extrabold text-slate-900">
                        {idx + 1}. {parsedQ.questionBody}{' '}
                        <span className="ml-1 text-[10px] font-bold text-indigo-600">
                          (+{q.points ?? testSeries.marksPerQuestion ?? 1}{(q.negativeMarks ?? testSeries.negativeMarks ?? 0) > 0 ? ` / -${q.negativeMarks ?? testSeries.negativeMarks}` : ''})
                        </span>
                      </p>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReportingQuestion({ questionId: q.id, questionNumber: idx + 1, questionText: parsedQ.questionBody });
                            setReportReason('Wrong Answer Key');
                            setReportDetails('');
                          }}
                          className={`rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer ${
                            reportedQuestionIds.has(q.id)
                              ? 'border-amber-300 bg-amber-50 text-amber-800'
                              : 'border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100'
                          }`}
                        >
                          <AlertTriangle className="inline h-3 w-3" /> {reportedQuestionIds.has(q.id) ? 'Reported' : 'Report'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleReview(q.id)}
                          className={`rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer ${
                            markedReview.has(q.id)
                              ? 'border-purple-500 bg-purple-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          <Flag className="inline h-3 w-3" /> {markedReview.has(q.id) ? 'Marked' : 'Review'}
                        </button>
                      </div>
                    </div>
                    {q.questionImageUrl && (
                      <img
                        src={q.questionImageUrl}
                        alt={`Question ${idx + 1}`}
                        className="mt-2 max-h-48 rounded-xl border border-slate-200 object-contain"
                      />
                    )}
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oIdx) => {
                        const selected = answers[q.id] === oIdx;
                        const optImg = q.optionImages?.[oIdx];
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition cursor-pointer ${
                              selected
                                ? 'border-[#6D28D9] bg-purple-50 text-[#231059]'
                                : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span
                              className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg text-[11px] font-black ${
                                selected ? 'bg-[#6D28D9] text-white' : 'bg-white text-[#0B1942]'
                              }`}
                            >
                              {String.fromCharCode(65 + oIdx)}
                            </span>
                            <span className="flex-1 space-y-1">
                              {opt && <span className="block">{opt}</span>}
                              {optImg && <img src={optImg} alt={`Option ${String.fromCharCode(65 + oIdx)}`} className="max-h-20 rounded-lg border border-slate-200 object-contain" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Question Palette Sidebar */}
          <div className="space-y-4 lg:col-span-4">
            <div className="sticky top-20 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Question Palette</h3>

              {/* Status Counters */}
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
                <div className="rounded-xl bg-emerald-50 p-2 font-bold text-emerald-800">
                  <p className="text-base font-black">{answeredCount}</p>
                  <p>Answered</p>
                </div>
                <div className="rounded-xl bg-purple-50 p-2 font-bold text-purple-800">
                  <p className="text-base font-black">{markedCount}</p>
                  <p>Review</p>
                </div>
                <div className="rounded-xl bg-slate-100 p-2 font-bold text-slate-600">
                  <p className="text-base font-black">{unansweredCount}</p>
                  <p>Left</p>
                </div>
              </div>

              {/* Numbered Grid */}
              <div className="mt-4 grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const isAns = answers[q.id] !== undefined;
                  const isRev = markedReview.has(q.id);
                  const isCur = viewMode === 'single' && currentIndex === idx;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setViewMode('single');
                      }}
                      className={`grid h-9 w-full place-items-center rounded-xl text-xs font-black transition cursor-pointer ${
                        isRev
                          ? 'bg-purple-600 text-white'
                          : isAns
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      } ${isCur ? 'ring-2 ring-[#0B1942] ring-offset-2' : ''}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-[10.5px] font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Answered</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-purple-600" /> Review</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> Unanswered</span>
              </div>

              <button
                type="button"
                disabled={submitting || questions.length === 0}
                onClick={() => setShowConfirmModal(true)}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0B1942] to-[#0D9488] py-3 text-xs font-black text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? 'Submitting Test…' : 'Submit Test & View Rank'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUBMIT CONFIRMATION MODAL ================= */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2.5 text-[#0B1942]">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              <h3 className="text-base font-black">Submit Test Confirmation</h3>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Please review your progress before submitting <strong>{testSeries.title}</strong>:
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-emerald-50 p-2.5 font-black text-emerald-800">
                <p className="text-lg">{answeredCount}</p>
                <p className="text-[10px]">Answered</p>
              </div>
              <div className="rounded-xl bg-purple-50 p-2.5 font-black text-purple-800">
                <p className="text-lg">{markedCount}</p>
                <p className="text-[10px]">Marked</p>
              </div>
              <div className="rounded-xl bg-rose-50 p-2.5 font-black text-rose-700">
                <p className="text-lg">{unansweredCount}</p>
                <p className="text-[10px]">Skipped</p>
              </div>
            </div>
            {studentAccount && !studentAccount.hasActivePass && (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900">
                Submitting will use 1 of your {studentAccount.freeTestsRemaining} remaining free tests.
              </p>
            )}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Continue Test
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit(false)}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-black text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Submitting…' : 'Yes, Submit Now'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= REPORT QUESTION MODAL ================= */}
      {reportingQuestion && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => void handleSubmitQuestionReport(e)}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[#0B1942]">
                <AlertTriangle className="h-5 w-5 text-rose-500" />
                <h3 className="text-base font-black">Report Question #{reportingQuestion.questionNumber}</h3>
              </div>
              <button
                type="button"
                onClick={() => setReportingQuestion(null)}
                className="rounded-lg px-2 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="line-clamp-2 rounded-xl bg-slate-50 p-2.5 text-xs font-semibold text-slate-700 border border-slate-200/80">
              {reportingQuestion.questionText}
            </p>
            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-[#0B1942]">What is wrong with this question?</label>
              <div className="grid grid-cols-2 gap-2">
                {['Wrong Answer Key', 'Typo / Unclear Question', 'Wrong Options', 'Other'].map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setReportReason(reason)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition cursor-pointer ${
                      reportReason === reason
                        ? 'border-rose-500 bg-rose-50 text-rose-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-extrabold text-[#0B1942]">Additional Note (Optional)</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="e.g. Option B should be 42 instead of 24..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-800 focus:border-rose-500 focus:outline-none"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReportingQuestion(null)}
                className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-black text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {reportBusy ? 'Sending…' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileCheck2,
  FileText,
  GraduationCap,
  Calendar,
  IndianRupee,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Megaphone,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  ExternalLink,
  XCircle,
} from 'lucide-react';
import { TestCompletionCertificate, type CertificateSectionRow } from './TestCompletionCertificate';
import { RewardedAdGateModal, type PublicRevenueAd, type RewardedAdPurpose } from './RewardedAdGateModal';
import { downloadSolutionSheet } from './solutionSheetExport';
import { parsePassageQuestion } from './mcqFormats';

interface PrivateTestPortalPageProps {
  academyHandle: string;
  testCode: string;
  onHome?: () => void;
}

interface AcademyBranding {
  academyName: string;
  academyHandle: string;
  directorName?: string;
  logoUrl: string;
  bannerUrl: string;
  tagline: string;
  accentColor: string;
}

interface PortalTestSeries {
  id: string;
  title: string;
  subject: string;
  examLevel?: string;
  description?: string;
  teacherName: string;
  isFree?: boolean;
  pricePaise: number;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeMarks: number;
  questionCount: number;
}

interface PrivateLinkMeta {
  validityMode: 'period' | 'days' | 'month' | 'lifetime';
  validityDays?: number | null;
  expiresAt: string | null;
  serialNumber: number | null;
}

interface PortalQuestion {
  id: string;
  orderIndex: number;
  questionText: string;
  questionImageUrl?: string;
  options: string[];
  optionImages?: string[];
  correctIndex?: number;
  explanation?: string;
  points: number;
  negativeMarks: number;
  sectionName?: string;
}

interface AttemptBreakdownItem {
  questionId: string;
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
}

interface AttemptResult {
  score: number;
  total: number;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracy: number;
  timeTakenSeconds: number;
  breakdown: AttemptBreakdownItem[];
}

function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PrivateTestPortalPage: React.FC<PrivateTestPortalPageProps> = ({
  academyHandle,
  testCode,
  onHome,
}) => {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isExpiredLink, setIsExpiredLink] = useState(false);
  const [testSeries, setTestSeries] = useState<PortalTestSeries | null>(null);
  const [branding, setBranding] = useState<AcademyBranding | null>(null);
  const [linkMeta, setLinkMeta] = useState<PrivateLinkMeta | null>(null);
  const [questions, setQuestions] = useState<PortalQuestion[]>([]);

  const [phase, setPhase] = useState<'entry' | 'running' | 'result'>('entry');
  const [studentName, setStudentName] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentMobile, setStudentMobile] = useState('');
  const [studentRoll, setStudentRoll] = useState('');
  const studentRollOrPhone = studentRoll.trim()
    ? `Roll: ${studentRoll.trim()} · Mob: ${studentMobile.trim()}`
    : studentMobile.trim();
  const [entryError, setEntryError] = useState<string | null>(null);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [lockedEmailInfo, setLockedEmailInfo] = useState<{ email: string; submittedAt?: string } | null>(null);

  // ELTNOY Email OTP verification state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpVerifiedEmail, setOtpVerifiedEmail] = useState<string | null>(null);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [markedReview, setMarkedReview] = useState<Record<string, boolean>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const startedAtRef = useRef<number>(0);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [showReview, setShowReview] = useState(false);
  const [showCertificate, setShowCertificate] = useState(false);

  // 30-second Rewarded Ad Gate & Live Revenue Ads state (synced from Super Admin -> Revenue & Ads)
  const [adGateOpen, setAdGateOpen] = useState(false);
  const [adGatePurpose, setAdGatePurpose] = useState<RewardedAdPurpose>('certificate');
  const [certificateUnlocked, setCertificateUnlocked] = useState(false);
  const [solutionUnlocked, setSolutionUnlocked] = useState(false);
  const [publicAds, setPublicAds] = useState<PublicRevenueAd[]>([]);
  const [adRotateTick, setAdRotateTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetch('/api/public/revenue-ads', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.ads)) {
          setPublicAds(data.ads);
        }
      })
      .catch(() => {
        // silently fall back to demo ad cards
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (publicAds.length <= 1) return;
    const timer = window.setInterval(() => {
      setAdRotateTick((prev) => (prev + 1) % publicAds.length);
    }, 12000);
    return () => window.clearInterval(timer);
  }, [publicAds.length]);

  const trackPublicAdClick = useCallback((adId: string) => {
    if (!adId) return;
    fetch(`/api/public/revenue-ads/${encodeURIComponent(adId)}/click`, {
      method: 'POST',
      credentials: 'same-origin',
    }).catch(() => {});
  }, []);

  const leftRailAd = publicAds.length > 0 ? publicAds[adRotateTick % publicAds.length] : null;
  const rightRailAd =
    publicAds.length > 1
      ? publicAds[(adRotateTick + 1) % publicAds.length]
      : publicAds[0] ?? null;

  const loadTest = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setIsExpiredLink(false);
    try {
      const res = await fetch(
        `/api/public/mcq-studio/mcq-mart/${encodeURIComponent(testCode)}/questions`,
        { credentials: 'same-origin' },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 410 || data?.code === 'LINK_EXPIRED') {
          setIsExpiredLink(true);
        }
        throw new Error(data?.message || data?.error || 'Could not load this test link.');
      }
      const loadedSeries = data.testSeries || null;
      setTestSeries(loadedSeries);
      setBranding(data.academyBranding || null);
      setLinkMeta(data.privateLinkMeta || null);
      setQuestions(Array.isArray(data.questions) ? data.questions : []);
      if (loadedSeries?.id) {
        try {
          const saved = window.localStorage.getItem(`mcqcast_attempted_${loadedSeries.id}`);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed?.email) {
              setLockedEmailInfo({ email: String(parsed.email), submittedAt: parsed.submittedAt });
              setStudentEmail(String(parsed.email));
            }
          }
        } catch {
          // ignore storage errors
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open this test link.');
    } finally {
      setLoading(false);
    }
  }, [testCode]);

  useEffect(() => {
    void loadTest();
  }, [loadTest]);

  const submittingRef = useRef(false);

  const handleSubmit = useCallback(
    async (autoSubmitted = false) => {
      if (submittingRef.current || submitting || phase !== 'running') return;
      if (!autoSubmitted) {
        const answeredCount = Object.keys(answers).length;
        const ok = window.confirm(
          `Submit test now?\nAnswered: ${answeredCount} / ${questions.length}\nUnanswered: ${Math.max(0, questions.length - answeredCount)}`,
        );
        if (!ok) return;
        if (submittingRef.current) return;
      }
      submittingRef.current = true;
      setSubmitting(true);
      setSubmitError(null);
      const elapsedSec = startedAtRef.current
        ? Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
        : 0;
      try {
        const cleanEmail = studentEmail.trim().toLowerCase();
        const res = await fetch(
          `/api/public/mcq-studio/mcq-mart/${encodeURIComponent(testCode)}/private-attempt`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({
              studentName: studentName.trim(),
              studentClass: studentClass.trim(),
              studentEmail: cleanEmail,
              studentMobile: studentMobile.trim(),
              studentRoll: studentRoll.trim(),
              studentRollOrPhone: studentRollOrPhone.trim(),
              answers,
              timeTakenSeconds: elapsedSec,
            }),
          },
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.result) {
          if (res.status === 410 || data?.code === 'LINK_EXPIRED') {
            setIsExpiredLink(true);
            setErrorMsg(data?.message || data?.error || 'This private test link has expired.');
            setPhase('entry');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
          if (res.status === 409 || data?.code === 'ALREADY_ATTEMPTED') {
            if (testSeries?.id && cleanEmail) {
              try {
                window.localStorage.setItem(
                  `mcqcast_attempted_${testSeries.id}`,
                  JSON.stringify({ email: cleanEmail, submittedAt: new Date().toISOString() }),
                );
              } catch {
                // ignore storage errors
              }
            }
            setLockedEmailInfo({ email: cleanEmail, submittedAt: new Date().toISOString() });
            setPhase('entry');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
          throw new Error(data?.message || data?.error || 'Failed to submit test.');
        }
        if (testSeries?.id && cleanEmail) {
          try {
            window.localStorage.setItem(
              `mcqcast_attempted_${testSeries.id}`,
              JSON.stringify({ email: cleanEmail, submittedAt: new Date().toISOString() }),
            );
          } catch {
            // ignore storage errors
          }
        }
        setLockedEmailInfo({ email: cleanEmail, submittedAt: new Date().toISOString() });
        setResult(data.result);
        setPhase('result');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        setSubmitError(err instanceof Error ? err.message : 'Failed to submit test. Please try again.');
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [answers, phase, questions.length, studentClass, studentEmail, studentMobile, studentName, studentRoll, studentRollOrPhone, submitting, testCode, testSeries?.id],
  );

  const autoSubmitTriggeredRef = useRef(false);
  const handleSubmitRef = useRef(handleSubmit);
  handleSubmitRef.current = handleSubmit;

  // Stable 1-second countdown interval (never resets when selecting answers)
  useEffect(() => {
    if (phase !== 'running') return undefined;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  // Trigger auto-submit strictly once when countdown reaches 0
  useEffect(() => {
    if (phase === 'running' && remainingSeconds <= 0 && !autoSubmitTriggeredRef.current) {
      autoSubmitTriggeredRef.current = true;
      void handleSubmitRef.current(true);
    }
  }, [phase, remainingSeconds]);

  // OTP resend cooldown countdown
  useEffect(() => {
    if (otpCooldown <= 0) return undefined;
    const t = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [otpCooldown]);

  const handleSendOtp = async () => {
    const cleanEmail = studentEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setOtpError('Please enter a valid Email ID first.');
      return;
    }
    setOtpSending(true);
    setOtpError(null);
    setOtpNotice(null);
    setEntryError(null);
    try {
      const res = await fetch(
        `/api/public/mcq-studio/mcq-mart/${encodeURIComponent(testCode)}/private-otp/send`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ email: cleanEmail, studentName: studentName.trim() }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 410 || data?.code === 'LINK_EXPIRED') {
          setIsExpiredLink(true);
          setErrorMsg(data?.message || 'This private test link has expired.');
          return;
        }
        if (res.status === 409 || data?.code === 'ALREADY_ATTEMPTED') {
          setLockedEmailInfo({ email: cleanEmail });
          return;
        }
        throw new Error(data?.message || data?.error || 'Could not send OTP.');
      }
      setOtpSent(true);
      setOtpCode('');
      setOtpCooldown(30);
      setOtpNotice(data?.message || `6-digit ELTNOY OTP sent to ${cleanEmail}.`);
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Failed to send OTP. Please try again.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleanEmail = studentEmail.trim().toLowerCase();
    const cleanOtp = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6) {
      setOtpError('Enter the 6-digit OTP received in your email.');
      return;
    }
    setOtpVerifying(true);
    setOtpError(null);
    try {
      const res = await fetch(
        `/api/public/mcq-studio/mcq-mart/${encodeURIComponent(testCode)}/private-otp/verify`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ email: cleanEmail, otp: cleanOtp }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.verified) {
        throw new Error(data?.message || data?.error || 'Invalid OTP. Please check and retry.');
      }
      setOtpVerifiedEmail(cleanEmail);
      setOtpNotice('Email verified via ELTNOY OTP!');
      setOtpError(null);
      setEntryError(null);
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleStartTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setEntryError('Please enter your full name to start the test.');
      return;
    }
    if (!studentClass.trim()) {
      setEntryError('Please enter your Class / Batch to start the test.');
      return;
    }
    const cleanMobile = studentMobile.replace(/\D/g, '');
    if (cleanMobile.length < 10) {
      setEntryError('Please enter a valid 10-digit Mobile Number to start the test.');
      return;
    }
    const cleanEmail = studentEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEntryError('Please enter a valid Email ID to start the test.');
      return;
    }
    if (otpVerifiedEmail !== cleanEmail) {
      setEntryError('Please verify your Email ID with the 6-digit ELTNOY OTP before starting the test.');
      return;
    }
    if (questions.length === 0) {
      setEntryError('This test has no questions yet.');
      return;
    }
    setEntryError(null);
    setCheckingEmail(true);
    try {
      const res = await fetch(
        `/api/public/mcq-studio/mcq-mart/${encodeURIComponent(testCode)}/check-email`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ email: cleanEmail }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 410 || data?.code === 'LINK_EXPIRED') {
          setIsExpiredLink(true);
          setErrorMsg(data?.message || 'This private test link has expired.');
          return;
        }
        throw new Error(data?.message || data?.error || 'Could not verify email.');
      }
      if (data?.alreadyAttempted) {
        setLockedEmailInfo({ email: cleanEmail, submittedAt: data.attemptedAt || undefined });
        if (testSeries?.id) {
          try {
            window.localStorage.setItem(
              `mcqcast_attempted_${testSeries.id}`,
              JSON.stringify({ email: cleanEmail, submittedAt: data.attemptedAt || new Date().toISOString() }),
            );
          } catch {
            // ignore
          }
        }
        setEntryError(
          `This test has already been submitted with ${cleanEmail}. This link cannot be reopened with the same email ID.`,
        );
        return;
      }
    } catch (err) {
      setEntryError(err instanceof Error ? err.message : 'Unable to verify email. Please try again.');
      return;
    } finally {
      setCheckingEmail(false);
    }

    setAnswers({});
    setMarkedReview({});
    setCurrentIdx(0);
    setResult(null);
    setShowReview(false);
    setShowCertificate(false);
    autoSubmitTriggeredRef.current = false;
    const totalSec = Math.max(60, (testSeries?.durationMinutes || 30) * 60);
    setRemainingSeconds(totalSec);
    startedAtRef.current = Date.now();
    setPhase('running');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const accentColor = branding?.accentColor || '#7C3AED';
  const academyName = branding?.academyName || testSeries?.teacherName || academyHandle || 'Academy';
  const currentQuestion = questions[currentIdx] || null;
  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);
  const markedCount = useMemo(() => Object.values(markedReview).filter(Boolean).length, [markedReview]);
  const breakdownByQId = useMemo(() => {
    const map = new Map<string, AttemptBreakdownItem>();
    if (result?.breakdown) {
      for (const b of result.breakdown) map.set(b.questionId, b);
    }
    return map;
  }, [result]);

  const certificateSections = useMemo<CertificateSectionRow[]>(() => {
    if (!result || questions.length === 0) return [];
    const buckets = new Map<string, {
      questions: number;
      correct: number;
      incorrect: number;
      unattempted: number;
      marksObtained: number;
      maxMarks: number;
    }>();
    for (const q of questions) {
      const sec = (q.sectionName || testSeries?.subject || 'General').trim() || 'General';
      const cur = buckets.get(sec) ?? {
        questions: 0,
        correct: 0,
        incorrect: 0,
        unattempted: 0,
        marksObtained: 0,
        maxMarks: 0,
      };
      const b = breakdownByQId.get(q.id);
      const pts = Number.isFinite(q.points) && q.points > 0 ? q.points : (testSeries?.marksPerQuestion ?? 1);
      const neg = Number.isFinite(q.negativeMarks) && q.negativeMarks >= 0 ? q.negativeMarks : (testSeries?.negativeMarks ?? 0);
      cur.questions += 1;
      cur.maxMarks += pts;
      const sel = b?.selectedIndex ?? null;
      if (sel === null) {
        cur.unattempted += 1;
      } else if (b?.isCorrect) {
        cur.correct += 1;
        cur.marksObtained += pts;
      } else {
        cur.incorrect += 1;
        cur.marksObtained -= neg;
      }
      buckets.set(sec, cur);
    }
    return Array.from(buckets.entries()).map(([sectionName, st]) => {
      const roundedMarks = Math.round(st.marksObtained * 100) / 100;
      const roundedMax = Math.round(st.maxMarks * 100) / 100;
      const pct = roundedMax > 0 ? Math.max(0, Math.round((roundedMarks / roundedMax) * 100)) : 0;
      return {
        sectionName,
        questions: st.questions,
        correct: st.correct,
        incorrect: st.incorrect,
        unattempted: st.unattempted,
        marksObtained: roundedMarks,
        maxMarks: roundedMax,
        percentage: pct,
      };
    });
  }, [result, questions, breakdownByQId, testSeries?.subject, testSeries?.marksPerQuestion, testSeries?.negativeMarks]);

  const priceRupees = testSeries ? Math.round((testSeries.pricePaise || 0) / 100) : 0;
  const isPaid = testSeries ? testSeries.isFree === false && priceRupees > 0 : false;
  const isCurrentEmailVerified = Boolean(
    otpVerifiedEmail && otpVerifiedEmail === studentEmail.trim().toLowerCase(),
  );

  const triggerSolutionDownload = useCallback(() => {
    if (!result || !testSeries) return;
    downloadSolutionSheet({
      academyName,
      academyTagline: branding?.tagline,
      academyLogoUrl: branding?.logoUrl,
      testTitle: testSeries.title,
      subject: testSeries.subject || 'General',
      studentName: studentName.trim(),
      studentClass: studentClass.trim() || undefined,
      studentEmail: studentEmail.trim().toLowerCase(),
      studentRollOrPhone: studentRollOrPhone.trim() || undefined,
      marksObtained: result.marksObtained,
      maxMarks: result.maxMarks,
      percentage: result.percentage,
      accuracy: result.accuracy,
      correctCount: result.correctCount,
      wrongCount: result.wrongCount,
      skippedCount: result.skippedCount,
      timeTakenFormatted: formatDurationClock(result.timeTakenSeconds),
      questions: questions.map((q) => {
        const b = breakdownByQId.get(q.id);
        const sel = b?.selectedIndex ?? null;
        const corr = b?.correctIndex ?? q.correctIndex ?? 0;
        return {
          id: q.id,
          questionText: q.questionText,
          questionImageUrl: q.questionImageUrl,
          options: q.options,
          optionImages: q.optionImages,
          sectionName: q.sectionName,
          points: q.points,
          negativeMarks: q.negativeMarks,
          selectedIndex: sel,
          correctIndex: corr,
          isCorrect: b ? b.isCorrect : sel === corr,
          explanation: b?.explanation || q.explanation || '',
        };
      }),
    });
  }, [
    academyName,
    branding?.logoUrl,
    branding?.tagline,
    breakdownByQId,
    questions,
    result,
    studentClass,
    studentEmail,
    studentName,
    studentRollOrPhone,
    testSeries,
  ]);

  const handleCertificateClick = () => {
    if (showCertificate) {
      setShowCertificate(false);
      return;
    }
    if (certificateUnlocked) {
      setShowCertificate(true);
      return;
    }
    setAdGatePurpose('certificate');
    setAdGateOpen(true);
  };

  const handleSolutionClick = () => {
    if (solutionUnlocked) {
      triggerSolutionDownload();
      return;
    }
    setAdGatePurpose('solution');
    setAdGateOpen(true);
  };

  const handleRewardedAdUnlocked = () => {
    setAdGateOpen(false);
    if (adGatePurpose === 'certificate') {
      setCertificateUnlocked(true);
      setShowCertificate(true);
    } else {
      setSolutionUnlocked(true);
      triggerSolutionDownload();
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F5FA] text-slate-900">
      {/* Minimal Top Bar — ONLY MCQCast Main Logo & Private Test Badge */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onHome}
            className="flex items-center gap-2.5 text-left transition hover:opacity-85 cursor-pointer"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D28D9] to-[#4F46E5] text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-base font-black tracking-tight text-slate-900">
                MCQ<span className="text-[#6D28D9]">Cast</span>
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                ELTNOY Technology
              </span>
            </span>
          </button>

          {phase === 'running' ? (
            <div
              className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-black tabular-nums ${
                remainingSeconds <= 120
                  ? 'border-rose-300 bg-rose-50 text-rose-700 animate-pulse'
                  : 'border-violet-200 bg-violet-50 text-violet-800'
              }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatDurationClock(remainingSeconds)}</span>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Official Academy Link
            </span>
          )}
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1480px] items-start justify-center gap-4 px-2 sm:px-4">
        {/* Left Sticky Desktop Google Ads Rail (Creator Revenue Sharing) */}
        <aside
          aria-label="Sponsored Advertisement Left"
          data-ad-slot="mcqcast-side-left-rail"
          className="hidden xl:flex w-[180px] 2xl:w-[210px] shrink-0 sticky top-20 py-7 flex-col gap-4"
        >
          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-1.5">
              <span className="inline-flex items-center gap-1 text-[9.5px] font-black uppercase tracking-wider text-slate-500">
                <Megaphone className="h-3 w-3 text-violet-600" />
                Ad • Google Ads
              </span>
              <span className="text-[9px] font-bold text-slate-400">160×600</span>
            </div>
            <div className="p-3.5 space-y-3">
              {leftRailAd ? (
                <div className={`overflow-hidden rounded-xl bg-gradient-to-br ${leftRailAd.gradient || 'from-[#0D2254] to-[#2563EB]'} text-white shadow-xs`}>
                  {leftRailAd.imageUrl && (
                    <img
                      src={leftRailAd.imageUrl}
                      alt={leftRailAd.title}
                      className="h-28 w-full object-cover"
                    />
                  )}
                  <div className="p-3.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 truncate">
                      {leftRailAd.sponsorName || leftRailAd.badge || 'Sponsored'}
                    </p>
                    <p className="mt-1 text-xs font-black leading-snug line-clamp-2">{leftRailAd.title}</p>
                    <p className="mt-1.5 text-[10.5px] leading-relaxed text-white/85 line-clamp-3">
                      {leftRailAd.subtitle}
                    </p>
                    {leftRailAd.externalUrl ? (
                      <a
                        href={leftRailAd.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackPublicAdClick(leftRailAd.id)}
                        className="mt-3 flex items-center justify-center gap-1 rounded-lg bg-white/95 py-1.5 text-[10.5px] font-black text-[#0D2254] hover:bg-white transition"
                      >
                        {leftRailAd.ctaLabel || 'Explore Now'}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    ) : (
                      <div className="mt-3 rounded-lg bg-white/95 py-1.5 text-center text-[10.5px] font-black text-[#0D2254]">
                        {leftRailAd.ctaLabel || 'Explore Now'}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-gradient-to-br from-[#0D2254] to-[#2563EB] p-3.5 text-white">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">Sponsored</p>
                  <p className="mt-1 text-xs font-black leading-snug">All-India Free Mock Test Series 2026</p>
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-white/85">
                    Practice SSC, Banking, Defence &amp; Board exams with instant rank analysis.
                  </p>
                  <div className="mt-3 rounded-lg bg-white/95 py-1.5 text-center text-[10.5px] font-black text-[#0D2254]">
                    Explore Now
                  </div>
                </div>
              )}
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3 text-center">
                <p className="text-[10px] font-extrabold text-slate-600">Google AdSense Slot</p>
                <p className="mt-0.5 text-[9.5px] text-slate-400">
                  {publicAds.length > 0 ? 'Synced with Revenue & Ads' : 'Demo Ad • Managed via Ads Panel'}
                </p>
              </div>
            </div>
            <div className="border-t border-slate-100 bg-emerald-50/70 px-3 py-2 text-center text-[9.5px] font-bold text-emerald-800">
              Ad revenue shared with {academyName}
            </div>
          </div>
        </aside>

      <main className="min-w-0 flex-1 max-w-5xl px-2 py-5 sm:px-4 sm:py-7 space-y-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white py-20 shadow-sm">
            <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
            <p className="mt-3 text-sm font-bold text-slate-600">Loading private test...</p>
          </div>
        ) : errorMsg || !testSeries ? (
          <div className="rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-sm">
            {isExpiredLink ? (
              <Lock className="mx-auto h-10 w-10 text-rose-500" />
            ) : (
              <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
            )}
            <h1 className="mt-3 text-lg font-black text-slate-900">
              {isExpiredLink ? 'Private Test Link Expired' : 'Unable to Open Test Link'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">{errorMsg || 'This private test link is unavailable.'}</p>
            {!isExpiredLink && (
              <button
                type="button"
                onClick={() => void loadTest()}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-700 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Academy Banner & Logo Hero — Always Visible at Top */}
            <section className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm">
              {branding?.bannerUrl ? (
                <div className="w-full overflow-hidden bg-slate-100">
                  <img
                    src={branding.bannerUrl}
                    alt={`${academyName} Banner`}
                    className="h-auto max-h-60 w-full object-cover sm:max-h-72"
                  />
                </div>
              ) : (
                <div
                  className="h-28 w-full sm:h-36"
                  style={{
                    background: `linear-gradient(125deg, ${accentColor}, #312E81 70%, #1E1B4B)`,
                  }}
                />
              )}

              <div className="relative flex flex-col gap-4 px-5 pb-5 pt-4 sm:flex-row sm:items-end sm:justify-between sm:px-7">
                <div className="flex items-end gap-4">
                  <div className="-mt-12 flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-white shadow-md sm:h-24 sm:w-24">
                    {branding?.logoUrl ? (
                      <img
                        src={branding.logoUrl}
                        alt={academyName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-center justify-center text-2xl font-black text-white"
                        style={{ backgroundColor: accentColor }}
                      >
                        {academyName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="pb-0.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-violet-700">
                      {academyName}
                    </p>
                    <h1 className="text-lg font-black text-slate-900 sm:text-2xl">
                      {testSeries.title}
                    </h1>
                    {branding?.tagline && (
                      <p className="mt-0.5 text-xs font-medium text-slate-500">{branding.tagline}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                    <FileText className="h-3.5 w-3.5 text-violet-600" />
                    {questions.length} Qs
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                    <Clock className="h-3.5 w-3.5 text-violet-600" />
                    {testSeries.durationMinutes} min
                  </span>
                  {isPaid ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800">
                      <IndianRupee className="h-3.5 w-3.5" />
                      {priceRupees} Paid
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                      <Sparkles className="h-3.5 w-3.5" />
                      Free Test
                    </span>
                  )}
                  {linkMeta && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-extrabold text-blue-800">
                      <Calendar className="h-3.5 w-3.5" />
                      {linkMeta.validityMode === 'lifetime'
                        ? 'Valid Lifetime'
                        : linkMeta.expiresAt
                          ? `Valid till ${new Date(linkMeta.expiresAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' })}`
                          : 'Limited Period'}
                    </span>
                  )}
                </div>
              </div>
            </section>

            {/* PHASE 1: Student Entry Screen */}
            {phase === 'entry' && (
              <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                <h2 className="text-lg font-black text-slate-900">Enter Your Details to Begin</h2>
                <p className="mt-1 text-xs font-medium text-slate-500">
                  Your score, accuracy, and completion time will be recorded in {academyName}&apos;s report card.
                </p>

                <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-2xl border border-slate-100 bg-slate-50/80 p-3 text-center">
                  <div>
                    <p className="text-[11px] font-bold text-slate-500">Subject</p>
                    <p className="mt-0.5 text-xs font-extrabold text-slate-900 truncate">{testSeries.subject || 'General'}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-slate-500">Marking</p>
                    <p className="mt-0.5 text-xs font-extrabold text-slate-900">
                      +{testSeries.marksPerQuestion} / -{testSeries.negativeMarks}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-slate-500">Duration</p>
                    <p className="mt-0.5 text-xs font-extrabold text-slate-900">{testSeries.durationMinutes} mins</p>
                  </div>
                </div>

                {testSeries.description && (
                  <p className="mt-4 rounded-xl border border-violet-100 bg-violet-50/60 px-3.5 py-2.5 text-xs font-medium text-violet-900">
                    {testSeries.description}
                  </p>
                )}

                {lockedEmailInfo ? (
                  <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50/80 p-5 text-center space-y-2.5">
                    <Lock className="mx-auto h-8 w-8 text-rose-600" />
                    <h3 className="text-base font-black text-rose-900">Test Already Submitted</h3>
                    <p className="text-xs font-semibold text-rose-800">
                      This private test has already been submitted using <strong>{lockedEmailInfo.email}</strong>.
                      You cannot reopen or attempt this test again with the same Email ID.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setLockedEmailInfo(null);
                        setStudentEmail('');
                        setEntryError(null);
                      }}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      Different Student? Use Another Email ID
                    </button>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleStartTest(e)} className="mt-5 space-y-4">
                    <div>
                      <label className="block text-xs font-extrabold text-slate-700">
                        Academy Name
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={academyName}
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-extrabold text-[#102B55] outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold text-slate-700">
                        Student Full Name <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative mt-1.5">
                        <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={studentName}
                          onChange={(e) => setStudentName(e.target.value)}
                          placeholder="e.g. Aarav Sharma"
                          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm font-semibold text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold text-slate-700">
                        Class / Batch <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative mt-1.5">
                        <BookOpen className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={studentClass}
                          onChange={(e) => setStudentClass(e.target.value)}
                          placeholder="e.g. Class 10, 12th Science, SSC Batch A"
                          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm font-semibold text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold text-slate-700">
                        Student Email ID (ELTNOY OTP Verified) <span className="text-rose-500">*</span>
                      </label>
                      <div className="mt-1.5 flex gap-2">
                        <div className="relative flex-1">
                          <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type="email"
                            required
                            value={studentEmail}
                            onChange={(e) => {
                              const next = e.target.value;
                              setStudentEmail(next);
                              if (otpVerifiedEmail && otpVerifiedEmail !== next.trim().toLowerCase()) {
                                setOtpVerifiedEmail(null);
                                setOtpSent(false);
                                setOtpCode('');
                                setOtpNotice(null);
                              }
                            }}
                            placeholder="e.g. aarav@gmail.com"
                            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm font-semibold text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={otpSending || otpCooldown > 0 || isCurrentEmailVerified}
                          onClick={() => void handleSendOtp()}
                          className={`shrink-0 rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition ${(
                            isCurrentEmailVerified
                              ? 'border border-emerald-300 bg-emerald-50 text-emerald-700 cursor-default'
                              : 'bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50 cursor-pointer'
                          )}`}
                        >
                          {isCurrentEmailVerified ? (
                            <span className="inline-flex items-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Verified
                            </span>
                          ) : otpSending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : otpCooldown > 0 ? (
                            `Resend (${otpCooldown}s)`
                          ) : otpSent ? (
                            'Resend OTP'
                          ) : (
                            'Send OTP'
                          )}
                        </button>
                      </div>

                      {otpSent && !isCurrentEmailVerified && (
                        <div className="mt-2.5 rounded-xl border border-violet-200 bg-violet-50/70 p-3 space-y-2">
                          <label className="block text-[11px] font-extrabold text-violet-900">
                            Enter 6-digit ELTNOY OTP sent to {studentEmail.trim().toLowerCase()}
                          </label>
                          <div className="flex gap-2">
                            <div className="relative flex-1">
                              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-500" />
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                value={otpCode}
                                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                placeholder="6-digit OTP"
                                className="w-full rounded-xl border border-violet-300 bg-white py-2 pl-9 pr-3 text-sm font-black tracking-[0.25em] text-slate-900 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-200"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={otpVerifying || otpCode.length !== 6}
                              onClick={() => void handleVerifyOtp()}
                              className="shrink-0 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              {otpVerifying ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify OTP'}
                            </button>
                          </div>
                        </div>
                      )}

                      {otpNotice && (
                        <p className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          {otpNotice}
                        </p>
                      )}
                      {otpError && (
                        <p className="mt-1.5 text-[11px] font-bold text-rose-600">{otpError}</p>
                      )}
                      <p className="mt-1 text-[11px] font-medium text-slate-500">
                        Verify via ELTNOY Email OTP. One attempt allowed per Email ID; link locks after submission.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-extrabold text-slate-700">
                          Mobile Number <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="tel"
                          required
                          inputMode="numeric"
                          maxLength={15}
                          value={studentMobile}
                          onChange={(e) => setStudentMobile(e.target.value.replace(/[^\d+]/g, '').slice(0, 15))}
                          placeholder="e.g. 9876543210"
                          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-extrabold text-slate-700">
                          Roll Number (Optional)
                        </label>
                        <input
                          type="text"
                          value={studentRoll}
                          onChange={(e) => setStudentRoll(e.target.value)}
                          placeholder="e.g. Roll 24"
                          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                        />
                      </div>
                    </div>

                    {entryError && (
                      <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                        {entryError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={questions.length === 0 || checkingEmail || !isCurrentEmailVerified}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] px-5 py-3.5 text-sm font-black text-white shadow-md transition hover:brightness-105 disabled:opacity-50 cursor-pointer"
                    >
                      {checkingEmail ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />}
                      {checkingEmail
                        ? 'Verifying Email...'
                        : isCurrentEmailVerified
                          ? 'Start Test Now'
                          : 'Verify Email OTP to Start Test'}
                    </button>
                  </form>
                )}
              </section>
            )}

            {/* PHASE 2: Live CBT Test Runner */}
            {phase === 'running' && currentQuestion && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Main Question Panel */}
                <div className="lg:col-span-8 space-y-4">
                  <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-violet-100 px-2.5 py-1 text-xs font-black text-violet-800">
                          Question {currentIdx + 1} of {questions.length}
                        </span>
                        {currentQuestion.sectionName && (
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                            {currentQuestion.sectionName}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                        <span className="text-emerald-700">+{currentQuestion.points}</span>
                        {currentQuestion.negativeMarks > 0 && (
                          <span className="text-rose-600">-{currentQuestion.negativeMarks}</span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 space-y-3">
                      {(() => {
                        const parsedCurrent = parsePassageQuestion(currentQuestion.questionText);
                        return (
                          <>
                            {parsedCurrent.passageGroupId && parsedCurrent.passageText && (
                              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-1.5">
                                <p className="text-[11px] font-black uppercase tracking-wider text-indigo-800">
                                  {parsedCurrent.passageTitle || 'Reading Passage / Directions'}
                                </p>
                                <p className="whitespace-pre-wrap text-xs sm:text-sm font-medium leading-relaxed text-slate-800">
                                  {parsedCurrent.passageText}
                                </p>
                              </div>
                            )}
                            <p className="whitespace-pre-wrap text-base font-bold leading-relaxed text-slate-900">
                              {parsedCurrent.questionBody}
                            </p>
                          </>
                        );
                      })()}
                      {currentQuestion.questionImageUrl && (
                        <img
                          src={currentQuestion.questionImageUrl}
                          alt="Question figure"
                          className="max-h-64 rounded-xl border border-slate-200 object-contain"
                        />
                      )}
                    </div>

                    <div className="mt-5 space-y-2.5">
                      {currentQuestion.options.map((opt, optIdx) => {
                        const isSelected = answers[currentQuestion.id] === optIdx;
                        const optImg = currentQuestion.optionImages?.[optIdx];
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optIdx }))
                            }
                            className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                              isSelected
                                ? 'border-violet-500 bg-violet-50/80 ring-2 ring-violet-200'
                                : 'border-slate-200 bg-white hover:border-violet-300 hover:bg-slate-50'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                                isSelected
                                  ? 'bg-violet-600 text-white'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {String.fromCharCode(65 + optIdx)}
                            </span>
                            <div className="flex-1 space-y-2">
                              <span className="block text-sm font-semibold text-slate-800">
                                {opt}
                              </span>
                              {optImg && (
                                <img
                                  src={optImg}
                                  alt={`Option ${String.fromCharCode(65 + optIdx)}`}
                                  className="max-h-32 rounded-lg border border-slate-200 object-contain"
                                />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {submitError && (
                      <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                        {submitError}
                      </p>
                    )}

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setMarkedReview((prev) => ({
                              ...prev,
                              [currentQuestion.id]: !prev[currentQuestion.id],
                            }))
                          }
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                            markedReview[currentQuestion.id]
                              ? 'border-amber-300 bg-amber-50 text-amber-800'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Bookmark className="h-3.5 w-3.5" />
                          {markedReview[currentQuestion.id] ? 'Marked' : 'Mark Review'}
                        </button>
                        {answers[currentQuestion.id] !== undefined && (
                          <button
                            type="button"
                            onClick={() =>
                              setAnswers((prev) => {
                                const next = { ...prev };
                                delete next[currentQuestion.id];
                                return next;
                              })
                            }
                            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={currentIdx === 0}
                          onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronLeft className="h-4 w-4" />
                          Prev
                        </button>
                        {currentIdx < questions.length - 1 ? (
                          <button
                            type="button"
                            onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                            className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-violet-700 cursor-pointer"
                          >
                            Save & Next
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleSubmit(false)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                          >
                            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                            Submit Test
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Question Palette Sidebar */}
                <aside className="lg:col-span-4 space-y-4">
                  <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                        Question Palette
                      </h3>
                      <span className="text-xs font-bold text-slate-500">
                        {answeredCount}/{questions.length} Done
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                        Answered ({answeredCount})
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                        Marked ({markedCount})
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                        Left ({Math.max(0, questions.length - answeredCount)})
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-5">
                      {questions.map((q, idx) => {
                        const isAns = answers[q.id] !== undefined;
                        const isMark = Boolean(markedReview[q.id]);
                        const isCurr = idx === currentIdx;
                        let style = 'border-slate-200 bg-slate-50 text-slate-700';
                        if (isMark) style = 'border-amber-400 bg-amber-100 text-amber-900';
                        else if (isAns) style = 'border-emerald-500 bg-emerald-500 text-white';
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => setCurrentIdx(idx)}
                            className={`flex h-9 items-center justify-center rounded-xl border text-xs font-extrabold transition cursor-pointer ${style} ${
                              isCurr ? 'ring-2 ring-violet-500 ring-offset-1' : ''
                            }`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleSubmit(false)}
                      className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-xs font-black text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      Finish & Submit Test
                    </button>
                  </div>
                </aside>
              </div>
            )}

            {/* PHASE 3: Instant Student Result Card & Answer Key */}
            {phase === 'result' && result && (
              <section className="space-y-5">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                  <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-3.5">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
                        <Award className="h-6 w-6" />
                      </span>
                      <div>
                        <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                          Test Submitted Successfully
                        </p>
                        <h2 className="text-xl font-black text-slate-900">
                          {studentName}
                          {studentClass ? ` • ${studentClass}` : ''}
                          {studentRollOrPhone ? ` (${studentRollOrPhone})` : ''}
                        </h2>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-extrabold text-emerald-800">
                        <Lock className="h-3.5 w-3.5" />
                        Locked for {studentEmail.trim().toLowerCase()}
                      </span>
                      <button
                        type="button"
                        onClick={handleCertificateClick}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0D2254] to-[#1A3E86] px-4 py-2 text-xs font-extrabold text-white shadow-sm ring-1 ring-[#C4962E]/70 hover:brightness-110 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5 text-[#F6D365]" />
                        {showCertificate ? 'Hide Certificate' : 'Download Certificate'}
                      </button>
                      <button
                        type="button"
                        onClick={handleSolutionClick}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 cursor-pointer"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        Download Solution
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowReview((prev) => !prev)}
                        className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-xs font-extrabold text-violet-800 hover:bg-violet-100 cursor-pointer"
                      >
                        {showReview ? 'Hide Answer Key' : 'View Answer Key'}
                      </button>
                    </div>
                  </div>

                  <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-2xl border border-violet-100 bg-violet-50/70 p-4">
                      <p className="text-[11px] font-bold uppercase text-violet-700">Marks</p>
                      <p className="mt-1 text-2xl font-black text-slate-900">
                        {result.marksObtained} <span className="text-sm font-bold text-slate-500">/ {result.maxMarks}</span>
                      </p>
                    </div>
                    <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
                      <p className="text-[11px] font-bold uppercase text-emerald-700">Percentage</p>
                      <p className="mt-1 text-2xl font-black text-emerald-800">{result.percentage}%</p>
                    </div>
                    <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-4">
                      <p className="text-[11px] font-bold uppercase text-sky-700">Accuracy</p>
                      <p className="mt-1 text-2xl font-black text-sky-900">{result.accuracy}%</p>
                    </div>
                    <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-4">
                      <p className="text-[11px] font-bold uppercase text-amber-700">Time Taken</p>
                      <p className="mt-1 text-2xl font-black text-amber-900 tabular-nums">
                        {formatDurationClock(result.timeTakenSeconds)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-4 text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5 text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      Correct: {result.correctCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-rose-600">
                      <XCircle className="h-4 w-4" />
                      Wrong: {result.wrongCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      Skipped: {result.skippedCount}
                    </span>
                  </div>
                </div>

                {showCertificate && (
                  <TestCompletionCertificate
                    academyName={academyName}
                    academyTagline={branding?.tagline}
                    academyLogoUrl={branding?.logoUrl}
                    directorName={branding?.directorName || testSeries.teacherName}
                    studentName={studentName}
                    studentClass={studentClass}
                    studentEmail={studentEmail}
                    studentRollOrPhone={studentRollOrPhone}
                    testTitle={testSeries.title}
                    testIdLabel={linkMeta?.serialNumber ? `MCQC-${linkMeta.serialNumber}` : testCode.toUpperCase()}
                    durationMinutes={testSeries.durationMinutes}
                    timeTakenSeconds={result.timeTakenSeconds}
                    marksObtained={result.marksObtained}
                    maxMarks={result.maxMarks}
                    marksPerQuestion={testSeries.marksPerQuestion}
                    negativeMarks={testSeries.negativeMarks}
                    percentage={result.percentage}
                    accuracy={result.accuracy}
                    totalQuestions={result.total}
                    correctCount={result.correctCount}
                    wrongCount={result.wrongCount}
                    skippedCount={result.skippedCount}
                    sections={certificateSections}
                    onClose={() => setShowCertificate(false)}
                  />
                )}

                {showReview && (
                  <div className="space-y-3">
                    {questions.map((q, idx) => {
                      const b = breakdownByQId.get(q.id);
                      const sel = b?.selectedIndex ?? null;
                      const corr = b?.correctIndex ?? q.correctIndex ?? 0;
                      const isCorrect = b ? b.isCorrect : sel === corr;
                      const parsedQ = parsePassageQuestion(q.questionText);
                      return (
                        <div
                          key={q.id}
                          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                        >
                          {parsedQ.passageGroupId && parsedQ.passageText && (
                            <div className="mb-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-1">
                              <p className="text-[10.5px] font-black uppercase tracking-wider text-indigo-800">
                                {parsedQ.passageTitle || 'Reading Passage'}
                              </p>
                              <p className="whitespace-pre-wrap text-xs font-medium leading-relaxed text-slate-700">
                                {parsedQ.passageText}
                              </p>
                            </div>
                          )}
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm font-bold text-slate-900">
                              <span className="mr-2 text-violet-700">Q{idx + 1}.</span>
                              {parsedQ.questionBody}
                            </p>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                                sel === null
                                  ? 'bg-slate-100 text-slate-600'
                                  : isCorrect
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {sel === null ? 'Skipped' : isCorrect ? 'Correct' : 'Wrong'}
                            </span>
                          </div>
                          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {q.options.map((opt, optIdx) => {
                              const isRightOpt = optIdx === corr;
                              const isPickedWrong = sel === optIdx && !isRightOpt;
                              return (
                                <div
                                  key={optIdx}
                                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                                    isRightOpt
                                      ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                                      : isPickedWrong
                                        ? 'border-rose-300 bg-rose-50 text-rose-800'
                                        : 'border-slate-200 bg-slate-50/50 text-slate-700'
                                  }`}
                                >
                                  <span className="mr-1.5 font-black">{String.fromCharCode(65 + optIdx)}.</span>
                                  {opt}
                                </div>
                              );
                            })}
                          </div>
                          {(b?.explanation || q.explanation) && (
                            <p className="mt-3 rounded-xl bg-violet-50/70 px-3 py-2 text-xs font-medium text-violet-900">
                              <span className="font-extrabold">Explanation: </span>
                              {b?.explanation || q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>

        {/* Right Sticky Desktop Google Ads Rail (Creator Revenue Sharing) */}
        <aside
          aria-label="Sponsored Advertisement Right"
          data-ad-slot="mcqcast-side-right-rail"
          className="hidden xl:flex w-[180px] 2xl:w-[210px] shrink-0 sticky top-20 py-7 flex-col gap-4"
        >
          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-1.5">
              <span className="inline-flex items-center gap-1 text-[9.5px] font-black uppercase tracking-wider text-slate-500">
                <Megaphone className="h-3 w-3 text-emerald-600" />
                Ad • Google Ads
              </span>
              <span className="text-[9px] font-bold text-slate-400">160×600</span>
            </div>
            <div className="p-3.5 space-y-3">
              {rightRailAd ? (
                <div className={`overflow-hidden rounded-xl bg-gradient-to-br ${rightRailAd.gradient || 'from-[#064E3B] to-[#0F766E]'} text-white shadow-xs`}>
                  {rightRailAd.imageUrl && (
                    <img
                      src={rightRailAd.imageUrl}
                      alt={rightRailAd.title}
                      className="h-28 w-full object-cover"
                    />
                  )}
                  <div className="p-3.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-200 truncate">
                      {rightRailAd.sponsorName || rightRailAd.badge || 'Sponsored'}
                    </p>
                    <p className="mt-1 text-xs font-black leading-snug line-clamp-2">{rightRailAd.title}</p>
                    <p className="mt-1.5 text-[10.5px] leading-relaxed text-white/85 line-clamp-3">
                      {rightRailAd.subtitle}
                    </p>
                    {rightRailAd.externalUrl ? (
                      <a
                        href={rightRailAd.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackPublicAdClick(rightRailAd.id)}
                        className="mt-3 flex items-center justify-center gap-1 rounded-lg bg-white/95 py-1.5 text-[10.5px] font-black text-emerald-900 hover:bg-white transition"
                      >
                        {rightRailAd.ctaLabel || 'Open Link'}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    ) : (
                      <div className="mt-3 rounded-lg bg-white/95 py-1.5 text-center text-[10.5px] font-black text-emerald-900">
                        {rightRailAd.ctaLabel || 'View Details'}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-gradient-to-br from-[#064E3B] to-[#0F766E] p-3.5 text-white">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-200">Sponsored</p>
                  <p className="mt-1 text-xs font-black leading-snug">Download Chapter-wise PDF Notes</p>
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-white/85">
                    Verified educator formula sheets, solved PYQs &amp; quick revision guides.
                  </p>
                  <div className="mt-3 rounded-lg bg-white/95 py-1.5 text-center text-[10.5px] font-black text-emerald-900">
                    View Notes
                  </div>
                </div>
              )}
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3 text-center">
                <p className="text-[10px] font-extrabold text-slate-600">Google AdSense Slot</p>
                <p className="mt-0.5 text-[9.5px] text-slate-400">
                  {publicAds.length > 0 ? 'Synced with Revenue & Ads' : 'Demo Ad • Managed via Ads Panel'}
                </p>
              </div>
            </div>
            <div className="border-t border-slate-100 bg-emerald-50/70 px-3 py-2 text-center text-[9.5px] font-bold text-emerald-800">
              Supports free academy tests
            </div>
          </div>
        </aside>
      </div>

      <RewardedAdGateModal
        open={adGateOpen}
        purpose={adGatePurpose}
        academyName={academyName}
        durationSeconds={30}
        ads={publicAds}
        onAdClick={trackPublicAdClick}
        onUnlock={handleRewardedAdUnlocked}
        onClose={() => setAdGateOpen(false)}
      />
    </div>
  );
};

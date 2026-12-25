// Phase 5: Public Candidate NGO E-Test Portal (/ngo/etest?site=<slug>&exam=<examCode>)
// Full CBT Exam Runner with countdown timer, auto-submit, question palette,
// instant scorecard, live merit list, and downloadable branded E-Certificate PNG.
import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft, Award, CheckCircle2, Clock, Download, FileCheck2,
  Flag, Send, Trophy, UserCheck,
} from 'lucide-react';
import { apiRequest } from '../../api';
import {
  formatCertificateId,
  formatMembershipDate,
  NGO_CERTIFICATE_ADDRESS,
  NGO_CERTIFICATE_CIN,
} from '../../utils/ngoMembership';
import { NGO_ETEST_CATEGORIES, type NgoETestCategory, type NgoETestOptionKey } from '../../utils/ngoETest';

interface PublicExamSummary {
  id: string;
  examCode: string;
  title: string;
  category: NgoETestCategory;
  description: string;
  durationMinutes: number;
  passPercent: number;
  maxAttempts: number;
  currentAttempts: number;
  questionCount: number;
  maxScore: number;
  showInstantResult: boolean;
  issueCertificate: boolean;
}

interface SafeQuestion {
  id: string;
  number: number;
  section: string;
  questionText: string;
  options: Record<NgoETestOptionKey, string>;
  marks: number;
  negativeMarks: number;
}

interface SubmitResultPayload {
  ngo: { instituteId: string; instituteName: string; slug: string };
  attempt: {
    id: string;
    rollNumber: string;
    examCode: string;
    examTitle: string;
    candidateName: string;
    submittedAt: string;
    durationSeconds: number;
    totalQuestions: number;
    attempted: number;
    correct: number;
    incorrect: number;
    unattempted: number;
    score: number;
    maxScore: number;
    percentage: number;
    passed: boolean;
    certificateCode: string;
    rank: number;
    totalCandidates: number;
  };
  answerReview: Array<{
    number: number;
    questionText: string;
    chosen: NgoETestOptionKey | null;
    correctOption: NgoETestOptionKey;
    correctText: string;
    explanation: string;
  }>;
}

interface PublicMeritRow {
  rank: number;
  rollNumber: string;
  candidateName: string;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  certificateCode: string;
  submittedAt: string;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function downloadCertificatePng(result: SubmitResultPayload) {
  const a = result.attempt;
  const certId = formatCertificateId(a.certificateCode || a.rollNumber);
  const issueDateText = formatMembershipDate(a.submittedAt);
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 880;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 1200, 880);
  ctx.strokeStyle = '#0B2E59';
  ctx.lineWidth = 18;
  ctx.strokeRect(28, 28, 1144, 824);
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 4;
  ctx.strokeRect(50, 50, 1100, 780);

  ctx.fillStyle = '#0B2E59';
  ctx.fillRect(52, 52, 1096, 118);
  ctx.fillStyle = '#FCD34D';
  ctx.font = 'bold 19px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OFFICIAL E-TEST MERIT CERTIFICATE', 600, 94);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText(result.ngo.instituteName.toUpperCase().slice(0, 48), 600, 142);

  // Companies Act Legal Line + CIN Banner (Directly under Org Name)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0C2352';
  ctx.font = 'bold 14.5px sans-serif';
  ctx.fillText('[Pursuant to sub-section (2) of section 7 and sub-section (1) of section 8 of the Companies Act, 2013 (18 of 2013)', 600, 198);
  ctx.fillText('and rule 18 of the Companies (Incorporation) Rules, 2014]', 600, 218);
  ctx.fillStyle = '#0C2352';
  ctx.fillRect(405, 228, 390, 30);
  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(`CIN : ${NGO_CERTIFICATE_CIN}`, 600, 249);

  // Top-Left Certificate ID & Top-Right Issue Date
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0B2E59';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(`Certificate ID: ${certId}`, 84, 290);
  ctx.textAlign = 'right';
  ctx.fillText(`Issue Date: ${issueDateText}`, 1116, 290);

  ctx.fillStyle = '#475569';
  ctx.font = '600 20px sans-serif';
  ctx.fillText('THIS IS TO CERTIFY THAT', 600, 342);

  ctx.fillStyle = '#0B2E59';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText(a.candidateName.slice(0, 40), 600, 404);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(280, 424);
  ctx.lineTo(920, 424);
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.font = '23px sans-serif';
  ctx.fillText('has successfully qualified the Online Computer-Based E-Test', 600, 472);

  ctx.fillStyle = '#0F4C81';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(a.examTitle.slice(0, 56), 600, 516);

  ctx.fillStyle = '#F0FDF4';
  ctx.strokeStyle = '#16A34A';
  ctx.lineWidth = 2;
  ctx.fillRect(250, 548, 700, 78);
  ctx.strokeRect(250, 548, 700, 78);

  ctx.fillStyle = '#166534';
  ctx.font = 'bold 25px sans-serif';
  ctx.fillText(`SCORE: ${a.score} / ${a.maxScore}  (${a.percentage}%)  ·  RANK #${a.rank}`, 600, 596);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '18px monospace';
  ctx.fillText(`Roll Number : ${a.rollNumber}`, 110, 682);
  ctx.fillText(`Exam Code   : ${a.examCode}`, 110, 712);
  ctx.fillText(`Issued Date : ${issueDateText}`, 110, 742);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0B2E59';
  ctx.font = 'bold 19px monospace';
  ctx.fillText(`Cert ID: ${certId}`, 1090, 696);
  ctx.fillStyle = '#64748B';
  ctx.font = '17px sans-serif';
  ctx.fillText('Authorized E-Test Controller', 1090, 742);

  // Registered Office Address Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(`Registered Office: ${NGO_CERTIFICATE_ADDRESS}`, 600, 800);

  const link = document.createElement('a');
  link.download = `NGO-Certificate-${certId.replace(/[^A-Za-z0-9-]/g, '_')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export const NgoPublicETestPortal: React.FC<{ siteSlug?: string; onBack: () => void }> = ({ siteSlug: propSiteSlug, onBack }) => {
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const siteSlug = (params.get('site') || propSiteSlug || '').trim().toLowerCase();
  const initialExamCode = (params.get('exam') || '').trim().toUpperCase();

  const [ngoName, setNgoName] = useState('NGO E-Test Portal');
  const [exams, setExams] = useState<PublicExamSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Selected exam & candidate registration
  const [selectedExam, setSelectedExam] = useState<PublicExamSummary | null>(null);
  const [candidateName, setCandidateName] = useState('');
  const [candidateEmail, setCandidateEmail] = useState('');
  const [candidatePhone, setCandidatePhone] = useState('');
  const [starting, setStarting] = useState(false);

  // Active CBT Runner state
  const [startedAt, setStartedAt] = useState<string>('');
  const [questions, setQuestions] = useState<SafeQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [responses, setResponses] = useState<Record<string, NgoETestOptionKey>>({});
  const [markedReview, setMarkedReview] = useState<Record<string, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);

  // Result & Merit
  const [result, setResult] = useState<SubmitResultPayload | null>(null);
  const [meritRows, setMeritRows] = useState<PublicMeritRow[] | null>(null);
  const [meritTitle, setMeritTitle] = useState('');

  useEffect(() => {
    if (!siteSlug) {
      setError('Missing NGO site parameter (?site=<username>). Open this portal from your NGO website or official E-Test link.');
      setLoading(false);
      return;
    }
    setLoading(true);
    apiRequest<{ ngo: { instituteName: string; slug: string }; exams: PublicExamSummary[] }>(
      `/api/public/sites/${encodeURIComponent(siteSlug)}/etests`,
    )
      .then((res) => {
        setNgoName(res.ngo.instituteName);
        setExams(res.exams);
        if (initialExamCode) {
          const match = res.exams.find((e) => e.examCode.toUpperCase() === initialExamCode);
          if (match) setSelectedExam(match);
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load E-Tests.'))
      .finally(() => setLoading(false));
  }, [siteSlug, initialExamCode]);

  const submitExam = useCallback(async () => {
    if (!selectedExam || submitting || result) return;
    setSubmitting(true);
    setError(null);
    try {
      const payload = await apiRequest<SubmitResultPayload>(
        `/api/public/sites/${encodeURIComponent(siteSlug)}/etests/${encodeURIComponent(selectedExam.examCode)}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({
            candidateName: candidateName.trim(),
            candidateEmail: candidateEmail.trim(),
            candidatePhone: candidatePhone.trim(),
            startedAt,
            responses,
          }),
        },
      );
      setResult(payload);
      setQuestions([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit your E-Test.');
    } finally {
      setSubmitting(false);
    }
  }, [selectedExam, submitting, result, siteSlug, candidateName, candidateEmail, candidatePhone, startedAt, responses]);

  // Countdown timer
  useEffect(() => {
    if (questions.length === 0 || result) return;
    if (secondsLeft <= 0) {
      void submitExam();
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [questions.length, result, secondsLeft, submitExam]);

  const startExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExam) return;
    setStarting(true);
    setError(null);
    try {
      const res = await apiRequest<{
        startedAt: string;
        exam: { durationMinutes: number };
        questions: SafeQuestion[];
      }>(`/api/public/sites/${encodeURIComponent(siteSlug)}/etests/${encodeURIComponent(selectedExam.examCode)}/start`, {
        method: 'POST',
        body: JSON.stringify({
          candidateName: candidateName.trim(),
          candidateEmail: candidateEmail.trim(),
          candidatePhone: candidatePhone.trim(),
        }),
      });
      setStartedAt(res.startedAt);
      setQuestions(res.questions);
      setResponses({});
      setMarkedReview({});
      setCurrentIdx(0);
      setSecondsLeft(res.exam.durationMinutes * 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start E-Test.');
    } finally {
      setStarting(false);
    }
  };

  const loadMerit = async (exam: PublicExamSummary) => {
    setError(null);
    try {
      const res = await apiRequest<{ exam: { title: string }; merit: PublicMeritRow[] }>(
        `/api/public/sites/${encodeURIComponent(siteSlug)}/etests/${encodeURIComponent(exam.examCode)}/merit`,
      );
      setMeritTitle(res.exam.title);
      setMeritRows(res.merit);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load Merit List.');
    }
  };

  const currentQuestion = questions[currentIdx];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-[#0B2E59] text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onBack} className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20">
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
            <div>
              <h1 className="text-base font-black">{ngoName}</h1>
              <p className="text-[11px] text-sky-200">Official Online E-Test &amp; Merit Portal</p>
            </div>
          </div>
          {questions.length > 0 && !result && (
            <div className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 font-mono text-sm font-black ${
              secondsLeft <= 120 ? 'bg-rose-600 text-white animate-pulse' : 'bg-amber-400 text-slate-950'
            }`}>
              <Clock className="h-4 w-4" /> {formatTimer(secondsLeft)}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900">
            {error}
          </div>
        )}

        {loading && (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
            Loading live NGO E-Tests…
          </div>
        )}

        {/* VIEW 1: RESULT & CERTIFICATE */}
        {!loading && result && (
          <div className="space-y-5">
            <div className={`rounded-2xl border p-6 shadow-sm ${
              result.attempt.passed ? 'border-emerald-200 bg-emerald-50/70' : 'border-amber-200 bg-amber-50/70'
            }`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                    result.attempt.passed ? 'bg-emerald-700 text-white' : 'bg-amber-700 text-white'
                  }`}>
                    <Award className="h-3.5 w-3.5" /> {result.attempt.passed ? 'QUALIFIED' : 'COMPLETED'}
                  </span>
                  <h2 className="mt-2 text-2xl font-black text-slate-900">{result.attempt.candidateName}</h2>
                  <p className="text-xs font-semibold text-slate-600">
                    {result.attempt.examTitle} · Roll No: <span className="font-mono font-bold text-[#0B2E59]">{result.attempt.rollNumber}</span>
                  </p>
                </div>
                {result.attempt.certificateCode && (
                  <button
                    type="button"
                    onClick={() => downloadCertificatePng(result)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0B2E59] px-5 py-3 text-xs font-extrabold text-white shadow-sm hover:bg-[#134E8E]"
                  >
                    <Download className="h-4 w-4" /> Download Merit Certificate (PNG)
                  </button>
                )}
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  { label: 'Score', value: `${result.attempt.score} / ${result.attempt.maxScore}` },
                  { label: 'Percentage', value: `${result.attempt.percentage}%` },
                  { label: 'Current Rank', value: `#${result.attempt.rank} / ${result.attempt.totalCandidates}` },
                  { label: 'Correct / Wrong', value: `${result.attempt.correct} / ${result.attempt.incorrect}` },
                  { label: 'Certificate ID', value: result.attempt.certificateCode || 'N/A' },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-white/80 bg-white p-3">
                    <div className="text-[11px] font-semibold text-slate-500">{stat.label}</div>
                    <div className="mt-1 font-mono text-sm font-black text-slate-900">{stat.value}</div>
                  </div>
                ))}
              </div>
            </div>

            {result.answerReview.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-extrabold text-[#0B2E59]">Answer Key &amp; Review</h3>
                <div className="mt-3 space-y-3">
                  {result.answerReview.map((item) => {
                    const isRight = item.chosen === item.correctOption;
                    return (
                      <div key={item.number} className="rounded-xl border border-slate-200 p-3.5 text-xs">
                        <div className="font-bold text-slate-900">Q{item.number}. {item.questionText}</div>
                        <div className="mt-1.5 flex flex-wrap gap-3">
                          <span className={`font-bold ${isRight ? 'text-emerald-700' : 'text-rose-700'}`}>
                            Your Answer: {item.chosen ?? 'Unattempted'}
                          </span>
                          <span className="font-bold text-emerald-700">
                            Correct: {item.correctOption} ({item.correctText})
                          </span>
                        </div>
                        {item.explanation && <p className="mt-1 text-slate-600">{item.explanation}</p>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* VIEW 2: ACTIVE CBT EXAM RUNNER */}
        {!loading && !result && questions.length > 0 && currentQuestion && (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-extrabold text-sky-900">
                    Question {currentQuestion.number} of {questions.length} · {currentQuestion.section}
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    +{currentQuestion.marks} marks {currentQuestion.negativeMarks > 0 ? `/ -${currentQuestion.negativeMarks}` : ''}
                  </span>
                </div>
                <p className="mt-4 text-base font-bold leading-relaxed text-slate-900">
                  {currentQuestion.questionText}
                </p>
                <div className="mt-4 space-y-2.5">
                  {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                    const selected = responses[currentQuestion.id] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setResponses((prev) => ({ ...prev, [currentQuestion.id]: opt }))}
                        className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${
                          selected
                            ? 'border-[#0B2E59] bg-sky-50 font-bold text-[#0B2E59] ring-2 ring-sky-200'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full font-mono text-xs font-black ${
                          selected ? 'bg-[#0B2E59] text-white' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {opt}
                        </span>
                        <span>{currentQuestion.options[opt]}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setMarkedReview((prev) => ({ ...prev, [currentQuestion.id]: !prev[currentQuestion.id] }))}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold ${
                        markedReview[currentQuestion.id]
                          ? 'border-amber-400 bg-amber-100 text-amber-900'
                          : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Flag className="h-3.5 w-3.5" /> {markedReview[currentQuestion.id] ? 'Marked for Review' : 'Mark for Review'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setResponses((prev) => {
                        const copy = { ...prev };
                        delete copy[currentQuestion.id];
                        return copy;
                      })}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                    >
                      Clear Response
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    {currentIdx < questions.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                        className="rounded-lg bg-[#0B2E59] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#134E8E]"
                      >
                        Save &amp; Next
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void submitExam()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-600 disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" /> {submitting ? 'Submitting…' : 'Submit E-Test'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Question Palette */}
            <aside className="space-y-4 lg:col-span-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Question Palette</h3>
                <div className="mt-3 grid grid-cols-5 gap-2">
                  {questions.map((q, idx) => {
                    const isAns = Boolean(responses[q.id]);
                    const isRev = Boolean(markedReview[q.id]);
                    const isCur = idx === currentIdx;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setCurrentIdx(idx)}
                        className={`h-9 rounded-lg text-xs font-extrabold transition ${
                          isCur ? 'ring-2 ring-[#0B2E59] ring-offset-1 ' : ''
                        }${
                          isRev
                            ? 'bg-amber-400 text-slate-950'
                            : isAns
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {q.number}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-4 flex flex-wrap gap-3 text-[11px] font-semibold text-slate-600">
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Answered ({Object.keys(responses).length})</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Review</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> Unanswered</span>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void submitExam()}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-600 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" /> {submitting ? 'Submitting…' : 'Finish & Submit Exam'}
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* VIEW 3: EXAM LIST & REGISTRATION GATE */}
        {!loading && !result && questions.length === 0 && (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <h2 className="text-base font-extrabold text-[#0B2E59]">Live E-Tests Available</h2>
              {exams.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-600">
                  No LIVE E-Tests are open right now. Please check back later.
                </div>
              ) : (
                exams.map((exam) => (
                  <div
                    key={exam.id}
                    className={`rounded-2xl border bg-white p-4 transition ${
                      selectedExam?.id === exam.id ? 'border-[#0B2E59] ring-2 ring-sky-100' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-md bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#0B2E59]">{exam.examCode}</span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {NGO_ETEST_CATEGORIES.find((c) => c.id === exam.category)?.label ?? exam.category}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-extrabold text-slate-900">{exam.title}</h3>
                    {exam.description && <p className="mt-1 text-xs text-slate-600">{exam.description}</p>}
                    <div className="mt-2.5 flex flex-wrap gap-3 text-[11px] font-semibold text-slate-600">
                      <span className="inline-flex items-center gap-1"><FileCheck2 className="h-3.5 w-3.5 text-sky-600" /> {exam.questionCount} MCQs</span>
                      <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-amber-600" /> {exam.durationMinutes} mins</span>
                      <span className="inline-flex items-center gap-1"><Award className="h-3.5 w-3.5 text-emerald-600" /> Pass ≥ {exam.passPercent}%</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedExam(exam)}
                        className="rounded-lg bg-[#0B2E59] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#134E8E]"
                      >
                        Select &amp; Start Test
                      </button>
                      <button
                        type="button"
                        onClick={() => void loadMerit(exam)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Trophy className="h-3.5 w-3.5 text-amber-600" /> View Merit List
                      </button>
                    </div>
                  </div>
                ))
              )}

              {meritRows && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-[#0B2E59]">Merit List — {meritTitle}</h3>
                    <button type="button" onClick={() => setMeritRows(null)} className="text-xs font-bold text-slate-500 hover:underline">Close</button>
                  </div>
                  {meritRows.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500">No submissions recorded yet.</p>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                          <tr>
                            <th className="p-2">Rank</th>
                            <th className="p-2">Roll No</th>
                            <th className="p-2">Candidate</th>
                            <th className="p-2">Score</th>
                            <th className="p-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {meritRows.map((m) => (
                            <tr key={m.rollNumber}>
                              <td className="p-2 font-black">#{m.rank}</td>
                              <td className="p-2 font-mono">{m.rollNumber}</td>
                              <td className="p-2 font-bold">{m.candidateName}</td>
                              <td className="p-2">{m.score}/{m.maxScore} ({m.percentage}%)</td>
                              <td className="p-2">
                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${m.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                                  {m.passed ? 'QUALIFIED' : 'APPEARED'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Candidate Registration Card */}
            <div className="lg:col-span-5">
              <form onSubmit={startExam} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#0B2E59]">
                  <UserCheck className="h-4 w-4 text-sky-600" /> Candidate E-Test Entry
                </div>
                {selectedExam ? (
                  <div className="rounded-xl bg-sky-50 p-3 text-xs text-sky-950">
                    <div className="font-extrabold">{selectedExam.title}</div>
                    <div className="mt-0.5 text-[11px] text-sky-800">
                      {selectedExam.questionCount} Questions · {selectedExam.durationMinutes} Minutes · Pass ≥ {selectedExam.passPercent}%
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                    Select any LIVE E-Test from the list on the left to begin.
                  </p>
                )}

                <label className="block text-xs font-bold text-slate-700">
                  Full Name (printed on Certificate) *
                  <input required value={candidateName} onChange={(e) => setCandidateName(e.target.value)} placeholder="e.g. Aarav Sharma" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Email Address *
                  <input required type="email" value={candidateEmail} onChange={(e) => setCandidateEmail(e.target.value)} placeholder="name@example.com" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Mobile Number *
                  <input required value={candidatePhone} onChange={(e) => setCandidatePhone(e.target.value)} placeholder="10-digit mobile number" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </label>

                <button
                  type="submit"
                  disabled={!selectedExam || starting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B2E59] px-4 py-3 text-xs font-extrabold text-white hover:bg-[#134E8E] disabled:opacity-50"
                >
                  <FileCheck2 className="h-4 w-4" /> {starting ? 'Starting CBT Exam…' : 'Start Timed E-Test Now'}
                </button>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

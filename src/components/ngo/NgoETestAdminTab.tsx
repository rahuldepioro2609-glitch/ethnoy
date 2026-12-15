// Phase 5: NGO E-Test Portal inside NGO Dashboard
// Create CBT E-Tests (or 1-click starter templates), manage Question Bank, toggle LIVE/Closed,
// copy shareable candidate E-Test link, view ranked Merit List, export CSV & download E-Certificates.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award, BookOpen, CheckCircle2, ClipboardCopy, Clock, Download, FileCheck2,
  Plus, RefreshCw, Sparkles, Trash2, Trophy, Users,
} from 'lucide-react';
import { apiRequest } from '../../api';
import {
  formatCertificateId,
  formatMembershipDate,
  NGO_CERTIFICATE_ADDRESS,
  NGO_CERTIFICATE_CIN,
} from '../../utils/ngoMembership';
import {
  NGO_ETEST_CATEGORIES,
  NGO_ETEST_STARTER_TEMPLATES,
  type NgoETestCategory,
  type NgoETestExam,
  type NgoETestOptionKey,
  type NgoETestQuestion,
  type NgoETestStatus,
  type RankedMeritRow,
} from '../../utils/ngoETest';

interface AdminETestResponse {
  ngo: { instituteId: string; name: string; slug: string };
  exams: NgoETestExam[];
  attempts: RankedMeritRow[];
  summary: {
    totalExams: number;
    liveExams: number;
    totalQuestions: number;
    totalAttempts: number;
    passedAttempts: number;
    passRatePercent: number;
  };
}

function downloadNgoETestCertificatePng(params: {
  ngoName: string;
  candidateName: string;
  rollNumber: string;
  examTitle: string;
  examCode: string;
  score: number;
  maxScore: number;
  percentage: number;
  certificateCode: string;
  submittedAt: string;
}) {
  const certId = formatCertificateId(params.certificateCode || params.rollNumber);
  const issueDateText = formatMembershipDate(params.submittedAt);
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 880;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 1200, 880);

  // Outer Navy & Gold borders
  ctx.strokeStyle = '#0B2E59';
  ctx.lineWidth = 18;
  ctx.strokeRect(28, 28, 1144, 824);
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 4;
  ctx.strokeRect(50, 50, 1100, 780);

  // Top Header Ribbon
  ctx.fillStyle = '#0B2E59';
  ctx.fillRect(52, 52, 1096, 118);
  ctx.fillStyle = '#FCD34D';
  ctx.font = 'bold 19px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OFFICIAL E-TEST MERIT CERTIFICATE', 600, 94);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText(params.ngoName.toUpperCase().slice(0, 48), 600, 142);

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

  // Body
  ctx.fillStyle = '#475569';
  ctx.font = '600 20px sans-serif';
  ctx.fillText('THIS IS TO CERTIFY THAT', 600, 342);

  ctx.fillStyle = '#0B2E59';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText(params.candidateName.slice(0, 40), 600, 404);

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
  ctx.fillText(params.examTitle.slice(0, 56), 600, 516);

  // Score pill box
  ctx.fillStyle = '#F0FDF4';
  ctx.strokeStyle = '#16A34A';
  ctx.lineWidth = 2;
  ctx.fillRect(250, 548, 700, 78);
  ctx.strokeRect(250, 548, 700, 78);

  ctx.fillStyle = '#166534';
  ctx.font = 'bold 25px sans-serif';
  ctx.fillText(
    `SCORE: ${params.score} / ${params.maxScore}   (${params.percentage}%)   ·   QUALIFIED`,
    600,
    596,
  );

  // Metadata footer
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '18px monospace';
  ctx.fillText(`Roll Number : ${params.rollNumber}`, 110, 682);
  ctx.fillText(`Exam Code   : ${params.examCode}`, 110, 712);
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

export const NgoETestAdminTab: React.FC = () => {
  const [data, setData] = useState<AdminETestResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [subTab, setSubTab] = useState<'exams' | 'questions' | 'merit'>('exams');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [meritSearch, setMeritSearch] = useState('');

  // Create exam form
  const [title, setTitle] = useState('');
  const [examCode, setExamCode] = useState('');
  const [category, setCategory] = useState<NgoETestCategory>('scholarship');
  const [description, setDescription] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [passPercent, setPassPercent] = useState('40');
  const [maxAttempts, setMaxAttempts] = useState('0');
  const [issueCertificate, setIssueCertificate] = useState(true);

  // Add question form
  const [qSection, setQSection] = useState('General Awareness');
  const [qText, setQText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [qCorrect, setQCorrect] = useState<NgoETestOptionKey>('A');
  const [qMarks, setQMarks] = useState('4');
  const [qNeg, setQNeg] = useState('0');
  const [qExp, setQExp] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminETestResponse>('/api/ngo/admin/etests');
      setData(res);
      setSelectedExamId((prev) => {
        if (prev && res.exams.some((e) => e.id === prev)) return prev;
        return res.exams[0]?.id ?? '';
      });
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load NGO E-Test Portal.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const selectedExam = useMemo(
    () => data?.exams.find((e) => e.id === selectedExamId) ?? null,
    [data, selectedExamId],
  );

  const publicBaseOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const buildShareLink = (code?: string) => {
    const slug = data?.ngo.slug || '';
    if (!slug) return '';
    const base = `${publicBaseOrigin}/ngo/etest?site=${encodeURIComponent(slug)}`;
    return code ? `${base}&exam=${encodeURIComponent(code)}` : base;
  };

  const copyShareLink = async (code?: string) => {
    const url = buildShareLink(code);
    if (!url) {
      setNotice({ ok: false, text: 'Activate your NGO website username first to generate a shareable E-Test link.' });
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setNotice({ ok: true, text: `Candidate E-Test link copied: ${url}` });
    } catch {
      setNotice({ ok: true, text: `Share this link with candidates: ${url}` });
    }
  };

  const createFromTemplate = async (templateId: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiRequest<{ exam: NgoETestExam }>('/api/ngo/admin/etests', {
        method: 'POST',
        body: JSON.stringify({ templateId }),
      });
      setNotice({ ok: true, text: `Starter E-Test "${res.exam.title}" created & set LIVE with ${res.exam.questions.length} ready questions!` });
      await load();
      setSelectedExamId(res.exam.id);
      setSubTab('questions');
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not create starter E-Test.' });
    } finally {
      setBusy(false);
    }
  };

  const createCustomExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiRequest<{ exam: NgoETestExam }>('/api/ngo/admin/etests', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          examCode: examCode.trim() || undefined,
          category,
          description: description.trim(),
          durationMinutes: Number(durationMinutes) || 30,
          passPercent: Number(passPercent) || 40,
          maxAttempts: Number(maxAttempts) || 0,
          issueCertificate,
        }),
      });
      setTitle('');
      setExamCode('');
      setDescription('');
      setNotice({ ok: true, text: `E-Test "${res.exam.title}" (${res.exam.examCode}) created. Add questions below to make it LIVE.` });
      await load();
      setSelectedExamId(res.exam.id);
      setSubTab('questions');
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not create E-Test.' });
    } finally {
      setBusy(false);
    }
  };

  const changeExamStatus = async (exam: NgoETestExam, status: NgoETestStatus) => {
    setBusy(true);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/etests/${encodeURIComponent(exam.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice({ ok: true, text: `${exam.examCode} is now ${status.toUpperCase()}.` });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not update exam status.' });
    } finally {
      setBusy(false);
    }
  };

  const deleteExam = async (exam: NgoETestExam) => {
    setBusy(true);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/etests/${encodeURIComponent(exam.id)}`, { method: 'DELETE' });
      setNotice({ ok: true, text: `Deleted E-Test ${exam.examCode}.` });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not delete E-Test.' });
    } finally {
      setBusy(false);
    }
  };

  const addQuestionToSelected = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExam) return;
    setBusy(true);
    setNotice(null);
    const nextQuestion: Omit<NgoETestQuestion, 'id'> = {
      section: qSection.trim() || 'General',
      questionText: qText.trim(),
      options: { A: optA.trim(), B: optB.trim(), C: optC.trim(), D: optD.trim() },
      correctOption: qCorrect,
      marks: Math.max(1, Number(qMarks) || 4),
      negativeMarks: Math.max(0, Number(qNeg) || 0),
      explanation: qExp.trim(),
    };
    try {
      await apiRequest(`/api/ngo/admin/etests/${encodeURIComponent(selectedExam.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          questions: [...selectedExam.questions, nextQuestion],
        }),
      });
      setQText('');
      setOptA('');
      setOptB('');
      setOptC('');
      setOptD('');
      setQExp('');
      setNotice({ ok: true, text: `Question added to ${selectedExam.examCode}.` });
      await load();
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not add question.' });
    } finally {
      setBusy(false);
    }
  };

  const removeQuestion = async (questionId: string) => {
    if (!selectedExam) return;
    setBusy(true);
    setNotice(null);
    try {
      const remaining = selectedExam.questions.filter((q) => q.id !== questionId);
      await apiRequest(`/api/ngo/admin/etests/${encodeURIComponent(selectedExam.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          questions: remaining,
          status: remaining.length === 0 && selectedExam.status === 'live' ? 'draft' : selectedExam.status,
        }),
      });
      setNotice({ ok: true, text: 'Question removed.' });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not remove question.' });
    } finally {
      setBusy(false);
    }
  };

  const filteredMerit = useMemo(() => {
    const all = data?.attempts ?? [];
    const byExam = selectedExamId ? all.filter((a) => a.examId === selectedExamId) : all;
    const q = meritSearch.trim().toLowerCase();
    if (!q) return byExam;
    return byExam.filter((row) =>
      row.candidateName.toLowerCase().includes(q)
      || row.rollNumber.toLowerCase().includes(q)
      || row.candidateEmail.toLowerCase().includes(q)
      || row.certificateCode.toLowerCase().includes(q),
    );
  }, [data, selectedExamId, meritSearch]);

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        Loading NGO E-Test Portal…
      </div>
    );
  }

  const s = data?.summary;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-[#0B2E59] to-[#134E8E] p-5 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wide text-amber-200">
              <FileCheck2 className="h-3.5 w-3.5" /> NGO E-Test Portal · CBT Engine
            </span>
            <h2 className="mt-2 text-xl font-black">Online Scholarship, Volunteer &amp; Job Screening E-Tests</h2>
            <p className="mt-1 max-w-2xl text-xs text-sky-100">
              Create timed CBT exams with MCQ Question Banks, share a single public exam link with students/volunteers, auto-generate ranked Merit Lists (CSV), and issue verifiable E-Certificates.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copyShareLink()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
            >
              <ClipboardCopy className="h-3.5 w-3.5" /> Copy Public E-Test Portal Link
            </button>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {/* KPI strip */}
        {s && (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: 'Total E-Tests', value: s.totalExams, icon: BookOpen },
              { label: 'Live Now', value: s.liveExams, icon: CheckCircle2 },
              { label: 'Questions Bank', value: s.totalQuestions, icon: FileCheck2 },
              { label: 'Total Attempts', value: s.totalAttempts, icon: Users },
              { label: 'Pass Rate', value: `${s.passRatePercent}%`, icon: Trophy },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-xs">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-100">
                  <kpi.icon className="h-3.5 w-3.5 text-amber-300" /> {kpi.label}
                </div>
                <div className="mt-1 text-xl font-black text-white">{kpi.value}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {notice && (
        <p role={notice.ok ? 'status' : 'alert'} className={`rounded-xl border px-4 py-3 text-xs font-semibold ${notice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>
          {notice.text}
        </p>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'exams', label: `E-Tests (${data?.exams.length ?? 0})`, icon: BookOpen },
          { id: 'questions', label: `Question Bank${selectedExam ? ` (${selectedExam.questions.length})` : ''}`, icon: FileCheck2 },
          { id: 'merit', label: `Merit List & Certificates (${data?.attempts.length ?? 0})`, icon: Trophy },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as 'exams' | 'questions' | 'merit')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-extrabold transition ${
              subTab === tab.id
                ? 'border-[#0B2E59] bg-[#0B2E59] text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <tab.icon className="h-3.5 w-3.5" /> {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: EXAMS & STARTER TEMPLATES */}
      {subTab === 'exams' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            {/* 1-Click Starter Templates */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950">
                <Sparkles className="h-4 w-4 text-amber-600" /> 1-Click Ready E-Test Templates (Instant LIVE)
              </div>
              <p className="mt-1 text-[11px] text-amber-900/80">
                Pre-loaded with 5 curated MCQs, timer, and auto-certificate. Edit or add more questions anytime.
              </p>
              <div className="mt-3 space-y-2">
                {NGO_ETEST_STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void createFromTemplate(tpl.id)}
                    className="flex w-full items-center justify-between rounded-xl border border-amber-300 bg-white px-3.5 py-2.5 text-left text-xs font-bold text-slate-800 transition hover:bg-amber-100/60 disabled:opacity-50"
                  >
                    <div>
                      <div>{tpl.label}</div>
                      <div className="text-[10px] font-medium text-slate-500">{tpl.durationMinutes} mins · Pass {tpl.passPercent}%</div>
                    </div>
                    <span className="rounded-lg bg-amber-600 px-2.5 py-1 text-[10px] font-extrabold text-white">Launch</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Create Form */}
            <form onSubmit={createCustomExam} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <h3 className="text-sm font-extrabold text-[#0B2E59]">Create Custom NGO E-Test</h3>
              <label className="block text-xs font-bold text-slate-700">
                Exam Title *
                <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. National Merit Scholarship Test 2026" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-xs font-bold text-slate-700">
                  Exam Code (optional)
                  <input value={examCode} onChange={(e) => setExamCode(e.target.value)} placeholder="ETEST-SCH-01" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Category
                  <select value={category} onChange={(e) => setCategory(e.target.value as NgoETestCategory)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs">
                    {NGO_ETEST_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="block text-xs font-bold text-slate-700">
                  Minutes
                  <input type="number" min={5} max={180} value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Pass %
                  <input type="number" min={1} max={100} value={passPercent} onChange={(e) => setPassPercent(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Seat Cap (0=∞)
                  <input type="number" min={0} max={100000} value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
                </label>
              </div>
              <label className="block text-xs font-bold text-slate-700">
                Instructions / Description
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Eligibility, syllabus, or certificate details…" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input type="checkbox" checked={issueCertificate} onChange={(e) => setIssueCertificate(e.target.checked)} />
                Auto-issue downloadable E-Certificate to qualified candidates
              </label>
              <button type="submit" disabled={busy} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B2E59] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#134E8E] disabled:opacity-50">
                <Plus className="h-4 w-4" /> Create E-Test
              </button>
            </form>
          </div>

          {/* Exam List */}
          <div className="space-y-3 lg:col-span-7">
            <h3 className="text-sm font-extrabold text-[#0B2E59]">Your NGO E-Tests</h3>
            {(!data || data.exams.length === 0) ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-600">
                No E-Tests created yet. Click any 1-Click Starter Template on the left to go LIVE in seconds!
              </div>
            ) : (
              data.exams.map((exam) => {
                const examAttempts = data.attempts.filter((a) => a.examId === exam.id).length;
                return (
                  <div key={exam.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">{exam.examCode}</span>
                          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            exam.status === 'live'
                              ? 'bg-emerald-100 text-emerald-800'
                              : exam.status === 'closed'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}>
                            {exam.status}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500">
                            {NGO_ETEST_CATEGORIES.find((c) => c.id === exam.category)?.label ?? exam.category}
                          </span>
                        </div>
                        <h4 className="mt-1.5 text-sm font-extrabold text-slate-900">{exam.title}</h4>
                        {exam.description && <p className="mt-0.5 text-xs text-slate-600">{exam.description}</p>}
                        <div className="mt-2 flex flex-wrap gap-3 text-[11px] font-semibold text-slate-600">
                          <span className="inline-flex items-center gap-1"><FileCheck2 className="h-3.5 w-3.5 text-sky-600" /> {exam.questions.length} Qs</span>
                          <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-amber-600" /> {exam.durationMinutes} min</span>
                          <span className="inline-flex items-center gap-1"><Award className="h-3.5 w-3.5 text-emerald-600" /> Pass ≥ {exam.passPercent}%</span>
                          <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-indigo-600" /> {examAttempts}{exam.maxAttempts > 0 ? ` / ${exam.maxAttempts}` : ''} attempts</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => { setSelectedExamId(exam.id); setSubTab('questions'); }}
                        className="rounded-lg bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100"
                      >
                        Edit Questions ({exam.questions.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => { setSelectedExamId(exam.id); setSubTab('merit'); }}
                        className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                      >
                        Merit List ({examAttempts})
                      </button>
                      {exam.status !== 'live' ? (
                        <button
                          type="button"
                          disabled={busy || exam.questions.length === 0}
                          onClick={() => void changeExamStatus(exam, 'live')}
                          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                        >
                          Make LIVE
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void copyShareLink(exam.examCode)}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-200"
                          >
                            <ClipboardCopy className="h-3.5 w-3.5" /> Copy Exam Link
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void changeExamStatus(exam, 'closed')}
                            className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                          >
                            Close Exam
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void deleteExam(exam)}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: QUESTION BANK */}
      {subTab === 'questions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <label className="text-xs font-bold text-slate-700">
              Select E-Test:
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="ml-2 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
              >
                {(data?.exams ?? []).map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.examCode} — {ex.title} ({ex.questions.length} Qs)</option>
                ))}
              </select>
            </label>
            {selectedExam && selectedExam.status === 'live' && (
              <button
                type="button"
                onClick={() => void copyShareLink(selectedExam.examCode)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-200"
              >
                <ClipboardCopy className="h-3.5 w-3.5" /> Copy Direct Exam Link
              </button>
            )}
          </div>

          {!selectedExam ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-600">
              Create an E-Test first to manage its Question Bank.
            </p>
          ) : (
            <div className="grid gap-5 lg:grid-cols-12">
              <form onSubmit={addQuestionToSelected} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-5">
                <h3 className="text-sm font-extrabold text-[#0B2E59]">Add MCQ Question</h3>
                <div className="grid grid-cols-3 gap-2">
                  <label className="col-span-2 block text-xs font-bold text-slate-700">
                    Section / Subject
                    <input value={qSection} onChange={(e) => setQSection(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Correct Opt
                    <select value={qCorrect} onChange={(e) => setQCorrect(e.target.value as NgoETestOptionKey)} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold">
                      <option value="A">Option A</option>
                      <option value="B">Option B</option>
                      <option value="C">Option C</option>
                      <option value="D">Option D</option>
                    </select>
                  </label>
                </div>
                <label className="block text-xs font-bold text-slate-700">
                  Question Text *
                  <textarea required rows={3} value={qText} onChange={(e) => setQText(e.target.value)} placeholder="Enter MCQ question…" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Option A *
                    <input required value={optA} onChange={(e) => setOptA(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Option B *
                    <input required value={optB} onChange={(e) => setOptB(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Option C *
                    <input required value={optC} onChange={(e) => setOptC(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Option D *
                    <input required value={optD} onChange={(e) => setOptD(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Marks (+)
                    <input type="number" min={1} max={20} value={qMarks} onChange={(e) => setQMarks(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Negative Marks (-)
                    <input type="number" min={0} max={10} step="0.25" value={qNeg} onChange={(e) => setQNeg(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                  </label>
                </div>
                <label className="block text-xs font-bold text-slate-700">
                  Answer Explanation (optional)
                  <input value={qExp} onChange={(e) => setQExp(e.target.value)} placeholder="Shown after submission if Instant Result is enabled" className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                </label>
                <button type="submit" disabled={busy} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B2E59] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#134E8E] disabled:opacity-50">
                  <Plus className="h-4 w-4" /> Add Question to Paper
                </button>
              </form>

              <div className="space-y-3 lg:col-span-7">
                <h3 className="text-sm font-extrabold text-[#0B2E59]">
                  Paper Questions ({selectedExam.questions.length})
                </h3>
                {selectedExam.questions.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-600">
                    No questions added yet. Add at least 1 question on the left to publish this E-Test LIVE.
                  </p>
                ) : (
                  selectedExam.questions.map((q, idx) => (
                    <div key={q.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-extrabold text-slate-900">
                          <span className="mr-2 rounded bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-900">Q{idx + 1} · {q.section}</span>
                          {q.questionText}
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void removeQuestion(q.id)}
                          className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove question"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {(['A', 'B', 'C', 'D'] as const).map((key) => (
                          <div
                            key={key}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                              q.correctOption === key
                                ? 'border-emerald-300 bg-emerald-50 font-bold text-emerald-900'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
                            }`}
                          >
                            <span className="mr-1.5 font-mono font-extrabold">{key}.</span>
                            {q.options[key]}
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>+{q.marks} marks {q.negativeMarks > 0 ? `/ -${q.negativeMarks} negative` : '/ no negative marking'}</span>
                        {q.explanation && <span className="truncate text-slate-600">Note: {q.explanation}</span>}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MERIT LIST & CERTIFICATES */}
      {subTab === 'merit' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
              >
                <option value="">All E-Tests</option>
                {(data?.exams ?? []).map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.examCode} — {ex.title}</option>
                ))}
              </select>
              <input
                type="search"
                value={meritSearch}
                onChange={(e) => setMeritSearch(e.target.value)}
                placeholder="Search name, roll no, email, cert code…"
                className="w-60 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            {selectedExamId && (
              <a
                href={`/api/ngo/admin/etests/${encodeURIComponent(selectedExamId)}/merit-csv`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-600"
              >
                <Download className="h-3.5 w-3.5" /> Export Merit List (CSV)
              </a>
            )}
          </div>

          {filteredMerit.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-600">
              No candidate attempts recorded yet. Share your LIVE E-Test link so candidates can take the exam!
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="p-3">Rank</th>
                    <th className="p-3">Roll No &amp; Candidate</th>
                    <th className="p-3">Exam</th>
                    <th className="p-3">Score &amp; Accuracy</th>
                    <th className="p-3">Result &amp; Certificate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMerit.map((row) => (
                    <tr key={row.id} className="align-top">
                      <td className="p-3">
                        <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full font-black ${
                          row.rank === 1 ? 'bg-amber-100 text-amber-800' : row.rank <= 3 ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-700'
                        }`}>
                          #{row.rank}
                        </span>
                      </td>
                      <td className="p-3">
                        <p className="font-bold text-slate-900">{row.candidateName}</p>
                        <p className="font-mono text-[11px] font-bold text-[#0B2E59]">{row.rollNumber}</p>
                        <p className="text-[11px] text-slate-500">{row.candidateEmail} · {row.candidatePhone}</p>
                      </td>
                      <td className="p-3">
                        <p className="font-semibold text-slate-800">{row.examTitle || row.examCode}</p>
                        <p className="font-mono text-[11px] text-slate-500">{row.examCode}</p>
                      </td>
                      <td className="p-3">
                        <p className="font-extrabold text-slate-900">{row.score} / {row.maxScore} ({row.percentage}%)</p>
                        <p className="text-[11px] text-slate-500">✓ {row.correct} · ✕ {row.incorrect} · – {row.unattempted}</p>
                      </td>
                      <td className="p-3 space-y-1.5">
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          row.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {row.passed ? 'QUALIFIED' : 'NOT QUALIFIED'}
                        </span>
                        {row.certificateCode && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[10px] font-bold text-slate-700">{row.certificateCode}</span>
                            <button
                              type="button"
                              onClick={() => downloadNgoETestCertificatePng({
                                ngoName: data?.ngo.name || 'NGO Partner',
                                candidateName: row.candidateName,
                                rollNumber: row.rollNumber,
                                examTitle: row.examTitle || row.examCode,
                                examCode: row.examCode,
                                score: row.score,
                                maxScore: row.maxScore,
                                percentage: row.percentage,
                                certificateCode: row.certificateCode,
                                submittedAt: row.submittedAt,
                              })}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0B2E59] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#134E8E]"
                            >
                              <Download className="h-3 w-3" /> Certificate PNG
                            </button>
                          </div>
                        )}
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
  );
};

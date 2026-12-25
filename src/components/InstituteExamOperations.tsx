import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowDownToLine, CalendarDays, Clock3, MonitorCheck, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { ApiError, apiRequest } from '../api';

type View = 'admit-cards' | 'papers' | 'cbt' | 'reports' | 'results' | 'interviews';
type AdmitCard = { applicationNumber: string; candidateName: string; examCode: string; examName: string; examDate: string; rollNumber: string; centerCode: string; centerName: string; centerAddress: string; reportingTime: string; gateClosingTime: string; examTiming: string; status: string };
type Attempt = { applicationNumber: string; candidateName: string; examCode: string; examName: string; rollNumber: string; attemptId: string | null; startedAt: string | null; expiresAt: string | null; submittedAt: string | null; securityEventCount: number; tabSwitchCount: number; state: 'not_started' | 'in_progress' | 'submitted' | 'expired' };
type ExamReport = { examCode: string; examName: string; assigned: number; submitted: number; in_progress: number; expired: number; average_score: number };
type Paper = { examCode: string; examName: string; examDate: string; durationMinutes: number | null; assignedCandidates: number; questionCount: number; securePaperReady: boolean };
type ResultSummary = { examCode: string; examName: string; assigned: number; published_results: number; qualified: number; not_qualified: number; average_marks: number; average_percentile: number };
type Interview = { id: string; applicationNumber: string; candidateName: string; examCode: string; examName: string; meetingType: 'platform' | 'google_meet'; scheduledAt: string; durationMinutes: number; status: 'scheduled' | 'cancelled' };

const date = (value?: string | null) => {
  if (!value) return '—';
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const parsed = new Date(dateOnly ? `${value}T00:00:00.000Z` : value);
  if (!Number.isFinite(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-IN', dateOnly
    ? { dateStyle: 'medium', timeZone: 'UTC' }
    : { dateStyle: 'medium', timeStyle: 'short' });
};
const errorText = (error: unknown) => error instanceof ApiError || error instanceof Error ? error.message : 'Could not load examination operations.';
const escapeCsv = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
function downloadCsv(name: string, rows: unknown[][]) {
  const csv = rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click(); URL.revokeObjectURL(url);
}

export const InstituteExamOperations: React.FC<{ view: View; onOpenCheckins: () => void }> = ({ view, onOpenCheckins }) => {
  const [cards, setCards] = useState<AdmitCard[]>([]);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [reports, setReports] = useState<ExamReport[]>([]);
  const [resultSummaries, setResultSummaries] = useState<ResultSummary[]>([]);
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [eventCounts, setEventCounts] = useState<{ eventType: string; count: number }[]>([]);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [attemptState, setAttemptState] = useState('all');
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [now, setNow] = useState(Date.now());
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      if (view === 'admit-cards') {
        const result = await apiRequest<{ admitCards: AdmitCard[] }>('/api/center/admit-cards'); setCards(result.admitCards);
      } else if (view === 'papers') {
        const result = await apiRequest<{
          papers?: Array<{
            id?: string;
            exam_code?: string | null;
            exam_title?: string | null;
            title?: string;
            duration_minutes?: number | null;
            status?: string;
            builds?: number;
            last_question_count?: number | null;
            updated_at?: string | null;
            examCode?: string;
            examName?: string;
            examDate?: string;
            durationMinutes?: number | null;
            assignedCandidates?: number;
            questionCount?: number;
            securePaperReady?: boolean;
          }>;
        }>('/api/center/papers');
        const normalizedPapers: Paper[] = (result.papers ?? []).map((row) => ({
          examCode: String(row.examCode ?? row.exam_code ?? row.id ?? '—'),
          examName: String(row.examName ?? row.exam_title ?? row.title ?? 'Untitled Paper'),
          examDate: String(row.examDate ?? row.updated_at ?? ''),
          durationMinutes: row.durationMinutes ?? row.duration_minutes ?? null,
          assignedCandidates: Number(row.assignedCandidates ?? row.builds ?? 0),
          questionCount: Number(row.questionCount ?? row.last_question_count ?? 0),
          securePaperReady: typeof row.securePaperReady === 'boolean' ? row.securePaperReady : String(row.status ?? '').toLowerCase() === 'final',
        }));
        setPapers(normalizedPapers);
      } else if (view === 'cbt') {
        const result = await apiRequest<{ attempts: Attempt[]; summary: Record<string, number>; serverTime: string }>('/api/center/exam-operations'); setAttempts(result.attempts); setSummary(result.summary); setServerOffsetMs(new Date(result.serverTime).getTime() - Date.now());
      } else if (view === 'reports') {
        const result = await apiRequest<{
          exams?: ExamReport[];
          securityEvents?: { eventType: string; count: number }[];
          byType?: Array<{ record_type?: string; total?: number; positive?: number; negative?: number; pending?: number }>;
          bySession?: Array<{ session?: string; total?: number; positive?: number }>;
        }>('/api/center/records/reports');
        if (Array.isArray(result.exams)) {
          setReports(result.exams);
          setEventCounts(result.securityEvents ?? []);
        } else {
          const normalizedReports: ExamReport[] = (result.byType ?? []).map((row) => {
            const total = Number(row.total ?? 0);
            const positive = Number(row.positive ?? 0);
            const pending = Number(row.pending ?? 0);
            const negative = Number(row.negative ?? 0);
            return {
              examCode: String(row.record_type ?? 'RECORD').toUpperCase(),
              examName: String(row.record_type ?? 'Examination Record').replaceAll('_', ' '),
              assigned: total,
              submitted: positive,
              in_progress: pending,
              expired: negative,
              average_score: total > 0 ? Math.round((positive / total) * 100) : 0,
            };
          });
          setReports(normalizedReports);
          setEventCounts(
            (result.bySession ?? []).map((s) => ({
              eventType: `Session ${String(s.session ?? 'N/A')}`,
              count: Number(s.total ?? 0),
            })),
          );
        }
      } else if (view === 'results') {
        const result = await apiRequest<{ exams: ResultSummary[] }>('/api/center/results'); setResultSummaries(result.exams);
      } else {
        const result = await apiRequest<{ interviews: Interview[] }>('/api/center/interviews'); setInterviews(result.interviews);
      }
    } catch (caught) { setError(errorText(caught)); }
    finally { setLoading(false); }
  }, [view]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);

  const filteredCards = cards.filter((row) => `${row.candidateName} ${row.applicationNumber} ${row.rollNumber} ${row.examName}`.toLowerCase().includes(query.toLowerCase()));
  const filteredAttempts = attempts.filter((row) => (attemptState === 'all' || row.state === attemptState) && `${row.candidateName} ${row.applicationNumber} ${row.rollNumber} ${row.examName}`.toLowerCase().includes(query.toLowerCase()));
  const title = view === 'admit-cards' ? 'Admit card roster' : view === 'papers' ? 'Secure question paper status' : view === 'cbt' ? 'CBT centre operations' : view === 'results' ? 'Results & merit overview' : view === 'interviews' ? 'Interview coordination' : 'Examination reports';

  return <div className="space-y-5">
    <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#140C33] via-[#2A1B6B] to-[#6D28D9] p-6 text-white shadow-sm sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wide"><MonitorCheck className="h-4 w-4" /> Exam operations</span><h2 className="mt-4 text-2xl font-black sm:text-3xl">{title}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-purple-100">{view === 'admit-cards' ? 'Use the published center roster to prepare candidate verification and exam-day seating.' : view === 'papers' ? 'Check that approved CBT papers are ready for assigned exams. Question text and answer keys stay sealed from institute accounts.' : view === 'cbt' ? 'Monitor candidate attempts assigned to this center. Answer keys and live answer content stay private.' : view === 'results' ? 'Track result publication and centre-level merit outcomes. Individual candidate scorecards remain private to candidates.' : view === 'interviews' ? 'See interview appointments for candidates assigned to this centre. Meeting links and room controls remain private to the candidate and ELTNOY panel.' : 'Review center attendance, CBT completion and browser security events from recorded sessions.'}</p></div><div className="flex gap-2"><button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-3 py-2 text-sm font-bold hover:bg-white/20 disabled:opacity-60"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Refresh</button>{!loading && !error && view !== 'interviews' && <button type="button" onClick={() => view === 'admit-cards' ? downloadCsv('institute-admit-card-roster.csv', [['Candidate','Application','Roll number','Exam','Exam date','Reporting','Gate closes','Exam timing','Center'], ...filteredCards.map((row) => [row.candidateName,row.applicationNumber,row.rollNumber,row.examName,row.examDate,row.reportingTime,row.gateClosingTime,row.examTiming,row.centerName])]) : view === 'papers' ? downloadCsv('institute-question-paper-status.csv', [['Exam code','Exam','Exam date','Duration minutes','Assigned candidates','Questions','Paper ready'], ...papers.map((row) => [row.examCode,row.examName,row.examDate,row.durationMinutes,row.assignedCandidates,row.questionCount,row.securePaperReady ? 'Ready' : 'Not published'])]) : view === 'cbt' ? downloadCsv('institute-cbt-sessions.csv', [['Candidate','Application','Roll number','Exam','Status','Started','Expires','Tab switches','Security events'], ...filteredAttempts.map((row) => [row.candidateName,row.applicationNumber,row.rollNumber,row.examName,row.state,row.startedAt,row.expiresAt,row.tabSwitchCount,row.securityEventCount])]) : view === 'results' ? downloadCsv('institute-result-merit-summary.csv', [['Exam code','Exam','Assigned','Published results','Qualified','Not qualified','Average marks','Average percentile'], ...resultSummaries.map((row) => [row.examCode,row.examName,row.assigned,row.published_results,row.qualified,row.not_qualified,row.average_marks,row.average_percentile])]) : downloadCsv('institute-exam-report.csv', [['Exam code','Exam','Assigned','Submitted','In progress','Expired','Average score'], ...reports.map((row) => [row.examCode,row.examName,row.assigned,row.submitted,row.in_progress,row.expired,row.average_score])])} className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-bold text-[#2A1B6B] hover:bg-purple-50"><ArrowDownToLine className="h-4 w-4" />Export CSV</button>}</div></div>
    </section>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
    {(view === 'admit-cards' || view === 'cbt') && <div className="flex flex-wrap gap-3"><label className="min-w-[240px] flex-1"><span className="sr-only">Search candidates</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by candidate, application, roll number or exam" className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm shadow-sm outline-none focus:border-purple-700 focus:ring-2 focus:ring-purple-100" /></label>{view === 'cbt' && <label className="text-sm font-semibold text-slate-600"><span className="sr-only">Filter by session status</span><select value={attemptState} onChange={(event) => setAttemptState(event.target.value)} className="h-full min-h-12 min-w-48 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm"><option value="all">All session statuses</option><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="submitted">Submitted</option><option value="expired">Expired</option></select></label>}</div>}

    {view === 'admit-cards' && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-slate-100 p-5"><div><h3 className="font-extrabold text-[#2A1B6B]">Candidates assigned to this center</h3><p className="mt-1 text-sm text-slate-500">Only ELTNOY-published admit cards assigned to your center are listed.</p></div><span className="rounded-full bg-purple-50 px-3 py-1.5 text-xs font-bold text-purple-800">{cards.length} assigned</span></div>{loading ? <p role="status" className="p-8 text-sm text-slate-500">Loading center roster…</p> : filteredCards.length ? <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="p-4">Candidate</th><th className="p-4">Exam / date</th><th className="p-4">Application / roll</th><th className="p-4">Reporting &amp; gate</th><th className="p-4">Center</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredCards.map((card) => <tr key={card.applicationNumber}><td className="p-4 font-bold text-slate-900">{card.candidateName}</td><td className="p-4">{card.examName}<span className="block text-xs text-slate-500">{card.examCode} · {date(card.examDate)}</span></td><td className="p-4 font-mono text-xs">{card.applicationNumber}<span className="block mt-1 font-bold">{card.rollNumber}</span></td><td className="p-4">{card.reportingTime}<span className="block text-xs text-rose-700">Gate closes {card.gateClosingTime}</span><span className="block text-xs text-slate-500">{card.examTiming}</span></td><td className="p-4">{card.centerName}<span className="block max-w-56 text-xs text-slate-500">{card.centerAddress}</span></td></tr>)}</tbody></table></div> : <p className="p-8 text-center text-sm text-slate-500">{query ? 'No matching admit cards.' : 'No published admit cards are assigned to this center yet.'}</p>}</section>}

    {view === 'papers' && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 p-5"><h3 className="font-extrabold text-[#2A1B6B]">Assigned online examinations</h3><p className="mt-1 text-sm text-slate-500">The exam team controls paper publishing. Organisations can verify readiness and assigned candidate counts.</p></div>{loading ? <p role="status" className="p-8 text-sm text-slate-500">Checking secure paper assignments…</p> : papers.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Examination</th><th className="p-4">Date / duration</th><th className="p-4">Candidates</th><th className="p-4">Paper size</th><th className="p-4">Secure release</th></tr></thead><tbody className="divide-y divide-slate-100">{papers.map((paper)=><tr key={paper.examCode}><td className="p-4 font-bold">{paper.examName}<span className="block text-xs text-slate-500">{paper.examCode}</span></td><td className="p-4">{date(paper.examDate)}<span className="block text-xs text-slate-500">{paper.durationMinutes ? `${paper.durationMinutes} minutes` : 'No CBT timer set'}</span></td><td className="p-4">{paper.assignedCandidates}</td><td className="p-4">{paper.questionCount} questions</td><td className="p-4"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${paper.securePaperReady ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>{paper.securePaperReady ? 'Ready for secure delivery' : 'Not published'}</span></td></tr>)}</tbody></table></div> : <p className="p-8 text-center text-sm text-slate-500">No exams with published center assignments are available yet.</p>}<p className="border-t border-slate-100 bg-slate-50 p-4 text-xs leading-5 text-slate-600">Question text and answer keys are never exposed to the organisation roster. The candidate's authenticated CBT session receives the paper only after its server timer starts.</p></section>}

    {view === 'cbt' && <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[{ label: 'Assigned', value: summary.assigned ?? '—', Icon: Users },{ label: 'In progress', value: summary.in_progress ?? '—', Icon: Clock3 },{ label: 'Submitted', value: summary.submitted ?? '—', Icon: ShieldCheck },{ label: 'Browser alerts', value: summary.security_events ?? '—', Icon: AlertTriangle }].map(({ label, value, Icon }) => <article key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between text-sm font-semibold text-slate-500"><span>{label}</span><Icon className="h-4 w-4 text-purple-700" /></div><p className="mt-3 text-3xl font-black text-[#2A1B6B]">{loading ? '—' : value}</p></article>)}</div>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 p-5"><h3 className="font-extrabold text-[#2A1B6B]">Candidate CBT sessions</h3><p className="mt-1 text-sm text-slate-500">Timers use the database server clock and session expiry. This view never exposes question text, answers, or scores before ELTNOY publication.</p></div>{loading ? <p role="status" className="p-8 text-sm text-slate-500">Loading assigned sessions…</p> : filteredAttempts.length ? <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Candidate / exam</th><th className="p-4">Session status</th><th className="p-4">Time remaining</th><th className="p-4">Browser events</th><th className="p-4">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredAttempts.map((row) => { const seconds = row.expiresAt && row.state === 'in_progress' ? Math.max(0, Math.floor((new Date(row.expiresAt).getTime() - (now + serverOffsetMs)) / 1000)) : null; return <tr key={row.applicationNumber}><td className="p-4 font-semibold">{row.candidateName}<span className="block text-xs text-slate-500">{row.examName} · {row.rollNumber}</span></td><td className="p-4"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${row.state === 'in_progress' ? 'bg-emerald-50 text-emerald-800' : row.state === 'submitted' ? 'bg-purple-50 text-purple-800' : row.state === 'expired' ? 'bg-rose-50 text-rose-800' : 'bg-slate-100 text-slate-700'}`}>{row.state.replaceAll('_',' ')}</span></td><td className="p-4 font-mono">{seconds === null ? '—' : `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`}</td><td className="p-4">{row.securityEventCount} events<span className="block text-xs text-slate-500">{row.tabSwitchCount} tab changes</span></td><td className="p-4">{row.state === 'in_progress' ? <button type="button" onClick={onOpenCheckins} className="text-xs font-bold text-purple-800 hover:underline">Open attendance record</button> : <span className="text-xs text-slate-500">No exam controls</span>}</td></tr>; })}</tbody></table></div> : <p className="p-8 text-center text-sm text-slate-500">{query || attemptState !== 'all' ? 'No candidate sessions match these filters.' : 'No online exam sessions are currently assigned to this center.'}</p>}</section>
      <p className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><AlertTriangle className="h-4 w-4 shrink-0" />Browser fullscreen and focus events are recorded for review. A normal website cannot prevent OS-level app switching; supervised test centers need managed kiosk devices for a true device lock.</p>
    </>}

    {view === 'reports' && <>
      <div className="grid gap-3 sm:grid-cols-3">{[{ label:'Assigned candidates', value:reports.reduce((sum,row)=>sum+Number(row.assigned),0) },{ label:'Submitted attempts', value:reports.reduce((sum,row)=>sum+Number(row.submitted),0) },{ label:'Browser events · 30 days', value:eventCounts.reduce((sum,row)=>sum+Number(row.count),0) }].map((item)=><article key={item.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-sm font-semibold text-slate-500">{item.label}</p><p className="mt-3 text-3xl font-black text-[#2A1B6B]">{loading?'—':item.value}</p></article>)}</div>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 p-5"><h3 className="font-extrabold text-[#2A1B6B]">Exam performance by session</h3><p className="mt-1 text-sm text-slate-500">Aggregate results only, for published center assignments.</p></div>{loading ? <p role="status" className="p-8 text-sm text-slate-500">Loading reports…</p> : reports.length ? <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Examination</th><th className="p-4">Assigned</th><th className="p-4">Submitted</th><th className="p-4">In progress</th><th className="p-4">Expired</th><th className="p-4">Average score</th></tr></thead><tbody className="divide-y divide-slate-100">{reports.map((row)=><tr key={row.examCode}><td className="p-4 font-bold">{row.examName}<span className="block text-xs text-slate-500">{row.examCode}</span></td><td className="p-4">{row.assigned}</td><td className="p-4">{row.submitted}</td><td className="p-4">{row.in_progress}</td><td className="p-4">{row.expired}</td><td className="p-4">{row.average_score}%</td></tr>)}</tbody></table></div> : <p className="p-8 text-center text-sm text-slate-500">No published exam assignments are available for reporting.</p>}</section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h3 className="font-extrabold text-[#2A1B6B]">Secure browser events · 30 days</h3>{eventCounts.length ? <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{eventCounts.map((item)=><li key={item.eventType} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm"><span className="capitalize text-slate-700">{item.eventType.replaceAll('_',' ')}</span><strong className="text-slate-900">{item.count}</strong></li>)}</ul> : <p className="mt-3 text-sm text-slate-500">No browser security events have been recorded for this center.</p>}</section>
    </>}

    {view === 'results' && <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
        { label: 'Exams assigned', value: resultSummaries.length },
        { label: 'Published scorecards', value: resultSummaries.reduce((sum, row) => sum + Number(row.published_results), 0) },
        { label: 'Qualified candidates', value: resultSummaries.reduce((sum, row) => sum + Number(row.qualified), 0) },
        { label: 'Awaiting publication', value: resultSummaries.reduce((sum, row) => sum + Math.max(0, Number(row.assigned) - Number(row.published_results)), 0) },
      ].map((item) => <article key={item.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-sm font-semibold text-slate-500">{item.label}</p><p className="mt-3 text-3xl font-black text-[#2A1B6B]">{loading ? '—' : item.value}</p></article>)}</div>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 p-5"><h3 className="font-extrabold text-[#2A1B6B]">Published result and merit summary</h3><p className="mt-1 text-sm text-slate-500">Centre-level aggregates for candidates with published admit cards. No individual scorecard or rank is exposed.</p></div>{loading ? <p role="status" className="p-8 text-sm text-slate-500">Loading published result summary…</p> : resultSummaries.length ? <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Examination</th><th className="p-4">Assigned</th><th className="p-4">Published</th><th className="p-4">Qualified</th><th className="p-4">Not qualified</th><th className="p-4">Average marks</th><th className="p-4">Average percentile</th></tr></thead><tbody className="divide-y divide-slate-100">{resultSummaries.map((row) => <tr key={row.examCode}><td className="p-4 font-bold">{row.examName}<span className="block text-xs text-slate-500">{row.examCode}</span></td><td className="p-4">{row.assigned}</td><td className="p-4">{row.published_results}<span className="block text-xs text-slate-500">{Math.max(0, row.assigned - row.published_results)} pending release</span></td><td className="p-4 font-semibold text-emerald-800">{row.qualified}</td><td className="p-4 text-slate-700">{row.not_qualified}</td><td className="p-4">{row.published_results ? row.average_marks : '—'}</td><td className="p-4">{row.published_results ? `${row.average_percentile}%` : '—'}</td></tr>)}</tbody></table></div> : <p className="p-8 text-center text-sm text-slate-500">No published center assignments are available for result reporting.</p>}<p className="border-t border-slate-100 bg-slate-50 p-4 text-xs leading-5 text-slate-600">Official individual scorecards and merit ranks are published through the candidate portal. Organisation staff can use this summary for centre reconciliation and reporting only.</p></section>
    </>}

    {view === 'interviews' && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 p-5"><h3 className="font-extrabold text-[#2A1B6B]">Scheduled candidate interviews</h3><p className="mt-1 text-sm text-slate-500">Read-only coordination list for candidates with published centre assignments.</p></div>{loading ? <p role="status" className="p-8 text-sm text-slate-500">Loading interview schedule…</p> : interviews.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Candidate / application</th><th className="p-4">Examination</th><th className="p-4">Date &amp; time</th><th className="p-4">Meeting format</th><th className="p-4">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{interviews.map((row) => <tr key={row.id}><td className="p-4 font-semibold">{row.candidateName}<span className="block font-mono text-xs text-slate-500">{row.applicationNumber}</span></td><td className="p-4">{row.examName}<span className="block text-xs text-slate-500">{row.examCode}</span></td><td className="p-4">{date(row.scheduledAt)}<span className="block text-xs text-slate-500">{row.durationMinutes} minutes</span></td><td className="p-4">{row.meetingType === 'platform' ? 'ELTNOY video room' : 'Google Meet'}</td><td className="p-4"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${row.status === 'scheduled' ? 'bg-purple-50 text-purple-800' : 'bg-slate-100 text-slate-700'}`}>{row.status}</span></td></tr>)}</tbody></table></div> : <p className="p-8 text-center text-sm text-slate-500">No interviews are scheduled for candidates assigned to this centre.</p>}<p className="border-t border-slate-100 bg-slate-50 p-4 text-xs leading-5 text-slate-600">ELTNOY sends private room or meeting details to the assigned candidate and interview panel. Organisation accounts can coordinate schedules but cannot join rooms or access interview signals.</p></section>}
  </div>;
};

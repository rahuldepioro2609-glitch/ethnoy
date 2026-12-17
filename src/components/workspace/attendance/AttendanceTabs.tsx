// Exam Attendance tabs. Mark Attendance (POST /api/center/attendance/mark: every mark is permanent with its reason),
// Attendance Register (assigned-centre check-ins, GET /api/center/checkins; recording goes to the real check-in
// section), Attendance History (current status or every mark) and Centre & Session Management (main centre plus the
// Institute's active branches; a new centre is a branch, POST /api/center/branches).
import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ApiError, apiRequest } from '../../../api';
import { indianDateTime } from '../../../utils/applicantsView';
import { ATTENDANCE_LABEL, ATTENDANCE_SESSIONS, ATTENDANCE_TONE, CHECKIN_LABEL, MAIN_CENTRE, attendedPercent, emptyMarkForm, filterQuery, markBody, markIssues, percentText, type AttendanceFilters, type MarkForm } from '../../../utils/attendanceView';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from '../finance/parts';
import { sendWorkspaceWrite, useWorkspaceResource } from '../useWorkspaceResource';
import type { Overview } from './AttendanceOverview';

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');
export interface ExamOption { id: string; exam_code: string; title: string; lifecycle_status: string }

export const MarkTab: React.FC<{ exams: ExamOption[]; centres: Overview['centres']; defaultExamId: string; onSaved: (message: string) => void }> = ({ exams, centres, defaultExamId, onSaved }) => {
  const [form, setForm] = useState<MarkForm>(emptyMarkForm(defaultExamId));
  const [lookup, setLookup] = useState<{ status: 'idle' | 'loading' } | { status: 'done'; examHasAdmitCards: boolean; admitCard: { candidate_name: string } | null; current: { status: string; center_name: string; session_name: string; created_at: string } | null } | { status: 'error'; message: string }>({ status: 'idle' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const issues = markIssues(form);
  const usable = exams.filter((exam) => !['cancelled', 'archived'].includes(exam.lifecycle_status));
  useEffect(() => {
    const roll = form.rollNumber.trim();
    if (!form.examId || !/^[A-Za-z0-9/._-]{2,60}$/.test(roll)) { setLookup({ status: 'idle' }); return undefined; }
    let live = true;
    const timer = window.setTimeout(() => {
      setLookup({ status: 'loading' });
      apiRequest<{ examHasAdmitCards: boolean; admitCard: { candidate_name: string } | null; current: { status: string; center_name: string; session_name: string; created_at: string } | null }>(`/api/center/attendance/candidate?examId=${encodeURIComponent(form.examId)}&rollNumber=${encodeURIComponent(roll)}`)
        .then((data) => { if (!live) return; setLookup({ status: 'done', ...data }); if (data.admitCard) setForm((current) => ({ ...current, candidateName: data.admitCard!.candidate_name })); })
        .catch((error) => { if (live) setLookup({ status: 'error', message: errorText(error) }); });
    }, 400);
    return () => { live = false; window.clearTimeout(timer); };
  }, [form.examId, form.rollNumber]);
  const fromCard = lookup.status === 'done' && Boolean(lookup.admitCard);
  const save = async () => {
    setBusy(true); setMessage(null);
    try {
      const result = await sendWorkspaceWrite<{ record: { roll_number: string; status: string }; replaced: string | null }>('/api/center/attendance/mark', 'POST', markBody(form));
      const text = `${result.record.roll_number} marked ${ATTENDANCE_LABEL[result.record.status] ?? result.record.status}${result.replaced ? ` (was ${ATTENDANCE_LABEL[result.replaced] ?? result.replaced}; the earlier mark is kept in history)` : ''}.`;
      setForm({ ...emptyMarkForm(form.examId), centerName: form.centerName, sessionName: form.sessionName });
      setLookup({ status: 'idle' }); setMessage({ ok: true, text }); onSaved(text);
    } catch (error) { setMessage({ ok: false, text: errorText(error) }); } finally { setBusy(false); }
  };
  const label = 'text-xs font-bold text-slate-700';
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Attendance for your examinations">
      <div><h3 className="text-base font-extrabold text-eltnoy-navy-800">Attendance for your examinations</h3><p className="text-xs text-slate-500">Mark attendance for your own examinations. Every mark is kept permanently with its reason; a new mark replaces the current status but not the history.</p></div>
      {usable.length === 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">You have no open examinations to mark attendance for. Create one in Create Examination.</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className={label}>Examination<span className="text-rose-600">*</span><select className={`${selectClass} mt-1`} value={form.examId} onChange={(event) => setForm({ ...form, examId: event.target.value })}><option value="">Choose an examination</option>{usable.map((exam) => <option key={exam.id} value={exam.id}>{exam.exam_code} – {exam.title}</option>)}</select></label>
        <label className={label}>Roll number<span className="text-rose-600">*</span><input className={`${selectClass} mt-1`} maxLength={60} value={form.rollNumber} onChange={(event) => setForm({ ...form, rollNumber: event.target.value })} autoComplete="off" /></label>
        <label className={label}>Candidate name<span className="text-rose-600">*</span><input className={`${selectClass} mt-1`} maxLength={120} value={form.candidateName} readOnly={fromCard} onChange={(event) => setForm({ ...form, candidateName: event.target.value })} />{fromCard && <span className="mt-0.5 block text-[11px] font-normal text-brand-700">From the admit card</span>}</label>
        <label className={label}>Centre<span className="text-rose-600">*</span><select className={`${selectClass} mt-1`} value={form.centerName} onChange={(event) => setForm({ ...form, centerName: event.target.value })}>{centres.map((centre) => <option key={centre.name} value={centre.name}>{centre.main ? 'Main centre (institute premises)' : `${centre.name}${centre.city ? ` – ${centre.city}` : ''}`}</option>)}</select></label>
        <label className={label}>Session<span className="text-rose-600">*</span><select className={`${selectClass} mt-1`} value={form.sessionName} onChange={(event) => setForm({ ...form, sessionName: event.target.value })}>{ATTENDANCE_SESSIONS.map((session) => <option key={session}>{session}</option>)}</select></label>
        <label className={label}>Status<span className="text-rose-600">*</span><select className={`${selectClass} mt-1`} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{Object.entries(ATTENDANCE_LABEL).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
        <label className={`${label} sm:col-span-2 lg:col-span-3`}>Reason<span className="text-rose-600">*</span><input className={`${selectClass} mt-1`} maxLength={500} value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} placeholder="e.g. Seen at gate; arrived 15 minutes late; medical exception" /></label>
      </div>
      <div aria-live="polite" className="text-xs">
        {lookup.status === 'loading' && <p className="text-slate-500">Checking the roll number…</p>}
        {lookup.status === 'error' && <p className="text-rose-800">{lookup.message}</p>}
        {lookup.status === 'done' && lookup.examHasAdmitCards && !lookup.admitCard && <p className="text-rose-800">No admit card of this examination has this roll number; the mark will be refused.</p>}
        {lookup.status === 'done' && !lookup.examHasAdmitCards && <p className="text-slate-600">This examination has no admit cards, so the roll number cannot be checked against them. Type the candidate name.</p>}
        {lookup.status === 'done' && lookup.current && <p className="text-slate-700">Current status: <span className="font-semibold">{ATTENDANCE_LABEL[lookup.current.status]}</span> ({lookup.current.center_name}, {lookup.current.session_name}, {indianDateTime(lookup.current.created_at)}). A new mark replaces it; the old one stays in the history.</p>}
      </div>
      {issues.length > 0 && <ul className="list-disc space-y-0.5 rounded-lg bg-slate-50 p-3 pl-7 text-xs text-slate-700">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
      {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}
      <button type="button" disabled={busy || issues.length > 0} onClick={() => void save()} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save attendance mark'}</button>
    </section>
  );
};

export interface Checkin { id: string; status: string; note: string | null; updated_at: string; application_number: string; candidate_name: string; exam_code: string; roll_number: string }
/** The assigned-centre check-ins (columns of centerCheckinsQuery); time is the server's updated_at in India time. */
export const CheckinTable: React.FC<{ rows: readonly Checkin[] }> = ({ rows }) => (rows.length === 0 ? <Empty>No candidate attendance has been recorded for this center.</Empty> : (
  <div className="relative overflow-x-auto"><table className="min-w-full text-left text-sm"><caption className="sr-only">Check-ins at your assigned centre</caption>
    <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">Candidate</th><th className="px-3 py-2">Application</th><th className="px-3 py-2">Roll number</th><th className="px-3 py-2">Exam</th><th className="px-3 py-2">Check-in time</th><th className="px-3 py-2">Attendance</th></tr></thead>
    <tbody className="divide-y divide-slate-100">{rows.map((row) => <tr key={row.id}><td className="px-3 py-2 font-semibold">{row.candidate_name}</td><td className="px-3 py-2 font-mono text-xs">{row.application_number}</td><td className="px-3 py-2 font-mono text-xs">{row.roll_number}</td><td className="px-3 py-2 text-xs">{row.exam_code}</td><td className="whitespace-nowrap px-3 py-2 text-xs">{indianDateTime(row.updated_at)}</td><td className="px-3 py-2"><Badge tone={row.status === 'verified' || row.status === 'admitted' ? 'green' : 'red'}>{CHECKIN_LABEL[row.status] ?? row.status}</Badge></td></tr>)}</tbody></table></div>
));

export const RegisterTab: React.FC<{ refreshKey: number; onOpenCheckins: () => void }> = ({ refreshKey, onOpenCheckins }) => {
  const checkins = useWorkspaceResource<{ checkins: Checkin[] }>('/api/center/checkins');
  useEffect(() => { checkins.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Attendance register">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="text-base font-extrabold text-eltnoy-navy-800">Attendance Register</h3><p className="text-xs text-slate-500">Attendance entries recorded through your assigned center’s candidate check-in workflow.</p></div>
        <button type="button" onClick={onOpenCheckins} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">Record Check-in <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
      </div>
      {checkins.state.status === 'loading' && <Skeleton rows={3} label="Loading attendance records" />}
      {checkins.state.status === 'error' && <ErrorBox message={`Attendance records could not be loaded: ${checkins.state.message}`} onRetry={checkins.reload} />}
      {checkins.state.status === 'success' && <CheckinTable rows={checkins.state.data.checkins} />}
    </section>
  );
};

interface MarkRow { id: string; exam_id: string | null; exam_code: string | null; exam_title: string | null; roll_number: string; candidate_name: string; center_name: string; session_name: string; status: string; reason: string; created_at: string; is_current: boolean }
export const HistoryTab: React.FC<{ filters: AttendanceFilters; centres: Overview['centres']; refreshKey: number }> = ({ filters, centres, refreshKey }) => {
  const [showAll, setShowAll] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [centre, setCentre] = useState('');
  const [session, setSession] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [filters.examId, filters.academicYear, showAll, status, centre, session, search]);
  useEffect(() => { const timer = window.setTimeout(() => setSearch(searchText.trim()), 350); return () => window.clearTimeout(timer); }, [searchText]);
  const list = useWorkspaceResource<{ records: MarkRow[]; total: number; page: number; pageSize: number }>(`/api/center/attendance/records${filterQuery(filters, { view: showAll ? 'history' : 'current', ...(search ? { search } : {}), ...(status !== 'all' ? { status } : {}), ...(centre ? { centre } : {}), ...(session ? { session } : {}), ...(page > 1 ? { page: String(page) } : {}) })}`);
  useEffect(() => { list.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = list.state.status === 'success' ? list.state.data : null;
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Attendance history">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
        <label className="text-xs font-bold text-slate-700">Search<input type="search" className={`${selectClass} mt-1`} maxLength={100} value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Roll number or candidate name" /></label>
        <label className="text-xs font-bold text-slate-700">Status<select className={`${selectClass} mt-1`} value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All statuses</option>{Object.entries(ATTENDANCE_LABEL).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Centre<select className={`${selectClass} mt-1`} value={centre} onChange={(event) => setCentre(event.target.value)}><option value="">All centres</option>{centres.map((item) => <option key={item.name} value={item.name}>{item.main ? 'Main centre' : item.name}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Session<select className={`${selectClass} mt-1`} value={session} onChange={(event) => setSession(event.target.value)}><option value="">All sessions</option>{ATTENDANCE_SESSIONS.map((item) => <option key={item}>{item}</option>)}</select></label>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-800"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={showAll} onChange={(event) => setShowAll(event.target.checked)} />Show every mark history (not only the current status)</label>
      {list.state.status === 'loading' && !data && <Skeleton rows={5} label="Loading attendance history" />}
      {list.state.status === 'error' && <ErrorBox message={list.state.message} onRetry={list.reload} />}
      {data && (data.records.length === 0 ? <Empty>{search || status !== 'all' || centre || session ? 'No marks match these filters.' : 'No attendance marked yet.'}</Empty> : (
        <div className="relative overflow-x-auto"><table className="min-w-full text-left text-sm"><caption className="sr-only">{showAll ? 'Every attendance mark' : 'Current attendance status'}</caption>
          <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">Roll number</th><th className="px-3 py-2">Candidate</th><th className="px-3 py-2">Examination</th><th className="px-3 py-2">Centre</th><th className="px-3 py-2">Session</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Reason</th><th className="px-3 py-2">Recorded</th>{showAll && <th className="px-3 py-2">Mark</th>}</tr></thead>
          <tbody className="divide-y divide-slate-100">{data.records.map((row) => <tr key={row.id} className={row.is_current ? '' : 'bg-slate-50 text-slate-500'}><td className="whitespace-nowrap px-3 py-2 font-mono text-xs font-bold">{row.roll_number}</td><td className="px-3 py-2">{row.candidate_name}</td><td className="px-3 py-2 text-xs">{row.exam_code ?? 'No examination'}</td><td className="px-3 py-2 text-xs">{row.center_name || '—'}</td><td className="px-3 py-2 text-xs">{row.session_name || '—'}</td><td className="px-3 py-2"><Badge tone={row.is_current ? ATTENDANCE_TONE[row.status] ?? 'slate' : 'slate'}>{ATTENDANCE_LABEL[row.status] ?? row.status}</Badge></td><td className="max-w-[240px] px-3 py-2 text-xs">{row.reason || '—'}</td><td className="whitespace-nowrap px-3 py-2 text-xs">{indianDateTime(row.created_at)}</td>{showAll && <td className="px-3 py-2 text-xs font-semibold">{row.is_current ? 'Current status' : 'Earlier mark (replaced)'}</td>}</tr>)}</tbody></table></div>
      ))}
      {data && data.total > data.pageSize && <Pager page={data.page} pageSize={data.pageSize} total={data.total} noun={showAll ? 'marks' : 'candidates'} onPage={setPage} />}
    </section>
  );
};

export const CentresTab: React.FC<{ data: Overview; onChanged: (message: string) => void }> = ({ data, onChanged }) => {
  const [form, setForm] = useState<null | { name: string; code: string; city: string; coordinatorName: string }>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stats = new Map(data.byCentre.map((row) => [row.name, row]));
  const sessionStats = new Map(data.bySession.map((row) => [row.name, row]));
  const valid = form && form.name.trim().length >= 2 && /^[A-Za-z0-9_-]{2,40}$/.test(form.code.trim()) && form.city.trim().length >= 2 && form.coordinatorName.trim().length >= 2;
  const add = async () => {
    if (!form) return;
    setBusy(true); setError(null);
    try { await sendWorkspaceWrite('/api/center/branches', 'POST', { name: form.name.trim(), code: form.code.trim(), city: form.city.trim(), coordinatorName: form.coordinatorName.trim() }); const name = form.name.trim(); setForm(null); onChanged(`Centre “${name}” added. It can be chosen when marking attendance.`); } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); }
  };
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Centres">
        <div className="flex items-center justify-between gap-2"><h3 className="text-base font-extrabold text-eltnoy-navy-800">Centres</h3><button type="button" onClick={() => setForm({ name: '', code: '', city: '', coordinatorName: '' })} className="rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-bold text-white">Add centre</button></div>
        <p className="text-xs text-slate-500">Your main centre and your active branches. A new centre is added as a branch of your organisation (also listed in My Organisation).</p>
        {form && (
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 sm:grid-cols-2" aria-label="New centre">
            <label className="text-xs font-bold text-slate-700">Centre name<input className={`${selectClass} mt-1`} maxLength={150} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
            <label className="text-xs font-bold text-slate-700">Code<input className={`${selectClass} mt-1`} maxLength={40} value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} placeholder="e.g. CTR-A" /></label>
            <label className="text-xs font-bold text-slate-700">City<input className={`${selectClass} mt-1`} maxLength={100} value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} /></label>
            <label className="text-xs font-bold text-slate-700">Coordinator name<input className={`${selectClass} mt-1`} maxLength={120} value={form.coordinatorName} onChange={(event) => setForm({ ...form, coordinatorName: event.target.value })} /></label>
            {error && <p role="alert" className="rounded-lg bg-rose-50 p-2 text-sm text-rose-900 sm:col-span-2">{error}</p>}
            <div className="flex gap-2 sm:col-span-2"><button type="button" disabled={busy || !valid} onClick={() => void add()} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Adding…' : 'Add centre'}</button><button type="button" onClick={() => setForm(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold">Cancel</button></div>
          </div>
        )}
        <ul className="divide-y divide-slate-100">{data.centres.map((centre) => { const row = stats.get(centre.name); return <li key={centre.name} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><div><p className="font-semibold">{centre.main ? 'Main centre (institute premises)' : centre.name}</p><p className="text-xs text-slate-500">{centre.main ? 'Always available' : `${centre.code} · ${centre.city}`}</p></div><span className="text-xs text-slate-700">{row ? `${row.total} marked · ${percentText(attendedPercent(row.attended, row.total))} attended` : 'No marks in this period'}</span></li>; })}</ul>
        {data.byCentre.some((row) => !data.centres.some((centre) => centre.name === row.name)) && <p className="text-[11px] text-slate-500">Earlier marks also name centres that are not active branches now: {data.byCentre.filter((row) => !data.centres.some((centre) => centre.name === row.name)).map((row) => row.name).join(', ')}.</p>}
      </section>
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Sessions">
        <h3 className="text-base font-extrabold text-eltnoy-navy-800">Sessions</h3>
        <p className="text-xs text-slate-500">Attendance is marked for one of three sessions.</p>
        <ul className="divide-y divide-slate-100">{ATTENDANCE_SESSIONS.map((name) => { const row = sessionStats.get(name); return <li key={name} className="flex items-center justify-between gap-2 py-2 text-sm"><span className="font-semibold">{name}</span><span className="text-xs text-slate-700">{row ? `${row.total} marked · ${percentText(attendedPercent(row.attended, row.total))} attended` : 'No marks in this period'}</span></li>; })}</ul>
      </section>
    </div>
  );
};

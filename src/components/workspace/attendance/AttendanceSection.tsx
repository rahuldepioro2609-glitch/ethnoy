// Institute Workspace → Exam Attendance Management. Replaces the earlier two cards. Own-examination marks
// (institute_attendance_logs: permanent, with reasons) drive the figures; the assigned-centre check-in register is
// shown as it was, and "Record Check-in" opens the real check-in section. Nothing here is sample data.
import React, { useCallback, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, Download, Percent, Plus, RefreshCw, Users, XCircle } from 'lucide-react';
import { academicYearOptions, attendedPercent, filterQuery, percentText, type AttendanceFilters } from '../../../utils/attendanceView';
import { ErrorBox, Skeleton, selectClass } from '../finance/parts';
import { useWorkspaceResource } from '../useWorkspaceResource';
import { saveFile } from '../questionBank/importApi';
import { AttendanceOverview, type Overview } from './AttendanceOverview';
import { CentresTab, HistoryTab, MarkTab, RegisterTab, type ExamOption } from './AttendanceTabs';

type Tab = 'overview' | 'mark' | 'register' | 'history' | 'centres';
const Stat: React.FC<{ label: string; value: string; tone: string; icon: React.ReactNode }> = ({ label, value, tone, icon }) => (
  <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone}`} aria-hidden="true">{icon}</span>
    <div className="min-w-0"><p className="text-xl font-black text-slate-900">{value}</p><p className="text-xs font-semibold text-slate-500">{label}</p></div>
  </div>
);

export const AttendanceSection: React.FC<{ onOpenCheckins: () => void }> = ({ onOpenCheckins }) => {
  const [tab, setTab] = useState<Tab>('overview');
  const [filters, setFilters] = useState<AttendanceFilters>({ examId: '', academicYear: '' });
  const [refreshKey, setRefreshKey] = useState(0);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const overview = useWorkspaceResource<Overview>(`/api/center/attendance/overview${filterQuery(filters)}`);
  const exams = useWorkspaceResource<{ exams: ExamOption[] }>('/api/center/exams');
  const refresh = useCallback((text?: string) => { setRefreshKey((value) => value + 1); overview.reload(); exams.reload(); if (text) setNotice({ ok: true, text }); }, [overview, exams]);
  const o = overview.state.status === 'success' ? overview.state.data : null;
  const examList = exams.state.status === 'success' ? exams.state.data.exams : [];
  const years = useMemo(() => academicYearOptions(o?.academicYears ?? []), [o]);
  const count = (value: number | undefined) => (value === undefined ? '—' : value.toLocaleString('en-IN'));
  const exportCsv = async (examId?: string) => {
    setNotice(null);
    try {
      const response = await fetch(`/api/center/attendance/export${filterQuery({ ...filters, examId: examId ?? filters.examId })}`, { credentials: 'same-origin' });
      if (!response.ok) throw new Error();
      saveFile(await response.blob(), 'attendance.csv');
      setNotice({ ok: true, text: 'Attendance downloaded (current status of each candidate). The download is recorded.' });
    } catch { setNotice({ ok: false, text: 'The attendance file could not be downloaded.' }); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">Manage candidate attendance, examination centres, sessions and attendance records. Check-ins at your assigned center are in the Attendance Register.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <button type="button" onClick={() => refresh()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700"><RefreshCw className="h-4 w-4" aria-hidden="true" />Refresh</button>
          <button type="button" onClick={() => setTab('mark')} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white"><Plus className="h-4 w-4" aria-hidden="true" />Mark Attendance</button>
          <button type="button" onClick={() => void exportCsv()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700"><Download className="h-4 w-4" aria-hidden="true" />Export CSV</button>
          <label className="text-xs font-bold text-slate-700">Academic session<select className={`${selectClass} mt-1 w-36`} value={filters.academicYear} onChange={(event) => setFilters({ ...filters, academicYear: event.target.value })}><option value="">All sessions</option>{years.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-700">Examination<select className={`${selectClass} mt-1 w-48`} value={filters.examId} onChange={(event) => setFilters({ ...filters, examId: event.target.value })}><option value="">All examinations</option>{examList.map((exam) => <option key={exam.id} value={exam.id}>{exam.exam_code} – {exam.title}</option>)}</select></label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6" aria-live="polite">
        <Stat label="Total candidates" value={count(o?.totals.total)} tone="bg-blue-50 text-blue-700" icon={<Users className="h-5 w-5" />} />
        <Stat label="Present" value={count(o?.totals.present)} tone="bg-emerald-50 text-emerald-700" icon={<CheckCircle2 className="h-5 w-5" />} />
        <Stat label="Absent" value={count(o?.totals.absent)} tone="bg-rose-50 text-rose-700" icon={<XCircle className="h-5 w-5" />} />
        <Stat label="Late" value={count(o?.totals.late)} tone="bg-amber-50 text-amber-700" icon={<Clock3 className="h-5 w-5" />} />
        <Stat label="Exceptions" value={count(o?.totals.exception)} tone="bg-violet-50 text-violet-700" icon={<AlertTriangle className="h-5 w-5" />} />
        <Stat label="Attendance (present + late)" value={o ? percentText(attendedPercent(o.totals.attended, o.totals.total)) : '—'} tone="bg-brand-600 text-white" icon={<Percent className="h-5 w-5" />} />
      </div>
      {overview.state.status === 'error' && <ErrorBox message={`Attendance figures could not be loaded: ${overview.state.message}`} onRetry={overview.reload} />}
      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-xl border p-3 text-sm ${notice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>{notice.text}</p>}

      <div role="tablist" aria-label="Attendance sections" className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {([['overview', 'Attendance Overview'], ['mark', 'Mark Attendance'], ['register', 'Attendance Register'], ['history', 'Attendance History'], ['centres', 'Centre & Session Management']] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`shrink-0 border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === key ? 'border-brand-600 text-brand-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{label}</button>
        ))}
      </div>

      {tab === 'overview' && (o ? <AttendanceOverview data={o} onExport={(examId) => void exportCsv(examId)} onGo={setTab} onViewExam={(examId) => { setFilters({ ...filters, examId }); setTab('history'); }} /> : overview.state.status === 'loading' && <Skeleton rows={6} label="Loading attendance" />)}
      {tab === 'mark' && (o ? <MarkTab key={filters.examId} exams={examList} centres={o.centres} defaultExamId={filters.examId} onSaved={(text) => refresh(text)} /> : <Skeleton rows={4} label="Loading centres" />)}
      {tab === 'register' && <RegisterTab refreshKey={refreshKey} onOpenCheckins={onOpenCheckins} />}
      {tab === 'history' && <HistoryTab filters={filters} centres={o?.centres ?? []} refreshKey={refreshKey} />}
      {tab === 'centres' && (o ? <CentresTab data={o} onChanged={(text) => refresh(text)} /> : <Skeleton rows={4} label="Loading centres" />)}
    </div>
  );
};

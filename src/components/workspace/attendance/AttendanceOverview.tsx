// Attendance Overview: trend, distribution, centre-wise and session-wise attendance, the per-examination summary,
// quick actions and recent marks. Every figure comes from GET /api/center/attendance/overview (current status =
// latest mark per candidate and examination; attended = present + late).
import React from 'react';
import { ChevronRight, Download, Eye, ListChecks } from 'lucide-react';
import { indianDateTime } from '../../../utils/applicantsView';
import { ATTENDANCE_COLOR, ATTENDANCE_LABEL, attendedPercent, monthLabel, percentText } from '../../../utils/attendanceView';
import { Badge, Empty } from '../finance/parts';

export interface Overview {
  totals: { total: number; present: number; absent: number; late: number; exception: number; attended: number };
  trend: Array<{ month: string; total: number; attended: number }>;
  byCentre: Array<{ name: string; total: number; attended: number }>;
  bySession: Array<{ name: string; total: number; attended: number }>;
  byExam: Array<{ id: string; exam_code: string; title: string; lifecycle_status: string; registered: number; total: number; present: number; absent: number; late: number; exception: number; attended: number }>;
  recent: Array<{ id: string; roll_number: string; candidate_name: string; center_name: string; session_name: string; status: string; reason: string; created_at: string; exam_code: string | null }>;
  academicYears: string[];
  centres: Array<{ name: string; code: string; city: string; main: boolean }>;
  sessions: string[];
}

const Card: React.FC<React.PropsWithChildren<{ title: string; action?: React.ReactNode; label?: string }>> = ({ title, action, label, children }) => (
  <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label={label ?? title}>
    <div className="flex items-center justify-between gap-2"><h3 className="text-base font-extrabold text-eltnoy-navy-800">{title}</h3>{action}</div>
    <div className="mt-3">{children}</div>
  </section>
);

const Trend: React.FC<{ points: Overview['trend'] }> = ({ points }) => {
  if (points.length === 0) return <p className="text-sm text-slate-500">No marks in this period.</p>;
  const values = points.map((point) => attendedPercent(point.attended, point.total) ?? 0);
  const width = 320, height = 150, left = 34, bottom = 22, top = 8;
  const min = Math.max(0, Math.floor((Math.min(...values) - 5) / 5) * 5);
  const max = 100;
  const x = (index: number) => left + (points.length === 1 ? (width - left) / 2 : (index * (width - left - 10)) / (points.length - 1));
  const y = (value: number) => top + ((max - value) / Math.max(1, max - min)) * (height - top - bottom);
  const ticks = [min, Math.round((min + max) / 2), max];
  const line = values.map((value, index) => `${x(index)},${y(value)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full" role="img" aria-label={`Attendance by month: ${points.map((point, index) => `${monthLabel(point.month)} ${values[index]}%`).join(', ')}`}>
      {ticks.map((tick) => <g key={tick}><line x1={left} x2={width - 4} y1={y(tick)} y2={y(tick)} stroke="#e2e8f0" /><text x={left - 4} y={y(tick) + 3} textAnchor="end" fontSize="9" className="fill-slate-500">{tick}%</text></g>)}
      <polygon points={`${x(0)},${height - bottom} ${line} ${x(values.length - 1)},${height - bottom}`} fill="#16a34a" opacity="0.12" />
      <polyline points={line} fill="none" stroke="#16a34a" strokeWidth="2.5" />
      {values.map((value, index) => <g key={points[index].month}><circle cx={x(index)} cy={y(value)} r="3.5" fill="#fff" stroke="#16a34a" strokeWidth="2" /><text x={x(index)} y={height - 6} textAnchor="middle" fontSize="9" className="fill-slate-600">{monthLabel(points[index].month)}</text></g>)}
    </svg>
  );
};

const Distribution: React.FC<{ totals: Overview['totals'] }> = ({ totals }) => {
  const parts = (['present', 'absent', 'late', 'exception'] as const).map((key) => ({ key, value: totals[key] }));
  const radius = 42, circumference = 2 * Math.PI * radius;
  let start = 0;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg viewBox="0 0 120 120" className="h-36 w-36 shrink-0" role="img" aria-label={`${totals.total} candidates: ${parts.map((part) => `${ATTENDANCE_LABEL[part.key]} ${part.value}`).join(', ')}`}>
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="16" />
        {totals.total > 0 && parts.map((part) => { const fraction = part.value / totals.total; const circle = <circle key={part.key} cx="60" cy="60" r={radius} fill="none" stroke={ATTENDANCE_COLOR[part.key]} strokeWidth="16" strokeDasharray={`${fraction * circumference} ${circumference}`} strokeDashoffset={-start * circumference} transform="rotate(-90 60 60)" />; start += fraction; return circle; })}
        <text x="60" y="58" textAnchor="middle" fontSize="18" fontWeight="800" className="fill-slate-900">{totals.total.toLocaleString('en-IN')}</text>
        <text x="60" y="74" textAnchor="middle" fontSize="10" className="fill-slate-500">Total</text>
      </svg>
      <ul className="min-w-[160px] flex-1 space-y-1.5 text-sm">{parts.map((part) => <li key={part.key} className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: ATTENDANCE_COLOR[part.key] }} aria-hidden="true" />{ATTENDANCE_LABEL[part.key]}</span><span className="font-semibold">{part.value.toLocaleString('en-IN')} <span className="text-xs font-normal text-slate-500">({percentText(attendedPercent(part.value, totals.total))})</span></span></li>)}</ul>
    </div>
  );
};

const Bars: React.FC<{ rows: Array<{ name: string; total: number; attended: number }>; horizontal?: boolean; empty: string }> = ({ rows, horizontal, empty }) => {
  if (rows.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;
  if (horizontal) {
    return <ul className="space-y-2.5">{rows.map((row) => { const value = attendedPercent(row.attended, row.total) ?? 0; return <li key={row.name} className="grid grid-cols-[90px_minmax(0,1fr)_56px] items-center gap-2 text-sm"><span className="truncate text-slate-700">{row.name}</span><span className="h-3 rounded-full bg-slate-100"><span className="block h-3 rounded-full bg-brand-500" style={{ width: `${value}%` }} /></span><span className="text-right font-semibold">{percentText(value)}</span></li>; })}</ul>;
  }
  return (
    <div className="flex h-40 items-end gap-3 border-b border-slate-200 px-1" role="img" aria-label={rows.map((row) => `${row.name} ${percentText(attendedPercent(row.attended, row.total))}`).join(', ')}>
      {rows.slice(0, 8).map((row) => { const value = attendedPercent(row.attended, row.total) ?? 0; return <div key={row.name} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"><span className="text-xs font-bold text-slate-700">{percentText(value)}</span><div className="w-full max-w-16 rounded-t-md bg-brand-500" style={{ height: `${Math.max(value, 2)}%` }} /><span className="w-full truncate pb-1 text-center text-[11px] text-slate-600" title={row.name}>{row.name}</span></div>; })}
    </div>
  );
};

export const AttendanceOverview: React.FC<{ data: Overview; onViewExam: (examId: string) => void; onExport: (examId?: string) => void; onGo: (tab: 'mark' | 'register' | 'history' | 'centres') => void }> = ({ data, onViewExam, onExport, onGo }) => {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_290px]">
      <div className="min-w-0 space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card title="Attendance trend"><Trend points={data.trend} /><p className="text-[11px] text-slate-500">Attended (present + late) as a share of candidates marked, by month of their current mark.</p></Card>
          <Card title="Attendance distribution">{data.totals.total ? <Distribution totals={data.totals} /> : <p className="text-sm text-slate-500">No attendance marked yet.</p>}</Card>
          <Card title="Centre-wise attendance"><Bars rows={data.byCentre} empty="No marks yet." /></Card>
          <Card title="Session-wise attendance"><Bars rows={data.bySession} horizontal empty="No marks yet." /></Card>
        </div>
        <Card title="Examination-wise attendance summary" action={<button type="button" onClick={() => onGo('history')} className="text-xs font-bold text-brand-700 underline">View detailed records</button>}>
          {data.byExam.length === 0 ? <Empty>No attendance marked for your examinations yet.</Empty> : (
            <div className="relative overflow-x-auto"><table className="min-w-full text-left text-sm"><caption className="sr-only">Examination-wise attendance</caption>
              <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">#</th><th className="px-3 py-2">Examination</th><th className="px-3 py-2">Admit cards</th><th className="px-3 py-2">Present</th><th className="px-3 py-2">Absent</th><th className="px-3 py-2">Late</th><th className="px-3 py-2">Exception</th><th className="px-3 py-2">Attendance</th><th className="px-3 py-2">Exam status</th><th className="px-3 py-2 text-right">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{data.byExam.map((exam, index) => <tr key={exam.id}><td className="px-3 py-2 text-xs">{index + 1}</td><td className="px-3 py-2"><p className="font-semibold">{exam.title}</p><p className="font-mono text-[11px] text-slate-500">{exam.exam_code}</p></td><td className="px-3 py-2">{exam.registered || '—'}</td><td className="px-3 py-2">{exam.present}</td><td className="px-3 py-2">{exam.absent}</td><td className="px-3 py-2">{exam.late}</td><td className="px-3 py-2">{exam.exception}</td><td className="px-3 py-2 font-semibold">{percentText(attendedPercent(exam.attended, exam.total))}</td><td className="px-3 py-2"><Badge tone={['completed', 'results_published', 'closed'].includes(exam.lifecycle_status) ? 'green' : 'blue'}>{exam.lifecycle_status.replace(/_/g, ' ')}</Badge></td>
                <td className="whitespace-nowrap px-3 py-2 text-right"><button type="button" aria-label={`View ${exam.exam_code} records`} onClick={() => onViewExam(exam.id)} className="rounded p-1 text-slate-600 hover:bg-slate-100"><Eye className="h-4 w-4" /></button><button type="button" aria-label={`Download ${exam.exam_code} attendance`} onClick={() => onExport(exam.id)} className="rounded p-1 text-slate-600 hover:bg-slate-100"><Download className="h-4 w-4" /></button></td></tr>)}</tbody></table></div>
          )}
          <p className="mt-2 text-[11px] text-slate-500">“Admit cards” counts the examination's admit cards that are not revoked. Attendance = present + late, out of candidates marked.</p>
        </Card>
      </div>
      <aside className="space-y-4" aria-label="Attendance quick panels">
        <Card title="Recent activity" action={<button type="button" onClick={() => onGo('history')} className="text-xs font-bold text-brand-700 underline">View all</button>}>
          {data.recent.length === 0 ? <p className="text-sm text-slate-500">No attendance marked yet.</p> : <ul className="space-y-2.5">{data.recent.map((row) => <li key={row.id} className="flex gap-2 text-sm"><ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" /><div className="min-w-0"><p className="font-semibold text-slate-800">{ATTENDANCE_LABEL[row.status] ?? row.status} · {row.roll_number}</p><p className="truncate text-xs text-slate-600">{row.exam_code ?? 'No examination'} · {row.center_name} · {row.session_name}</p><p className="text-[11px] text-slate-500">{indianDateTime(row.created_at)}</p></div></li>)}</ul>}
        </Card>
      </aside>
    </div>
  );
};

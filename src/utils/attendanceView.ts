// Exam Attendance Management: pure helpers (no React). Rules live in server/instituteWorkspace.ts.
export const ATTENDANCE_LABEL: Readonly<Record<string, string>> = Object.freeze({ present: 'Present', absent: 'Absent', late: 'Late', exception: 'Exception' });
export const ATTENDANCE_TONE: Readonly<Record<string, 'green' | 'red' | 'amber' | 'blue'>> = Object.freeze({ present: 'green', absent: 'red', late: 'amber', exception: 'blue' });
export const ATTENDANCE_COLOR: Readonly<Record<string, string>> = Object.freeze({ present: '#16a34a', absent: '#dc2626', late: '#f59e0b', exception: '#7c3aed' });
export const ATTENDANCE_SESSIONS = ['Morning', 'Afternoon', 'Evening'] as const;
export const MAIN_CENTRE = 'Main Center';
export const CHECKIN_LABEL: Readonly<Record<string, string>> = Object.freeze({ verified: 'Verified', admitted: 'Admitted', flagged: 'Flagged', rejected: 'Rejected' });

/** Attended share (present + late) of the candidates with a current mark, one decimal; null when nobody is marked. */
export function attendedPercent(attended: number, total: number): number | null {
  return total > 0 ? Math.round((attended / total) * 1000) / 10 : null;
}
export const percentText = (value: number | null) => (value === null ? '—' : `${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`);

/** The Indian academic year a date falls in ("2025-26" runs 1 April 2025 to 31 March 2026). */
export function academicYearOf(date: Date): string {
  const ist = new Date(date.getTime() + 330 * 60_000);
  const start = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}
/** Years with marks, plus the current one, newest first. */
export function academicYearOptions(fromServer: readonly string[], now = new Date()): string[] {
  return [...new Set([academicYearOf(now), ...fromServer])].sort().reverse();
}
export const monthLabel = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' });

export interface AttendanceFilters { examId: string; academicYear: string }
export function filterQuery(f: AttendanceFilters, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({ ...(f.examId ? { examId: f.examId } : {}), ...(f.academicYear ? { academicYear: f.academicYear } : {}), ...extra });
  const query = params.toString();
  return query ? `?${query}` : '';
}

export interface MarkForm { examId: string; rollNumber: string; candidateName: string; centerName: string; sessionName: string; status: string; reason: string }
export const emptyMarkForm = (examId = ''): MarkForm => ({ examId, rollNumber: '', candidateName: '', centerName: MAIN_CENTRE, sessionName: 'Morning', status: 'present', reason: '' });
export function markIssues(f: MarkForm): string[] {
  const issues: string[] = [];
  if (!f.examId) issues.push('Choose the examination.');
  if (!/^[A-Za-z0-9/._-]{2,60}$/.test(f.rollNumber.trim())) issues.push('Roll number: 2 to 60 letters, digits, / . _ or -.');
  if (f.candidateName.trim().length < 2 || f.candidateName.trim().length > 120) issues.push('Candidate name: 2 to 120 characters.');
  if (!f.centerName) issues.push('Choose the centre.');
  if (!(ATTENDANCE_SESSIONS as readonly string[]).includes(f.sessionName)) issues.push('Choose the session.');
  if (f.reason.trim().length < 3) issues.push('Give a reason of at least 3 characters (kept permanently with the mark).');
  return issues;
}
export const markBody = (f: MarkForm) => ({ examId: f.examId, rollNumber: f.rollNumber.trim(), candidateName: f.candidateName.trim(), centerName: f.centerName, sessionName: f.sessionName, status: f.status, reason: f.reason.trim() });

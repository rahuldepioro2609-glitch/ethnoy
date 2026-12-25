// Exam Attendance Management screens. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AttendanceOverview, type Overview } from './AttendanceOverview.tsx';
import { AttendanceSection } from './AttendanceSection.tsx';
import { HistoryTab, MarkTab, RegisterTab } from './AttendanceTabs.tsx';

const centres = [{ name: 'Main Center', code: '', city: '', main: true }, { name: 'Centre A', code: 'CA', city: 'Synthetic City', main: false }];
const empty: Overview = { totals: { total: 0, present: 0, absent: 0, late: 0, exception: 0, attended: 0 }, trend: [], byCentre: [], bySession: [], byExam: [], recent: [], academicYears: [], centres, sessions: ['Morning', 'Afternoon', 'Evening'] };

test('the section has the six cards and five tabs and shows no figure before the server answers', () => {
  const html = renderToStaticMarkup(<AttendanceSection onOpenCheckins={() => undefined} />);
  for (const text of ['Refresh', 'Mark Attendance', 'Export CSV', 'Academic session', 'Examination', 'Total candidates', 'Present', 'Absent', 'Late', 'Exceptions', 'Attendance (present + late)', 'Attendance Overview', 'Attendance Register', 'Attendance History', 'Centre &amp; Session Management']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Institute Workspace ›/, 'the page heading comes from the portal');
  assert.doesNotMatch(html, /<p class="text-xl font-black text-slate-900">\d/);
});

test('overview with no marks shows empty states, not invented charts', () => {
  const html = renderToStaticMarkup(<AttendanceOverview data={empty} onViewExam={() => undefined} onExport={() => undefined} onGo={() => undefined} />);
  assert.match(html, /No attendance marked for your examinations yet/);
  assert.match(html, /No marks in this period/);
  assert.doesNotMatch(html, /<polyline/);
  const filled = renderToStaticMarkup(<AttendanceOverview data={{ ...empty, totals: { total: 4, present: 2, absent: 1, late: 1, exception: 0, attended: 3 }, trend: [{ month: '2026-10', total: 2, attended: 1 }, { month: '2026-11', total: 2, attended: 2 }] }} onViewExam={() => undefined} onExport={() => undefined} onGo={() => undefined} />);
  assert.match(filled, /<polyline/);
  assert.match(filled, /50%/);
});

test('mark form, register and history carry the agreed wording and controls', () => {
  const mark = renderToStaticMarkup(<MarkTab exams={[{ id: 'e1', exam_code: 'NUR-2027', title: 'Synthetic Nursing', lifecycle_status: 'approved' }, { id: 'e2', exam_code: 'OLD', title: 'Cancelled', lifecycle_status: 'cancelled' }]} centres={centres} defaultExamId="" onSaved={() => undefined} />);
  assert.match(mark, /Attendance for your examinations/);
  assert.match(mark, /Every mark is kept permanently with its reason; a new mark replaces the current status but not the history/);
  assert.match(mark, /Save attendance mark/);
  assert.match(mark, /NUR-2027/);
  assert.doesNotMatch(mark, /OLD – Cancelled/, 'closed examinations are not offered');
  for (const session of ['Morning', 'Afternoon', 'Evening']) assert.match(mark, new RegExp(session));
  const register = renderToStaticMarkup(<RegisterTab refreshKey={0} onOpenCheckins={() => undefined} />);
  assert.match(register, /Attendance entries recorded through your assigned center’s candidate check-in workflow/);
  assert.match(register, /Record Check-in/);
  const history = renderToStaticMarkup(<HistoryTab filters={{ examId: '', academicYear: '' }} centres={centres} refreshKey={0} />);
  assert.match(history, /Show every mark history \(not only the current status\)/);
});

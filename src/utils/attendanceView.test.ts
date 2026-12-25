// Exam Attendance Management helpers. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import { academicYearOf, academicYearOptions, attendedPercent, emptyMarkForm, filterQuery, markBody, markIssues, percentText } from './attendanceView.ts';

test('attended share, academic years and filters', () => {
  assert.equal(attendedPercent(5980 + 42, 6420), 93.8);
  assert.equal(attendedPercent(0, 0), null);
  assert.equal(percentText(null), '—');
  assert.equal(academicYearOf(new Date('2026-03-31T18:00:00Z')), '2025-26', '18:00 UTC on 31 March is 23:30 on 31 March in India');
  assert.equal(academicYearOf(new Date('2026-03-31T18:45:00Z')), '2026-27', '18:45 UTC on 31 March is 1 April in India');
  assert.equal(academicYearOf(new Date('2026-03-31T10:00:00Z')), '2025-26');
  assert.equal(academicYearOf(new Date('2026-04-01T10:00:00Z')), '2026-27');
  assert.deepEqual(academicYearOptions(['2024-25'], new Date('2026-11-29T00:00:00Z')), ['2026-27', '2024-25']);
  assert.equal(filterQuery({ examId: '', academicYear: '' }), '');
  assert.equal(filterQuery({ examId: 'e1', academicYear: '2025-26' }, { view: 'history' }), '?examId=e1&academicYear=2025-26&view=history');
});

test('mark form: exam, roll, name, centre, session and a reason are required; the body sends only the API fields', () => {
  const form = { ...emptyMarkForm('e1'), rollNumber: 'NUR-0018', candidateName: 'Synthetic Candidate', reason: 'Seen at gate' };
  assert.deepEqual(markIssues(form), []);
  assert.match(markIssues({ ...form, examId: '' }).join(), /examination/);
  assert.match(markIssues({ ...form, rollNumber: 'NUR 18' }).join(), /Roll number/);
  assert.match(markIssues({ ...form, reason: 'ok' }).join(), /reason/);
  assert.match(markIssues({ ...form, sessionName: 'Night' }).join(), /session/);
  assert.deepEqual(Object.keys(markBody(form)).sort(), ['candidateName', 'centerName', 'examId', 'reason', 'rollNumber', 'sessionName', 'status']);
});

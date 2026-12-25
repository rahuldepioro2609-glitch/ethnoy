// Question Bank stage 4: section-based paper builder helpers. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyPaper, emptySection, groupBySection, paperBody, paperFormFrom, paperIssues, paperPlanTotals, paperWarnings, sectionAvailable, type BuildQuestion } from './paperBuilderView.ts';
import type { QuestionSetSummary } from './questionBankView.ts';

const SET: QuestionSetSummary = { id: 's1', set_code: 'QS-1', name: 'Cells', description: '', status: 'active', version: 1, created_at: '', updated_at: '', usable: 12, easy: 5, medium: 4, hard: 3 };
const sets = new Map([[SET.id, SET]]);
const form = () => ({ ...emptyPaper('s1'), title: 'Synthetic paper' });

test('availability by difficulty; a new section is named after its position', () => {
  assert.equal(sectionAvailable({ difficulty: 'any' }, SET), 12);
  assert.equal(sectionAvailable({ difficulty: 'hard' }, SET), 3);
  assert.equal(sectionAvailable({ difficulty: 'easy' }, undefined), 0);
  assert.equal(emptySection(2).name, 'Section C');
});

test('plan problems mirror the server: title, duration, names, set, counts, marks in quarter steps, negative needs marks', () => {
  assert.deepEqual(paperIssues(form()), []);
  const issues = (patch: Record<string, unknown>, section: Record<string, unknown> = {}) => paperIssues({ ...form(), ...patch, sections: [{ ...form().sections[0], ...section }] });
  assert.match(issues({ title: 'ab' }).join(), /title/);
  assert.match(issues({ durationMinutes: '5' }).join(), /Duration/);
  assert.match(issues({}, { setId: '' }).join(), /choose a question set/);
  assert.match(issues({}, { count: '0' }).join(), /how many/);
  assert.match(issues({}, { marksEach: '1.1' }).join(), /steps of 0.25/);
  assert.match(issues({}, { negativeEach: '1' }).join(), /negative marks need marks/);
  assert.match(issues({}, { marksEach: '1', negativeEach: '2' }).join(), /cannot be more/);
  assert.deepEqual(issues({}, { mode: 'all', count: '' }), [], 'a section that takes all has no count');
  const twoSame = { ...form(), sections: [form().sections[0], { ...form().sections[0], name: ' section a ' }] };
  assert.match(paperIssues(twoSame).join(), /own name/);
});

test('warnings and totals: asking for more than the set holds; marks known only when every section fixes them', () => {
  const f = { ...form(), sections: [{ ...emptySection(0, 's1'), count: '4', difficulty: 'hard' as const, marksEach: '2' }, { ...emptySection(1, 's1'), mode: 'all' as const, count: '', difficulty: 'easy' as const, marksEach: '1' }] };
  assert.deepEqual(paperWarnings(f, sets), ['Section A asks for 4 questions but “Cells” has 3 hard approved now.']);
  assert.deepEqual(paperPlanTotals(f, sets), { questions: 9, marks: 13 });
  assert.deepEqual(paperPlanTotals({ ...f, sections: [{ ...f.sections[0], marksEach: '' }] }, sets), { questions: 4, marks: null });
});

test('request body and reload round-trip: count only for random, negative only with marks', () => {
  const f = { ...form(), examId: '', sections: [{ ...emptySection(0, 's1'), count: '5', marksEach: '2', negativeEach: '0.5' }, { ...emptySection(1, 's1'), mode: 'all' as const, count: '9', negativeEach: '1' }] };
  const body = paperBody(f);
  assert.equal(body.examId, null);
  assert.deepEqual(body.sections, [
    { name: 'Section A', setId: 's1', mode: 'random', difficulty: 'any', count: 5, marksEach: 2, negativeEach: 0.5 },
    { name: 'Section B', setId: 's1', mode: 'all', difficulty: 'any' },
  ]);
  const back = paperFormFrom({ title: body.title, exam_id: null, duration_minutes: 60, instructions: '', sections_json: body.sections });
  assert.deepEqual(paperBody(back), body);
});

test('a build groups by section in paper order with section marks', () => {
  const q = (number: number, section: string, marks: number): BuildQuestion => ({ number, section, questionId: `q${number}`, type: 'mcq', difficulty: 'easy', topic: '', text: 'x', options: {}, marks, negativeMarks: 0 });
  assert.deepEqual(groupBySection([q(1, 'A', 2), q(2, 'A', 1.5), q(3, 'B', 4)]).map((group) => [group.name, group.questions.length, group.marks]), [['A', 2, 3.5], ['B', 1, 4]]);
});

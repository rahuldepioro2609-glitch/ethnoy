import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createLearnerTaskSchema,
  updateLearnerTaskSchema,
} from './learnerTasksService.js';

test('createLearnerTaskSchema accepts valid task payload', () => {
  const parsed = createLearnerTaskSchema.parse({
    title: '  Solve 3 array coding problems  ',
    targetTab: 'coding',
    dueDate: '2026-12-30',
  });
  assert.equal(parsed.title, 'Solve 3 array coding problems');
  assert.equal(parsed.targetTab, 'coding');
  assert.equal(parsed.dueDate, '2026-12-30');
});

test('createLearnerTaskSchema rejects short title and invalid dueDate', () => {
  assert.equal(createLearnerTaskSchema.safeParse({ title: 'a' }).success, false);
  assert.equal(
    createLearnerTaskSchema.safeParse({ title: 'Valid task', dueDate: '30-12-2026' }).success,
    false,
  );
});

test('createLearnerTaskSchema rejects unknown properties (strict)', () => {
  assert.equal(
    createLearnerTaskSchema.safeParse({ title: 'Valid task', userId: 'spoof' }).success,
    false,
  );
});

test('updateLearnerTaskSchema requires at least one field', () => {
  assert.equal(updateLearnerTaskSchema.safeParse({}).success, false);
  assert.equal(updateLearnerTaskSchema.safeParse({ completed: true }).success, true);
  assert.equal(updateLearnerTaskSchema.safeParse({ dueDate: null }).success, true);
});

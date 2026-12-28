import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeEnrollmentProgress } from './learningService.js';

describe('BalaTalent learning progress calculation', () => {
  it('returns 0% and incomplete when there are no required modules', () => {
    const result = computeEnrollmentProgress([], new Set(['m-1']));
    assert.deepEqual(result, { progressPct: 0, completed: false });
  });

  it('computes rounded completion percentage across required modules only', () => {
    const result = computeEnrollmentProgress(
      ['m-1', 'm-2', 'm-3'],
      new Set(['m-1', 'optional-extra']),
    );
    assert.deepEqual(result, { progressPct: 33, completed: false });
  });

  it('marks enrollment completed at 100% when all required modules are completed', () => {
    const result = computeEnrollmentProgress(
      ['m-1', 'm-2'],
      new Set(['m-1', 'm-2', 'm-optional']),
    );
    assert.deepEqual(result, { progressPct: 100, completed: true });
  });
});

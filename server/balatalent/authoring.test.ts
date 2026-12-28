import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canPublishLearningPath } from './authoringService.js';

describe('BalaTalent learning path publication gate', () => {
  it('blocks publishing a path with zero active modules', () => {
    const result = canPublishLearningPath('published', 0);
    assert.equal(result.allowed, false);
    assert.ok(result.reason);
  });

  it('allows publishing a path with at least one active module', () => {
    const result = canPublishLearningPath('published', 1);
    assert.deepEqual(result, { allowed: true });
  });

  it('allows moving an empty path to draft or archived', () => {
    assert.deepEqual(canPublishLearningPath('draft', 0), { allowed: true });
    assert.deepEqual(canPublishLearningPath('archived', 0), { allowed: true });
  });
});

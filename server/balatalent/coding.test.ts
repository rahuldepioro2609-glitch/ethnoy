import assert from 'node:assert/strict';
import test from 'node:test';
import { canPublishCodingChallenge, isLanguageAllowedForChallenge } from './codingService.js';

test('blocks publishing a coding challenge with zero active test cases', () => {
  const result = canPublishCodingChallenge(0, 'published');
  assert.equal(result.allowed, false);
  assert.ok(result.reason?.includes('at least one active test case'));
});

test('allows publishing a coding challenge with at least one active test case', () => {
  assert.deepEqual(canPublishCodingChallenge(2, 'published'), { allowed: true });
});

test('allows moving an empty coding challenge to draft or archived', () => {
  assert.deepEqual(canPublishCodingChallenge(0, 'draft'), { allowed: true });
  assert.deepEqual(canPublishCodingChallenge(0, 'archived'), { allowed: true });
});

test('enforces allowed languages per coding challenge', () => {
  assert.equal(isLanguageAllowedForChallenge('python', ['python', 'javascript']), true);
  assert.equal(isLanguageAllowedForChallenge('cpp', ['python', 'javascript']), false);
});

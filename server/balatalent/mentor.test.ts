import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AiUnavailableError,
  buildYouthSafeSystemInstruction,
  generateMentorReply,
  getMentorProviderStatus,
} from './aiClient.js';
import { createMentorSessionSchema, sendMentorMessageSchema } from './types.js';

test('getMentorProviderStatus reports unconfigured when GEMINI_API_KEY is missing', () => {
  const status = getMentorProviderStatus({ NODE_ENV: 'test' });
  assert.equal(status.configured, false);
  assert.equal(status.provider, 'gemini');
  assert.equal(status.viaEgressProxy, false);
});

test('getMentorProviderStatus reports configured with valid key and egress proxy', () => {
  const status = getMentorProviderStatus({
    NODE_ENV: 'test',
    GEMINI_API_KEY: 'test-key-not-secret',
    EGRESS_PROXY_ADDRESS: 'egress-proxy:8443',
  });
  assert.equal(status.configured, true);
  assert.equal(status.viaEgressProxy, true);
});

test('generateMentorReply enforces ADR-004 strict no-fake-AI contract when GEMINI_API_KEY is missing', async () => {
  await assert.rejects(
    () =>
      generateMentorReply(
        {
          systemInstruction: 'Test system prompt',
          history: [],
          userMessage: 'How should I study recursion?',
        },
        { NODE_ENV: 'test' },
      ),
    (err: unknown) => {
      assert.ok(err instanceof AiUnavailableError);
      assert.equal(err.status, 503);
      assert.equal(err.code, 'AI_UNAVAILABLE');
      assert.equal(err.reason, 'missing_api_key');
      assert.equal(err.retryable, false);
      return true;
    },
  );
});

test('buildYouthSafeSystemInstruction enforces minor non-recruitment guardrail for minor_under_18 and unknown', () => {
  const minorPrompt = buildYouthSafeSystemInstruction('minor_under_18', 'career_mentor');
  assert.match(minorPrompt, /YOUTH-SAFETY POLICY/i);
  assert.match(minorPrompt, /Do NOT suggest employer outreach/i);

  const unknownPrompt = buildYouthSafeSystemInstruction('unknown', 'study_coach');
  assert.match(unknownPrompt, /YOUTH-SAFETY POLICY/i);

  const adultPrompt = buildYouthSafeSystemInstruction('adult_18_plus', 'career_mentor');
  assert.match(adultPrompt, /verified adult/i);
});

test('mentor Zod schemas validate session creation and message payloads', () => {
  assert.equal(
    createMentorSessionSchema.safeParse({ mode: 'study_coach', title: 'DSA Week 1 Plan' }).success,
    true,
  );
  assert.equal(
    createMentorSessionSchema.safeParse({ mode: 'invalid_mode', title: 'Test' }).success,
    false,
  );
  assert.equal(sendMentorMessageSchema.safeParse({ content: 'Explain binary search.' }).success, true);
  assert.equal(sendMentorMessageSchema.safeParse({ content: '   ' }).success, false);
});

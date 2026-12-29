// BalaTalent.ai Phase 012: Dedicated Gemini AI Client (ADR-004 Strict No-Fake-AI Contract).
//
// Rules:
// - Calls only the allowlisted host `generativelanguage.googleapis.com` via Eltnoy's
//   `egressTransport.ts` when an egress proxy is configured (or direct HTTPS otherwise).
// - Sends `GEMINI_API_KEY` via request header (`x-goog-api-key`), never in the URL query string.
// - NEVER returns canned, hardcoded, or synthetic fallback text disguised as AI output.
//   When `GEMINI_API_KEY` is missing or upstream fails, throws `AiUnavailableError` (HTTP 503).

import { parseEgressAddress, postThroughEgressWithResponse } from '../egressTransport.js';
import type { AgeBand, BalaTalentMentorProviderStatus, MentorMode } from './types.js';

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_HOST = 'generativelanguage.googleapis.com';
const DEFAULT_TIMEOUT_MS = 25_000;

export type AiUnavailableReason =
  | 'missing_api_key'
  | 'egress_misconfigured'
  | 'upstream_error'
  | 'empty_response'
  | 'timeout';

export class AiUnavailableError extends Error {
  readonly status = 503;
  readonly code = 'AI_UNAVAILABLE' as const;
  readonly reason: AiUnavailableReason;
  readonly retryable: boolean;

  constructor(message: string, reason: AiUnavailableReason, retryable: boolean) {
    super(message);
    this.name = 'AiUnavailableError';
    this.reason = reason;
    this.retryable = retryable;
  }
}

export interface MentorHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface MentorReplyResult {
  text: string;
  provider: 'gemini';
  model: string;
  promptTokens: number | null;
  outputTokens: number | null;
}

function resolveModel(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.BALATALENT_GEMINI_MODEL?.trim();
  if (configured && /^[a-z0-9][a-z0-9._-]{1,63}$/i.test(configured)) {
    return configured;
  }
  return DEFAULT_GEMINI_MODEL;
}

function resolveRawEgressAddress(env: NodeJS.ProcessEnv = process.env): string {
  return (
    env.BALATALENT_EGRESS_PROXY
    || env.EGRESS_PROXY_ADDRESS
    || env.RESEND_EGRESS_ADDRESS
    || env.RESEND_EGRESS_PROXY
    || ''
  ).trim();
}

export function getMentorProviderStatus(env: NodeJS.ProcessEnv = process.env): BalaTalentMentorProviderStatus {
  const hasKey = Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 0);
  const rawEgress = resolveRawEgressAddress(env);
  const parsedEgress = rawEgress ? parseEgressAddress(rawEgress) : null;
  return {
    configured: hasKey && (!rawEgress || parsedEgress !== null),
    provider: 'gemini',
    model: resolveModel(env),
    viaEgressProxy: parsedEgress !== null,
  };
}

/**
 * Builds the youth-safety and academic-integrity system instruction for the mentor.
 * Learning and coding guidance are always unlocked; minors and unverified-age learners
 * are strictly shielded from recruitment, public-portfolio, or employer-outreach advice.
 */
export function buildYouthSafeSystemInstruction(ageBand: AgeBand, mode: MentorMode): string {
  const modeGuidance: Record<MentorMode, string> = {
    study_coach: 'Focus on structured study plans, concept explanations, active recall, and milestone tracking.',
    career_mentor: 'Focus on skill roadmaps, foundational projects, and long-term learning progression.',
    coding_hint: 'Provide incremental hints, debugging strategies, and complexity explanations without handing over complete copy-paste solutions for graded problems.',
    exam_prep: 'Help the learner practice concepts, review mistakes, and manage exam time ethically without solving live assessments.',
  };

  const youthRule = ageBand === 'adult_18_plus'
    ? 'The learner is a verified adult (18+). You may discuss internships, portfolios, and interview preparation alongside learning goals.'
    : 'YOUTH-SAFETY POLICY (STRICT): The learner is under 18 or age-unverified. Keep all guidance strictly educational (learning paths, coding fundamentals, and study habits). Do NOT suggest employer outreach, job applications, public profile publishing, or sharing personal contact information.';

  return [
    'You are the BalaTalent.ai Learning & Career Mentor.',
    modeGuidance[mode],
    youthRule,
    'Be concise, factual, encouraging, and never fabricate credentials, scores, or job openings.',
  ].join(' ');
}

export async function generateMentorReply(
  input: {
    systemInstruction: string;
    history: readonly MentorHistoryTurn[];
    userMessage: string;
    timeoutMs?: number;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<MentorReplyResult> {
  const apiKey = env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) {
    throw new AiUnavailableError(
      'BalaTalent AI Mentor is currently unavailable because GEMINI_API_KEY is not configured.',
      'missing_api_key',
      false,
    );
  }

  const rawEgress = resolveRawEgressAddress(env);
  const egress = rawEgress ? parseEgressAddress(rawEgress) : null;
  if (rawEgress && !egress) {
    throw new AiUnavailableError(
      'BalaTalent AI Mentor egress proxy configuration is invalid.',
      'egress_misconfigured',
      false,
    );
  }

  const model = resolveModel(env);
  const url = new URL(`https://${GEMINI_HOST}/v1beta/models/${encodeURIComponent(model)}:generateContent`);

  const contents = [
    ...input.history.slice(-12).map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    })),
    {
      role: 'user',
      parts: [{ text: input.userMessage }],
    },
  ];

  const payload = JSON.stringify({
    systemInstruction: {
      parts: [{ text: input.systemInstruction }],
    },
    contents,
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 1024,
    },
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-goog-api-key': apiKey,
  };

  const controller = new AbortController();
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let statusCode = 0;
  let responseBody = '';
  try {
    if (egress) {
      const res = await postThroughEgressWithResponse(egress, url, headers, payload, controller.signal);
      statusCode = res.status;
      responseBody = res.body;
    } else {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: payload,
        signal: controller.signal,
      });
      statusCode = res.status;
      responseBody = await res.text();
    }
  } catch (error) {
    const isAbort = error instanceof Error && (error.name === 'AbortError' || error.message === 'aborted');
    throw new AiUnavailableError(
      isAbort
        ? 'BalaTalent AI Mentor timed out waiting for the upstream AI service.'
        : 'BalaTalent AI Mentor could not reach the upstream AI service.',
      isAbort ? 'timeout' : 'upstream_error',
      true,
    );
  } finally {
    clearTimeout(timer);
  }

  if (statusCode < 200 || statusCode >= 300) {
    throw new AiUnavailableError(
      `BalaTalent AI Mentor received an upstream error (HTTP ${statusCode}).`,
      'upstream_error',
      statusCode === 429 || statusCode >= 500,
    );
  }

  let parsed: {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  };
  try {
    parsed = JSON.parse(responseBody) as typeof parsed;
  } catch {
    throw new AiUnavailableError(
      'BalaTalent AI Mentor received a malformed upstream response.',
      'upstream_error',
      true,
    );
  }

  const text = (parsed.candidates?.[0]?.content?.parts ?? [])
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('')
    .trim();

  if (!text) {
    throw new AiUnavailableError(
      'BalaTalent AI Mentor received an empty response from the upstream AI service.',
      'empty_response',
      true,
    );
  }

  return {
    text: text.slice(0, 8000),
    provider: 'gemini',
    model,
    promptTokens: typeof parsed.usageMetadata?.promptTokenCount === 'number'
      ? parsed.usageMetadata.promptTokenCount
      : null,
    outputTokens: typeof parsed.usageMetadata?.candidatesTokenCount === 'number'
      ? parsed.usageMetadata.candidatesTokenCount
      : null,
  };
}

export interface StructuredJsonResult {
  jsonText: string;
  provider: 'gemini';
  model: string;
  promptTokens: number | null;
  outputTokens: number | null;
}

/**
 * Calls Gemini with JSON output mode (`application/json`) for structured extraction
 * and career intelligence tasks. Enforces strict ADR-004 (503 when unconfigured or failing).
 */
export async function generateStructuredJson(
  input: {
    systemInstruction: string;
    userPrompt: string;
    maxOutputTokens?: number;
    timeoutMs?: number;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<StructuredJsonResult> {
  const apiKey = env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) {
    throw new AiUnavailableError(
      'BalaTalent AI service is currently unavailable because GEMINI_API_KEY is not configured.',
      'missing_api_key',
      false,
    );
  }

  const rawEgress = resolveRawEgressAddress(env);
  const egress = rawEgress ? parseEgressAddress(rawEgress) : null;
  if (rawEgress && !egress) {
    throw new AiUnavailableError(
      'BalaTalent AI egress proxy configuration is invalid.',
      'egress_misconfigured',
      false,
    );
  }

  const model = resolveModel(env);
  const url = new URL(`https://${GEMINI_HOST}/v1beta/models/${encodeURIComponent(model)}:generateContent`);

  const payload = JSON.stringify({
    systemInstruction: {
      parts: [{ text: input.systemInstruction }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: input.userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: input.maxOutputTokens ?? 2048,
      responseMimeType: 'application/json',
    },
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-goog-api-key': apiKey,
  };

  const controller = new AbortController();
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let statusCode = 0;
  let responseBody = '';
  try {
    if (egress) {
      const res = await postThroughEgressWithResponse(egress, url, headers, payload, controller.signal);
      statusCode = res.status;
      responseBody = res.body;
    } else {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: payload,
        signal: controller.signal,
      });
      statusCode = res.status;
      responseBody = await res.text();
    }
  } catch (error) {
    const isAbort = error instanceof Error && (error.name === 'AbortError' || error.message === 'aborted');
    throw new AiUnavailableError(
      isAbort
        ? 'BalaTalent AI timed out waiting for the upstream AI service.'
        : 'BalaTalent AI could not reach the upstream AI service.',
      isAbort ? 'timeout' : 'upstream_error',
      true,
    );
  } finally {
    clearTimeout(timer);
  }

  if (statusCode < 200 || statusCode >= 300) {
    throw new AiUnavailableError(
      `BalaTalent AI received an upstream error (HTTP ${statusCode}).`,
      'upstream_error',
      statusCode === 429 || statusCode >= 500,
    );
  }

  let parsed: {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  };
  try {
    parsed = JSON.parse(responseBody) as typeof parsed;
  } catch {
    throw new AiUnavailableError(
      'BalaTalent AI received a malformed upstream response.',
      'upstream_error',
      true,
    );
  }

  const jsonText = (parsed.candidates?.[0]?.content?.parts ?? [])
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('')
    .trim();

  if (!jsonText) {
    throw new AiUnavailableError(
      'BalaTalent AI received an empty JSON response from the upstream AI service.',
      'empty_response',
      true,
    );
  }

  return {
    jsonText,
    provider: 'gemini',
    model,
    promptTokens: typeof parsed.usageMetadata?.promptTokenCount === 'number'
      ? parsed.usageMetadata.promptTokenCount
      : null,
    outputTokens: typeof parsed.usageMetadata?.candidatesTokenCount === 'number'
      ? parsed.usageMetadata.candidatesTokenCount
      : null,
  };
}

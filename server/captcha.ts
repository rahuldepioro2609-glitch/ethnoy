// Server-side CAPTCHA verification supporting Cloudflare Turnstile (preferred) and Google reCAPTCHA v2.
// Never exposes secret keys to the client, never logs secrets or raw tokens, and prevents token reuse.
import { createHash } from 'node:crypto';
import { parseEgressAddress, postThroughEgressWithResponse } from './egressTransport.js';

export type CaptchaProvider = 'turnstile' | 'recaptcha';

export interface PublicCaptchaConfig {
  enabled: boolean;
  provider: CaptchaProvider | null;
  siteKey: string | null;
}

export interface CaptchaVerificationResult {
  ok: boolean;
  status: number;
  code:
    | 'OK'
    | 'CAPTCHA_NOT_CONFIGURED'
    | 'CAPTCHA_REQUIRED'
    | 'CAPTCHA_REUSED'
    | 'CAPTCHA_INVALID'
    | 'CAPTCHA_EXPIRED'
    | 'CAPTCHA_UNAVAILABLE';
  error?: string;
}

export type CaptchaVerifier = (params: {
  token: string;
  remoteIp?: string;
}) => Promise<CaptchaVerificationResult>;

interface CaptchaEnv {
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  RECAPTCHA_SITE_KEY?: string;
  RECAPTCHA_SECRET_KEY?: string;
  RESEND_EGRESS_ADDRESS?: string;
  [key: string]: string | undefined;
}

const TOKEN_REPLAY_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_REPLAY_CACHE_SIZE = 10_000;

// Stores SHA-256 hashes of consumed CAPTCHA tokens with expiry timestamps to block replay attacks.
const consumedTokens = new Map<string, number>();

function pruneConsumedTokens(now: number): void {
  if (consumedTokens.size === 0) return;
  for (const [hash, expiresAt] of consumedTokens.entries()) {
    if (expiresAt <= now) consumedTokens.delete(hash);
  }
  if (consumedTokens.size > MAX_REPLAY_CACHE_SIZE) {
    const excess = consumedTokens.size - MAX_REPLAY_CACHE_SIZE;
    let removed = 0;
    for (const key of consumedTokens.keys()) {
      consumedTokens.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

export function clearConsumedCaptchaTokensForTests(): void {
  consumedTokens.clear();
}

export function resolveCaptchaSettings(env: CaptchaEnv = process.env): {
  provider: CaptchaProvider | null;
  siteKey: string | null;
  secretKey: string | null;
} {
  const turnstileSite = (env.TURNSTILE_SITE_KEY ?? '').trim();
  const turnstileSecret = (env.TURNSTILE_SECRET_KEY ?? '').trim();
  if (turnstileSite && turnstileSecret) {
    return { provider: 'turnstile', siteKey: turnstileSite, secretKey: turnstileSecret };
  }

  const recaptchaSite = (env.RECAPTCHA_SITE_KEY ?? '').trim();
  const recaptchaSecret = (env.RECAPTCHA_SECRET_KEY ?? '').trim();
  if (recaptchaSite && recaptchaSecret) {
    return { provider: 'recaptcha', siteKey: recaptchaSite, secretKey: recaptchaSecret };
  }

  return { provider: null, siteKey: null, secretKey: null };
}

export function getPublicCaptchaConfig(env: CaptchaEnv = process.env): PublicCaptchaConfig {
  const settings = resolveCaptchaSettings(env);
  if (!settings.provider || !settings.siteKey) {
    return { enabled: false, provider: null, siteKey: null };
  }
  return {
    enabled: true,
    provider: settings.provider,
    siteKey: settings.siteKey,
  };
}

export async function verifyCaptchaToken(options: {
  token: string;
  remoteIp?: string;
  env?: CaptchaEnv;
  fetchImpl?: typeof fetch;
}): Promise<CaptchaVerificationResult> {
  const settings = resolveCaptchaSettings(options.env ?? process.env);
  if (!settings.provider || !settings.secretKey) {
    return {
      ok: false,
      status: 503,
      code: 'CAPTCHA_NOT_CONFIGURED',
      error: 'CAPTCHA verification is not configured on the server. Please contact the administrator.',
    };
  }

  const trimmedToken = typeof options.token === 'string' ? options.token.trim() : '';
  if (!trimmedToken || trimmedToken.length < 10 || trimmedToken.length > 4096) {
    return {
      ok: false,
      status: 400,
      code: 'CAPTCHA_REQUIRED',
      error: 'Please complete the CAPTCHA verification before registering.',
    };
  }

  const now = Date.now();
  pruneConsumedTokens(now);
  const tokenHash = createHash('sha256').update(`${settings.provider}:${trimmedToken}`).digest('hex');
  if (consumedTokens.has(tokenHash)) {
    return {
      ok: false,
      status: 400,
      code: 'CAPTCHA_REUSED',
      error: 'This CAPTCHA verification has already been used. Please complete CAPTCHA again.',
    };
  }

  const verifyUrl =
    settings.provider === 'turnstile'
      ? 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
      : 'https://www.google.com/recaptcha/api/siteverify';

  const formBody = new URLSearchParams({
    secret: settings.secretKey,
    response: trimmedToken,
  });
  if (options.remoteIp && options.remoteIp.trim()) {
    formBody.set('remoteip', options.remoteIp.trim());
  }

  const activeEnv = options.env ?? process.env;
  const egress = !options.fetchImpl ? parseEgressAddress(activeEnv.RESEND_EGRESS_ADDRESS ?? '') : null;
  const fetchFn = options.fetchImpl ?? fetch;
  let payload: { success?: boolean; 'error-codes'?: string[] } | null = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      if (egress) {
        const res = await postThroughEgressWithResponse(
          egress,
          new URL(verifyUrl),
          { 'Content-Type': 'application/x-www-form-urlencoded' },
          formBody.toString(),
          controller.signal,
        );
        if (res.status < 200 || res.status > 299) {
          return {
            ok: false,
            status: 503,
            code: 'CAPTCHA_UNAVAILABLE',
            error: 'CAPTCHA verification service is temporarily unavailable. Please try again.',
          };
        }
        payload = JSON.parse(res.body) as { success?: boolean; 'error-codes'?: string[] };
      } else {
        const res = await fetchFn(verifyUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: formBody.toString(),
          signal: controller.signal,
        });
        if (!res.ok) {
          return {
            ok: false,
            status: 503,
            code: 'CAPTCHA_UNAVAILABLE',
            error: 'CAPTCHA verification service is temporarily unavailable. Please try again.',
          };
        }
        payload = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'CAPTCHA_UNAVAILABLE',
      error: 'Could not reach the CAPTCHA verification service. Please try again.',
    };
  }

  if (!payload || payload.success !== true) {
    const codes = Array.isArray(payload?.['error-codes']) ? payload['error-codes'] : [];
    const expired = codes.some((c) => c === 'timeout-or-duplicate');
    return {
      ok: false,
      status: 400,
      code: expired ? 'CAPTCHA_EXPIRED' : 'CAPTCHA_INVALID',
      error: expired
        ? 'CAPTCHA verification expired or was already used. Please verify again.'
        : 'CAPTCHA verification failed. Please complete the CAPTCHA again.',
    };
  }

  consumedTokens.set(tokenHash, now + TOKEN_REPLAY_TTL_MS);
  return { ok: true, status: 200, code: 'OK' };
}

// Real CAPTCHA verification widget supporting Cloudflare Turnstile (preferred) and Google reCAPTCHA v2.
// Public site key is fetched at runtime from GET /api/public/captcha-config — secret keys never reach the browser.
import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';

interface CaptchaConfigResponse {
  enabled: boolean;
  provider: 'turnstile' | 'recaptcha' | null;
  siteKey: string | null;
}

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: 'light' | 'dark' | 'auto';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove?: (widgetId?: string) => void;
}

interface RecaptchaApi {
  ready: (cb: () => void) => void;
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: 'light' | 'dark';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    },
  ) => number;
  reset: (widgetId?: number) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    grecaptcha?: RecaptchaApi;
  }
}

function loadScriptOnce(id: string, src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load CAPTCHA script.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = id;
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => reject(new Error('Failed to load CAPTCHA script.'));
    document.head.appendChild(script);
  });
}

export interface CaptchaWidgetProps {
  resetKey: number;
  verified: boolean;
  error?: string;
  onVerify: (token: string) => void;
  onExpire: () => void;
  onAvailabilityChange?: (available: boolean) => void;
}

export const CaptchaWidget: React.FC<CaptchaWidgetProps> = ({
  resetKey,
  verified,
  error,
  onVerify,
  onExpire,
  onAvailabilityChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const recaptchaWidgetIdRef = useRef<number | null>(null);
  const onVerifyRef = useRef(onVerify);
  const onExpireRef = useRef(onExpire);
  const onAvailabilityRef = useRef(onAvailabilityChange);

  useEffect(() => {
    onVerifyRef.current = onVerify;
    onExpireRef.current = onExpire;
    onAvailabilityRef.current = onAvailabilityChange;
  }, [onVerify, onExpire, onAvailabilityChange]);

  const [config, setConfig] = useState<CaptchaConfigResponse | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'unconfigured' | 'error'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadState('loading');
    setLoadError(null);

    fetch('/api/public/captcha-config', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load CAPTCHA configuration.');
        return (await res.json()) as CaptchaConfigResponse;
      })
      .then((data) => {
        if (cancelled) return;
        setConfig(data);
        if (!data.enabled || !data.provider || !data.siteKey) {
          setLoadState('unconfigured');
          onAvailabilityRef.current?.(false);
        } else {
          onAvailabilityRef.current?.(true);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setLoadState('error');
        setLoadError('Could not load security verification. Please refresh the page and try again.');
        onAvailabilityRef.current?.(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!config?.enabled || !config.provider || !config.siteKey || !containerRef.current) return;
    let cancelled = false;
    const container = containerRef.current;

    const mountWidget = async () => {
      try {
        if (config.provider === 'turnstile') {
          await loadScriptOnce(
            'eltnoy-turnstile-script',
            'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
          );
          if (cancelled || !window.turnstile || !container) return;
          container.innerHTML = '';
          turnstileWidgetIdRef.current = window.turnstile.render(container, {
            sitekey: config.siteKey!,
            theme: 'light',
            callback: (token: string) => onVerifyRef.current(token),
            'expired-callback': () => onExpireRef.current(),
            'error-callback': () => onExpireRef.current(),
          });
          setLoadState('ready');
        } else if (config.provider === 'recaptcha') {
          await loadScriptOnce(
            'eltnoy-recaptcha-script',
            'https://www.google.com/recaptcha/api.js?render=explicit',
          );
          if (cancelled || !window.grecaptcha || !container) return;
          window.grecaptcha.ready(() => {
            if (cancelled || !window.grecaptcha || !container) return;
            container.innerHTML = '';
            recaptchaWidgetIdRef.current = window.grecaptcha.render(container, {
              sitekey: config.siteKey!,
              theme: 'light',
              callback: (token: string) => onVerifyRef.current(token),
              'expired-callback': () => onExpireRef.current(),
              'error-callback': () => onExpireRef.current(),
            });
            setLoadState('ready');
          });
        }
      } catch {
        if (cancelled) return;
        setLoadState('error');
        setLoadError('Security CAPTCHA script could not be loaded. Check your internet connection or ad blocker.');
        onAvailabilityRef.current?.(false);
      }
    };

    void mountWidget();

    return () => {
      cancelled = true;
      if (turnstileWidgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore cleanup errors
        }
        turnstileWidgetIdRef.current = null;
      }
      recaptchaWidgetIdRef.current = null;
    };
  }, [config]);

  // Reset the active CAPTCHA challenge whenever parent increments resetKey (e.g. after failed submit or Reset button).
  useEffect(() => {
    if (resetKey === 0) return;
    if (config?.provider === 'turnstile' && turnstileWidgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(turnstileWidgetIdRef.current);
      } catch {
        // ignore reset errors
      }
    } else if (config?.provider === 'recaptcha' && recaptchaWidgetIdRef.current !== null && window.grecaptcha) {
      try {
        window.grecaptcha.reset(recaptchaWidgetIdRef.current);
      } catch {
        // ignore reset errors
      }
    }
  }, [resetKey, config?.provider]);

  const handleManualReset = () => {
    onExpire();
    if (config?.provider === 'turnstile' && turnstileWidgetIdRef.current && window.turnstile) {
      window.turnstile.reset(turnstileWidgetIdRef.current);
    } else if (config?.provider === 'recaptcha' && recaptchaWidgetIdRef.current !== null && window.grecaptcha) {
      window.grecaptcha.reset(recaptchaWidgetIdRef.current);
    }
  };

  return (
    <div
      id="otr-field-captchaToken"
      tabIndex={-1}
      className={`rounded-xl border-2 p-4 transition ${
        error
          ? 'border-rose-500 bg-rose-50/70'
          : verified
            ? 'border-emerald-400 bg-emerald-50/70'
            : 'border-emerald-200 bg-emerald-50/40'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {verified ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          ) : (
            <ShieldCheck className={`h-5 w-5 ${error ? 'text-rose-600' : 'text-[#15803D]'}`} />
          )}
          <div>
            <p className="text-xs font-extrabold text-slate-900">
              Security CAPTCHA Verification <span className="text-rose-600">*</span>
            </p>
            <p className="text-[11px] font-medium text-slate-600">
              {verified
                ? 'Verification complete. You can now submit your registration.'
                : 'Complete the security check below to prevent automated registrations.'}
            </p>
          </div>
        </div>
        {loadState === 'ready' && (
          <button
            type="button"
            onClick={handleManualReset}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#4C1D95] transition hover:bg-purple-50"
          >
            <RefreshCw className="h-3 w-3" /> Refresh CAPTCHA
          </button>
        )}
      </div>

      <div className="mt-3">
        {loadState === 'loading' && (
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-3 text-xs font-semibold text-slate-500">
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#5B21B6]" />
            Loading security verification…
          </div>
        )}

        {loadState === 'unconfigured' && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              CAPTCHA security verification is not configured on the server yet. Registration is temporarily disabled until the administrator sets Cloudflare Turnstile or Google reCAPTCHA keys.
            </span>
          </div>
        )}

        {loadState === 'error' && loadError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{loadError}</span>
          </div>
        )}

        <div ref={containerRef} className={loadState === 'ready' ? 'min-h-[65px]' : 'hidden'} />
      </div>

      {error && (
        <p role="alert" className="mt-2 flex items-center gap-1 text-[11px] font-bold text-rose-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
};

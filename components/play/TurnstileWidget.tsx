'use client';

import { useCallback, useEffect, useRef } from 'react';
import { TURNSTILE_SITE_KEY } from '@/lib/guest';

interface TurnstileApi {
  render: (
    el: HTMLElement,
    opts: Record<string, unknown>,
  ) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<void> | null = null;
function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src =
        'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('turnstile load failed'));
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

export type CaptchaStatus = 'checking' | 'verified' | 'failed';

/**
 * Managed Turnstile, interaction-only: invisible for most humans, a
 * checkbox appears only when Cloudflare wants a closer look. The token
 * is verified server-side by the rooms Worker at guest join.
 *
 * The widget itself stays hidden (Mickey, 2026-12-24); the guest screen
 * shows a plain status line driven by onStatus so people on old phones
 * can tell the hidden check is running / done / failed instead of
 * staring at a dead join button.
 */
export function TurnstileWidget({
  onToken,
  onStatus,
  resetKey,
}: {
  onToken: (token: string | null) => void;
  onStatus?: (status: CaptchaStatus) => void;
  resetKey: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const onStatusRef = useRef(onStatus);
  const timeoutRef = useRef<number | null>(null);
  useEffect(() => {
    onTokenRef.current = onToken;
    onStatusRef.current = onStatus;
  }, [onToken, onStatus]);

  // Slow/old phones: if Cloudflare never answers, surface failure (with
  // the reload action on screen) instead of spinning forever.
  const armTimeout = useCallback(() => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = window.setTimeout(() => {
      onTokenRef.current(null);
      onStatusRef.current?.('failed');
    }, 30000);
  }, []);
  const clearTimer = useCallback(() => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  }, []);

  useEffect(() => {
    let cancelled = false;
    onStatusRef.current?.('checking');
    armTimeout();
    void loadTurnstileScript()
      .then(() => {
        if (cancelled || !hostRef.current || !window.turnstile) return;
        widgetRef.current = window.turnstile.render(hostRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          appearance: 'interaction-only',
          callback: (token: string) => {
            clearTimer();
            onTokenRef.current(token);
            onStatusRef.current?.('verified');
          },
          'expired-callback': () => {
            // Token aged out while typing: quietly re-run the check.
            onTokenRef.current(null);
            onStatusRef.current?.('checking');
            armTimeout();
            if (widgetRef.current && window.turnstile) {
              try {
                window.turnstile.reset(widgetRef.current);
              } catch {
                // ignore
              }
            }
          },
          'error-callback': () => {
            clearTimer();
            onTokenRef.current(null);
            onStatusRef.current?.('failed');
          },
        });
      })
      .catch(() => {
        clearTimer();
        onTokenRef.current(null);
        onStatusRef.current?.('failed');
      });
    return () => {
      cancelled = true;
      clearTimer();
      if (widgetRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetRef.current);
        } catch {
          // already gone
        }
      }
      widgetRef.current = null;
    };
  }, [armTimeout, clearTimer]);

  useEffect(() => {
    if (resetKey > 0 && widgetRef.current && window.turnstile) {
      onTokenRef.current(null);
      onStatusRef.current?.('checking');
      armTimeout();
      try {
        window.turnstile.reset(widgetRef.current);
      } catch {
        // ignore
      }
    }
  }, [resetKey, armTimeout]);

  return <div ref={hostRef} data-testid="guest-turnstile" className="flex justify-center" />;
}

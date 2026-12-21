'use client';

/**
 * Cloudflare Turnstile widget (script render pattern, same as Khed3a).
 * Tokens are single-use: call reset() after every auth attempt.
 */

import { useCallback, useEffect, useRef } from 'react';
import { TURNSTILE_SITE_KEY } from '@/lib/supabase';

interface TurnstileRenderOptions {
  sitekey: string;
  theme?: 'dark' | 'light' | 'auto';
  language?: string;
  callback: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export function TurnstileWidget({
  onToken,
  lang,
  resetSignal,
}: {
  onToken: (token: string | null) => void;
  lang: 'ar' | 'en';
  resetSignal: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const renderedLangRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  const renderWidget = useCallback(() => {
    const turnstile = window.turnstile;
    const container = containerRef.current;
    if (!turnstile || !container || widgetIdRef.current) return;
    widgetIdRef.current = turnstile.render(container, {
      sitekey: TURNSTILE_SITE_KEY,
      theme: 'dark',
      language: lang === 'ar' ? 'ar' : 'en',
      callback: (token) => onTokenRef.current(token),
      'expired-callback': () => onTokenRef.current(null),
      'error-callback': () => onTokenRef.current(null),
    });
    renderedLangRef.current = lang;
  }, [lang]);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    if (window.turnstile) {
      renderWidget();
      return;
    }
    const existing = document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
    if (existing) {
      const poll = window.setInterval(() => {
        if (window.turnstile) {
          window.clearInterval(poll);
          renderWidget();
        }
      }, 150);
      return () => window.clearInterval(poll);
    }
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    script.async = true;
    script.onload = () => renderWidget();
    document.head.appendChild(script);
  }, [renderWidget]);

  // Re-render when UI language flips so the widget text follows.
  useEffect(() => {
    if (widgetIdRef.current && renderedLangRef.current !== lang && window.turnstile) {
      window.turnstile.remove(widgetIdRef.current);
      widgetIdRef.current = null;
      renderedLangRef.current = null;
      onTokenRef.current(null);
      renderWidget();
    }
  }, [lang, renderWidget]);

  // Parent bumps resetSignal after each auth attempt (token is single-use).
  useEffect(() => {
    if (resetSignal > 0 && widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
      onTokenRef.current(null);
    }
  }, [resetSignal]);

  useEffect(() => {
    return () => {
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, []);

  if (!TURNSTILE_SITE_KEY) return null;
  return <div ref={containerRef} className="flex justify-center" aria-label="Verification" />;
}

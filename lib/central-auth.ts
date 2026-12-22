import type { Lang } from '@/lib/types';
import { isValidRoomCode, normalizeRoomCode } from '@/lib/room-code';

/**
 * Central accounts login (games-accounts-by-m1ckey.vercel.app).
 *
 * Sign-in happens ONLY on the shared accounts page — Elso7ab Party has no
 * in-game login form. Signed-out online entry points link there with
 * `return_to` pointing back at this game (room code preserved in the
 * deep link when joining); the accounts page bounces back with the
 * Supabase session in the URL fragment, which we consume via
 * auth.setSession() and strip from the address bar immediately. Same
 * package as Question Roulette / Guess the Number / Khed3a.
 */

export const GAME_PUBLIC_ORIGIN = 'https://elso7ab-party-by-m1ckey.vercel.app';
export const GAME_PROJECT_HOST =
  'elso7ab-party-by-m1ckey-mickeytech12321s-projects.vercel.app';

export const ACCOUNTS_ORIGIN = (
  process.env.NEXT_PUBLIC_ACCOUNTS_URL ||
  'https://games-accounts-by-m1ckey.vercel.app'
).replace(/\/+$/, '');

/** Production (and its project host) invite links use the public origin;
 * preview deployments keep their own origin so scans land back there. */
export function canonicalGameOrigin(origin: string): string {
  return origin === `https://${GAME_PROJECT_HOST}`
    ? GAME_PUBLIC_ORIGIN
    : origin;
}

/** Only same-game paths survive as a post-login destination. */
export function safeReturnPath(path: string | null | undefined): string {
  if (
    !path?.startsWith('/') ||
    path.startsWith('//') ||
    path.includes('\\') ||
    /[\x00-\x1f\x7f]/.test(path)
  ) {
    return '/play';
  }
  return path;
}

/**
 * Central-login URL that returns to `returnPath` on this game afterwards.
 */
export function centralLoginUrl(
  lang: Lang,
  returnPath: string,
  origin?: string,
): string {
  const base =
    origin ||
    (typeof window !== 'undefined' ? window.location.origin : GAME_PUBLIC_ORIGIN);
  const back = new URL(safeReturnPath(returnPath), base);
  const url = new URL('/auth', ACCOUNTS_ORIGIN);
  url.searchParams.set('return_to', back.href);
  url.searchParams.set('lang', lang);
  return url.href;
}

/**
 * Consume a session handed off in the URL fragment by the accounts page.
 * Strips the tokens from the address bar before anything else can read or
 * leak them. Returns the tokens, or null when this is a normal landing.
 */
export function consumeFragmentSession(): {
  access_token: string;
  refresh_token: string;
} | null {
  try {
    if (typeof window === 'undefined') return null;
    if (!window.location.hash || window.location.hash.length < 2) return null;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const access = params.get('sb_access_token');
    const refresh = params.get('sb_refresh_token');
    if (!access || !refresh) return null;
    params.delete('sb_access_token');
    params.delete('sb_refresh_token');
    const rest = params.toString();
    const clean = `${window.location.pathname}${window.location.search}${
      rest ? `#${rest}` : ''
    }`;
    window.history.replaceState(null, '', clean);
    return { access_token: access, refresh_token: refresh };
  } catch {
    return null;
  }
}

/**
 * Remove any handed-off tokens still sitting in the URL fragment.
 * consumeFragmentSession() strips them at client creation, but the Next.js
 * router can restore the landing URL (hash included) on mount, so the
 * auth provider calls this again after mount.
 */
export function stripFragmentSession() {
  try {
    if (typeof window === 'undefined') return;
    if (!window.location.hash.includes('sb_access_token')) return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    params.delete('sb_access_token');
    params.delete('sb_refresh_token');
    const rest = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}${
        rest ? `#${rest}` : ''
      }`,
    );
  } catch {
    /* ignore */
  }
}

/** The deep link encoded in the room QR code / invite link. */
export function inviteUrlFor(code: string, origin?: string): string {
  const base =
    origin ||
    (typeof window !== 'undefined' ? window.location.origin : GAME_PUBLIC_ORIGIN);
  const normalized = normalizeRoomCode(code);
  return `${base}/play?join=${encodeURIComponent(normalized)}`;
}

const PENDING_JOIN_KEY = 'elso7ab-pending-join';
const PENDING_JOIN_MAX_AGE_MS = 60 * 60 * 1000;

/** Remember the room a deep link wants us in, across login redirects. */
export function savePendingJoin(code: string) {
  const normalized = normalizeRoomCode(code);
  if (!isValidRoomCode(normalized)) return;
  try {
    localStorage.setItem(
      PENDING_JOIN_KEY,
      JSON.stringify({ code: normalized, at: Date.now() }),
    );
  } catch {
    /* storage unavailable */
  }
}

export function readPendingJoin(): string | null {
  try {
    const raw = localStorage.getItem(PENDING_JOIN_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const { code, at } = value as { code?: unknown; at?: unknown };
    if (typeof code !== 'string' || !isValidRoomCode(normalizeRoomCode(code))) {
      return null;
    }
    if (typeof at === 'number' && Date.now() - at > PENDING_JOIN_MAX_AGE_MS) {
      clearPendingJoin();
      return null;
    }
    return normalizeRoomCode(code);
  } catch {
    return null;
  }
}

export function clearPendingJoin() {
  try {
    localStorage.removeItem(PENDING_JOIN_KEY);
  } catch {
    /* ignore */
  }
}

const CENTRAL_REDIRECT_KEY = 'elso7ab-central-redirected';

/**
 * Loop guard for the signed-out deep-link auto-redirect: remember (per tab
 * session) that we already sent this room's visitor to the accounts page,
 * so coming back still signed out shows the sign-in button instead of
 * redirecting forever.
 */
export function markCentralRedirect(code: string) {
  try {
    sessionStorage.setItem(CENTRAL_REDIRECT_KEY, normalizeRoomCode(code));
  } catch {
    /* ignore */
  }
}

export function wasCentralRedirected(code: string): boolean {
  try {
    return (
      sessionStorage.getItem(CENTRAL_REDIRECT_KEY) ===
      normalizeRoomCode(code)
    );
  } catch {
    return false;
  }
}

export function clearCentralRedirect() {
  try {
    sessionStorage.removeItem(CENTRAL_REDIRECT_KEY);
  } catch {
    /* ignore */
  }
}

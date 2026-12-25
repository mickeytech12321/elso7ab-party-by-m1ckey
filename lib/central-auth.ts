import type { Lang } from '@/lib/types';
import { isValidRoomCode, normalizeRoomCode } from '@/lib/room-code';

/**
 * Central accounts login (games-accounts-by-m1ckey.vercel.app).
 *
 * Sign-in happens ONLY on the shared accounts page — Elso7ab Party has no
 * in-game login form. Signed-out online entry points link there with
 * `return_to` pointing back at this game (room code preserved in the
 * deep link when joining); the accounts page bounces back with a
 * one-time token hash in the URL fragment (`sb_token_hash` +
 * `sb_type=magiclink` + a signed claim: `sb_dest`/`sb_exp`/`sb_sig`),
 * which we verify locally BEFORE exchanging via auth.verifyOtp() for this
 * game's OWN session (so refresh rotation here can't revoke the session
 * in another game) and strip from the address bar immediately. Same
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
  const url = new URL('/auth/handoff', ACCOUNTS_ORIGIN);
  url.searchParams.set('return_to', back.href);
  url.searchParams.set('lang', lang);
  return url.href;
}

const HANDOFF_PARAMS = [
  'sb_token_hash',
  'sb_type',
  'sb_dest',
  'sb_exp',
  'sb_sig',
  'sb_access_token',
  'sb_refresh_token',
] as const;

/** One-time token hash handoff — redeem via verifyOtp for this game
 * session, but ONLY after its signed claim (sb_dest/sb_exp/sb_sig)
 * verifies (see verifyHandoffClaim). `invalid` = claim params arrived
 * without a token hash. Legacy shared-session fragments are stripped,
 * never used, and are not an error. */
export type FragmentHandoff =
  | {
      kind: 'token_hash';
      token_hash: string;
      type: string | null;
      dest: string | null;
      exp: string | null;
      sig: string | null;
    }
  | { kind: 'invalid' };

/**
 * Consume the login handoff in the URL fragment from the accounts page.
 * Strips every handoff param from the address bar before anything else
 * can read or leak them. Preferred: a one-time `sb_token_hash`
 * (`sb_type=magiclink`) exchanged for an independent session. Temporary
 * Legacy shared-session params are stripped and ignored, never adopted.
 * Returns null on a normal landing or an unusable handoff.
 */
export function consumeFragmentHandoff(): FragmentHandoff | null {
  try {
    if (typeof window === 'undefined') return null;
    if (!window.location.hash || window.location.hash.length < 2) return null;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const tokenHash = params.get('sb_token_hash');
    const type = params.get('sb_type');
    const dest = params.get('sb_dest');
    const exp = params.get('sb_exp');
    const sig = params.get('sb_sig');
    if (!HANDOFF_PARAMS.some((key) => params.has(key))) return null;
    for (const key of HANDOFF_PARAMS) params.delete(key);
    const rest = params.toString();
    const clean = `${window.location.pathname}${window.location.search}${
      rest ? `#${rest}` : ''
    }`;
    window.history.replaceState(null, '', clean);
    if (tokenHash) {
      return { kind: 'token_hash', token_hash: tokenHash, type, dest, exp, sig };
    }
    if (dest || exp || sig) return { kind: 'invalid' };
    return null;
  } catch {
    return null;
  }
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(value)) return null;
  const unpadded = value.replace(/=+$/, '');
  if (unpadded.length % 4 === 1) return null;
  try {
    const binary = atob(
      unpadded.replaceAll('-', '+').replaceAll('_', '/') +
        '='.repeat((4 - (unpadded.length % 4)) % 4),
    );
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export interface HandoffClaimOptions {
  /** Own origin; defaults to window.location.origin. */
  origin?: string;
  /** Base64url raw Ed25519 public key; defaults to the env var below. */
  publicKey?: string | null;
  /** Unix seconds; defaults to now. */
  nowSeconds?: number;
}

/**
 * Verify the signed handoff claim from the accounts page BEFORE
 * verifyOtp. The fragment carries sb_dest=<origin>, sb_exp=<unix
 * seconds> and sb_sig=<base64url Ed25519 signature> over the UTF-8
 * payload `v1\n${destOrigin}\n${exp}\n${sha256hex(token_hash)}`,
 * checked with WebCrypto against NEXT_PUBLIC_HANDOFF_VERIFY_KEY
 * (base64url raw public key). Anything missing, mismatched, expired or
 * badly signed returns false and the token hash must NOT be redeemed —
 * a token minted for another game (or replayed later) never mints a
 * session here. The production project host canonicalizes to the
 * public origin, so a claim signed for either production host verifies
 * on both.
 */
export async function verifyHandoffClaim(
  handoff: FragmentHandoff,
  options: HandoffClaimOptions = {},
): Promise<boolean> {
  try {
    if (handoff.kind !== 'token_hash' || handoff.type !== 'magiclink') {
      return false;
    }
    const { token_hash: tokenHash, dest, exp, sig } = handoff;
    if (!dest || !exp || !sig || !/^\d+$/.test(exp)) return false;
    const expSeconds = Number(exp);
    const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
    if (!Number.isSafeInteger(expSeconds) || expSeconds <= nowSeconds) {
      return false;
    }
    const ownOrigin =
      options.origin ??
      (typeof window !== 'undefined' ? window.location.origin : null);
    if (!ownOrigin) return false;
    const destOrigin = new URL(dest).origin;
    if (destOrigin !== dest.replace(/\/+$/, '')) return false;
    if (canonicalGameOrigin(destOrigin) !== canonicalGameOrigin(ownOrigin)) {
      return false;
    }
    const publicKey =
      options.publicKey !== undefined
        ? options.publicKey
        : process.env.NEXT_PUBLIC_HANDOFF_VERIFY_KEY;
    if (!publicKey) return false;
    const keyBytes = base64UrlToBytes(publicKey);
    const sigBytes = base64UrlToBytes(sig);
    if (!keyBytes || keyBytes.length !== 32) return false;
    if (!sigBytes || sigBytes.length !== 64) return false;
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return false;
    const encoder = new TextEncoder();
    const digest = await subtle.digest('SHA-256', encoder.encode(tokenHash));
    const tokenHashHex = [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
    const payload = `v1\n${destOrigin}\n${exp}\n${tokenHashHex}`;
    const key = await subtle.importKey('raw', keyBytes, { name: 'Ed25519' }, false, [
      'verify',
    ]);
    return await subtle.verify(
      { name: 'Ed25519' },
      key,
      sigBytes,
      encoder.encode(payload),
    );
  } catch {
    return false;
  }
}

/** Accounts-page retry URL returning to `currentUrl` minus its fragment
 * (path + query preserved, so a room code survives the retry). */
export function handoffRetryUrl(currentUrl: string): string {
  const current = new URL(currentUrl);
  current.hash = '';
  const url = new URL('/auth/handoff', ACCOUNTS_ORIGIN);
  url.searchParams.set('return_to', current.href);
  return url.href;
}

export type HandoffRedeemResult =
  | { ok: true }
  | { ok: false; reason: 'claim' | 'verifyOtp' };

/**
 * Redeem a fragment handoff: verify the signed claim first (verifyOtp
 * is never called when it fails), then check the { error } verifyOtp
 * returns — a rejected/expired token hash is a failure the UI must
 * surface, not a silent signed-out landing.
 */
export async function redeemFragmentHandoff(
  handoff: FragmentHandoff,
  verifyOtp: (args: {
    token_hash: string;
    type: 'magiclink';
  }) => Promise<{ error: unknown }>,
  options: HandoffClaimOptions = {},
): Promise<HandoffRedeemResult> {
  if (!(await verifyHandoffClaim(handoff, options))) {
    return { ok: false, reason: 'claim' };
  }
  if (handoff.kind !== 'token_hash') return { ok: false, reason: 'claim' };
  try {
    const { error } = await verifyOtp({
      token_hash: handoff.token_hash,
      type: 'magiclink',
    });
    return error ? { ok: false, reason: 'verifyOtp' } : { ok: true };
  } catch {
    return { ok: false, reason: 'verifyOtp' };
  }
}

/**
 * Remove any handoff params still sitting in the URL fragment.
 * consumeFragmentHandoff() strips them at client creation, but the Next.js
 * router can restore the landing URL (hash included) on mount, so the
 * auth provider calls this again after mount.
 */
export function stripFragmentSession() {
  try {
    if (typeof window === 'undefined') return;
    if (!HANDOFF_PARAMS.some((key) => window.location.hash.includes(key))) {
      return;
    }
    const params = new URLSearchParams(window.location.hash.slice(1));
    for (const key of HANDOFF_PARAMS) params.delete(key);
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

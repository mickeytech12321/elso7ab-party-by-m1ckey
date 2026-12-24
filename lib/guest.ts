/**
 * Guest join: a friend scans the host's QR or types the room code on
 * the play page, enters a name, and joins with no account. The Worker verifies Turnstile + the signed invite and
 * issues a temporary guest token kept only in this tab's sessionStorage
 * (refresh rejoins the same seat; closing the tab ends the guest).
 */
import { getAccessToken } from '@/lib/auth';
import { PARTY_WORKER_URL } from '@/lib/supabase';

export const TURNSTILE_SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
  '0x4AAAAAAG06PwXjD6Eex9BM';

const DEVICE_KEY = 'elso7ab-guest-device';
const SESSION_KEY = 'elso7ab-guest-session';

export interface GuestSession {
  code: string;
  guestToken: string;
  displayName: string;
}

export function guestDeviceId(): string {
  try {
    let id = window.localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return 'unknown-device';
  }
}

export function saveGuestSession(session: GuestSession): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // storage unavailable; the live socket still works
  }
}

export function loadGuestSession(): GuestSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuestSession;
    return parsed.code && parsed.guestToken ? parsed : null;
  } catch {
    return null;
  }
}

export function clearGuestSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export class GuestError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

async function workerJson(
  path: string,
  init: RequestInit,
): Promise<Record<string, unknown>> {
  const res = await fetch(`${PARTY_WORKER_URL}${path}`, init);
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = (body.error ?? {}) as Record<string, unknown>;
    throw new GuestError(
      String(err.code ?? 'UNKNOWN'),
      String(err.message ?? 'حصلت مشكلة.. حاول تاني'),
    );
  }
  return body;
}

export async function guestJoin(input: {
  code: string;
  name: string;
  avatarSeed: string;
  /** Signed QR/link invite; omitted for code-only guest entry. */
  invite?: string;
  turnstileToken: string;
}): Promise<GuestSession> {
  const body = await workerJson(
    `/rooms/${encodeURIComponent(input.code)}/guest-join`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: input.name,
        avatarSeed: input.avatarSeed,
        ...(input.invite ? { invite: input.invite } : {}),
        turnstileToken: input.turnstileToken,
        deviceId: guestDeviceId(),
      }),
    },
  );
  const session: GuestSession = {
    code: input.code,
    guestToken: String(body.guestToken ?? ''),
    displayName: String(body.displayName ?? input.name),
  };
  saveGuestSession(session);
  return session;
}

export interface InviteInfo {
  invite: string | null;
  expiresAt?: number;
  uses?: number;
  maxUses?: number;
  revoked?: boolean;
}

/** Signed-in players fetch the room invite; only the host rotates/revokes. */
export async function inviteAction(
  code: string,
  action: 'get' | 'rotate' | 'revoke',
): Promise<InviteInfo> {
  const token = await getAccessToken();
  if (!token) throw new GuestError('UNAUTHORIZED', 'No access token');
  const body = await workerJson(`/rooms/${encodeURIComponent(code)}/invite`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action }),
  });
  return body as unknown as InviteInfo;
}

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  consumeFragmentHandoff,
  handoffRetryUrl,
  redeemFragmentHandoff,
} from '@/lib/central-auth';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured = url.length > 0 && anonKey.length > 0;

export const PARTY_WORKER_URL = (process.env.NEXT_PUBLIC_PARTY_WORKER_URL ?? '').replace(/\/+$/, '');
export const isWorkerConfigured = PARTY_WORKER_URL.length > 0;

let client: SupabaseClient | null = null;
let centralHandoff: Promise<void> | null = null;
let handoffError: { retryUrl: string } | null = null;

/**
 * Set when a central-login handoff arrived but failed — signed-claim
 * verification or verifyOtp itself. HandoffErrorBanner reads this after
 * centralHandoffReady() resolves and offers a retry through the accounts
 * page that returns to the same path/query (room code preserved).
 */
export function centralHandoffError(): { retryUrl: string } | null {
  return handoffError;
}

/**
 * Resolves once a central-login fragment handoff (if any) has been adopted
 * (verifyOtp for a token hash). The auth
 * provider awaits this before reading the session, so a player bouncing
 * back from the accounts page never flashes the signed-out state.
 */
export function centralHandoffReady(): Promise<void> {
  return centralHandoff ?? Promise.resolve();
}

export function getSupabase(): SupabaseClient | null {
  if (!client) {
    // Central-login handoff: strip what the accounts page put in the
    // URL fragment before anything else can read them, then redeem.
    const handedOff =
      typeof window !== 'undefined' ? consumeFragmentHandoff() : null;
    if (!isSupabaseConfigured) {
      if (handedOff && typeof window !== 'undefined') {
        handoffError = { retryUrl: handoffRetryUrl(window.location.href) };
        centralHandoff = Promise.resolve();
      }
      return null;
    }
    client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    });
    if (handedOff) {
      const supabase = client;
      const retryUrl = handoffRetryUrl(window.location.href);
      // Verify the signed claim first; only then exchange the token hash
      // for a session belonging to this game only. Any failure (claim or
      // verifyOtp error) surfaces via centralHandoffError().
      centralHandoff = redeemFragmentHandoff(handedOff, (args) =>
        supabase.auth.verifyOtp(args),
      )
        .then((result) => {
          if (!result.ok) handoffError = { retryUrl };
        })
        .catch(() => {
          handoffError = { retryUrl };
        });
    }
  }
  return client;
}

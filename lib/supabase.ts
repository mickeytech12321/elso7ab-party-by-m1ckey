import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { consumeFragmentSession } from '@/lib/central-auth';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured = url.length > 0 && anonKey.length > 0;

export const PARTY_WORKER_URL = (process.env.NEXT_PUBLIC_PARTY_WORKER_URL ?? '').replace(/\/+$/, '');
export const isWorkerConfigured = PARTY_WORKER_URL.length > 0;

let client: SupabaseClient | null = null;
let centralHandoff: Promise<void> | null = null;

/**
 * Resolves once a central-login fragment handoff (if any) has been adopted
 * via auth.setSession(). The auth provider awaits this before reading the
 * session, so a player bouncing back from the accounts page never flashes
 * the signed-out state.
 */
export function centralHandoffReady(): Promise<void> {
  return centralHandoff ?? Promise.resolve();
}

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    // Central-login handoff: strip the tokens the accounts page put in the
    // URL fragment before anything else can read them, then adopt them.
    const handedOff =
      typeof window !== 'undefined' ? consumeFragmentSession() : null;
    client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    });
    if (handedOff) {
      centralHandoff = client.auth
        .setSession(handedOff)
        .then(() => undefined)
        .catch(() => undefined);
    }
  }
  return client;
}

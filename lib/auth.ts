/**
 * Supabase auth helpers. Sign-in itself lives ONLY on the central
 * accounts page (see lib/central-auth.ts) — this module keeps session
 * reads, profile ensuring and sign-out.
 */

import type { Session, User } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

export interface PartyUser {
  id: string;
  email: string;
  displayName: string;
}

export async function getAccessToken(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function refreshAccessToken(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.refreshSession();
  if (error) return getAccessToken();
  return data.session?.access_token ?? null;
}

export function userFromSession(session: Session | null): PartyUser | null {
  if (!session?.user) return null;
  return userFromUser(session.user);
}

export function userFromUser(user: User): PartyUser {
  const meta = user.user_metadata ?? {};
  const metaName =
    (typeof meta.display_name === 'string' && meta.display_name) ||
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    '';
  const email = user.email ?? '';
  const displayName = metaName || (email ? email.split('@')[0] ?? 'لاعب' : 'لاعب');
  return { id: user.id, email, displayName };
}

/** Ensure a profiles row exists for the signed-in user (unified gaming account). */
export async function ensureProfile(user: PartyUser): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  try {
    const { data: existing } = await supabase.from('profiles').select('id').eq('id', user.id).maybeSingle();
    if (existing) return;
    await supabase.from('profiles').insert({ id: user.id, display_name: user.displayName });
  } catch {
    // Profile creation is best-effort; the Worker also falls back to JWT metadata.
  }
}

export async function signOut(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  // Local scope only: signing out of this game must not revoke the
  // independent sessions in the other games / accounts page.
  await supabase.auth.signOut({ scope: 'local' });
}

export { isSupabaseConfigured };

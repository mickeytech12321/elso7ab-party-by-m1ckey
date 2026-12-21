/**
 * Supabase auth helpers. Mirrors the Khed3a pattern: Turnstile token is
 * passed as captchaToken in signIn/signUp options; email auth is disabled
 * in the UI when no Turnstile site key is configured.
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

export function callbackUrl(next: string): string {
  if (typeof window === 'undefined') return `/auth/callback?next=${encodeURIComponent(next)}`;
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

export async function signInWithPassword(email: string, password: string, captchaToken: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('auth-not-configured');
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
    options: { captchaToken },
  });
  if (error) throw error;
  const user = userFromSession(data.session);
  if (user) await ensureProfile(user);
}

export async function signUpWithPassword(
  email: string,
  password: string,
  displayName: string,
  captchaToken: string,
  next: string,
): Promise<{ needsConfirmation: boolean }> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('auth-not-configured');
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      captchaToken,
      emailRedirectTo: callbackUrl(next),
      data: { display_name: displayName },
    },
  });
  if (error) throw error;
  const user = userFromSession(data.session);
  if (user) await ensureProfile(user);
  return { needsConfirmation: !data.session };
}

export async function signInWithGoogle(next: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('auth-not-configured');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: callbackUrl(next) },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  await supabase.auth.signOut();
}

export type AuthErrorKind = 'invalid' | 'exists' | 'weak' | 'captcha' | 'email' | 'generic';

export function classifyAuthError(error: unknown): AuthErrorKind {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  if (message.includes('captcha')) return 'captcha';
  if (message.includes('invalid login credentials') || message.includes('invalid credentials')) return 'invalid';
  if (message.includes('already registered') || message.includes('already exists') || message.includes('user already')) return 'exists';
  if (message.includes('password') && (message.includes('short') || message.includes('weak') || message.includes('least'))) return 'weak';
  if (message.includes('valid email') || message.includes('invalid email') || message.includes('email address')) return 'email';
  return 'generic';
}

export { isSupabaseConfigured };

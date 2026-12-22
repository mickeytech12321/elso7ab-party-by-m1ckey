'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ensureProfile, signOut as supabaseSignOut, userFromSession, type PartyUser } from '@/lib/auth';
import { stripFragmentSession } from '@/lib/central-auth';
import { centralHandoffReady, getSupabase, isSupabaseConfigured } from '@/lib/supabase';

interface AuthContextValue {
  user: PartyUser | null;
  loading: boolean;
  configured: boolean;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  configured: isSupabaseConfigured,
  signOut: async () => undefined,
  refresh: async () => undefined,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PartyUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) {
      setUser(null);
      setLoading(false);
      return;
    }
    const { data } = await supabase.auth.getSession();
    const nextUser = userFromSession(data.session);
    setUser(nextUser);
    setLoading(false);
    if (nextUser) void ensureProfile(nextUser);
  }, []);

  useEffect(() => {
    let alive = true;
    const supabase = getSupabase();
    if (!supabase) {
      const id = window.setTimeout(() => {
        if (alive) setLoading(false);
      }, 0);
      return () => {
        alive = false;
        window.clearTimeout(id);
      };
    }
    // The Next router can restore the landing URL (hash included) on
    // mount — strip any handed-off central-login tokens again.
    stripFragmentSession();
    void centralHandoffReady()
      .then(() => supabase.auth.getSession())
      .then(({ data }) => {
        if (!alive) return;
        const nextUser = userFromSession(data.session);
        setUser(nextUser);
        setLoading(false);
        if (nextUser) void ensureProfile(nextUser);
      });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = userFromSession(session);
      setUser(nextUser);
      setLoading(false);
      if (nextUser) void ensureProfile(nextUser);
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    await supabaseSignOut();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, configured: isSupabaseConfigured, signOut, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

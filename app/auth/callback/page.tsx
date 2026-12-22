'use client';

/**
 * Legacy email-link callback (sign-in itself is central-only now).
 * Handles both Supabase flows:
 * 1. PKCE `?code=` → exchangeCodeForSession
 * 2. `?token_hash=&type=magiclink|signup|recovery|email` → verifyOtp
 * Then ensures the profiles row and redirects to `next` (default /play).
 */

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLang } from '@/lib/i18n';
import { ensureProfile, userFromSession } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';
import { LogoIcon } from '@/components/shared/Logo';
import { useCentralLoginUrl } from '@/lib/use-central-login-url';

function safeNext(raw: string | null): string {
  if (raw && raw.startsWith('/') && !raw.startsWith('//')) return raw;
  return '/play';
}

type OtpType = 'magiclink' | 'signup' | 'recovery' | 'email' | 'invite' | 'email_change';

function CallbackInner() {
  const { t, lang } = useLang();
  const centralSignInHref = useCentralLoginUrl(lang, '/play');
  const router = useRouter();
  const searchParams = useSearchParams();
  const [failed, setFailed] = useState(false);
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;
    const next = safeNext(searchParams.get('next'));
    void (async () => {
      try {
        const supabase = getSupabase();
        if (!supabase) throw new Error('not-configured');
        const code = searchParams.get('code');
        const tokenHash = searchParams.get('token_hash');
        const type = searchParams.get('type') as OtpType | null;
        let session = null;
        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
          session = data.session;
        } else if (tokenHash && type) {
          const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
          if (error) throw error;
          session = data.session;
        } else {
          const { data } = await supabase.auth.getSession();
          session = data.session;
        }
        const user = userFromSession(session);
        if (!user) throw new Error('no-session');
        await ensureProfile(user);
        router.replace(next);
      } catch {
        setFailed(true);
      }
    })();
  }, [router, searchParams]);

  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center sm:px-6">
      <div className="card p-8">
        <div className="flex justify-center">
          <LogoIcon size={84} />
        </div>
        {failed ? (
          <>
            <h1 className="mt-4 text-2xl font-black text-ink">{t('auth.callbackError')}</h1>
            <a href={centralSignInHref} className="btn-primary mt-6">{t('auth.login')}</a>
            <p className="mt-4">
              <Link href="/" className="font-bold text-muted underline underline-offset-4 hover:text-ink">{t('auth.backHome')}</Link>
            </p>
          </>
        ) : (
          <>
            <h1 className="animate-pulse-soft mt-4 text-2xl font-black text-ink">{t('auth.callbackWorking')}</h1>
            <p className="mt-2 font-semibold text-muted">{t('common.loading')}</p>
          </>
        )}
      </div>
    </main>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-md px-4 py-16 text-center"><p className="font-bold text-muted">…</p></main>}>
      <CallbackInner />
    </Suspense>
  );
}

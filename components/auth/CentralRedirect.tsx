'use client';

/**
 * No in-game login form: sign-in lives on the central accounts page.
 * /login and /signup only forward there, preserving the destination
 * (?next=, or a room deep link via ?join=/?code=).
 */
import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLang } from '@/lib/i18n';
import { useAuth } from '@/lib/auth-context';
import { centralLoginUrl, safeReturnPath } from '@/lib/central-auth';
import { isValidRoomCode, normalizeRoomCode } from '@/lib/room-code';
import { useCentralLoginUrl } from '@/lib/use-central-login-url';
import { LogoIcon } from '@/components/shared/Logo';

export function CentralRedirect() {
  const { t, lang } = useLang();
  const { user, loading, configured } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const joinCode = normalizeRoomCode(
    searchParams.get('join') ?? searchParams.get('code') ?? '',
  );
  const returnPath = isValidRoomCode(joinCode)
    ? `/play?join=${joinCode}`
    : safeReturnPath(searchParams.get('next'));
  const target = useCentralLoginUrl(lang, returnPath);

  useEffect(() => {
    if (loading) return;
    if (user || !configured) {
      router.replace(returnPath);
      return;
    }
    window.location.replace(centralLoginUrl(lang, returnPath));
  }, [loading, user, configured, lang, returnPath, router]);

  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <div className="card animate-pop p-6 text-center sm:p-8">
        <div className="flex justify-center">
          <LogoIcon size={56} />
        </div>
        <h1 className="mt-3 text-2xl font-black text-ink">{t('auth.centralTitle')}</h1>
        <p className="mx-auto mt-2 max-w-md font-semibold leading-relaxed text-muted">
          {t('auth.centralText')}
        </p>
        <p className="animate-pulse-soft mt-4 font-bold text-teal">
          {t('auth.redirectingCentral')}
        </p>
        <a href={target} className="btn-primary mt-5 w-full text-lg">
          {t('auth.goSignIn')}
        </a>
        <p className="mt-3 text-sm font-semibold text-muted">{t('auth.oneAccount')}</p>
      </div>
    </main>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLang } from '@/lib/i18n';
import { classifyAuthError, signInWithGoogle, signInWithPassword, signUpWithPassword } from '@/lib/auth';
import { isTurnstileConfigured } from '@/lib/supabase';
import { TurnstileWidget } from '@/components/shared/Turnstile';
import { LogoIcon } from '@/components/shared/Logo';

export function AuthForm({ mode, next }: { mode: 'login' | 'signup'; next: string }) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const emailAuthAvailable = isTurnstileConfigured;
  const emailReady = emailAuthAvailable && captchaToken !== null;

  const errorText = (err: unknown): string => {
    const kind = classifyAuthError(err);
    if (kind === 'invalid') return t('auth.errInvalid');
    if (kind === 'exists') return t('auth.errExists');
    if (kind === 'weak') return t('auth.errWeak');
    if (kind === 'captcha') return t('auth.errCaptcha');
    if (kind === 'email') return t('auth.errEmail');
    return t('auth.errGeneric');
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.includes('@')) {
      setError(t('auth.errEmail'));
      return;
    }
    if (!captchaToken) {
      setError(t('auth.captchaWait'));
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithPassword(email.trim(), password, captchaToken);
        router.replace(next);
      } else {
        const name = displayName.trim() || email.trim().split('@')[0] || 'لاعب';
        const result = await signUpWithPassword(email.trim(), password, name, captchaToken, next);
        if (result.needsConfirmation) setNotice(t('auth.checkEmail'));
        else router.replace(next);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
      setCaptchaReset((v) => v + 1);
    }
  };

  const google = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle(next);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div className="card mx-auto w-full max-w-md p-6 sm:p-8">
      <div className="flex justify-center">
        <LogoIcon size={84} />
      </div>
      <h1 className="mt-3 text-center text-3xl font-black text-ink">
        {mode === 'login' ? t('auth.loginTitle') : t('auth.signupTitle')}
      </h1>
      <p className="mt-1.5 text-center font-semibold text-muted">
        {mode === 'login' ? t('auth.loginSub') : t('auth.signupSub')}
      </p>

      <button
        type="button"
        data-testid="google-login"
        onClick={() => void google()}
        disabled={busy}
        className="btn-ghost mt-6 w-full"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
        </svg>
        {t('auth.google')}
      </button>

      <div className="my-5 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        <span className="text-sm font-bold text-muted">{t('auth.or')}</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      {error && <p role="alert" className="mb-4 rounded-2xl bg-coral/10 px-4 py-3 text-center font-bold text-coral">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-2xl bg-teal/10 px-4 py-3 text-center font-bold text-teal">{notice}</p>}

      <form onSubmit={submit} className="flex flex-col gap-4">
        {mode === 'signup' && (
          <div>
            <label htmlFor="auth-name" className="mb-1.5 block font-bold text-ink">{t('auth.displayName')}</label>
            <input
              id="auth-name"
              className="input"
              dir="auto"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={24}
              autoComplete="nickname"
            />
          </div>
        )}
        <div>
          <label htmlFor="auth-email" className="mb-1.5 block font-bold text-ink">{t('auth.email')}</label>
          <input
            id="auth-email"
            data-testid="login-email"
            type="email"
            className="input"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </div>
        <div>
          <label htmlFor="auth-password" className="mb-1.5 block font-bold text-ink">{t('auth.password')}</label>
          <input
            id="auth-password"
            data-testid="login-password"
            type="password"
            className="input"
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            required
          />
        </div>

        {emailAuthAvailable ? (
          <div>
            <TurnstileWidget onToken={setCaptchaToken} lang={lang} resetSignal={captchaReset} />
            {!captchaToken && <p className="mt-1.5 text-center text-sm font-semibold text-muted">{t('auth.captchaWait')}</p>}
          </div>
        ) : (
          <p className="rounded-2xl bg-amber/10 px-4 py-2.5 text-center font-bold text-amber">{t('auth.captchaMissing')}</p>
        )}

        <button
          type="submit"
          data-testid={mode === 'login' ? 'login-submit' : 'signup-submit'}
          disabled={busy || !emailReady}
          className="btn-primary w-full text-lg"
        >
          {mode === 'login' ? t('auth.login') : t('auth.signup')}
        </button>
      </form>

      <p className="mt-5 text-center font-semibold text-muted">
        {mode === 'login' ? (
          <>
            {t('auth.noAccount')}{' '}
            <Link href={`/signup?next=${encodeURIComponent(next)}`} className="font-black text-teal underline underline-offset-4">
              {t('auth.signupLink')}
            </Link>
          </>
        ) : (
          <>
            {t('auth.hasAccount')}{' '}
            <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-black text-teal underline underline-offset-4">
              {t('auth.loginLink')}
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useLang } from '@/lib/i18n';
import { LogoIcon } from '@/components/shared/Logo';

export default function OfflinePage() {
  const { t } = useLang();
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center sm:px-6">
      <div className="card p-8">
        <div className="flex justify-center">
          <LogoIcon size={96} />
        </div>
        <h1 className="mt-4 text-3xl font-black text-ink">📴 {t('offline.title')}</h1>
        <p className="mt-2 font-semibold leading-relaxed text-muted">{t('offline.desc')}</p>
        <div className="mt-6 flex flex-col gap-3">
          <Link href="/solo" className="btn-primary">🎯 {t('nav.solo')}</Link>
          <Link href="/local" className="btn-ghost">📱 {t('nav.local')}</Link>
          <Link href="/" className="font-bold text-muted underline underline-offset-4 hover:text-ink">{t('common.backHome')}</Link>
        </div>
      </div>
    </main>
  );
}

'use client';

import Link from 'next/link';
import { useLang } from '@/lib/i18n';
import { LogoIcon } from '@/components/shared/Logo';

export default function NotFoundPage() {
  const { t } = useLang();
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center sm:px-6">
      <div className="card p-8">
        <div className="flex justify-center">
          <LogoIcon size={96} />
        </div>
        <p className="mt-4 text-5xl font-black text-teal">404</p>
        <h1 className="mt-2 text-2xl font-black text-ink">{t('notfound.title')}</h1>
        <p className="mt-2 font-semibold leading-relaxed text-muted">{t('notfound.desc')}</p>
        <Link href="/" className="btn-primary mt-6">{t('common.backHome')}</Link>
      </div>
    </main>
  );
}

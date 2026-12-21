'use client';

import Link from 'next/link';
import { useLang } from '@/lib/i18n';
import { LogoFull } from '@/components/shared/Logo';

export function Footer() {
  const { t } = useLang();
  return (
    <footer className="mt-16 border-t border-line/70 bg-card/50">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-4 py-10 text-center sm:px-6">
        <LogoFull iconSize={56} />
        <p className="font-bold text-muted">{t('footer.tag')}</p>
        <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2" aria-label="Footer">
          <Link href="/how-to-play" className="font-bold text-muted hover:text-teal">{t('footer.how')}</Link>
          <Link href="/solo" className="font-bold text-muted hover:text-teal">{t('footer.solo')}</Link>
          <Link href="/local" className="font-bold text-muted hover:text-teal">{t('footer.local')}</Link>
          <Link href="/play" className="font-bold text-muted hover:text-teal">{t('nav.playNow')}</Link>
        </nav>
        <p className="text-sm text-muted">{t('footer.rights')}</p>
      </div>
    </footer>
  );
}

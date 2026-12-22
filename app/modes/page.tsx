'use client';

import Link from 'next/link';
import { useLang } from '@/lib/i18n';

/**
 * Play hub: the three ways to play — online rooms, pass & play on one
 * device, and offline solo. Existing routes stay untouched
 * (/play online + QR deep links, /local, /solo).
 */
export default function ModesPage() {
  const { t } = useLang();

  const modes = [
    {
      href: '/play',
      icon: '🌐',
      title: t('hub.online'),
      desc: t('hub.onlineDesc'),
      testId: 'hub-online',
      btn: 'btn-primary',
    },
    {
      href: '/local',
      icon: '📱',
      title: t('hub.local'),
      desc: t('hub.localDesc'),
      testId: 'hub-local',
      btn: 'btn-amber',
    },
    {
      href: '/solo',
      icon: '🎯',
      title: t('hub.solo'),
      desc: t('hub.soloDesc'),
      testId: 'hub-solo',
      btn: 'btn-ghost',
    },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6">
      <section className="py-12 sm:py-16">
        <h1 className="text-center text-3xl font-black text-ink sm:text-4xl">{t('hub.title')}</h1>
        <p className="mt-2 text-center font-semibold text-muted">{t('hub.sub')}</p>
        <div className="mx-auto mt-8 grid max-w-4xl gap-4 sm:grid-cols-3">
          {modes.map((mode) => (
            <article key={mode.href} className="card card-hover flex flex-col p-6">
              <div className="text-5xl" aria-hidden="true">{mode.icon}</div>
              <h2 className="mt-3 text-2xl font-black text-ink">{mode.title}</h2>
              <p className="mt-2 flex-1 font-semibold leading-relaxed text-muted">{mode.desc}</p>
              <Link href={mode.href} data-testid={mode.testId} className={`${mode.btn} mt-4 px-5 py-2 text-center`}>
                {t('modes.play')}
              </Link>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

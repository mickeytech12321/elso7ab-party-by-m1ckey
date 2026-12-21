'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLang } from '@/lib/i18n';
import { bundledContent, loadContent, type PartyContent } from '@/lib/content';
import { LogoIcon } from '@/components/shared/Logo';
import { MiniDemo } from '@/components/landing/MiniDemo';

const FLOATING_CHIPS = [
  { label: 'حيوان 🐕', top: '6%', insetInlineStart: '4%', tilt: '-6deg', delay: '0s' },
  { label: 'بلد 🌍', top: '18%', insetInlineEnd: '3%', tilt: '5deg', delay: '0.7s' },
  { label: 'أكلة 🍲', top: '58%', insetInlineStart: '2%', tilt: '4deg', delay: '1.2s' },
  { label: 'فيلم 🎬', top: '70%', insetInlineEnd: '5%', tilt: '-5deg', delay: '0.4s' },
  { label: 'مهنة 🧑‍💼', top: '38%', insetInlineEnd: '0%', tilt: '7deg', delay: '1.6s' },
] as const;

export default function HomePage() {
  const { t } = useLang();
  const [content, setContent] = useState<PartyContent>(() => bundledContent());

  useEffect(() => {
    let alive = true;
    loadContent().then((loaded) => {
      if (alive) setContent(loaded);
    }).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const steps = [
    { icon: '🎟️', title: t('how.step1.title'), desc: t('how.step1.desc') },
    { icon: '📲', title: t('how.step2.title'), desc: t('how.step2.desc') },
    { icon: '🎉', title: t('how.step3.title'), desc: t('how.step3.desc') },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6">
      {/* Hero */}
      <section className="relative overflow-hidden py-12 text-center sm:py-20">
        {FLOATING_CHIPS.map((chip) => (
          <span
            key={chip.label}
            aria-hidden="true"
            className="chip animate-floaty pointer-events-none absolute hidden sm:inline-flex"
            style={{
              top: chip.top,
              insetInlineStart: 'insetInlineStart' in chip ? chip.insetInlineStart : undefined,
              insetInlineEnd: 'insetInlineEnd' in chip ? chip.insetInlineEnd : undefined,
              ['--tilt' as string]: chip.tilt,
              animationDelay: chip.delay,
            }}
          >
            {chip.label}
          </span>
        ))}
        <div className="animate-pop mx-auto w-fit">
          <LogoIcon size={170} />
        </div>
        <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-black leading-tight text-ink sm:text-6xl">
          {t('hero.title')}
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg font-semibold leading-relaxed text-muted sm:text-xl">
          {t('hero.sub')}
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href="/play" className="btn-primary w-full max-w-xs text-lg sm:w-auto">
            🚌 {t('hero.ctaCreate')}
          </Link>
          <Link href="/solo" className="btn-ghost w-full max-w-xs text-lg sm:w-auto">
            🎯 {t('hero.ctaSolo')}
          </Link>
        </div>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
          <span className="chip">🎮 {t('hero.chipModes')}</span>
          <span className="chip">🇪🇬 {t('hero.chipPacks')}</span>
          <span className="chip">👥 {t('hero.chipPlayers')}</span>
        </div>
      </section>

      {/* Modes */}
      <section id="modes" className="scroll-mt-24 py-10">
        <h2 className="text-center text-3xl font-black text-ink sm:text-4xl">{t('modes.title')}</h2>
        <p className="mt-2 text-center font-semibold text-muted">{t('modes.sub')}</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <article className="card card-hover p-6">
            <div className="text-5xl" aria-hidden="true">🚌</div>
            <h3 className="mt-3 text-2xl font-black text-ink">{t('modes.autobus.name')}</h3>
            <p className="mt-2 font-semibold leading-relaxed text-muted">{t('modes.autobus.desc')}</p>
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="chip">{t('modes.playersOnline')}</span>
              <Link href="/play?mode=autobus" className="btn-primary px-5 py-2">{t('modes.play')}</Link>
            </div>
          </article>
          <article className="card card-hover p-6">
            <div className="text-5xl" aria-hidden="true">🧠</div>
            <h3 className="mt-3 text-2xl font-black text-ink">{t('modes.trivia.name')}</h3>
            <p className="mt-2 font-semibold leading-relaxed text-muted">{t('modes.trivia.desc')}</p>
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="chip">{t('modes.playersOnline')}</span>
              <Link href="/play?mode=trivia" className="btn-amber px-5 py-2">{t('modes.play')}</Link>
            </div>
          </article>
          <article className="card relative p-6 opacity-70">
            <span className="chip absolute end-4 top-4 border-amber/50 text-amber">{t('modes.soon')}</span>
            <div className="text-5xl grayscale" aria-hidden="true">🕵️</div>
            <h3 className="mt-3 text-2xl font-black text-ink">{t('modes.impostor.name')}</h3>
            <p className="mt-2 font-semibold leading-relaxed text-muted">{t('modes.impostor.desc')}</p>
          </article>
          <article className="card relative p-6 opacity-70">
            <span className="chip absolute end-4 top-4 border-amber/50 text-amber">{t('modes.soon')}</span>
            <div className="text-5xl grayscale" aria-hidden="true">🎨</div>
            <h3 className="mt-3 text-2xl font-black text-ink">{t('modes.draw.name')}</h3>
            <p className="mt-2 font-semibold leading-relaxed text-muted">{t('modes.draw.desc')}</p>
          </article>
        </div>
      </section>

      {/* How to play */}
      <section className="py-10">
        <h2 className="text-center text-3xl font-black text-ink sm:text-4xl">{t('how.title')}</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {steps.map((step, i) => (
            <article key={step.title} className="card p-6 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-card2 text-3xl" aria-hidden="true">
                {step.icon}
              </div>
              <p className="mt-3 text-sm font-black text-teal">{i + 1}</p>
              <h3 className="mt-1 text-xl font-black text-ink">{step.title}</h3>
              <p className="mt-2 font-semibold leading-relaxed text-muted">{step.desc}</p>
            </article>
          ))}
        </div>
        <div className="mt-6 text-center">
          <Link href="/how-to-play" className="btn-ghost">{t('how.fullRules')}</Link>
        </div>
      </section>

      {/* Packs */}
      <section id="packs" className="scroll-mt-24 py-10">
        <h2 className="text-center text-3xl font-black text-ink sm:text-4xl">{t('packs.title')}</h2>
        <p className="mt-2 text-center font-semibold text-muted">{t('packs.sub')}</p>
        <div className="no-scrollbar -mx-4 mt-8 flex gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
          {content.autobusPacks.map((pack) => (
            <article key={pack.id} className="card card-hover w-64 shrink-0 p-5">
              <div className="text-4xl" aria-hidden="true">{pack.emoji}</div>
              <h3 className="mt-2 text-xl font-black text-ink" dir="rtl">{pack.name}</h3>
              <p className="mt-1.5 line-clamp-2 font-semibold leading-relaxed text-muted" dir="rtl">{pack.blurb}</p>
              <span className="chip mt-3">🚌 {pack.categories.length} {t('packs.categories')}</span>
            </article>
          ))}
          {content.triviaPacks.map((pack) => (
            <article key={pack.id} className="card card-hover w-64 shrink-0 p-5">
              <div className="text-4xl" aria-hidden="true">{pack.emoji}</div>
              <h3 className="mt-2 text-xl font-black text-ink" dir="rtl">{pack.name}</h3>
              <p className="mt-1.5 line-clamp-2 font-semibold leading-relaxed text-muted" dir="rtl">{pack.blurb}</p>
              <span className="chip mt-3">🧠 {pack.questions.length} {t('packs.questions')}</span>
            </article>
          ))}
        </div>
      </section>

      {/* Mini demo */}
      <section className="py-10 pb-16">
        <h2 className="text-center text-3xl font-black text-ink sm:text-4xl">{t('demo.title')}</h2>
        <p className="mx-auto mt-2 max-w-xl text-center font-semibold text-muted">{t('demo.sub')}</p>
        <div className="mt-8">
          <MiniDemo />
        </div>
      </section>
    </main>
  );
}

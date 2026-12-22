'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLang } from '@/lib/i18n';
import { useAuth } from '@/lib/auth-context';
import { useCentralLoginUrl } from '@/lib/use-central-login-url';
import { useAvatarSeeds } from '@/lib/use-avatar-seeds';
import { hueFromSeed } from '@/lib/engine';
import { Avatar } from '@/components/shared/Avatar';
import { LogoFull } from '@/components/shared/Logo';

export function Navbar() {
  const { t, lang, toggleLang } = useLang();
  const { user, signOut } = useAuth();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  // Sign-in lives on the central accounts page; come back to this page.
  const centralSignInHref = useCentralLoginUrl(lang, pathname || '/');
  const avatarSeeds = useAvatarSeeds(user ? [user.id] : []);

  const links = [
    { id: 'modes', href: '/#modes', label: t('nav.modes') },
    { id: 'how', href: '/how-to-play', label: t('nav.how') },
    { id: 'packs', href: '/#packs', label: t('nav.packs') },
    { id: 'solo', href: '/solo', label: t('nav.solo') },
    { id: 'local', href: '/local', label: t('nav.local') },
  ];

  const isActive = (href: string) => href !== '/#modes' && href !== '/#packs' && pathname === href;

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-line/70 bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <Link href="/" aria-label="الصحاب Party" onClick={() => setMenuOpen(false)}>
          <LogoFull iconSize={46} />
        </Link>

        <nav className="hidden items-center gap-6 md:flex" aria-label="Main">
          {links.map((link) => (
            <Link
              key={link.id}
              href={link.href}
              className={`font-bold transition-colors ${isActive(link.href) ? 'text-teal' : 'text-muted hover:text-ink'}`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="lang-toggle"
            onClick={toggleLang}
            aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
            className="chip min-h-[44px] px-3.5 hover:border-teal/60"
          >
            {lang === 'ar' ? 'EN' : 'عربي'}
          </button>
          {user ? (
            <>
              <Link href="/profile" className="btn-ghost hidden min-h-[44px] items-center gap-2 px-4 py-2 sm:inline-flex">
                <Avatar name={user.displayName} hue={hueFromSeed(user.displayName)} size={26} seed={avatarSeeds[user.id]} />
                {t('nav.profile')}
              </Link>
              <button type="button" onClick={() => void signOut()} className="btn-ghost hidden min-h-[44px] px-4 py-2 sm:inline-flex">
                {t('nav.logout')}
              </button>
            </>
          ) : (
            <a href={centralSignInHref} className="btn-ghost hidden min-h-[44px] px-4 py-2 sm:inline-flex">
              {t('nav.login')}
            </a>
          )}
          <Link href="/modes" className="btn-primary hidden min-h-[44px] px-5 py-2 sm:inline-flex">
            {t('nav.playNow')}
          </Link>
          <button
            type="button"
            aria-label={t('nav.menu')}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className="chip min-h-[44px] min-w-[44px] justify-center md:hidden"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav className="border-t border-line/70 bg-bg/95 px-4 py-3 md:hidden" aria-label="Mobile">
          <div className="flex flex-col gap-1">
            {links.map((link) => (
              <Link
                key={link.id}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-xl px-3 py-3 font-bold text-ink hover:bg-card2"
              >
                {link.label}
              </Link>
            ))}
            {user ? (
              <>
                <Link href="/profile" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-3 font-bold text-ink hover:bg-card2">
                  {t('nav.profile')}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void signOut();
                  }}
                  className="rounded-xl px-3 py-3 text-start font-bold text-coral hover:bg-card2"
                >
                  {t('nav.logout')}
                </button>
              </>
            ) : (
              <a href={centralSignInHref} onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-3 font-bold text-ink hover:bg-card2">
                {t('nav.login')}
              </a>
            )}
            <Link href="/modes" onClick={() => setMenuOpen(false)} className="btn-primary mt-2">
              {t('nav.playNow')}
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

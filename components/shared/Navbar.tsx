/* Navbar component for Elso7ab Party.
 * Contains:
 * - Logo (full lockup, links to home)
 * - Nav links (الأوضاع، إزاي تلعب، الباكات)
 * - EN/AR toggle button
 * - Primary CTA (العب دلوقti) — for landing only, hides on /play
 *
 * The toggle switches the <html dir> attribute and a small
 * class-based styling hook so all components can react to `dir="ltr"` / `dir="rtl"`.
 */

'use client';

import { useState, useEffect } from 'react';
import { LogoFull } from '@/components/shared/Logo';

/** The current UI language. Persists in localStorage. */
const STORAGE_KEY = 'elso7ab-lang';

export function useLang(): ['ar' | 'en', (lang: 'ar' | 'en') => void] {
  const [lang, setLang] = useState<'ar' | 'en'>(() => {
    const stored = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : 'ar';
    return stored === 'en' ? 'en' : 'ar';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    root.setAttribute('lang', lang);
    localStorage.setItem(STORAGE_KEY, lang);
    setLang(lang);
  }, [lang]);

  const toggle = (newLang: 'ar' | 'en') => setLang(newLang);

  return [lang, toggle];
}

export interface NavLink {
  id: string;
  href: string;
  label: string;
}

export function Navbar({
  showCTA = false,
}: { showCTA?: boolean } = {}) {
  const [lang, toggleLang] = useLang();

  const links: NavLink[] = [
    { id: 'nav-home', href: '/', label: 'الأوضاع' },
    { id: 'nav-how-to', href: '/how-to-play', label: 'ezay tela3' },
    { id: 'nav-packs', href: '/', label: 'الباكات' },
  ];

  return (
    <nav
      className="border-b border-gray-700/40 bg-gray-900/80 backdrop-blur-md fixed top-0 left-0 right-0 z-50"
      style={{ backgroundColor: 'rgba(10, 14, 26, 0.8)' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
        <LogoFull size={48} />

        {/* Desktop nav links (show on larger screens) */}
        <div className="hidden sm:block gap-8">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className={`text-gray-400 hover:text-teal-400 transition-colors font-medium ${showCTA && l.label === 'العب دلوقتي' ? 'text-white font-bold' : ''}`}
            >
              {l.label}
            </a>
          ))}
        </div>

        {/* Mobile nav + toggle (always visible) */}
        <div className="flex items-center gap-3">
          {/* EN/AR toggle */}
          <button
            onClick={() => toggleLang(lang === 'ar' ? 'en' : 'ar')}
            className={`px-3 py-1.5 text-sm text-gray-300 bg-gray-800 rounded-full hover:bg-gray-700 transition-colors ${lang === 'ar' ? 'rtl' : 'ltr'}`}
            aria-label={lang === 'ar' ? 'Switch to English' : 'Switch to Arabic'}
          >
            {lang === 'ar' ? 'EN' : 'AR'}
          </button>

          {/* CTA button (only on landing) */}
          {showCTA && (
            <button
              onClick={() => window.location.href = '/play'}
              className={`px-4 py-2 bg-teal-600 text-white rounded-full hover:bg-teal-400 transition-colors font-semibold flex items-center gap-2`}
            >
              العب دلوقتي
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}

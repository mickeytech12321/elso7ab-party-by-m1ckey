/* Minimal landing page for Elso7ab Party.
 * "use client" directive because we use React hooks.
 * We'll iterate to add sections.
 */

'use client';

import { useState, useEffect } from 'react';
import { Navbar } from '@/components/shared/Navbar';

export default function Home() {
  // Inline lang toggle for now
  const [lang, setLang] = useState<'ar' | 'en'>('ar');

  // Persist and flip dir
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    root.setAttribute('lang', lang);
    localStorage.setItem('elso7ab-lang', lang);
  }, [lang]);

  return (
    <>
      <Navbar showCTA />
      <main className="min-h-screen bg-gray-950 text-gray-100 p-4 sm:p-6">
        <h1 className="text-5xl sm:text-6xl font-bold text-center mb-8">
          {lang === 'ar' ? 'الlemma أحلى لما نلعب' : 'Friends are better when we play'}
        </h1>
        <p className="text-2xl sm:text-3xl text-gray-300 max-w-2xl mx-auto mb-8">
          {lang === 'ar'
            ? 'منصة ألعاب شعبية مصرية'
            : 'Arabic party-game platform'}
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <button
            className="px-6 py-3 bg-teal-600 text-white rounded-full hover:bg-teal-400 transition-colors font-semibold"
            onClick={() => window.location.href = '/play'}
          >
            {lang === 'ar' ? 'اعمل أوضة والعب' : 'Create a room and play'}
          </button>
          <button
            className="px-6 py-3 bg-gray-700 text-white rounded-full hover:bg-gray-600 transition-colors font-semibold"
            onClick={() => window.location.href = '/solo'}
          >
            {lang === 'ar' ? 'جرّب لوحدك' : 'Try solo'}
          </button>
        </div>
      </main>
    </>
  );
}

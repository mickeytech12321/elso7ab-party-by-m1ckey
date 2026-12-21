'use client';

import { useMemo, useState } from 'react';
import { useLang } from '@/lib/i18n';
import { drawLetter, scoreAutobusRound } from '@/lib/engine';
import { isFilled } from '@/lib/normalize';
import type { AutobusCategory } from '@/lib/types';

const DEMO_CATEGORIES: AutobusCategory[] = [
  { id: 'demo-animal', name: 'حيوان', emoji: '🐕', group: 'animal' },
  { id: 'demo-country', name: 'بلد', emoji: '🌍', group: 'country' },
  { id: 'demo-food', name: 'أكلة', emoji: '🍲', group: 'food' },
];

const DEMO_LETTERS = ['م', 'س', 'ك', 'ع', 'ن', 'ب', 'ح', 'ر'];

export function MiniDemo() {
  const { t } = useLang();
  const [letter, setLetter] = useState('م');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<number | null>(null);

  const filledCount = useMemo(
    () => DEMO_CATEGORIES.filter((c) => isFilled(answers[c.id] ?? '')).length,
    [answers],
  );

  const newLetter = () => {
    const next = drawLetter(false, [letter]);
    setLetter(DEMO_LETTERS.includes(next) ? next : DEMO_LETTERS[Math.floor(Math.random() * DEMO_LETTERS.length)] ?? 'م');
    setAnswers({});
    setResult(null);
  };

  const check = () => {
    const scored = scoreAutobusRound({ demo: answers }, DEMO_CATEGORIES, letter);
    setResult(scored.totals.demo ?? 0);
  };

  const max = DEMO_CATEGORIES.length * 10;
  const verdicts = result !== null ? scoreAutobusRound({ demo: answers }, DEMO_CATEGORIES, letter).verdicts.demo ?? {} : {};

  return (
    <div className="card mx-auto w-full max-w-xl p-5 sm:p-7">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-muted">{t('demo.letter')}</span>
          <span className="animate-pop flex h-14 w-14 items-center justify-center rounded-2xl bg-teal text-3xl font-black text-[#06231f]" key={letter}>
            {letter}
          </span>
        </div>
        <button type="button" onClick={newLetter} className="btn-ghost min-h-[44px] px-4 py-2 text-sm">
          🔀 {t('demo.newLetter')}
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {DEMO_CATEGORIES.map((cat) => {
          const verdict = verdicts[cat.id];
          return (
            <div key={cat.id}>
              <label htmlFor={`demo-${cat.id}`} className="mb-1.5 flex items-center gap-2 font-bold text-ink">
                <span aria-hidden="true">{cat.emoji}</span> {cat.name}
                {result !== null && (
                  <span className={`chip text-xs ${verdict === 'unique' ? 'border-teal/50 text-teal' : 'border-coral/50 text-coral'}`}>
                    {verdict === 'unique' ? `+10 ${t('game.unique')}` : verdict === 'empty' ? t('game.empty') : t('game.wrongLetter')}
                  </span>
                )}
              </label>
              <input
                id={`demo-${cat.id}`}
                className="input"
                dir="rtl"
                placeholder={t('demo.placeholder')}
                value={answers[cat.id] ?? ''}
                onChange={(e) => {
                  setAnswers((prev) => ({ ...prev, [cat.id]: e.target.value }));
                  setResult(null);
                }}
                autoComplete="off"
              />
            </div>
          );
        })}
      </div>

      {result === null ? (
        <button type="button" onClick={check} disabled={filledCount === 0} className="btn-primary mt-5 w-full">
          {t('demo.check')} ({filledCount}/{DEMO_CATEGORIES.length})
        </button>
      ) : (
        <div className="animate-pop mt-5 text-center">
          <p className="text-3xl font-black text-ink">
            {t('demo.score')}: <span className="text-teal">{result}</span> {t('demo.of')} {max}
          </p>
          <p className="mt-1 font-bold text-muted">
            {result === max ? t('demo.good') : result >= 20 ? t('demo.mid') : t('demo.low')}
          </p>
          <button type="button" onClick={newLetter} className="btn-amber mt-4">
            {t('demo.tryAgain')}
          </button>
        </div>
      )}
    </div>
  );
}

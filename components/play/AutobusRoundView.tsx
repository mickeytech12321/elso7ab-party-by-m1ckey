'use client';

import { useEffect, useRef, useState } from 'react';
import { useLang } from '@/lib/i18n';
import type { RoomState } from '@/lib/protocol';
import { isFilled } from '@/lib/normalize';
import { Avatar } from '@/components/shared/Avatar';
import { TimerBar } from '@/components/shared/TimerBar';
import { useAvatarSeeds } from '@/lib/use-avatar-seeds';

export function AutobusRoundView({
  state,
  onSubmitAnswers,
  onPressComplete,
}: {
  state: RoomState;
  onSubmitAnswers: (answers: Record<string, string>) => void;
  onPressComplete: () => void;
}) {
  const { t } = useLang();
  const avatarSeeds = useAvatarSeeds(state.players.map((p) => p.id));
  const categories = state.round.categories ?? [];
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const roundKey = `${state.matchId}-${state.round.index}`;
  const [activeRound, setActiveRound] = useState(roundKey);
  const debounceRef = useRef<number | null>(null);

  if (activeRound !== roundKey) {
    setActiveRound(roundKey);
    setAnswers({});
  }

  const filledCount = categories.filter((c) => isFilled(answers[c.id] ?? '')).length;
  const allFilled = categories.length > 0 && filledCount === categories.length;
  const isGrace = state.phase === 'grace';
  const totalSeconds = isGrace ? state.settings.graceSeconds : state.settings.roundSeconds;

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const update = (categoryId: string, value: string) => {
    const next = { ...answers, [categoryId]: value };
    setAnswers(next);
    if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => onSubmitAnswers(next), 350);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-black text-muted">
            {t('game.round')} {state.round.index} {t('game.of')} {state.round.total}
          </p>
          <div className="flex items-center gap-2.5">
            <span className="font-bold text-muted">{t('game.letter')}</span>
            <span className="animate-pop flex h-16 w-16 items-center justify-center rounded-3xl bg-teal text-4xl font-black text-[#06231f]">
              {state.round.letter}
            </span>
          </div>
          <span className="chip">{filledCount}/{categories.length} {t('game.filled')}</span>
        </div>
        <div className="mt-4">
          <TimerBar endsAt={state.round.endsAt} totalSeconds={totalSeconds} />
        </div>
        {isGrace && (
          <p className="animate-pulse-soft mt-3 rounded-2xl bg-coral/15 px-4 py-2.5 text-center font-black text-coral">
            ⏰ {t('game.grace')}
          </p>
        )}
      </div>

      <div className="card p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          {categories.map((cat) => (
            <div key={cat.id}>
              <label htmlFor={`ans-${cat.id}`} className="mb-1.5 flex items-center gap-2 font-bold text-ink">
                <span aria-hidden="true">{cat.emoji}</span>
                <span dir="rtl">{cat.name}</span>
                {isFilled(answers[cat.id] ?? '') && <span className="text-teal" aria-hidden="true">✓</span>}
              </label>
              <input
                id={`ans-${cat.id}`}
                data-testid={`autobus-answer-${cat.id}`}
                className="input"
                dir="rtl"
                placeholder={t('demo.placeholder')}
                value={answers[cat.id] ?? ''}
                onChange={(e) => update(cat.id, e.target.value)}
                autoComplete="off"
                autoCapitalize="off"
              />
            </div>
          ))}
        </div>
        <button
          type="button"
          data-testid="press-complete"
          onClick={() => {
            onSubmitAnswers(answers);
            onPressComplete();
          }}
          disabled={!allFilled || isGrace}
          className="btn-amber mt-5 w-full text-lg"
        >
          🚌 {t('game.pressComplete')}
        </button>
        {!allFilled && <p className="mt-2 text-center text-sm font-semibold text-muted">{t('game.pressHint')}</p>}
      </div>

      <div className="card p-4 sm:p-5">
        <ul className="flex flex-wrap gap-2">
          {state.players.map((player) => (
            <li key={player.id} className="chip min-h-[40px]">
              <Avatar name={player.displayName} hue={player.hue} size={24} seed={avatarSeeds[player.id]} />
              <span className="max-w-[120px] truncate">{player.displayName}</span>
              {player.status === 'waiting' ? (
                <span className="text-amber">⏳ {t('game.waitingBadge')}</span>
              ) : (
                <span className={player.submitted ? 'text-teal' : 'text-muted'}>
                  {player.submitted ? `✓ ${t('game.submitted')}` : t('game.thinking')}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

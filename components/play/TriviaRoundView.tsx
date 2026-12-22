'use client';

import { useState } from 'react';
import { useLang } from '@/lib/i18n';
import type { RoomState } from '@/lib/protocol';
import { Avatar } from '@/components/shared/Avatar';
import { TimerBar } from '@/components/shared/TimerBar';
import { useAvatarSeeds } from '@/lib/use-avatar-seeds';

export function TriviaRoundView({
  state,
  onSubmit,
}: {
  state: RoomState;
  onSubmit: (answer: string, wager: number) => void;
}) {
  const { t } = useLang();
  const avatarSeeds = useAvatarSeeds(state.players.map((p) => p.id));
  const [answer, setAnswer] = useState('');
  const [wager, setWager] = useState(5);
  const [submitted, setSubmitted] = useState(false);
  const questionKey = `${state.matchId}-${state.round.index}`;
  const [activeQuestion, setActiveQuestion] = useState(questionKey);

  if (activeQuestion !== questionKey) {
    setActiveQuestion(questionKey);
    setAnswer('');
    setWager(5);
    setSubmitted(false);
  }

  const submit = () => {
    onSubmit(answer.trim(), state.settings.wagerEnabled ? wager : 1);
    setSubmitted(true);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-5 sm:p-6">
        <p className="font-black text-muted">
          {t('game.question')} {state.round.index} {t('game.of')} {state.round.total}
        </p>
        <h2 className="mt-3 text-2xl font-black leading-relaxed text-ink sm:text-3xl" dir="rtl">
          {state.round.question?.text}
        </h2>
        <div className="mt-4">
          <TimerBar endsAt={state.round.endsAt} totalSeconds={state.settings.triviaSeconds} />
        </div>
      </div>

      <div className="card p-5 sm:p-6">
        <label htmlFor="trivia-answer" className="mb-2 block font-bold text-ink">{t('game.yourAnswer')}</label>
        <input
          id="trivia-answer"
          data-testid="trivia-answer"
          className="input text-lg"
          dir="rtl"
          placeholder={t('demo.placeholder')}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && answer.trim()) submit();
          }}
          autoComplete="off"
        />
        {state.settings.wagerEnabled && (
          <div className="mt-5">
            <p className="mb-2 font-bold text-ink">🎲 {t('game.wagerQ')}</p>
            <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label={t('game.wagerQ')}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={wager === n}
                  data-testid={`wager-${n}`}
                  onClick={() => setWager(n)}
                  className={`min-h-[48px] rounded-2xl border text-lg font-black transition-colors ${wager === n ? 'border-amber bg-amber text-[#3a2503]' : 'border-line bg-card2 text-muted hover:text-ink'}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}
        <button
          type="button"
          data-testid="submit-trivia"
          onClick={submit}
          disabled={!answer.trim()}
          className="btn-primary mt-5 w-full text-lg"
        >
          {t('game.submit')}
        </button>
        {submitted && (
          <p className="mt-3 rounded-2xl bg-teal/10 px-4 py-2.5 text-center font-bold text-teal">✅ {t('game.submittedOk')}</p>
        )}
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

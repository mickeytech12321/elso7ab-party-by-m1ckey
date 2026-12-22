'use client';

import { useLang } from '@/lib/i18n';
import type { RoomState } from '@/lib/protocol';
import { Avatar } from '@/components/shared/Avatar';
import { Leaderboard } from '@/components/shared/Leaderboard';
import { TimerBar } from '@/components/shared/TimerBar';
import { useAvatarSeeds } from '@/lib/use-avatar-seeds';

/**
 * Shown to a player who joined mid-match: they spectate the current round
 * and become active automatically from the next round (or the rematch).
 */
export function WaitingView({
  state,
  onLeave,
}: {
  state: RoomState;
  onLeave: () => void;
}) {
  const { t } = useLang();
  const avatarSeeds = useAvatarSeeds(state.players.map((p) => p.id));
  const finished = state.phase === 'finished';
  const isAutobus = state.settings.mode === 'autobus';
  const totalSeconds = state.phase === 'grace' ? state.settings.graceSeconds : isAutobus ? state.settings.roundSeconds : state.settings.triviaSeconds;

  return (
    <div className="animate-pop flex flex-col gap-4" data-testid="waiting-screen">
      <div className="card p-6 text-center sm:p-8">
        <p className="animate-pulse-soft text-5xl" aria-hidden="true">⏳</p>
        <h2 className="mt-3 text-2xl font-black text-ink sm:text-3xl">
          {finished ? t('game.waitingFinalTitle') : t('game.waitingTitle')}
        </h2>
        <p className="mx-auto mt-2 max-w-md font-bold leading-relaxed text-teal">
          {finished ? t('game.waitingFinalDesc') : t('game.waitingDesc')}
        </p>

        {!finished && (
          <div className="mx-auto mt-5 max-w-md text-start">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-black text-muted">
                {isAutobus ? t('game.round') : t('game.question')} {state.round.index} {t('game.of')} {state.round.total}
              </p>
              {isAutobus && state.round.letter && (
                <span className="flex items-center gap-2">
                  <span className="font-bold text-muted">{t('game.letter')}</span>
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal text-2xl font-black text-[#06231f]">
                    {state.round.letter}
                  </span>
                </span>
              )}
            </div>
            {!isAutobus && state.round.question && (
              <p className="mt-3 rounded-2xl bg-card2/70 px-4 py-3 text-lg font-black leading-relaxed text-ink" dir="rtl">
                {state.round.question.text}
              </p>
            )}
            {(state.phase === 'playing' || state.phase === 'grace') && (
              <div className="mt-3">
                <TimerBar endsAt={state.round.endsAt} totalSeconds={totalSeconds} />
              </div>
            )}
            {state.phase === 'reveal' && (
              <p className="animate-pulse-soft mt-3 rounded-2xl bg-amber/10 px-4 py-2.5 text-center font-bold text-amber">
                {t('game.waitingReveal')}
              </p>
            )}
          </div>
        )}
      </div>

      <Leaderboard
        selfId={state.selfId}
        entries={state.players.map((p) => ({
          playerId: p.id,
          displayName: p.displayName,
          score: p.score,
          hue: p.hue,
          seed: avatarSeeds[p.id],
          waiting: p.status === 'waiting',
        }))}
      />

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

      <button type="button" onClick={onLeave} className="btn-ghost mx-auto min-h-[44px] px-5 py-2 text-coral">
        {t('lobby.leave')}
      </button>
    </div>
  );
}

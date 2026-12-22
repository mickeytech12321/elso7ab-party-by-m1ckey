'use client';

import { useLang, type TKey } from '@/lib/i18n';
import type { AutobusVerdict, RoomState } from '@/lib/protocol';
import { Avatar } from '@/components/shared/Avatar';
import { Leaderboard } from '@/components/shared/Leaderboard';
import { useAvatarSeeds } from '@/lib/use-avatar-seeds';

const VERDICT_LABEL: Record<AutobusVerdict, TKey> = {
  unique: 'game.unique',
  duplicate: 'game.duplicate',
  'wrong-letter': 'game.wrongLetter',
  invalid: 'game.invalid',
  empty: 'game.empty',
};

const VERDICT_POINTS: Record<AutobusVerdict, number> = {
  unique: 10,
  duplicate: 5,
  'wrong-letter': 0,
  invalid: 0,
  empty: 0,
};

function verdictClasses(verdict: AutobusVerdict): string {
  if (verdict === 'unique') return 'border-teal/50 text-teal';
  if (verdict === 'duplicate') return 'border-amber/50 text-amber';
  return 'border-coral/50 text-coral';
}

export function RevealView({
  state,
  onOverride,
  onNextRound,
}: {
  state: RoomState;
  onOverride: (playerId: string, categoryId: string | undefined, valid: boolean) => void;
  onNextRound: () => void;
}) {
  const { t } = useLang();
  const avatarSeeds = useAvatarSeeds(state.players.map((p) => p.id));
  const isHost = state.hostId === state.selfId;
  const reveal = state.reveal;
  if (!reveal) return null;
  const isLastRound = state.round.index >= state.round.total;
  const playerById = new Map(state.players.map((p) => [p.id, p]));

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-5 sm:p-6">
        <h2 className="text-2xl font-black text-ink">
          {state.settings.mode === 'autobus'
            ? `${t('game.reveal')} — ${t('game.round')} ${state.round.index} (${state.round.letter ?? ''})`
            : `${t('game.reveal')} — ${t('game.question')} ${state.round.index}`}
        </h2>
        {state.settings.mode === 'trivia' && reveal.correctAnswer && (
          <p className="mt-3 rounded-2xl bg-teal/10 px-4 py-3 text-center text-lg font-black text-teal">
            {t('game.correctAnswer')}: <span dir="rtl">{reveal.correctAnswer}</span>
          </p>
        )}
        {isHost && (
          <p className="mt-3 rounded-2xl bg-amber/10 px-4 py-2.5 text-center font-bold text-amber">
            👑 {t('game.hostOverrideHint')}
          </p>
        )}
        {state.settings.mode === 'autobus' && reveal.judge?.usedAi && (
          <p className="mt-3 text-center">
            <span className="chip border-teal/50 text-xs text-teal">{t('game.aiJudged')}</span>
          </p>
        )}

        {state.settings.mode === 'autobus' ? (
          <div className="mt-5 flex flex-col gap-5">
            {(state.round.categories ?? []).map((cat) => (
              <div key={cat.id}>
                <h3 className="mb-2 font-black text-ink">
                  <span aria-hidden="true">{cat.emoji}</span> <span dir="rtl">{cat.name}</span>
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {state.players.map((player) => {
                    const result = reveal.results[player.id];
                    const answer = result?.answers?.[cat.id] ?? '';
                    const verdict = result?.verdicts?.[cat.id] ?? 'empty';
                    const valid = verdict === 'unique' || verdict === 'duplicate';
                    if (player.status === 'waiting') {
                      return (
                        <li key={player.id} className="flex items-center gap-2.5 rounded-xl bg-card2/70 px-3 py-2">
                          <Avatar name={player.displayName} hue={player.hue} size={30} seed={avatarSeeds[player.id]} />
                          <span className="w-24 shrink-0 truncate text-sm font-bold text-muted">{player.displayName}</span>
                          <span className="chip border-amber/50 text-xs text-amber">⏳ {t('game.waitingBadge')}</span>
                        </li>
                      );
                    }
                    return (
                      <li key={player.id} className="flex items-center gap-2.5 rounded-xl bg-card2/70 px-3 py-2">
                        <Avatar name={player.displayName} hue={player.hue} size={30} seed={avatarSeeds[player.id]} />
                        <span className="w-24 shrink-0 truncate text-sm font-bold text-muted">{player.displayName}</span>
                        <span className="flex-1">
                          {isHost ? (
                            <button
                              type="button"
                              data-testid="host-override"
                              data-player-id={player.id}
                              data-category-id={cat.id}
                              onClick={() => onOverride(player.id, cat.id, !valid)}
                              className="min-h-[40px] w-full rounded-lg px-2 text-start font-bold text-ink underline decoration-dotted underline-offset-4 hover:bg-card"
                              dir="rtl"
                            >
                              {answer || t('game.noAnswer')}
                            </button>
                          ) : (
                            <span className="block px-2 font-bold text-ink" dir="rtl">{answer || t('game.noAnswer')}</span>
                          )}
                          {(() => {
                            const reason = result?.reasons?.[cat.id];
                            const canonical = result?.canonicals?.[cat.id];
                            const countedAs = valid && canonical && answer && canonical !== answer
                              ? `${t('game.countedAs')}: ${canonical}` : null;
                            const note = !valid && reason ? reason : countedAs;
                            return note ? (
                              <span data-testid="judge-reason" className="block px-2 text-xs font-bold text-muted" dir="rtl">{note}</span>
                            ) : null;
                          })()}
                        </span>
                        <span className={`chip text-xs ${verdictClasses(verdict)}`}>
                          {t(VERDICT_LABEL[verdict])} · {VERDICT_POINTS[verdict]}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <ul className="mt-5 flex flex-col gap-2">
            {state.players.map((player) => {
              const result = reveal.results[player.id];
              const correct = result?.correct === true;
              if (player.status === 'waiting') {
                return (
                  <li key={player.id} className="flex items-center gap-2.5 rounded-xl bg-card2/70 px-3 py-2.5">
                    <Avatar name={player.displayName} hue={player.hue} size={34} seed={avatarSeeds[player.id]} />
                    <span className="w-24 shrink-0 truncate text-sm font-bold text-muted">{player.displayName}</span>
                    <span className="chip border-amber/50 text-xs text-amber">⏳ {t('game.waitingBadge')}</span>
                  </li>
                );
              }
              return (
                <li key={player.id} className="flex items-center gap-2.5 rounded-xl bg-card2/70 px-3 py-2.5">
                  <Avatar name={player.displayName} hue={player.hue} size={34} seed={avatarSeeds[player.id]} />
                  <span className="w-24 shrink-0 truncate text-sm font-bold text-muted">{player.displayName}</span>
                  {isHost ? (
                    <button
                      type="button"
                      data-testid="host-override"
                      data-player-id={player.id}
                      onClick={() => onOverride(player.id, undefined, !correct)}
                      className="min-h-[40px] flex-1 rounded-lg px-2 text-start font-bold text-ink underline decoration-dotted underline-offset-4 hover:bg-card"
                      dir="rtl"
                    >
                      {result?.answer || t('game.noAnswer')}
                    </button>
                  ) : (
                    <span className="flex-1 font-bold text-ink" dir="rtl">{result?.answer || t('game.noAnswer')}</span>
                  )}
                  <span className="chip text-xs">{t('game.wagerLabel')}: {result?.wager ?? 1}</span>
                  <span className={`chip text-xs ${correct ? 'border-teal/50 text-teal' : 'border-coral/50 text-coral'}`}>
                    {correct ? `✅ ${t('game.correct')}` : `❌ ${t('game.wrong')}`} · {(result?.points ?? 0) > 0 ? `+${result?.points}` : result?.points ?? 0}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Leaderboard
        selfId={state.selfId}
        entries={reveal.leaderboard.map((entry) => ({
          playerId: entry.playerId,
          displayName: entry.displayName,
          score: entry.score,
          hue: playerById.get(entry.playerId)?.hue,
          seed: avatarSeeds[entry.playerId],
          delta: reveal.results[entry.playerId]?.points,
          waiting: playerById.get(entry.playerId)?.status === 'waiting',
        }))}
      />

      {isHost ? (
        <button type="button" data-testid="next-round" onClick={onNextRound} className="btn-primary w-full text-lg">
          {isLastRound ? `🏆 ${t('game.finish')}` : `➡️ ${t('game.nextRound')}`}
        </button>
      ) : (
        <p className="rounded-full bg-card2 px-4 py-3 text-center font-bold text-muted">{t('game.waitHostNext')}</p>
      )}
    </div>
  );
}

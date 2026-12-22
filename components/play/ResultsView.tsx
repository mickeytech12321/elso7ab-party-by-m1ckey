'use client';

import { useLang } from '@/lib/i18n';
import type { RoomState } from '@/lib/protocol';
import { Avatar } from '@/components/shared/Avatar';
import { Leaderboard } from '@/components/shared/Leaderboard';
import { useAvatarSeeds } from '@/lib/use-avatar-seeds';

const CONFETTI = [
  { left: '8%', color: '#2DD4BF', delay: '0s' },
  { left: '18%', color: '#FBBF24', delay: '0.3s' },
  { left: '30%', color: '#FB7185', delay: '0.1s' },
  { left: '44%', color: '#A78BFA', delay: '0.5s' },
  { left: '56%', color: '#2DD4BF', delay: '0.2s' },
  { left: '68%', color: '#FBBF24', delay: '0.6s' },
  { left: '80%', color: '#FB7185', delay: '0.15s' },
  { left: '90%', color: '#5EEAD4', delay: '0.45s' },
] as const;

export function ResultsView({
  state,
  onRematch,
  onChangeSettings,
  onLeave,
}: {
  state: RoomState;
  onRematch: () => void;
  onChangeSettings: () => void;
  onLeave: () => void;
}) {
  const { t } = useLang();
  const avatarSeeds = useAvatarSeeds(state.players.map((p) => p.id));
  const isHost = state.hostId === state.selfId;
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  const winner = sorted.find((p) => p.id === state.winnerId) ?? sorted[0];
  // The podium is for players who actually played; waiting players join the rematch.
  const podium = sorted.filter((p) => p.status !== 'waiting').slice(0, 3);
  const podiumOrder = podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium;
  const heights = ['h-20', 'h-28', 'h-14'];

  return (
    <div className="relative flex flex-col gap-4" data-testid="final-results">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-0" aria-hidden="true">
        {CONFETTI.map((piece, i) => (
          <span
            key={i}
            className="confetti-piece absolute top-0 inline-block h-3 w-2 rounded-sm"
            style={{ left: piece.left, backgroundColor: piece.color, animationDelay: piece.delay }}
          />
        ))}
      </div>

      <div className="card p-6 text-center sm:p-8">
        <p className="text-5xl" aria-hidden="true">🏆</p>
        <h2 className="mt-2 text-3xl font-black text-ink">{t('game.results')}</h2>
        {winner && (
          <p className="mt-2 text-xl font-black text-amber">
            {t('game.winner')}: {winner.displayName} 🎉
          </p>
        )}
        <div className="mx-auto mt-8 flex max-w-md items-end justify-center gap-3">
          {podiumOrder.map((player, i) => {
            if (!player) return null;
            const rank = sorted.indexOf(player) + 1;
            return (
              <div key={player.id} className="flex w-24 flex-col items-center gap-2">
                <Avatar name={player.displayName} hue={player.hue} size={rank === 1 ? 64 : 50} seed={avatarSeeds[player.id]} />
                <p className="w-full truncate text-center font-black text-ink">{player.displayName}</p>
                <p className="font-black tabular-nums text-teal">{player.score}</p>
                <div className={`flex w-full items-start justify-center rounded-t-2xl pt-2 text-2xl font-black ${heights[i] ?? 'h-14'} ${rank === 1 ? 'bg-amber/80 text-[#3a2503]' : 'bg-card2 text-muted'}`}>
                  {rank}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Leaderboard
        selfId={state.selfId}
        entries={sorted.map((p) => ({ playerId: p.id, displayName: p.displayName, score: p.score, hue: p.hue, seed: avatarSeeds[p.id], waiting: p.status === 'waiting' }))}
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        {isHost ? (
          <>
            <button type="button" data-testid="rematch" onClick={onRematch} className="btn-primary flex-1 text-lg">
              🔄 {t('game.rematch')}
            </button>
            <button type="button" onClick={onChangeSettings} className="btn-ghost flex-1">
              ⚙️ {t('game.changeSettings')}
            </button>
          </>
        ) : (
          <>
            <p className="flex flex-1 items-center justify-center rounded-full bg-card2 px-4 py-3 font-bold text-muted">
              {t('game.waitHostNext')}
            </p>
            <button type="button" onClick={onLeave} className="btn-ghost flex-1">
              {t('lobby.leave')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

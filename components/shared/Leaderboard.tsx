'use client';

import { useLang } from '@/lib/i18n';
import { Avatar } from '@/components/shared/Avatar';
import { hueFromSeed } from '@/lib/engine';

export interface LeaderboardEntry {
  playerId: string;
  displayName: string;
  score: number;
  hue?: number;
  seed?: string | null;
  delta?: number;
  waiting?: boolean;
}

export function Leaderboard({ entries, selfId }: { entries: LeaderboardEntry[]; selfId?: string }) {
  const { t } = useLang();
  const sorted = [...entries].sort((a, b) => b.score - a.score);
  const medals = ['🥇', '🥈', '🥉'];
  return (
    <div className="card p-4 sm:p-5" data-testid="leaderboard">
      <h3 className="mb-3 text-lg font-black text-ink">🏆 {t('game.leaderboard')}</h3>
      <ol className="flex flex-col gap-2">
        {sorted.map((entry, i) => (
          <li
            key={entry.playerId}
            className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${entry.playerId === selfId ? 'bg-teal/10 ring-1 ring-teal/40' : 'bg-card2/70'}`}
          >
            <span className="w-8 text-center text-lg" aria-hidden="true">{medals[i] ?? `#${i + 1}`}</span>
            <Avatar name={entry.displayName} hue={entry.hue ?? hueFromSeed(entry.displayName)} size={36} seed={entry.seed} />
            <span className="min-w-0 flex-1 truncate font-bold text-ink">
              {entry.displayName}
              {entry.playerId === selfId && <span className="ms-1.5 text-xs font-bold text-teal">({t('lobby.you')})</span>}
              {entry.waiting && <span className="chip ms-2 border-amber/50 text-xs text-amber">⏳ {t('game.waitingBadge')}</span>}
            </span>
            {entry.delta !== undefined && entry.delta !== 0 && (
              <span className={`animate-score text-sm font-black ${entry.delta > 0 ? 'text-teal' : 'text-coral'}`}>
                {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
              </span>
            )}
            <span className="text-lg font-black tabular-nums text-ink">{entry.score}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

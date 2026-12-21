'use client';

import { useEffect, useState } from 'react';
import { useLang } from '@/lib/i18n';

/** Display-only countdown derived from a server endsAt timestamp. */
export function useCountdown(endsAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [endsAt]);
  if (!endsAt) return 0;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function TimerBar({ endsAt, totalSeconds }: { endsAt: number; totalSeconds: number }) {
  const { t } = useLang();
  const remaining = useCountdown(endsAt);
  const pct = totalSeconds > 0 ? Math.min(100, Math.max(0, (remaining / totalSeconds) * 100)) : 0;
  const danger = remaining <= 10 && endsAt > 0;
  return (
    <div className="w-full" role="timer" aria-label={`${t('game.timeLeft')}: ${remaining}`}>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-sm font-bold text-muted">{t('game.timeLeft')}</span>
        <span className={`text-lg font-black tabular-nums ${danger ? 'animate-danger text-coral' : 'text-ink'}`}>
          {remaining} {t('common.seconds')}
        </span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-card2" dir="ltr">
        <div
          className={`h-full rounded-full transition-[width] duration-200 ${danger ? 'bg-coral' : 'bg-gradient-to-r from-teal to-amber'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

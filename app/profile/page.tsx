'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLang } from '@/lib/i18n';
import { useAuth } from '@/lib/auth-context';
import { bundledContent } from '@/lib/content';
import { hueFromSeed } from '@/lib/engine';
import { loadLocalMatches, loadOnlineStats, loadSoloBests, type OnlineStats } from '@/lib/persistence';
import { Avatar } from '@/components/shared/Avatar';
import { useCentralLoginUrl } from '@/lib/use-central-login-url';
import { useAvatarSeeds } from '@/lib/use-avatar-seeds';

export default function ProfilePage() {
  const { t, lang } = useLang();
  const { user, loading, configured } = useAuth();
  const centralSignInHref = useCentralLoginUrl(lang, '/profile');
  const avatarSeeds = useAvatarSeeds(user ? [user.id] : []);
  const [statsState, setStatsState] = useState<{ userId: string; stats: OnlineStats } | null>(null);
  const soloBests = loadSoloBests();
  const localMatches = loadLocalMatches();
  const content = bundledContent();
  const stats = user && statsState?.userId === user.id ? statsState.stats : null;
  const statsLoading = Boolean(user) && stats === null;

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadOnlineStats(user.id)
      .then((loaded) => {
        if (alive) setStatsState({ userId: user.id, stats: loaded });
      })
      .catch(() => {
        if (alive) setStatsState({ userId: user.id, stats: { games: 0, wins: 0, bestScore: 0, recent: [] } });
      });
    return () => {
      alive = false;
    };
  }, [user]);

  const packName = (packId: string): string => {
    const pack = [...content.autobusPacks, ...content.triviaPacks].find((p) => p.id === packId);
    return pack ? `${pack.emoji} ${pack.name}` : packId;
  };

  const modeName = (mode: string): string => (mode === 'trivia' ? t('modes.trivia.name') : t('modes.autobus.name'));

  if (loading) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="font-bold text-muted">{t('common.loading')}</p>
      </main>
    );
  }

  const localGames = localMatches.length;
  const games = (stats?.games ?? 0) + localGames;
  const wins = stats?.wins ?? 0;
  const best = Math.max(stats?.bestScore ?? 0, ...soloBests.map((b) => b.score), 0);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="card p-6 text-center sm:p-8">
        <div className="flex justify-center">
          <Avatar name={user?.displayName ?? '؟'} hue={hueFromSeed(user?.displayName ?? 'guest')} size={88} seed={user ? avatarSeeds[user.id] : undefined} />
        </div>
        <h1 className="mt-3 text-3xl font-black text-ink">{user?.displayName ?? t('profile.title')}</h1>
        {user?.email && <p className="mt-1 font-semibold text-muted" dir="ltr">{user.email}</p>}
        {!user && configured && (
          <>
            <p className="mt-3 font-semibold text-muted">{t('profile.loginPrompt')}</p>
            <a href={centralSignInHref} className="btn-primary mt-4">{t('nav.login')}</a>
          </>
        )}
        <div className="mx-auto mt-6 grid max-w-lg grid-cols-3 gap-3">
          <div className="rounded-2xl bg-card2 px-3 py-4">
            <p className="text-3xl font-black tabular-nums text-teal">{games}</p>
            <p className="mt-1 text-sm font-bold text-muted">{t('profile.games')}</p>
          </div>
          <div className="rounded-2xl bg-card2 px-3 py-4">
            <p className="text-3xl font-black tabular-nums text-amber">{wins}</p>
            <p className="mt-1 text-sm font-bold text-muted">{t('profile.wins')}</p>
          </div>
          <div className="rounded-2xl bg-card2 px-3 py-4">
            <p className="text-3xl font-black tabular-nums text-coral">{best}</p>
            <p className="mt-1 text-sm font-bold text-muted">{t('profile.best')}</p>
          </div>
        </div>
      </div>

      {soloBests.length > 0 && (
        <section className="card mt-4 p-5 sm:p-6">
          <h2 className="text-xl font-black text-ink">🎯 {t('profile.soloBests')}</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {soloBests.map((entry) => (
              <li key={`${entry.mode}-${entry.packId}`} className="flex items-center justify-between gap-3 rounded-xl bg-card2/70 px-3 py-2.5">
                <span className="font-bold text-ink">{modeName(entry.mode)} · <span dir="rtl">{packName(entry.packId)}</span></span>
                <span className="text-lg font-black tabular-nums text-teal">{entry.score}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card mt-4 p-5 sm:p-6">
        <h2 className="text-xl font-black text-ink">🕐 {t('profile.recent')}</h2>
        {statsLoading ? (
          <p className="mt-3 font-semibold text-muted">{t('common.loading')}</p>
        ) : stats && stats.recent.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-2">
            {stats.recent.map((match) => (
              <li key={match.matchId} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-card2/70 px-3 py-2.5">
                <span className="font-bold text-ink">{modeName(match.mode)}</span>
                <span className="font-semibold text-muted" dir="rtl">{packName(match.packId)}</span>
                <span className="chip text-xs">{t('profile.rank')}: #{match.rank}</span>
                {match.isWinner && <span className="chip border-amber/50 text-xs text-amber">🏆 {t('game.winner')}</span>}
                <span className="ms-auto text-lg font-black tabular-nums text-teal">{match.score}</span>
                {match.finishedAt && (
                  <span className="w-full text-xs font-semibold text-muted">
                    {new Date(match.finishedAt).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : localMatches.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-2">
            {localMatches.slice(0, 8).map((match) => (
              <li key={match.matchId} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-card2/70 px-3 py-2.5">
                <span className="font-bold text-ink">{modeName(match.mode)}</span>
                <span className="font-semibold text-muted" dir="rtl">{packName(match.packId)}</span>
                <span className="chip text-xs">{match.context === 'local' ? t('nav.local') : t('nav.playNow')}</span>
                <span className="ms-auto font-bold text-muted">{new Date(match.finishedAt).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US')}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-3 text-center">
            <p className="font-semibold text-muted">{t('profile.noMatches')}</p>
            <Link href="/play" className="btn-primary mt-4">{t('profile.playNow')}</Link>
          </div>
        )}
      </section>
    </main>
  );
}

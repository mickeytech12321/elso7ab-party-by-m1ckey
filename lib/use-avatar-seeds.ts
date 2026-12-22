'use client';

import { useEffect, useMemo, useState } from 'react';
import { getSupabase } from '@/lib/supabase';

/**
 * Shared profile-picture seeds by user id, fetched client-side from
 * `profiles.avatar_seed` (Question Roulette pilot pattern — no room
 * protocol change; Elso7ab player ids are Supabase user ids).
 * Results are cached per id for the tab session.
 */

const cache = new Map<string, string | null>();

export function useAvatarSeeds(
  userIds: string[],
): Record<string, string | null> {
  const idsKey = useMemo(
    () => [...new Set(userIds.filter(Boolean))].sort().join(','),
    [userIds],
  );
  const [fetched, setFetched] = useState<Record<string, string | null>>({});

  useEffect(() => {
    if (!idsKey) return;
    const missing = idsKey.split(',').filter((id) => !cache.has(id));
    if (!missing.length) return;

    const client = getSupabase();
    if (!client) return;
    let cancelled = false;
    void client
      .from('profiles')
      .select('id, avatar_seed')
      .in('id', missing)
      .then(({ data }) => {
        if (cancelled || !data) return;
        const next: Record<string, string | null> = {};
        for (const row of data as { id: string; avatar_seed: string | null }[]) {
          cache.set(row.id, row.avatar_seed ?? null);
          next[row.id] = row.avatar_seed ?? null;
        }
        // Ids with no profile row: remember the miss so we don't refetch.
        for (const id of missing) {
          if (!(id in next)) cache.set(id, null);
        }
        setFetched((prev) => ({ ...prev, ...next }));
      });
    return () => {
      cancelled = true;
    };
  }, [idsKey]);

  return useMemo(() => {
    const seeds: Record<string, string | null> = { ...fetched };
    if (idsKey) {
      for (const id of idsKey.split(',')) {
        if (!(id in seeds) && cache.has(id)) seeds[id] = cache.get(id) ?? null;
      }
    }
    return seeds;
  }, [idsKey, fetched]);
}

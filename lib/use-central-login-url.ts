'use client';

import { useSyncExternalStore } from 'react';
import {
  GAME_PUBLIC_ORIGIN,
  canonicalGameOrigin,
  centralLoginUrl,
} from '@/lib/central-auth';
import type { Lang } from '@/lib/types';

const subscribeNever = () => () => undefined;

/**
 * This deployment's canonical origin. Server/hydration render uses the
 * production origin so markup matches; after mount it is the real window
 * origin (canonicalized), so Vercel preview/branch-alias deployments
 * return to themselves instead of production.
 */
export function useCanonicalOrigin(): string {
  return useSyncExternalStore(
    subscribeNever,
    () => canonicalGameOrigin(window.location.origin),
    () => GAME_PUBLIC_ORIGIN,
  );
}

/** Central-login href for rendering (see useCanonicalOrigin). */
export function useCentralLoginUrl(lang: Lang, returnPath: string): string {
  const origin = useCanonicalOrigin();
  return centralLoginUrl(lang, returnPath, origin);
}

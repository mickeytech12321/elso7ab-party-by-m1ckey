'use client';

import { useState } from 'react';
import { profilePortraitUrl } from '@/lib/avatars';

/**
 * A player's avatar: the shared cartoon portrait chosen on the central
 * accounts page when `seed` names one, otherwise Elso7ab's hue-gradient
 * initial (also the fallback if the image fails to load, and for
 * local/solo players who have no account picture).
 */
export function Avatar({
  name,
  hue,
  size = 44,
  seed,
}: {
  name: string;
  hue: number;
  size?: number;
  seed?: string | null;
}) {
  const [failedSeed, setFailedSeed] = useState<string | null>(null);
  const url = profilePortraitUrl(seed);
  if (url && failedSeed !== seed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="lazy"
        data-avatar-seed={seed ?? ''}
        data-avatar-kind="portrait"
        onError={() => setFailedSeed(seed ?? '')}
        className="inline-block shrink-0 rounded-full object-cover"
        style={{
          width: size,
          height: size,
          border: '2px solid rgba(255,255,255,0.18)',
        }}
      />
    );
  }
  const initial = (name.trim().charAt(0) || '؟').toUpperCase();
  return (
    <span
      aria-hidden="true"
      data-avatar-seed={seed ?? ''}
      data-avatar-kind="fallback"
      className="inline-flex shrink-0 items-center justify-center rounded-full font-black text-white"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: `linear-gradient(135deg, hsl(${hue} 75% 45%), hsl(${(hue + 50) % 360} 80% 55%))`,
        border: '2px solid rgba(255,255,255,0.18)',
      }}
    >
      {initial}
    </span>
  );
}

/* Logo component for Elso7ab Party.
 * Two variants:
 * - `LogoFull` — the full lockup (icon + wordmark + by m1ckey)
 * - `LogoIcon` — just the bus icon, for favicon/PWA and tiny contexts.
 *
 * SVG is self-contained, no external assets needed.
 * Colours respect the current CSS variables (dark theme defaults).
 * `aria-label` is provided for accessibility.
 */

'use client';

import { ReactNode } from 'react';

/** Full lockup: icon + Arabic wordmark + "PARTY" + "by m1ckey" */
export function LogoFull({
  className,
  size = 200,
}: { className?: string; size?: number } = {}) {
  const style: React.CSSProperties = {
    width: size,
    height: size,
    // let fill inherit from currentColor
  };

  return (
    <div
      style={style}
      className={className}
      aria-label="Elso7ab Party — الصحاب Party"
      role="img"
    >
      {/* Bus icon SVG */}
      <svg
        viewBox="0 0 120 120"
        aria-hidden="true"
        style={{ width: '100%', height: '100%' }}
      >
        {/* Bus body */}
        <rect x="10" y="40" width="100" height="60" rx="12" fill="#182036" stroke="#2DD4BF" strokeWidth={2} />
        {/* Windows with smiling faces */}
        <g fill="#2DD4BF">
          {/* Window 1 */}
          <rect x="18" y="48" width="16" height="24" rx="3" />
          <circle cx="26" cy="62" r="2" fill="#FB7185" />
          <circle cx="28" cy="62" r="2" fill="#FB7185" />
          {/* Window 2 */}
          <rect x="42" y="48" width="16" height="24" rx="3" />
          <circle cx="50" cy="62" r="2" fill="#FB7185" />
          <circle cx="52" cy="62" r="2" fill="#FB7185" />
          {/* Window 3 */}
          <rect x="66" y="48" width="16" height="24" rx="3" />
          <circle cx="74" cy="62" r="2" fill="#FB7185" />
          <circle cx="76" cy="62" r="2" fill="#FB7185" />
          {/* Window 4 */}
          <rect x="90" y="48" width="16" height="24" rx="3" />
          <circle cx="98" cy="62" r="2" fill="#FB7185" />
          <circle cx="100" cy="62" r="2" fill="#FB7185" />
        </g>
        {/* Party hat on roof */}
        <polygon
          points="60,10 100,70 20,70"
          fill="#FB7185"
          stroke="#2DD4BF"
          strokeWidth={2}
        />
        {/* Confetti streaks above bus */}
        <g stroke="#FBBF24" strokeWidth={2} fill="#FBBF24">
          <line x1="30" y1="20" x2="50" y2="8" />
          <line x1="55" y1="25" x2="80" y2="12" />
          <line x1="85" y1="22" x2="105" y2="9" />
        </g>
      </svg>

      {/* Wordmark: «الصحاب» + PARTY + by m1ckey */}
      <div style={{ marginLeft: 16, display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontFamily: '"Cairo", system-ui, sans-serif', fontWeight: 900, fontSize: '1.2rem', color: '#F3F6FF', textShadow: '0 2px 4px rgba(0,0,0,0.5)' }}>
          &#x0627;&#x0644;&#x0639;&#x0627;&#x0644; &#x067E;&#x0634;&#x0646; &#x0644;&#x064A;&#x062F;
        </div>
        <div style={{ fontFamily: '"Cairo", system-ui, sans-serif', fontWeight: 700, fontSize: '0.75rem', color: '#94A3C7', marginTop: 2 }}>
          PARTY
        </div>
        <div style={{ fontFamily: '"Cairo", system-ui, sans-serif', fontWeight: 400, fontSize: '0.6rem', color: '#94A3C7', marginTop: 1 }}>
          by m1ckey
        </div>
      </div>
    </div>
  );
}

/** Icon-only variant — same bus, no wordmark. Used as favicon/PWA icon. */
export function LogoIcon({
  className,
  size = 48,
}: { className?: string; size?: number } = {}) {
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      fill="none"
      stroke="#2DD4BF"
      strokeWidth={2}
      aria-hidden="true"
    >
      {/* Bus body */}
      <rect x="10" y="40" width="100" height="60" rx="12" />
      {/* Windows with faces */}
      <g fill="#2DD4BF">
        {/* Window 1 */}
        <rect x="18" y="48" width="16" height="24" rx="3" />
        <circle cx="26" cy="62" r="2" />
        <circle cx="28" cy="62" r="2" />
        {/* Window 2 */}
        <rect x="42" y="48" width="16" height="24" rx="3" />
        <circle cx="50" cy="62" r="2" />
        <circle cx="52" cy="62" r="2" />
        {/* Window 3 */}
        <rect x="66" y="48" width="16" height="24" rx="3" />
        <circle cx="74" cy="62" r="2" />
        <circle cx="76" cy="62" r="2" />
        {/* Window 4 */}
        <rect x="90" y="48" width="16" height="24" rx="3" />
        <circle cx="98" cy="62" r="2" />
        <circle cx="100" cy="62" r="2" />
      </g>
      {/* Party hat */}
      <polygon
        points="60,10 100,70 20,70"
        fill="#FB7185"
        stroke="#2DD4BF"
        strokeWidth={2}
      />
    </svg>
  );
}

export type { LogoFull, LogoIcon };

/**
 * Elso7ab Party logo: a friendly party bus with smiling friends in the
 * windows, confetti and a party hat. Two variants: full lockup + icon.
 */

export function LogoIcon({ size = 48, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="الصحاب Party"
    >
      {/* confetti */}
      <g>
        <circle cx="18" cy="16" r="3.5" fill="#2DD4BF" />
        <circle cx="100" cy="12" r="3" fill="#FBBF24" />
        <rect x="86" y="22" width="7" height="3.5" rx="1.5" fill="#FB7185" transform="rotate(24 89 24)" />
        <rect x="24" y="28" width="7" height="3.5" rx="1.5" fill="#A78BFA" transform="rotate(-18 27 30)" />
        <circle cx="108" cy="34" r="2.5" fill="#2DD4BF" />
        <circle cx="10" cy="40" r="2.5" fill="#FBBF24" />
      </g>
      {/* party hat */}
      <g>
        <polygon points="60,6 76,34 44,34" fill="#FB7185" stroke="#0A0E1A" strokeWidth="3" strokeLinejoin="round" />
        <path d="M51 24 L69 24" stroke="#FBBF24" strokeWidth="4" strokeLinecap="round" />
        <circle cx="60" cy="6" r="5" fill="#FBBF24" stroke="#0A0E1A" strokeWidth="3" />
      </g>
      {/* bus body */}
      <rect x="12" y="36" width="96" height="58" rx="14" fill="#182036" stroke="#2DD4BF" strokeWidth="4" />
      <rect x="12" y="72" width="96" height="8" fill="#2DD4BF" opacity="0.85" />
      {/* windows with smiling friends */}
      {[
        { x: 20, skin: '#FBBF24', hair: '#0A0E1A' },
        { x: 44, skin: '#FB7185', hair: '#7C2D12' },
        { x: 68, skin: '#5EEAD4', hair: '#0A0E1A' },
      ].map((w) => (
        <g key={w.x}>
          <rect x={w.x} y="44" width="20" height="22" rx="5" fill="#0D1326" stroke="#26304D" strokeWidth="2" />
          <circle cx={w.x + 10} cy="55" r="6" fill={w.skin} />
          <path d={`M${w.x + 4} 52 a6 6 0 0 1 12 0 z`} fill={w.hair} />
          <circle cx={w.x + 7.5} cy="55" r="1.1" fill="#0A0E1A" />
          <circle cx={w.x + 12.5} cy="55" r="1.1" fill="#0A0E1A" />
          <path d={`M${w.x + 7} 58.5 q3 2.5 6 0`} stroke="#0A0E1A" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
      ))}
      {/* door window */}
      <rect x="92" y="44" width="10" height="22" rx="4" fill="#0D1326" stroke="#26304D" strokeWidth="2" />
      {/* headlights + smile grille */}
      <circle cx="24" cy="86" r="3.5" fill="#FBBF24" />
      <circle cx="96" cy="86" r="3.5" fill="#FBBF24" />
      <path d="M48 85 q12 6 24 0" stroke="#F3F6FF" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* wheels */}
      <circle cx="32" cy="98" r="8" fill="#0A0E1A" stroke="#94A3C7" strokeWidth="3" />
      <circle cx="88" cy="98" r="8" fill="#0A0E1A" stroke="#94A3C7" strokeWidth="3" />
      <circle cx="32" cy="98" r="2.5" fill="#F3F6FF" />
      <circle cx="88" cy="98" r="2.5" fill="#F3F6FF" />
    </svg>
  );
}

export function LogoFull({ iconSize = 52 }: { iconSize?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5" role="img" aria-label="الصحاب Party by m1ckey">
      <LogoIcon size={iconSize} />
      <span className="flex flex-col leading-none">
        <span className="flex items-baseline gap-1.5">
          <span className="text-2xl font-black text-ink">الصحاب</span>
          <span className="text-sm font-black tracking-[0.18em] text-teal">PARTY</span>
        </span>
        <span className="mt-1 text-[11px] font-bold tracking-wide text-muted">by m1ckey</span>
      </span>
    </span>
  );
}

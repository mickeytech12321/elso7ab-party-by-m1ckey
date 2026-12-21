export function Avatar({ name, hue, size = 44 }: { name: string; hue: number; size?: number }) {
  const initial = (name.trim().charAt(0) || '؟').toUpperCase();
  return (
    <span
      aria-hidden="true"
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

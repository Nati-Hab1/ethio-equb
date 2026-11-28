/**
 * Equb mark: eight members seated in a circle; the gold seat is the member
 * receiving this round's pot. The circle rotates through every seat — the
 * rotating savings idea in one glyph.
 */
export function EqubMark({ size = 28, light = false }: { size?: number; light?: boolean }) {
  const seats = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    return { x: 16 + Math.cos(a) * 11, y: 16 + Math.sin(a) * 11, gold: i === 0 };
  });
  return (
    <svg width={size} height={size} style={{ width: `${size / 16}rem`, height: `${size / 16}rem` }} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="15" fill={light ? "rgba(255,255,255,0.08)" : "#0b6e4f"} />
      <circle cx="16" cy="16" r="11" fill="none" stroke={light ? "rgba(255,255,255,0.25)" : "rgba(255,255,255,0.28)"} strokeWidth="1" />
      {seats.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.gold ? 2.6 : 1.9} fill={s.gold ? "#e3b04b" : "#ffffff"} />
      ))}
      <path d="M16 11.5l4.5 4.5-4.5 4.5-4.5-4.5z" fill="#e3b04b" />
    </svg>
  );
}

export function EqubLogo({ light = false, size = 28 }: { light?: boolean; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <EqubMark size={size} light={light} />
      <span className={`text-[1.25rem] font-semibold tracking-tight ${light ? "text-white" : "text-[var(--eq-heading)]"}`}>
        Equb
      </span>
    </span>
  );
}

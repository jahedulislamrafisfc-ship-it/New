import { useMemo } from 'react';

interface FloatingHeartsProps {
  count?: number;
  burst?: boolean;
}

const HEART_SYMBOLS = ['❤', '💗', '💕', '💖'];

export function FloatingHearts({ count = 14, burst = false }: FloatingHeartsProps) {
  const items = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const left = ((i * 37.3 + (burst ? i * 11 : 7)) % 96) + 2;
        const size = 14 + ((i * 19) % 20);
        const duration = burst ? 3.4 + (i % 5) * 0.7 : 5.5 + (i % 6) * 0.9;
        const delay = burst ? (i % 10) * 0.14 : (i % 7) * 0.55;
        const driftX = (i % 2 === 0 ? 1 : -1) * (12 + (i % 5) * 9);
        const rot = (i % 2 === 0 ? 1 : -1) * (12 + (i % 4) * 8);
        return {
          id: i,
          symbol: HEART_SYMBOLS[i % HEART_SYMBOLS.length],
          left: `${left}%`,
          fontSize: `${size}px`,
          duration: `${duration}s`,
          delay: `${delay}s`,
          driftX: `${driftX}px`,
          rot: `${rot}deg`,
        };
      }),
    [count, burst],
  );

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {items.map((h) => (
        <span
          key={h.id}
          className="animate-float-heart absolute -bottom-10 select-none"
          style={
            {
              left: h.left,
              fontSize: h.fontSize,
              animationDuration: h.duration,
              animationDelay: h.delay,
              animationIterationCount: burst ? '1' : 'infinite',
              '--drift-x': h.driftX,
              '--rot': h.rot,
            } as React.CSSProperties
          }
        >
          {h.symbol}
        </span>
      ))}
    </div>
  );
}

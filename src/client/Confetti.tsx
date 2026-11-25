import { useMemo } from 'react';

const COLORS = ['#e5484d', '#ffd35a', '#bfe8a8', '#6c9bd2', '#fff4dc', '#f2a6b2'];

/** A one-shot burst of paper confetti. Re-mount (change `key`) to fire again. */
export const Confetti = ({ count = 46 }: { count?: number }) => {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: 50 + (Math.random() - 0.5) * 30,
        dx: (Math.random() - 0.5) * 340,
        dy: -120 - Math.random() * 260,
        rot: (Math.random() - 0.5) * 900,
        delay: Math.random() * 0.12,
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        color: COLORS[i % COLORS.length],
      })),
    [count]
  );
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <span
          key={i}
          style={
            {
              left: `${b.left}%`,
              width: b.w,
              height: b.h,
              background: b.color,
              animationDelay: `${b.delay}s`,
              '--dx': `${b.dx}px`,
              '--dy': `${b.dy}px`,
              '--rot': `${b.rot}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};

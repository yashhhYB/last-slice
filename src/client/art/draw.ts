import type { Polygon, Pt } from '../../shared/geometry';

export { mulberry32 } from '../../shared/rng';

export type Ctx = CanvasRenderingContext2D;

export const INK = '#3b2110';

export const tracePoly = (g: Ctx, poly: Polygon, dx = 0, dy = 0): void => {
  g.beginPath();
  poly.forEach((p, i) => {
    if (i === 0) g.moveTo(p.x + dx, p.y + dy);
    else g.lineTo(p.x + dx, p.y + dy);
  });
  g.closePath();
};

/** Points around a rounded rectangle, for hand-wobbled outlines. */
export const roundRectPoints = (x: number, y: number, w: number, h: number, r: number, step = 9): Pt[] => {
  const pts: Pt[] = [];
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 0; i < n; i++) pts.push({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n });
  };
  const corner = (cx: number, cy: number, from: number) => {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const t = from + (Math.PI / 2) * (i / n);
      pts.push({ x: cx + Math.cos(t) * r, y: cy + Math.sin(t) * r });
    }
  };
  line(x + r, y, x + w - r, y);
  corner(x + w - r, y + r, -Math.PI / 2);
  line(x + w, y + r, x + w, y + h - r);
  corner(x + w - r, y + h - r, 0);
  line(x + w - r, y + h, x + r, y + h);
  corner(x + r, y + h - r, Math.PI / 2);
  line(x, y + h - r, x, y + r);
  corner(x + r, y + r, Math.PI);
  return pts;
};

export const circlePoints = (cx: number, cy: number, r: number, step = 9, ry = r): Pt[] => {
  const n = Math.max(12, Math.round((Math.PI * (r + ry)) / step));
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return { x: cx + Math.cos(t) * r, y: cy + Math.sin(t) * ry };
  });
};

/** Traces a closed loop through the points with a little hand tremor. */
export const traceWobbly = (g: Ctx, pts: readonly Pt[], amp: number, rnd: () => number): void => {
  const moved = pts.map((p) => ({ x: p.x + (rnd() - 0.5) * 2 * amp, y: p.y + (rnd() - 0.5) * 2 * amp }));
  const n = moved.length;
  const get = (i: number): Pt => moved[((i % n) + n) % n] ?? { x: 0, y: 0 };
  const mid = (p: Pt, q: Pt): Pt => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  g.beginPath();
  const start = mid(get(-1), get(0));
  g.moveTo(start.x, start.y);
  for (let i = 0; i < n; i++) {
    const m = mid(get(i), get(i + 1));
    g.quadraticCurveTo(get(i).x, get(i).y, m.x, m.y);
  }
  g.closePath();
};

/** Picks a random point inside a polygon (rejection sampling). */
export const insideSampler = (poly: Polygon, rnd: () => number, pointIn: (p: Pt, poly: Polygon) => boolean) => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return (): Pt => {
    for (let i = 0; i < 30; i++) {
      const p = { x: minX + rnd() * (maxX - minX), y: minY + rnd() * (maxY - minY) };
      if (pointIn(p, poly)) return p;
    }
    return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  };
};

/** Speckles: lots of tiny dots, for crumb and texture. */
export const speckle = (
  g: Ctx,
  sample: () => Pt,
  rnd: () => number,
  count: number,
  colors: readonly string[],
  size: [number, number],
  alpha: [number, number]
): void => {
  for (let i = 0; i < count; i++) {
    const p = sample();
    g.beginPath();
    g.arc(p.x, p.y, size[0] + rnd() * (size[1] - size[0]), 0, Math.PI * 2);
    g.globalAlpha = alpha[0] + rnd() * (alpha[1] - alpha[0]);
    g.fillStyle = colors[Math.floor(rnd() * colors.length)] ?? '#000';
    g.fill();
  }
  g.globalAlpha = 1;
};

/** Wet-looking gloss streaks, all lit from the top-left. */
export const gloss = (g: Ctx, sample: () => Pt, rnd: () => number, count: number, strength = 1): void => {
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const p = sample();
    const len = 18 + rnd() * 40;
    const a = -0.5 + (rnd() - 0.5) * 0.3;
    const x1 = p.x + Math.cos(a) * len;
    const y1 = p.y + Math.sin(a) * len;
    const bend = (rnd() - 0.5) * 12;
    const trace = () => {
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.quadraticCurveTo((p.x + x1) / 2 + bend, (p.y + y1) / 2 + bend, x1, y1);
    };
    trace();
    g.lineWidth = 6 + rnd() * 4;
    g.strokeStyle = `rgba(255, 255, 255, ${0.16 * strength})`;
    g.stroke();
    trace();
    g.lineWidth = 1.6;
    g.strokeStyle = `rgba(255, 255, 255, ${0.5 * strength})`;
    g.stroke();
  }
};

/** Strokes only the parts of an outline whose outward side faces a given way (rinds, crusts). */
/** Convex hull (monotone chain). */
const hull = (poly: Polygon): Pt[] => {
  const pts = [...poly].sort((p, q) => p.x - q.x || p.y - q.y);
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Pt[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (const p of [...pts].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
};

/**
 * Tells whether a point lies on the food's original outer edge: near its convex hull.
 * Bites and dents are inside the hull, so they show bare flesh instead of crust or rind.
 */
export const outerEdgeTest = (poly: Polygon, tolerance = 10): ((p: Pt) => boolean) => {
  const h = hull(poly);
  return (p: Pt) => {
    for (let i = 0; i < h.length; i++) {
      const a = h[i];
      const b = h[(i + 1) % h.length];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
      if (Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)) < tolerance) return true;
    }
    return false;
  };
};

/** Strokes only the outer parts of an outline whose outward side faces a given way (rinds, crusts). */
export const strokeFacing = (g: Ctx, poly: Polygon, keep: (nx: number, ny: number) => boolean, width: number, color: string): void => {
  let cx = 0;
  let cy = 0;
  for (const p of poly) {
    cx += p.x;
    cy += p.y;
  }
  cx /= poly.length || 1;
  cy /= poly.length || 1;
  const outer = outerEdgeTest(poly);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = width;
  g.strokeStyle = color;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (!a || !b) continue;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (!outer(mid)) continue;
    let nx = b.y - a.y;
    let ny = -(b.x - a.x);
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    // Make the normal point away from the middle.
    if (nx * (mid.x - cx) + ny * (mid.y - cy) < 0) {
      nx = -nx;
      ny = -ny;
    }
    if (!keep(nx, ny)) continue;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
  }
};

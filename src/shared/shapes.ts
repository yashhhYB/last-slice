import polygonClipping from 'polygon-clipping';
import { area, centroid, type Polygon, type Pt } from './geometry';
import type { FoodId } from './level';
import type { Rng } from './rng';

const arc = (cx: number, cy: number, r: number, from: number, to: number, steps: number): Pt[] => {
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps;
    pts.push({ x: cx + Math.cos(t) * r, y: cy + Math.sin(t) * r });
  }
  return pts;
};

const Q = Math.PI / 2;

/** Rounded rectangle centred on the origin, clockwise on screen (y down). */
export const roundedRect = (w: number, h: number, r: number, steps = 5): Pt[] => {
  const x = w / 2 - r;
  const y = h / 2 - r;
  return [
    ...arc(-x, -y, r, 2 * Q, 3 * Q, steps),
    ...arc(x, -y, r, 3 * Q, 4 * Q, steps),
    ...arc(x, y, r, 0, Q, steps),
    ...arc(-x, y, r, Q, 2 * Q, steps),
  ];
};

export const circle = (r: number, steps = 64): Pt[] =>
  Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * Math.PI * 2;
    return { x: Math.cos(t) * r, y: Math.sin(t) * r };
  });

/** Half a round watermelon slice: flat cut edge on top, rind along the bottom arc. */
const halfDisc = (r: number): Pt[] => {
  const pts = arc(0, -r / 2, r, 0, Math.PI, 40);
  return pts;
};

/** A cheese wedge seen from above: a point on the right, a gently curved rind on the left. */
const wedge = (): Pt[] => {
  // The rind bulges out to the left; the point of the wedge is on the right.
  const back = arc(95, 0, 228, Math.PI - 0.47, Math.PI + 0.47, 16);
  return [{ x: 152, y: 6 }, ...back];
};

export const baseOutline = (food: FoodId): Pt[] => {
  switch (food) {
    case 'revani':
      return roundedRect(280, 200, 12);
    case 'chocolate':
      return roundedRect(276, 172, 9);
    case 'pizza':
      return circle(114);
    case 'pie':
      return circle(110);
    case 'watermelon':
      return halfDisc(150);
    case 'cheese':
      return wedge();
  }
};

/** Re-centres an outline so its centroid sits at the origin. */
export const recenter = (poly: Polygon): Pt[] => {
  const c = centroid(poly);
  return poly.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));
};

/** Adds points along long edges so later wobbles bend smoothly. */
export const densify = (poly: Polygon, step: number): Pt[] => {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (!a || !b) continue;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return out;
};

/** Hand-made unevenness: the edge swells and dips a little. */
export const wonky = (poly: Polygon, rnd: Rng, amount = 0.05): Pt[] => {
  const c = centroid(poly);
  const f1 = 2 + Math.floor(rnd() * 3);
  const f2 = 5 + Math.floor(rnd() * 3);
  const p1 = rnd() * Math.PI * 2;
  const p2 = rnd() * Math.PI * 2;
  return densify(poly, 14).map((p) => {
    const ang = Math.atan2(p.y - c.y, p.x - c.x);
    const k = 1 + amount * (0.7 * Math.sin(f1 * ang + p1) + 0.3 * Math.sin(f2 * ang + p2));
    return { x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k };
  });
};

/** Someone got there first: a round bite out of the edge. Returns a concave outline. */
export const bite = (poly: Polygon, rnd: Rng): Pt[] => {
  const dense = densify(poly, 10);
  const at = dense[Math.floor(rnd() * dense.length)] ?? dense[0];
  if (!at) return [...poly];
  const r = 34 + rnd() * 16;
  const c = centroid(poly);
  // Centre the bite slightly outside the edge so it looks like teeth, not a hole.
  const len = Math.hypot(at.x - c.x, at.y - c.y) || 1;
  const cx = at.x + ((at.x - c.x) / len) * r * 0.25;
  const cy = at.y + ((at.y - c.y) / len) * r * 0.25;
  // Three overlapping teeth marks make it read as a bite.
  const teeth: [number, number][][][] = [-1, 0, 1].map((k) => {
    const tx = cx + (-(at.y - c.y) / len) * k * r * 0.55;
    const ty = cy + ((at.x - c.x) / len) * k * r * 0.55;
    const rr = k === 0 ? r : r * 0.62;
    return [circle(rr, 24).map((p): [number, number] => [p.x + tx, p.y + ty])];
  });
  try {
    const result = polygonClipping.difference([poly.map((p): [number, number] => [p.x, p.y])], ...teeth);
    let best: Pt[] | null = null;
    for (const piece of result) {
      const ring = piece[0];
      if (!ring) continue;
      const pts = ring.slice(0, -1).map(([x, y]) => ({ x, y }));
      if (!best || area(pts) > area(best)) best = pts;
    }
    return best ?? [...poly];
  } catch {
    return [...poly];
  }
};

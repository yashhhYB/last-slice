import polygonClipping from 'polygon-clipping';

const { intersection } = polygonClipping;

export type Pt = { readonly x: number; readonly y: number };
/** A simple polygon: outer ring only, not closed (first point is not repeated). May be concave. */
export type Polygon = readonly Pt[];
export type Box = { minX: number; minY: number; maxX: number; maxY: number };

const at = (poly: Polygon, i: number): Pt => {
  const p = poly[((i % poly.length) + poly.length) % poly.length];
  if (!p) throw new Error('empty polygon');
  return p;
};

export const signedArea = (poly: Polygon): number => {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = at(poly, i);
    const q = at(poly, i + 1);
    sum += p.x * q.y - q.x * p.y;
  }
  return sum / 2;
};

export const area = (poly: Polygon): number => Math.abs(signedArea(poly));

export const centroid = (poly: Polygon): Pt => {
  const a = signedArea(poly);
  if (Math.abs(a) < 1e-12) return at(poly, 0);
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = at(poly, i);
    const q = at(poly, i + 1);
    const w = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * w;
    cy += (p.y + q.y) * w;
  }
  return { x: cx / (6 * a), y: cy / (6 * a) };
};

export const bbox = (poly: Polygon): Box => {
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
  return { minX, minY, maxX, maxY };
};

export const pointInPolygon = (p: Pt, poly: Polygon): boolean => {
  let inside = false;
  for (let i = 0; i < poly.length; i++) {
    const a = at(poly, i);
    const b = at(poly, i + 1);
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
};

const orient = (a: Pt, b: Pt, c: Pt): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

const onSegment = (a: Pt, b: Pt, p: Pt): boolean =>
  Math.min(a.x, b.x) <= p.x && p.x <= Math.max(a.x, b.x) && Math.min(a.y, b.y) <= p.y && p.y <= Math.max(a.y, b.y);

export const segmentsIntersect = (a: Pt, b: Pt, c: Pt, d: Pt): boolean => {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 > 0 !== o2 > 0 && o3 > 0 !== o4 > 0 && o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0) return true;
  if (o1 === 0 && onSegment(a, b, c)) return true;
  if (o2 === 0 && onSegment(a, b, d)) return true;
  if (o3 === 0 && onSegment(c, d, a)) return true;
  if (o4 === 0 && onSegment(c, d, b)) return true;
  return false;
};

/** True when the segment a–b passes over any part of the polygon. */
export const segmentTouchesPolygon = (a: Pt, b: Pt, poly: Polygon): boolean => {
  if (pointInPolygon(a, poly) || pointInPolygon(b, poly)) return true;
  for (let i = 0; i < poly.length; i++) {
    if (segmentsIntersect(a, b, at(poly, i), at(poly, i + 1))) return true;
  }
  return false;
};

type Ring = [number, number][];

const halfPlane = (p0: Pt, d: Pt, n: Pt, r: number): Ring[] => [
  [
    [p0.x - d.x * r, p0.y - d.y * r],
    [p0.x + d.x * r, p0.y + d.y * r],
    [p0.x + d.x * r + n.x * r, p0.y + d.y * r + n.y * r],
    [p0.x - d.x * r + n.x * r, p0.y - d.y * r + n.y * r],
  ],
];

/**
 * Splits a polygon along the infinite line through a and b.
 * Concave polygons may come back as three or more parts.
 * Returns [poly] unchanged when the line misses it, or when any part would be
 * smaller than minArea (a sliver nobody meant to cut).
 */
export const splitByLine = (poly: Polygon, a: Pt, b: Pt, minArea = 0): Polygon[] => {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 1e-9 || poly.length < 3) return [poly];
  const d = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const n = { x: -d.y, y: d.x };

  // Anchor the half-planes near the polygon so the numbers stay small.
  const box = bbox(poly);
  const mid = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  const t = (mid.x - a.x) * d.x + (mid.y - a.y) * d.y;
  const p0 = { x: a.x + d.x * t, y: a.y + d.y * t };
  const r = 4 * (Math.hypot(box.maxX - box.minX, box.maxY - box.minY) + Math.hypot(mid.x - p0.x, mid.y - p0.y)) + 10;

  const subject: Ring[] = [poly.map((p): [number, number] => [p.x, p.y])];
  const parts: Polygon[] = [];
  try {
    for (const side of [n, { x: -n.x, y: -n.y }]) {
      for (const piece of intersection(subject, halfPlane(p0, d, side, r))) {
        const outer = piece[0];
        if (!outer || outer.length < 4) continue;
        // polyclip rings are closed; drop the repeated last point.
        parts.push(outer.slice(0, -1).map(([x, y]) => ({ x, y })));
      }
    }
  } catch {
    return [poly];
  }
  if (parts.length < 2) return [poly];
  if (parts.some((part) => area(part) <= minArea)) return [poly];
  return parts;
};

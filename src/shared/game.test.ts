import { describe, expect, it } from 'vitest';
import { area, centroid, pointInPolygon, segmentTouchesPolygon, splitByLine, type Polygon } from './geometry';
import {
  applyCut,
  canServe,
  crustLength,
  cutsLeft,
  isValidCutList,
  newGame,
  pieceOffset,
  replay,
  scoreCuts,
  serve,
  undo,
  type GameState,
} from './game';
import { GUESTS } from './level';
import { testLevel } from './levels';

const square: Polygon = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

// A "U": 3×3 block with a 1×2 notch cut down from the top middle. Area 7.
const U: Polygon = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 2 },
  { x: 2, y: 2 },
  { x: 2, y: 0 },
  { x: 3, y: 0 },
  { x: 3, y: 3 },
  { x: 0, y: 3 },
];

const sumArea = (polys: readonly Polygon[]) => polys.reduce((s, p) => s + area(p), 0);

const mustCut = (state: GameState, ax: number, ay: number, bx: number, by: number): GameState => {
  const r = applyCut(state, { x: ax, y: ay }, { x: bx, y: by });
  if (r.kind !== 'cut') throw new Error(`expected a cut, got ${r.kind}`);
  return r.state;
};

describe('geometry', () => {
  it('measures area and centroid', () => {
    expect(area(square)).toBeCloseTo(100);
    expect(centroid(square)).toEqual({ x: 5, y: 5 });
    expect(area(U)).toBeCloseTo(7);
    expect(centroid(U).x).toBeCloseTo(1.5);
  });

  it('knows inside from outside on a concave shape', () => {
    expect(pointInPolygon({ x: 0.5, y: 0.5 }, U)).toBe(true);
    expect(pointInPolygon({ x: 1.5, y: 1 }, U)).toBe(false);
    expect(pointInPolygon({ x: 1.5, y: 2.5 }, U)).toBe(true);
  });

  it('detects a swipe touching a polygon', () => {
    expect(segmentTouchesPolygon({ x: -5, y: 5 }, { x: 15, y: 5 }, square)).toBe(true);
    expect(segmentTouchesPolygon({ x: 4, y: 4 }, { x: 6, y: 6 }, square)).toBe(true);
    expect(segmentTouchesPolygon({ x: -5, y: 5 }, { x: 2, y: 5 }, square)).toBe(true);
    expect(segmentTouchesPolygon({ x: -5, y: -5 }, { x: -1, y: 20 }, square)).toBe(false);
    expect(segmentTouchesPolygon({ x: 1.2, y: -1 }, { x: 1.8, y: 1.5 }, U)).toBe(false);
  });

  it('splits a square in half', () => {
    const parts = splitByLine(square, { x: 5, y: -3 }, { x: 5, y: 2 });
    expect(parts).toHaveLength(2);
    expect(area(parts[0] ?? [])).toBeCloseTo(50);
    expect(area(parts[1] ?? [])).toBeCloseTo(50);
  });

  it('splits a concave shape into three parts and keeps all the area', () => {
    const parts = splitByLine(U, { x: -1, y: 1 }, { x: 4, y: 1 });
    expect(parts).toHaveLength(3);
    expect(sumArea(parts)).toBeCloseTo(7);
  });

  it('leaves the polygon alone when the line misses, grazes an edge, or makes a sliver', () => {
    expect(splitByLine(square, { x: 20, y: 0 }, { x: 20, y: 10 })).toEqual([square]);
    expect(splitByLine(square, { x: 0, y: -5 }, { x: 0, y: 5 })).toEqual([square]);
    expect(splitByLine(square, { x: 0.001, y: 0 }, { x: 0.001, y: 10 }, 0.1)).toEqual([square]);
  });

  it('conserves area for many random cuts of a concave shape', () => {
    let seed = 42;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < 300; i++) {
      const a = { x: rnd() * 5 - 1, y: rnd() * 5 - 1 };
      const b = { x: rnd() * 5 - 1, y: rnd() * 5 - 1 };
      expect(sumArea(splitByLine(U, a, b))).toBeCloseTo(7, 6);
    }
  });

  it('measures crust: only the original outer edge counts', () => {
    expect(crustLength(square, square)).toBeCloseTo(40);
    const [left] = splitByLine(square, { x: 5, y: -3 }, { x: 5, y: 13 });
    // Half a square: 5 + 10 + 5 of outer edge, the 10-long cut edge is not crust.
    expect(crustLength(left ?? [], square)).toBeCloseTo(20);
  });
});

describe('cutting', () => {
  const level = testLevel();

  it('starts as one piece with all cuts available', () => {
    const g = newGame(level);
    expect(g.pieces).toHaveLength(1);
    expect(cutsLeft(g)).toBe(3);
    expect(canServe(g)).toBe(false);
  });

  it('cuts only the pieces the swipe touches, all the way through', () => {
    let g = newGame(level);
    g = mustCut(g, 0, -140, 0, 140);
    g = mustCut(g, -120, 0, -60, 0);
    expect(g.pieces).toHaveLength(3);
    const shares = g.pieces.map((p) => Math.round((p.area / g.totalArea) * 100)).sort((a, b) => a - b);
    expect(shares).toEqual([25, 25, 50]);
  });

  it('maps the swipe through the on-screen gap between pieces', () => {
    let g = mustCut(newGame(level), 0, -140, 0, 140);
    const right = g.pieces.find((p) => p.centroid.x > 0);
    if (!right) throw new Error('no right piece');
    const off = pieceOffset(right, g.center);
    expect(off.x).toBeGreaterThan(3);
    expect(applyCut(g, { x: 0, y: -60 }, { x: 0, y: 60 }).kind).toBe('miss');
    g = mustCut(g, 70 + off.x, -30, 70 + off.x, 30);
    const xs = g.pieces.flatMap((p) => p.poly.map((q) => q.x));
    expect(xs.some((x) => Math.abs(x - 70) < 1e-6)).toBe(true);
  });

  it('ignores taps and misses without spending a cut, and refuses cuts past the limit', () => {
    const g = newGame(level);
    expect(applyCut(g, { x: 0, y: 0 }, { x: 3, y: 3 }).kind).toBe('tooShort');
    expect(applyCut(g, { x: -175, y: -140 }, { x: -175, y: 140 }).kind).toBe('miss');
    const one = mustCut(newGame(testLevel({ maxCuts: 1 })), 0, -140, 0, 140);
    expect(applyCut(one, { x: -170, y: 0 }, { x: 170, y: 0 }).kind).toBe('noCuts');
  });

  it('undoes cuts back to the whole tray', () => {
    const g0 = newGame(level);
    const g1 = mustCut(g0, 0, -140, 0, 140);
    const g2 = mustCut(g1, -170, 0, 170, 0);
    expect(undo(g2).pieces).toEqual(g1.pieces);
    expect(undo(undo(g2)).pieces).toEqual(g0.pieces);
    expect(undo(g0)).toBe(g0);
  });

  it('replays swipes to the same pieces (what the server does)', () => {
    let g = newGame(level);
    g = mustCut(g, -150, -120, 150, 110);
    g = mustCut(g, -160, 60, 160, -80);
    const again = replay(level, g.cuts);
    expect(again.pieces.map((p) => p.area)).toEqual(g.pieces.map((p) => p.area));
    expect(again.pieces.reduce((s, p) => s + p.area, 0)).toBeCloseTo(g.totalArea, 6);
  });

  it('validates cut lists from the network', () => {
    expect(isValidCutList([{ a: { x: 1, y: 2 }, b: { x: 3, y: 4 } }], 3)).toBe(true);
    expect(isValidCutList([{ a: { x: 1, y: 2 }, b: { x: Infinity, y: 4 } }], 3)).toBe(false);
    expect(isValidCutList([{ a: { x: 1 }, b: { x: 3, y: 4 } }], 3)).toBe(false);
    expect(isValidCutList(new Array(4).fill({ a: { x: 1, y: 2 }, b: { x: 3, y: 4 } }), 3)).toBe(false);
    expect(isValidCutList('nope', 3)).toBe(false);
  });
});

describe('the guests choose, you get the last slice', () => {
  it('gives you exactly a fair share (100) when every piece is equal', () => {
    const level = testLevel(); // three big eaters, four plates
    const r = scoreCuts(level, [
      { a: { x: 0, y: -140 }, b: { x: 0, y: 140 } },
      { a: { x: -170, y: 0 }, b: { x: 170, y: 0 } },
    ]);
    expect(r?.score).toBe(100);
    expect(r?.picks).toHaveLength(3);
  });

  it('leaves you the smallest piece when the guests just want the biggest', () => {
    const level = testLevel({ guests: [GUESTS.bo], maxCuts: 1 });
    const r = scoreCuts(level, [{ a: { x: 40, y: -140 }, b: { x: 40, y: 140 } }]);
    // Cut at x=40 of a 280-wide tray: pieces ~64% / 36%. Bo takes the big one.
    expect(r?.yourShare).toBeCloseTo(100 / 280, 1);
    expect(r?.score).toBeLessThan(100);
  });

  it('rewards reading the guests: a cherry fan takes a tiny cherry piece, and you beat a fair share', () => {
    const level = testLevel({
      guests: [GUESTS.kiki, GUESTS.bo],
      maxCuts: 2,
      toppings: [
        { kind: 'cherry', x: 125, y: -86 },
        { kind: 'cherry', x: 112, y: -92 },
      ],
    });
    // Corner off with both cherries, then split the rest in two.
    const g1 = mustCut(newGame(level), -10, -110, 150, 50);
    const big = g1.pieces.reduce((a, b) => (a.area > b.area ? a : b));
    const off = pieceOffset(big, g1.center);
    // Halve the big piece with a vertical line through its centroid (screen = true + offset).
    const x = big.centroid.x + off.x;
    const r = serve(mustCut(g1, x, -60 + off.y, x, 60 + off.y));
    expect(r).not.toBeNull();
    expect(r?.picks[0]?.guest).toBe('kiki');
    // Kiki took the cherry corner, Bo took one half, you get the other: more than a third.
    expect(r?.score).toBeGreaterThan(110);
  });

  it('lets the almond-hater avoid nuts and the small eater take the smallest', () => {
    const level = testLevel({
      guests: [GUESTS.nate, GUESTS.dot],
      maxCuts: 2,
      toppings: [{ kind: 'almond', x: -100, y: 0 }],
    });
    const r = scoreCuts(level, [
      { a: { x: -50, y: -140 }, b: { x: -50, y: 140 } },
      { a: { x: 60, y: -140 }, b: { x: 60, y: 140 } },
    ]);
    if (!r) throw new Error('no result');
    const byId = new Map(r.pieces.map((p) => [p.id, p]));
    const nate = byId.get(r.picks[0]?.piece ?? -1);
    const dot = byId.get(r.picks[1]?.piece ?? -1);
    expect(nate?.counts.almond ?? 0).toBe(0);
    // Dot takes the smallest of what is left.
    const rest = r.pieces.filter((p) => p.id !== nate?.id);
    expect(dot?.share).toBe(Math.min(...rest.map((p) => p.share)));
  });

  it('gives the crust lover the piece with the most edge', () => {
    const level = testLevel({ guests: [GUESTS.gran], maxCuts: 1 });
    // A diagonal cut: the bigger piece also has more crust.
    const r = scoreCuts(level, [{ a: { x: -70, y: -110 }, b: { x: 150, y: 110 } }]);
    if (!r) throw new Error('no result');
    const taken = r.pieces.find((p) => p.id === r.picks[0]?.piece);
    const left = r.pieces.find((p) => p.id === r.yours);
    expect((taken?.crust ?? 0) > (left?.crust ?? 0)).toBe(true);
  });

  it('cannot be served with the wrong number of pieces', () => {
    expect(scoreCuts(testLevel(), [{ a: { x: 0, y: -140 }, b: { x: 0, y: 140 } }])).toBeNull();
  });
});

describe('no crumbs', () => {
  it('refuses to serve when a plate would get less than half a fair share', () => {
    // Two guests, three plates: a fair share is a third; half of that is a sixth.
    const level = testLevel({ guests: [GUESTS.dot, GUESTS.bo], maxCuts: 2 });
    const sliver = scoreCuts(level, [
      { a: { x: 120, y: -140 }, b: { x: 120, y: 140 } }, // ~7% sliver on the right
      { a: { x: -20, y: -140 }, b: { x: -20, y: 140 } },
    ]);
    expect(sliver).toBeNull();
    const fine = scoreCuts(level, [
      { a: { x: 80, y: -140 }, b: { x: 80, y: 140 } }, // ~21% piece
      { a: { x: -20, y: -140 }, b: { x: -20, y: 140 } },
    ]);
    expect(fine).not.toBeNull();
    // Dot takes the 21% piece, Bo the bigger of the rest, you the other.
    expect(fine?.picks[0]?.guest).toBe('dot');
  });
});

describe('result comment', () => {
  it('is spoiler-free and readable', async () => {
    const { resultCommentText } = await import('./api');
    const text = resultCommentText({ dayNumber: 7, foodName: 'Pizza', score: 123.45, percentile: 81.6, streak: 4, guestEmoji: '🍕😋' });
    expect(text).toContain('Last Slice #7');
    expect(text).toContain('123.5');
    expect(text).toContain('82%');
    expect(text).toContain('4-day streak');
    expect(text).not.toMatch(/\d+\.\d+,\s*\d/); // no coordinates
  });
});

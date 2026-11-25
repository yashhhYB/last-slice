import { area, centroid, pointInPolygon, segmentTouchesPolygon, splitByLine, type Polygon, type Pt } from './geometry';
import { plates, type Guest, type GuestId, type Level, type Topping, type ToppingKind } from './level';

export type Piece = {
  readonly id: number;
  readonly poly: Polygon;
  readonly area: number;
  readonly centroid: Pt;
  /** Id of the piece this one was cut from. */
  readonly from: number | null;
};

/** One swipe, in on-screen model coordinates. */
export type Cut = { readonly a: Pt; readonly b: Pt };

export type GameState = {
  readonly level: Level;
  readonly pieces: readonly Piece[];
  readonly cuts: readonly Cut[];
  readonly past: readonly (readonly Piece[])[];
  readonly nextId: number;
  readonly totalArea: number;
  readonly center: Pt;
};

/** How far pieces sit apart on screen, as a fraction of their distance from the food's centre. */
export const SPREAD = 0.07;
/** Swipes shorter than this (model units) are taps, not cuts. */
export const MIN_SWIPE = 12;
/** A cut that would leave a part smaller than this fraction of the food is ignored. */
export const MIN_PART = 0.001;
/** Swipe coordinates beyond this are rejected by the server. */
export const MAX_COORD = 2000;

const makePiece = (id: number, poly: Polygon, from: number | null): Piece => ({
  id,
  poly,
  area: area(poly),
  centroid: centroid(poly),
  from,
});

export const newGame = (level: Level): GameState => {
  const whole = makePiece(0, level.outline, null);
  return {
    level,
    pieces: [whole],
    cuts: [],
    past: [],
    nextId: 1,
    totalArea: whole.area,
    center: whole.centroid,
  };
};

/** Where a piece is drawn relative to its true position. The swipe is mapped back through this. */
export const pieceOffset = (piece: Piece, center: Pt, spread: number = SPREAD): Pt => ({
  x: (piece.centroid.x - center.x) * spread,
  y: (piece.centroid.y - center.y) * spread,
});

export type Split = { readonly parent: Piece; readonly children: readonly Piece[] };

export type CutResult =
  | { readonly kind: 'cut'; readonly state: GameState; readonly splits: readonly Split[] }
  | { readonly kind: 'tooShort' }
  | { readonly kind: 'miss' }
  | { readonly kind: 'noCuts' };

const sub = (p: Pt, o: Pt): Pt => ({ x: p.x - o.x, y: p.y - o.y });

/** Pieces the swipe a–b (in on-screen model coordinates) passes over. */
export const touchedPieces = (state: GameState, a: Pt, b: Pt): Piece[] =>
  state.pieces.filter((piece) => {
    const off = pieceOffset(piece, state.center);
    return segmentTouchesPolygon(sub(a, off), sub(b, off), piece.poly);
  });

/**
 * One swipe = one cut. The knife goes all the way through every piece the
 * swipe touches, along the swipe's line; pieces it does not touch are left alone.
 */
export const applyCut = (state: GameState, a: Pt, b: Pt): CutResult => {
  if (Math.hypot(b.x - a.x, b.y - a.y) < MIN_SWIPE) return { kind: 'tooShort' };
  const touched = new Set(touchedPieces(state, a, b).map((p) => p.id));
  if (touched.size === 0) return { kind: 'miss' };
  if (state.cuts.length >= state.level.maxCuts) return { kind: 'noCuts' };

  let nextId = state.nextId;
  const splits: Split[] = [];
  const pieces: Piece[] = [];
  for (const piece of state.pieces) {
    if (!touched.has(piece.id)) {
      pieces.push(piece);
      continue;
    }
    const off = pieceOffset(piece, state.center);
    const parts = splitByLine(piece.poly, sub(a, off), sub(b, off), state.totalArea * MIN_PART);
    if (parts.length < 2) {
      pieces.push(piece);
      continue;
    }
    const children = parts.map((poly) => makePiece(nextId++, poly, piece.id));
    splits.push({ parent: piece, children });
    pieces.push(...children);
  }
  if (splits.length === 0) return { kind: 'miss' };

  return {
    kind: 'cut',
    splits,
    state: {
      ...state,
      pieces,
      cuts: [...state.cuts, { a, b }],
      past: [...state.past, state.pieces],
      nextId,
    },
  };
};

export const canUndo = (state: GameState): boolean => state.past.length > 0;

export const undo = (state: GameState): GameState => {
  const previous = state.past[state.past.length - 1];
  if (!previous) return state;
  return {
    ...state,
    pieces: previous,
    cuts: state.cuts.slice(0, -1),
    past: state.past.slice(0, -1),
  };
};

export const cutsLeft = (state: GameState): number => state.level.maxCuts - state.cuts.length;

/** No crumbs: every plate must get at least this fraction of a fair share. */
export const CRUMB = 0.5;

/** Pieces too small to put on a plate. */
export const crumbs = (state: GameState): Piece[] => {
  const min = (state.totalArea / plates(state.level)) * CRUMB;
  return state.pieces.filter((p) => p.area < min);
};

export const canServe = (state: GameState): boolean =>
  state.pieces.length === plates(state.level) && crumbs(state).length === 0;

/** Replays swipes from scratch. Swipes that do not cut are skipped, exactly as in play. */
export const replay = (level: Level, cuts: readonly Cut[]): GameState => {
  let state = newGame(level);
  for (const cut of cuts) {
    const r = applyCut(state, cut.a, cut.b);
    if (r.kind === 'cut') state = r.state;
  }
  return state;
};

export const isValidCutList = (value: unknown, maxCuts: number): value is Cut[] => {
  if (!Array.isArray(value) || value.length > maxCuts) return false;
  const okPt = (p: unknown): boolean => {
    if (typeof p !== 'object' || p === null) return false;
    const { x, y } = p as { x?: unknown; y?: unknown };
    return (
      typeof x === 'number' &&
      typeof y === 'number' &&
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      Math.abs(x) <= MAX_COORD &&
      Math.abs(y) <= MAX_COORD
    );
  };
  return value.every((c: unknown) => typeof c === 'object' && c !== null && okPt((c as Cut).a) && okPt((c as Cut).b));
};

// ───────────────────────── what's on each piece ─────────────────────────

export type PieceInfo = {
  readonly id: number;
  readonly area: number;
  /** Share of the whole food, 0–1. */
  readonly share: number;
  readonly counts: Readonly<Partial<Record<ToppingKind, number>>>;
  /** Length of the food's original outer edge on this piece. */
  readonly crust: number;
  readonly centroid: Pt;
};

const distToSegment = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
};

const onOutline = (p: Pt, outline: Polygon): boolean => {
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    if (a && b && distToSegment(p, a, b) < 1e-4) return true;
  }
  return false;
};

/** Length of a piece's edges that lie on the original outline (crust, rind, edge). */
export const crustLength = (poly: Polygon, outline: Polygon): number => {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (!a || !b) continue;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (onOutline(a, outline) && onOutline(b, outline) && onOutline(mid, outline)) sum += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return sum;
};

/** Which piece each topping sits on (by its centre). */
export const toppingOwner = (pieces: readonly Piece[], topping: Topping): number | null => {
  for (const piece of pieces) if (pointInPolygon(topping, piece.poly)) return piece.id;
  return null;
};

export const describePieces = (state: GameState): PieceInfo[] => {
  const counts = new Map<number, Partial<Record<ToppingKind, number>>>();
  for (const t of state.level.toppings) {
    const owner = toppingOwner(state.pieces, t);
    if (owner === null) continue;
    const c = counts.get(owner) ?? {};
    c[t.kind] = (c[t.kind] ?? 0) + 1;
    counts.set(owner, c);
  }
  return state.pieces.map((p) => ({
    id: p.id,
    area: p.area,
    share: p.area / state.totalArea,
    counts: counts.get(p.id) ?? {},
    crust: crustLength(p.poly, state.level.outline),
    centroid: p.centroid,
  }));
};

// ───────────────────────── the guests choose ─────────────────────────

/** Areas closer than this (relative to the food) count as the same size. */
const SAME = 1e-9;

/** Positive when piece a is more attractive than b to this guest. */
const prefer = (guest: Guest, a: PieceInfo, b: PieceInfo): number => {
  const t = guest.taste;
  const bySize = (dir: 1 | -1) => (Math.abs(a.share - b.share) > SAME ? dir * (a.share - b.share) : 0);
  let primary = 0;
  if (t.type === 'most') primary = (a.counts[t.kind] ?? 0) - (b.counts[t.kind] ?? 0);
  else if (t.type === 'least') primary = (b.counts[t.kind] ?? 0) - (a.counts[t.kind] ?? 0);
  else if (t.type === 'crust') primary = Math.abs(a.crust - b.crust) > 1e-6 ? a.crust - b.crust : 0;
  if (primary !== 0) return primary;
  const size = bySize(t.type === 'smallest' ? -1 : 1);
  if (size !== 0) return size;
  // Fully tied: the piece nearer the top-left of the table.
  return b.centroid.y - a.centroid.y || b.centroid.x - a.centroid.x;
};

export type Pick = { readonly guest: GuestId; readonly piece: number };

export type ServeResult = {
  /** Guests in their picking order, with the piece each took. */
  readonly picks: readonly Pick[];
  /** The piece left for you. */
  readonly yours: number;
  /** Your piece's share of the food, 0–1. */
  readonly yourShare: number;
  /** A fair share, 0–1. */
  readonly fairShare: number;
  /** 100 = exactly a fair share. Read the guests well and you can beat 100. One decimal. */
  readonly score: number;
  readonly pieces: readonly PieceInfo[];
};

export const serve = (state: GameState): ServeResult | null => {
  if (!canServe(state)) return null;
  const pieces = describePieces(state);
  const left = [...pieces];
  const picks: Pick[] = [];
  for (const guest of state.level.guests) {
    let best = left[0];
    for (const p of left) if (best && prefer(guest, p, best) > 0) best = p;
    if (!best) return null;
    picks.push({ guest: guest.id, piece: best.id });
    left.splice(left.indexOf(best), 1);
  }
  const mine = left[0];
  if (!mine || left.length !== 1) return null;
  const fairShare = 1 / plates(state.level);
  return {
    picks,
    yours: mine.id,
    yourShare: mine.share,
    fairShare,
    score: roundScore((mine.share / fairShare) * 100),
    pieces,
  };
};

export const roundScore = (value: number): number => Math.round(value * 10) / 10;

/** Plays a whole round from swipes. Null when the swipes do not give exactly one piece per plate. */
export const scoreCuts = (level: Level, cuts: readonly Cut[]): ServeResult | null => serve(replay(level, cuts));

export const verdict = (score: number): string => {
  if (score >= 125) return 'Master carver';
  if (score >= 104) return 'Sneaky good';
  if (score >= 97) return 'Perfectly fair';
  if (score >= 85) return 'A bit short';
  if (score >= 60) return 'Hungry tonight';
  return 'Crumbs only';
};

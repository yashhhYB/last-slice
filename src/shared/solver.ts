import { applyCut, newGame, pieceOffset, serve, type Cut, type GameState } from "./game";
import { bbox, type Pt } from './geometry';
import { plates, type Level } from './level';
import { gauss, mulberry32, type Rng } from './rng';

/**
 * One planned knife stroke. `target` < 0 means a long swipe across the whole table;
 * otherwise the stroke stays inside one piece (chosen by index among the current pieces).
 */
type Move = { target: number; angle: number; shift: number };

const lineChord = (state: GameState, pieceIndex: number, p0: Pt, dir: Pt): Cut | null => {
  const piece = state.pieces[pieceIndex];
  if (!piece) return null;
  // Intersections of the line with the piece's edges, as parameters along the line.
  const ts: number[] = [];
  const poly = piece.poly;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (!a || !b) continue;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const den = dir.x * ey - dir.y * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((a.x - p0.x) * ey - (a.y - p0.y) * ex) / den;
    const u = ((a.x - p0.x) * dir.y - (a.y - p0.y) * dir.x) / den;
    if (u >= 0 && u <= 1) ts.push(t);
  }
  if (ts.length < 2) return null;
  ts.sort((x, y) => x - y);
  // Use the first stretch of the line that is inside the piece, trimmed so the swipe stays on it.
  const t0 = ts[0] ?? 0;
  const t1 = ts[1] ?? 0;
  if (t1 - t0 < 4) return null;
  const off = pieceOffset(piece, state.center);
  const lo = t0 + 1;
  const hi = t1 - 1;
  return {
    a: { x: p0.x + dir.x * lo + off.x, y: p0.y + dir.y * lo + off.y },
    b: { x: p0.x + dir.x * hi + off.x, y: p0.y + dir.y * hi + off.y },
  };
};

/** Turns a planned move into an actual swipe for the current state. */
const moveToCut = (state: GameState, move: Move): Cut | null => {
  const dir = { x: Math.cos(move.angle), y: Math.sin(move.angle) };
  const nrm = { x: -dir.y, y: dir.x };
  if (move.target < 0) {
    const box = bbox(state.level.outline);
    const r = Math.hypot(box.maxX - box.minX, box.maxY - box.minY) * 0.5;
    const p = { x: state.center.x + nrm.x * move.shift * r, y: state.center.y + nrm.y * move.shift * r };
    const reach = r * 1.6;
    return { a: { x: p.x - dir.x * reach, y: p.y - dir.y * reach }, b: { x: p.x + dir.x * reach, y: p.y + dir.y * reach } };
  }
  const index = move.target % state.pieces.length;
  const piece = state.pieces[index];
  if (!piece) return null;
  const box = bbox(piece.poly);
  const r = Math.hypot(box.maxX - box.minX, box.maxY - box.minY) * 0.5;
  const p0 = { x: piece.centroid.x + nrm.x * move.shift * r, y: piece.centroid.y + nrm.y * move.shift * r };
  return lineChord(state, index, p0, dir);
};

const evaluate = (level: Level, moves: readonly Move[]): { score: number; cuts: Cut[] } => {
  let state = newGame(level);
  const need = plates(level);
  for (const move of moves) {
    if (state.pieces.length >= need) break;
    const cut = moveToCut(state, move);
    if (!cut) return { score: -1, cuts: [] };
    const r = applyCut(state, cut.a, cut.b);
    if (r.kind !== 'cut') return { score: -1, cuts: [] };
    state = r.state;
  }
  if (state.pieces.length !== need) return { score: -1, cuts: [] };
  const result = serve(state);
  return { score: result?.score ?? -1, cuts: [...state.cuts] };
};

const randomMove = (rnd: Rng, maxPieces: number): Move => ({
  target: rnd() < 0.4 ? -1 : Math.floor(rnd() * maxPieces),
  angle: rnd() * Math.PI,
  shift: (rnd() - 0.5) * 1.6,
});

export type Solution = { readonly score: number; readonly cuts: readonly Cut[]; readonly tries: number };

/**
 * Finds a strong way to cut the level: random restarts plus hill climbing over knife strokes.
 * Deterministic for a given seed and budget, so the server and the build script agree.
 */
export const solve = (level: Level, budget = 4000, seed = 1): Solution => {
  const rnd = mulberry32(seed ^ level.seed);
  const need = plates(level);
  let best: { score: number; cuts: Cut[]; moves: Move[] } = { score: -1, cuts: [], moves: [] };
  let tries = 0;
  const restarts = Math.max(4, Math.round(budget / 220));
  const climb = Math.floor(budget / restarts);

  for (let r = 0; r < restarts && tries < budget; r++) {
    let moves = Array.from({ length: level.maxCuts }, () => randomMove(rnd, need));
    let cur = evaluate(level, moves);
    tries++;
    // Seed a few random starts until one is valid.
    for (let k = 0; k < 40 && cur.score < 0 && tries < budget; k++) {
      moves = Array.from({ length: level.maxCuts }, () => randomMove(rnd, need));
      cur = evaluate(level, moves);
      tries++;
    }
    if (cur.score < 0) continue;
    let temp = 1;
    for (let i = 0; i < climb && tries < budget; i++) {
      temp = 1 - i / climb;
      const next = moves.map((m) => ({ ...m }));
      const j = Math.floor(rnd() * next.length);
      const m = next[j];
      if (!m) continue;
      const roll = rnd();
      if (roll < 0.08) next[j] = randomMove(rnd, need);
      else if (roll < 0.14) m.target = rnd() < 0.4 ? -1 : Math.floor(rnd() * need);
      else {
        m.angle += gauss(rnd) * 0.25 * (0.15 + temp);
        m.shift += gauss(rnd) * 0.12 * (0.1 + temp);
      }
      const res = evaluate(level, next);
      tries++;
      if (res.score >= cur.score) {
        moves = next;
        cur = res;
      }
    }
    if (cur.score > best.score) best = { ...cur, moves };
  }
  return { score: best.score, cuts: best.cuts, tries };
};

/** The bar every published day must clear: a perfectly fair cut must be possible. */
export const FAIR_TARGET = 99;

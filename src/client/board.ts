import { crumbs, pieceOffset, replay, SPREAD, toppingOwner, touchedPieces, type Cut, type GameState, type Piece, type Split } from '../shared/game';
import { bbox, pointInPolygon, type Polygon, type Pt } from '../shared/geometry';
import type { Level, Topping } from '../shared/level';
import { INK, tracePoly, type Ctx } from './art/draw';
import { FOOD_ART, paintUnder, UNDER_PAD } from './art/foods';
import { drawTopping } from './art/toppings';

/** The board is drawn in a fixed model space and scaled to fit the canvas. */
const VIEW_W = 360;
const VIEW_H = 310;
const MAX_SCALE = 2.3;
const REVEAL_SPREAD = 0.16;

type Body = { x: number; y: number; vx: number; vy: number };
type Crumb = { x: number; y: number; vx: number; vy: number; life: number; size: number; color: string };
type Flash = { poly: Polygon; a: Pt; d: Pt; age: number };
type Seg = readonly [Pt, Pt];

export type CutFx = { a: Pt; b: Pt; splits: readonly Split[] };
export type BoardView3 = 'pieces' | 'crowd' | 'chef';

const clamp01 = (t: number): number => Math.max(0, Math.min(1, t));

const distToSeg = (p: Pt, a: Pt, b: Pt): number => {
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
    if (a && b && distToSeg(p, a, b) < 1e-3) return true;
  }
  return false;
};

/** The knife lines of a finished cut: every piece edge that is not part of the food's outline. */
export const cutSegments = (pieces: readonly Piece[], outline: Polygon): Seg[] => {
  const out: Seg[] = [];
  for (const piece of pieces) {
    const poly = piece.poly;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      if (!a || !b) continue;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (!onOutline(mid, outline)) out.push([a, b]);
    }
  }
  return out;
};

export class BoardView {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: Ctx;
  private readonly onSwipe: (a: Pt, b: Pt) => void;
  private readonly onLayout: (positions: ReadonlyMap<number, Pt>) => void;
  private readonly observer: ResizeObserver;

  private game: GameState;
  private level: Level;
  private interactive = true;
  private hint = true;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private scale = 1;

  private underLayer: HTMLCanvasElement | null = null;
  private topLayer: HTMLCanvasElement | null = null;
  private topBox = { x: 0, y: 0, w: 0, h: 0 };
  private heatLayer: HTMLCanvasElement | null = null;
  private heatSegs: Seg[] = [];

  private readonly bodies = new Map<number, Body>();
  private owners = new Map<Topping, number | null>();
  private crumbIds = new Set<number>();
  private crumbsFx: Crumb[] = [];
  private flashes: Flash[] = [];
  private drag: { id: number; a: Pt; b: Pt } | null = null;
  private view: BoardView3 = 'pieces';
  private revealed = false;
  private gathering = false;
  private chefSegs: Seg[] = [];
  private chefMine: Polygon | null = null;
  private highlight: number | null = null;
  /** Faint lines of the player's previous cut, shown while they try again. */
  private ghostSegs: Seg[] = [];
  /** The player asked their device for less motion: no screen shake, fewer flying crumbs. */
  private readonly calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private spread = SPREAD;
  private shake = 0;
  private raf = 0;
  private last = 0;
  private startedAt = performance.now();

  constructor(
    canvas: HTMLCanvasElement,
    game: GameState,
    onSwipe: (a: Pt, b: Pt) => void,
    onLayout: (positions: ReadonlyMap<number, Pt>) => void = () => undefined
  ) {
    const g = canvas.getContext('2d');
    if (!g) throw new Error('2D canvas is not available');
    this.canvas = canvas;
    this.g = g;
    this.game = game;
    this.level = game.level;
    this.onSwipe = onSwipe;
    this.onLayout = onLayout;

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
    // In the expanded game view a finger on the board must never scroll or zoom anything.
    canvas.addEventListener('touchstart', this.block, { passive: false });
    canvas.addEventListener('touchmove', this.block, { passive: false });

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.setGame(game);
    this.resize();
    void document.fonts?.load('20px "Lilita One"').then(() => this.wake());
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onCancel);
    this.canvas.removeEventListener('touchstart', this.block);
    this.canvas.removeEventListener('touchmove', this.block);
  }

  /** Show a new game state. Pass the cut that produced it to play the cut effects. */
  setGame(game: GameState, fx?: CutFx): void {
    const levelChanged = game.level !== this.level;
    this.game = game;
    this.level = game.level;
    if (levelChanged) this.buildLayers();

    const alive = new Set(game.pieces.map((p) => p.id));
    for (const piece of game.pieces) {
      if (this.bodies.has(piece.id)) continue;
      const parent = piece.from === null ? undefined : this.bodies.get(piece.from);
      const off = pieceOffset(piece, game.center, this.spread);
      this.bodies.set(piece.id, { x: parent?.x ?? off.x, y: parent?.y ?? off.y, vx: 0, vy: 0 });
    }
    if (fx) this.playCut(fx);
    for (const id of [...this.bodies.keys()]) if (!alive.has(id)) this.bodies.delete(id);
    this.owners = new Map(game.level.toppings.map((t) => [t, toppingOwner(game.pieces, t)]));
    this.crumbIds = new Set(game.pieces.length > 1 ? crumbs(game).map((p) => p.id) : []);
    this.wake();
  }

  setInteractive(value: boolean): void {
    this.interactive = value;
    if (!value) this.drag = null;
    this.hint = this.hint && value;
  }

  /** Hides the ghost-knife hint (e.g. when the player has already played). */
  stopHint(): void {
    this.hint = false;
    this.wake();
  }

  /** After serving: pieces spread a little wider so guests can sit on them. */
  reveal(): void {
    this.revealed = true;
    this.wake();
  }

  /** Lights up one piece (yours) with a golden rim. */
  setHighlight(pieceId: number | null): void {
    this.highlight = pieceId;
    this.wake();
  }

  /** Result views: your pieces, everyone's cut lines, or the chef's plan. */
  setView(view: BoardView3): void {
    this.view = view;
    this.wake();
  }

  setCrowd(crowd: readonly (readonly Cut[])[]): void {
    const segs: Seg[] = [];
    for (const cuts of crowd) segs.push(...cutSegments(replay(this.level, cuts).pieces, this.level.outline));
    this.heatSegs = segs;
    this.buildHeat();
    this.wake();
  }

  /** Shows (or clears) the previous try's cut as faint dashed lines to improve on. */
  setGhost(cuts: readonly Cut[] | null): void {
    this.ghostSegs = cuts ? cutSegments(replay(this.level, cuts).pieces, this.level.outline) : [];
    this.wake();
  }

  setChef(cuts: readonly Cut[], mine: number | null): void {
    const state = replay(this.level, cuts);
    this.chefSegs = cutSegments(state.pieces, this.level.outline);
    this.chefMine = state.pieces.find((p) => p.id === mine)?.poly ?? null;
    this.wake();
  }

  /** Slides every piece back together (before a retry swaps in a fresh cake). */
  gather(): void {
    this.gathering = true;
    this.highlight = null;
    this.wake();
  }

  /** A fresh, uncut food lands on the table: crumbs puff out around it. */
  fresh(game: GameState): void {
    this.reset(game);
    this.shake = this.calm ? 0 : 0.8;
    const colors = FOOD_ART[this.level.food].crumbs;
    const outline = this.level.outline;
    for (let i = 0; i < (this.calm ? 12 : 46); i++) {
      const p = outline[Math.floor(Math.random() * outline.length)];
      if (!p) continue;
      const len = Math.hypot(p.x, p.y) || 1;
      const speed = 40 + Math.random() * 90;
      this.crumbsFx.push({
        x: p.x,
        y: p.y,
        vx: (p.x / len) * speed,
        vy: (p.y / len) * speed,
        life: 0.5 + Math.random() * 0.5,
        size: 1 + Math.random() * 2,
        color: colors[Math.floor(Math.random() * colors.length)] ?? '#f6c445',
      });
    }
    this.wake();
  }

  reset(game: GameState): void {
    this.gathering = false;
    this.revealed = false;
    this.view = 'pieces';
    this.highlight = null;
    this.bodies.clear();
    this.crumbsFx = [];
    this.flashes = [];
    this.interactive = true;
    this.setGame(game);
  }

  // ───────────────────────── input ─────────────────────────

  private readonly block = (e: TouchEvent): void => {
    if (e.cancelable) e.preventDefault();
  };

  private toModel(e: PointerEvent): Pt {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left - this.width / 2) / this.scale,
      y: (e.clientY - r.top - this.height / 2) / this.scale,
    };
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (!this.interactive || this.drag || !e.isPrimary) return;
    e.preventDefault();
    this.hint = false;
    const p = this.toModel(e);
    this.drag = { id: e.pointerId, a: p, b: p };
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Capture is a nicety; the swipe still works inside the canvas.
    }
    this.wake();
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    e.preventDefault();
    this.drag.b = this.toModel(e);
    this.wake();
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    const { a } = this.drag;
    const b = this.toModel(e);
    this.drag = null;
    this.wake();
    this.onSwipe(a, b);
  };

  private readonly onCancel = (e: PointerEvent): void => {
    if (this.drag && e.pointerId === this.drag.id) this.drag = null;
    this.wake();
  };

  // ───────────────────────── layout and cached layers ─────────────────────────

  private resize(): void {
    const r = this.canvas.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    this.width = r.width;
    this.height = r.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.scale = Math.min(r.width / VIEW_W, r.height / VIEW_H, MAX_SCALE);
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    this.buildLayers();
    this.wake();
  }

  private buildLayers(): void {
    if (this.width < 2) return;
    const k = this.scale * this.dpr;
    const { outline, seed, food } = this.level;
    const art = FOOD_ART[food];

    const under = document.createElement('canvas');
    under.width = Math.ceil(VIEW_W * k);
    under.height = Math.ceil(VIEW_H * k);
    const ug = under.getContext('2d');
    if (ug) {
      ug.scale(k, k);
      ug.translate(VIEW_W / 2, VIEW_H / 2);
      paintUnder(ug, art.under, outline, art.depth, seed);
    }
    this.underLayer = under;

    const b = bbox(outline);
    const pad = 3;
    this.topBox = { x: b.minX - pad, y: b.minY - pad, w: b.maxX - b.minX + pad * 2, h: b.maxY - b.minY + pad * 2 };
    const top = document.createElement('canvas');
    top.width = Math.ceil(this.topBox.w * k);
    top.height = Math.ceil(this.topBox.h * k);
    const tg = top.getContext('2d');
    if (tg) {
      tg.scale(k, k);
      tg.translate(-this.topBox.x, -this.topBox.y);
      art.paintTop(tg, outline, seed);
    }
    this.topLayer = top;
    this.buildHeat();
  }

  /** Everyone's cut lines, drawn once: where many people cut, the ink piles up. */
  private buildHeat(): void {
    if (this.width < 2 || this.heatSegs.length === 0) {
      this.heatLayer = null;
      return;
    }
    const k = this.scale * this.dpr;
    const layer = document.createElement('canvas');
    layer.width = Math.ceil(this.topBox.w * k);
    layer.height = Math.ceil(this.topBox.h * k);
    const g = layer.getContext('2d');
    if (!g) return;
    g.scale(k, k);
    g.translate(-this.topBox.x, -this.topBox.y);
    const players = Math.max(1, this.heatSegs.length / 4);
    const alpha = Math.max(0.05, Math.min(0.5, 2.2 / players));
    g.lineCap = 'round';
    g.lineWidth = 3.2;
    g.strokeStyle = `rgba(229, 72, 77, ${alpha})`;
    g.globalCompositeOperation = 'source-over';
    for (const [a, b] of this.heatSegs) {
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
    this.heatLayer = layer;
  }

  // ───────────────────────── effects ─────────────────────────

  private playCut(fx: CutFx): void {
    const len = Math.hypot(fx.b.x - fx.a.x, fx.b.y - fx.a.y) || 1;
    const d = { x: (fx.b.x - fx.a.x) / len, y: (fx.b.y - fx.a.y) / len };
    const n = { x: -d.y, y: d.x };
    const colors = FOOD_ART[this.level.food].crumbs;
    this.shake = this.calm ? 0 : 1;

    for (const { parent, children } of fx.splits) {
      const off = pieceOffset(parent, this.game.center);
      const a = { x: fx.a.x - off.x, y: fx.a.y - off.y };
      this.flashes.push({ poly: parent.poly, a, d, age: 0 });

      for (const child of children) {
        const body = this.bodies.get(child.id);
        if (!body) continue;
        const side = Math.sign((child.centroid.x - a.x) * n.x + (child.centroid.y - a.y) * n.y) || 1;
        body.vx += n.x * side * 95;
        body.vy += n.y * side * 95;
      }

      const onCake: Pt[] = [];
      for (let t = -420; t <= 420; t += 5) {
        const p = { x: a.x + d.x * t, y: a.y + d.y * t };
        if (pointInPolygon(p, parent.poly)) onCake.push(p);
      }
      const count = this.calm ? 5 : Math.min(22, Math.max(6, Math.round(onCake.length / 2)));
      for (let i = 0; i < count; i++) {
        const p = onCake[Math.floor(Math.random() * onCake.length)];
        if (!p) break;
        const side = Math.random() < 0.5 ? -1 : 1;
        const speed = 30 + Math.random() * 110;
        this.crumbsFx.push({
          x: p.x + off.x,
          y: p.y + off.y,
          vx: n.x * side * speed + d.x * (Math.random() - 0.5) * 70,
          vy: n.y * side * speed + d.y * (Math.random() - 0.5) * 70,
          life: 0.55 + Math.random() * 0.5,
          size: 1.1 + Math.random() * 2.1,
          color: colors[Math.floor(Math.random() * colors.length)] ?? '#f6c445',
        });
      }
    }
  }

  // ───────────────────────── loop ─────────────────────────

  private wake(): void {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number): void => {
    const dt = Math.min(0.034, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    const busy = this.update(dt);
    this.draw(now);
    this.reportLayout();
    this.raf = busy ? requestAnimationFrame(this.frame) : 0;
  };

  private targetSpread(): number {
    if (this.view !== 'pieces' || this.gathering) return 0;
    return this.revealed ? REVEAL_SPREAD : SPREAD;
  }

  private update(dt: number): boolean {
    let busy = this.hint || this.drag !== null || this.crumbIds.size > 0;
    const target = this.targetSpread();
    if (Math.abs(target - this.spread) > 0.0005) {
      this.spread += (target - this.spread) * Math.min(1, dt * 7);
      busy = true;
    } else {
      this.spread = target;
    }

    for (const piece of this.game.pieces) {
      const body = this.bodies.get(piece.id);
      if (!body) continue;
      const t = pieceOffset(piece, this.game.center, this.spread);
      body.vx += ((t.x - body.x) * 260 - body.vx * 19) * dt;
      body.vy += ((t.y - body.y) * 260 - body.vy * 19) * dt;
      body.x += body.vx * dt;
      body.y += body.vy * dt;
      if (Math.abs(t.x - body.x) + Math.abs(t.y - body.y) > 0.05 || Math.abs(body.vx) + Math.abs(body.vy) > 1) {
        busy = true;
      } else {
        body.x = t.x;
        body.y = t.y;
        body.vx = 0;
        body.vy = 0;
      }
    }

    for (const c of this.crumbsFx) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      const drag = Math.exp(-6 * dt);
      c.vx *= drag;
      c.vy *= drag;
      c.life -= dt;
    }
    this.crumbsFx = this.crumbsFx.filter((c) => c.life > 0);
    for (const f of this.flashes) f.age += dt;
    this.flashes = this.flashes.filter((f) => f.age < 0.26);
    this.shake = Math.max(0, this.shake - dt * 5);
    if (this.crumbsFx.length > 0 || this.flashes.length > 0 || this.shake > 0) busy = true;
    return busy;
  }

  /** Where each piece's centre is on screen, in CSS pixels from the canvas's top-left. */
  private reportLayout(): void {
    const out = new Map<number, Pt>();
    for (const piece of this.game.pieces) {
      const b = this.bodies.get(piece.id);
      if (!b) continue;
      out.set(piece.id, {
        x: this.width / 2 + (piece.centroid.x + b.x) * this.scale,
        y: this.height / 2 + (piece.centroid.y + b.y) * this.scale,
      });
    }
    this.onLayout(out);
  }

  // ───────────────────────── drawing ─────────────────────────

  private draw(now: number): void {
    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.width, this.height);

    const wobble = this.shake * this.shake * 2.4;
    g.translate(this.width / 2 + Math.sin(now / 17) * wobble, this.height / 2 + Math.cos(now / 13) * wobble);
    g.scale(this.scale, this.scale);
    g.lineJoin = 'round';
    g.lineCap = 'round';

    if (this.underLayer) g.drawImage(this.underLayer, -VIEW_W / 2, -VIEW_H / 2, VIEW_W, VIEW_H);

    const depth = FOOD_ART[this.level.food].depth;
    const pos = (piece: Piece): Body => this.bodies.get(piece.id) ?? { x: 0, y: 0, vx: 0, vy: 0 };
    const pieces = [...this.game.pieces].sort((p, q) => p.centroid.y - q.centroid.y);

    for (const piece of pieces) {
      const b = pos(piece);
      tracePoly(g, piece.poly, b.x + 1.5, b.y + depth + 4);
      g.fillStyle = 'rgba(40, 22, 10, 0.24)';
      g.fill();
    }
    for (const piece of pieces) this.drawPiece(piece, pos(piece), now);

    if (this.view === 'crowd' && this.heatLayer) {
      g.drawImage(this.heatLayer, this.topBox.x, this.topBox.y, this.topBox.w, this.topBox.h);
    }
    if (this.view === 'chef') this.drawChef();
    if (this.interactive && this.view === 'pieces' && this.ghostSegs.length > 0) this.drawGhost();

    this.drawFlashes();
    this.drawCrumbs();
    if (this.drag) this.drawDrag(this.drag.a, this.drag.b);
    if (this.hint) this.drawHint(now);
  }

  private drawPiece(piece: Piece, b: Body, now: number): void {
    const g = this.g;
    const art = FOOD_ART[this.level.food];
    const depth = art.depth;
    g.strokeStyle = INK;
    g.fillStyle = INK;
    g.lineWidth = 3.6;
    for (let i = 0; i <= depth; i += 1.75) {
      tracePoly(g, piece.poly, b.x, b.y + i);
      g.stroke();
      g.fill();
    }
    for (let i = depth; i >= 1; i--) {
      tracePoly(g, piece.poly, b.x, b.y + i);
      g.fillStyle = i > depth * 0.55 ? art.side[1] : art.side[0];
      g.fill();
    }
    g.save();
    tracePoly(g, piece.poly, b.x, b.y);
    g.clip();
    if (this.topLayer) g.drawImage(this.topLayer, this.topBox.x + b.x, this.topBox.y + b.y, this.topBox.w, this.topBox.h);
    tracePoly(g, piece.poly, b.x, b.y);
    g.lineWidth = 7;
    g.strokeStyle = 'rgba(255, 240, 180, 0.2)';
    g.stroke();
    g.restore();

    // Toppings ride on their piece.
    for (const [t, owner] of this.owners) if (owner === piece.id) drawTopping(g, t.kind, t.x + b.x, t.y + b.y);

    tracePoly(g, piece.poly, b.x, b.y);
    g.lineWidth = 3.4;
    g.strokeStyle = INK;
    g.stroke();

    if (this.highlight === piece.id && this.view === 'pieces') {
      const pulse = 0.5 + 0.5 * Math.sin(now / 220);
      tracePoly(g, piece.poly, b.x, b.y);
      g.lineWidth = 5 + pulse * 2;
      g.strokeStyle = '#ffd35a';
      g.stroke();
      tracePoly(g, piece.poly, b.x, b.y);
      g.lineWidth = 1.6;
      g.strokeStyle = INK;
      g.stroke();
    }

    // Too small to serve: a red dashed rim that breathes.
    if (this.crumbIds.has(piece.id) && this.view === 'pieces') {
      const pulse = 0.5 + 0.5 * Math.sin(now / 160);
      tracePoly(g, piece.poly, b.x, b.y);
      g.setLineDash([6, 5]);
      g.lineWidth = 3 + pulse * 1.5;
      g.strokeStyle = '#e5484d';
      g.stroke();
      g.setLineDash([]);
    }
  }

  private drawGhost(): void {
    const g = this.g;
    g.lineCap = 'round';
    g.setLineDash([2, 7]);
    g.lineWidth = 2.6;
    g.strokeStyle = 'rgba(255, 248, 230, 0.85)';
    for (const [a, b] of this.ghostSegs) {
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
    g.setLineDash([]);
  }

  private drawChef(): void {
    const g = this.g;
    if (this.chefMine) {
      tracePoly(g, this.chefMine);
      g.fillStyle = 'rgba(255, 211, 90, 0.6)';
      g.fill();
      tracePoly(g, this.chefMine);
      g.lineWidth = 4;
      g.strokeStyle = '#fff4dc';
      g.stroke();
    }
    g.lineCap = 'round';
    for (const [w, color] of [
      [6, INK],
      [3, '#ffd35a'],
    ] as const) {
      g.setLineDash(w === 6 ? [] : [9, 7]);
      g.lineWidth = w;
      g.strokeStyle = color;
      for (const [a, b] of this.chefSegs) {
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
      }
    }
    g.setLineDash([]);
  }

  private clipped(poly: Polygon, at: Pt, paint: () => void): void {
    const g = this.g;
    g.save();
    g.translate(at.x, at.y);
    tracePoly(g, poly);
    g.clip();
    paint();
    g.restore();
  }

  private drawFlashes(): void {
    const g = this.g;
    for (const f of this.flashes) {
      const t = f.age / 0.26;
      this.clipped(f.poly, { x: 0, y: 0 }, () => {
        g.beginPath();
        g.moveTo(f.a.x - f.d.x * 600, f.a.y - f.d.y * 600);
        g.lineTo(f.a.x + f.d.x * 600, f.a.y + f.d.y * 600);
        g.lineWidth = 12 * (1 - t) + 1;
        g.strokeStyle = `rgba(255, 255, 255, ${0.95 * (1 - t)})`;
        g.stroke();
      });
    }
  }

  private drawCrumbs(): void {
    const g = this.g;
    for (const c of this.crumbsFx) {
      g.globalAlpha = clamp01(c.life * 3.5);
      g.beginPath();
      g.arc(c.x, c.y, c.size, 0, Math.PI * 2);
      g.fillStyle = c.color;
      g.fill();
      g.lineWidth = 0.7;
      g.strokeStyle = INK;
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  private drawDrag(a: Pt, b: Pt): void {
    const g = this.g;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 2) return;
    const d = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    const n = { x: -d.y, y: d.x };

    for (const piece of touchedPieces(this.game, a, b)) {
      const off = pieceOffset(piece, this.game.center);
      const body = this.bodies.get(piece.id) ?? { x: off.x, y: off.y };
      this.clipped(piece.poly, { x: body.x, y: body.y }, () => {
        const p = { x: a.x - off.x, y: a.y - off.y };
        g.beginPath();
        g.moveTo(p.x - d.x * 600, p.y - d.y * 600);
        g.lineTo(p.x + d.x * 600, p.y + d.y * 600);
        g.setLineDash([7, 6]);
        g.lineWidth = 4.4;
        g.strokeStyle = 'rgba(59, 33, 16, 0.75)';
        g.stroke();
        g.lineWidth = 2;
        g.strokeStyle = '#fff8e6';
        g.stroke();
        g.setLineDash([]);
      });
    }

    const w = 4.2;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x + n.x * w, b.y + n.y * w);
    g.lineTo(b.x + d.x * w * 1.6, b.y + d.y * w * 1.6);
    g.lineTo(b.x - n.x * w, b.y - n.y * w);
    g.closePath();
    g.fillStyle = 'rgba(255, 255, 255, 0.92)';
    g.fill();
    g.lineWidth = 1.6;
    g.strokeStyle = INK;
    g.stroke();
  }

  /** A ghost knife that keeps slicing until the player touches the board. */
  private drawHint(now: number): void {
    const g = this.g;
    const box = bbox(this.level.outline);
    const top = box.minY - 6;
    const bottom = box.maxY + 6;
    const x = (box.minX + box.maxX) / 2 - (box.maxX - box.minX) * 0.12;
    const cycle = ((now - this.startedAt) % 2100) / 2100;
    const t = clamp01((cycle - 0.12) / 0.55);
    const eased = t * t * (3 - 2 * t);
    const y = top + (bottom - top) * eased;
    const fade = cycle < 0.12 ? cycle / 0.12 : cycle > 0.8 ? clamp01((1 - cycle) / 0.2) : 1;

    g.save();
    g.globalAlpha = fade;
    g.beginPath();
    g.moveTo(x, top);
    g.lineTo(x, y);
    g.setLineDash([7, 6]);
    g.lineWidth = 4.4;
    g.strokeStyle = 'rgba(59, 33, 16, 0.75)';
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = '#fff8e6';
    g.stroke();
    g.setLineDash([]);

    g.translate(x, y);
    g.rotate(0.5);
    g.lineWidth = 2.6;
    g.strokeStyle = INK;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(11, -18, 8, -44);
    g.lineTo(-4, -44);
    g.closePath();
    g.fillStyle = '#eef2f6';
    g.fill();
    g.stroke();
    g.beginPath();
    g.roundRect(-5.5, -72, 15, 29, 6);
    g.fillStyle = '#e5484d';
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(4, -12);
    g.lineTo(5, -36);
    g.lineWidth = 1.6;
    g.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    g.stroke();
    g.restore();
  }
}

/** Renders a whole, uncut food to a small canvas (for the inline start screen and teasers). */
export const paintPreview = (canvas: HTMLCanvasElement, level: Level, cssW: number, cssH: number): void => {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const g = canvas.getContext('2d');
  if (!g) return;
  const art = FOOD_ART[level.food];
  const b = bbox(level.outline);
  const w = b.maxX - b.minX + UNDER_PAD * 2 + 30;
  const h = b.maxY - b.minY + UNDER_PAD * 2 + art.depth + 30;
  const k = Math.min(cssW / w, cssH / h);
  g.setTransform(dpr * k, 0, 0, dpr * k, (cssW * dpr) / 2, (cssH * dpr) / 2);
  g.translate(-(b.minX + b.maxX) / 2, -(b.minY + b.maxY) / 2);
  paintUnder(g, art.under, level.outline, art.depth, level.seed);
  g.fillStyle = INK;
  for (let i = 0; i <= art.depth; i += 1.75) {
    tracePoly(g, level.outline, 0, i);
    g.lineWidth = 3.6;
    g.strokeStyle = INK;
    g.stroke();
    g.fill();
  }
  for (let i = art.depth; i >= 1; i--) {
    tracePoly(g, level.outline, 0, i);
    g.fillStyle = i > art.depth * 0.55 ? art.side[1] : art.side[0];
    g.fill();
  }
  art.paintTop(g, level.outline, level.seed);
  for (const t of level.toppings) drawTopping(g, t.kind, t.x, t.y);
  tracePoly(g, level.outline);
  g.lineWidth = 3.4;
  g.strokeStyle = INK;
  g.stroke();
};

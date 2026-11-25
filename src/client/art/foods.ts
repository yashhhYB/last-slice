import { bbox, pointInPolygon, type Polygon } from '../../shared/geometry';
import type { FoodId } from '../../shared/level';
import {
  circlePoints,
  gloss,
  INK,
  insideSampler,
  mulberry32,
  outerEdgeTest,
  roundRectPoints,
  speckle,
  strokeFacing,
  tracePoly,
  traceWobbly,
  type Ctx,
} from './draw';

export type Under = 'tray' | 'board' | 'plate' | 'tin' | 'foil';

export type FoodArt = {
  /** Paints the top face of the whole food (later clipped to each piece). */
  readonly paintTop: (g: Ctx, outline: Polygon, seed: number) => void;
  /** Colours of a cut side, top to bottom. */
  readonly side: readonly [string, string];
  readonly depth: number;
  readonly crumbs: readonly string[];
  readonly under: Under;
};

const clipTo = (g: Ctx, outline: Polygon, paint: () => void) => {
  g.save();
  tracePoly(g, outline);
  g.clip();
  paint();
  g.restore();
};

const edgeShade = (g: Ctx, outline: Polygon, rgb: string, bands: readonly (readonly [number, number])[]) => {
  g.lineJoin = 'round';
  for (const [width, alpha] of bands) {
    tracePoly(g, outline);
    g.lineWidth = width;
    g.strokeStyle = `rgba(${rgb}, ${alpha})`;
    g.stroke();
  }
};

const fillBox = (g: Ctx, outline: Polygon, style: string | CanvasGradient) => {
  const b = bbox(outline);
  g.fillStyle = style;
  g.fillRect(b.minX - 6, b.minY - 6, b.maxX - b.minX + 12, b.maxY - b.minY + 12);
};

const centerOf = (outline: Polygon) => {
  const b = bbox(outline);
  return { cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2, w: b.maxX - b.minX, h: b.maxY - b.minY };
};

// ───────────────────────── revani ─────────────────────────

const paintRevani = (g: Ctx, outline: Polygon, seed: number) => {
  const rnd = mulberry32(seed);
  const sample = insideSampler(outline, rnd, pointInPolygon);
  const { cx, cy, w, h } = centerOf(outline);
  clipTo(g, outline, () => {
    const bake = g.createRadialGradient(cx - w * 0.1, cy - h * 0.15, 10, cx, cy, Math.hypot(w, h) * 0.6);
    bake.addColorStop(0, '#fbd457');
    bake.addColorStop(0.6, '#f2b83d');
    bake.addColorStop(1, '#e09a2a');
    fillBox(g, outline, bake);
    for (let i = 0; i < 40; i++) {
      const p = sample();
      g.beginPath();
      g.ellipse(p.x, p.y, 12 + rnd() * 30, 8 + rnd() * 18, rnd() * Math.PI, 0, Math.PI * 2);
      g.fillStyle = rnd() < 0.5 ? 'rgba(196, 110, 20, 0.07)' : 'rgba(255, 236, 150, 0.09)';
      g.fill();
    }
    edgeShade(g, outline, '150, 70, 12', [
      [44, 0.07],
      [28, 0.1],
      [15, 0.14],
      [7, 0.2],
    ]);
    speckle(g, sample, rnd, 1300, ['#c9801c', '#ffe9a0', '#b8691a', '#fff3c4'], [0.35, 1.1], [0.35, 0.75]);
    speckle(g, sample, rnd, 60, ['rgba(140, 70, 14, 0.4)'], [0.8, 2], [1, 1]);
    // Coconut flakes.
    g.lineCap = 'round';
    for (let i = 0; i < 140; i++) {
      const p = sample();
      const a = rnd() * Math.PI;
      const len = 1.6 + rnd() * 2.6;
      g.beginPath();
      g.moveTo(p.x - Math.cos(a) * len, p.y - Math.sin(a) * len);
      g.lineTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len);
      g.lineWidth = 2.6;
      g.strokeStyle = 'rgba(59, 33, 16, 0.4)';
      g.stroke();
      g.lineWidth = 1.6;
      g.strokeStyle = '#fffaf0';
      g.stroke();
    }
    gloss(g, sample, rnd, 9);
  });
};

// ───────────────────────── pizza ─────────────────────────

const paintPizza = (g: Ctx, outline: Polygon, seed: number) => {
  const rnd = mulberry32(seed);
  const sample = insideSampler(outline, rnd, pointInPolygon);
  clipTo(g, outline, () => {
    // Crust underneath everything.
    fillBox(g, outline, '#e8b35c');
    speckle(g, sample, rnd, 400, ['#c98a3c', '#f6d08a'], [0.4, 1.2], [0.4, 0.8]);
    // Sauce: the outline shrunk inward by stroking the crust over it.
    g.save();
    tracePoly(g, outline);
    g.fillStyle = '#d9472b';
    g.fill();
    for (let i = 0; i < 30; i++) {
      const p = sample();
      g.beginPath();
      g.ellipse(p.x, p.y, 8 + rnd() * 18, 6 + rnd() * 12, rnd() * Math.PI, 0, Math.PI * 2);
      g.fillStyle = rnd() < 0.5 ? 'rgba(160, 30, 20, 0.25)' : 'rgba(240, 110, 60, 0.2)';
      g.fill();
    }
    // Melted cheese blobs.
    for (let i = 0; i < 46; i++) {
      const p = sample();
      g.beginPath();
      g.ellipse(p.x, p.y, 10 + rnd() * 16, 8 + rnd() * 12, rnd() * Math.PI, 0, Math.PI * 2);
      g.fillStyle = rnd() < 0.7 ? '#fbe08c' : '#f7cf63';
      g.fill();
    }
    // Browned bubbles.
    for (let i = 0; i < 26; i++) {
      const p = sample();
      g.beginPath();
      g.arc(p.x, p.y, 1.5 + rnd() * 3, 0, Math.PI * 2);
      g.fillStyle = 'rgba(190, 110, 30, 0.55)';
      g.fill();
    }
    g.restore();
    // The crust ring: a thick stroke along the outline, with an inked inner edge.
    tracePoly(g, outline);
    g.lineJoin = 'round';
    g.lineWidth = 40;
    g.strokeStyle = '#e3a94f';
    g.stroke();
    edgeShade(g, outline, '255, 230, 170', [[30, 0.35]]);
    edgeShade(g, outline, '150, 80, 20', [
      [12, 0.25],
      [6, 0.3],
    ]);
    // Char spots on the crust.
    for (let i = 0; i < 60; i++) {
      const p = sample();
      g.beginPath();
      g.arc(p.x, p.y, 0.8 + rnd() * 1.8, 0, Math.PI * 2);
      g.fillStyle = 'rgba(110, 50, 10, 0.25)';
      g.fill();
    }
    // A few basil leaves.
    for (let i = 0; i < 4; i++) {
      const p = sample();
      g.save();
      g.translate(p.x, p.y);
      g.rotate(rnd() * Math.PI * 2);
      g.beginPath();
      g.moveTo(-7, 0);
      g.quadraticCurveTo(0, -6, 7, 0);
      g.quadraticCurveTo(0, 6, -7, 0);
      g.fillStyle = '#3f8f3a';
      g.fill();
      g.lineWidth = 1.4;
      g.strokeStyle = INK;
      g.stroke();
      g.restore();
    }
    gloss(g, sample, rnd, 6, 0.8);
  });
};

// ───────────────────────── cherry pie ─────────────────────────

const paintPie = (g: Ctx, outline: Polygon, seed: number) => {
  const rnd = mulberry32(seed);
  const sample = insideSampler(outline, rnd, pointInPolygon);
  const { cx, cy, w, h } = centerOf(outline);
  clipTo(g, outline, () => {
    // Cherry filling.
    const fill = g.createRadialGradient(cx - 20, cy - 20, 10, cx, cy, Math.max(w, h) * 0.6);
    fill.addColorStop(0, '#c2213a');
    fill.addColorStop(1, '#7d0f22');
    fillBox(g, outline, fill);
    for (let i = 0; i < 40; i++) {
      const p = sample();
      g.beginPath();
      g.arc(p.x, p.y, 3 + rnd() * 5, 0, Math.PI * 2);
      g.fillStyle = rnd() < 0.5 ? 'rgba(255, 90, 110, 0.35)' : 'rgba(70, 0, 15, 0.35)';
      g.fill();
    }
    // Lattice: woven pastry strips both ways.
    const b = bbox(outline);
    const strip = (x0: number, y0: number, x1: number, y1: number) => {
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.lineCap = 'butt';
      g.lineWidth = 17;
      g.strokeStyle = INK;
      g.stroke();
      g.lineWidth = 13;
      g.strokeStyle = '#eab865';
      g.stroke();
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(255, 240, 200, 0.6)';
      g.stroke();
    };
    const span = Math.max(b.maxX - b.minX, b.maxY - b.minY);
    for (let k = -span; k <= span; k += 46) strip(cx + k - span, cy - span, cx + k + span, cy + span);
    for (let k = -span; k <= span; k += 46) strip(cx + k + span, cy - span, cx + k - span, cy + span);
    // Sugar sparkles.
    speckle(g, sample, rnd, 220, ['#fffaf0', '#ffe9b8'], [0.4, 1], [0.6, 1]);
    // Fluted crust around the edge.
    const ring = outline;
    const outer = outerEdgeTest(outline);
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i];
      if (!p || i % 2 === 1 || !outer(p)) continue;
      g.beginPath();
      g.arc(p.x, p.y, 15, 0, Math.PI * 2);
      g.fillStyle = '#e7b260';
      g.fill();
      g.lineWidth = 2.4;
      g.strokeStyle = INK;
      g.stroke();
      g.beginPath();
      g.arc(p.x - 3, p.y - 3, 6, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255, 236, 190, 0.6)';
      g.fill();
    }
    edgeShade(g, outline, '140, 70, 20', [[8, 0.25]]);
    gloss(g, sample, rnd, 5, 0.7);
  });
};

// ───────────────────────── watermelon ─────────────────────────

const paintWatermelon = (g: Ctx, outline: Polygon, seed: number) => {
  const rnd = mulberry32(seed);
  const sample = insideSampler(outline, rnd, pointInPolygon);
  const { cx, cy, w } = centerOf(outline);
  clipTo(g, outline, () => {
    const flesh = g.createRadialGradient(cx, cy - 30, 10, cx, cy, w * 0.6);
    flesh.addColorStop(0, '#ff6d77');
    flesh.addColorStop(1, '#e43b4c');
    fillBox(g, outline, flesh);
    // Juicy grain.
    g.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      const p = sample();
      const a = Math.atan2(p.y - cy, p.x - cx) + (rnd() - 0.5) * 0.3;
      const len = 6 + rnd() * 14;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len);
      g.lineWidth = 1.5 + rnd() * 2;
      g.strokeStyle = rnd() < 0.5 ? 'rgba(255, 170, 175, 0.4)' : 'rgba(180, 20, 40, 0.25)';
      g.stroke();
    }
    speckle(g, sample, rnd, 260, ['#ffd1d5', '#ffffff'], [0.3, 0.9], [0.3, 0.7]);
    // Rind on every outer edge except the flat cut face (which faces up).
    const rind = (width: number, color: string) => strokeFacing(g, outline, (_nx, ny) => ny > -0.75, width, color);
    rind(46, '#2f7d32');
    rind(34, '#5ea83f');
    rind(26, '#d8efb0');
    rind(18, '#f5f7de');
    rind(10, '#ff8c95');
    // Dark rind stripes.
    gloss(g, sample, rnd, 7, 0.9);
  });
};

// ───────────────────────── chocolate bar ─────────────────────────

const paintChocolate = (g: Ctx, outline: Polygon, seed: number) => {
  const rnd = mulberry32(seed);
  const sample = insideSampler(outline, rnd, pointInPolygon);
  const b = bbox(outline);
  clipTo(g, outline, () => {
    const base = g.createLinearGradient(b.minX, b.minY, b.maxX, b.maxY);
    base.addColorStop(0, '#7b4527');
    base.addColorStop(1, '#5a301a');
    fillBox(g, outline, base);
    // Embossed blocks.
    const cols = 6;
    const rows = 4;
    const bw = (b.maxX - b.minX) / cols;
    const bh = (b.maxY - b.minY) / rows;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const x = b.minX + i * bw + 5;
        const y = b.minY + j * bh + 5;
        g.beginPath();
        g.roundRect(x, y, bw - 10, bh - 10, 4);
        g.fillStyle = '#6a391f';
        g.fill();
        g.lineWidth = 2.5;
        g.strokeStyle = 'rgba(255, 210, 170, 0.22)';
        g.beginPath();
        g.moveTo(x, y + bh - 10);
        g.lineTo(x, y);
        g.lineTo(x + bw - 10, y);
        g.stroke();
        g.strokeStyle = 'rgba(30, 10, 0, 0.45)';
        g.beginPath();
        g.moveTo(x + bw - 10, y);
        g.lineTo(x + bw - 10, y + bh - 10);
        g.lineTo(x, y + bh - 10);
        g.stroke();
      }
    }
    speckle(g, sample, rnd, 260, ['#8a5432', '#3e1e0e'], [0.3, 0.9], [0.3, 0.6]);
    gloss(g, sample, rnd, 7, 0.7);
  });
};

// ───────────────────────── cheese wedge ─────────────────────────

const paintCheese = (g: Ctx, outline: Polygon, seed: number) => {
  const rnd = mulberry32(seed);
  const sample = insideSampler(outline, rnd, pointInPolygon);
  const { cx, cy, w } = centerOf(outline);
  clipTo(g, outline, () => {
    const base = g.createRadialGradient(cx + 20, cy - 20, 10, cx, cy, w * 0.7);
    base.addColorStop(0, '#ffe27a');
    base.addColorStop(1, '#f4c13f');
    fillBox(g, outline, base);
    for (let i = 0; i < 30; i++) {
      const p = sample();
      g.beginPath();
      g.ellipse(p.x, p.y, 10 + rnd() * 24, 8 + rnd() * 14, rnd() * Math.PI, 0, Math.PI * 2);
      g.fillStyle = rnd() < 0.5 ? 'rgba(230, 160, 30, 0.12)' : 'rgba(255, 245, 190, 0.18)';
      g.fill();
    }
    // Tiny salt crystals.
    speckle(g, sample, rnd, 160, ['#fff8d8', '#e6a92a'], [0.3, 0.9], [0.4, 0.9]);
    // Waxy rind on the curved back (the edges facing left).
    strokeFacing(g, outline, (nx) => nx < -0.55, 30, '#e48a1f');
    strokeFacing(g, outline, (nx) => nx < -0.55, 20, '#f29b2b');
    strokeFacing(g, outline, (nx) => nx < -0.55, 8, 'rgba(255, 220, 150, 0.6)');
    gloss(g, sample, rnd, 4, 0.6);
  });
};

export const FOOD_ART: Readonly<Record<FoodId, FoodArt>> = {
  revani: { paintTop: paintRevani, side: ['#eaae3c', '#c47a1c'], depth: 7, crumbs: ['#f6c445', '#e39a2b', '#fff1c9'], under: 'tray' },
  pizza: { paintTop: paintPizza, side: ['#e8b25a', '#b9772b'], depth: 5, crumbs: ['#e8b35c', '#d9472b', '#fbe08c'], under: 'board' },
  pie: { paintTop: paintPie, side: ['#e7b765', '#9e2033'], depth: 9, crumbs: ['#e7b260', '#c2213a', '#ffe9b8'], under: 'tin' },
  watermelon: { paintTop: paintWatermelon, side: ['#f0505e', '#b8303d'], depth: 6, crumbs: ['#ff6d77', '#ffd1d5', '#1f1612'], under: 'plate' },
  chocolate: { paintTop: paintChocolate, side: ['#7a4325', '#4f2a16'], depth: 7, crumbs: ['#7b4527', '#5a301a', '#c48d52'], under: 'foil' },
  cheese: { paintTop: paintCheese, side: ['#f7cf5a', '#e0a92e'], depth: 10, crumbs: ['#ffe27a', '#f4c13f', '#fff8d8'], under: 'board' },
};

// ───────────────────────── what the food sits on ─────────────────────────

export const UNDER_PAD = 15;

/** Paints the dish under the food. Drawn once to its own layer. */
export const paintUnder = (g: Ctx, under: Under, outline: Polygon, depth: number, seed: number): void => {
  const rnd = mulberry32(seed ^ 0x7a11);
  const b = bbox(outline);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2 + depth / 2;
  const round = under === 'board' || under === 'plate' || under === 'tin';
  // Round dishes are ovals hugging the food, so wide foods are not swamped by a huge plate.
  const rx = (b.maxX - b.minX) / 2 + UNDER_PAD + 6;
  const ry = (b.maxY - b.minY) / 2 + UNDER_PAD + 6 + depth / 2;
  const r = Math.max(rx, ry);
  const x = b.minX - UNDER_PAD;
  const y = b.minY - UNDER_PAD;
  const w = b.maxX - b.minX + UNDER_PAD * 2;
  const h = b.maxY - b.minY + UNDER_PAD * 2 + depth;
  const rim = round ? circlePoints(cx, cy, rx, 9, ry) : roundRectPoints(x, y, w, h, 24);
  const inner = round ? circlePoints(cx, cy, rx - 9, 9, ry - 9) : roundRectPoints(x + 8, y + 8, w - 16, h - 16, 17);

  // Shadow on the tablecloth.
  g.save();
  g.translate(0, 9);
  traceWobbly(g, rim, 0, rnd);
  g.fillStyle = 'rgba(59, 33, 16, 0.22)';
  g.fill();
  g.restore();

  const outlineInk = (pts: typeof rim, width: number) => {
    traceWobbly(g, pts, 0.9, rnd);
    g.lineJoin = 'round';
    g.lineWidth = width;
    g.strokeStyle = INK;
    g.stroke();
  };

  if (under === 'board') {
    traceWobbly(g, rim, 0.9, rnd);
    const wood = g.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
    wood.addColorStop(0, '#d9a066');
    wood.addColorStop(1, '#b27440');
    g.fillStyle = wood;
    g.fill();
    g.save();
    traceWobbly(g, rim, 0, rnd);
    g.clip();
    for (let i = 0; i < 26; i++) {
      const yy = cy - r + (i / 26) * r * 2 + (rnd() - 0.5) * 6;
      g.beginPath();
      g.moveTo(cx - r, yy);
      g.bezierCurveTo(cx - r / 3, yy + (rnd() - 0.5) * 14, cx + r / 3, yy + (rnd() - 0.5) * 14, cx + r, yy);
      g.lineWidth = 1 + rnd() * 1.5;
      g.strokeStyle = `rgba(110, 60, 25, ${0.15 + rnd() * 0.2})`;
      g.stroke();
    }
    g.restore();
    outlineInk(rim, 4);
    return;
  }

  if (under === 'plate') {
    traceWobbly(g, rim, 0.9, rnd);
    g.fillStyle = '#fbf7ef';
    g.fill();
    outlineInk(rim, 4);
    traceWobbly(g, circlePoints(cx, cy, rx - 7, 9, ry - 7), 0.6, rnd);
    g.lineWidth = 3.5;
    g.strokeStyle = '#6c9bd2';
    g.stroke();
    traceWobbly(g, inner, 0.6, rnd);
    g.fillStyle = '#f1ece1';
    g.fill();
    g.lineWidth = 1.6;
    g.strokeStyle = 'rgba(59, 33, 16, 0.4)';
    g.stroke();
    g.beginPath();
    g.ellipse(cx, cy, rx - 4, ry - 4, 0, Math.PI * 1.1, Math.PI * 1.4);
    g.lineWidth = 2.4;
    g.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    g.stroke();
    return;
  }

  if (under === 'foil') {
    traceWobbly(g, rim, 1.2, rnd);
    g.fillStyle = '#c9ced6';
    g.fill();
    g.save();
    traceWobbly(g, rim, 0, rnd);
    g.clip();
    for (let i = 0; i < 70; i++) {
      const px = x + rnd() * w;
      const py = y + rnd() * h;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + (rnd() - 0.5) * 30, py + (rnd() - 0.5) * 30);
      g.lineTo(px + (rnd() - 0.5) * 30, py + (rnd() - 0.5) * 30);
      g.closePath();
      g.fillStyle = rnd() < 0.5 ? 'rgba(255, 255, 255, 0.35)' : 'rgba(90, 100, 115, 0.2)';
      g.fill();
    }
    g.restore();
    outlineInk(rim, 3.5);
    // A strip of red paper wrapper peeking out at one end.
    g.save();
    traceWobbly(g, rim, 0, rnd);
    g.clip();
    g.fillStyle = '#d6363b';
    g.fillRect(x + w - 34, y - 5, 40, h + 10);
    g.fillStyle = 'rgba(255, 255, 255, 0.85)';
    g.fillRect(x + w - 28, y - 5, 4, h + 10);
    g.restore();
    outlineInk(rim, 3.5);
    return;
  }

  // Metal tray or pie tin.
  const metal = g.createLinearGradient(0, cy - r, 0, cy + r);
  metal.addColorStop(0, '#e6eaf0');
  metal.addColorStop(0.5, '#b9c1cc');
  metal.addColorStop(1, '#8f99a8');
  traceWobbly(g, rim, 0.9, rnd);
  g.fillStyle = metal;
  g.fill();
  outlineInk(rim, 4);
  traceWobbly(g, rim, 1.3, rnd);
  g.lineWidth = 1.4;
  g.globalAlpha = 0.55;
  g.stroke();
  g.globalAlpha = 1;
  traceWobbly(g, inner, 0.7, rnd);
  const steel = g.createLinearGradient(0, cy - r, 0, cy + r);
  steel.addColorStop(0, '#7f8998');
  steel.addColorStop(1, '#a4adba');
  g.fillStyle = steel;
  g.fill();
  g.lineWidth = 2.4;
  g.strokeStyle = INK;
  g.stroke();
  if (under === 'tin') {
    // Fluted edge of the pie tin.
    const flutes = circlePoints(cx, cy, rx - 4, 12, ry - 4);
    for (const p of flutes) {
      g.beginPath();
      g.moveTo(cx + (p.x - cx) * 0.94, cy + (p.y - cy) * 0.94);
      g.lineTo(p.x, p.y);
      g.lineWidth = 1.4;
      g.strokeStyle = 'rgba(59, 33, 16, 0.35)';
      g.stroke();
    }
  }
  g.save();
  traceWobbly(g, inner, 0, rnd);
  g.clip();
  for (let i = 0; i < 20; i++) {
    g.beginPath();
    g.ellipse(x + rnd() * w, y + rnd() * h, 10 + rnd() * 24, 6 + rnd() * 12, rnd() * Math.PI, 0, Math.PI * 2);
    g.fillStyle = `rgba(226, 150, 40, ${0.08 + rnd() * 0.12})`;
    g.fill();
  }
  g.restore();
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  g.lineWidth = 2.6;
  g.beginPath();
  if (round) g.ellipse(cx, cy, rx - 4, ry - 4, 0, Math.PI * 1.1, Math.PI * 1.45);
  else {
    g.moveTo(x + 30, y + 4.2);
    g.lineTo(x + 92, y + 4.2);
  }
  g.stroke();
};

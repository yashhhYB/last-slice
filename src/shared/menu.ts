import { dayNumber, weekday, type DateKey } from './dates';
import { bbox, pointInPolygon, type Polygon, type Pt } from './geometry';
import { FOODS, GUESTS, type FoodId, type Guest, type GuestId, type Level, type Topping, type ToppingKind } from './level';
import { hashSeed, mulberry32, pick, shuffle, type Rng } from './rng';
import { baseOutline, bite, recenter, wonky } from './shapes';

/** How each weekday plays. Monday is gentle, Saturday is a party. */
type DayPlan = {
  readonly guests: number;
  readonly cuts: number;
  readonly kinds: 1 | 2;
  /** Chance toppings come in one or two clumps instead of scattered. */
  readonly clumped: number;
  /** Chance of a quirk (bite or wonky edge); Saturday always has one. */
  readonly quirk: number;
  readonly label: string;
};

export const DAY_PLANS: readonly DayPlan[] = [
  { guests: 3, cuts: 3, kinds: 1, clumped: 0.5, quirk: 0.3, label: 'Sunday lunch' }, // Sun
  { guests: 2, cuts: 2, kinds: 1, clumped: 1, quirk: 0, label: 'Easy Monday' },
  { guests: 2, cuts: 2, kinds: 2, clumped: 0.7, quirk: 0.2, label: 'Tuesday treat' },
  { guests: 3, cuts: 3, kinds: 1, clumped: 0.6, quirk: 0.3, label: 'Midweek' },
  { guests: 3, cuts: 3, kinds: 2, clumped: 0.4, quirk: 0.5, label: 'Thursday crowd' },
  { guests: 3, cuts: 2, kinds: 2, clumped: 0.5, quirk: 0.4, label: 'Two-cut Friday' },
  { guests: 4, cuts: 3, kinds: 2, clumped: 0.3, quirk: 1, label: 'Saturday party' },
];

const FOOD_ORDER: readonly FoodId[] = ['revani', 'pizza', 'watermelon', 'pie', 'chocolate', 'cheese'];

/** Food for a day: every food once per six days, shuffled, never the same two days running. */
export const foodFor = (key: DateKey): FoodId => {
  const n = dayNumber(key) - 1;
  const cycleOf = (c: number) => shuffle(mulberry32(hashSeed(`foods:${c}`)), FOOD_ORDER);
  const cycle = Math.floor(n / FOOD_ORDER.length);
  const idx = ((n % FOOD_ORDER.length) + FOOD_ORDER.length) % FOOD_ORDER.length;
  const order = cycleOf(cycle);
  const prev = cycleOf(cycle - 1);
  // Avoid a repeat across the cycle boundary by swapping the first two.
  if (order[0] === prev[prev.length - 1]) {
    const [a, b] = [order[0], order[1]];
    if (a && b) {
      order[0] = b;
      order[1] = a;
    }
  }
  return order[idx] ?? 'revani';
};

const distToEdge = (p: Pt, poly: Polygon): number => {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    best = Math.min(best, Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)));
  }
  return best;
};

const SIZE: Record<ToppingKind, number> = { cherry: 9, almond: 8, pepperoni: 13, olive: 7, seed: 5, hole: 11 };

/** Scatters toppings inside the outline, clear of the edge and of each other. */
export const placeToppings = (
  outline: Polygon,
  plan: readonly { kind: ToppingKind; count: number; clumps: number }[],
  rnd: Rng,
  edgeMargin = 14
): Topping[] => {
  const box = bbox(outline);
  const placed: Topping[] = [];
  const fits = (p: Pt, kind: ToppingKind) =>
    pointInPolygon(p, outline) &&
    distToEdge(p, outline) > edgeMargin + SIZE[kind] * 0.5 &&
    placed.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > SIZE[kind] + SIZE[q.kind] + 3);
  const randomInside = (): Pt => ({
    x: box.minX + rnd() * (box.maxX - box.minX),
    y: box.minY + rnd() * (box.maxY - box.minY),
  });

  for (const { kind, count, clumps } of plan) {
    const centres: Pt[] = [];
    for (let i = 0; i < clumps; i++) {
      for (let tries = 0; tries < 200; tries++) {
        const c = randomInside();
        if (pointInPolygon(c, outline) && distToEdge(c, outline) > 30) {
          centres.push(c);
          break;
        }
      }
    }
    let made = 0;
    for (let tries = 0; tries < 4000 && made < count; tries++) {
      let p: Pt;
      const centre = centres.length > 0 ? centres[made % centres.length] : undefined;
      if (centre) {
        const r = 14 + (tries / 4000) * 60 + rnd() * 22;
        const a = rnd() * Math.PI * 2;
        p = { x: centre.x + Math.cos(a) * r * rnd(), y: centre.y + Math.sin(a) * r * rnd() };
      } else {
        p = randomInside();
      }
      if (fits(p, kind)) {
        placed.push({ kind, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
        made++;
      }
    }
  }
  return placed;
};

const tasteKind = (g: Guest): ToppingKind | null =>
  g.taste.type === 'most' || g.taste.type === 'least' ? g.taste.kind : null;

/** Chooses the guests: at least one with a topping taste, drawn from the people who would come to this food. */
export const chooseGuests = (food: FoodId, kinds: readonly ToppingKind[], count: number, rnd: Rng): Guest[] => {
  const all = Object.values(GUESTS);
  const topical = all.filter((g) => {
    const k = tasteKind(g);
    return k !== null && kinds.includes(k);
  });
  const plain = all.filter((g) => tasteKind(g) === null && !(g.id === 'gran' && food === 'chocolate'));
  const chosen: Guest[] = [];
  const first = topical.length > 0 ? pick(rnd, topical) : pick(rnd, plain);
  chosen.push(first);
  const pool = shuffle(rnd, [...topical, ...plain].filter((g) => g.id !== first.id));
  // Never two guests who want exactly the same thing.
  for (const g of pool) {
    if (chosen.length >= count) break;
    if (chosen.some((c) => JSON.stringify(c.taste) === JSON.stringify(g.taste))) continue;
    // "Most X" and "least X" for the same topping would cancel out into a coin toss: skip.
    const k = tasteKind(g);
    if (k && chosen.some((c) => tasteKind(c) === k)) continue;
    chosen.push(g);
  }
  return shuffle(rnd, chosen);
};

export const COUNTS: Record<ToppingKind, readonly [number, number]> = {
  cherry: [3, 6],
  almond: [4, 7],
  pepperoni: [4, 8],
  olive: [3, 6],
  seed: [6, 11],
  hole: [3, 6],
};

/**
 * Builds the level for a calendar day. `variant` lets the solver ask for a re-roll when a
 * day turns out unfair; the published variant for each day is fixed by the solvability check.
 */
export const generateLevel = (date: DateKey, variant = 0): Level => {
  const rnd = mulberry32(hashSeed(`${date}#${variant}`));
  const plan = DAY_PLANS[weekday(date)] ?? DAY_PLANS[1];
  if (!plan) throw new Error('no day plan');
  const food = foodFor(date);
  const info = FOODS[food];

  let outline: Pt[] = baseOutline(food);
  let quirk: Level['quirk'] = null;
  if (rnd() < plan.quirk) {
    if (rnd() < 0.55) {
      outline = bite(outline, rnd);
      quirk = 'bite';
    } else {
      outline = wonky(outline, rnd);
      quirk = 'wonky';
    }
  }
  outline = recenter(outline).map((p) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 }));

  const kinds = shuffle(rnd, info.toppings).slice(0, Math.min(plan.kinds, info.toppings.length));
  const guests = chooseGuests(food, kinds, plan.guests, rnd);
  const toppings = placeToppings(
    outline,
    kinds.map((kind) => {
      const [lo, hi] = COUNTS[kind];
      const clumped = rnd() < plan.clumped;
      return { kind, count: lo + Math.floor(rnd() * (hi - lo + 1)), clumps: clumped ? 1 + Math.floor(rnd() * 2) : 0 };
    }),
    rnd,
    food === 'pizza' || food === 'pie' ? 24 : 14
  );

  return {
    id: date,
    date,
    dayNumber: dayNumber(date),
    food,
    outline,
    toppings,
    guests,
    maxCuts: plan.cuts,
    seed: hashSeed(`look:${date}`),
    quirk,
  };
};

export const guestIds = (level: Level): GuestId[] => level.guests.map((g) => g.id);

export const dayLabel = (date: DateKey): string => DAY_PLANS[weekday(date)]?.label ?? '';

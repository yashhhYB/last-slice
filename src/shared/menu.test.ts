import { describe, expect, it } from 'vitest';
import { addDays, dayNumber, formatCountdown, nextDayStart, todayKey, weekday } from './dates';
import { area, pointInPolygon } from './geometry';
import { plates } from './level';
import { foodFor, generateLevel } from './menu';
import { solve } from './solver';

describe('dates', () => {
  it('numbers days from the epoch and knows the weekday in UTC', () => {
    expect(dayNumber('2026-11-19')).toBe(1);
    expect(dayNumber('2026-12-08')).toBe(20);
    expect(weekday('2026-11-19')).toBe(4); // Thursday
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
  });

  it('rolls over at UTC midnight, not local midnight', () => {
    const lateUtc = Date.parse('2026-11-19T23:59:00Z');
    expect(todayKey(lateUtc)).toBe('2026-11-19');
    expect(todayKey(lateUtc + 60_000)).toBe('2026-11-20');
    expect(nextDayStart(lateUtc) - lateUtc).toBe(60_000);
    expect(formatCountdown(5 * 3600_000 + 12 * 60_000)).toBe('5h 12m');
  });
});

describe('daily menu', () => {
  const days = Array.from({ length: 30 }, (_, i) => addDays('2026-11-19', i));

  it('is the same for everyone on the same day', () => {
    expect(generateLevel('2026-11-25')).toEqual(generateLevel('2026-11-25'));
    expect(generateLevel('2026-11-25')).not.toEqual(generateLevel('2026-11-26'));
  });

  it('never serves the same food two days running, and uses every food', () => {
    const foods = days.map(foodFor);
    for (let i = 1; i < foods.length; i++) expect(foods[i]).not.toBe(foods[i - 1]);
    expect(new Set(foods).size).toBe(6);
  });

  it('follows the weekday curve: Monday 2 guests, Saturday 4 with a quirk', () => {
    const monday = generateLevel('2026-11-23');
    const saturday = generateLevel('2026-11-28');
    expect(weekday(monday.date)).toBe(1);
    expect(monday.guests).toHaveLength(2);
    expect(saturday.guests).toHaveLength(4);
    expect(saturday.quirk).not.toBeNull();
  });

  it('keeps every topping on the food, and every guest has something to want', () => {
    for (const date of days) {
      const level = generateLevel(date);
      expect(area(level.outline)).toBeGreaterThan(15000);
      for (const t of level.toppings) expect(pointInPolygon(t, level.outline)).toBe(true);
      for (const g of level.guests) {
        if (g.taste.type === 'most' || g.taste.type === 'least') {
          const kind = g.taste.kind;
          expect(level.toppings.some((t) => t.kind === kind)).toBe(true);
        }
      }
      expect(new Set(level.guests.map((g) => g.id)).size).toBe(level.guests.length);
      expect(level.maxCuts).toBeGreaterThanOrEqual(2);
      expect(plates(level)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('solver', () => {
  it('finds at least a fair share on an easy Monday, quickly', { timeout: 30000 }, () => {
    const level = generateLevel('2026-11-23');
    const t0 = performance.now();
    const best = solve(level, 1500);
    console.log('solver ms', Math.round(performance.now() - t0), 'score', best.score);
    expect(best.score).toBeGreaterThanOrEqual(99);
    expect(best.cuts.length).toBeLessThanOrEqual(level.maxCuts);
  });
});

describe('verified days shipped with the server', () => {
  it('every pre-verified day replays to the chef score, and the chef cut at least fairly', async () => {
    const { default: days } = await import('../server/days.generated.json');
    const { scoreCuts } = await import('./game');
    const entries = Object.entries(days as Record<string, { variant: number; chef: number; cuts: { a: { x: number; y: number }; b: { x: number; y: number } }[] }>);
    expect(entries.length).toBeGreaterThanOrEqual(30);
    for (const [date, day] of entries) {
      const level = generateLevel(date, day.variant);
      const r = scoreCuts(level, day.cuts);
      expect(r?.score, date).toBe(day.chef);
      expect(day.chef, date).toBeGreaterThanOrEqual(99);
    }
  }, 60000);
});

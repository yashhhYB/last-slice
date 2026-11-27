import { describe, expect, it } from 'vitest';
import { coachTip, pickReason } from './coach';
import { scoreCuts, type ServeResult } from './game';
import { GUESTS, type Level } from './level';
import { testLevel } from './levels';

const cut = (x: number) => ({ a: { x, y: -140 }, b: { x, y: 140 } });

const play = (level: Level, xs: number[]): ServeResult => {
  const r = scoreCuts(level, xs.map(cut));
  if (!r) throw new Error('not servable');
  return r;
};

describe('coach', () => {
  it('says why each guest picked', () => {
    const level = testLevel({
      guests: [GUESTS.kiki, GUESTS.nate, GUESTS.bo],
      toppings: [
        { kind: 'cherry', x: -100, y: 0 },
        { kind: 'cherry', x: -90, y: 20 },
        { kind: 'almond', x: 100, y: 0 },
      ],
    });
    const r = play(level, [-70, 0, 70]);
    const piece = (i: number) => r.pieces.find((p) => p.id === r.picks[i]?.piece);
    const p0 = piece(0);
    const p1 = piece(1);
    const p2 = piece(2);
    if (!p0 || !p1 || !p2) throw new Error('missing piece');
    expect(pickReason(GUESTS.kiki, p0)).toBe('2 cherries!');
    expect(pickReason(GUESTS.nate, p1)).toBe('No almonds!');
    expect(pickReason(GUESTS.bo, p2)).toBe('Biggest!');
  });

  it('tells you to isolate the toppings when a topping fan took a big piece', () => {
    const level = testLevel({
      guests: [GUESTS.kiki, GUESTS.bo],
      maxCuts: 2,
      toppings: [{ kind: 'cherry', x: -100, y: 0 }],
    });
    // Kiki's cherry sits on a huge left piece; you get a small one.
    const r = play(level, [20, 85]);
    const tip = coachTip(level, r, 150);
    expect(tip.guest).toBe('kiki');
    expect(tip.text).toContain('small piece');
  });

  it('tells you to make a small slice for the small eater', () => {
    const level = testLevel({ guests: [GUESTS.dot, GUESTS.bo], maxCuts: 2 });
    const r = play(level, [-47, 47]); // three equal pieces
    const tip = coachTip(level, r, 150);
    expect(tip.guest).toBe('dot');
    expect(tip.text).toContain('small');
  });

  it('tells you to match the big eater when that is what cost you', () => {
    const level = testLevel({ guests: [GUESTS.bo], maxCuts: 1 });
    const tip = coachTip(level, play(level, [40]), 100);
    expect(tip.guest).toBe('bo');
    expect(tip.text).toContain('just as big');
  });

  it('congratulates a chef-level cut', () => {
    const level = testLevel({ guests: [GUESTS.bo], maxCuts: 1 });
    const r = play(level, [0]);
    expect(coachTip(level, r, r.score).text).toContain('Chef-level');
  });

  it('never exceeds two short lines', () => {
    const level = testLevel({
      guests: [GUESTS.sam, GUESTS.ollie, GUESTS.gran],
      toppings: [
        { kind: 'hole', x: -100, y: 0 },
        { kind: 'olive', x: 100, y: 0 },
      ],
    });
    for (const xs of [
      [-70, 0, 70],
      [-90, -20, 60],
      [-30, 30, 90],
    ]) {
      expect(coachTip(level, play(level, xs), 160).text.length).toBeLessThanOrEqual(90);
    }
  });
});

describe('coach, when you are already beating fair', () => {
  it('talks about catching the chef, never about being "nicely even"', () => {
    const level = testLevel({
      guests: [GUESTS.kiki, GUESTS.bo],
      maxCuts: 2,
      toppings: [{ kind: 'cherry', x: -120, y: 0 }],
    });
    // Kiki gets a small cherry piece; the rest is split almost evenly, you take slightly more.
    const r = play(level, [-90, 26]);
    expect(r.score).toBeGreaterThan(104);
    const tip = coachTip(level, r, r.score + 20);
    expect(tip.text).not.toContain('Nicely even');
    expect(tip.text).toContain('chef');
    expect(tip.text.length).toBeLessThanOrEqual(90);
  });
});

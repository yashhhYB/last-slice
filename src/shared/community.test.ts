import { describe, expect, it } from 'vitest';
import { fairCount, tableMeter, TABLE_GOAL, HIST_BUCKETS, histBucket } from './api';
import { scoreCuts } from './game';
import { GUESTS } from './level';
import { testLevel } from './levels';
import { shareLine } from './share';
import { voteOptions, voteShares, voteWinner, withFirst } from './vote';

describe('share line', () => {
  const base = { dayNumber: 15, food: 'pizza' as const, foodName: 'Pizza', score: 112.4, knives: 2, tries: 2, maxTries: 4, streak: 7 };

  it('is one compact, spoiler-free line', () => {
    const line = shareLine(base);
    expect(line).toBe('Last Slice #15 🍕 Pizza · 112.4 ★ · 🔪🔪 · try 2/4 · 🔥7');
    expect(line).not.toContain('\n');
  });

  it('leaves out a streak of one and brags when the chef is beaten', () => {
    expect(shareLine({ ...base, streak: 1 })).not.toContain('🔥');
    expect(shareLine({ ...base, streak: 0, score: 100 })).toContain('100.0 ★');
    expect(shareLine({ ...base, chefScore: 112.4 })).toContain('beat the chef');
    expect(shareLine({ ...base, chefScore: 130 })).not.toContain('chef');
  });

  it('never shows nonsense for odd inputs', () => {
    expect(shareLine({ ...base, knives: 0, tries: 9 })).toContain('🔪 · try 4/4');
  });
});

describe('who picks first tomorrow', () => {
  const level = testLevel({ guests: [GUESTS.bo, GUESTS.dot, GUESTS.gran] });

  it('offers tomorrow’s first two guests', () => {
    expect(voteOptions(level)).toEqual(['bo', 'dot']);
  });

  it('changes nothing on no votes, a tie, or a win for the default', () => {
    expect(voteWinner({}, ['bo', 'dot'])).toBeNull();
    expect(voteWinner({ bo: 3, dot: 3 }, ['bo', 'dot'])).toBeNull();
    expect(voteWinner({ bo: 5, dot: 2 }, ['bo', 'dot'])).toBeNull();
    expect(voteWinner({ bo: 2, dot: 5 }, ['bo', 'dot'])).toBe('dot');
  });

  it('moves the winner to the front and keeps everyone else in order', () => {
    expect(withFirst(level, 'dot').guests.map((g) => g.id)).toEqual(['dot', 'bo', 'gran']);
    expect(withFirst(level, 'gran').guests.map((g) => g.id)).toEqual(['gran', 'bo', 'dot']);
    expect(withFirst(level, 'bo')).toBe(level);
    expect(withFirst(level, 'kiki')).toBe(level);
  });

  it('really changes the puzzle: the same cut scores differently with a new first picker', () => {
    const two = testLevel({ guests: [GUESTS.dot, GUESTS.bo], maxCuts: 2 });
    const cuts = [
      { a: { x: -60, y: -140 }, b: { x: -60, y: 140 } },
      { a: { x: 50, y: -140 }, b: { x: 50, y: 140 } },
    ];
    const before = scoreCuts(two, cuts);
    const after = scoreCuts(withFirst(two, 'bo'), cuts);
    expect(before).not.toBeNull();
    expect(after).not.toBeNull();
    expect(after?.picks[0]?.guest).toBe('bo');
  });

  it('reports vote shares in whole percent', () => {
    expect(voteShares([0, 0])).toEqual([50, 50]);
    expect(voteShares([3, 1])).toEqual([75, 25]);
    expect(voteShares([1, 2])).toEqual([33, 67]);
  });
});

describe('the fair table', () => {
  const hist = (scores: number[]) => {
    const h = Array.from({ length: HIST_BUCKETS }, () => 0);
    for (const s of scores) h[histBucket(s)] = (h[histBucket(s)] ?? 0) + 1;
    return h;
  };

  it('counts players at a fair share or better', () => {
    expect(fairCount(hist([99.9, 100, 101, 140, 60]))).toBe(3);
  });

  it('knows when the table reaches its goal', () => {
    expect(tableMeter(hist([100, 120, 130, 80])).percent).toBe(75);
    expect(tableMeter(hist([100, 120, 130, 80])).reached).toBe(TABLE_GOAL <= 0.75);
    expect(tableMeter(hist([100, 50, 60, 80])).reached).toBe(false);
    expect(tableMeter(hist([]))).toEqual({ plates: 0, fair: 0, percent: 0, reached: false });
  });
});

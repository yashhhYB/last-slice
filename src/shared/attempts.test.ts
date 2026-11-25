import { describe, expect, it } from 'vitest';
import { lockAttempts, MAX_TRIES, recordAttempt, triesLeft, type Attempts } from './attempts';

const cut = (x: number) => [{ a: { x, y: -100 }, b: { x, y: 100 } }];

const play = (prev: Attempts | null, score: number, at: number): Attempts => {
  const r = recordAttempt(prev, score, cut(score), at);
  if (r.kind !== 'ok') throw new Error('locked');
  return r.next;
};

describe('daily tries', () => {
  it('allows four tries and keeps the best one', () => {
    let a = play(null, 90, 1);
    expect(triesLeft(a)).toBe(3);
    a = play(a, 120, 2);
    a = play(a, 105, 3);
    expect(a.best).toBe(120);
    expect(a.bestCuts).toEqual(cut(120));
    expect(a.bestAt).toBe(2);
    expect(a.locked).toBe(false);
    a = play(a, 80, 4);
    expect(a.tries).toBe(MAX_TRIES);
    expect(a.locked).toBe(true);
    expect(triesLeft(a)).toBe(0);
    expect(recordAttempt(a, 200, cut(1), 5).kind).toBe('locked');
  });

  it('reports whether a try improved the best', () => {
    const first = recordAttempt(null, 90, cut(1), 1);
    expect(first.kind === 'ok' && first.improved).toBe(true);
    if (first.kind !== 'ok') return;
    const same = recordAttempt(first.next, 90, cut(2), 2);
    // An equal score is not an improvement: the earlier play keeps its leaderboard tie-break.
    expect(same.kind === 'ok' && same.improved).toBe(false);
    expect(same.kind === 'ok' && same.next.bestAt).toBe(1);
  });

  it('peeking at the chef locks the day but keeps the best', () => {
    const a = lockAttempts(play(null, 101, 1));
    expect(triesLeft(a)).toBe(0);
    expect(a.best).toBe(101);
    expect(recordAttempt(a, 150, cut(3), 2).kind).toBe('locked');
  });
});

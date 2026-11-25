import type { Cut } from './game';

/** Tries per day. The best one counts. */
export const MAX_TRIES = 4;

/** One player's day: how many tries, the best one, and whether the day is final. */
export type Attempts = {
  readonly tries: number;
  readonly best: number;
  readonly bestCuts: readonly Cut[];
  /** When the best score was first reached (earlier wins ties on the leaderboard). */
  readonly bestAt: number;
  /** Final: no more tries. Set by peeking at the chef's cut or by using every try. */
  readonly locked: boolean;
};

export type AttemptOutcome =
  | { readonly kind: 'ok'; readonly next: Attempts; readonly improved: boolean; readonly previousBest: number | null }
  | { readonly kind: 'locked'; readonly current: Attempts };

export const triesLeft = (a: Attempts | null): number => (a === null ? MAX_TRIES : a.locked ? 0 : Math.max(0, MAX_TRIES - a.tries));

/** Applies one served try. The last allowed try locks the day automatically. */
export const recordAttempt = (prev: Attempts | null, score: number, cuts: readonly Cut[], now: number): AttemptOutcome => {
  if (prev && triesLeft(prev) === 0) return { kind: 'locked', current: prev };
  const tries = (prev?.tries ?? 0) + 1;
  const improved = prev === null || score > prev.best;
  const next: Attempts = {
    tries,
    best: improved ? score : prev.best,
    bestCuts: improved ? [...cuts] : prev.bestCuts,
    bestAt: improved ? now : prev.bestAt,
    locked: tries >= MAX_TRIES,
  };
  return { kind: 'ok', next, improved, previousBest: prev?.best ?? null };
};

/** Peeking at the chef's cut makes the day final. */
export const lockAttempts = (a: Attempts): Attempts => ({ ...a, locked: true });

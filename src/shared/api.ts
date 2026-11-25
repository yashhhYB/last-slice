import type { DateKey } from './dates';
import type { Cut } from './game';
import type { FoodId, GuestId, Level } from './level';

/** A verified day: which variant is served and how the chef cut it. */
export type ChefDay = { readonly variant: number; readonly chef: number; readonly cuts: readonly Cut[] };

export type PlayerRow = { readonly name: string; readonly score: number; readonly avatar: string | null };

/** Histogram buckets are 10 points wide: 0–9, 10–19, … 250+. */
export const HIST_BUCKETS = 26;
export const histBucket = (score: number): number => Math.max(0, Math.min(HIST_BUCKETS - 1, Math.floor(score / 10)));

export type DayStats = {
  readonly players: number;
  readonly histogram: readonly number[];
  readonly median: number | null;
  readonly top: readonly PlayerRow[];
};

export type ResultResponse = {
  readonly type: 'result';
  readonly date: DateKey;
  /** Your best score today (the one that counts). */
  readonly score: number;
  /** The cuts of your best try. */
  readonly cuts: readonly Cut[];
  /** The try just served (equals `score` when revisiting). */
  readonly last: number;
  /** The try just served beat your previous best (always true for a first try). */
  readonly improved: boolean;
  readonly tries: number;
  readonly maxTries: number;
  /** Final for today: no more tries, chef's cut visible. */
  readonly locked: boolean;
  /** False for logged-out players: the score was worked out but not kept. */
  readonly saved: boolean;
  /** 1 = best. */
  readonly rank: number;
  readonly total: number;
  /** Share of other players you beat, 0–100. */
  readonly percentile: number;
  readonly streak: number;
  readonly bestStreak: number;
  /** The chef's score is always shown as a target; the cuts only once your day is final. */
  readonly chef: { readonly score: number; readonly cuts: readonly Cut[] | null };
  readonly stats: DayStats;
  /** Other players' swipes for the crowd view (sampled). */
  readonly crowd: readonly (readonly Cut[])[];
  readonly commented: boolean;
};

export type TodayResponse = {
  readonly type: 'today';
  readonly level: Level;
  /** False when this post is an older day (archive play: ranked on that day, no streak). */
  readonly isToday: boolean;
  /** When the next cake comes out (ms since epoch). */
  readonly nextAt: number;
  readonly username: string | null;
  readonly streak: number;
  readonly players: number;
  readonly played: ResultResponse | null;
  readonly tomorrow: { readonly food: FoodId; readonly guests: readonly GuestId[] };
  readonly subreddit: string | null;
};

/** `id` names one serve, so a resend after a lost reply is not counted as another try. */
export type ServeRequest = { readonly date: DateKey; readonly cuts: readonly Cut[]; readonly id?: string };

export type ErrorResponse = { readonly type: 'error'; readonly error: string; readonly result?: ResultResponse };

export type PeekResponse = ResultResponse | ErrorResponse;

export type CommentResponse ={ readonly type: 'comment'; readonly ok: boolean; readonly message: string };

export type SubscribeResponse = { readonly type: 'subscribe'; readonly ok: boolean };

/** The one-tap result comment. Spoiler-free: no cut positions, just the outcome. */
export const resultCommentText = (opts: {
  dayNumber: number;
  foodName: string;
  score: number;
  percentile: number;
  streak: number;
  guestEmoji: string;
}): string => {
  const lines = [
    `🍰 Last Slice #${opts.dayNumber} (${opts.foodName}): I scored **${opts.score.toFixed(1)}** (fair share = 100)`,
    `${opts.guestEmoji} picked first · better than ${Math.round(opts.percentile)}% of cutters${opts.streak > 1 ? ` · 🔥 ${opts.streak}-day streak` : ''}`,
  ];
  return lines.join('\n\n');
};

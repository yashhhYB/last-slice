import type { DateKey } from './dates';
import type { Cut } from './game';
import type { FoodId, GuestId, Level } from './level';

/** A verified day: which variant is served and how the chef cut it. */
export type ChefDay = { readonly variant: number; readonly chef: number; readonly cuts: readonly Cut[] };

export type PlayerRow = { readonly name: string; readonly score: number; readonly avatar: string | null };

/** Histogram buckets are 10 points wide: 0–9, 10–19, … 250+. */
export const HIST_BUCKETS = 26;
export const histBucket = (score: number): number => Math.max(0, Math.min(HIST_BUCKETS - 1, Math.floor(score / 10)));

/** Players whose best is a fair share (100) or better. */
export const fairCount = (histogram: readonly number[]): number => histogram.slice(histBucket(100)).reduce((sum, v) => sum + v, 0);

/** The community goal: this share of today's table eating a fair share or better. */
export const TABLE_GOAL = 0.75;
/** A table of one or two cannot "reach the goal". */
export const TABLE_MIN_PLATES = 3;

export type TableMeter = { readonly plates: number; readonly fair: number; readonly percent: number; readonly reached: boolean };

/** Today's Fair Table: how much of the community is eating a fair share or better. */
export const tableMeter = (histogram: readonly number[]): TableMeter => {
  const plates = histogram.reduce((sum, v) => sum + v, 0);
  const fair = fairCount(histogram);
  const percent = plates > 0 ? Math.round((fair / plates) * 100) : 0;
  return { plates, fair, percent, reached: plates >= TABLE_MIN_PLATES && fair / plates >= TABLE_GOAL };
};

/** A player's all-time numbers (kept for 30 days after their last play). */
export type MyStats = { readonly played: number; readonly average: number; readonly best: number; readonly streak: number; readonly bestStreak: number };

/** Streak flair is opt-in: nothing is put on a player's account until they say yes. */
export type FlairPref = 'on' | 'off' | 'unset';

/** "Who picks first tomorrow?": the two options, the votes so far, and this player's vote. */
export type VoteState = {
  readonly options: readonly [GuestId, GuestId];
  readonly counts: readonly [number, number];
  readonly mine: GuestId | null;
};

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
  readonly tomorrow: { readonly food: FoodId; readonly guests: readonly GuestId[]; readonly vote: VoteState | null };
  readonly subreddit: string | null;
  /** Null for logged-out players. */
  readonly me: MyStats | null;
  readonly flair: FlairPref;
  /** Today's score histogram, for the Fair Table meter on the start screen. */
  readonly histogram: readonly number[];
  /** Yesterday's table reached its goal: today starts with a cherry on top. */
  readonly bonus: boolean;
  /** The table voted for today's first picker (their name), or null. */
  readonly votedFirst: string | null;
  /** On an older post: where today's cake is, so the player can jump to it. */
  readonly todayUrl: string | null;
};

export type VoteResponse = { readonly type: 'vote'; readonly ok: boolean; readonly vote: VoteState | null };

export type FlairResponse = { readonly type: 'flair'; readonly ok: boolean; readonly flair: FlairPref };

/** `id` names one serve, so a resend after a lost reply is not counted as another try. */
export type ServeRequest = { readonly date: DateKey; readonly cuts: readonly Cut[]; readonly id?: string };

export type ErrorResponse = { readonly type: 'error'; readonly error: string; readonly result?: ResultResponse };

export type PeekResponse = ResultResponse | ErrorResponse;

export type CommentResponse ={ readonly type: 'comment'; readonly ok: boolean; readonly message: string };

export type SubscribeResponse = { readonly type: 'subscribe'; readonly ok: boolean };

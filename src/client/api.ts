import { telemetry } from '@devvit/analytics/client/reddit';
import {
  HIST_BUCKETS,
  histBucket,
  type CommentResponse,
  type ErrorResponse,
  type FlairResponse,
  type ResultResponse,
  type SubscribeResponse,
  type TodayResponse,
  type VoteResponse,
  type VoteState,
} from '../shared/api';
import type { GuestId } from '../shared/level';
import { voteOptions } from '../shared/vote';
import { addDays, isDateKey, nextDayStart, todayKey } from '../shared/dates';
import { scoreCuts, type Cut } from '../shared/game';
import { generateLevel } from '../shared/menu';
import { solve } from '../shared/solver';
import { lockAttempts, MAX_TRIES, recordAttempt, type Attempts } from '../shared/attempts';

/**
 * Talks to the Devvit server. When there is no server (the local preview, `npm run dev:local`)
 * everything falls back to a local, single-player version so the game is still testable.
 */
let offline = false;

export const isOffline = (): boolean => offline;

const LOCAL_KEY = 'ls-local-day';

/** The day the local preview plays: today, or ?date=YYYY-MM-DD for testing other days. */
const localDate = (): string => {
  const forced = new URLSearchParams(window.location.search).get('date');
  return forced && isDateKey(forced) ? forced : todayKey();
};

const readLocal = (): ResultResponse | null => {
  const d = readLocalDay(localDate());
  return d ? localResultOf(d, d.attempts.best, false) : null;
};

/** Local preview: the vote lives in this tab only. */
let localVote: VoteState | null = null;

const localToday = (): TodayResponse => {
  const day = localDate();
  const tomorrow = generateLevel(addDays(day, 1));
  const demo = new URLSearchParams(window.location.search).has('demo');
  const options = voteOptions(tomorrow);
  localVote ??= options ? { options, counts: demo ? [7, 4] : [0, 0], mine: null } : null;
  const histogram = Array.from({ length: HIST_BUCKETS }, () => 0);
  if (demo) for (const [bucket, n] of [[7, 1], [9, 2], [10, 4], [11, 3], [12, 2]] as const) histogram[bucket] = n;
  return {
    type: 'today',
    level: generateLevel(day),
    isToday: true,
    nextAt: nextDayStart(),
    username: null,
    streak: 0,
    players: 0,
    played: new URLSearchParams(window.location.search).has('fresh') ? null : readLocal(),
    tomorrow: { food: tomorrow.food, guests: tomorrow.guests.map((g) => g.id), vote: localVote },
    subreddit: null,
    me: demo ? { played: 6, average: 104.2, best: 131.5, streak: 3, bestStreak: 5 } : null,
    flair: 'unset',
    histogram,
    bonus: demo,
    votedFirst: null,
    todayUrl: null,
  };
};

/** The local preview runs on this PC or the home Wi-Fi; anything else is the real thing on Reddit. */
const isLocalPreview = (): boolean => {
  const h = window.location.hostname;
  return h === 'localhost' || h === '[::1]' || h.endsWith('.local') || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A fetch that gives up instead of hanging forever on a dead connection. */
const timed = (ms: number): RequestInit =>
  typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(ms) } : {};

/**
 * Today's cake. On Reddit a failed load is retried and then reported (the caller shows a
 * retry button); only the local preview falls back to the built-in single-player version,
 * so a real player is never silently dropped into an unsaved game.
 */
export const fetchToday = async (): Promise<TodayResponse> => {
  const local = isLocalPreview();
  let failure: unknown = new Error('unreachable');
  for (let attempt = 0; attempt < (local ? 1 : 3); attempt++) {
    if (attempt > 0) await sleep(500 * attempt);
    try {
      const res = await fetch('/api/today', timed(12_000));
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as TodayResponse;
      if (body.type !== 'today') throw new Error('bad body');
      return body;
    } catch (error) {
      failure = error;
    }
  }
  if (!local) throw failure;
  offline = true;
  return localToday();
};

/** Local preview: tries and the chef are kept in localStorage, mimicking the server's rules. */
type LocalDay = { date: string; attempts: Attempts; chefScore: number; chefCuts: Cut[]; commented: boolean };

const readLocalDay = (date: string): LocalDay | null => {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as LocalDay;
    return d.date === date && d.attempts ? d : null;
  } catch {
    return null;
  }
};

const writeLocalDay = (d: LocalDay) => {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(d));
  } catch {
    // Not remembered; fine.
  }
};

/** Local preview only (`?demo`): sample players, so the leaderboard can be seen with a crowd. */
const DEMO_PLAYERS: readonly [string, number][] = [
  ['crumb_baron', 0.97],
  ['slicewise', 0.93],
  ['third_plate', 0.88],
  ['forkful', 0.81],
  ['pan_handler', 0.8],
  ['sweet_tooth_42', 0.74],
  ['cut_above', 0.72],
  ['no_seconds', 0.69],
  ['butterknife', 0.66],
  ['late_to_lunch', 0.55],
  ['just_a_sliver', 0.47],
];

const localResultOf = (d: LocalDay, last: number, improved: boolean): ResultResponse => {
  const histogram = Array.from({ length: HIST_BUCKETS }, () => 0);
  histogram[histBucket(d.attempts.best)] = 1;
  if (new URLSearchParams(window.location.search).has('demo')) {
    const others = DEMO_PLAYERS.map(([name, k]) => ({ name, score: Math.round(d.chefScore * k * 10) / 10, avatar: null }));
    for (const o of others) histogram[histBucket(o.score)] = (histogram[histBucket(o.score)] ?? 0) + 1;
    const all = [...others, { name: 'you', score: d.attempts.best, avatar: null }].sort((a, b) => b.score - a.score);
    const rank = all.findIndex((p) => p.name === 'you') + 1;
    return {
      type: 'result',
      date: d.date,
      score: d.attempts.best,
      cuts: d.attempts.bestCuts,
      last,
      improved,
      tries: d.attempts.tries,
      maxTries: MAX_TRIES,
      locked: d.attempts.locked,
      saved: true,
      rank,
      total: all.length,
      percentile: ((all.length - rank) / (all.length - 1)) * 100,
      streak: 3,
      bestStreak: 5,
      chef: { score: d.chefScore, cuts: d.attempts.locked ? d.chefCuts : null },
      stats: { players: all.length, histogram, median: all[Math.floor(all.length / 2)]?.score ?? null, top: all.slice(0, 5) },
      crowd: [d.attempts.bestCuts],
      commented: d.commented,
    };
  }
  return {
    type: 'result',
    date: d.date,
    score: d.attempts.best,
    cuts: d.attempts.bestCuts,
    last,
    improved,
    tries: d.attempts.tries,
    maxTries: MAX_TRIES,
    locked: d.attempts.locked,
    saved: false,
    rank: 1,
    total: 1,
    percentile: 100,
    streak: 0,
    bestStreak: 0,
    chef: { score: d.chefScore, cuts: d.attempts.locked ? d.chefCuts : null },
    stats: { players: 1, histogram, median: d.attempts.best, top: [] },
    crowd: [d.attempts.bestCuts],
    commented: d.commented,
  };
};

const localServe = async (level: TodayResponse['level'], cuts: readonly Cut[]): Promise<ServeOutcome> => {
  await new Promise((r) => setTimeout(r, 30));
  const score = scoreCuts(level, cuts)?.score ?? 0;
  const prev = readLocalDay(level.date);
  const outcome = recordAttempt(prev?.attempts ?? null, score, cuts, Date.now());
  if (outcome.kind === 'locked' && prev) return { kind: 'already', result: localResultOf(prev, prev.attempts.best, false) };
  if (outcome.kind !== 'ok') return { kind: 'error', message: 'No tries left.' };
  let chefScore = prev?.chefScore ?? 0;
  let chefCuts = prev?.chefCuts ?? [];
  if (!prev) {
    const chef = solve(level, 1200);
    chefScore = chef.score;
    chefCuts = [...chef.cuts];
  }
  const day: LocalDay = { date: level.date, attempts: outcome.next, chefScore, chefCuts, commented: prev?.commented ?? false };
  writeLocalDay(day);
  return { kind: 'ok', result: localResultOf(day, score, outcome.improved) };
};

export type ServeOutcome = { kind: 'ok'; result: ResultResponse } | { kind: 'already'; result: ResultResponse } | { kind: 'error'; message: string };

export const postServe = async (level: TodayResponse['level'], cuts: readonly Cut[]): Promise<ServeOutcome> => {
  if (offline) return localServe(level, cuts);
  const journeyId = telemetry.getActiveJourneyId();
  // One id per serve: if a reply is lost and we send again, the server won't spend a second try.
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch('/api/serve', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(journeyId ? { 'x-devvit-journey-id': journeyId } : {}) },
        body: JSON.stringify({ date: level.date, cuts, id }),
        ...timed(15_000),
      });
      const body = (await res.json()) as ResultResponse | ErrorResponse;
      if (body.type === 'result') return { kind: 'ok', result: body };
      if (body.result) return { kind: 'already', result: body.result };
      if (res.status < 500) return { kind: 'error', message: body.error };
    } catch {
      // Network blip: retry.
    }
    await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
  }
  return { kind: 'error', message: 'Could not reach the kitchen. Check your connection.' };
};

/** Ends today's tries and reveals the chef's cut. */
export const postPeek = async (date: string): Promise<ResultResponse | null> => {
  if (offline) {
    const d = readLocalDay(date);
    if (!d) return null;
    const locked: LocalDay = { ...d, attempts: lockAttempts(d.attempts) };
    writeLocalDay(locked);
    return localResultOf(locked, d.attempts.best, false);
  }
  try {
    const res = await fetch('/api/peek', { method: 'POST', ...timed(12_000) });
    const body = (await res.json()) as ResultResponse | ErrorResponse;
    return body.type === 'result' ? body : null;
  } catch {
    return null;
  }
};

/** asUser: Reddit lets the app post as this player (false until the app is reviewed, except for its owner). */
export const postComment = async (asUser: boolean): Promise<CommentResponse> => {
  try {
    const res = await fetch('/api/comment', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ asUser }),
    });
    return (await res.json()) as CommentResponse;
  } catch {
    return { type: 'comment', ok: false, message: 'Could not reach Reddit.' };
  }
};

export const postSubscribe = async (): Promise<SubscribeResponse> => {
  try {
    const res = await fetch('/api/subscribe', { method: 'POST' });
    return (await res.json()) as SubscribeResponse;
  } catch {
    return { type: 'subscribe', ok: false };
  }
};

/** Votes for who picks first tomorrow. */
export const postVote = async (guest: GuestId): Promise<VoteState | null> => {
  if (offline) {
    if (!localVote || localVote.mine) return localVote;
    const i = localVote.options.indexOf(guest);
    const counts: [number, number] = [localVote.counts[0] + (i === 0 ? 1 : 0), localVote.counts[1] + (i === 1 ? 1 : 0)];
    localVote = { ...localVote, counts, mine: guest };
    return localVote;
  }
  try {
    const res = await fetch('/api/vote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ guest }) });
    return ((await res.json()) as VoteResponse).vote;
  } catch {
    return null;
  }
};

/** Opts in to (or out of) showing the streak as user flair. */
export const postFlair = async (on: boolean): Promise<FlairResponse> => {
  try {
    const res = await fetch('/api/flair', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ on }) });
    return (await res.json()) as FlairResponse;
  } catch {
    return { type: 'flair', ok: false, flair: 'unset' };
  }
};

// ───────────────────────── Devvit Journeys ─────────────────────────
// Telemetry must never break the game: every call is fire-and-forget.

const quiet = (p: () => Promise<unknown>) => {
  if (offline) return;
  void p().catch(() => undefined);
};

let journey: Promise<unknown> | null = null;

export const track = {
  ready: () => quiet(() => telemetry.appReady()),
  /**
   * A committed cut. The first one starts the journey (never a page view, per the Journeys
   * guidelines); every cut reports progress toward a full set of plates.
   */
  cut: (progress: number) => {
    if (offline) return;
    const started = (journey ??= telemetry.startJourney().catch(() => undefined));
    quiet(() => started.then(() => telemetry.progress({ progress, action: 'cut' })));
  },
  interaction: (action: string, actionDetails?: string) =>
    quiet(() => telemetry.interaction(actionDetails ? { action, actionDetails } : { action })),
};

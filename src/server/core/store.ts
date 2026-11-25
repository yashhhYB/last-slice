import { redis } from '@devvit/web/server';
import { HIST_BUCKETS, histBucket, type DayStats, type FlairPref, type MyStats, type PlayerRow } from '../../shared/api';
import { addDays, startOfDay, type DateKey } from '../../shared/dates';
import { lockAttempts, recordAttempt, type Attempts } from '../../shared/attempts';
import type { Cut } from '../../shared/game';

/**
 * Redis layout (every key that mentions a player expires 30 days after its last write,
 * as the Devvit Rules recommend):
 *   ls:{date}:res    hash   userId → PlayRecord JSON   (best try, tries used, locked; transactional)
 *   ls:{date}:lb     zset   userId → rank score        (score first, earlier play wins ties)
 *   ls:{date}:hist   hash   bucket → count
 *   ls:user:{userId} hash   streak, best, last, played, sum10, top10, flair (opt-in)
 *   ls:posts         hash   date → postId             (daily post de-duplication)
 */
export const TTL = 60 * 60 * 24 * 30;

export type PlayRecord = {
  /** Score. */
  s: number;
  /** The swipes, so the server (and the crowd view) can replay the cut. */
  c: Cut[];
  /** When, ms. */
  t: number;
  /** Username and snoovatar for the leaderboard. */
  n: string;
  a: string | null;
  /** Already shared as a comment. */
  m?: 1;
  /** Tries used today. */
  k?: number;
  /** Final for today (peeked at the chef or used every try). */
  l?: 1;
  /** Id of the last serve counted, so a resend of the same serve is not counted twice. */
  x?: string;
};

export const toAttempts = (r: PlayRecord): Attempts => ({
  tries: r.k ?? 1,
  best: r.s,
  bestCuts: r.c,
  bestAt: r.t,
  locked: r.l === 1,
});

const resKey = (date: DateKey) => `ls:${date}:res`;
const lbKey = (date: DateKey) => `ls:${date}:lb`;
const histKey = (date: DateKey) => `ls:${date}:hist`;
const userKey = (userId: string) => `ls:user:${userId}`;
export const POSTS_KEY = 'ls:posts';

const rankScore = (score: number, date: DateKey, at: number): number => {
  const seconds = Math.max(0, Math.min(99_999_999, Math.floor((at - startOfDay(date)) / 1000)));
  return Math.round(score * 10) * 1e8 + (99_999_999 - seconds);
};

export const getPlay = async (date: DateKey, userId: string): Promise<PlayRecord | null> => {
  const raw = await redis.hGet(resKey(date), userId);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PlayRecord;
  } catch {
    return null;
  }
};

export type SaveOutcome =
  | { kind: 'ok'; record: PlayRecord; improved: boolean; previous: number | null; repeat?: true }
  | { kind: 'locked'; record: PlayRecord };

/**
 * Records one served try. Read-check-write runs in a Redis transaction so two quick
 * serves can never both spend the same try. The leaderboard always holds the best try.
 */
export const saveAttempt = async (
  date: DateKey,
  userId: string,
  score: number,
  cuts: Cut[],
  who: { n: string; a: string | null },
  serveId?: string
): Promise<SaveOutcome> => {
  for (let round = 0; round < 4; round++) {
    const txn = await redis.watch(resKey(date));
    const prev = await getPlay(date, userId);
    // The same serve sent again (its first reply was lost): already counted.
    if (prev && serveId && prev.x === serveId) {
      await txn.unwatch();
      return { kind: 'ok', record: prev, improved: false, previous: prev.s, repeat: true };
    }
    const outcome = recordAttempt(prev ? toAttempts(prev) : null, score, cuts, Date.now());
    if (outcome.kind === 'locked' && prev) {
      await txn.unwatch();
      return { kind: 'locked', record: prev };
    }
    if (outcome.kind !== 'ok') {
      await txn.unwatch();
      throw new Error('unexpected attempt state');
    }
    const n = outcome.next;
    const record: PlayRecord = {
      s: n.best,
      c: [...n.bestCuts],
      t: n.bestAt,
      n: who.n,
      a: who.a,
      k: n.tries,
      ...(n.locked ? { l: 1 as const } : {}),
      ...(prev?.m === 1 ? { m: 1 as const } : {}),
      ...(serveId ? { x: serveId } : {}),
    };
    await txn.multi();
    await txn.hSet(resKey(date), { [userId]: JSON.stringify(record) });
    const done = await txn.exec();
    if (done === null) continue; // Someone else wrote first: read again.
    if (outcome.improved) {
      await redis.zAdd(lbKey(date), { member: userId, score: rankScore(record.s, date, record.t) });
      if (outcome.previousBest !== null) await redis.hIncrBy(histKey(date), String(histBucket(outcome.previousBest)), -1);
      await redis.hIncrBy(histKey(date), String(histBucket(record.s)), 1);
    }
    for (const key of [resKey(date), lbKey(date), histKey(date)]) await redis.expire(key, TTL);
    return { kind: 'ok', record, improved: outcome.improved, previous: outcome.previousBest };
  }
  throw new Error('Too many simultaneous serves, try again.');
};

/** Makes today final for a player (they chose to see the chef's cut). */
export const lockPlay = async (date: DateKey, userId: string): Promise<PlayRecord | null> => {
  // Same transaction as a serve, so a peek can never overwrite a try served at the same moment.
  for (let round = 0; round < 4; round++) {
    const txn = await redis.watch(resKey(date));
    const rec = await getPlay(date, userId);
    if (!rec || rec.l === 1 || !lockAttempts(toAttempts(rec)).locked) {
      await txn.unwatch();
      return rec;
    }
    const next: PlayRecord = { ...rec, l: 1 };
    await txn.multi();
    await txn.hSet(resKey(date), { [userId]: JSON.stringify(next) });
    if ((await txn.exec()) !== null) return next;
  }
  throw new Error('Too many simultaneous requests, try again.');
};

export const markCommented = async (date: DateKey, userId: string): Promise<void> => {
  // Re-read so a try served in the meantime is not overwritten.
  const rec = await getPlay(date, userId);
  if (rec) await redis.hSet(resKey(date), { [userId]: JSON.stringify({ ...rec, m: 1 }) });
};

export type Standing = { rank: number; total: number; percentile: number };

export const standing = async (date: DateKey, userId: string): Promise<Standing> => {
  const total = await redis.zCard(lbKey(date));
  const below = (await redis.zRank(lbKey(date), userId)) ?? 0;
  return {
    total,
    rank: total - below,
    percentile: total > 1 ? (below / (total - 1)) * 100 : 100,
  };
};

/** Just the score histogram for a day (cheap: one read). */
export const dayHistogram = async (date: DateKey): Promise<number[]> => {
  const raw = await redis.hGetAll(histKey(date));
  return Array.from({ length: HIST_BUCKETS }, (_, i) => Math.max(0, Number(raw[String(i)] ?? 0)));
};

export const playerCount = async (date: DateKey): Promise<number> => redis.zCard(lbKey(date));

export const dayStats = async (date: DateKey): Promise<DayStats> => {
  const players = await redis.zCard(lbKey(date));
  const rawHist = await redis.hGetAll(histKey(date));
  const histogram = Array.from({ length: HIST_BUCKETS }, (_, i) => Number(rawHist[String(i)] ?? 0));
  let median: number | null = null;
  if (players > 0) {
    const mid = await redis.zRange(lbKey(date), Math.floor((players - 1) / 2), Math.floor((players - 1) / 2), { by: 'rank' });
    const m = mid[0];
    if (m) median = Math.floor(m.score / 1e8) / 10;
  }
  const topIds = await redis.zRange(lbKey(date), 0, 4, { by: 'rank', reverse: true });
  const top: PlayerRow[] = [];
  for (const { member } of topIds) {
    const rec = await getPlay(date, member);
    if (rec) top.push({ name: rec.n, score: rec.s, avatar: rec.a });
  }
  return { players, histogram, median, top };
};

/** Other players' swipes for the crowd view: up to `limit` of them. */
export const crowdCuts = async (date: DateKey, limit = 160): Promise<Cut[][]> => {
  const out: Cut[][] = [];
  let cursor = 0;
  for (let round = 0; round < 6 && out.length < limit; round++) {
    const page = await redis.hScan(resKey(date), cursor, undefined, 100);
    for (const { value } of page.fieldValues) {
      try {
        const rec = JSON.parse(value) as PlayRecord;
        if (Array.isArray(rec.c)) out.push(rec.c);
      } catch {
        // Skip a bad record.
      }
      if (out.length >= limit) break;
    }
    cursor = page.cursor;
    if (cursor === 0) break;
  }
  return out;
};

export type Streak = { streak: number; best: number; last: DateKey | null };

export const getStreak = async (userId: string, today: DateKey): Promise<Streak> => {
  const raw = await redis.hGetAll(userKey(userId));
  const last = raw.last ?? null;
  const best = Number(raw.best ?? 0);
  let streak = Number(raw.streak ?? 0);
  // A streak is alive if the last play was today or yesterday.
  if (last !== today && last !== addDays(today, -1)) streak = 0;
  return { streak, best, last };
};

/** Counts today's play toward the streak. Only plays of today's cake count. */
export const bumpStreak = async (userId: string, today: DateKey): Promise<Streak> => {
  const current = await getStreak(userId, today);
  if (current.last === today) return current;
  const streak = current.last === addDays(today, -1) ? current.streak + 1 : 1;
  const best = Math.max(current.best, streak);
  await redis.hSet(userKey(userId), { streak: String(streak), best: String(best), last: today });
  await redis.expire(userKey(userId), TTL);
  return { streak, best, last: today };
};

export const STREAK_FLAIRS = [3, 7, 14, 30, 60, 100];

/**
 * Keeps a player's all-time numbers up to date after a try that improved their day:
 * days played, the sum of daily bests (for the average) and the best score ever.
 */
export const bumpStats = async (userId: string, previousBest: number | null, best: number): Promise<void> => {
  const key = userKey(userId);
  if (previousBest === null) await redis.hIncrBy(key, 'played', 1);
  await redis.hIncrBy(key, 'sum10', Math.round((best - (previousBest ?? 0)) * 10));
  const top = Number((await redis.hGet(key, 'top10')) ?? 0);
  if (Math.round(best * 10) > top) await redis.hSet(key, { top10: String(Math.round(best * 10)) });
  await redis.expire(key, TTL);
};

export const getMyStats = async (userId: string, today: DateKey): Promise<MyStats> => {
  const raw = await redis.hGetAll(userKey(userId));
  const played = Number(raw.played ?? 0);
  const last = raw.last ?? null;
  const alive = last === today || last === addDays(today, -1);
  return {
    played,
    average: played > 0 ? Math.round(Number(raw.sum10 ?? 0) / played) / 10 : 0,
    best: Number(raw.top10 ?? 0) / 10,
    streak: alive ? Number(raw.streak ?? 0) : 0,
    bestStreak: Number(raw.best ?? 0),
  };
};

/** Streak flair is opt-in (Devvit Rules: get consent before changing anything on an account). */
export const getFlairPref = async (userId: string): Promise<FlairPref> => {
  const raw = await redis.hGet(userKey(userId), 'flair');
  return raw === 'on' || raw === 'off' ? raw : 'unset';
};

export const setFlairPref = async (userId: string, pref: 'on' | 'off'): Promise<void> => {
  await redis.hSet(userKey(userId), { flair: pref });
  await redis.expire(userKey(userId), TTL);
};

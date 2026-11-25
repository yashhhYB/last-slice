import { redis } from '@devvit/web/server';
import type { ChefDay } from '../../shared/api';
import { todayKey, type DateKey } from '../../shared/dates';
import { isValidCutList, scoreCuts } from '../../shared/game';
import type { GuestId, Level } from '../../shared/level';
import { generateLevel } from '../../shared/menu';
import { FAIR_TARGET, solve } from '../../shared/solver';
import { voteOptions, voteWinner, withFirst } from '../../shared/vote';
import verified from '../days.generated.json';

const VERIFIED = verified as unknown as Record<string, ChefDay | undefined>;

export type Day = {
  readonly level: Level;
  readonly chef: ChefDay;
  /** The guest the community voted to the front of the queue, if that changed the day. */
  readonly votedFirst: GuestId | null;
};

const chefKey = (date: DateKey) => `ls:chef:${date}`;
const votedChefKey = (date: DateKey) => `ls:chef2:${date}`;
/** date → guest id voted to pick first, or "-" once a day is settled with no change. */
const FIRST_KEY = 'ls:first';
const voteKey = (date: DateKey) => `ls:vote:${date}`;
const SIXTY_DAYS = 60 * 60 * 24 * 60;

/**
 * The day as the menu generator made it, before any community vote. Pre-verified days come
 * from the build; later days are verified once (first variant the chef can cut at least
 * fairly) and cached in Redis.
 */
export const baseDay = async (date: DateKey): Promise<{ level: Level; chef: ChefDay }> => {
  const known = VERIFIED[date];
  if (known) return { level: generateLevel(date, known.variant), chef: known };

  const cached = await redis.get(chefKey(date));
  if (cached) {
    try {
      const chef = JSON.parse(cached) as ChefDay;
      const level = generateLevel(date, chef.variant);
      if (isValidCutList(chef.cuts, level.maxCuts)) return { level, chef };
    } catch {
      // Recompute below.
    }
  }

  for (let variant = 0; variant < 8; variant++) {
    const level = generateLevel(date, variant);
    const best = solve(level, 2500);
    if (best.score >= FAIR_TARGET && scoreCuts(level, best.cuts)) {
      const chef: ChefDay = { variant, chef: best.score, cuts: best.cuts };
      await redis.set(chefKey(date), JSON.stringify(chef));
      await redis.expire(chefKey(date), SIXTY_DAYS);
      return { level, chef };
    }
  }
  // Every day so far has passed on the first variant; this is a last resort.
  const level = generateLevel(date, 0);
  return { level, chef: { variant: 0, chef: 100, cuts: [] } };
};

/** Votes for who picks first on `date` (cast the day before). */
export const readVotes = async (date: DateKey): Promise<Record<string, number>> => {
  const raw = await redis.hGetAll(voteKey(date));
  const counts: Record<string, number> = {};
  for (const [field, value] of Object.entries(raw)) {
    if (field.startsWith('c:')) counts[field.slice(2)] = Number(value) || 0;
  }
  return counts;
};

/**
 * Decides today's first picker from yesterday's votes, once. The re-ordered day only stands
 * if the chef can still cut it at least fairly; otherwise the menu's own order is kept.
 * Safe to run from several requests at once: they all compute the same answer.
 */
const settleVote = async (date: DateKey, base: { level: Level; chef: ChefDay }): Promise<string> => {
  const options = voteOptions(base.level);
  const winner = options ? voteWinner(await readVotes(date), options) : null;
  let decided = '-';
  if (winner) {
    const level = withFirst(base.level, winner);
    const best = solve(level, 3000);
    if (best.score >= FAIR_TARGET && scoreCuts(level, best.cuts)) {
      const chef: ChefDay = { variant: base.chef.variant, chef: best.score, cuts: best.cuts };
      await redis.set(votedChefKey(date), JSON.stringify(chef));
      await redis.expire(votedChefKey(date), SIXTY_DAYS);
      decided = winner;
    }
  }
  await redis.hSet(FIRST_KEY, { [date]: decided });
  return decided;
};

/**
 * The level and chef's best for a day, as it is actually served: the menu's day, with the
 * community's choice of first picker applied. Today's vote is settled by the first request
 * of the day (normally the midnight scheduler), so every player gets the same table.
 */
export const getDay = async (date: DateKey): Promise<Day> => {
  const base = await baseDay(date);
  let first = await redis.hGet(FIRST_KEY, date);
  if (!first && date === todayKey()) first = await settleVote(date, base);
  if (!first || first === '-') return { ...base, votedFirst: null };

  const level = withFirst(base.level, first as GuestId);
  if (level === base.level) return { ...base, votedFirst: null };
  const cached = await redis.get(votedChefKey(date));
  if (cached) {
    try {
      const chef = JSON.parse(cached) as ChefDay;
      if (isValidCutList(chef.cuts, level.maxCuts)) return { level, chef, votedFirst: first as GuestId };
    } catch {
      // Fall through to the menu's own order.
    }
  }
  return { ...base, votedFirst: null };
};

/** One vote per player for who picks first on `date`. Returns false if they had already voted. */
export const castVote = async (date: DateKey, userId: string, guest: GuestId): Promise<boolean> => {
  const added = await redis.hSetNX(voteKey(date), `u:${userId}`, guest);
  if (!added) return false;
  await redis.hIncrBy(voteKey(date), `c:${guest}`, 1);
  await redis.expire(voteKey(date), 60 * 60 * 24 * 30);
  return true;
};

export const myVote = async (date: DateKey, userId: string): Promise<GuestId | null> =>
  ((await redis.hGet(voteKey(date), `u:${userId}`)) as GuestId | undefined) ?? null;

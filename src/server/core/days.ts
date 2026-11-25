import { redis } from '@devvit/web/server';
import type { ChefDay } from '../../shared/api';
import { isValidCutList, scoreCuts } from '../../shared/game';
import type { Level } from '../../shared/level';
import { generateLevel } from '../../shared/menu';
import { FAIR_TARGET, solve } from '../../shared/solver';
import type { DateKey } from '../../shared/dates';
import verified from '../days.generated.json';

const VERIFIED = verified as unknown as Record<string, ChefDay | undefined>;

export type Day = { readonly level: Level; readonly chef: ChefDay };

const chefKey = (date: DateKey) => `ls:chef:${date}`;

/**
 * The level and chef's best for a day. Pre-verified days come from the build; later days
 * are verified once (first variant the chef can cut at least fairly) and cached in Redis.
 */
export const getDay = async (date: DateKey): Promise<Day> => {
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
      await redis.expire(chefKey(date), 60 * 60 * 24 * 60);
      return { level, chef };
    }
  }
  // Every day so far has passed on the first variant; this is a last resort.
  const level = generateLevel(date, 0);
  return { level, chef: { variant: 0, chef: 100, cuts: [] } };
};

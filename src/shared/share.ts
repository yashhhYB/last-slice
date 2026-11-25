import type { FoodId } from './level';

export const FOOD_EMOJI: Readonly<Record<FoodId, string>> = {
  revani: '🍰',
  pizza: '🍕',
  pie: '🥧',
  watermelon: '🍉',
  chocolate: '🍫',
  cheese: '🧀',
};

/**
 * The spoiler-free line players post in the comments, in the compact style daily games use:
 *
 *   Last Slice #15 🍕 Pizza · 112.4 ★ · 🔪🔪 · try 2/4 · 🔥7
 *
 * It says how well you did and how (knives used, which try), never where you cut.
 */
export const shareLine = (opts: {
  dayNumber: number;
  food: FoodId;
  foodName: string;
  score: number;
  /** Knives used in the best cut. */
  knives: number;
  tries: number;
  maxTries: number;
  streak: number;
  /** The chef's best, to brag when it is matched or beaten. */
  chefScore?: number;
}): string => {
  const parts = [
    `Last Slice #${opts.dayNumber} ${FOOD_EMOJI[opts.food]} ${opts.foodName}`,
    `${opts.score.toFixed(1)} ★`,
    '🔪'.repeat(Math.max(1, Math.min(6, opts.knives))),
    `try ${Math.max(1, Math.min(opts.tries, opts.maxTries))}/${opts.maxTries}`,
  ];
  if (opts.streak > 1) parts.push(`🔥${opts.streak}`);
  if (opts.chefScore !== undefined && opts.score >= opts.chefScore) parts.push('beat the chef 👨‍🍳');
  return parts.join(' · ');
};

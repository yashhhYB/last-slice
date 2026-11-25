/**
 * Pre-verifies the daily menu: for each day, finds the first variant the chef can cut at
 * least fairly (score ≥ FAIR_TARGET) and stores the chef's best cuts. The server reads the
 * result; days beyond the file are solved on the fly by the daily scheduler.
 *
 *   npx tsx scripts/precompute-days.ts [days=45]
 */
import { writeFileSync } from 'node:fs';
import { addDays, EPOCH } from '../src/shared/dates';
import { scoreCuts } from '../src/shared/game';
import { generateLevel } from '../src/shared/menu';
import { FAIR_TARGET, solve } from '../src/shared/solver';
import type { ChefDay } from '../src/shared/api';

const DAYS = Number(process.argv[2] ?? 45);
const BUDGET = 6000;
const out: Record<string, ChefDay> = {};

for (let i = 0; i < DAYS; i++) {
  const date = addDays(EPOCH, i);
  for (let variant = 0; variant < 12; variant++) {
    const level = generateLevel(date, variant);
    const best = solve(level, BUDGET);
    // Double-check by replaying exactly as the server will.
    const check = scoreCuts(level, best.cuts);
    if (best.score >= FAIR_TARGET && check && check.score === best.score) {
      const round = (n: number) => Math.round(n * 100) / 100;
      out[date] = {
        variant,
        chef: best.score,
        cuts: best.cuts.map((c) => ({ a: { x: round(c.a.x), y: round(c.a.y) }, b: { x: round(c.b.x), y: round(c.b.y) } })),
      };
      // Rounding the stored swipes must not change the result.
      const rounded = scoreCuts(level, out[date].cuts);
      if (!rounded || rounded.score !== best.score) {
        out[date] = { variant, chef: best.score, cuts: [...best.cuts] };
      }
      console.log(date, 'variant', variant, level.food.padEnd(10), level.guests.map((g) => g.id).join(','), '→', best.score);
      break;
    }
    console.log(date, 'variant', variant, 'rejected (chef', best.score, ')');
  }
  if (!out[date]) throw new Error(`No fair variant found for ${date}`);
}

writeFileSync(new URL('../src/server/days.generated.json', import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
console.log(`Wrote ${Object.keys(out).length} verified days.`);

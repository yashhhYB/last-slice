import { GUESTS, type Guest, type Level, type Topping } from './level';
import { roundedRect } from './shapes';

export { roundedRect };

/** A plain level for tests and local previews. */
export const testLevel = (opts: {
  guests?: readonly Guest[];
  toppings?: readonly Topping[];
  maxCuts?: number;
  outline?: Level['outline'];
} = {}): Level => ({
  id: 'test',
  date: '2026-11-19',
  dayNumber: 1,
  food: 'revani',
  outline: opts.outline ?? roundedRect(280, 200, 12),
  toppings: opts.toppings ?? [],
  guests: opts.guests ?? [GUESTS.bo, GUESTS.bo, GUESTS.bo],
  maxCuts: opts.maxCuts ?? 3,
  seed: 20261118,
  quirk: null,
});

import type { DateKey } from './dates';
import type { Polygon } from './geometry';

export type ToppingKind = 'cherry' | 'almond' | 'pepperoni' | 'olive' | 'seed' | 'hole';

export type Topping = { readonly kind: ToppingKind; readonly x: number; readonly y: number };

/** What a guest grabs. Ties always go to the bigger piece (the smaller one for "smallest"). */
export type Taste =
  | { readonly type: 'biggest' }
  | { readonly type: 'smallest' }
  | { readonly type: 'crust' }
  | { readonly type: 'most'; readonly kind: ToppingKind }
  | { readonly type: 'least'; readonly kind: ToppingKind };

export type GuestId = 'bo' | 'dot' | 'gran' | 'kiki' | 'nell' | 'nate' | 'pep' | 'ollie' | 'sid' | 'sam';

export type Guest = { readonly id: GuestId; readonly name: string; readonly taste: Taste };

export const GUESTS: Readonly<Record<GuestId, Guest>> = {
  bo: { id: 'bo', name: 'Bo', taste: { type: 'biggest' } },
  dot: { id: 'dot', name: 'Dot', taste: { type: 'smallest' } },
  gran: { id: 'gran', name: 'Gran', taste: { type: 'crust' } },
  kiki: { id: 'kiki', name: 'Kiki', taste: { type: 'most', kind: 'cherry' } },
  nell: { id: 'nell', name: 'Nell', taste: { type: 'most', kind: 'almond' } },
  nate: { id: 'nate', name: 'Nate', taste: { type: 'least', kind: 'almond' } },
  pep: { id: 'pep', name: 'Pep', taste: { type: 'most', kind: 'pepperoni' } },
  ollie: { id: 'ollie', name: 'Ollie', taste: { type: 'least', kind: 'olive' } },
  sid: { id: 'sid', name: 'Sid', taste: { type: 'least', kind: 'seed' } },
  sam: { id: 'sam', name: 'Sam', taste: { type: 'most', kind: 'hole' } },
};

export type FoodId = 'revani' | 'pizza' | 'pie' | 'watermelon' | 'chocolate' | 'cheese';

export type FoodInfo = {
  readonly id: FoodId;
  readonly name: string;
  readonly toppings: readonly ToppingKind[];
};

export const FOODS: Readonly<Record<FoodId, FoodInfo>> = {
  revani: { id: 'revani', name: 'Revani', toppings: ['cherry', 'almond'] },
  pizza: { id: 'pizza', name: 'Pizza', toppings: ['pepperoni', 'olive'] },
  pie: { id: 'pie', name: 'Cherry pie', toppings: ['cherry', 'almond'] },
  watermelon: { id: 'watermelon', name: 'Watermelon', toppings: ['seed'] },
  chocolate: { id: 'chocolate', name: 'Chocolate bar', toppings: ['almond'] },
  cheese: { id: 'cheese', name: 'Cheese wedge', toppings: ['hole', 'olive'] },
};

export type Level = {
  /** Unique id, e.g. "2026-11-19" or "practice". */
  readonly id: string;
  readonly date: DateKey;
  readonly dayNumber: number;
  readonly food: FoodId;
  /** Outline in model units around the origin, y down. May be concave. */
  readonly outline: Polygon;
  readonly toppings: readonly Topping[];
  /** In picking order. You get what is left after the last one. */
  readonly guests: readonly Guest[];
  readonly maxCuts: number;
  /** Seed for the food's look. */
  readonly seed: number;
  /** Name of the irregularity, if any: shown as a small tag. */
  readonly quirk: 'bite' | 'wonky' | null;
};

/** Pieces needed: one per guest plus yours. */
export const plates = (level: Level): number => level.guests.length + 1;

/** Plural names for toppings, for sentences. */
export const TOPPING_WORD: Readonly<Record<ToppingKind, string>> = {
  cherry: 'cherries',
  almond: 'almonds',
  pepperoni: 'pepperoni',
  olive: 'olives',
  seed: 'seeds',
  hole: 'holes',
};

/** A guest's rule in a few words: "takes the piece with the most cherries". */
export const tasteSentence = (taste: Taste): string => {
  switch (taste.type) {
    case 'biggest':
      return 'takes the biggest piece';
    case 'smallest':
      return 'takes the smallest piece';
    case 'crust':
      return 'takes the piece with the most crust';
    case 'most':
      return `takes the piece with the most ${TOPPING_WORD[taste.kind]}`;
    case 'least':
      return `takes the piece with the fewest ${TOPPING_WORD[taste.kind]}`;
  }
};

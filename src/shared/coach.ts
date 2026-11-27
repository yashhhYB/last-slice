import { CRUMB, type PieceInfo, type ServeResult } from './game';
import { TOPPING_WORD, type Guest, type GuestId, type Level } from './level';

/** Why a guest took their piece, in two or three words (their speech bubble). */
export const pickReason = (guest: Guest, piece: PieceInfo): string => {
  const t = guest.taste;
  switch (t.type) {
    case 'biggest':
      return 'Biggest!';
    case 'smallest':
      return 'Smallest!';
    case 'crust':
      return 'Most crust!';
    case 'most': {
      const n = piece.counts[t.kind] ?? 0;
      return n > 0 ? `${n} ${n === 1 && t.kind !== 'pepperoni' ? t.kind : TOPPING_WORD[t.kind]}!` : 'Biggest left!';
    }
    case 'least': {
      const n = piece.counts[t.kind] ?? 0;
      return n === 0 ? `No ${TOPPING_WORD[t.kind]}!` : `Fewest ${TOPPING_WORD[t.kind]}!`;
    }
  }
};

/** One piece of advice for the next try, tied to the guest it is about. */
export type Tip = { readonly guest: GuestId | null; readonly text: string };

/**
 * Looks at who ended up with more than they needed and says how to win it back.
 * The guest whose piece is furthest above yours is the one worth outsmarting.
 */
export const coachTip = (level: Level, result: ServeResult, chefScore: number): Tip => {
  const byId = new Map(result.pieces.map((p) => [p.id, p]));
  const mine = byId.get(result.yours);
  if (!mine) return { guest: null, text: 'Cut one piece per plate, then serve.' };
  const minShare = result.fairShare * CRUMB;

  let best: { gain: number; tip: Tip } | null = null;
  const offer = (gain: number, guest: GuestId, text: string) => {
    if (gain > 0.02 && (!best || gain > best.gain)) best = { gain, tip: { guest, text } };
  };

  for (const pick of result.picks) {
    const guest = level.guests.find((g) => g.id === pick.guest);
    const piece = byId.get(pick.piece);
    if (!guest || !piece) continue;
    const over = piece.share - mine.share;
    const t = guest.taste;
    if (t.type === 'most') {
      const word = TOPPING_WORD[t.kind];
      if ((piece.counts[t.kind] ?? 0) > 0) offer(over, guest.id, `${guest.name} only wants ${word}. Put them on a small piece and keep the big one.`);
      else offer(over, guest.id, `No piece had more ${word}, so ${guest.name} took the biggest. Give ${guest.name} the ${word}!`);
    } else if (t.type === 'least') {
      const word = TOPPING_WORD[t.kind];
      if ((mine.counts[t.kind] ?? 0) === 0) offer(over, guest.id, `${guest.name} skips ${word}. Keep some on the piece you want.`);
      else offer(over, guest.id, `${guest.name} takes the biggest piece with the fewest ${word}. Make that one smaller.`);
    } else if (t.type === 'smallest') {
      offer((piece.share - minShare) / 2, guest.id, `${guest.name} takes the smallest piece. Cut one small slice (not a crumb) for ${guest.name}.`);
    } else if (t.type === 'crust') {
      offer(over, guest.id, `${guest.name} wants the most outer edge. A slim edge piece is enough.`);
    } else {
      offer(over / 2, guest.id, `${guest.name} grabs the biggest piece. Make yours just as big.`);
    }
  }

  // TypeScript cannot see the assignments made inside `offer`.
  const found = best as { gain: number; tip: Tip } | null;
  if (found) return found.tip;
  if (result.score >= chefScore - 3) return { guest: null, text: 'Chef-level cut. That is hard to beat!' };

  // Nobody out-ate you: the way up is to shrink a picky guest's slice.
  const picky = result.picks
    .map((pick) => ({ guest: level.guests.find((g) => g.id === pick.guest), piece: byId.get(pick.piece) }))
    .filter((x) => x.guest && x.piece && x.guest.taste.type !== 'biggest' && x.piece.share > minShare * 1.3)
    .sort((a, b) => (b.piece?.share ?? 0) - (a.piece?.share ?? 0))[0];
  // Already beating a fair share: the advice is about catching the chef, not about being even.
  const ahead = result.score >= 104;
  const behind = Math.max(1, Math.round(chefScore - result.score));
  if (picky?.guest) {
    return ahead
      ? { guest: picky.guest.id, text: `Great read! Shrink ${picky.guest.name}'s piece a little more: the chef is ${behind} ahead.` }
      : { guest: picky.guest.id, text: `Nicely even! To beat fair, shrink ${picky.guest.name}'s piece: only the taste matters.` };
  }
  return ahead
    ? { guest: null, text: `You beat fair! The chef is ${behind} ahead: trim the guests' pieces a touch more.` }
    : { guest: null, text: 'Nicely even! Equal pieces score 100.' };
};

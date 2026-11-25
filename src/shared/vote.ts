import type { GuestId, Level } from './level';

/**
 * "Who picks first tomorrow?" Every day the community chooses between tomorrow's first two
 * guests. The winner moves to the front of the queue, which changes the puzzle: the same cake
 * plays differently when a different guest gets first choice.
 */
export type VoteOptions = readonly [GuestId, GuestId];

export const voteOptions = (level: Level): VoteOptions | null => {
  const a = level.guests[0];
  const b = level.guests[1];
  return a && b ? [a.id, b.id] : null;
};

/** The same level with one guest moved to the front; everyone else keeps their order. */
export const withFirst = (level: Level, first: GuestId): Level => {
  const guest = level.guests.find((g) => g.id === first);
  if (!guest || level.guests[0]?.id === first) return level;
  return { ...level, guests: [guest, ...level.guests.filter((g) => g.id !== first)] };
};

/**
 * Who the table chose. Returns null when nothing changes: no votes, a tie, or a win for the
 * guest who was going first anyway.
 */
export const voteWinner = (counts: Readonly<Record<string, number>>, options: VoteOptions): GuestId | null => {
  const a = counts[options[0]] ?? 0;
  const b = counts[options[1]] ?? 0;
  return b > a ? options[1] : null;
};

/** Each option's share of the votes, in whole percent (50/50 before anyone has voted). */
export const voteShares = (counts: readonly [number, number]): readonly [number, number] => {
  const total = counts[0] + counts[1];
  if (total === 0) return [50, 50];
  const first = Math.round((counts[0] / total) * 100);
  return [first, 100 - first];
};

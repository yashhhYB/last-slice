/** A calendar day, always in UTC: "2026-11-19". Everyone on Earth plays the same cake on the same key. */
export type DateKey = string;

/** Day #1 of Last Slice. */
export const EPOCH: DateKey = '2026-11-19';

const DAY_MS = 86_400_000;

export const isDateKey = (value: unknown): value is DateKey =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

export const dateKeyOf = (ms: number): DateKey => new Date(ms).toISOString().slice(0, 10);

export const todayKey = (now: number = Date.now()): DateKey => dateKeyOf(now);

export const startOfDay = (key: DateKey): number => Date.parse(`${key}T00:00:00Z`);

export const addDays = (key: DateKey, days: number): DateKey => dateKeyOf(startOfDay(key) + days * DAY_MS);

export const daysBetween = (from: DateKey, to: DateKey): number =>
  Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS);

/** 1 on the first day, 2 on the next… */
export const dayNumber = (key: DateKey): number => daysBetween(EPOCH, key) + 1;

/** 0 = Sunday … 6 = Saturday, for the UTC calendar day. */
export const weekday = (key: DateKey): number => new Date(startOfDay(key)).getUTCDay();

/** When the next cake comes out (next UTC midnight). */
export const nextDayStart = (now: number = Date.now()): number => startOfDay(todayKey(now)) + DAY_MS;

/** "Thu, Nov 19" in the viewer's own language. The date is the puzzle's calendar day, so it is formatted in UTC. */
export const formatDay = (key: DateKey, locale?: string): string =>
  new Date(startOfDay(key)).toLocaleDateString(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

/** "Nov 19": the short form, for tight spaces. */
export const formatDayShort = (key: DateKey, locale?: string): string =>
  new Date(startOfDay(key)).toLocaleDateString(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** "5h 12m" / "12m" until a time. */
export const formatCountdown = (ms: number): string => {
  const total = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

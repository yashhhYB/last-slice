import { context, reddit, redis } from '@devvit/web/server';
import { addDays, dayNumber, formatDay, todayKey, type DateKey } from '../../shared/dates';
import { tableMeter, TABLE_GOAL } from '../../shared/api';
import { FOODS, GUESTS, type Level, type Taste } from '../../shared/level';
import { getDay } from './days';
import { dayStats, POSTS_KEY } from './store';

export const postTitle = async (date: DateKey): Promise<string> => {
  const { level } = await getDay(date);
  const food = FOODS[level.food].name;
  return `Last Slice #${dayNumber(date)} · ${formatDay(date, 'en-US')} · ${food} for ${level.guests.length + 1}`;
};

const TOPPING_WORD: Record<string, string> = {
  cherry: 'cherries',
  almond: 'almonds',
  pepperoni: 'pepperoni',
  olive: 'olives',
  seed: 'seeds',
  hole: 'holes',
};

const tasteWords = (t: Taste): string => {
  switch (t.type) {
    case 'biggest':
      return 'takes the biggest piece';
    case 'smallest':
      return 'takes the smallest piece';
    case 'crust':
      return 'takes the piece with the most crust';
    case 'most':
      return `takes the piece with the most ${TOPPING_WORD[t.kind] ?? t.kind}`;
    case 'least':
      return `takes the piece with the fewest ${TOPPING_WORD[t.kind] ?? t.kind}`;
  }
};

/** Today's table in words: the guests in picking order. Used where the game itself can't show. */
export const tableText = (level: Level): string =>
  level.guests.map((g, i) => `${i + 1}. **${g.name}** ${tasteWords(g.taste)}`).join('\n');

const fallbackText = (level: Level): string =>
  [
    `**Last Slice #${level.dayNumber}: ${FOODS[level.food].name} for ${level.guests.length + 1}**`,
    'You cut the food, the guests pick first, and you get the last slice. Score = your slice ÷ a fair share × 100.',
    tableText(level),
    'Open this post in the Reddit app or on new Reddit to play.',
  ].join('\n\n');

/** A friendly question a day, to give the thread something to talk about besides scores. */
export const QUESTIONS: readonly string[] = [
  'Who is the worst guest to share a cake with, and why is it Bo?',
  'Be honest: do you cut the first slice for yourself?',
  'Corner piece, edge piece or middle piece?',
  'What food starts the most arguments at your table?',
  'Is it ever fair to take the biggest slice?',
  'Pizza: triangles or squares?',
  'Who gets the last slice in your house?',
  'Crust: best part or leave it on the plate?',
  'What is the hardest food to share fairly?',
  'Would you rather cut, or choose?',
  'Which guest would you actually invite to dinner?',
  'What is your trick for cutting things evenly?',
  'Pineapple on pizza: does Pep approve?',
  'One knife, six hungry friends, one cake. What do you do?',
];

export const questionFor = (dayNumber: number): string =>
  QUESTIONS[((dayNumber % QUESTIONS.length) + QUESTIONS.length) % QUESTIONS.length] ?? QUESTIONS[0] ?? '';

/** The app's pinned first comment: who is at the table, and an invitation to talk. */
const welcomeText = (level: Level, votedFirst: string | null): string =>
  [
    `🍽 **At the table today** (they pick in this order, you get what is left):`,
    tableText(level),
    ...(votedFirst ? [`🗳 The table voted: **${votedFirst}** picks first today.`] : []),
    `${level.maxCuts} straight cuts, ${level.guests.length + 1} plates, 4 tries. 100 is a fair share; the chef found a way to beat it.`,
    `**Today's question:** ${questionFor(level.dayNumber)}`,
    'Score shares go in the replies here. Keep your cut lines a secret until tomorrow.',
  ].join('\n\n');

const STICKY_KEY = 'ls:sticky';

/**
 * The app's pinned comment on a day's post. Per the Devvit Rules, generic score comments are
 * posted as replies to it instead of filling the top level of the thread. Created once per day;
 * never worth failing a post or a share for, so it returns null on any error.
 */
export const ensureSticky = async (date: DateKey, postId: `t3_${string}`): Promise<`t1_${string}` | null> => {
  try {
    const known = await redis.hGet(STICKY_KEY, date);
    if (known?.startsWith('t1_')) return known as `t1_${string}`;
    const { level, votedFirst } = await getDay(date);
    const text = welcomeText(level, votedFirst ? GUESTS[votedFirst].name : null);
    const comment = await reddit.submitComment({ id: postId, text, runAs: 'APP' });
    await redis.hSet(STICKY_KEY, { [date]: comment.id });
    await comment.distinguish(true);
    return comment.id;
  } catch (error) {
    console.warn('sticky comment failed', error);
    return null;
  }
};

/** A claim older than this was left by a run that died mid-post; the next run takes over. */
const CLAIM_MS = 90_000;

export type DailyPost = { postId: string; created: boolean };

/**
 * Creates the post for a day, at most once. A pending marker is claimed atomically first,
 * so two scheduler runs (or a scheduler run and a moderator) can never both post.
 */
export const ensureDailyPost = async (date: DateKey = todayKey()): Promise<DailyPost | null> => {
  const subredditName = context.subredditName;
  if (!subredditName) throw new Error('No subreddit in context');
  const claim = `pending:${Date.now()}`;
  const claimed = await redis.hSetNX(POSTS_KEY, date, claim);
  if (!claimed) {
    const existing = await redis.hGet(POSTS_KEY, date);
    if (existing && !existing.startsWith('pending')) return { postId: existing, created: false };
    const since = Number(existing?.split(':')[1] ?? 0);
    if (existing && Date.now() - since < CLAIM_MS) return null; // Another run is creating it right now.
    // The run that claimed this day never finished. Take over rather than skip the day.
    await redis.hSet(POSTS_KEY, { [date]: claim });
  }
  try {
    const { level } = await getDay(date);
    const post = await reddit.submitCustomPost({
      subredditName,
      title: await postTitle(date),
      entry: 'default',
      postData: { date },
      textFallback: { text: fallbackText(level) },
    });
    await redis.hSet(POSTS_KEY, { [date]: post.id });
    console.log(`posted Last Slice for ${date}: ${post.id}`);
    // A pinned welcome comment gives the thread a place to start, and score shares reply to it.
    await ensureSticky(date, post.id);
    return { postId: post.id, created: true };
  } catch (error) {
    // Release the claim so a later run can try again.
    await redis.hDel(POSTS_KEY, [date]);
    throw error;
  }
};

/** Once a day is over, the app posts the final podium as a comment on that day's post. */
export const postPodium = async (date: DateKey): Promise<void> => {
  const postId = await redis.hGet(POSTS_KEY, date);
  if (!postId || !postId.startsWith('t3_')) return;
  const done = await redis.hSetNX('ls:podium', date, '1');
  if (!done) return;
  const stats = await dayStats(date);
  if (stats.players === 0) return;
  const medals = ['🥇', '🥈', '🥉'];
  const lines = stats.top.map((p, i) => `${medals[i] ?? ''} u/${p.name} — **${p.score.toFixed(1)}**`);
  const { chef } = await getDay(date);
  const table = tableMeter(stats.histogram);
  const text = [
    `🍰 **Final plates for Last Slice #${dayNumber(date)}**`,
    lines.join('  \n'),
    `${stats.players} ${stats.players === 1 ? 'cutter' : 'cutters'} · median ${stats.median?.toFixed(1) ?? '–'} · chef's best ${chef.chef.toFixed(1)}`,
    table.reached
      ? `🍒 **Fair Table reached:** ${table.percent}% of the table ate a fair share or better (goal ${Math.round(TABLE_GOAL * 100)}%). Today's cake comes with a cherry on top.`
      : `Fair Table: ${table.percent}% ate a fair share or better (goal ${Math.round(TABLE_GOAL * 100)}%). So close. Try again today!`,
    `Today's cake is up. Can you beat the chef?`,
  ].join('\n\n');
  try {
    await reddit.submitComment({ id: postId as `t3_${string}`, text, runAs: 'APP' });
  } catch (error) {
    // Let the next run try again.
    await redis.hDel('ls:podium', [date]);
    throw error;
  }
};

export const yesterday = (): DateKey => addDays(todayKey(), -1);

import { Hono } from 'hono';
import { telemetry } from '@devvit/analytics/server/reddit';
import { context, reddit } from '@devvit/web/server';
import {
  tableMeter,
  type CommentResponse,
  type ErrorResponse,
  type FlairResponse,
  type ResultResponse,
  type ServeRequest,
  type SubscribeResponse,
  type TodayResponse,
  type VoteResponse,
  type VoteState,
} from '../../shared/api';
import { MAX_TRIES } from '../../shared/attempts';
import { addDays, isDateKey, nextDayStart, todayKey, type DateKey } from '../../shared/dates';
import { isValidCutList, scoreCuts } from '../../shared/game';
import { FOODS, GUESTS, type GuestId } from '../../shared/level';
import { shareLine } from '../../shared/share';
import { voteOptions } from '../../shared/vote';
import { baseDay, castVote, getDay, myVote, readVotes } from '../core/days';
import { ensureDailyPost, ensureSticky } from '../core/post';
import {
  bumpStats,
  bumpStreak,
  crowdCuts,
  dayHistogram,
  dayStats,
  getFlairPref,
  getMyStats,
  getPlay,
  getStreak,
  setFlairPref,
  lockPlay,
  markCommented,
  playerCount,
  saveAttempt,
  standing,
  STREAK_FLAIRS,
  type PlayRecord,
} from '../core/store';

export const api = new Hono();

/** Tomorrow's "who picks first?" vote, as this player sees it. */
const voteState = async (userId: string | undefined): Promise<VoteState | null> => {
  const date = addDays(todayKey(), 1);
  const options = voteOptions((await baseDay(date)).level);
  if (!options) return null;
  const counts = await readVotes(date);
  return {
    options,
    counts: [counts[options[0]] ?? 0, counts[options[1]] ?? 0],
    mine: userId ? await myVote(date, userId) : null,
  };
};

/** Puts the streak on the player's flair. Only ever called for players who opted in. */
const showStreakFlair = async (username: string, streak: number): Promise<void> => {
  if (!context.subredditName) return;
  try {
    await reddit.setUserFlair({
      subredditName: context.subredditName,
      username,
      text: `🔥 ${streak}-day slicer`,
      backgroundColor: '#ffd35a',
      textColor: 'dark',
    });
  } catch (error) {
    console.warn('flair failed', error);
  }
};

/** The day this post is for. Posts carry their date; anything else (or a future date) means today. */
const postDate = (): DateKey => {
  const today = todayKey();
  const raw = context.postData?.date;
  if (isDateKey(raw) && raw <= today) return raw;
  return today;
};

const buildResult = async (
  date: DateKey,
  userId: string | undefined,
  rec: PlayRecord,
  opts: { saved: boolean; last?: number; improved?: boolean }
): Promise<ResultResponse> => {
  const { chef } = await getDay(date);
  const stats = await dayStats(date);
  const place = userId && opts.saved ? await standing(date, userId) : { rank: 1, total: Math.max(1, stats.players), percentile: 100 };
  const streak = userId ? await getStreak(userId, todayKey()) : { streak: 0, best: 0, last: null };
  const crowd = await crowdCuts(date);
  const locked = rec.l === 1;
  return {
    type: 'result',
    date,
    score: rec.s,
    cuts: rec.c,
    last: opts.last ?? rec.s,
    improved: opts.improved ?? false,
    tries: rec.k ?? 1,
    maxTries: MAX_TRIES,
    locked,
    saved: opts.saved,
    rank: place.rank,
    total: place.total,
    percentile: place.percentile,
    streak: streak.streak,
    bestStreak: streak.best,
    // The chef's cut is only sent once the day is final, so it can't be copied on a retry.
    chef: { score: chef.chef, cuts: locked ? chef.cuts : null },
    stats,
    crowd,
    commented: rec.m === 1,
  };
};

api.get('/today', async (c) => {
  const date = postDate();
  const today = todayKey();
  const { level, votedFirst } = await getDay(date);
  const { userId, username } = context;
  const rec = userId ? await getPlay(date, userId) : null;
  const tomorrow = (await baseDay(addDays(today, 1))).level;
  // Self-healing: if the scheduler missed today's post, the first visit to any older post
  // creates it (never twice), and older posts link to it.
  let todayUrl: string | null = null;
  if (date !== today) {
    try {
      const post = await ensureDailyPost(today);
      if (post && context.subredditName) todayUrl = `https://www.reddit.com/r/${context.subredditName}/comments/${post.postId.replace('t3_', '')}`;
    } catch (error) {
      console.error('could not make sure today is posted', error);
    }
  }
  const body: TodayResponse = {
    type: 'today',
    level,
    isToday: date === today,
    nextAt: nextDayStart(),
    username: username ?? null,
    streak: userId ? (await getStreak(userId, today)).streak : 0,
    players: await playerCount(date),
    played: rec && userId ? await buildResult(date, userId, rec, { saved: true }) : null,
    tomorrow: { food: tomorrow.food, guests: tomorrow.guests.map((g) => g.id), vote: await voteState(userId) },
    subreddit: context.subredditName ?? null,
    me: userId ? await getMyStats(userId, today) : null,
    flair: userId ? await getFlairPref(userId) : 'unset',
    histogram: await dayHistogram(date),
    bonus: tableMeter(await dayHistogram(addDays(date, -1))).reached,
    votedFirst: votedFirst ? GUESTS[votedFirst].name : null,
    todayUrl,
  };
  return c.json(body);
});

api.post('/serve', async (c) => {
  let req: ServeRequest;
  try {
    req = await c.req.json<ServeRequest>();
  } catch {
    return c.json<ErrorResponse>({ type: 'error', error: 'Bad request' }, 400);
  }
  const date = postDate();
  if (req.date !== date) return c.json<ErrorResponse>({ type: 'error', error: 'This cake has changed. Reload to play.' }, 409);
  const { level } = await getDay(date);
  if (!isValidCutList(req.cuts, level.maxCuts)) return c.json<ErrorResponse>({ type: 'error', error: 'Invalid cuts' }, 400);

  // The server replays the cut itself: the client never tells us its score.
  const result = scoreCuts(level, req.cuts);
  if (!result) return c.json<ErrorResponse>({ type: 'error', error: 'Every plate needs a real slice.' }, 400);

  const { userId, username, snoovatar } = context;
  const who = { n: username ?? 'someone', a: snoovatar ?? null };

  // Logged out: score it, don't keep it.
  if (!userId) {
    const rec: PlayRecord = { s: result.score, c: [...req.cuts], t: Date.now(), ...who, k: 1 };
    return c.json(await buildResult(date, undefined, rec, { saved: false, last: result.score, improved: true }));
  }

  const serveId = typeof req.id === 'string' && req.id.length > 0 && req.id.length <= 40 ? req.id : undefined;
  const saved = await saveAttempt(date, userId, result.score, [...req.cuts], who, serveId);
  if (saved.kind === 'locked') {
    return c.json<ErrorResponse>(
      { type: 'error', error: 'No tries left today.', result: await buildResult(date, userId, saved.record, { saved: true }) },
      409
    );
  }

  // A resend of a serve that was already counted: just answer again.
  if (saved.repeat) return c.json(await buildResult(date, userId, saved.record, { saved: true, last: result.score }));

  if (saved.improved) await bumpStats(userId, saved.previous, saved.record.s);

  if (date === todayKey()) {
    const streak = await bumpStreak(userId, date);
    // Flair is opt-in: it is only touched for players who asked for it.
    if (saved.record.k === 1 && STREAK_FLAIRS.includes(streak.streak) && username && (await getFlairPref(userId)) === 'on') {
      await showStreakFlair(username, streak.streak);
    }
  }

  // Journey end is sent from the server so a score can't be faked from the browser.
  const journeyId = c.req.header('x-devvit-journey-id');
  if (journeyId) {
    try {
      await telemetry.endJourney({ journeyId, complete: true, game: { win: result.score >= 100, score: result.score } });
    } catch (error) {
      console.warn('journey end failed', error);
    }
  }

  return c.json(await buildResult(date, userId, saved.record, { saved: true, last: result.score, improved: saved.improved }));
});

/** "Show me the chef's cut": makes today final for this player, then reveals it. */
api.post('/peek', async (c) => {
  const { userId } = context;
  const date = postDate();
  if (!userId) return c.json<ErrorResponse>({ type: 'error', error: 'Log in to see the chef’s cut.' }, 401);
  const rec = await lockPlay(date, userId);
  if (!rec) return c.json<ErrorResponse>({ type: 'error', error: 'Play first!' }, 400);
  return c.json(await buildResult(date, userId, rec, { saved: true }));
});

api.post('/comment', async (c) => {
  const { userId, postId } = context;
  const date = postDate();
  if (!userId || !postId) return c.json<CommentResponse>({ type: 'comment', ok: false, message: 'Log in to comment.' }, 401);
  const rec = await getPlay(date, userId);
  if (!rec) return c.json<CommentResponse>({ type: 'comment', ok: false, message: 'Play first!' }, 400);
  if (rec.m === 1) return c.json<CommentResponse>({ type: 'comment', ok: true, message: 'Already shared.' });
  const { level, chef } = await getDay(date);
  const streak = await getStreak(userId, todayKey());
  const text = shareLine({
    dayNumber: level.dayNumber,
    food: level.food,
    foodName: FOODS[level.food].name,
    score: rec.s,
    knives: rec.c.length,
    tries: rec.k ?? 1,
    maxTries: MAX_TRIES,
    streak: streak.streak,
    chefScore: chef.chef,
  });
  try {
    // Devvit Rules: score shares are submitted as the user, as replies to the app's pinned comment.
    // Until the app is reviewed, Reddit itself posts `runAs: 'USER'` comments from the app account
    // for everyone but the owner; the client tells us (canRunAsUser), and then the text names the
    // player so the author is still clear, exactly as the confirm sheet said.
    let asUser = false;
    try {
      const body = await c.req.json<{ asUser?: unknown }>();
      asUser = body.asUser === true;
    } catch {
      // No body: assume Reddit will post it from the app account.
    }
    const name = context.username ?? rec.n;
    const parent = (await ensureSticky(date, postId)) ?? postId;
    await reddit.submitComment({ id: parent, text: asUser ? text : `u/${name} · ${text}`, runAs: 'USER' });
    await markCommented(date, userId);
    return c.json<CommentResponse>({ type: 'comment', ok: true, message: 'Shared!' });
  } catch (error) {
    console.error('comment failed', error);
    return c.json<CommentResponse>({ type: 'comment', ok: false, message: 'Could not post the comment.' }, 500);
  }
});

api.post('/subscribe', async (c) => {
  if (!context.userId) return c.json<SubscribeResponse>({ type: 'subscribe', ok: false }, 401);
  try {
    await reddit.subscribeToCurrentSubreddit();
    return c.json<SubscribeResponse>({ type: 'subscribe', ok: true });
  } catch (error) {
    console.error('subscribe failed', error);
    return c.json<SubscribeResponse>({ type: 'subscribe', ok: false }, 500);
  }
});

/** "Who picks first tomorrow?" One vote per player per day; the winner is seated at midnight UTC. */
api.post('/vote', async (c) => {
  const { userId } = context;
  if (!userId) return c.json<VoteResponse>({ type: 'vote', ok: false, vote: null }, 401);
  let guest: unknown;
  try {
    guest = (await c.req.json<{ guest?: unknown }>()).guest;
  } catch {
    guest = undefined;
  }
  const state = await voteState(userId);
  if (!state || typeof guest !== 'string' || !state.options.includes(guest as GuestId)) {
    return c.json<VoteResponse>({ type: 'vote', ok: false, vote: state }, 400);
  }
  await castVote(addDays(todayKey(), 1), userId, guest as GuestId);
  return c.json<VoteResponse>({ type: 'vote', ok: true, vote: await voteState(userId) });
});

/** Opt in to (or out of) showing the streak as user flair. Opting in shows it straight away. */
api.post('/flair', async (c) => {
  const { userId, username } = context;
  if (!userId || !username) return c.json<FlairResponse>({ type: 'flair', ok: false, flair: 'unset' }, 401);
  let on = false;
  try {
    on = (await c.req.json<{ on?: unknown }>()).on === true;
  } catch {
    on = false;
  }
  await setFlairPref(userId, on ? 'on' : 'off');
  if (on) {
    const streak = await getStreak(userId, todayKey());
    if (streak.streak > 0) await showStreakFlair(username, streak.streak);
  }
  return c.json<FlairResponse>({ type: 'flair', ok: true, flair: on ? 'on' : 'off' });
});

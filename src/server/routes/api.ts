import { Hono } from 'hono';
import { telemetry } from '@devvit/analytics/server/reddit';
import { context, reddit } from '@devvit/web/server';
import {
  resultCommentText,
  type CommentResponse,
  type ErrorResponse,
  type ResultResponse,
  type ServeRequest,
  type SubscribeResponse,
  type TodayResponse,
} from '../../shared/api';
import { MAX_TRIES } from '../../shared/attempts';
import { addDays, isDateKey, nextDayStart, todayKey, type DateKey } from '../../shared/dates';
import { isValidCutList, scoreCuts } from '../../shared/game';
import { FOODS } from '../../shared/level';
import { generateLevel } from '../../shared/menu';
import { getDay } from '../core/days';
import { ensureSticky } from '../core/post';
import {
  bumpStreak,
  crowdCuts,
  dayStats,
  getPlay,
  getStreak,
  lockPlay,
  markCommented,
  playerCount,
  saveAttempt,
  standing,
  STREAK_FLAIRS,
  type PlayRecord,
} from '../core/store';

export const api = new Hono();

const GUEST_EMOJI: Record<string, string> = {
  bo: '😋',
  dot: '🤏',
  gran: '👵',
  kiki: '🍒',
  nell: '🥜',
  nate: '🙅',
  pep: '🍕',
  ollie: '🫒',
  sid: '🍉',
  sam: '🐭',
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
  const { level } = await getDay(date);
  const { userId, username } = context;
  const rec = userId ? await getPlay(date, userId) : null;
  const tomorrow = generateLevel(addDays(today, 1));
  const body: TodayResponse = {
    type: 'today',
    level,
    isToday: date === today,
    nextAt: nextDayStart(),
    username: username ?? null,
    streak: userId ? (await getStreak(userId, today)).streak : 0,
    players: await playerCount(date),
    played: rec && userId ? await buildResult(date, userId, rec, { saved: true }) : null,
    tomorrow: { food: tomorrow.food, guests: tomorrow.guests.map((g) => g.id) },
    subreddit: context.subredditName ?? null,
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

  if (date === todayKey()) {
    const streak = await bumpStreak(userId, date);
    if (saved.record.k === 1 && STREAK_FLAIRS.includes(streak.streak) && username && context.subredditName) {
      try {
        await reddit.setUserFlair({
          subredditName: context.subredditName,
          username,
          text: `🔥 ${streak.streak}-day slicer`,
          backgroundColor: '#ffd35a',
          textColor: 'dark',
        });
      } catch (error) {
        console.warn('flair failed', error);
      }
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
  const { level } = await getDay(date);
  const place = await standing(date, userId);
  const streak = await getStreak(userId, todayKey());
  const text = resultCommentText({
    dayNumber: level.dayNumber,
    foodName: FOODS[level.food].name,
    score: rec.s,
    percentile: place.percentile,
    streak: streak.streak,
    guestEmoji: level.guests.map((g) => GUEST_EMOJI[g.id] ?? '🙂').join(''),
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

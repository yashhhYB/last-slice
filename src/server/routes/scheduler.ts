import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { todayKey } from '../../shared/dates';
import { getDay } from '../core/days';
import { ensureDailyPost, postPodium, yesterday } from '../core/post';

export const scheduler = new Hono();

/**
 * Runs at 00:00 UTC (see devvit.json). Verifies today's cake (chef's best ≥ fair),
 * posts it once, then comments yesterday's final podium on yesterday's post.
 */
scheduler.post('/daily', async (c) => {
  const today = todayKey();
  try {
    await getDay(today);
    const post = await ensureDailyPost(today);
    console.log(`daily post for ${today}: ${post?.postId ?? 'already in progress'} (created: ${post?.created ?? false})`);
  } catch (error) {
    console.error('daily post failed', error);
  }
  try {
    await postPodium(yesterday());
  } catch (error) {
    console.error('podium comment failed', error);
  }
  return c.json<TaskResponse>({ status: 'ok' }, 200);
});

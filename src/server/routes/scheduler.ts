import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { todayKey } from '../../shared/dates';
import { getDay } from '../core/days';
import { ensureDailyPost, postPodium, yesterday } from '../core/post';

export const scheduler = new Hono();

/**
 * Runs every 30 minutes (see devvit.json), not just at midnight: every step is "at most once",
 * so a run that was skipped or cut short is healed by the next one instead of losing the day.
 * Verifies today's cake (chef's best ≥ fair), posts it once, then comments yesterday's final
 * podium on yesterday's post.
 */
scheduler.post('/daily', async (c) => {
  const today = todayKey();
  try {
    await getDay(today);
    await ensureDailyPost(today);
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

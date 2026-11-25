import { Hono, type Context } from 'hono';
import type { TriggerResponse } from '@devvit/web/shared';
import { ensureDailyPost } from '../core/post';

export const triggers = new Hono();

/** On install, today's cake goes up straight away; after that the scheduler posts at 00:00 UTC. */
const postToday = async (c: Context) => {
  try {
    const post = await ensureDailyPost();
    return c.json<TriggerResponse>({ status: 'success', message: `Daily post ready: ${post?.postId ?? 'pending'}` }, 200);
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create post' }, 400);
  }
};

triggers.post('/on-app-install', postToday);
// Upgrading to a new version also makes sure today's cake is posted (never twice).
triggers.post('/on-app-upgrade', postToday);

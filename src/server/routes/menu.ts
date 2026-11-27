import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { addDays, EPOCH, todayKey } from '../../shared/dates';
import { ensureDailyPost } from '../core/post';

export const menu = new Hono();

/** Moderators: post today's cake now (never posts it twice). */
menu.post('/post-create', async (c) => {
  try {
    const post = await ensureDailyPost();
    if (!post) return c.json<UiResponse>({ showToast: 'Today’s cake is being posted right now.' }, 200);
    return c.json<UiResponse>(
      {
        ...(post.created ? {} : { showToast: 'Today’s cake was already posted. Opening it.' }),
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.postId.replace('t3_', '')}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create post' }, 400);
  }
});

/**
 * Moderators: post the last 7 days as an archive (oldest first), for a community that installed
 * the game today. Each day is posted at most once, so it is safe to run again if it stops early.
 */
menu.post('/post-archive', async (c) => {
  const today = todayKey();
  let made = 0;
  try {
    for (let back = 7; back >= 0; back--) {
      const date = addDays(today, -back);
      if (date < EPOCH) continue;
      const post = await ensureDailyPost(date);
      if (post?.created) made++;
    }
    return c.json<UiResponse>({ showToast: made > 0 ? `Posted ${made} day${made === 1 ? '' : 's'}. Refresh to see them.` : 'The last week is already posted.' }, 200);
  } catch (error) {
    console.error(`Error posting archive: ${error}`);
    return c.json<UiResponse>({ showToast: `Posted ${made}, then stopped. Run it again to continue.` }, 200);
  }
});

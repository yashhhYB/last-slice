import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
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

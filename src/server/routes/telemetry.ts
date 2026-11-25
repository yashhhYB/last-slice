import { Hono } from 'hono';
import { telemetry } from '@devvit/analytics/server/reddit';

/**
 * Devvit Journeys: the same endpoints as the official Express router
 * (`@devvit/analytics/server/reddit` createTelemetryRouter), served from Hono.
 * The browser client in `@devvit/analytics/client/reddit` posts here.
 */
export const journeys = new Hono();

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim().length > 0 ? v : undefined);

const body = async (c: { req: { json: () => Promise<unknown> } }): Promise<Record<string, unknown>> => {
  try {
    const value = await c.req.json();
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

const fail = (error: unknown) => {
  console.warn('telemetry error', error);
  return { receipt: { status: 'JOURNEY_RECEIPT_UNSPECIFIED', message: 'Telemetry unavailable.' } };
};

journeys.post('/journey/start', async (c) => {
  try {
    return c.json(await telemetry.startJourney());
  } catch (error) {
    return c.json({ journeyId: '', ...fail(error) }, 500);
  }
});

journeys.post('/journey/progress', async (c) => {
  const b = await body(c);
  const journeyId = str(b.journeyId);
  const progress = typeof b.progress === 'number' ? Math.max(0, Math.min(1, b.progress)) : NaN;
  if (!journeyId || Number.isNaN(progress)) return c.json({ error: 'journeyId and progress are required' }, 400);
  try {
    const action = str(b.action);
    const actionDetails = str(b.actionDetails);
    return c.json(
      await telemetry.journeyProgress({
        journeyId,
        progress,
        ...(action ? { action } : {}),
        ...(actionDetails ? { actionDetails } : {}),
      })
    );
  } catch (error) {
    return c.json(fail(error), 500);
  }
});

journeys.post('/journey/interaction', async (c) => {
  const b = await body(c);
  const action = str(b.action);
  if (!action) return c.json({ error: 'action is required' }, 400);
  try {
    return c.json(
      await telemetry.journeyInteraction({
        journeyId: str(b.journeyId) ?? '',
        action,
        actionDetails: str(b.actionDetails) ?? '',
      })
    );
  } catch (error) {
    return c.json(fail(error), 500);
  }
});

journeys.post('/journey/end', async (c) => {
  const b = await body(c);
  const journeyId = str(b.journeyId);
  if (!journeyId) return c.json({ error: 'journeyId is required' }, 400);
  const game = typeof b.game === 'object' && b.game !== null ? (b.game as Record<string, unknown>) : undefined;
  try {
    return c.json(
      await telemetry.endJourney({
        journeyId,
        complete: b.complete === true,
        ...(game
          ? { game: { win: game.win === true, score: typeof game.score === 'number' ? game.score : 0 } }
          : {}),
      })
    );
  } catch (error) {
    return c.json(fail(error), 500);
  }
});

journeys.post('/journey/app-ready', async (c) => {
  try {
    return c.json(await telemetry.appReady());
  } catch (error) {
    return c.json(fail(error), 500);
  }
});

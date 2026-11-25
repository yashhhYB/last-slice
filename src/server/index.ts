import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort } from '@devvit/web/server';
import { api } from './routes/api';
import { menu } from './routes/menu';
import { scheduler } from './routes/scheduler';
import { journeys } from './routes/telemetry';
import { triggers } from './routes/triggers';

const app = new Hono();
const internal = new Hono();

internal.route('/menu', menu);
internal.route('/triggers', triggers);
internal.route('/scheduler', scheduler);

app.route('/api/telemetry', journeys);
app.route('/api', api);
app.route('/internal', internal);

// Anything unexpected still answers in JSON, so the client can retry or explain.
app.onError((error, c) => {
  console.error('unhandled', c.req.path, error);
  return c.json({ type: 'error', error: 'The kitchen tripped. Try again.' }, 500);
});

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});

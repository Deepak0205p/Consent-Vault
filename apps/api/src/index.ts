import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './types';
import { sessionsRouter } from './routes/sessions';
import { issuerRouter } from './routes/issuer';
import { vaultRouter } from './routes/vault';
import { ocrRouter } from './routes/ocr';

export { SessionRoom } from './durable/SessionRoom';

const ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'https://consentvault-web.d8319726767.workers.dev',
];

const app = new Hono<{ Bindings: Env }>();

app.use(
  '*',
  cors({
    origin: ALLOWED_ORIGINS,
    allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

app.get('/health', async (c) => {
  try {
    await c.env.DB.prepare('SELECT 1').first();
    return c.json({
      ok: true,
      status: 'ok',
      db: 'connected',
      service: 'consentvault-api',
      timestamp: Date.now(),
    });
  } catch {
    return c.json(
      { ok: false, status: 'error', db: 'disconnected' },
      503
    );
  }
});

// WebSocket routes -> SQLite-backed Durable Object (SessionRoom)
app.get('/ws/sessions/:id', (c) => {
  const id = c.env.SESSION_ROOM.idFromName(`session:${c.req.param('id')}`);
  const stub = c.env.SESSION_ROOM.get(id);
  return stub.fetch(c.req.raw);
});

app.get('/ws/owner/:ownerId', (c) => {
  const id = c.env.SESSION_ROOM.idFromName(`owner:${c.req.param('ownerId')}`);
  const stub = c.env.SESSION_ROOM.get(id);
  return stub.fetch(c.req.raw);
});

app.route('/api', vaultRouter);
app.route('/api', ocrRouter);
app.route('/api', sessionsRouter);
app.route('/api', issuerRouter);

export default app;

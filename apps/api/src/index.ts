import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './types';
import { sessionsRouter } from './routes/sessions';

const ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'https://consentvault-web.d8319726767.workers.dev',
];

const app = new Hono<{ Bindings: Env }>();

app.use(
  '*',
  cors({
    origin: ALLOWED_ORIGINS,
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

app.get('/health', (c) =>
  c.json({
    ok: true,
    service: 'consentvault-api',
    timestamp: Date.now(),
  })
);

app.route('/api', sessionsRouter);

export default app;

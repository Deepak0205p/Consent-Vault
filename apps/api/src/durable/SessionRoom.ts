import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../types';

const ALLOWED_ORIGINS = new Set([
  'http://localhost:3000',
  'https://consentvault-web.d8319726767.workers.dev',
]);

interface BroadcastPayload {
  type: 'VIEW_PING' | 'REVOKE_NOW' | 'APPROVAL_REQUEST' | 'APPROVAL_RESULT';
  sessionId: string;
  ts?: number;
  [key: string]: unknown;
}

/**
 * SQLite-backed Cloudflare Durable Object using WebSocket Hibernation API.
 * Free Tier compliant (uses `new_sqlite_classes` migration, never KV-backed).
 */
export class SessionRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS session_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          revoked INTEGER NOT NULL DEFAULT 0,
          revoked_at INTEGER
        );
        INSERT OR IGNORE INTO session_state (id, revoked) VALUES (1, 0);
      `);
    });
  }

  private isRevoked(): boolean {
    const row = this.ctx.storage.sql
      .exec<{ revoked: number }>('SELECT revoked FROM session_state WHERE id = 1')
      .one();
    return row?.revoked === 1;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Internal broadcast endpoint called by the Worker API via DO stub.
    if (request.method === 'POST' && url.pathname === '/broadcast') {
      let body: BroadcastPayload;
      try {
        body = (await request.json()) as BroadcastPayload;
      } catch {
        return Response.json({ error: 'INVALID_JSON' }, { status: 400 });
      }

      if (
        !body ||
        (body.type !== 'VIEW_PING' &&
          body.type !== 'REVOKE_NOW' &&
          body.type !== 'APPROVAL_REQUEST' &&
          body.type !== 'APPROVAL_RESULT')
      ) {
        return Response.json({ error: 'INVALID_EVENT_TYPE' }, { status: 400 });
      }

      const event = JSON.stringify({
        ...body,
        ts: body.ts ?? Date.now(),
      });

      const sockets = this.ctx.getWebSockets();
      if (body.type === 'REVOKE_NOW') {
        this.ctx.storage.sql.exec(
          'UPDATE session_state SET revoked = 1, revoked_at = ? WHERE id = 1',
          Date.now()
        );
        for (const ws of sockets) {
          try {
            ws.send(event);
            ws.close(4403, 'Session revoked by owner');
          } catch {
            // Socket may already be closed by client
          }
        }
        return Response.json({ ok: true, revoked: true, notified: sockets.length });
      }

      for (const ws of sockets) {
        try {
          ws.send(event);
        } catch {
          // Ignore stale sockets
        }
      }
      return Response.json({ ok: true, notified: sockets.length });
    }

    // WebSocket upgrade path
    const upgradeHeader = request.headers.get('Upgrade');
    if (upgradeHeader?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const origin = request.headers.get('Origin');
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return new Response('Forbidden Origin', { status: 403 });
    }

    if (this.isRevoked()) {
      return new Response('Session revoked', { status: 403 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // Hibernatable WebSocket API — zero idle duration billing
    this.ctx.acceptWebSocket(server);

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') return;
    try {
      const parsed = JSON.parse(message) as { type?: string };
      if (parsed?.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
      }
    } catch {
      // Ignore malformed client frames
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      // Already closed
    }
  }
}

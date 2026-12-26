/**
 * SHA-256 hash-chained append-only audit log and integrity verifier.
 * Chain formula: event_hash = SHA-256(prev_hash + "|" + canonical_event_json)
 * Genesis hash: "0".repeat(64)
 */

import type { AuditEventRow, ChainHeadRow } from '../types';

export const GENESIS_HASH = '0'.repeat(64);

const textEncoder = new TextEncoder();

export interface CanonicalAuditPayload {
  event_id: string;
  session_id: string;
  event_type: string;
  actor: string;
  payload_json: string;
  created_at: number;
}

export interface ChainVerifyResult {
  valid: boolean;
  totalEvents: number;
  brokenAtSeq: number | null;
  headHash: string;
  error: string | null;
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', textEncoder.encode(input));
  const bytes = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function canonicalizeEvent(event: CanonicalAuditPayload): string {
  return JSON.stringify({
    actor: event.actor,
    created_at: event.created_at,
    event_id: event.event_id,
    event_type: event.event_type,
    payload_json: event.payload_json,
    session_id: event.session_id,
  });
}

export async function computeEventHash(
  prevHash: string,
  event: CanonicalAuditPayload
): Promise<string> {
  const material = `${prevHash}|${canonicalizeEvent(event)}`;
  return sha256Hex(material);
}

/**
 * Appends a hash-chained event to D1 `audit_events` and advances `chain_head`.
 */
export async function appendAuditEvent(
  db: D1Database,
  input: {
    sessionId: string;
    eventType: string;
    actor: string;
    payload: Record<string, unknown>;
  }
): Promise<{ eventId: string; prevHash: string; eventHash: string; createdAt: number }> {
  const head = await db
    .prepare('SELECT id, last_seq, last_hash, updated_at FROM chain_head WHERE id = 1')
    .first<ChainHeadRow>();

  const prevHash = head?.last_hash ?? GENESIS_HASH;
  const eventId = `evt_${crypto.randomUUID().replace(/-/g, '')}`;
  const createdAt = Date.now();
  const payloadJson = JSON.stringify(input.payload);

  const eventHash = await computeEventHash(prevHash, {
    event_id: eventId,
    session_id: input.sessionId,
    event_type: input.eventType,
    actor: input.actor,
    payload_json: payloadJson,
    created_at: createdAt,
  });

  const insertStmt = db
    .prepare(
      `INSERT INTO audit_events (event_id, session_id, event_type, actor, payload_json, prev_hash, event_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      eventId,
      input.sessionId,
      input.eventType,
      input.actor,
      payloadJson,
      prevHash,
      eventHash,
      createdAt
    );

  const updateHeadStmt = db
    .prepare(
      `UPDATE chain_head
       SET last_seq = (SELECT seq FROM audit_events WHERE event_id = ?),
           last_hash = ?,
           updated_at = ?
       WHERE id = 1`
    )
    .bind(eventId, eventHash, createdAt);

  await db.batch([insertStmt, updateHeadStmt]);

  return { eventId, prevHash, eventHash, createdAt };
}

/**
 * Pure verifier for an ordered list of audit events (used by both D1 route and unit tests).
 */
export async function verifyAuditEvents(
  events: AuditEventRow[],
  expectedHeadHash?: string
): Promise<ChainVerifyResult> {
  let prevHash = GENESIS_HASH;

  for (const row of events) {
    if (row.prev_hash !== prevHash) {
      return {
        valid: false,
        totalEvents: events.length,
        brokenAtSeq: row.seq,
        headHash: prevHash,
        error: 'PREV_HASH_MISMATCH',
      };
    }

    const recomputed = await computeEventHash(prevHash, {
      event_id: row.event_id,
      session_id: row.session_id,
      event_type: row.event_type,
      actor: row.actor,
      payload_json: row.payload_json,
      created_at: row.created_at,
    });

    if (recomputed !== row.event_hash) {
      return {
        valid: false,
        totalEvents: events.length,
        brokenAtSeq: row.seq,
        headHash: prevHash,
        error: 'EVENT_HASH_MISMATCH',
      };
    }

    prevHash = row.event_hash;
  }

  if (expectedHeadHash !== undefined && expectedHeadHash !== prevHash) {
    return {
      valid: false,
      totalEvents: events.length,
      brokenAtSeq: events.length > 0 ? events[events.length - 1].seq : null,
      headHash: prevHash,
      error: 'CHAIN_HEAD_MISMATCH',
    };
  }

  return {
    valid: true,
    totalEvents: events.length,
    brokenAtSeq: null,
    headHash: prevHash,
    error: null,
  };
}

/**
 * Reads all events from D1 and verifies full SHA-256 chain integrity against `chain_head`.
 */
export async function verifyAuditChain(db: D1Database): Promise<ChainVerifyResult> {
  const eventsResult = await db
    .prepare(
      `SELECT seq, event_id, session_id, event_type, actor, payload_json, prev_hash, event_hash, created_at
       FROM audit_events
       ORDER BY seq ASC`
    )
    .all<AuditEventRow>();

  const head = await db
    .prepare('SELECT id, last_seq, last_hash, updated_at FROM chain_head WHERE id = 1')
    .first<ChainHeadRow>();

  const events = eventsResult.results ?? [];
  return verifyAuditEvents(events, head?.last_hash ?? GENESIS_HASH);
}

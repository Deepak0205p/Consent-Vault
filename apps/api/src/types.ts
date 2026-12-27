export interface Env {
  DB: D1Database;
  SESSION_ROOM: DurableObjectNamespace;
  GEMINI_API_KEY?: string;
  FIREBASE_PROJECT_ID?: string;
  VAULT_KEK?: string;
}

export interface StoredVaultPayload {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  format?: 'pdf' | 'image' | 'json' | 'text' | 'other';
  textContent?: string;
  scanBase64?: string;
  extractedFields?: Record<string, string>;
  qrStripped?: boolean;
}

export type PurposeType = 'internship' | 'pg_room' | 'hackathon' | 'custom';

export interface RangeBandPredicate {
  field: string;
  minScaled?: number;
  maxScaled?: number;
  thresholdScaled?: number;
  operator: 'gte' | 'lte' | 'between';
}

export interface ShareSessionRow {
  id: string;
  doc_id: string | null;
  token_hash: string;
  owner_id: string;
  purpose: string;
  verifier_name: string;
  allowed_fields_json: string;
  predicate_json: string | null;
  max_views: number;
  views_used: number;
  expires_at: number;
  revoked_at: number | null;
  created_at: number;
  approval_status?: string | null;
  approval_requested_field?: string | null;
  approval_decided_at?: string | null;
}

export interface AuditEventRow {
  seq: number;
  event_id: string;
  session_id: string;
  event_type: string;
  actor: string;
  payload_json: string;
  prev_hash: string;
  event_hash: string;
  created_at: number;
}

export interface ChainHeadRow {
  id: number;
  last_seq: number;
  last_hash: string;
  updated_at: number;
}

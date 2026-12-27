-- ConsentVault D1 Schema (Cloudflare Free Tier, SQLite)
-- Zero raw share tokens stored: only SHA-256(token) in share_sessions.token_hash.

CREATE TABLE IF NOT EXISTS vault_accounts (
  owner_id TEXT PRIMARY KEY,
  account_address TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS vault_documents (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  doc_type TEXT NOT NULL,
  title TEXT NOT NULL,
  ciphertext_b64 TEXT NOT NULL,
  nonce_b64 TEXT NOT NULL,
  aad TEXT NOT NULL,
  sd_jwt TEXT,
  issuer_jwk_json TEXT,
  doc_address TEXT,
  wrapped_key_b64 TEXT,
  file_name TEXT,
  mime_type TEXT,
  size_bytes INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS share_sessions (
  id TEXT PRIMARY KEY,
  doc_id TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL,
  purpose TEXT NOT NULL,
  verifier_name TEXT NOT NULL,
  allowed_fields_json TEXT NOT NULL,
  predicate_json TEXT,
  max_views INTEGER NOT NULL DEFAULT 1,
  views_used INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL,
  approval_status TEXT,
  approval_requested_field TEXT,
  approval_decided_at TEXT,
  FOREIGN KEY (doc_id) REFERENCES vault_documents(id)
);

CREATE TABLE IF NOT EXISTS audit_events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL UNIQUE,
  session_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  actor TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  event_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chain_head (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_seq INTEGER NOT NULL,
  last_hash TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO chain_head (id, last_seq, last_hash, updated_at)
VALUES (1, 0, '0000000000000000000000000000000000000000000000000000000000000000', 0);

CREATE UNIQUE INDEX IF NOT EXISTS idx_vault_documents_doc_address ON vault_documents(doc_address);
CREATE INDEX IF NOT EXISTS idx_share_sessions_token_hash ON share_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_share_sessions_doc_id ON share_sessions(doc_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_session_id ON audit_events(session_id);

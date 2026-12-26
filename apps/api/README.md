# ConsentVault API (`apps/api`)

Cloudflare Workers (Free Tier) backend for **ConsentVault (`HLT-FIN-40`)**.

- **Live URL:** `https://consentvault-api.d8319726767.workers.dev`
- **D1 Database:** `consentvault-db` (`e996ab24-0539-47a1-a216-072d1feca10f`, APAC)
- **Durable Object:** `SESSION_ROOM` (`new_sqlite_classes: ["SessionRoom"]`, WebSocket Hibernation API)

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Service health check |
| `POST` | `/api/firewall/check` | Purpose over-sharing firewall (`internship`, `pg_room`, `hackathon`, `custom`) |
| `POST` | `/api/issuer/sign` | Signs fictional `Deepak Singh Patel` Tier 2 SD-JWT (`Ed25519`) and stores encrypted blob in D1 (`AES-256-GCM` + AAD) |
| `POST` | `/api/v/:token/tamper-test` | Verifies modified presentation and returns `DISCLOSURE_DIGEST_MISMATCH` |
| `POST` | `/api/sessions` | Creates hashed 256-bit share session (`SHA-256(token)` only in D1) |
| `GET` | `/api/v/:token/meta` | Bot-safe metadata preview (`0` views burned) |
| `POST` | `/api/v/:token/claim` | Atomic conditional view increment + anti-leak headers |
| `POST` | `/api/sessions/:id/revoke` | DB-first revoke (`HTTP 403`) + DO `REVOKE_NOW` broadcast (`4403`) |
| `GET` | `/api/audit/verify` | Full `SHA-256` hash-chain integrity check |
| `GET` | `/ws/sessions/:id` | Real-time verifier WebSocket (`SessionRoom` DO) |
| `GET` | `/ws/owner/:ownerId` | Real-time owner WebSocket (`VIEW_PING` alerts) |

## Local Commands

```bash
cd apps/api
npm.cmd run typecheck
npm.cmd test
npx.cmd wrangler d1 execute consentvault-db --remote --file=./schema.sql
npx.cmd wrangler deploy
```

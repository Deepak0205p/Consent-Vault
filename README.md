# ConsentVault

Purpose-limited document verification for Indian students and applicants. Share proof of specific claims over expiring, view-capped links instead of forwarding raw PDFs and unstripped QR codes.

- **Problem Statement:** `HLT-FIN-40` — Purpose-Limited Document Verification (FinTech & DPI Track)
- **Event:** HyperLearningTech Winter Hackathon '26 (26–27 Dec 2026)
- **Team:** Amber Flow — Deepak Singh Patel (`SOIT, RGPV Bhopal`), Reg ID `HLT-W26-HDY4F`
- **Live Web:** https://consentvault-web.d8319726767.workers.dev
- **Live API:** https://consentvault-api.d8319726767.workers.dev
- **Repository:** https://github.com/Deepak0205p/Consent-Vault
- **Demo Video:** Pending upload

---

## Problem

Applicants routinely forward full marksheets, IDs, and offer letters over WhatsApp and email with no visibility into who opens them and no way to revoke access after verification.

- Blurred screenshots do not remove data encoded in embedded QR codes.
- Official DigiLocker requesters cover only a small fraction of real-world checks (small HR teams, startups, PG landlords, hackathons).
- Under India's DPDP Act 2023 (penalties up to ₹250 Cr; Rule 3 deadline May 2027), collecting or retaining excess personal data creates compliance liability.

---

## Screenshots

Captured from the live hosted Cloudflare Workers deployment using fictional demo records only.

| Desktop Dashboard (Populated Vault) | Mobile Dashboard (`390×844`) |
| :---: | :---: |
| ![ConsentVault Desktop Dashboard](docs/screenshots/dashboard-desktop.png) | ![ConsentVault Mobile Dashboard](docs/screenshots/dashboard-mobile.png) |

| Dedicated Document Viewer (`/document?addr=...`) | Public Verifier (`/v/?token=...`, Mobile) |
| :---: | :---: |
| ![Dedicated Document Viewer](docs/screenshots/document-desktop.png) | ![Public Verifier Mobile](docs/screenshots/verifier-mobile.png) |

| Client-Side QR Leak X-Ray (`/qr-xray`) | Sign In (`/login`) |
| :---: | :---: |
| ![QR Leak X-Ray](docs/screenshots/qr-xray-desktop.png) | ![Login Screen](docs/screenshots/login-desktop.png) |

---

## Architecture

Runs on the Cloudflare Free Tier (Workers, D1 SQLite, SQLite-backed Durable Objects) with Firebase Authentication and optional Gemini Flash-Lite OCR.

```mermaid
flowchart LR
  subgraph Web["apps/web (Cloudflare Workers Static Export)"]
    UI["Next.js 15 App Router + Tailwind v4<br/>Semi-Glass Tokens · Pure-Black Dark Mode<br/>19 Desktop / 18 Mobile Components"]
    QR["Client-side jsQR & pdfjs-dist Canvas"]
  end

  subgraph API["apps/api (Cloudflare Worker · Hono)"]
    AUTH["Firebase RS256 ID Token Middleware"]
    CRYPTO["Web Crypto API<br/>Ed25519 SD-JWT · AES-256-GCM + AAD · SHA-256"]
    FW["Purpose Over-Sharing Firewall"]
  end

  subgraph Data["Cloudflare Storage & Real-Time"]
    D1["D1 SQLite (consentvault-db)<br/>vault_accounts · vault_documents<br/>share_sessions · audit_events · chain_head"]
    DO["Durable Object: SessionRoom<br/>Hibernatable WebSockets (REVOKE_NOW / VIEW_PING)"]
  end

  OCR["Gemini 3.5 Flash-Lite OCR<br/>(Optional REST pre-fill)"]

  UI -->|"Bearer Token / HTTPS"| AUTH
  AUTH --> CRYPTO
  AUTH --> FW
  CRYPTO --> D1
  API --> DO
  DO -->|"Live WebSocket"| UI
  API -->|"POST /api/ocr/extract"| OCR
```

---

## Repo Layout

```text
apps/
  api/                  Hono Worker, D1 schema, Durable Object, Vitest suite
  web/                  Next.js 15 static export, Desktop/Mobile views, Playwright tests
docs/
  screenshots/          Live hosted UI captures referenced in this README
README.md
```

---

## Key Features & Security Model

- **Authentication:** Firebase Auth with email verification gate and server-side RS256 ID token verification (`requireFirebaseAuth`). Unauthenticated calls to private routes return `HTTP 401`.
- **Random Per-Account / Per-Document Addressing:** Each account receives a CSPRNG `account_address` (`vault_accounts`) and each document receives a `doc_address` (`vault_documents`). The dedicated viewer `/document?addr=<account>.<doc>` verifies ownership server-side (`401`/`403`/`404`).
- **Selective Disclosure (`Ed25519` SD-JWT):** RFC 9901 pattern with per-field 128-bit salts and a tamper-test endpoint (`POST /api/v/:token/tamper-test`).
- **Encrypted Storage:** Document payloads are encrypted with `AES-256-GCM` using a 96-bit nonce and AAD before writing to D1.
- **`0.5`-Step Range Bands:** Scaled integer comparisons (`scale = 10`) returning `PASS`, `FAIL`, or `INCONCLUSIVE` for boundary overlaps.
- **Purpose Over-Sharing Firewall:** Deterministic allowlist evaluation trims unnecessary fields based on the selected verification purpose (`internship`, `pg_room`, `hackathon`, `custom`).
- **Dedicated Viewer & Custom PDF Canvas:** Minimal sidebar (`Original` / `CV-Digital` + `"Self uploaded and verified by owner"` footer) with a `pdfjs-dist` canvas renderer and categorized Indian student `CV-Digital` templates (ID card, marksheet, transfer certificate, experience certificate, bonafide, degree, admit card, fee/scholarship, achievement, and general fallback).
- **OCR Pre-fill & QR Leak X-Ray:** `POST /api/ocr/extract` extracts structured fields from images and PDFs with instant manual fallback. `/qr-xray` runs 100% locally in the browser using `jsqr` to inspect and strip embedded QR payloads.
- **Bot-Safe Public Verifier (`/v/`):** `GET /api/v/:token/meta` burns `0` views (safe for WhatsApp link-preview bots). Only `POST /api/v/:token/claim` increments `views_used` atomically. Includes anti-leak headers (`Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `CSP: frame-ancestors 'none'`), diagonal `CV-XXXXXX` watermark, visibility/blur privacy curtain, and live WebSocket revocation (`REVOKE_NOW` → `HTTP 403`).
- **Audit Chain & DPDP Rule 3 Receipt:** Hash-chained `audit_events` table verified via `GET /api/audit/verify`, watermark leak tracer (`GET /api/audit/trace`), atomic panic revoke (`POST /api/sessions/revoke-all`), and printable Consent Receipt modal.

---

## API Endpoints

### Public Routes

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Service and D1 connectivity check |
| `POST` | `/api/firewall/check` | Evaluate requested fields against purpose allowlist |
| `GET` | `/api/v/:token/meta` | Bot-safe session metadata (burns `0` views) |
| `POST` | `/api/v/:token/claim` | Atomically claim a view and return disclosed proof |
| `POST` | `/api/v/:token/request-approval` | Request one-time owner approval on `INCONCLUSIVE` checks |
| `POST` | `/api/v/:token/tamper-test` | Verify SD-JWT digest mismatch detection |
| `GET` | `/api/audit/verify` | Verify SHA-256 hash chain integrity |
| `GET` | `/ws/sessions/:id` | WebSocket channel for live verifier updates / `REVOKE_NOW` |
| `GET` | `/ws/owner/:ownerId` | WebSocket channel for live owner `VIEW_PING` alerts |

### Authenticated Routes (`Authorization: Bearer <Firebase ID Token>`)

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/vault/documents` | List owner's encrypted documents |
| `POST` | `/api/vault/documents` | Encrypt and store a document in D1 |
| `GET` / `DELETE` | `/api/vault/documents/:id` | Read or delete a document by ID |
| `GET` / `DELETE` | `/api/vault/by-address/:address` | Owner-only read/delete by random viewer address |
| `POST` | `/api/issuer/sign` | Sign a fictional demo claim card (`Ed25519` SD-JWT) |
| `POST` | `/api/ocr/extract` | Extract structured fields from an image or PDF |
| `GET` / `POST` | `/api/sessions` | List or create expiring share sessions |
| `POST` | `/api/sessions/:id/revoke` | Revoke a single share session |
| `POST` | `/api/sessions/revoke-all` | Atomically revoke all active sessions for the owner |
| `POST` | `/api/sessions/:id/respond-approval` | Approve or deny a pending one-time field request |
| `GET` | `/api/sessions/:id/receipt` | Fetch DPDP Rule 3-aligned Consent Receipt payload |
| `GET` | `/api/audit/trace?code=CV-XXXXXX` | Resolve a watermark code to its session trail |

---

## Local Setup & Environment Variables

### Backend (`apps/api`)

```bash
cd apps/api
npm install
npm run d1:init:local
npm run typecheck
npm test
npm run dev
```

Configure Wrangler secrets (never commit values):

```bash
npx wrangler secret put FIREBASE_PROJECT_ID
npx wrangler secret put GEMINI_API_KEY
```

Deploy:

```bash
npx wrangler deploy
```

### Frontend (`apps/web`)

```bash
cd apps/web
npm install
cp .env.example .env.local
npm run dev
```

Required build-time variables in `apps/web/.env.local` (and in Cloudflare Dashboard → Builds → Build variables for Git builds, because `output: "export"` bakes `NEXT_PUBLIC_*` at build time):

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` (optional)
- `NEXT_PUBLIC_API_URL`

Build & deploy:

```bash
npm run build
npx wrangler deploy --assets=out --name=consentvault-web --compatibility-date=2025-05-01
```

---

## Known Limitations

- **SD-JWT, not zk-SNARKs:** Range checks use scaled integer bands (`0.5` step) and salted `Ed25519` selective disclosure rather than zero-knowledge circuit proofs.
- **No OS/physical camera blocking:** A browser app cannot prevent another phone camera from photographing a screen. Dynamic watermarks, privacy curtains, and the leak tracer provide deterrence and attribution.
- **Not a DPB-registered Consent Manager:** Positioned as a DPDP Rule 3-aligned sharing vault (DPB registration carries a ₹2 Cr net worth requirement).
- **Email verification links:** Uses Firebase Authentication's native email verification links rather than a custom 6-digit OTP service.
- **Simulated issuers:** Tier 2 issuers are simulated locally; no live DigiLocker or government API integration is claimed.

---

## AI Tools Disclosure

- AI coding assistants were used during development for scaffolding, refactoring, Playwright QA scripts, and documentation review.
- `gemini-3.5-flash-lite` is used optionally via `POST /api/ocr/extract` to pre-fill visible fields from uploaded documents; owner confirmation is required before saving.
- The demo screenshots in `docs/screenshots/` use generated fictional non-government documents only.

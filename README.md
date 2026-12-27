# ConsentVault — Share Proof, Not Permanent PDFs

![Problem Statement](https://img.shields.io/badge/Problem-HLT--FIN--40-amber)
![Track](https://img.shields.io/badge/Track-FinTech%20%26%20DPI-blue)
![Event](https://img.shields.io/badge/Event-HyperLearningTech%20Winter%20Hackathon%20'26-111827)
![Team](https://img.shields.io/badge/Team-Amber%20Flow-orange)

- **Problem Statement:** `HLT-FIN-40 — Purpose-Limited Document Verification` (FinTech & DPI)
- **Event:** HyperLearningTech Winter Hackathon '26 (26–27 Dec 2026)
- **Team:** Amber Flow
- **Team Leader:** Deepak Singh Patel
- **Reg ID:** `HLT-W26-HDY4F`
- **Repository:** https://github.com/Deepak0205p/Consent-Vault
- **Live App (Web):** https://consentvault-web.d8319726767.workers.dev (Version `a094382e-f7fa-485f-b384-5f6596299d71`)
- **Live API:** https://consentvault-api.d8319726767.workers.dev (Version `5b94533d-95e8-4551-baee-0fad7e25032d`)
- **Environment & Secrets:** Backend secrets (`FIREBASE_PROJECT_ID`, `GEMINI_API_KEY`) configured via Wrangler Secrets on `consentvault-api`. Frontend `NEXT_PUBLIC_*` vars are kept in gitignored `apps/web/.env.local` for static export builds and synced via Wrangler.
- **Demo Video:** Pending recording (optional backup)

---

## 1. The Problem

- Applicants keep forwarding full PDFs (marksheets, IDs) on WhatsApp and email with no visibility into who opened them and no way to withdraw access later.
- Official DigiLocker has `78.87 Cr` registered users and `967+ Cr` issued documents, yet only `4,934` official Requesters — leaving small HR teams, startups, and PG landlords relying on raw PDFs.
- Naive blurred photos still leak full details through embedded Indian ID QR codes.

---

## 2. Our Solution

1. **Add & Sign** — Add a fictional demo document as Tier 1 (self-uploaded) or Tier 2 (demo-issuer signed).
2. **Pick Purpose & Limits** — Select the verification purpose, expiry time, and maximum view cap.
3. **Generate Hashed 256-bit Link / QR** — Create a high-entropy share link/QR; only `SHA-256(token)` is stored in the database.
4. **Watermarked Neutral Summary Card** — The verifier opens the card with zero signup and sees only the approved fields/band.
5. **Live WebSocket Alert & 1-Click `HTTP 403` Revoke** — The owner receives a live `VIEW_PING` alert and can revoke the session immediately; D1 is updated first, `REVOKE_NOW` is pushed over WebSocket, and every subsequent fetch returns `HTTP 403`.

---

## 3. Core Features & Architecture

- **Salted `Ed25519` Selective Disclosure:** Follows the RFC 9901 SD-JWT pattern with a 128-bit per-field salt and a live 1-character tamper test.
- **`0.5`-Step Disjoint CGPA Range Bands:** Uses scaled integers (`scale = 10`, e.g., `80..84` for `8.0–8.4`), never raw floats. Partial boundary overlaps conservatively return `INCONCLUSIVE / Needs Owner Approval`. No zk-SNARK claims.
- **Purpose Over-Sharing Firewall:** Automatically trims excess fields that are not needed for the selected purpose (for example, removing CGPA on a PG Room check).
- **Bot-Safe Link Routing:** `GET /v/:token` and `GET /api/v/:token/meta` are read-only and burn `0` views (safe for WhatsApp/link-preview bots). Only `POST /api/v/:token/claim` increments `views_used` atomically.
- **Anti-Leak Headers & Screen Deterrence:**
  - Response headers on verifier/claim routes: `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: frame-ancestors 'none'`.
  - Dynamic watermark overlay and privacy curtain triggered on `visibilitychange` / `blur`.
- **SHA-256 Hash-Chained Audit Log & Consent Receipt:** Tamper-evident hash chain with an exportable DPDP Rule 3-aligned Consent Receipt.

---

## 4. Tech Stack 

- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS on Cloudflare Workers (`@opennextjs/cloudflare` / `vinext`), mobile-first `390px` verifier view, client-side `qrcode`
- **Backend API:** TypeScript + `Hono` on Cloudflare Workers
- **Real-Time WebSockets:** SQLite-backed Cloudflare Durable Objects (hibernatable WebSockets for `VIEW_PING` and `REVOKE_NOW`)
- **Database:** Cloudflare D1 (SQLite, indexed on `token_hash` and `session_id`)
- **Cryptography:** Built-in Web Crypto API (`Ed25519`, `AES-256-GCM`, `SHA-256`)
- **Optional OCR Pre-fill:** Direct REST call to `gemini-3.5-flash-lite` (`thinking_level: "minimal"`, fictional demo documents only, instant manual fallback)
- **CLI & Tests:** `wrangler` + `vitest`

---

## 5. Demo Safety & Known Limitations

- **Fictional demo identity only:** Uses `Deepak Singh Patel (SOIT, RGPV Bhopal · Amber Flow)`. Zero real Aadhaar/PAN numbers or personal IDs are used or stored.
- **No physical camera/OS screenshot blocking:** Browser-based apps cannot block phone cameras or OS screenshots. Dynamic watermarks and privacy curtains provide deterrence and traceability, not 100% prevention.
- **Simulated Tier 2 issuers:** Tier 2 issuers are simulated in our Demo Issuer Studio. No live DigiLocker or Government API integration is claimed.
- **Regulatory positioning:** ConsentVault is positioned as a **DPDP Rule 3-aligned** sharing vault — not a DPB-registered Consent Manager.
- **Band precision trade-off:** `0.5`-step disjoint range bands intentionally trade exact precision for privacy.

---

## 6. AI Tools Disclosure 

- AI coding and research assistants are used during development (the exact list of tools will be finalised and recorded here before submission freeze).
- Optional `gemini-3.5-flash-lite` pre-fill is used **only** on fictional demo documents, and always requires owner confirmation before signing or sharing. An instant manual fallback is available.

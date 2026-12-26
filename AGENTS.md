# AGENTS.md — ConsentVault (HLT-FIN-40)

## 1. Strict Working Rules (NON-NEGOTIABLE)
- **Do ONLY what I explicitly ask.** No unrequested features, no extra pages, no bonus abstractions, no unsolicited refactoring, and no unasked dependency installs.
- **Ask before expanding scope.** If something looks helpful but wasn't requested, mention it in 1 line and wait for my approval.
- **No autonomous Git/GitHub actions.** NEVER run `git push`, `git commit`, `git remote`, or create PRs unless I explicitly say so in that exact message.
- **Minimal, targeted diffs.** Change only the files needed for the current task. Do not rewrite working files unnecessarily.
- **Never hallucinate or fake features.** If an API, binding, or test fails, report the exact error — do not silently mock it or claim it works.
- **Keep replies short and practical.** Simple English/Hinglish, clear next step, no fluff.
- **Separate Desktop & Mobile UI Components:** Every UI screen and reusable component MUST have separate, dedicated Laptop/Desktop (`>= 1024px`) and Mobile (`390px` target) component files (e.g., `Desktop<Name>.tsx` and `Mobile<Name>.tsx` inside `components/desktop/` and `components/mobile/`), switched cleanly by a wrapper component. Do NOT dump one stretched responsive component for both.
- **Zero AI-Boilerplate UI Rule:** Never add generic AI-style headers, decorative footers, filler subtexts, marketing taglines, fake trust badges, or repetitive helper sentences to any UI screen. Every visible line, badge, header, or footer must serve a real user action or show real data. Keep interfaces clean, quiet, and minimal — like Linear/Stripe, not a template landing page.

## 2. Project Identity
- **Project:** ConsentVault — Purpose-Limited, Revocable Document Verification
- **Hackathon:** HyperLearningTech Winter Hackathon '26 (`HLT-FIN-40`, FinTech & DPI)
- **Team:** Amber Flow | **Leader:** Deepak Singh Patel | **Reg ID:** `HLT-W26-HDY4F`
- **Core Idea:** Share scoped, watermarked, revocable proof sessions instead of permanent raw PDFs.
- **Demo Identity ONLY:** Use fictional demo persona `Deepak Singh Patel (SOIT, RGPV Bhopal · Amber Flow)`. NEVER use or store real Aadhaar/PAN numbers or personal IDs.

## 3. Approved Tech Stack (Cloudflare Free Tier — ₹0 Only)
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS on Cloudflare Workers (`@opennextjs/cloudflare` or `vinext`), mobile-first `390px` verifier view
- **Backend API:** TypeScript + `Hono` on Cloudflare Workers (stay comfortably under the **10 ms CPU free-tier limit**)
- **Real-Time WebSockets:** **SQLite-backed** Cloudflare Durable Objects (hibernatable WS; KV-backed DOs are paid-only) for live `VIEW_PING` and instant `REVOKE_NOW` push
- **Database:** Cloudflare D1 (SQLite) — keep queries indexed (`token_hash`, `session_id`)
- **Cryptography:** Built-in **Web Crypto API** only (`Ed25519`, `AES-256-GCM`, `SHA-256`) — zero heavy crypto npm packages
- **QR & Share:** Client-side `qrcode` (black-on-white, >=220px) + `https://wa.me/?text=`
- **Optional OCR Pre-fill:** Direct REST `fetch()` to `gemini-3.5-flash-lite` (`thinking_level: "minimal"`, no `temperature`/`top_p`/`top_k`), fictional demo docs only, instant manual fallback
- **CLI & Tests:** `wrangler` + `vitest`

## 4. Non-Negotiable Architecture & Security Rules
- **No false claims:** Never claim zk-SNARKs, 100% phone-camera screenshot blocking, or DPB-registered Consent Manager status (we are DPDP Rule 3-aligned).
- **Bot-safe links:** `GET /v/:token` and `GET /api/v/:token/meta` must be read-only (0 views burned). Only `POST /api/v/:token/claim` increments `views_used` atomically.
- **Hashed tokens only:** Store only `SHA-256(token)` in D1; never store or log raw share tokens.
- **Anti-leak headers on verifier/claim routes:** `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: frame-ancestors 'none'`.
- **DB-first revoke:** Write `revoked_at` in D1 BEFORE broadcasting `REVOKE_NOW` over WebSocket; enforce `HTTP 403` on every subsequent fetch.
- **Disjoint range bands:** Use scaled integers (`scale = 10`, e.g. `80..84` for `8.0–8.4`), never raw floats. Partial boundary overlaps return `INCONCLUSIVE / Needs Owner Approval`.

## 5. Active Skills to Use
Approved set for ConsentVault (do not load unrelated skills unless explicitly asked):
- Backend / Cloudflare: `cloudflare`, `durable-objects`, `workers-best-practices`, `wrangler`
- Frontend / UI: `nextjs`, `ui-styling`, `antislop-ui`, `antislop-layoutmobile`, `emil-design-eng`
- Code Quality & Debug: `full-output-enforcement`, `cross-platform-paths`, `systematic-debugging`, `playwright`

## 6. Workflow, Docs & Security Rules (Added)
- **Context7 First Rule:** Before writing or editing ANY library/SDK code (Next.js, Firebase, Tailwind, Hono, Cloudflare Workers, etc.), ALWAYS query Context7 first for current docs/APIs. Never guess deprecated syntax.
- **Anti-Slop + Conductor UI Rule:** Every time you build, edit, or upgrade ANY UI screen/component, ALWAYS load and apply `antislop`, `antislop-ui`, `antislop-layoutmobile`, `antislop-copywriting`, `emil-design-eng`, and the Raylight MCP / Conductor UI workflow. Preserve separate `Desktop*.tsx` and `Mobile*.tsx` components.
- **Auth & Firebase Security Rule:** Never hardcode secrets or store plaintext passwords in Firestore/D1/localStorage. Use `.env.local` (gitignored) and strict owner-only Firestore Security Rules.

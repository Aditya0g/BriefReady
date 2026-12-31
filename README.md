# BriefReady

Turn vague client messages into grounded, editable project briefs — without guessing or inventing details. Move aligned briefs straight into proposals, vetted talent matching, orders, milestones, and direct messaging between **Task Givers** and **Task Doers**.

Built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS v4**, **Supabase Postgres + Storage**, **Three.js**, and **`@google/genai` (`gemini-2.5-flash`)**. Visual theme and landing backdrop adapted from the **Ascend UI** template (see [Disclosures](#template-ai--third-party-disclosures) and [DISCLOSURES.md](./DISCLOSURES.md)).

---

## Key Features

- **Grounded Brief Engine (No Guessing):**
  - **Stage 1 — Exact Quote Verification (`lib/quoteVerifier.ts`):** Every extracted quote must exist character-for-character inside the source message or reply; unverified quotes are stripped and downgraded to `Needs Review`.
  - **Stage 2 — Meaning & Conflict Check (`lib/meaningCheck.ts`):** Flags English/Hinglish negations, hedges, and scope contradictions while filtering out benign current-state phrases (like `"no website yet"` or `"without calling"`) and deduplicating flagged keywords case-insensitively.
- **Structured Brief Parser (`lib/mockAnalyzer.ts` & `lib/gemini.ts`):**
  - Extracts fields from multi-line bullet lists and section headings (`Goals:`, `Target Audience:`, `Scope of Work & Deliverables:`, `What We Will Provide:`, `Assets:`, `Provided by Client:`, `Decision-maker:`, `Timeline:`, `Budget:`, `Pages:`, `Hosting/Domain:`, `Out of Scope:`, etc.).
  - Automatically falls back to parsing `Details` on `/request/new` when optional inputs (`Goal`, `Timeline`, `Budget`, etc.) are left blank.
- **Two-Role Handoff (`giver` | `doer`):**
  - Guided **Task Giver** request composer (`/request/new`), split-screen **Task Doer** workspace (`/workspace/[id]`), guided Q&A view, and **hybrid share links** (`/shared?code=br_...#data=...`) combining server codes with zero-server `#data=` fallback.
- **Vetted Talent Marketplace & Match Talent:**
  - Browse (`/explore`), filter & sort (`/search`), inspect tiers/FAQs/reviews (`/service/[id]`), hire with an attached brief (`/checkout/[id]`), or score matching specialists directly inside any brief via the **Match Talent** drawer.
- **Orders, Milestones, Deliveries & Unified Inbox:**
  - Track proposals, active work, deliverables, revisions, and approvals (`/orders`) wired directly into the 3-pane inbox (`/messages`) with brief attachments, file uploads, and interactive custom offers.
- **Spotlight Search (`⌘K`):** Global command palette across Briefs, Talent, Orders, Messages, and quick actions.

---

## Architecture & Supabase Backend

BriefReady runs persistently on **Vercel + Supabase** and automatically falls back to local file storage when running offline without database credentials.

### 1. Supabase Postgres (`lib/pgStore.ts`, `lib/serverDb.ts`, `pg`)
- **Zero manual SQL setup:** On the first request, `ensurePgSchema()` idempotently creates 6 tables and seeds demo briefs once:
  - `br_meta` — Monotonic global revision counter and one-time demo seed flag
  - `br_users` — Registered user accounts (salted `scrypt` password hashes)
  - `br_briefs` — Project briefs, quotes, conflicts, replies, and ownership metadata
  - `br_orders` — Proposals, active orders, milestones, and delivery logs
  - `br_threads` — Scoped direct-message threads, offers, and read states
  - `br_shares` — Short share link payloads (`/shared?code=br_...`)
- **Concurrency-safe & fast:**
  - Fast indexed point lookups for `revision`, users (by `id` / `email`), and share codes.
  - Transactional diff-based commits (`BEGIN` / `COMMIT` with atomic revision bump) so concurrent users never overwrite each other's rows.
  - Supports Supabase Supavisor pooler SSL out of the box (normalizes `sslmode`/`supa` query params) and works with both unprefixed (`POSTGRES_URL`) and Vercel-integration-prefixed (`STORAGE_POSTGRES_URL`) env vars.
- **Offline Dev Fallback:** If no Postgres URL is configured, `lib/serverDb.ts` automatically persists to `~/.briefready-data/db-v3.json`.

### 2. Supabase Storage (`app/api/upload/route.ts`)
- Delivery attachments (up to **4 MB**) are uploaded directly to Supabase Storage instead of bloating JSON payloads or `localStorage` with base64 data URLs.
- Auto-creates the public `briefready-attachments` bucket on first upload and stores only the file URL and metadata in Postgres.
- Falls back gracefully to metadata-only when Supabase Storage env vars are unset locally.

### 3. Authentication, Privacy & Spam Protection (`lib/auth.ts`, `lib/rateLimit.ts`)
- **Passwords:** Per-user random salt + `scrypt` hashing (`crypto.scryptSync` + `crypto.timingSafeEqual`).
- **Sessions:** HMAC-SHA256 signed `HttpOnly`, `SameSite=Lax` cookies (90-day expiry) with key derived from `BRIEFREADY_AUTH_SECRET` (or Supabase/Postgres secret env vars in production). Warns if `VERCEL_ENV === "production"` has no secret configured.
- **Strict ACLs (`401`/`403`):** Private briefs, orders, deliveries, and direct message threads are restricted strictly to owners/participants.
- **Share Link Protection:** Creating short links (`POST /api/share`) requires an authenticated session (`401` otherwise); opening shared links (`GET /api/share/[code]`) stays public for anyone.
- **AI Route Rate Limiting:** Zero-dependency sliding-window limiter (`lib/rateLimit.ts`, **12 requests/min per IP/user**) protecting `/api/analyze`, `/api/update-reply`, and `/api/suggest-talent` with `429 Too Many Requests` + `Retry-After`.
- **Guest Mode:** Safe server-issued guest sessions with explicit error feedback if unreachable (no tokenless in-memory guest fallback).

---

## Deploying on Vercel + Supabase

1. Push/merge this repository to GitHub and import it into **Vercel**.
2. In your Vercel project, open **Storage → Supabase** and click **Connect** (this automatically injects `STORAGE_POSTGRES_*` and `STORAGE_SUPABASE_*` variables — both unprefixed and `STORAGE_`-prefixed names are supported).
3. *(Recommended)* Add `BRIEFREADY_AUTH_SECRET` (a random 32+ character string) in **Vercel → Settings → Environment Variables**.
4. *(Optional)* Add `GEMINI_API_KEY` for live `gemini-2.5-flash` extraction (otherwise BriefReady runs cleanly on the built-in deterministic analyzer).
5. Deploy — tables and the storage bucket auto-initialize on the first request.

### Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `POSTGRES_URL` *(or `STORAGE_POSTGRES_URL`, `DATABASE_URL`)* | Production | Supabase Postgres connection string (falls back to `~/.briefready-data/db-v3.json` locally) |
| `SUPABASE_URL` *(or `STORAGE_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`)* | Optional | Supabase project URL for delivery file uploads |
| `SUPABASE_SERVICE_ROLE_KEY` *(or `STORAGE_SUPABASE_SERVICE_ROLE_KEY`)* | Optional | Server-side key for Supabase Storage uploads (never exposed to browser) |
| `BRIEFREADY_AUTH_SECRET` | Recommended | 32+ char secret for HMAC-SHA256 session tokens |
| `GEMINI_API_KEY` | Optional | Google Gemini API key (`gemini-2.5-flash`); falls back to offline analyzer if omitted |

---

## Local Development

```bash
npm install
cp .env.example .env.local   # optional: configure POSTGRES_URL, SUPABASE_*, BRIEFREADY_AUTH_SECRET, GEMINI_API_KEY
npm run dev
```

Open `http://localhost:3000`.

### Scripts
- `npm run dev` — Start development server (Turbopack)
- `npm run build` — Production build & TypeScript check
- `npm run lint` — ESLint check

---

## Pages

| Route | Purpose |
| --- | --- |
| `/` | Landing page (Ascend UI dark-space theme & lazy-loaded Three.js planet backdrop) |
| `/signin` | Sign in, create account, or continue as Guest (`Doer` / `Giver`) |
| `/dashboard` *(alias `/briefs`)* | Briefs & Requests hub with search, filters, and open-question status |
| `/request/new` | Guided Task Giver composer with automatic `Details` fallback & pre-send check |
| `/workspace/[id]` *(aliases `/workspace/doer/[id]`, `/workspace/giver/[id]`)* | Split-screen editor, source quote highlights, reply updates, proposals & Match Talent |
| `/shared` | Receiver view for `?code=` and `#data=` hybrid share links |
| `/explore` | Talent marketplace discovery |
| `/search` | Filterable & sortable talent search |
| `/service/[id]` | Service detail, gallery, FAQs, reviews, and tier selector |
| `/checkout/[id]` | 3-step checkout with saved brief attachment |
| `/orders` | Proposals, active orders, milestones, deliveries & approvals |
| `/messages` | 3-pane inbox with brief/file attachments & custom offers |
| `/settings` | Profile, role, appearance (`Light` / `Dark` / `System`), AI Engine & reset |

## API Routes (23 Endpoints)

| Endpoint | Methods | Auth | Notes |
| --- | --- | --- | --- |
| `/api/analyze` | `GET`, `POST` | Public | Rate limited (12 req/min); Gemini 2.5 Flash or offline analyzer |
| `/api/update-reply` | `POST` | Public | Rate limited (12 req/min); matches client reply to open fields |
| `/api/suggest-talent` | `POST` | Public | Rate limited (12 req/min); AI or deterministic talent matcher |
| `/api/auth/signup` | `POST` | Public | Creates account with salted `scrypt` hash & `HttpOnly` cookie |
| `/api/auth/signin` | `POST` | Public | Verifies credentials (with `USER_NOT_FOUND` vs `WRONG_PASSWORD`) |
| `/api/auth/guest` | `POST` | Public | Issues signed guest session token (`Doer` or `Giver`) |
| `/api/auth/signout` | `POST` | Public | Clears `HttpOnly` session cookie |
| `/api/auth/me` | `GET` | Session | Returns current verified session or `{ session: null }` |
| `/api/briefs`, `/api/briefs/[id]` | `GET`, `POST`, `PUT`, `DELETE` | Session + ACL | Brief CRUD with quote/meaning checks & ownership enforcement |
| `/api/orders`, `/api/orders/[id]` | `GET`, `POST`, `PATCH` | Session + ACL | Proposals, milestones, deliveries, approvals & revisions |
| `/api/threads`, `/api/threads/[id]/messages` | `GET`, `POST`, `PATCH` | Session + ACL | Direct messaging & read state scoped to participants |
| `/api/threads/[id]/accept-offer` | `POST` | Session + ACL | Accept/decline custom offers inside a thread |
| `/api/threads/[id]/reply` | `POST` | Session + ACL | Specialist-only AI reply (disabled for human direct chats) |
| `/api/sync` | `GET`, `POST` | Session | Revision-gated sync & safe client hydration |
| `/api/share` | `POST` | Session | Creates short share code in `br_shares` (`401` if unauthenticated) |
| `/api/share/[code]` | `GET` | Public | Fetches shared brief payload with quote re-verification |
| `/api/upload` | `POST` | Session | Uploads delivery file (≤ 4 MB) to Supabase Storage |
| `/api/services`, `/api/services/[id]` | `GET` | Public | Marketplace catalog & service details |
| `/api/reset` | `POST` | Session | Resets only the calling user's own records |

---

## Template, AI & Third-Party Disclosures

- **UI Template:** The dark-space visual theme, landing page layout, glass navbar, sign-in styling, and WebGL planet backdrop (`app/globals.css`, `app/page.tsx`, `components/nav/GlassNavbar.tsx`, `app/signin/SignInClient.tsx`, `components/landing/PlanetBackdrop.tsx`, `lib/planetScene.ts`) were adapted from the **Ascend UI** template and customized for BriefReady. Earlier layout iterations referenced **Apple Human Interface Guidelines (2026)**, **Google Stitch**, and **Google AI Studio**.
- **3D & Typography:** Uses **Three.js (`0.143.0`)** and **Inter** via Google Fonts (`next/font/google`).
- **AI Usage:** AI coding assistants were used during development. Runtime AI uses **Google Gemini (`gemini-2.5-flash` via `@google/genai`, server-side only)** with deterministic verification and offline fallbacks.
- **Database & Storage:** Persistent state and delivery uploads are powered by **Supabase Postgres** (`pg`) and **Supabase Storage**, hosted on **Vercel**.

For the complete file-level attribution, library versions, data policies, and safeguards, see **[DISCLOSURES.md](./DISCLOSURES.md)**.

# Disclosures — BriefReady

This document transparently discloses templates, third-party libraries, external APIs, persistence/auth services, visual assets, and AI tools used in **BriefReady**.

## Templates & Visual Design
- **Ascend UI Template** — The dark-space visual theme (`app/globals.css`), landing page layout (`app/page.tsx`), glass navigation bar and sign-in styling (`components/nav/GlassNavbar.tsx`, `app/signin/SignInClient.tsx`), and interactive WebGL planet backdrop (`components/landing/PlanetBackdrop.tsx`, `lib/planetScene.ts`) were adapted from the **Ascend UI** template and customized for BriefReady.
- **UI Prototyping & Design References** — Earlier layout and interaction iterations were informed by the **Apple Human Interface Guidelines (2026)** and UI prototypes explored using **Google Stitch** and **Google AI Studio**.
- **Typography & Bundled Artwork** — Uses **Inter** from Google Fonts (`next/font/google`) and bundled local SVG service illustrations and specialist avatars (`public/images/`, `lib/assets.ts`).

## AI Usage Disclosure
- **AI-Assisted Development** — AI coding assistants were used during architecture planning, implementation, debugging, testing, and documentation review.
- **Runtime AI (`@google/genai` / `gemini-2.5-flash`)** — Called strictly server-side from Next.js Route Handlers (`/api/analyze`, `/api/update-reply`, `/api/suggest-talent`, and specialist-only replies in `/api/threads/[id]/reply`) when a `GEMINI_API_KEY` environment variable or user-supplied `x-gemini-key` header is present.
  - Rate limited per IP/user (`lib/rateLimit.ts`, 12 requests/min) to prevent quota abuse.
  - Data Policy: https://ai.google.dev/gemini-api/terms

## Libraries & Frameworks
- **Next.js** (`16.5.3`, App Router, Turbopack) — Full-stack web framework and API Route Handlers.
- **React** (`19.3.1`) / **React DOM** (`19.3.1`) — UI rendering.
- **TypeScript** (`^5`) — Static typing.
- **Tailwind CSS** (`4.3.3`) / **`@tailwindcss/turbopack`** — Utility styling and design tokens.
- **Three.js** (`three` `0.143.0`, `@types/three` `0.143.0`) — Lazy-loaded WebGL planet backdrop on the landing page (skipped when reduced motion is preferred or WebGL is unavailable).
- **`pg`** / **`@types/pg`** — PostgreSQL driver connecting BriefReady to Supabase Postgres.
- **Lucide React** (`^1.96.0`) — Outline icons paired with explicit text status labels.
- **Zod** (`^4.6.7`) — Request payload and structured AI output schema validation.
- **Google GenAI SDK (`@google/genai`)** (`^3.12.0`) — Structured calls to `gemini-2.5-flash`.

## Persistence, Storage & Authentication
- **Supabase Postgres (`lib/pgStore.ts`, `lib/serverDb.ts`)** — Primary persistent database for users, briefs, orders, conversation threads, and short share codes (`br_meta`, `br_users`, `br_briefs`, `br_orders`, `br_threads`, `br_shares`) with automatic table creation and transactional diff-based commits. Falls back to a local JSON file (`~/.briefready-data/db-v3.json`) when no Postgres URL is configured for offline development.
- **Supabase Storage (`app/api/upload/route.ts`)** — Optional persistent file storage for delivery attachments up to 4 MB (bucket: `briefready-attachments`), storing only URL and metadata in the database. Falls back to metadata-only when storage env vars are unset locally.
- **Authentication & Privacy (`lib/auth.ts`)** — Per-user salted `scrypt` password hashing, HMAC-SHA256 signed `HttpOnly` session cookies (derived from `BRIEFREADY_AUTH_SECRET` or Supabase/Postgres env vars in production), per-user access controls (`401`/`403`) on briefs, orders, and direct messages, and authenticated share-link creation (`POST /api/share`; viewing `GET /api/share/[code]` remains public).
- **Browser Storage (`lib/storage.ts`, `components/AppProvider.tsx`)** — Per-user cache, bookmarks, theme, and optional local `GEMINI_API_KEY` override.

## AI Safeguards
1. **Deterministic Quote Verification (`lib/quoteVerifier.ts`)** — Every extracted quote must exist verbatim inside the source message or reply; unverified quotes are stripped and downgraded to `Needs Review`.
2. **Deterministic Meaning Check (`lib/meaningCheck.ts`)** — Detects English/Hinglish negations (ignoring benign current-state phrases like `"no website yet"` or `"without calling"`), hedges, and scope contradictions with case-insensitive keyword deduplication.
3. **Structured Section & Bullet Extraction (`lib/mockAnalyzer.ts`)** — Parses multi-line headings (`Goals:`, `Target Audience:`, `Scope of Work & Deliverables:`, `What We Will Provide:`, `Decision-maker:`, etc.) and falls back cleanly from `Details` when optional fields are blank.
4. **Offline Fallbacks (`lib/mockAnalyzer.ts`, `lib/talentMatcher.ts`)** — Deterministic extraction and talent scoring work without an API key or when rate-limited.

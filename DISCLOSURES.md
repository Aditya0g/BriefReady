# Disclosures — BriefReady

This document discloses third-party libraries, external APIs, local storage, and AI-assisted safeguards used in **BriefReady**.

## Libraries & Frameworks
- **Next.js** (`16.5.3`, App Router) — Full-stack web framework and API Route Handlers.
- **React** (`19.3.1`) / **React DOM** (`19.3.1`) — UI rendering.
- **TypeScript** (`^5`) — Static typing.
- **Tailwind CSS** (`4.3.3`) / **`@tailwindcss/turbopack`** — Utility styling and Apple HIG design tokens.
- **Lucide React** (`^1.96.0`) — Outline icons paired with text status labels.
- **Zod** (`^4.6.7`) — Request and structured AI output schema validation.
- **Google GenAI SDK (`@google/genai`)** (`^3.12.0`) — Structured calls to `gemini-2.5-flash`.

## External APIs
- **Google Gemini API (`gemini-2.5-flash`)** — Called only by server Route Handlers (`/api/analyze`, `/api/update-reply`, `/api/suggest-talent`) when `GEMINI_API_KEY` is supplied via `.env.local` or the user's `x-gemini-key` header.
  - Data Policy: https://ai.google.dev/gemini-api/terms
- **Bundled Editorial Artwork (`public/images/`, `lib/assets.ts`)** — Local SVG service illustrations and specialist avatar badges shipped directly with the app (zero broken external image dependencies).

## Persistence & Auth
- **Local Server Store (`lib/serverDb.ts`)** — Atomic JSON file database persisted to `.data/db.json` (gitignored) for briefs, short share codes, services, orders, and conversation threads. Reset anytime via **Settings → Reset All Data** (`POST /api/reset`).
- **Browser Storage (`lib/storage.ts`)** — Offline fallback and local demo authentication (WebCrypto SHA-256) plus bookmarks and theme/API key preferences. Not intended as production multi-user authentication.

## AI Safeguards
1. **Deterministic Quote Verification (`lib/quoteVerifier.ts`)** — Every extracted quote must exist verbatim inside the source message or reply; unverified quotes are stripped and downgraded to `Needs Review`.
2. **Deterministic Meaning Check (`lib/meaningCheck.ts`)** — Detects English/Hinglish negations, hedges, and scope contradictions.
3. **Offline Fallbacks (`lib/mockAnalyzer.ts`, `lib/talentMatcher.ts`)** — Deterministic extraction and talent scoring work without an API key or when rate-limited.

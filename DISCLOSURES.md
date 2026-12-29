# Disclosures — BriefReady

This document discloses all third-party libraries, external APIs, and AI-assisted components used in **BriefReady**.

## Libraries & Frameworks
- **Next.js** (`16.5.3`, App Router) — Web framework and stateless API routes.
- **React** (`19.3.1`) / **React DOM** (`19.3.1`) — UI rendering.
- **TypeScript** (`^5`) — Static typing.
- **Tailwind CSS** (`4.3.3`) / **`@tailwindcss/turbopack`** — Utility styling and Apple HIG design tokens.
- **Lucide React** (`^1.96.0`) — Crisp SF-style outline icons paired with explicit status labels.
- **Zod** (`^4.6.7`) — Request and structured AI output schema validation.
- **Google GenAI SDK (`@google/genai`)** (`^3.12.0`) — Structured calls to `gemini-2.5-flash`.

## External APIs
- **Google Gemini API (`gemini-2.5-flash`)** — Called solely by stateless server Route Handlers (`/api/analyze` and `/api/update-reply`) when `GEMINI_API_KEY` is supplied via `.env.local` or the user's `x-gemini-key` header.
  - Data Policy: https://ai.google.dev/gemini-api/terms
  - No client text is persisted or logged by the BriefReady backend.

## AI-Assisted Components & Safeguards
- **Two-Stage Verification Layer:**
  1. `lib/quoteVerifier.ts` — Deterministic exact substring verification. Any quote that does not exist verbatim in the source message is stripped and downgraded to `Needs Review`.
  2. `lib/meaningCheck.ts` — Deterministic negation, hedging (English + Hinglish), and scope-conflict detection. Optional second Gemini skepticism audit pass when a key is present (can only downgrade or add conflict warnings).
- **Offline Demo Analyzer (`lib/mockAnalyzer.ts`)** — Deterministic regex/keyword extractor used automatically when no `GEMINI_API_KEY` is configured or when the API is unavailable/rate-limited.
- **Local Demo Authentication (`lib/storage.ts`)** — Uses browser `localStorage` with WebCrypto SHA-256 hashing so the app works completely offline without an external database. Not intended for production multi-user security.

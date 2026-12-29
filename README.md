# BriefReady

Turn vague client messages into grounded, editable project briefs — without guessing or hallucinating details.

Built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS v4**, and **`@google/genai` (`gemini-2.5-flash`)**, adhering strictly to the **Apple Human Interface Guidelines (2026)**.

## Features
- **Strict Grounding & Two-Stage Verification:** Every extracted detail must carry an exact verbatim quote verified via deterministic substring matching (`lib/quoteVerifier.ts`). Negations, hedges (English & Hinglish), and scope contradictions are flagged in `lib/meaningCheck.ts`.
- **Honest Progress Reporting:** Displays exact counts like `"5 blocking questions open"` — never fake readiness percentages.
- **Multi-Page App:**
  - `/` — Minimal Apple-style landing page with interactive preview.
  - `/signin` — Local demo auth (Sign In, Create Account, Continue as Guest).
  - `/dashboard` — Searchable/filterable briefs hub pre-loaded with 3 sample briefs (vague website, conflicting bakery scope, Hinglish food delivery app).
  - `/workspace/[id]` — Split-screen editor with click-to-highlight verbatim quotes, inline editing, Reject/Reset controls, Reply Update drawer, conflict warnings, privacy banner, and WhatsApp / Email / Markdown exports.
  - `/settings` — Appearance (Light / Dark / System), optional browser-only `GEMINI_API_KEY` override, and Delete All Local Data.
- **Offline Demo Fallback:** Works out of the box even without a `GEMINI_API_KEY`.

## Getting Started

```bash
npm install
cp .env.example .env.local # optional: add GEMINI_API_KEY
npm run dev
```

Open `http://localhost:3000` in your browser.

## Scripts
- `npm run dev` — Start development server
- `npm run build` — Production build & type check
- `npm run lint` — ESLint check

See [DISCLOSURES.md](./DISCLOSURES.md) for library, API, and AI safeguard details.

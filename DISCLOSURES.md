# Disclosures — BriefReady

This document provides complete, transparent disclosure of all templates, visual assets, AI tools, open-source libraries, cloud services, and security/verification safeguards used in **BriefReady** (in compliance with Rules 6 and 7).

---

## 1. Templates & Visual Design Attribution

| Source | Scope / Files | How It Was Used |
| --- | --- | --- |
| **Ascend UI Template** | `app/globals.css`, `app/page.tsx`, `components/nav/GlassNavbar.tsx`, `app/signin/SignInClient.tsx`, `components/landing/PlanetBackdrop.tsx`, `lib/planetScene.ts` | Adapted dark-space theme, landing page layout, glass navigation bar, sign-in styling, and lazy-loaded Three.js WebGL planet backdrop; customized copy, branding, auth wiring, and routes for BriefReady. |
| **Apple Human Interface Guidelines (2026)** | Earlier workspace & component layout patterns | Design reference for clarity, hierarchy, status icons paired with text labels, and keyboard focus accessibility. |
| **Google Stitch & Google AI Studio** | Early UI prototyping only | Used to explore layout concepts prior to implementing the production Next.js codebase. |
| **Google Fonts (`Inter`)** | `app/layout.tsx` | Loaded via `next/font/google`. |
| **Bundled Editorial SVG Artwork** | `public/images/`, `lib/assets.ts` | Local SVG service illustrations and specialist avatar badges bundled directly with the repo (no external hotlinked images). |

---

## 2. AI Tools & Runtime AI Disclosure

### AI-Assisted Development
AI coding assistants were used during architecture planning, TypeScript/React implementation, Supabase backend migration, debugging, automated test authoring, and documentation drafting. All code was reviewed, built, and verified in this repository.

### Runtime AI (`gemini-2.5-flash`)
- **SDK:** `@google/genai` (`^3.12.0`).
- **Execution:** Strictly **server-side** inside Next.js Route Handlers:
  - `POST /api/analyze` — Extracts grounded brief fields and conflicts from client messages.
  - `POST /api/update-reply` — Matches client replies against open brief fields.
  - `POST /api/suggest-talent` — Ranks marketplace specialists against a brief.
  - `POST /api/threads/[id]/reply` — Specialist-only demo replies (never runs on human-to-human direct chats).
- **API Key Handling:** Reads `GEMINI_API_KEY` from server environment variables or an optional user-provided `x-gemini-key` header (stored only in that user's browser `localStorage`). Server keys are never sent to the client or committed to Git.
- **Rate Limiting:** Protected by a sliding-window limiter (`lib/rateLimit.ts`, 12 requests/min per IP/user) returning `429 Too Many Requests` with `Retry-After`.
- **User Disclosure:** The workspace displays a privacy notice reminding users that pasted text is sent to the AI provider when live AI is enabled, with a link to provider terms and a clear/wipe control.
- **Provider Terms / Data Policy:** https://ai.google.dev/gemini-api/terms
- **Zero-Key Fallback:** When no API key is configured or the API is rate-limited, BriefReady falls back cleanly to deterministic local analyzers (`lib/mockAnalyzer.ts`, `lib/talentMatcher.ts`).

---

## 3. Cloud Services, Database & Storage (Supabase & Vercel)

| Service | Files / Tables | Purpose & Notes |
| --- | --- | --- |
| **Supabase Postgres** | `lib/pgStore.ts`, `lib/serverDb.ts` — tables `br_meta`, `br_users`, `br_briefs`, `br_orders`, `br_threads`, `br_shares` | Primary persistent database via `pg`. Auto-creates tables on first request, seeds demo briefs once, uses indexed lookups for `revision`/users/shares, and commits mutations in SQL transactions (`BEGIN`/`COMMIT`) with diff-based upserts/deletes and atomic revision bumps. Supports Supavisor pooler SSL and both `POSTGRES_URL` and `STORAGE_POSTGRES_URL` env vars. |
| **Supabase Storage** | `app/api/upload/route.ts`, `components/workspace/SubmitDeliverySheet.tsx` — bucket `briefready-attachments` | Optional persistent object storage for delivery file attachments up to 4 MB. Auto-creates bucket if missing and saves only file URL + metadata in Postgres (eliminating base64 bloat in JSON and `localStorage`). Falls back to metadata-only if storage env vars are unset. |
| **Vercel Serverless Hosting** | `next.config.ts` (`serverExternalPackages: ["pg"]`), `app/api/*` | Hosts the Next.js App Router frontend and stateless API routes. Environment variables are managed strictly in Vercel Settings (never committed). |
| **Local Offline Fallback** | `~/.briefready-data/db-v3.json` | Used automatically by `lib/serverDb.ts` only when no Postgres connection URL is configured during local offline development. |
| **Browser `localStorage`** | `components/AppProvider.tsx`, `lib/storage.ts` | Per-user UI cache, bookmarks, theme preference, optional client `GEMINI_API_KEY` override, and signed session backup. |

---

## 4. Open-Source Libraries & Versions

Matches `package.json` exactly:

### Runtime Dependencies
| Package | Version | Role |
| --- | --- | --- |
| `next` | `16.5.3` | Full-stack App Router framework, Turbopack, and API Route Handlers |
| `react` / `react-dom` | `19.3.1` | UI rendering |
| `pg` | `^8.23.1` | PostgreSQL driver connecting to Supabase Postgres |
| `@google/genai` | `^3.12.0` | Official Google GenAI SDK (`gemini-2.5-flash`) |
| `three` | `0.143.0` | Lazy-loaded WebGL planet backdrop on `/` (disabled for reduced motion / no WebGL) |
| `zod` | `^4.6.7` | Strict runtime schema validation for API requests and AI JSON output |
| `lucide-react` | `^1.96.0` | Outline icons paired with explicit text status labels |

### Development Dependencies
| Package | Version | Role |
| --- | --- | --- |
| `typescript` | `^5` | Static type checking |
| `tailwindcss` / `@tailwindcss/turbopack` | `4.3.3` | Utility styling and design tokens |
| `eslint` / `eslint-config-next` | `^10` / `16.5.3` | Linting and Next.js rule checks |
| `@types/node`, `@types/pg`, `@types/react`, `@types/react-dom`, `@types/three` | `^20` / `^8.23.1` / `^19` / `0.143.0` | TypeScript type definitions |

---

## 5. Security, Privacy & AI Safeguards

### Security & Privacy Controls
- **No Committed Secrets:** `.env.local`, local DB files, and credentials are gitignored and absent from git history.
- **Password Storage:** Random per-user salt + `scrypt` hashing (`crypto.scryptSync` + `crypto.timingSafeEqual`) in `lib/auth.ts`.
- **Session Signing:** HMAC-SHA256 `HttpOnly`, `SameSite=Lax` session cookies derived from `BRIEFREADY_AUTH_SECRET` (or Supabase/Postgres secret env vars on Vercel). Production warns if no secret env var is set.
- **Access Control:** Every private API route enforces authentication (`401`) and per-user ownership/participation checks (`403`). Parameterized SQL (`$1`, `$2`, …) prevents SQL injection.
- **Public-Read / Auth-Write Share Links:** Creating short share links (`POST /api/share`) requires a signed-in session (`401` otherwise), while viewing an existing link (`GET /api/share/[code]`) stays public.
- **Hybrid Share Links:** Short links include a compressed `#data=` fallback so links remain resilient across serverless instances without exposing API keys or account credentials.
- **AI Rate Limiting:** 12 requests/min per IP/user (`lib/rateLimit.ts`) on `/api/analyze`, `/api/update-reply`, and `/api/suggest-talent`.
- **Upload Limits:** `/api/upload` requires authentication and enforces a 4 MB ceiling (`413` if exceeded).

### Grounded-Brief AI Safeguards
1. **Deterministic Quote Verification (`lib/quoteVerifier.ts`):** Every non-missing quote must match an exact verbatim substring inside the source message or client reply; any unverified quote is stripped and downgraded to `Needs Review`.
2. **Deterministic Meaning Check (`lib/meaningCheck.ts`):** Detects English and Hinglish negations (ignoring benign current-state phrases like `"no website yet"`, `"no booking flow yet"`, `"we don't have a website yet"`, or `"without <verb>ing"`), hedges (`maybe`, `might`, `shayad`), and scope contradictions with case-insensitive keyword deduplication.
3. **Structured Section & Bullet Extraction (`lib/mockAnalyzer.ts`):** Extracts multi-line headings and bullet lists (`Goals:`, `Target Audience:`, `Scope of Work & Deliverables:`, `What We Will Provide:`, `Assets:`, `Provided by Client:`, `Decision-maker:`, etc.) with exact character-offset verbatim quotes, preserving `unclear`/`needs_review` for `ASAP`/`TBD`/undecided values.
4. **Honest Progress Counts:** Shows exact blocking open-question counts (never fake completion percentages) and marks unstated details strictly as `"To be confirmed"`.

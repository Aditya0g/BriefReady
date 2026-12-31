# BriefReady

Turn vague client messages into grounded, editable project briefs — and take aligned briefs straight to vetted specialists, orders, and threaded messaging.

Built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS v4**, **Supabase Postgres + Storage**, **Three.js**, and **`@google/genai` (`gemini-2.5-flash`)**, using a visual theme adapted from the **Ascend UI** template.

## Features
- **Grounded Brief Engine:** Two-stage quote verification (`lib/quoteVerifier.ts` exact substring matching + `lib/meaningCheck.ts` English/Hinglish negation, hedge, and conflict checks with case-insensitive keyword deduplication) plus multi-line structured section parsing (`lib/mockAnalyzer.ts`).
- **Two-Role Handoff (`giver` | `doer`):** Guided request composer (`/request/new`) with automatic fallback from `Details`, split-screen Doer workspace, guided Giver Q&A form, and shareable links supporting both **short server codes** (`/shared?code=br_...`) and **zero-server `#data=` fallback links**.
- **Vetted Talent Marketplace:** Browse (`/explore`), filter & sort (`/search`), inspect packages & reviews (`/service/[id]`), and hire with an auto-filled BriefReady brief (`/checkout/[id]`).
- **Talent Matcher:** AI-assisted (`gemini-2.5-flash`) or deterministic (`lib/talentMatcher.ts`) specialist recommendations directly from any brief via the **Match Talent** drawer.
- **Orders & Unified Inbox:** Manage proposals, active, in-review, completed, and draft orders (`/orders`) with **Approve** and **Request Revision** actions wired straight into the 3-pane inbox (`/messages`) featuring brief attachments and interactive custom offers.
- **Spotlight Search (`⌘K`):** Global glass command palette searching Briefs, Talent, Orders, Messages, and quick actions.
- **Full-Stack Backend:** Persistent **Supabase Postgres** database (`lib/pgStore.ts` + `lib/serverDb.ts`, auto-migrating on first request with local JSON fallback for offline dev), **Supabase Storage** delivery uploads (`app/api/upload/route.ts`), salted `scrypt` + HMAC-SHA256 `HttpOnly` auth (`lib/auth.ts`), authenticated share-link creation (`POST /api/share`), and sliding-window rate limiting on Gemini routes (`lib/rateLimit.ts`).

## Pages
- `/` — Landing page (Ascend UI dark-space theme & lazy-loaded Three.js planet backdrop)
- `/signin` — Sign in / Create account / Guest (with `I do tasks` / `I give tasks` role switch)
- `/dashboard` (alias `/briefs`) — Briefs & Requests hub
- `/request/new` — Guided Task Giver composer
- `/workspace/[id]` (aliases `/workspace/doer/[id]`, `/workspace/giver/[id]`) — Core split-screen editor & Match Talent drawer
- `/shared` — Receiver view for `?code=` and `#data=` share links
- `/explore` — Talent marketplace discovery
- `/search` — Filterable & sortable talent search
- `/service/[id]` — Service detail, gallery, FAQs, reviews, package selector
- `/checkout/[id]` — 3-step checkout with saved brief import & escrow fee summary
- `/orders` — Orders dashboard & delivery approval
- `/messages` — 3-pane inbox with file/brief attachments & custom offers
- `/settings` — Profile, role, appearance (Light/Dark/System), AI Engine, Reset All Data

## API Routes
- `GET/POST /api/analyze` — Extract brief via Gemini 2.5 Flash or offline fallback (rate limited: 12 req/min)
- `POST /api/update-reply` — Match client reply to open fields with verbatim proof (rate limited: 12 req/min)
- `POST /api/suggest-talent` — Match specialists to brief (rate limited: 12 req/min)
- `POST /api/auth/{signup,signin,guest,signout}`, `GET /api/auth/me`
- `GET/POST /api/briefs`, `GET/PUT/DELETE /api/briefs/[id]`
- `POST /api/share` (authenticated), `GET /api/share/[code]` (public)
- `GET /api/services`, `GET /api/services/[id]`
- `GET/POST /api/orders`, `PATCH /api/orders/[id]`
- `GET/POST /api/threads`, `POST/PATCH /api/threads/[id]/messages`, `POST /api/threads/[id]/accept-offer`, `POST /api/threads/[id]/reply`
- `GET/POST /api/sync`, `POST /api/upload`, `POST /api/reset`

## Getting Started

```bash
npm install
cp .env.example .env.local # optional: add POSTGRES_URL, SUPABASE_*, BRIEFREADY_AUTH_SECRET, GEMINI_API_KEY
npm run dev
```

Open `http://localhost:3000`.

## Scripts
- `npm run dev` — Start development server
- `npm run build` — Production build & type check
- `npm run lint` — ESLint check

## Template & Third-Party Disclosures
- **Template:** The dark-space visual theme, landing page layout, glass navbar, sign-in styling, and WebGL planet backdrop (`app/globals.css`, `app/page.tsx`, `components/nav/GlassNavbar.tsx`, `app/signin/SignInClient.tsx`, `components/landing/PlanetBackdrop.tsx`, `lib/planetScene.ts`) were adapted from the **Ascend UI** template and customized for BriefReady. Earlier layout iterations were informed by Apple Human Interface Guidelines (2026), Google Stitch, and Google AI Studio.
- **3D & Fonts:** Three.js (`0.143.0`) and **Inter** via Google Fonts (`next/font/google`).
- **AI & Services:** AI coding assistants were used during development. Runtime AI uses Google Gemini (`gemini-2.5-flash` via `@google/genai`, server-side only). Persistence and file uploads use Supabase Postgres (`pg`) and Supabase Storage.

See [DISCLOSURES.md](./DISCLOSURES.md) for the complete list of templates, libraries, APIs, services, and AI safeguards.

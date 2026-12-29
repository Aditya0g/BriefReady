# BriefReady

Turn vague client messages into grounded, editable project briefs — and take aligned briefs straight to vetted specialists, orders, and threaded messaging.

Built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS v4**, and **`@google/genai` (`gemini-2.5-flash`)**, adhering to the **Apple Human Interface Guidelines (2026)**.

## Features
- **Grounded Brief Engine:** Two-stage quote verification (`lib/quoteVerifier.ts` exact substring matching + `lib/meaningCheck.ts` English/Hinglish negation, hedge, and conflict checks).
- **Two-Role Handoff (`giver` | `doer`):** Guided request composer (`/request/new`), split-screen Doer workspace, guided Giver Q&A form, and shareable links supporting both **short server codes** (`/shared?code=br_...`) and **zero-server `#data=` links**.
- **Vetted Talent Marketplace:** Browse (`/explore`), filter & sort (`/search`), inspect packages & reviews (`/service/[id]`), and hire with an auto-filled BriefReady brief (`/checkout/[id]`).
- **Talent Matcher:** AI-assisted (`gemini-2.5-flash`) or deterministic (`lib/talentMatcher.ts`) specialist recommendations directly from any brief via the **Match Talent** drawer.
- **Orders & Unified Inbox:** Manage active, in-review, completed, and draft orders (`/orders`) with **Approve** and **Request Revision** actions wired straight into the 3-pane inbox (`/messages`) featuring brief attachments and interactive custom offers.
- **Spotlight Search (`⌘K`):** Global glass command palette searching Briefs, Talent, Orders, Messages, and quick actions.
- **Full-Stack Backend:** File-backed atomic JSON store (`lib/serverDb.ts`, `.data/db.json`, auto-seeded) with complete REST API routes under `app/api/`.

## Pages
- `/` — Landing page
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
- `GET/POST /api/analyze` — Extract brief via Gemini 2.5 Flash or offline fallback
- `POST /api/update-reply` — Match client reply to open fields with verbatim proof
- `GET/POST /api/briefs`, `GET/PUT/DELETE /api/briefs/[id]`
- `POST /api/share`, `GET /api/share/[code]`
- `GET /api/services`, `GET /api/services/[id]`
- `POST /api/suggest-talent`
- `GET/POST /api/orders`, `PATCH /api/orders/[id]`
- `GET/POST /api/threads`, `POST/PATCH /api/threads/[id]/messages`, `POST /api/threads/[id]/accept-offer`
- `POST /api/reset`

## Getting Started

```bash
npm install
cp .env.example .env.local # optional: add GEMINI_API_KEY
npm run dev
```

Open `http://localhost:3000`.

## Scripts
- `npm run dev` — Start development server
- `npm run build` — Production build & type check
- `npm run lint` — ESLint check

See [DISCLOSURES.md](./DISCLOSURES.md) for library, API, and safeguard details.

<div align="center">

# 🤖 BanglaAI

### One workspace for chat, images, research, data, and code — powered by multiple AI models

[![Next.js](https://img.shields.io/badge/Next.js-App_Router-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Drizzle](https://img.shields.io/badge/Drizzle_ORM-C5F74F?style=for-the-badge&logo=drizzle&logoColor=black)](https://orm.drizzle.team/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

**Gemini · Groq · APIVALE · Mistral · Pollinations · Tavily**

[Features](#-features) · [Tech Stack](#-tech-stack) · [Quick Start](#-quick-start) · [API](#-api-overview) · [Deploy](#-deployment) · [Security](#-security)

</div>

---

## 📖 About

**BanglaAI**, built by **BanglaAI Tech**, is a responsive multi-model AI assistant workspace for everyday chat, image generation, grounded web research, dataset exploration, and coding help.

The whole product — web app and REST/SSE API — runs on the **Next.js App Router**. Data lives in **PostgreSQL** via **Drizzle ORM**, and all AI providers are reached through **server-side adapters**, so API keys never touch the browser.

> **💡 Architecture note**
> The backend is implemented as modular Next.js Route Handlers (Node.js), not as a separate Python/FastAPI service. This means one web service to deploy, provider credentials that stay server-only, and no duplicated database/auth logic. Python is **not** required.

---

## ✨ Features

| | Feature | What you get |
|---|---|---|
| 💬 | **Multi-model Chat** | Gemini, Groq, APIVALE, or Mistral with streaming (SSE), model allow-lists, clear provider errors, and Stop / Regenerate controls |
| 🎨 | **Image Generation** | Dedicated workspace routed only through Pollinations — aspect ratios, prompt enhancement, previews, downloads, regenerate, copy prompt |
| 🔎 | **Deep Research & Recent Data** | Real Tavily Search results, query expansion, source-grounded reports with clickable citations and publication dates |
| 📊 | **Analytics Data** | Upload CSV / XLSX / XLS (5 MB), get type inference, missing/duplicate counts, numeric summaries, a preview, Recharts charts, and AI-powered questions |
| 👨‍💻 | **Coding Assistant** | Monaco editor for Python / HTML / CSS / JavaScript — generate, fix, explain — plus a sandboxed iframe preview for web code |
| 🔐 | **Authentication** | Argon2 password hashing, short-lived signed JWTs, rotating refresh tokens in HTTP-only cookies |
| 🗂️ | **Saved Conversations** | Per-owner isolation, auto titles, search, rename, delete, and guest-chat adoption on sign-in |
| 🧠 | **Conversation Context** | Latest 18 messages plus a best-effort rolling summary for long threads |
| 🎟️ | **Guest Access** | 5 AI prompts per persistent guest cookie, enforced atomically in PostgreSQL |
| 🌗 | **Polished UX** | Dark/light themes, mobile drawer, reduced-motion support, model availability indicators, accessible loading/error states |

### 📌 Good to know

- A provider key is required for AI generation. BanglaAI **never fabricates** answers when a key is missing — unavailable providers are simply shown as unavailable.
- **Deep Research** and **Recent Data** stay disabled until `TAVILY_API_KEY` is set.
- The guest quota is shared across chat, research, coding, and natural-language dataset questions, and **does not reset** on refresh or when opening a new chat.
- Recent images live in the current page session only and are not stored in the database. Uploaded analytics files are processed per request and are not retained.
- Saved chats are not unlimited personal memory — long threads use a bounded context plus a rolling summary.

---

## 🧰 Tech Stack

| Layer | Technologies |
|---|---|
| **Framework** | Next.js (App Router), React, TypeScript |
| **Styling & UI** | Tailwind CSS, custom responsive CSS, Framer Motion, Lucide React |
| **Database** | PostgreSQL, `pg`, Drizzle ORM, Drizzle Kit |
| **Auth** | Argon2, `jose` (JWT), HTTP-only cookies |
| **AI providers** | Gemini REST streaming, Groq, APIVALE, Mistral (OpenAI-compatible Chat Completions) |
| **Images** | Pollinations image API |
| **Search** | Tavily Search API |
| **Frontend tooling** | Monaco Editor, Recharts, React Markdown, GFM, syntax highlighting |

---

## 🗂️ Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── analytics/route.ts        # CSV/XLSX profiling and Q&A
│   │   ├── auth/                     # register, login, me, refresh, logout
│   │   ├── chat/stream/route.ts      # SSE chat, quota, persistence, memory
│   │   ├── coding/route.ts           # provider-backed coding tasks
│   │   ├── conversations/            # list, load, rename, delete
│   │   ├── health/route.ts           # deployment health check
│   │   ├── image/generate/route.ts   # Pollinations-only image generation
│   │   ├── models/route.ts           # key-safe provider availability
│   │   └── research/route.ts         # Tavily grounded research / recent data
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── assistant-app.tsx
│   ├── auth-modal.tsx
│   ├── sidebar.tsx
│   ├── pilot-markdown.tsx
│   ├── analytics-workspace.tsx
│   ├── coding-workspace.tsx
│   └── image-generation-workspace.tsx
├── db/
│   ├── index.ts
│   └── schema.ts
└── lib/
    ├── ai/providers.ts               # chat provider adapters + SSE parsing
    ├── ai/image-generation.ts        # isolated Pollinations service
    ├── auth.ts                       # sessions, JWTs, cookies, guest ownership
    ├── guest-limit.ts                # atomic 5-prompt quota reservation
    ├── http.ts
    └── rate-limit.ts                 # PostgreSQL fixed-window limiter
```

---

## 🚀 Quick Start

### Prerequisites

- **Node.js 20.9+** (Node 22 LTS recommended) and **npm**
- **PostgreSQL 15+** — local, or managed (Neon, Supabase, Railway, etc.)
- At least **one AI provider key** to generate responses
- A **Tavily API key** for Deep Research and Recent Data *(optional)*
- A **Pollinations API key** for Image Generation *(optional)*

### 1. Clone and install

```bash
git clone https://github.com/prethul/BanglaAI-tech.git
cd BanglaAI-tech
npm install
```

### 2. Create the database

```bash
createdb pilotx_ai
```

Or from `psql` / pgAdmin:

```sql
CREATE DATABASE pilotx_ai;
```

### 3. Configure environment variables

```bash
# macOS / Linux
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

Edit `.env`:

```env
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/pilotx_ai
JWT_SECRET_KEY=<long random value>

# Add any providers you have
GEMINI_API_KEY=
GROQ_API_KEY=
APIVALE_API_KEY=
MISTRAL_API_KEY=
POLLINATIONS_API_KEY=
TAVILY_API_KEY=
```

Generate a strong signing key:

```bash
openssl rand -base64 48
```

> ⚠️ **Never** commit `.env` and never put secrets in `NEXT_PUBLIC_*` variables.

### 4. Run database migrations

```bash
npx drizzle-kit generate
npx drizzle-kit migrate
```

For a throwaway local database you can sync the schema directly with `npx drizzle-kit push`. Prefer `generate` + `migrate` for shared environments and production.

### 5. Start the app

```bash
npm run dev
```

Open **http://localhost:3000** — the health check is at **http://localhost:3000/api/health**.

<details>
<summary><b>🪟 Windows quick setup (PowerShell)</b></summary>

```powershell
cd path\to\BanglaAI-tech
npm install
Copy-Item .env.example .env
# Edit .env: DATABASE_URL, JWT_SECRET_KEY, and provider keys
npx drizzle-kit generate
npx drizzle-kit migrate
npm run dev
```

Create the database first with pgAdmin, or `psql -U postgres -c "CREATE DATABASE pilotx_ai;"`.

</details>

---

## ⚙️ Environment Variables

| Variable | Required | Description |
|---|:---:|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `JWT_SECRET_KEY` | ✅ | Long random secret (32+ characters) |
| `GEMINI_API_KEY` / `GROQ_API_KEY` / `APIVALE_API_KEY` / `MISTRAL_API_KEY` | At least one | Chat provider keys (server-only) |
| `POLLINATIONS_API_KEY` | For images | Image Generation key |
| `TAVILY_API_KEY` | For research | Enables Deep Research and Recent Data |
| `GEMINI_MODEL`, `GROQ_MODEL`, `APIVALE_MODEL`, `MISTRAL_MODEL` | Optional | Default model per provider |
| `GEMINI_MODELS`, `GROQ_MODELS`, `APIVALE_MODELS`, `MISTRAL_MODELS` | Optional | Comma-separated model allow-lists (default is included automatically) |
| `MISTRAL_BASE_URL` | Optional | Defaults to `https://api.mistral.ai/v1` |
| `APIVALE_BASE_URL` | Optional | Defaults to `https://apivale.com/v1` |
| `POLLINATIONS_BASE_URL` | Optional | Defaults to `https://gen.pollinations.ai` (restricted to this host) |
| `POLLINATIONS_IMAGE_MODEL` | Optional | Defaults to `black-forest-labs/flux.1-schnell` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Optional | Default `15` |
| `REFRESH_TOKEN_EXPIRE_DAYS` | Optional | Default `7` |
| `GUEST_SESSION_EXPIRE_DAYS` | Optional | Default `30` |
| `NEXT_PUBLIC_APP_URL` | Optional | Public site URL (no secrets) |

Example allow-list: `GROQ_MODELS=llama-3.3-70b-versatile,another-model-id`

Gemini 2.5 Flash and Gemini 3.8 Flash are always available in the Gemini model selector, even when `GEMINI_MODEL` is set to a different default.

---

## 🔌 API Overview

All endpoints are same-origin under `/api` — no separate CORS or API server needed.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/auth/register` | Validate inputs, hash password, create account/session |
| `POST` | `/api/auth/login` | Verify credentials and issue cookies |
| `POST` | `/api/auth/refresh` | Rotate refresh session and renew access token |
| `POST` | `/api/auth/logout` | Revoke refresh session and clear cookies |
| `GET` | `/api/auth/me` | Current profile or persistent guest prompt balance |
| `GET` | `/api/models` | Public provider/model availability (never returns keys) |
| `GET` `POST` | `/api/conversations` | List or create an owned conversation |
| `GET` `PATCH` `DELETE` | `/api/conversations/:id` | Read, rename, or cascade-delete an owned thread |
| `POST` | `/api/chat/stream` | Persisted streaming chat (`text/event-stream`) |
| `POST` | `/api/image/generate` | Pollinations-only image generation (binary response) |
| `POST` | `/api/research` | Tavily-backed deep research or recent-data report |
| `POST` | `/api/analytics` | Multipart CSV/XLSX/XLS profiling and optional AI question |
| `POST` | `/api/coding` | Model-backed generate / fix / explain task |
| `GET` | `/api/health` | Database-backed deployment health check |

---

## ☁️ Deployment

### Recommended: Vercel + managed PostgreSQL

1. Push the project to Git and import it into **Vercel**.
2. Create a PostgreSQL database (Neon, Supabase, …), enable SSL, and copy the **server-side** connection string.
3. Add your environment variables under **Project → Settings → Environment Variables**.
4. Apply migrations to the production database **before** routing traffic to a schema-changing release:
   ```bash
   npx drizzle-kit migrate
   ```
5. Deploy with the standard Next.js build (`npm run build`). If your plan's function timeout is shorter than your model responses, lower `maxDuration` or use a Node host with long-lived SSE support.
6. Verify `https://YOUR_SITE/api/health`, then test registration, a provider-backed chat, and research.

### Other Node hosts (Render, Railway, Fly)

Any Node.js 20+ host that supports long-lived HTTP/SSE responses works. Set the same environment variables, run migrations as a release/pre-deploy command, build with `npm run build`, and start with `npm run start`.

### ✅ Production checklist

- [ ] Unique, long `JWT_SECRET_KEY` (rotating it invalidates existing access tokens)
- [ ] `DATABASE_URL` and all AI/search keys kept server-side
- [ ] HTTPS enabled so cookies use the `Secure` flag
- [ ] Migrations run before each schema-changing deploy
- [ ] Provider usage budgets, rate limits, and spend monitoring configured
- [ ] Automated PostgreSQL backups, monitoring, and a data-retention policy
- [ ] Hosting plan supports the desired streaming duration and XLSX-parsing memory

---

## 🔒 Security

- **Tokens** — refresh tokens are random and opaque, stored only as SHA-256 hashes. Access and refresh cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- **Identity** — user identity always comes from the verified access token, never from a client-supplied username. Conversation routes are scoped to the current user or the browser's hashed guest session.
- **Passwords** — hashed with Argon2.
- **Rate limiting** — auth, chat, research, coding, and analytics routes use PostgreSQL-backed fixed-window IP limits.
- **Guest quota** — enforced with an atomic SQL update; the browser balance is display-only.
- **Provider keys** — never appear in model catalog responses; the browser sends only provider/model IDs, which the server validates.
- **Uploads** — strict size/shape limits, parsed without execution, never written to persistent file storage.
- **Code safety** — generated Python/JS is **never executed on the server**. Web previews run in a sandboxed iframe without `allow-same-origin` and with a restrictive CSP.

---

## 🛠️ Troubleshooting

<details>
<summary><b>Click to expand common issues</b></summary>

| Problem | Fix |
|---|---|
| `DATABASE_URL is required` | Copy `.env.example` to `.env`, set a valid PostgreSQL URL, restart the dev server |
| Database connection refused | Start PostgreSQL; verify port, user, password, and that the database exists |
| `relation ... does not exist` | Run `npx drizzle-kit migrate` (or `push` for a disposable local DB) |
| No models available | Add at least one provider key and reload — availability is read from server env vars |
| Provider `401` / `403` | Check the key is valid and the model ID is enabled for your account |
| Provider `404` | Set a current model ID in `*_MODEL` / `*_MODELS` |
| Provider `429` | Respect provider limits/billing and retry after the cooldown |
| Research says setup needed | Set `TAVILY_API_KEY` on the server and restart/redeploy |
| Guest prompt limit reached | Register or sign in — the limit is persisted server-side by design |
| Monaco / iframe preview missing | Ensure JavaScript is enabled and `@monaco-editor/react` is in the build; Python is never executed in the preview |
| Production stream ends early | Check host/proxy timeouts and buffering — your host must allow long-running responses |

</details>

---

## 📜 Useful Commands

```bash
npm run dev                 # local development
npm run lint                # ESLint
npm run typecheck           # quick TypeScript check
npx next typegen            # generate App Router types
npm exec tsc -- --noEmit    # TypeScript check
npx drizzle-kit generate    # create a migration from schema changes
npx drizzle-kit migrate     # apply migrations
npm run build               # production build
npm run start               # run the production build locally
```

---

## 📚 Provider References

[Gemini API](https://ai.google.dev/api/generate-content) · [Groq API](https://console.groq.com/docs/api-reference) · [Tavily Search](https://docs.tavily.com/api-reference/endpoint/search)

---

## 👤 Author

**Dipto Howlader Prethul**
AI/ML Engineering · Full-Stack Development

[![GitHub](https://img.shields.io/badge/GitHub-prethul-181717?style=flat-square&logo=github)](https://github.com/prethul)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Dipto_Howlader_Prethul-0A66C2?style=flat-square&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/dipto-howlader-prethul-603808333/)

---

<div align="center">

**If you find BanglaAI useful, please consider giving it a ⭐**

Built with ❤️ in Bangladesh

</div>

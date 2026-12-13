# BanglaAI

BanglaAI by BanglaAI Tech is a responsive multi-model assistant workspace for everyday chat, Pollinations image generation, grounded web research, dataset exploration, and code assistance. It uses the Next.js App Router for both the web application and REST/SSE API, PostgreSQL with Drizzle ORM for persistent data, and server-side adapters for Gemini, Groq, APIVALE, Mistral, Pollinations, and Tavily.

> **Architecture note:** this repository was provided as a Next.js + PostgreSQL + Drizzle starter. The backend is implemented as modular Next.js Route Handlers (Node.js), not as a second Python/FastAPI service. This keeps deployment to one web service, keeps provider credentials server-only, and avoids duplicating database/auth logic. Python is not required to run this version.

## What is included

- **Chat with Gemini, Groq, APIVALE, or Mistral AI** using server-only provider keys, environment-configured model allow-lists, streaming SSE, helpful provider errors, and Stop/Regenerate actions.
- **Image Generation** in a dedicated workspace routed exclusively through Pollinations. Prompts, aspect ratios, local prompt enhancement, previews, downloads, regeneration, and copy-prompt actions are separate from chat providers. Recent images remain in the current page session and are not saved to the database.
- **Guest access** with five AI prompts per persistent, random, HTTP-only guest cookie. The quota is reserved atomically in PostgreSQL and is shared by chat, research, coding, and natural-language dataset questions. Refreshing the page or opening another chat does not reset it.
- **Authentication** with Argon2 password hashes, signed short-lived JWT access tokens, rotating database-backed refresh tokens in HTTP-only cookies, registration, login, refresh, logout, and the current-user endpoint.
- **Saved conversations** with per-owner isolation, automatic first-prompt titles, search, rename, delete, bounded history reads, and guest-chat adoption when signing in or registering.
- **Conversation context** using the latest 18 messages plus a best-effort rolling database summary for longer threads. Saved chats are not described as unlimited personal memory.
- **Deep Research and Recent Data** using actual Tavily Search API results. Deep Research expands the question into search queries; generated reports are grounded in returned sources, keep original URLs and available publication dates, and include clickable citations. These modes are disabled until `TAVILY_API_KEY` is configured.
- **Analytics Data** for CSV/XLSX/XLS with a 5 MB limit, row/column limits, missing-value and duplicate counts, type inference, numeric summaries, a preview, a Recharts visualization, and provider-backed natural-language analysis. Uploaded files are processed for the request and are not retained in PostgreSQL.
- **Coding Assistant** with a Monaco editor, Python/HTML/CSS/JavaScript choices, generate/fix/explain actions, Markdown/code responses, copy controls, and a sandboxed, network-restricted iframe preview for web code. User programs are never executed on the server.
- Responsive dark/light themes, mobile drawer navigation, reduced-motion support, model availability indicators, settings, and accessible loading/error states.

A provider key is required for AI generation. The application does **not** fabricate model answers when a key is missing. Live provider and Tavily verification requires real credentials in your environment.

## Technology

- Next.js App Router, React, TypeScript
- Tailwind CSS base setup plus custom responsive CSS
- PostgreSQL, `pg`, Drizzle ORM, Drizzle Kit migrations
- Argon2, `jose` JWT signing/verification, HTTP-only cookies
- Gemini REST streaming API, Groq, APIVALE, and Mistral OpenAI-compatible Chat Completions
- Pollinations image API (server-side Bearer authentication and binary image responses)
- Tavily Search API
- Monaco Editor, Recharts, React Markdown, GFM, syntax highlighting, Lucide React, Framer Motion

## Project structure

```text
src/
  app/
    api/
      analytics/route.ts          CSV/XLSX profiling and Q&A
      auth/                       register, login, me, refresh, logout
      chat/stream/route.ts        SSE chat, quota, persistence, memory
      coding/route.ts             provider-backed coding tasks
      conversations/              list, load, rename, delete
      health/route.ts             deployment health check
      image/generate/route.ts     Pollinations-only image generation
      models/route.ts             key-safe provider availability
      research/route.ts           Tavily grounded research/recent data
    globals.css
    layout.tsx
    page.tsx
  components/
    assistant-app.tsx
    auth-modal.tsx
    sidebar.tsx
    pilot-markdown.tsx
    analytics-workspace.tsx
    coding-workspace.tsx
    image-generation-workspace.tsx
  db/
    index.ts
    schema.ts
  lib/
    ai/providers.ts               separate chat provider adapters and SSE parsing
    ai/image-generation.ts        isolated Pollinations image-generation service
    auth.ts                       sessions, JWTs, cookies, guest ownership
    guest-limit.ts                atomic five-prompt quota reservation
    http.ts
    rate-limit.ts                 PostgreSQL fixed-window limiter

drizzle.config.ts
.env.example
README.md
```

## Requirements

- Node.js **20.9 or newer** (Node 22 LTS is recommended)
- npm
- PostgreSQL 15+ locally, or a reachable managed PostgreSQL database (Neon, Supabase, Railway, etc.)
- One AI provider API key to generate responses
- Tavily API key for Deep Research and Recent Data
- VS Code is recommended but not required

## Run locally in VS Code

### 1. Open the project

Open this folder in VS Code (`File → Open Folder…`) or from a terminal:

```bash
code .
```

Open **Terminal → New Terminal**. Confirm Node and npm are available:

```bash
node --version
npm --version
```

### 2. Install packages

```bash
npm install
```

### 3. Create a PostgreSQL database

Create a database named `pilotx_ai` using your PostgreSQL installer/pgAdmin, or run:

```bash
createdb pilotx_ai
```

If your local PostgreSQL requires a user/password, create the database using `psql` or pgAdmin. Example SQL:

```sql
CREATE DATABASE pilotx_ai;
```

### 4. Configure environment variables

Copy the safe template to a local, ignored `.env` file and edit it. **Never commit `.env` or put secret keys in `NEXT_PUBLIC_*` variables.**

macOS/Linux:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Set your local database URL in `.env` (adjust the password/user to your installation):

```dotenv
DATABASE_URL=postgresql://postgres:YOUR_POSTGRES_PASSWORD@localhost:5432/pilotx_ai
```

Generate a long random signing key and replace `JWT_SECRET_KEY`:

```bash
openssl rand -base64 48
```

PowerShell alternative:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
```

Add any provider keys you have. They are read only by server code:

```dotenv
GEMINI_API_KEY=...
GROQ_API_KEY=...
APIVALE_API_KEY=...
MISTRAL_API_KEY=...
POLLINATIONS_API_KEY=...
TAVILY_API_KEY=...
```

Keep one or more chat provider keys blank if you do not have them; those providers will be shown as unavailable. `GEMINI_MODEL`, `GROQ_MODEL`, `APIVALE_MODEL`, and `MISTRAL_MODEL` set defaults. Mistral defaults to `mistral-small-latest` and uses `MISTRAL_BASE_URL` (defaults to `https://api.mistral.ai/v1`); APIVALE uses `APIVALE_BASE_URL` (defaults to `https://apivale.com/v1`). Both use OpenAI-compatible Chat Completions endpoints. `POLLINATIONS_BASE_URL` defaults to `https://gen.pollinations.ai` and is restricted to that official HTTPS host; `POLLINATIONS_IMAGE_MODEL` defaults to `black-forest-labs/flux.1-schnell`. Image Generation requires `POLLINATIONS_API_KEY` and always uses the separate Pollinations image endpoint; it does not use a selected chat provider. Optional `*_MODELS` values are comma-separated chat model allow-lists, for example `GROQ_MODELS=llama-3.3-70b-versatile,another-model-id`. The configured default is included automatically.

### 5. Generate/apply the database migration

The Drizzle schema is in `src/db/schema.ts`. Generate a migration when the schema changes, then apply the checked-in migrations:

```bash
npx drizzle-kit generate
npx drizzle-kit migrate
```

For a throwaway local database, Drizzle's direct schema sync is also available:

```bash
npx drizzle-kit push
```

Prefer `generate` + `migrate` for shared environments and production. Do not run schema pushes automatically on production deploys.

### 6. Start the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The health endpoint is [http://localhost:3000/api/health](http://localhost:3000/api/health). Stop the dev server with `Ctrl+C` in the VS Code terminal.

### Windows quick setup (PowerShell)

```powershell
cd path\to\pilotx-ai
npm install
Copy-Item .env.example .env
# Edit .env: DATABASE_URL, JWT_SECRET_KEY, and provider keys
npx drizzle-kit generate
npx drizzle-kit migrate
npm run dev
```

Create the database first using pgAdmin or `psql -U postgres -c "CREATE DATABASE pilotx_ai;"` if `psql` is on your PATH.

## API overview

All endpoints are same-origin under `/api`; no separate CORS/API server is required.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Validate inputs, hash password, create account/session |
| `POST` | `/api/auth/login` | Verify credentials and issue cookies |
| `POST` | `/api/auth/refresh` | Rotate refresh session and renew access token |
| `POST` | `/api/auth/logout` | Revoke refresh session and clear cookies |
| `GET` | `/api/auth/me` | Current profile or persistent guest prompt balance |
| `GET` | `/api/models` | Public provider/model availability (never returns keys) |
| `GET`, `POST` | `/api/conversations` | List or create an owned conversation |
| `GET`, `PATCH`, `DELETE` | `/api/conversations/:id` | Read, rename, or cascade-delete an owned thread |
| `POST` | `/api/chat/stream` | Persisted streaming chat (`text/event-stream`) |
| `POST` | `/api/image/generate` | Pollinations-only image generation (binary image response) |
| `POST` | `/api/research` | Tavily-backed deep research or recent-data report |
| `POST` | `/api/analytics` | Multipart CSV/XLSX/XLS profiling and optional AI question |
| `POST` | `/api/coding` | Model-backed generate/fix/explain task |
| `GET` | `/api/health` | Database-backed deployment health check |

## Deploy

### Recommended: Vercel + managed PostgreSQL

1. Push this project to a Git repository and import it into Vercel.
2. Create a PostgreSQL database with a provider such as Neon or Supabase. Permit connections from your deployment platform, enable SSL as directed by the database provider, and copy its **server-side** connection string.
3. Add the following under **Vercel → Project → Settings → Environment Variables** for Production (and Preview if desired):
   - `DATABASE_URL`
   - `JWT_SECRET_KEY` (unique random value, 32+ characters)
   - `ACCESS_TOKEN_EXPIRE_MINUTES` (optional; default 15)
   - `REFRESH_TOKEN_EXPIRE_DAYS` (optional; default 7)
   - `GUEST_SESSION_EXPIRE_DAYS` (optional; default 30)
   - any of `GEMINI_API_KEY`, `GROQ_API_KEY`, `APIVALE_API_KEY`, `MISTRAL_API_KEY`, `POLLINATIONS_API_KEY`, `TAVILY_API_KEY`
   - chat model variables as needed: `GEMINI_MODEL`, `GEMINI_MODELS`, `GROQ_MODEL`, `GROQ_MODELS`, `APIVALE_MODEL`, `APIVALE_MODELS`, `MISTRAL_MODEL`, `MISTRAL_MODELS`
   - `APIVALE_BASE_URL` or `MISTRAL_BASE_URL` if using a non-default chat endpoint
   - optionally `POLLINATIONS_IMAGE_MODEL` to select another model supported by Pollinations; `POLLINATIONS_BASE_URL` must remain `https://gen.pollinations.ai`
   - `NEXT_PUBLIC_APP_URL` set to your final HTTPS site URL (informational/public only; no secrets)
4. Apply migrations to the production database **before** routing traffic to a schema-changing release. From a trusted machine/CI job with the production URL set, run:

   ```bash
   npx drizzle-kit migrate
   ```

5. Deploy with Vercel's normal Next.js build (`npm run build`). Ensure the selected Vercel plan/function duration supports the streaming/research route duration you configure. If the plan's function timeout is shorter than the desired model response, reduce `maxDuration` or use a Node host that supports longer-lived SSE responses.
6. Verify `https://YOUR_SITE/api/health`, then test registration, a provider-backed chat, and research using valid keys.

### Other Node hosting

The app can run on a Node.js 20+ host that supports long-lived HTTP responses/SSE (for example, a Node web service on Render/Railway/Fly). Set the same environment variables, run migrations as a release/pre-deploy command, build with `npm run build`, and start with `npm run start`. The host must be able to reach the PostgreSQL endpoint and provider APIs over HTTPS. Use a managed database with backups and TLS for production.

### Production checklist

- Use a unique long `JWT_SECRET_KEY`; rotate it deliberately because rotation invalidates existing access tokens.
- Keep `DATABASE_URL` and all AI/search keys server-side. Never prefix them with `NEXT_PUBLIC_`.
- Use HTTPS so production cookies use the `Secure` flag.
- Run `npx drizzle-kit migrate` before deploying schema changes.
- Configure provider-specific usage budgets/rate limits and monitor model/API spend.
- Configure automated PostgreSQL backups, monitoring, and a data-retention policy appropriate for your users.
- Confirm your hosting plan supports the desired streaming duration and function memory for XLSX parsing.

## Security and behavior notes

- Refresh tokens are random opaque tokens stored only as SHA-256 hashes in PostgreSQL. Access JWT and refresh cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- User identity comes from the verified access token, not a client-supplied username. Conversation routes always constrain reads/updates/deletes to the current user or that browser's hashed guest session.
- Guest usage is enforced with an atomic SQL update; the browser balance is display-only. A guest session expires after the configured duration; it is not reset by refresh/new chat.
- Passwords use Argon2. Auth, chat, research, coding, and analytics routes have PostgreSQL-backed fixed-window IP rate limits; expired buckets are opportunistically cleaned.
- AI keys never appear in model catalog responses. The browser sends only provider/model IDs; the server checks both against configured values.
- Analytics uploads have strict size/shape limits, are parsed without execution, and are not written to persistent file storage. The user's question is answered from computed whole-file statistics plus a bounded sample.
- Generated Python/JS is not executed on the backend. Web previews are in a sandboxed iframe without `allow-same-origin`, with a restrictive CSP.
- Chat history is retained in PostgreSQL until the owner deletes it. Long chats use a rolling summary and bounded recent context; they are not unlimited cross-chat personal memory.

## Troubleshooting

- **`DATABASE_URL is required`** — copy `.env.example` to `.env`, set a valid PostgreSQL URL, then restart the dev server.
- **Database connection refused** — start PostgreSQL, verify port/user/password/database name, and ensure the database exists.
- **`relation ... does not exist`** — run `npx drizzle-kit migrate` (or `npx drizzle-kit push` for a disposable local DB).
- **No models available** — add at least one provider key and restart/reload. Model availability is based on server environment variables; keys are not read from the browser.
- **Provider 401/403** — confirm the server key is valid and that the model ID is enabled for the account.
- **Provider 404** — configure a current model ID supported by that provider in `*_MODEL`/`*_MODELS`.
- **Provider 429** — respect provider limits/billing and retry after the provider's cooldown.
- **Research says setup needed** — set `TAVILY_API_KEY` on the server and restart/redeploy. Research uses live Tavily calls and is not a model-only fallback.
- **Guest prompt limit reached** — register/sign in. The limit is intentionally persisted by the server; clearing browser storage or opening a new chat does not reset it.
- **Monaco/iframe preview missing** — confirm the browser allows JavaScript and that the build includes `@monaco-editor/react`; Python code is never executed in the preview.
- **Production stream ends early** — verify host/proxy timeouts and buffering. The app disables reverse-proxy buffering on the chat SSE response; your host must also allow long-running responses.

## Useful commands

```bash
npm run dev                 # local development
npm run lint                # ESLint
npm run typecheck           # local quick TypeScript check
npx next typegen            # generate App Router types
npm exec tsc -- --noEmit    # TypeScript check
npx drizzle-kit generate    # create a migration from schema changes
npx drizzle-kit migrate     # apply migrations
npm run build               # production build
npm run start               # run the production build locally
```

Provider references: [Gemini API](https://ai.google.dev/api/generate-content), [Groq Chat Completions](https://console.groq.com/docs/api-reference), [Tavily Search](https://docs.tavily.com/api-reference/endpoint/search).

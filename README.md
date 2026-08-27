# حكيم (Hakeem) — Philosophy AI Agent

حكيم is an Arabic (RTL) single-page philosophy AI agent for
[MahabatLhikma](https://mahabatlhikma.pages.dev) — «نشارك محبة الحكمة، الفلسفة في
قوالب جديدة». Teachers and students pick one of **8 skill modes** (or let
**auto-routing** pick), then chat; responses stream token-by-token through a
Cloudflare Pages Functions backend that keeps the OpenRouter API key
server-side.

- **Frontend:** Vite + React 18 + TypeScript, plain CSS with design tokens.
- **Backend:** Cloudflare Pages Functions (`functions/api/`) proxying
  [OpenRouter](https://openrouter.ai).
- **Skills:** 8 markdown skills bundled at build time into a generated JSON
  registry (single source of truth for the client and the backend).

---

## Quickstart

Prerequisites: Node.js ≥ 20 (verified on 22.22.0), npm ≥ 10, and a free
[OpenRouter API key](https://openrouter.ai/keys).

```powershell
cd "C:\Users\Pc\Desktop\philosophy AI"
npm install

# Create your local secret file, then put a real key inside:
Copy-Item .dev.vars.example .dev.vars
# .dev.vars:  OPENROUTER_API_KEY=sk-or-v1-...

# Option A — hot-reload SPA + Functions (two terminals):
npm run dev:api    # terminal 1: wrangler serves /api/* on :8788
npm run dev        # terminal 2: Vite SPA on :5173, proxies /api → :8788

# Option B — one command, built SPA + Functions on :8788 (recommended):
npm run dev:full
```

Open http://localhost:8788 (or :5173 for option A), pick a mode, ask a
philosophy question, and watch the streamed answer.

> **Fake stream (no key needed):** set `VITE_FAKE_STREAM=1` when running
> `npm run dev` to exercise the UI with a local Arabic fake reply instead of a
> real OpenRouter call.

## Tests

```powershell
npm test            # Vitest single run with coverage gates (must be 100% for src/lib/*)
npm run test:watch  # watch mode
```

The suite covers:

- Pure modules (`src/lib/*`) at 100% line/branch: mode router (Arabic/English
  cues, fallback), SSE parser (malformed/multi-line/comment cases), payload
  builder (validation matrix), storage (corrupt/version/migration), Markdown
  XSS sanitization, i18n completeness, API client (mocked fetch + fake stream).
- Function handlers (`tests/functions/*`): every `/api/chat` path (success
  stream, mid-stream upstream error, 400/405/429/500, 401/402/429/5xx error
  mapping), `/api/models`, `/api/health` — all with mocked fetch, no network.
- Component smoke tests (`src/components/*.test.tsx`, `src/App.test.tsx`) with
  jsdom.
- A leak test (`tests/leak.test.ts`) that scans `dist/assets/*.js` after a
  build and asserts no `sk-or-` (OpenRouter key prefix) ever ships to the
  browser.

## Production build & deploy

```powershell
npm run build      # bundles skills, typechecks, builds dist/
npx wrangler pages deploy dist
```

Set the production secret **once**:

```powershell
npx wrangler pages secret put OPENROUTER_API_KEY --project-name <your-project>
# or: Cloudflare dashboard → Pages → Settings → Environment variables → Production
```

Optional env vars:

| Var | Purpose |
|---|---|
| `OPENROUTER_API_KEY` | Required. The OpenRouter secret key (server-side only). |
| `APP_URL` | Optional. Your `https://<project>.pages.dev` URL, sent as the `HTTP-Referer` attribution header. Falls back to the request's `Referer`, then `http://localhost:8788`. |
| `RATE_LIMIT_PER_MIN` | Optional. Overrides the default in-memory rate limit of 20 req/min/IP. |

## Verify the deployment

1. `https://<project>.pages.dev/api/health` → `{"ok":true,"keyConfigured":true}`
2. Send one message in **auto** mode → streamed answer.
3. Switch to **السفسطائي** (sophist) mode and ask the same question → visibly
   different style (AC-5).
4. `grep -r "sk-or-" dist/` → must be empty (the key never reaches the client).

> A live OpenRouter round-trip requires a real key and is **not** covered by
> the automated suite — treat the steps above as the manual verification.

## Architecture

```
Browser (RTL SPA)
  ├─ src/App.tsx + src/components/*      — UI, state, persistence
  ├─ src/lib/* (pure, unit-tested)       — router, SSE parser, payload, storage, markdown, i18n, api-client
  └─ src/skills/generated/*.json         — build-time skill registry (metadata only for the client)

Cloudflare Pages Functions (functions/api/)
  ├─ chat.ts    — POST /api/chat  (validate → rate limit → prompt → stream normalized SSE)
  ├─ models.ts  — GET /api/models (proxied + trimmed OpenRouter model list)
  ├─ health.ts  — GET /api/health (key presence as boolean only)
  └─ _lib/      — skills, prompt, openrouter, rate-limit, validate, types, sse

OpenRouter API (https://openrouter.ai/api/v1)
  ├─ chat/completions  (stream: true, optional web plugin)
  └─ models
```

Flow for one message: the client resolves the mode (or routes it in **auto**
mode), `POST`s `{ messages, modeId, model, webSearch }` to `/api/chat`; the
Function assembles `base system prompt + active skill prompt`, calls OpenRouter
with the secret key, parses the upstream SSE, and re-emits a **normalized** SSE
protocol (`delta` / `meta` / `error` / `[DONE]`) that the client renders as
sanitized Markdown.

Security notes:

- The key exists only in `.dev.vars` / Pages env vars; it never appears in
  client code, the client bundle, or any client-visible payload.
- `public/_headers` ships a baseline CSP (`default-src 'self'` + Google Fonts
  allowances), `X-Content-Type-Options: nosniff`, and
  `Referrer-Policy: strict-origin-when-cross-origin`.
- Markdown is sanitized with DOMPurify (XSS defense-in-depth).

## Adding a new skill (recipe)

1. Drop the skill's files into `skills/content/<new-id>/` (a `SKILL.md` plus
   any referenced files).
2. Add one registry entry `skills/content/<new-id>/skill.json` with `id`,
   `nameAr`, `descriptionAr`, `helpAr`, `cues`, `needsWeb`, `files`, and
   `adaptationNote` (mirror the existing entries).
3. Rebuild: `npm run build` (which runs `node scripts/build-skills.mjs` first).

The build script concatenates `files[]` in order with `## File:` headers,
appends the adaptation note, and emits the registry. Nothing else changes —
the mode card, router cues, and server prompt assembly all read the same
generated data. (If you add a 9th id, also add it to the `SkillId` union in
`src/lib/types.ts` and `functions/api/_lib/types.ts`.)

## Troubleshooting

| Symptom | Likely cause & fix |
|---|---|
| `401` / "مفتاح غير صالح" | Wrong or expired `OPENROUTER_API_KEY`. Verify it in `.dev.vars` (dev) or the Pages env vars (prod). |
| `402` / "رصيد غير كافٍ" | Out of OpenRouter credits. Add credits at openrouter.ai. |
| `429` | You exceeded the per-IP rate limit (or OpenRouter's). Wait, or raise `RATE_LIMIT_PER_MIN`. |
| No key configured | `/api/health` reports `keyConfigured:false`. Set `OPENROUTER_API_KEY` and redeploy. |
| "النموذج غير متاح" | The chosen model slug is gone. Pick a live `:free` model in Settings. |
| Arabic shows as mojibake | Files must be UTF-8. The tooling already forces UTF-8; re-save as UTF-8 if you hand-edit skills. |

---

## نبذة بالعربية

**حكيم** وكيل فلسفي بالعربية من منصة «محبة الحكمة». اختر واحدًا من ثمانية أوضاع
(المعلّم الفيلسوف، السفسطائي، بنّاء الدروس، بحث العاصفة، مخطط التعلّم، تحضير
الدروس، مستشار التوجيه، التعلّم المنهجي) أو دع الوضع **التلقائي** يختار، ثم اكتب
سؤالك. الردود تنساب كلمة كلمة، ويبقى مفتاح OpenRouter محميًا في الخادم ولا يصل
إلى المتصفح أبدًا.

**التشغيل:** `npm install` ثم انسخ `.dev.vars.example` إلى `.dev.vars` وضع فيه
مفتاحك، ثم `npm run dev:full`. **الاختبارات:** `npm test`. **البناء:** `npm run build`.
**النشر:** `npx wrangler pages deploy dist` مع إضافة السر `OPENROUTER_API_KEY`.

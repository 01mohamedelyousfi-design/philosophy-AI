# حكيم (Hakeem) — Philosophy AI Agent

حكيم is an Arabic (RTL) single-page philosophy AI agent for
[MahabatLhikma](https://mahabatlhikma.pages.dev) — «نشارك محبة الحكمة، الفلسفة في
قوالب جديدة». Teachers and students pick one of **8 skill modes** (or let
**auto-routing** pick), then chat; responses stream token-by-token through a
Cloudflare Pages Functions backend that keeps the Alibaba Bailian (DashScope)
API key server-side.

- **Frontend:** Vite + React 18 + TypeScript, plain CSS with design tokens.
- **Backend:** Cloudflare Pages Functions (`functions/api/`) proxying
  [Alibaba Cloud Bailian / DashScope](https://bailian.console.aliyun.com/)
  through its OpenAI-compatible chat-completions endpoint.
- **Skills:** 8 markdown skills bundled at build time into a generated JSON
  registry (single source of truth for the client and the backend).

---

## Quickstart

Prerequisites: Node.js ≥ 20 (verified on 22.22.0), npm ≥ 10, and an
[Alibaba Cloud Bailian / DashScope](https://bailian.console.aliyun.com/)
API key.

```powershell
cd "C:\Users\Pc\Desktop\philosophy AI"
npm install

# Create your local secret file, then put a real key inside:
Copy-Item .dev.vars.example .dev.vars
# .dev.vars:  ALIBABA_API_KEY=sk-...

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
> real Bailian call.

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
  build and asserts no `sk-ws-` (Alibaba key prefix) ever ships to the
  browser.

## Production build & deploy

```powershell
npm run build      # bundles skills + RAG corpus, typechecks, builds dist/
npx wrangler pages deploy dist
```

Set the production secret **once**:

```powershell
npx wrangler pages secret put ALIBABA_API_KEY --project-name <your-project>
# or: Cloudflare dashboard → Pages → Settings → Environment variables → Production
```

Optional env vars:

| Var | Purpose |
|---|---|
| `ALIBABA_API_KEY` | Required. The Alibaba Bailian (DashScope) secret key (server-side only). |
| `RATE_LIMIT_PER_MIN` | Optional. Overrides the default in-memory rate limit of 20 req/min/IP. |
| `RAG_DISABLED` | Optional. Set to `'0'` or `'false'` to force the RAG retrieval off for the whole environment (overrides per-skill `usesRag: true`). |

## Curriculum context (RAG)

For skill modes that opt in (`philosophy-tutor`, `tawjih-assistant`,
`education-ai-agent`, `teach`), the worker runs a small BM25 retrieval
against the official Moroccan philosophy curriculum corpus and injects
the top-4 chunks into the system prompt as a numbered `[1] [2] ...`
context block. The model is told to cite by those numbers and to admit
gaps honestly when the corpus doesn't cover the question. The same
source list is sent to the client in a `meta.sources` event so the UI
can render a "المصادر" footer with document title, year, and page range.

The corpus lives at `data/rag/philo_morocco_rag_dataset.jsonl` (48
chunks, 4 official ministerial documents, 2007–2014). The build script
`scripts/build-rag-corpus.mjs` validates every line, builds the BM25
inverted index with the same Arabic normalizer the runtime uses
(strip diacritics, tatweel, normalize alef/yaa/taa marbuta), and
emits `src/data/generated/rag.generated.json` which the worker
imports as a static module. To swap the corpus, drop a new JSONL with
the same shape into `data/rag/` and rerun `npm run build:rag`.

To opt a skill out of RAG, set `"usesRag": false` in its `skill.json`.

## Verify the deployment

1. `https://<project>.pages.dev/api/health` → `{"ok":true,"keyConfigured":true}`
2. Send one message in **auto** mode → streamed answer.
3. Switch to **السفسطائي** (sophist) mode and ask the same question → visibly
   different style (AC-5).
4. `grep -r "sk-ws-" dist/` → must be empty (the key never reaches the client).

> A live Bailian round-trip requires a real key and is **not** covered by
> the automated suite — treat the steps above as the manual verification.

## Architecture

```
Browser (RTL SPA)
  ├─ src/App.tsx + src/components/*      — UI, state, persistence, sources footer
  ├─ src/lib/* (pure, unit-tested)       — router, SSE parser, payload, storage, markdown, i18n, api-client, bm25, arabic-tokenizer
  └─ src/skills/generated/*.json         — build-time skill registry (metadata only for the client)

Cloudflare Pages Functions (functions/api/)
  ├─ chat.ts    — POST /api/chat  (validate → rate limit → RAG retrieve (opt-in) → prompt → stream normalized SSE)
  ├─ models.ts  — GET /api/models (proxied + trimmed Alibaba model list)
  ├─ health.ts  — GET /api/health (key presence as boolean only)
  └─ _lib/      — skills, prompt, alibaba, rate-limit, validate, types, sse, rag-corpus, rag-context

Alibaba Cloud Bailian / DashScope (https://dashscope.aliyuncs.com/compatible-mode/v1)
  ├─ chat/completions  (stream: true, optional enable_search)
  └─ models

RAG corpus (bundled at build time)
  └─ src/data/generated/rag.generated.json  — prebuilt BM25 index over data/rag/*.jsonl
```

Flow for one message: the client resolves the mode (or routes it in **auto**
mode), `POST`s `{ messages, modeId, model, webSearch }` to `/api/chat`; the
Function validates, rate-limits, and — if the active skill is opted in to
RAG — runs a sub-millisecond BM25 retrieval against the bundled curriculum
corpus. It then assembles `base system prompt + skill prompt [+ RAG context]`,
calls Bailian with the secret key, parses the upstream SSE, and re-emits a
**normalized** SSE protocol (`delta` / `meta{sources}` / `error` / `[DONE]`) that
the client renders as sanitized Markdown with a "المصادر" sources footer when
present.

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
   `nameAr`, `descriptionAr`, `helpAr`, `cues`, `needsWeb`, `files`,
   `usesRag`, and `adaptationNote` (mirror the existing entries).
3. Rebuild: `npm run build` (which runs `node scripts/build-rag-corpus.mjs`
   and `node scripts/build-skills.mjs` first).

The build script concatenates `files[]` in order with `## File:` headers,
appends the adaptation note, and emits the registry. Nothing else changes —
the mode card, router cues, and server prompt assembly all read the same
generated data. (If you add a 9th id, also add it to the `SkillId` union in
`src/lib/types.ts` and `functions/api/_lib/types.ts`.)

`usesRag` defaults to `true` (most skills want the curriculum context).
Set it to `false` for modes that aren't curriculum-grounded (roleplay,
web-research, free-form lesson builders).

## Troubleshooting

| Symptom | Likely cause & fix |
|---|---|
| `401` / "مفتاح غير صالح" | Wrong or expired `ALIBABA_API_KEY`. Verify it in `.dev.vars` (dev) or the Pages env vars (prod). |
| `402` / "رصيد غير كافٍ" | Out of Bailian credits. Top up at bailian.console.aliyun.com. |
| `429` | You exceeded the per-IP rate limit (or Bailian's). Wait, or raise `RATE_LIMIT_PER_MIN`. |
| No key configured | `/api/health` reports `keyConfigured:false`. Set `ALIBABA_API_KEY` and redeploy. |
| "النموذج غير متاح" | The chosen model id is not on Bailian. Use one of `qwen-plus` / `qwen-turbo` / `qwen-max`. |
| Arabic shows as mojibake | Files must be UTF-8. The tooling already forces UTF-8; re-save as UTF-8 if you hand-edit skills. |

---

## نبذة بالعربية

**حكيم** وكيل فلسفي بالعربية من منصة «محبة الحكمة». اختر واحدًا من ثمانية أوضاع
(المعلّم الفيلسوف، السفسطائي، بنّاء الدروس، بحث العاصفة، مخطط التعلّم، تحضير
الدروس، مستشار التوجيه، التعلّم المنهجي) أو دع الوضع **التلقائي** يختار، ثم اكتب
سؤالك. الردود تنساب كلمة كلمة، ويبقى مفتاح Alibaba محميًا في الخادم ولا يصل
إلى المتصفح أبدًا.

**التشغيل:** `npm install` ثم انسخ `.dev.vars.example` إلى `.dev.vars` وضع فيه
مفتاحك، ثم `npm run dev:full`. **الاختبارات:** `npm test`. **البناء:** `npm run build`.
**النشر:** `npx wrangler pages deploy dist` مع إضافة السر `ALIBABA_API_KEY`.

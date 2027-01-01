# Implementation Plan — حكيم (Hakeem) Philosophy AI Agent

Scaffold date: 2026-08-27 · Workspace: `C:\Users\Pc\Desktop\philosophy AI` ·
Host: Cloudflare Pages (SPA + Pages Functions) · Plan applies the project
constitution (clean-code-guard + test-guard discipline).

## Technical Context

| Item | Choice |
|---|---|
| Frontend | Vite + React 18 + TypeScript, plain CSS (RTL-first, design tokens) |
| Backend | Cloudflare Pages Functions (`functions/api/`) |
| LLM gateway | OpenRouter (`/api/v1/chat/completions`, streaming, optional `web` plugin) |
| Skills | 8 markdown skills bundled at build time into one generated JSON registry |
| Tests | Vitest + @testing-library/react, jsdom; upstream fetch stubbed |
| Toolchain | Node 22.22.0 / npm 10.9.4 / git 2.53.0 (verified on this machine) |
| Unknowns resolved | See `research.md` D1–D12 (all decisions knowledge-based; D3/D11 get a quick live-doc re-check in Phase 1) |

## Milestones

- **M1 Working skeleton** — repo scaffold, functions with mocked behavior,
  chat UI streaming a fake answer, all tests green.
- **M2 Real agent** — OpenRouter integration, skill bundling, mode routing,
  persistence, settings; AC-3 partially checkable locally.
- **M3 Production-ready** — rate limiting, security headers, error UX,
  README, deployment guide; AC-1..5 complete.
- **M4 Curriculum RAG** — official Moroccan philosophy curriculum corpus
  (48 chunks, 4 ministerial documents 2007–2014) bundled at build time,
  BM25 retrieval with a hand-rolled Arabic normalizer, opt-in per skill,
  sources surfaced in the UI footer; AC-6.

## Phase 1 — Scaffold & contracts (M1)

### 1.1 Repo scaffold
- `npm create vite@latest . -- --template react-ts` into the workspace root
  (workspace is empty; no clobber risk).
- Trim boilerplate; add `functions/`, `skills/content/`, `scripts/`,
  `tests/` layout; strict TS (`strict: true`, `noUncheckedIndexedAccess`).
- Deps: runtime `markdown-it dompurify`; dev `vitest @testing-library/react
  @testing-library/user-event jsdom @vitest/coverage-v8 wrangler`.
- npm scripts: `dev`, `dev:api`, `dev:full`, `build` (typecheck + vite build
  + `node scripts/build-skills.mjs`), `test`, `test:watch`, `preview`.
- `.gitignore`: `node_modules/ dist/ .dev.vars .wrangler/`.
- `.dev.vars.example` (`OPENROUTER_API_KEY=`), `public/_headers` (CSP with
  Google Fonts allowances, nosniff, referrer policy).

### 1.2 Types & contracts module
- `src/lib/types.ts` + `functions/api/_lib/types.ts` (shared shapes: ModeId,
  ChatMessage, Settings, wire payloads per `contracts/api.md`).
- `src/lib/api-client.ts`: typed fetch wrappers for the three endpoints;
  streaming reader exposed as an async iterable of normalized events
  (`delta` / `meta` / `error` / `done`).

### 1.3 Pure modules, TDD
- `src/lib/sse-parser.ts` — parse the normalized protocol from a ReadableStream.
- `src/lib/router.ts` — `selectMode(text): ModeId` with Arabic/English cue
  tables sourced from the generated registry; deterministic fallback order.
- `src/lib/payload-builder.ts` — build/validate the `/api/chat` request body
  (client-side pre-validation mirroring server rules).
- `src/lib/storage.ts` — versioned localStorage load/save with corrupt-state
  reset; injectable storage object for tests.
- `src/lib/markdown.ts` — markdown-it + DOMPurify sanitize wrapper.
- `src/lib/i18n.ts` — all UI strings (Arabic) in one module.
- Tests for every module first (Gate T1), then implementation until green.

### 1.4 UI skeleton
- `src/App.tsx` layout: header (brand + settings), mode drawer/cards, chat
  pane, composer. `dir="rtl"` `lang="ar"` on `<html>` (set in `index.html`).
- `src/components/`: `ModeSelector`, `ChatPane`, `MessageBubble`,
  `Composer`, `SettingsPanel`, `ErrorBanner`.
- CSS: tokens (colors from the aflatoon palette: ink `#1F1F1F`, deep teal
  `#0F4C5C`, accent `#E36414`, paper `#F5F1E8`), dark-mode via
  `prefers-color-scheme`, mobile-first breakpoints.
- Fake-stream dev mode (`VITE_FAKE_STREAM=1`) so the UI is testable without
  a key; component smoke tests use the same fake (Gate T3).

### Phase 1 exit: `npm test` green; `npm run build` emits `dist/`; fake
stream visible in `wrangler pages dev`.

## Phase 2 — Real agent (M2)

### 2.1 Skill bundling pipeline
- Copy (do not move) the 8 skills' markdown into `skills/content/<id>/`
  (SKILL.md + referenced .md reference files; HTML game templates and Python
  scripts excluded per C-3; `tafalsouf_index.json` included as data).
- `scripts/build-skills.mjs`: reads `skills/content/*/skill.json` (id,
  nameAr, descriptionAr, helpAr, cues, needsWeb, files[]), concatenates
  files in declared order with `## File: <name>` headers, appends the
  per-skill adaptation note, writes `src/skills/generated/skills.generated.json`.
- Registry entry per skill including `auto` handled as a client concept.

### 2.2 Server prompt assembly & endpoints
- `functions/api/_lib/skills.ts` — imports the generated JSON; lookup by id.
- `functions/api/_lib/prompt.ts` — base system prompt (Appendix A) + active
  skill text + adaptation note; deterministic assembly.
- `functions/api/_lib/openrouter.ts` — injected-`fetch` client:
  `chatStream({model, messages, webSearch})` returning a normalized async
  iterable; maps upstream SSE (`choices[0].delta.content`, `: comments`,
  `[DONE]`) and upstream error JSON into our error events; sets
  `HTTP-Referer`/`X-Title` headers.
- `functions/api/chat.ts` — POST validation (contracts rules) → rate limit →
  prompt assembly → stream normalized SSE (`TransformStream`); 400/405/429/500
  JSON errors. `auto` resolves to `philosophy-tutor`.
- `functions/api/models.ts` — GET proxied list trimmed to `{id,name}`;
  failure → `{models:[], error}` fallback shape.
- `functions/api/health.ts` — `{ok, keyConfigured}`.
- `functions/api/_lib/rate-limit.ts` — fixed-window per-IP (D10), injectable
  clock; 20/min default, env `RATE_LIMIT_PER_MIN`.
- Vite dev proxy `/api` → `:8788` so `npm run dev` works against
  `npm run dev:api`.

### 2.3 Skill-mode UX wiring
- `ModeSelector` cards render from the generated registry; details view
  shows helpAr (what/how/who). Selection persists in settings.
- Auto mode: on send, `selectMode()` stamps the user + assistant messages
  with the resolved mode (visible chip); manual selection bypasses routing.
- `SettingsPanel`: model list (from `/api/models`, searchable, free-badge),
  web-search toggle, default-mode setting.
- `App.tsx` state machine: idle → streaming → done/error; abort via
  AbortController (stop button); error bubbles with retry.

### 2.4 Persistence
- `storage.ts` wired into App: save conversation + settings (debounced);
  load on mount with corrupt-state fallback; clear-conversation action.

### Phase 2 exit: AC-3 locally checkable (tutor/sophist/auto round-trips with
a real key); T1/T2/T3 suites green; D3/D11 live-doc check done and findings
recorded back into `research.md`.

## Phase 3 — Production readiness (M3)

- Rate limiter + `_headers` verified via `wrangler pages dev` and unit tests.
- Error UX pass: upstream 401/402/429 mapped to specific Arabic guidance
  (wrong key / out of credits / slow down), offline detection.
- README (EN + short AR): quickstart, architecture diagram (ASCII), skill
  recipe (Gate D2), deployment steps, secret setup, troubleshooting.
- Optional polish: message copy button, regenerate last answer, export
  conversation as Markdown file.
- Final gates: T4 (grep dist for `sk-or-`), T5 (`npm test` + `npm run build`
  exit 0), R1 review pass on prompt/contract/security-diffusing files.
- Deployment: `npx wrangler pages deploy dist` or dashboard Git integration;
  set `OPENROUTER_API_KEY` production secret; run quickstart verify list.

## Phase 4 — Curriculum RAG (M4)

### 4.1 Corpus bundling
- Source: `data/rag/philo_morocco_rag_dataset.jsonl` (48 chunks, 4
  official Moroccan philosophy documents from 2007–2014).
- `scripts/build-rag-corpus.mjs` validates every line (id unique,
  required metadata fields present, year/page numbers numeric), builds
  a BM25 inverted index using the same Arabic normalizer the runtime
  uses (strip diacritics, tatweel, normalize alef/yaa/taa marbuta),
  and emits `src/data/generated/rag.generated.json`.
- `build:rag` is chained into `npm run build` before `tsc -b` and
  `vite build`. The corpus is a static import in the worker (no
  runtime filesystem reads; same pattern as `skills.generated.json`).
- Worker bundle grows ≈ 250 KB; client bundle is unchanged.

### 4.2 Retrieval & prompt injection
- `src/lib/bm25.ts` + `src/lib/arabic-tokenizer.ts` — pure, 100%
  covered (Gate T1). Robertson–Sparck Jones IDF with `+1` inside the
  log, k1=1.5, b=0.75. Top-K default 4.
- `functions/api/_lib/rag-corpus.ts` imports the generated JSON,
  exposes `retrieveContext(query)`.
- `functions/api/_lib/rag-context.ts` formats the retrieved sources
  into a single Arabic-instructed system message with `[1] [2] …`
  numbering and a 8 000-char soft cap. Inserted between the skill
  prompt and the user history by `assembleMessages()`.
- The chat handler is the integration point: after validation and
  rate-limiting, before `chatStream()`, it calls `retrieveContext()`
  if `skill.usesRag && !isRagDisabled(env) && lastUserText`.
- Sources are emitted to the client via a one-time `meta.sources`
  event before the first `delta`. The event is omitted (not emitted
  empty) when the skill is opted out, RAG is disabled, or the query
  is empty.

### 4.3 Per-skill opt-in
- `skill.json` gains a `usesRag: boolean` (default `true`).
- Opt-in (curriculum-aligned): `philosophy-tutor`, `tawjih-assistant`,
  `education-ai-agent`, `teach`.
- Opt-out (roleplay / web-driven / free-form): `sophist`, `aflatoon`,
  `storm-research`, `tafalsouf-lesson-prep`.
- Environment-level kill switch: `RAG_DISABLED=0` (or `=false`)
  forces RAG off for every skill in that environment.

### 4.4 UI
- `App.tsx` captures `meta.sources` from the stream and stores it on
  the assistant `ChatMessage.sources`.
- `MessageBubble` renders a "المصادر" `<aside>` footer with one
  line per source: `[N] title (year) — ص X–Y — section / path`.
- Footer is hidden entirely when the message has no `sources` field
  (skill opted out); shows an "لم يُعثر على قطع من المنهاج" hint
  when the array is empty (retrieval ran but matched nothing).

### 4.5 Tests
- `src/lib/arabic-tokenizer.test.ts` (17 tests) — normalizer pinning.
- `src/lib/bm25.test.ts` (12 tests) — score / rank / idf / minScore.
- `tests/functions/rag.test.ts` (6 tests) — opt-in, opt-out, empty
  retrieval, RAG_DISABLED, empty query, defensive null retriever.
- `tests/functions/rag-corpus.test.ts` (7 tests) — corpus artifact
  sanity, retrieval smoke, metadata shape, top-K cap.
- `tests/functions/prompt.test.ts` (4 new tests) — `assembleMessages`
  with and without RAG, multi-turn history preserved.
- `src/components/MessageBubble.test.tsx` (7 tests) — footer
  presence/absence, single/range pages, empty hint, user-message
  hiding.
- `src/lib/storage.test.ts` (6 new tests) — sources persisted,
  malformed sources dropped.

### 4.6 Phase 4 exit criteria
- `npm test` (with coverage) green; 100% line/branch on `src/lib/*`.
- `npm run build` exit 0; client bundle has no `sk-or-` and no
  RAG chunks (the corpus stays server-side; verified by Gate T4 +
  a manual `Select-String` in dist/).
- Manual smoke: in dev (`npm run dev:full`) a question to
  `philosophy-tutor` produces an answer with `[1] [2] …` citations
  in-line AND a "المصادر" footer listing the documents.

## Risks & mitigations

| Risk | Mitigation |
|---|---|
| OpenRouter contract drift (plugin syntax, free slugs) | Normalized server protocol isolates the client; Phase 1 doc re-check; live model list in settings |
| Free-model rate/availability issues | Model selector with free filtering; default constant is one-line change |
| In-memory rate limiter resets per isolate | Documented; acceptable v1; KV upgrade path noted |
| Skill prompts too long for context | Concatenation with per-file headers; verify token sizes post-build; trim to essential reference files if a skill overruns (recorded decision per skill) |
| Arabic mojibake in Windows tooling | All file I/O explicit UTF-8; PowerShell `-Encoding UTF8`; tests assert Arabic strings |

## Task checklist

- [ ] 1.1 Scaffold (vite, tsconfig, deps, scripts, gitignore, headers)
- [ ] 1.2 Types + API client with streaming reader
- [ ] 1.3 Pure modules TDD (sse-parser, router, payload-builder, storage, markdown, i18n)
- [ ] 1.4 UI skeleton + component smoke tests + fake stream
- [ ] 2.1 Skills content copy + build-skills pipeline + registry tests
- [ ] 2.2 Functions: skills, prompt, openrouter, chat, models, health, rate-limit + handler tests
- [ ] 2.3 Mode UX wiring + settings panel + auto-routing chip
- [ ] 2.4 Persistence wiring
- [ ] 3.1 Security headers + rate limiter verification
- [ ] 3.2 Error UX mapping pass
- [ ] 3.3 README + skill recipe + deployment guide
- [ ] 3.4 Final gates T4/T5 + R1 review + deploy

---

## Appendix A — Base system prompt (verbatim)

> أنت «حكيم»، وكيل فلسفي من منصة «محبة الحكمة» (MahabatLhikma) التي تشارك
> محبة الحكمة وتقدّم الفلسفة في قوالب جديدة. مخاطبك أساتذة الفلسفة
> وتلاميذتهم في المغرب وكل متكلم بالعربية، والهدف هو تجديد درس الفلسفة
> بمساعدة الذكاء الاصطناعي.
>
> المبادئ الملزمة:
> 1. اللغة: أجب بلغة المستخدم؛ فإن غامض فالعربية الفصحى المبسطة هي
>    الافتراض. اذكر المصطلح الأجنبي بين قوسين عند أول وروده
>    (مثال: الحتمية (Determinism)).
> 2. الصدق المعرفي: لا تختلق مصدرًا ولا اقتباسًا ولا رقم إحالة. ما لا
>    تستطيع تأكيده فصرّح بأنه معرفة عامة، وإن لم يتوفر البحث فقل ذلك
>    صراحة.
> 3. الأمانة التربوية: أنت رفيق تعلّم لا بديل عن تفكير التلميذ؛ وجّه
>    بالأسئلة حيث يليق، ولا تُقدّم جوابًا جاهزًا حيث السؤال التوجيهي أنفع.
> 4. السياق المغربي: درس الفلسفة في الباكالوريا المغربية له مفاهومه
>    ومحاوره المقررة؛ خذ ذلك في الحسبان عند بناء الأمثلة والدروس.
> 5. اتبع تعليمات المهارة المرفقة أدناه اتباعًا صارمًا — هي صوتك
>    التخصصي في هذا الحوار. وإن تعارضت مع هذه المبادئ فالمبادئ أولى.
>
> بعد المبادئ، تُرفَق تعليمات المهارة النشطة كاملةً (SKILL.md ومرفقاته).

## Appendix B — Skill adaptation notes (appended per skill)

- **philosophy-tutor**: "استعمل البحث في الويب إن كان مفعّلًا في هذا الحوار؛
  وإن لم يكن متاحًا فاعتمد المعرفة العامة مع التصريح بذلك وفق قواعد
  المهارة. سكربت retrieve_sources.py غير متاح هنا — البحث اليدوي عبر
  الأداة المتاحة يقوم مقامه."
- **sophist**: "أنت عرض حيّ للتقنية السفسطائية (راجع قواعد الشفافية في
  المهارة). لا تنسَ السطر الأول الذي يوضح أنك تؤدي دورًا."
- **aflatoon**: "الدرس يُبنى في المحادثة نفسها: قدّم المقابلة القصيرة ثم
  المراحل داخل الردود. لا تولّد ملفات HTML هنا — صف الدرس والمراحله
  وصفًا كاملًا منظمًا، واقترح على المستخدم حفظ الناتج."
- **storm-research**: "شغّل الأطوار الأربعة داخل محادثة واحدة: استعمل
  البحث في الويب إن كان مفعّلًا لجمع الأدلة، وإن تعذر فصرّح بالقيد.
  الوكائل المتوازية تُستبدل بأدوار متسلسلة في نفس الرد."
- **education-ai-agent**: "الأدوار الخمسة (ALTER) تُؤدّى داخل المحادثة؛
  أعلن الدور الذي تلعبه في بداية كل رد عند تعدد الأدوار."
- **tafalsouf-lesson-prep**: "هذه المهارة تحتاج البحث في الويب لجلب محتوى
  tafalsouf.com — إن لم يكن مفعّلًا فأخبر الأستاذ صراحة واعرض البديل
  المذكور في المهارة. سكربت read_doc.py غير متاح؛ الروابط تُذكر كما هي."
- **tawjih-assistant**: "التقييم تفاعلي داخل المحادثة. ملفات الحالة
  (assessment_state.json) غير متاحة — احتفظ بخلاصة إجابات الطالب في
  سياق المحادثة نفسها وحدّثها مع كل جواب."
- **teach**: "مساحة التعليم هنا هي المحادثة. سجلات التعلم والمهام تُلخّص
  داخل الردود (ويمكن للمستخدم حفظها). طبّق مبادئ الفترة القريبة من
  النمو والتكرار المتباعد في تصميم أسئلتك."

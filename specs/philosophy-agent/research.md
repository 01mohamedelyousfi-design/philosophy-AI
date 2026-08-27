# Research — حكيم (Hakeem) Philosophy AI Agent

Each decision: **Decision / Rationale / Alternatives considered**.
Status labels: verified-by-doc (checked against live docs this turn) vs
knowledge-based (from model knowledge; verify at implementation time).

## D1 — Hosting: Cloudflare Pages + Pages Functions
- **Decision:** Static SPA served by Cloudflare Pages; API via Pages Functions
  (`functions/api/*.ts`), free tier (100k Function requests/day).
- **Rationale:** User-specified host; free tier comfortably covers a class of
  students; Functions keep the OpenRouter key server-side; `wrangler pages dev`
  gives a faithful local runtime.
- **Alternatives:** Workers single-deploy (more setup ceremony, same cost),
  Vercel/Netlify (not requested), client-only key (unacceptable security).
- **Status:** knowledge-based (stable platform behavior).

## D2 — Frontend: Vite + React + TypeScript, plain CSS with design tokens
- **Decision:** Vite `react-ts` template; vanilla CSS (RTL-first, CSS custom
  properties) instead of Tailwind; Arabic web fonts via Google Fonts link
  (Cairo/Tajawal with system fallbacks).
- **Rationale:** Best test tooling (Vitest + Testing Library) and typing;
  hand-rolled CSS avoids a build dependency for a one-page RTL app; matches
  clean-code minimal-dependency rule (C-4).
- **Alternatives:** Preact (smaller, less tooling familiarity), Svelte,
  no-framework vanilla (harder component testing), Tailwind (extra build
  complexity; the aflatoon skill's Tailwind usage is inside generated lesson
  HTML, unrelated to this app).
- **Status:** knowledge-based.

## D3 — OpenRouter integration contract
- **Decision:** Server-side proxy calls
  `POST https://openrouter.ai/api/v1/chat/completions` with
  `Authorization: Bearer $OPENROUTER_API_KEY`, recommended headers
  `HTTP-Referer` and `X-Title: Hakeem (MahabatLhikma)`, body
  `{model, messages, stream: true, plugins?}`. Web search toggle adds
  `plugins: [{ id: "web" }]`. Model list from `GET /api/v1/models` (public,
  no auth) proxied through `/api/models`.
- **Rationale:** OpenAI-compatible, stable, documented contract; the `web`
  plugin is the simplest supported way to give modes like tafalsouf live web
  access without building our own fetch pipeline.
- **Alternatives:** `:online` model suffix (older mechanism, plugin object is
  the documented path), client-direct calls with BYO key (worse UX for
  teachers, key leaks in shared machines), self-hosted search (out of scope).
- **Status:** knowledge-based — **implementation must re-verify against
  https://openrouter.ai/docs quickly during Phase 1** (a short doc check, not
  a research spiral). Treat "stream chunk shape" as
  `choices[0].delta.content` (OpenAI-compatible) with `data: [DONE]`
  terminator and ignorable `: comment` lines.

## D4 — Skill bundling: build-time markdown → JSON, server-side assembly
- **Decision:** Skill markdown files are copied into the repo under
  `skills/content/<skill-id>/`. A small build script
  (`scripts/build-skills.mjs`) concatenates each skill's files into one text
  bundle and emits `src/skills/generated/skills.generated.json` (metadata +
  full prompt text + adaptation note). Client registry shows cards; the
  Function imports the same generated JSON to assemble prompts at request
  time. No runtime filesystem reads anywhere.
- **Rationale:** Single source of truth; skills stay data; adding a skill =
  drop files + one registry entry (NFR-5); server import of a generated JSON
  is trivially bundled by wrangler.
- **Alternatives:** prompt text in client bundle and send per request
  (200KB×N traffic, lets clients tamper prompts), functions reading files at
  runtime (not available on Pages), hand-pasting skills into code
  (unmaintainable).
- **Status:** knowledge-based.

## D5 — Mode routing: pure heuristic router, client-side, unit-tested
- **Decision:** `src/lib/router.ts` — a pure function
  `selectMode(text: string, availableModes): ModeId` scoring Arabic + English
  trigger cues per skill (taken from each skill's own description), with
  philosophy-tutor as fallback. Explicit user selection always wins; auto mode
  shows the picked mode on the sent message.
- **Rationale:** Zero extra LLM calls (cost + latency); deterministic and
  unit-testable; skills' own descriptions already list strong trigger cues.
- **Alternatives:** LLM classifier call (cost, latency, failure mode),
  embeddings (overkill), server-only routing (harder to unit test, no
  benefit).
- **Status:** knowledge-based.

## D6 — Streaming protocol: normalized SSE from our Function
- **Decision:** The Function parses OpenRouter's SSE and re-emits a
  normalized, stable protocol to the browser:
  `data: {"delta":"..."}\n\n` per token chunk,
  optional `data: {"meta":{usage…}}` once, `data: {"error":"..."}\n\n` on
  failure, `data: [DONE]\n\n` at end. Client parser is tiny and decoupled from
  OpenRouter's wire format.
- **Rationale:** One place (server) absorbs upstream format changes; client
  stays dumb; both halves independently testable.
- **Alternatives:** pass-through upstream SSE (leaks format details into the
  client; mixed comment lines), WebSocket (unneeded complexity on Pages),
  JSON polling (no streaming).
- **Status:** knowledge-based.

## D7 — Testing: Vitest + Testing Library, mocked fetch for the Function
- **Decision:** Unit tests for pure modules (router, SSE parser, payload
  builder, rate limiter, prompt assembler, Markdown sanitizer); function
  handler tests with stubbed global fetch asserting URL/auth headers/stream
  passthrough/error mapping; component smoke tests (mode cards render, send
  flow with a fake stream, RTL attributes). Coverage targets: 100% of
  `src/lib/*`, handler paths ≥ 90%.
- **Rationale:** User-mandated test-guard discipline; pure-module architecture
  makes this cheap; no E2E framework in v1 (documented as future work).
- **Alternatives:** Playwright E2E now (Windows CI weight out of proportion),
  no tests (violates constitution), snapshot-heavy tests (brittle).
- **Status:** knowledge-based.

## D8 — Markdown rendering: markdown-it + DOMPurify
- **Decision:** Render assistant messages with markdown-it, sanitize the HTML
  with DOMPurify before injection; user messages rendered as plain text.
- **Rationale:** Philosophy answers need structure (headings, lists, tables
  for comparisons, links for sources); DOMPurify closes the XSS hole that
  raw model output into innerHTML would open.
- **Alternatives:** react-markdown (+rehype-sanitize) (fine, but heavier than
  the two tiny libs), no Markdown (unreadable long answers), custom regex
  renderer (dangerous).
- **Status:** knowledge-based.

## D9 — Persistence: localStorage only
- **Decision:** Conversation + settings in `localStorage` (versioned key
  `hakeem-state-v1`); "clear conversation" wipes it; no server storage.
- **Rationale:** v1 non-goal is accounts; localStorage survives reloads and
  cheaply serves one device; versioned key enables future migration.
- **Alternatives:** IndexedDB (overkill for one chat), server KV (needs
  binding + privacy policy), none (bad UX).
- **Status:** knowledge-based.

## D10 — Rate limiting: in-memory fixed window per IP
- **Decision:** Function keeps a `Map<ip, {count, windowStart}>`, 20
  requests/minute/IP, configurable via env; 429 with Arabic-safe JSON error.
- **Rationale:** Free abuse guard with zero infrastructure; documented caveat
  (per-isolate memory, resets on redeploy) is acceptable for v1.
- **Alternatives:** Cloudflare WAF rules (dashboard config, out of repo),
  KV-backed counters (needs binding; overkill), none (key burn risk).
- **Status:** knowledge-based.

## D11 — Default model
- **Decision:** `DEFAULT_MODEL = "deepseek/deepseek-chat-v3-0324:free"` in one
  exported constant; settings fetch the live model list so the default is
  editable without a code change; the settings panel labels free models.
- **Rationale:** Audience is cost-sensitive teachers; free slug availability
  shifts over time, so the live list + editable constant is the resilient
  pattern.
- **Status:** knowledge-based — verify the exact free slug during Phase 1 doc
  check (D3); if gone, pick any current `:free` slug from the live list.

## D12 — Base system prompt (authored; verbatim in
`skills/content/_base/system-prompt.md`)
- **Decision:** A concise Arabic system prompt establishes the حكيم persona
  (MahabatLhikma philosophy agent), intellectual honesty rules (no fabricated
  citations, admit gaps), Arabic-fuṣḥā-default language policy with
  user-language follow, Moroccan Bac context awareness, and the instruction to
  follow the appended active-skill instructions strictly.
- **Rationale:** The user explicitly asked for a system prompt; skill files
  assume a host persona, and the base prompt is that host.
- **Alternatives:** none (skills conflict without a host contract).
- **Status:** authored this turn; included in plan.md appendix A.

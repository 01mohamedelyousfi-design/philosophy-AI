# Feature Spec: حكيم (Hakeem) — Philosophy AI Agent for MahabatLhikma

## Summary

A single-page conversational AI agent, in Arabic (RTL), that lets teachers and
students of philosophy talk to a philosophy agent powered by the OpenRouter API.
The agent embeds the MahabatLhikma skill library (8 skills) as selectable
"modes", each with its own instructions loaded as part of the system prompt on
every request. Hosted free-tier on Cloudflare Pages (static SPA + Pages
Functions backend proxy so the API key never reaches the browser).

- **Product name:** حكيم (Hakeem)
- **Brand:** MahabatLhikma — «نشارك محبة الحكمة، الفلسفة في قوالب جديدة»
- **Primary audience:** Moroccan philosophy teachers and Baccalauréat students
  (Arabic-first; the agent answers in the user's language, defaulting to Arabic)

## Goals

1. Give teachers/students an always-available philosophy tutor, debate partner,
   lesson builder, and study planner in one chat interface.
2. Make the skill library usable by non-technical users: pick a mode card (or
   let auto-routing pick it), then chat.
3. Keep hosting cost at zero (Cloudflare Pages free tier) and protect the
   OpenRouter API key server-side.
4. Stream responses token-by-token for perceived speed.

## Non-goals (v1)

- No user accounts, no server-side database (conversation stored in browser
  localStorage only).
- No file generation/downloads (aflatoon HTML lessons are described in chat,
  not delivered as files — future work).
- No voice, no image generation, no RAG/indexing of tafalsouf.com beyond what
  the model can fetch with OpenRouter web search.
- No payment/subscription handling.

## Functional requirements

### FR-1 Chat interface
- FR-1.1 Single conversation view: message history, input box, send button,
  stop button (abort in-flight stream), clear-conversation button.
- FR-1.2 Full RTL Arabic UI; assistant answers rendered as sanitized Markdown
  (headings, lists, bold, links, tables, code blocks).
- FR-1.3 Responses stream incrementally (SSE) while generating.
- FR-1.4 Conversation history persists across page reloads (localStorage) and
  can be cleared.
- FR-1.5 Errors from the backend surface as readable Arabic messages in the
  chat area, never as raw JSON or English stack traces.

### FR-2 Skill modes (the heart of the agent)
- FR-2.1 Eight modes, one per bundled skill, plus an "auto" mode:
  | Mode | Skill | Purpose |
  |---|---|---|
  | المعلّم الفيلسوف | philosophy-tutor | Default tutor: citation-grounded answers, 4 teaching sub-modes |
  | السفسطائي | sophist | Live fallacy/eristic sparring partner |
  | بنّاء الدروس | aflatoon | Interactive personalized lesson builder |
  | بحث العاصفة | storm-research | Multi-perspective research briefing |
  | مخطط التعلّم | education-ai-agent | ALTER framework: curriculum, sources, tutoring, critique |
  | تحضير الدروس | tafalsouf-lesson-prep | Moroccan Bac lesson prep from tafalsouf.com (needs web search) |
  | مستشار التوجيه | tawjih-assistant | Post-bac orientation assessment |
  | التعلّم المنهجي | teach | Stateful teaching pedagogy (ZPD, spaced retrieval) |
  | تلقائي (auto) | — | Heuristic routing picks the best mode per message |
- FR-2.2 Mode selector: cards with Arabic name, one-line description, icon,
  and a details view explaining the mode, how to use it, and who it helps.
- FR-2.3 Selecting a mode applies that skill's full instructions to all
  subsequent requests until changed.
- FR-2.4 In auto mode, a pure client-side router function inspects the latest
  user message (Arabic + English trigger cues) and selects the mode; the chosen
  mode is shown in the UI and can be overridden manually.

### FR-3 Settings
- FR-3.1 Model selector: fetches the live model list from the backend proxy
  (OpenRouter /api/v1/models), searchable, plus a free-text override.
- FR-3.2 "Web search" toggle (off by default) that enables OpenRouter's web
  plugin server-side (needed for tafalsouf mode and current-events answers).
- FR-3.3 Settings persist in localStorage; sensible defaults work with zero
  configuration.

### FR-4 Backend proxy (Pages Functions)
- FR-4.1 `POST /api/chat` — accepts messages + selected skill + model + web
  toggle; assembles system prompt (base system prompt + active skill prompt);
  calls OpenRouter with the secret key; streams the normalized response back.
- FR-4.2 `GET /api/models` — proxies the OpenRouter public model list.
- FR-4.3 `GET /api/health` — liveness check reporting configured key presence
  (boolean only, never the key).
- FR-4.4 Basic per-IP rate limiting (in-memory fixed window).
- FR-4.5 The API key is read only from the server environment
  (`OPENROUTER_API_KEY`); it never appears in client code, client bundles, or
  client-visible network payloads.

## Non-functional requirements

- NFR-1 Hosting: Cloudflare Pages free tier; static assets + Functions; no
  other infrastructure.
- NFR-2 Performance: first streamed token within ~2s of OpenRouter TTFB;
  UI stays responsive during streaming.
- NFR-3 Security: server-side key only; Markdown sanitized against XSS;
  minimal CSP via `_headers`; no third-party scripts.
- NFR-4 Quality gates (project constitution): Clean Code + SOLID + DRY + KISS
  + YAGNI; pure logic extracted into unit-testable modules; all pure modules
  and the API handler covered by Vitest tests; `npm test` and `npm run build`
  must pass before delivery.
- NFR-5 Maintainability: skill content is data (markdown files bundled at
  build time), not code; adding a 9th skill = drop files + one registry entry.
- NFR-6 Mobile-responsive, works on school tablets and phones.

## Constraints

- C-1 Arabic RTL first-class; English strings only in code/logs, never in UI.
- C-2 The 8 skills' markdown lives in the repo; original zips stay untouched
  in `C:\Users\Pc\Desktop\mahabatlhikma\Skills` (read-only source).
- C-3 Python helper scripts inside skills are NOT bundled (no runtime); their
  behavior is adapted conversationally via a short adaptation note appended to
  each skill prompt.
- C-4 No dependency bloat: runtime deps limited to react, react-dom,
  markdown-it, dompurify.

## Acceptance criteria (high level)

- AC-1 `npm run build` produces `dist/` deployable to Cloudflare Pages.
- AC-2 `npm test` passes all Vitest suites (router, SSE parser, payload
  builder, rate limiter, function handler with mocked fetch, component smoke).
- AC-3 With a valid `OPENROUTER_API_KEY` in `.dev.vars`, `wrangler pages dev`
  serves the app locally and a chat round-trip streams a real answer for at
  least: auto mode, philosophy-tutor mode, and sophist mode.
- AC-4 The API key string appears nowhere in `dist/` (verifiable by grep).
- AC-5 Switching modes changes the agent's instructed behavior (observable in
  sophist vs tutor answers to the same question).

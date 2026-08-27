---
id: hakeem-constitution
summary: Quality gates for the حكيم (Hakeem) philosophy agent project.
source: user directives (clean-code-guard + test-guard skills, this session)
---

# Project Constitution — حكيم (Hakeem)

## Engineering principles

1. **Clean Code**: intention-revealing names; functions do one thing; no
   dead code, no commented-out code; errors handled at the right level with
   readable Arabic user messages; no magic values (constants exported).
2. **SOLID**: the SSE parser, mode router, prompt assembler, payload
   validator, rate limiter, and OpenRouter client are separate modules with
   single responsibilities, depending on injected behavior (e.g. `fetch`,
   `now()`) rather than globals — enabling unit tests without network.
3. **DRY**: OpenRouter request assembly, error mapping, and skill registry
   access each live in exactly one module; the client and server share the
   generated skills JSON as the single source of truth.
4. **KISS / YAGNI**: one page, three endpoints, no state library, no router
   library, no CSS framework, no accounts, no DB. Nothing is built for
   imagined future needs (v2 features live in the spec's non-goals).
5. **Pure core, thin shell**: all decision logic is pure and tested; React
   components render state; Functions orchestrate modules.

## Testing gates (mandatory)

- **Gate T1 — Pure modules**: 100% line/branch coverage of `src/lib/*`
  (router, SSE parser, payload builder/validator, sanitizer, storage) via
  unit tests including Arabic trigger-cue cases and malformed inputs.
- **Gate T2 — Function handler**: tests exercise every documented path of
  `POST /api/chat` (success stream with mocked upstream SSE, mid-stream
  upstream error, 400 validation, 405 method, 429 rate limit, 500 auth
  failure) plus `/api/models` (success, upstream failure fallback) and
  `/api/health`; upstream fetch is stubbed — no network in tests.
- **Gate T3 — Components**: Testing Library smoke tests for mode cards
  (render, select, details), chat send flow with a fake stream, and RTL
  attribute assertions (`dir="rtl"`, `lang="ar"`).
- **Gate T4 — Zero leaks**: a unit test greps the built bundle fixtures
  (or scans `dist/` when present) asserting the API key pattern and
  `sk-or-` prefix never appear in client output.
- **Gate T5 — Green before done**: `npm test` and `npm run build` must both
  exit 0 before any delivery claim.

## Review gates

- **Gate R1**: any change touching prompt assembly, API contracts, or the
  security boundary (key handling, headers, CSP) requires an explicit
  implementation review pass before delivery.
- **Gate R2**: dependency additions require justification against C-4
  (minimal deps) and must be direct dependencies of a shipped feature.

## Documentation gates

- **Gate D1**: README covers setup, local dev, tests, deployment, and secret
  configuration in both English and Arabic (short Arabic section fine).
- **Gate D2**: adding a skill is documented as a recipe (drop files + one
  registry entry + rebuild).

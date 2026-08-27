# API Contracts — حكيم (Hakeem)

Base URL (production): `https://<project>.pages.dev` — same origin as the SPA.
All endpoints are Pages Functions under `functions/api/`.

## POST /api/chat

Streams a philosophy-agent reply. The OpenRouter key, prompt assembly, and
upstream error mapping live exclusively here.

**Request** (`application/json`):

| Field | Type | Required | Rules |
|---|---|---|---|
| `messages` | `{role:"user"\|"assistant"\|"system", content:string}[]` | yes | 1–30 items, last is `user`, payload ≤ 128 KB |
| `modeId` | string | yes | must match a generated skill id or `auto` (server resolves `auto` → `philosophy-tutor` fallback routing is client-side; server treats `auto` as tutor) |
| `model` | string | no | ≤ 200 chars; default server constant |
| `webSearch` | boolean | no | default `false` |

**Responses**:

- `200 text/event-stream` — normalized SSE, `cache-control: no-store`:
  ```
  data: {"delta":"نص "}

  data: {"delta":"يزيد"}

  data: {"meta":{"model":"…","usage":{"prompt_tokens":123,"completion_tokens":456}}}

  data: [DONE]

  ```
  On mid-stream upstream failure: `data: {"error":"رسالة مفهومة"}` followed by
  `data: [DONE]`.
- `400 { "error": "…" }` — validation failure.
- `405 { "error": "…" }` — non-POST.
- `429 { "error": "…" }` — rate limited (20 req/min/IP).
- `500 { "error": "…" }` — upstream/auth failure mapped to a readable message.

## GET /api/models

Live model list for the settings screen.

**Response** `200`:
```json
{ "models": [ { "id": "deepseek/deepseek-chat-v3-0324:free", "name": "DeepSeek V3 (free)" } ] }
```
Failure: `200 { "models": [], "error": "…" }` (UI falls back to default).

## GET /api/health

**Response** `200 { "ok": true, "keyConfigured": true }` — `keyConfigured`
is a boolean; the key itself never crosses the wire.

## Security contract

- `OPENROUTER_API_KEY` exists only in Pages env vars / `.dev.vars`.
- Functions set `HTTP-Referer` and `X-Title` headers on upstream calls
  (OpenRouter app attribution).
- No CORS `*`: same-origin only.
- `_headers` ships a baseline CSP (`default-src 'self'`; Google Fonts
  allowances for style/font), `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`.

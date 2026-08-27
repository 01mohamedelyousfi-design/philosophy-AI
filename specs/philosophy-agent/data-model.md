# Data Model — حكيم (Hakeem)

All types live in `src/lib/types.ts` (client) and are mirrored in
`functions/api/_lib/types.ts` (server). The generated skills registry is a
build-time artifact consumed by both sides.

## Entities

### SkillMode (generated, read-only)
| Field | Type | Notes |
|---|---|---|
| `id` | `ModeId` string union | `auto`, `philosophy-tutor`, `sophist`, `aflatoon`, `storm-research`, `education-ai-agent`, `tafalsouf-lesson-prep`, `tawjih-assistant`, `teach` |
| `nameAr` | string | Arabic display name |
| `descriptionAr` | string | One-line card description |
| `helpAr` | string | Long explanation (what/how/who it helps) shown in details view |
| `promptText` | string | Full assembled skill instructions (base SKILL.md + bundled references, concatenated with file headers) |
| `adaptationNote` | string | Appended note adapting scripted/file/web-tool behaviors to chat context |
| `cues` | `string[]` | Arabic + English routing trigger cues (from the skill's own description) |
| `needsWeb` | boolean | Modes that really benefit from web search (tafalsouf, storm-research, tutor citation grounding) |

Validation: `id` non-empty and unique; `promptText` non-empty; generated file
fails the build on violation.

### ChatMessage
| Field | Type | Notes |
|---|---|---|
| `id` | string | `crypto.randomUUID()` |
| `role` | `"user" \| "assistant" \| "system"` | `system` reserved for future |
| `text` | string | Raw markdown (assistant) / plain text (user) |
| `modeId` | `ModeId` | Mode active when the message was produced (shown as a chip) |
| `createdAt` | number | epoch ms |
| `error` | `boolean` | Marks a backend error bubble (still user-readable Arabic) |
| `pending` | `boolean` | Transient: stream in flight (not persisted) |

### Settings
| Field | Type | Default |
|---|---|---|
| `model` | string | `DEFAULT_MODEL` constant |
| `webSearch` | boolean | `false` |
| `modeId` | `ModeId` | `"auto"` |

Persisted shape (localStorage `hakeem-state-v1`):
`{ version: 1, messages: ChatMessage[], settings: Settings }`.
Load validates version and shape; corrupt state resets to defaults (never
crashes the app).

### RateLimitEntry (server, in-memory only)
| Field | Type |
|---|---|
| `count` | number |
| `windowStart` | number (epoch ms) |

Map keyed by client IP. No persistence, no PII beyond ephemeral IP key.

## API payloads (wire contracts — see contracts/)

### POST /api/chat request body
```jsonc
{
  "messages": [{ "role": "user", "content": "..." }],   // trimmed history, ≤ 30 entries, each ≤ 24k chars
  "modeId": "sophist",                                   // required, must exist in registry
  "model": "deepseek/deepseek-chat-v3-0324:free",        // optional string, server applies default
  "webSearch": false                                      // optional boolean
}
```

### POST /api/chat response
Success: `200`, `content-type: text/event-stream`, normalized SSE
(`{"delta":"…"}` chunks, optional `{"meta":{…}}`, `{"error":"…"}` mid-stream
on upstream failure, `[DONE]` terminator).
Rejected: non-200 JSON `{ "error": "human-readable message" }` (Arabic-safe
string; no stack traces, no upstream echo).

### GET /api/models → `200 { "models": [{ "id": "…", "name": "…" }] }`
Trimmed projection of the upstream list; failure returns
`{ "models": [], "error": "…" }` so the UI can fall back to the default.

## State transitions

- Conversation: `empty → (user adds message) → streaming → (assistant done | error)`.
  During streaming the send button becomes a stop button (AbortController).
- Mode: user selection writes settings immediately; in auto mode each send
  resolves `selectMode(latestUserText)` and stamps the result on the outgoing
  user message and the assistant reply.
- Settings: any change persists immediately (debounced 300 ms).

## Validation rules (enforced server-side, mirrored client-side)

- `messages` non-empty array; last message role `user`; total payload ≤ 128 KB.
- `modeId ∈ registry`; unknown → 400.
- `model` ≤ 200 chars, no whitespace/newlines (defensive; it is only ever
  placed in a JSON string field toward OpenRouter).
- Rate limit: 20 req/min/IP → 429 `{ "error": "…" }`.

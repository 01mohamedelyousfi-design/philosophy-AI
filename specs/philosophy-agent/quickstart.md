# Quickstart — حكيم (Hakeem)

## Prerequisites

- Node.js ≥ 20 (built and verified on 22.22.0), npm ≥ 10.
- A free OpenRouter account and API key (https://openrouter.ai/keys). A free
  model works for evaluation.
- (For deployment) a Cloudflare account with Pages enabled.

## Local development

```powershell
cd "C:\Users\Pc\Desktop\philosophy AI"
npm install
Copy-Item .dev.vars.example .dev.vars   # then put your real key inside
# .dev.vars:  OPENROUTER_API_KEY=sk-or-v1-...
npm run dev                              # Vite (SPA) on :5173
npm run dev:full                         # wrangler pages dev → SPA + /api/* on :8788
```

- `npm run dev` proxies `/api/*` to a local wrangler instance started by
  `npm run dev:api` (or use `dev:full` for one command).
- Chat round-trip smoke test (needs the key): open http://localhost:8788,
  pick a mode, ask a philosophy question, watch the streamed answer.

## Tests

```powershell
npm test            # Vitest, single run (all unit + function + component tests)
npm run test:watch  # watch mode while developing
```

## Production build

```powershell
npm run build        # typecheck + vite build + skills bundle → dist/
npx wrangler pages deploy dist   # or: connect the repo in the CF dashboard
```

Set the production secret once:
`OPENROUTER_API_KEY` via the Pages dashboard (Settings → Environment
variables → Production), or
`npx wrangler pages secret put OPENROUTER_API_KEY --project-name <name>`.

## Verify the deployment

1. `https://<project>.pages.dev/api/health` → `{"ok":true,"keyConfigured":true}`
2. Send one message in auto mode → streamed answer.
3. Switch to السفسطائي mode, ask the same question → visibly different style.
4. View source / grep `dist/` for the key string → must be absent.

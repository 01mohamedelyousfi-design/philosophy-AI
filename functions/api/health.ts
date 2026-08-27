// GET /api/health — liveness check; reports key presence as a boolean only.

import type { PagesFunction } from '@cloudflare/workers-types';

import type { Env } from './_lib/types';

export async function handleHealth(_request: Request, env: Env): Promise<Response> {
  const keyConfigured =
    typeof env.OPENROUTER_API_KEY === 'string' && env.OPENROUTER_API_KEY.length > 0;
  return new Response(JSON.stringify({ ok: true, keyConfigured }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export const onRequestGet: PagesFunction<Env> = (context) =>
  handleHealth(context.request, context.env);

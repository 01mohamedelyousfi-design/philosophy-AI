// GET /api/models — proxy Alibaba Bailian's model list, trimmed and sorted.
//
// The Alibaba workspace's /models endpoint is auth-gated, so we forward the
// same `ALIBABA_API_KEY` we use for chat. (OpenRouter's was open; Bailian's
// isn't, which is why the call previously came back empty.)

import type { PagesFunction } from '@cloudflare/workers-types';

import type { Env } from './_lib/types';
import { ALIBABA_MODELS_URL } from './_lib/types';

export interface ModelsDeps {
  fetchImpl?: typeof fetch;
}

export async function handleModels(
  _request: Request,
  env: Env,
  deps: ModelsDeps = {},
): Promise<Response> {
  const fetchImpl = deps.fetchImpl ?? fetch;

  const apiKey = env.ALIBABA_API_KEY?.replace(/^[\s\uFEFF\u200B-\u200D\u2060]+/, '');
  const headers: Record<string, string> = {};
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  try {
    const res = await fetchImpl(ALIBABA_MODELS_URL, { method: 'GET', headers });
    if (!res.ok) throw new Error(`upstream ${res.status}`);
    const data: unknown = await res.json();
    return json({ models: normalizeModels(data) });
  } catch {
    return json({ models: [], error: 'تعذر جلب قائمة الموديلات' });
  }
}

function normalizeModels(data: unknown): { id: string; name: string }[] {
  if (!isRecord(data) || !Array.isArray(data.data)) return [];

  const models: { id: string; name: string }[] = [];
  for (const item of data.data) {
    if (isRecord(item) && typeof item.id === 'string') {
      models.push({ id: item.id, name: typeof item.name === 'string' ? item.name : item.id });
    }
  }
  models.sort((a, b) => a.name.localeCompare(b.name));
  return models;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export const onRequestGet: PagesFunction<Env> = (context) =>
  handleModels(context.request, context.env);

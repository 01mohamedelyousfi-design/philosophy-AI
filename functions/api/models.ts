// GET /api/models — proxy OpenRouter's public model list, trimmed and sorted.

import type { PagesFunction } from '@cloudflare/workers-types';

import type { Env } from './_lib/types';
import { OPENROUTER_MODELS_URL } from './_lib/types';

export interface ModelsDeps {
  fetchImpl?: typeof fetch;
}

export async function handleModels(
  _request: Request,
  _env: Env,
  deps: ModelsDeps = {},
): Promise<Response> {
  const fetchImpl = deps.fetchImpl ?? fetch;

  try {
    const res = await fetchImpl(OPENROUTER_MODELS_URL, { method: 'GET' });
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

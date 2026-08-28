// POST /api/chat — validate, rate-limit, assemble prompt, stream a reply.
//
// The OpenRouter key, prompt assembly, and upstream error mapping live here
// (and in _lib) exclusively; the key never reaches the client.

import type { PagesFunction } from '@cloudflare/workers-types';

import type { Env, WireMessage } from './_lib/types';
import { DEFAULT_RATE_LIMIT_PER_MIN, DEV_REFERER, MAX_PAYLOAD_BYTES } from './_lib/types';
import { getSkillIds } from './_lib/skills';
import { assembleSystemPrompt } from './_lib/prompt';
import { chatStream } from './_lib/openrouter';
import { createRateLimiter, extractClientIp, type RateLimiter } from './_lib/rate-limit';
import { validateChatRequest } from './_lib/validate';
import { DONE_MARKER, serializeEvent } from './_lib/sse';

const NO_KEY_MESSAGE = 'مفتاح OpenRouter غير مهيأ. أضف OPENROUTER_API_KEY في إعدادات النشر ثم أعد المحاولة.';
const GENERIC_ERROR_MESSAGE = 'حدث خطأ غير متوقع أثناء توليد الرد. حاول مرة أخرى.';

const limiters = new Map<number, RateLimiter>();

function getLimiter(perMin: number): RateLimiter {
  let limiter = limiters.get(perMin);
  if (!limiter) {
    limiter = createRateLimiter({ limitPerMin: perMin });
    limiters.set(perMin, limiter);
  }
  return limiter;
}

export interface ChatDeps {
  fetchImpl?: typeof fetch;
  limiter?: RateLimiter;
}

export async function handleChat(
  request: Request,
  env: Env,
  deps: ChatDeps = {},
): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonError(405, 'الطريقة غير مدعومة. استخدم POST.');
  }

  const perMin = parseEnvInt(env.RATE_LIMIT_PER_MIN, DEFAULT_RATE_LIMIT_PER_MIN);
  const limiter = deps.limiter ?? getLimiter(perMin);
  if (!limiter.check(extractClientIp(request))) {
    return jsonError(429, 'طلبات كثيرة جدًا. انتظر قليلًا ثم حاول.');
  }

  const rawText = await request.text();
  if (new TextEncoder().encode(rawText).length > MAX_PAYLOAD_BYTES) {
    return jsonError(400, 'حجم الطلب أكبر من الحد المسموح.');
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return jsonError(400, 'نص الطلب ليس JSON صالحًا.');
  }

  const result = validateChatRequest(body, new Set(getSkillIds()));
  if (!result.ok) {
    return jsonError(400, result.error);
  }

  const value = result.value;
  const modeId = value.modeId === 'auto' ? 'philosophy-tutor' : value.modeId;

  const apiKey = env.OPENROUTER_API_KEY?.replace(/^\uFEFF/, '');
  if (!apiKey || apiKey.length === 0) {
    return jsonError(500, NO_KEY_MESSAGE);
  }

  const systemPrompt = assembleSystemPrompt(modeId);
  const messages: WireMessage[] = [{ role: 'system', content: systemPrompt }, ...value.messages];

  const events = chatStream({
    apiKey,
    model: value.model,
    messages,
    webSearch: value.webSearch,
    referer: resolveReferer(request, env),
    fetchImpl: deps.fetchImpl,
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of events) {
          controller.enqueue(encoder.encode(serializeEvent(event)));
        }
      } catch {
        controller.enqueue(encoder.encode(serializeEvent({ type: 'error', message: GENERIC_ERROR_MESSAGE })));
      } finally {
        controller.enqueue(encoder.encode(DONE_MARKER));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function resolveReferer(request: Request, env: Env): string {
  if (env.APP_URL) return env.APP_URL;
  const referer = request.headers.get('Referer');
  if (referer) return referer;
  return DEV_REFERER;
}

function parseEnvInt(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function jsonError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export const onRequestPost: PagesFunction<Env> = (context) =>
  handleChat(context.request, context.env);

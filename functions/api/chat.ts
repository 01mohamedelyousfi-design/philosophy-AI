// POST /api/chat — validate, rate-limit, retrieve RAG context (opt-in),
// assemble prompt, stream a reply.
//
// The Alibaba Bailian (DashScope) key, prompt assembly, RAG retrieval, and
// upstream error mapping live here (and in _lib) exclusively; the key never
// reaches the client.

import type { PagesFunction } from '@cloudflare/workers-types';

import type { Env, WireMessage } from './_lib/types';
import { DEFAULT_RATE_LIMIT_PER_MIN, MAX_PAYLOAD_BYTES } from './_lib/types';
import { getSkill, getSkillIds } from './_lib/skills';
import { assembleMessages } from './_lib/prompt';
import { retrieveContext, type RetrievedContext } from './_lib/rag-corpus';
import { chatStream } from './_lib/alibaba';
import { createRateLimiter, extractClientIp, type RateLimiter } from './_lib/rate-limit';
import { validateChatRequest } from './_lib/validate';
import { DONE_MARKER, serializeEvent } from './_lib/sse';

const NO_KEY_MESSAGE = 'مفتاح Alibaba غير مهيأ. أضف ALIBABA_API_KEY في إعدادات النشر ثم أعد المحاولة.';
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
  /** Inject retrieval for tests so we don't depend on the live corpus. */
  retrieve?: (query: string) => RetrievedContext;
}

function defaultRetrieve(query: string): RetrievedContext {
  return retrieveContext(query);
}

function isRagDisabled(env: Env): boolean {
  const flag = env.RAG_DISABLED;
  if (flag === undefined) return false;
  return flag === '0' || flag.toLowerCase() === 'false';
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
  const skill = getSkill(modeId);
  if (!skill) {
    // validateChatRequest guards this for non-auto ids; auto is resolved here.
    return jsonError(400, 'وضع غير معروف.');
  }

  // Strip any leading BOMs and whitespace. The secret can pick up multiple
  // BOMs (U+FEFF) when piped through shells, and Alibaba rejects the key
  // outright if it carries leading invisible characters.
  const apiKey = env.ALIBABA_API_KEY?.replace(/^[\s\uFEFF\u200B-\u200D\u2060]+/, '');
  if (!apiKey || apiKey.length === 0) {
    return jsonError(500, NO_KEY_MESSAGE);
  }

  // RAG retrieval: opt-in via the skill's `usesRag` flag (skill.json);
  // opt-out for the whole environment with RAG_DISABLED. Always run
  // synchronously (BM25 is in-memory, sub-millisecond) so the user sees
  // the sources in the same response as the answer.
  const retrieve = deps.retrieve ?? defaultRetrieve;
  const ragEligible = skill.usesRag && !isRagDisabled(env);
  const lastUserText = lastUserMessageText(value.messages);
  // Three states:
  //   - skipped: skill opted out OR there is no user text to query
  //   - ran-found:  retrieval produced at least one source
  //   - ran-empty:  retrieval produced no sources
  const retrieval: RetrievedContext | 'skipped' =
    !ragEligible || !lastUserText ? 'skipped' : retrieve(lastUserText);
  const retrievalSources = retrieval === 'skipped' ? [] : retrieval.sources;

  const messages: WireMessage[] = assembleMessages(modeId, value.messages, {
    sources: retrievalSources,
  });

  const events = chatStream({
    apiKey,
    model: value.model,
    messages,
    webSearch: value.webSearch,
    fetchImpl: deps.fetchImpl,
  });

  const encoder = new TextEncoder();
  // Only emit a sources meta event when retrieval actually ran. The
  // "skipped" case (skill opted out / RAG_DISABLED / no user text) is
  // signaled by the absence of the event so the client doesn't show a
  // misleading "no sources" footer for opt-out skills.
  const sourcesMeta =
    retrieval !== 'skipped' && retrieval.sources.length > 0
      ? serializeEvent({ type: 'meta', meta: { sources: retrieval.sources } })
      : null;
  const emptyMeta =
    retrieval !== 'skipped' && retrieval.sources.length === 0
      ? serializeEvent({ type: 'meta', meta: { sources: [] } })
      : null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        if (sourcesMeta) controller.enqueue(encoder.encode(sourcesMeta));
        else if (emptyMeta) controller.enqueue(encoder.encode(emptyMeta));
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

function lastUserMessageText(messages: WireMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role === 'user') return messages[i]!.content;
  }
  return '';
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

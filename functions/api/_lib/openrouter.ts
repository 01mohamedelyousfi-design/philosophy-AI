// OpenRouter client (injected fetch for testability).
//
// `chatStream` calls the chat-completions endpoint with the secret key and
// re-emits a normalized async iterable. Upstream failures (HTTP errors,
// mid-stream error JSON, network faults) are mapped to readable Arabic
// messages here so the handler never exposes upstream internals.

import { OPENROUTER_CHAT_URL, X_TITLE } from './types';
import type { ChatStreamEvent, WireMessage } from './types';
import { parseUpstreamStream } from './sse';

export interface ChatStreamParams {
  apiKey: string;
  model: string;
  messages: WireMessage[];
  webSearch: boolean;
  referer: string;
  fetchImpl?: typeof fetch;
}

export const UPSTREAM_ERRORS = {
  unauthorized: 'مفتاح OpenRouter غير صالح أو منتهي الصلاحية. تحقق من قيمة OPENROUTER_API_KEY (مفتاح key).',
  payment: 'رصيد OpenRouter غير كافٍ. أضف رصيدًا (credits) إلى حسابك ثم أعد المحاولة.',
  rateLimited: 'طلبات كثيرة جدًا إلى OpenRouter. أبطئ قليلًا ثم حاول.',
  modelUnavailable:
    'النموذج المطلوب غير متاح حاليًا على OpenRouter. اختر نموذجًا آخر من الإعدادات ثم أعد المحاولة.',
  server: 'تعطل مؤقت في خدمة OpenRouter. حاول لاحقًا.',
  network: 'تعذر الاتصال بخدمة OpenRouter. تحقق من الشبكة وحاول لاحقًا.',
  unknown: 'حدث خطأ غير متوقع من خدمة OpenRouter.',
} as const;

export type UpstreamStatus = number | 'network' | 'empty';

export function mapUpstreamError(status: UpstreamStatus): string {
  switch (status) {
    case 401:
      return UPSTREAM_ERRORS.unauthorized;
    case 402:
      return UPSTREAM_ERRORS.payment;
    case 429:
      return UPSTREAM_ERRORS.rateLimited;
    case 'network':
      return UPSTREAM_ERRORS.network;
    case 'empty':
      return UPSTREAM_ERRORS.unknown;
    default:
      if (typeof status === 'number' && status >= 500) return UPSTREAM_ERRORS.server;
      return UPSTREAM_ERRORS.unknown;
  }
}

// OpenRouter signals an unusable model with 400/404 and phrasings like
// "No endpoints found matching your query" / "not a valid model ID".
const MODEL_ERROR_PATTERN =
  /no endpoints|not a valid model|model (not found|unavailable|does not exist)|no allowed providers|not a valid model id/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Extract the human-readable `error.message` from an OpenRouter error body. */
export async function extractUpstreamErrorDetail(res: Response): Promise<string | null> {
  try {
    const text = await res.text();
    if (!text) return null;
    const parsed: unknown = JSON.parse(text);
    if (!isRecord(parsed)) return null;
    const err = parsed.error;
    if (typeof err === 'string') return err;
    if (isRecord(err) && typeof err.message === 'string') return err.message;
    return null;
  } catch {
    return null;
  }
}

function truncate(text: string, max = 200): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

function errorEvent(status: number, detail: string | null): ChatStreamEvent {
  let base = mapUpstreamError(status);
  if ((status === 400 || status === 404) && detail && MODEL_ERROR_PATTERN.test(detail)) {
    base = UPSTREAM_ERRORS.modelUnavailable;
  }
  if (detail) {
    return { type: 'error', message: `${base} (تفاصيل OpenRouter: ${truncate(detail)})` };
  }
  return { type: 'error', message: base };
}

export async function* chatStream(params: ChatStreamParams): AsyncGenerator<ChatStreamEvent> {
  const { apiKey, model, messages, webSearch, referer } = params;
  const fetchImpl = params.fetchImpl ?? fetch;

  const body: Record<string, unknown> = {
    model,
    messages,
    stream: true,
  };
  if (webSearch) {
    body.plugins = [{ id: 'web' }];
  }

  let res: Response;
  try {
    res = await fetchImpl(OPENROUTER_CHAT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': referer,
        'X-Title': X_TITLE,
      },
      body: JSON.stringify(body),
    });
  } catch {
    yield { type: 'error', message: mapUpstreamError('network') };
    return;
  }

  if (!res.ok) {
    const detail = await extractUpstreamErrorDetail(res);
    yield errorEvent(res.status, detail);
    return;
  }

  if (!res.body) {
    yield { type: 'error', message: mapUpstreamError('empty') };
    return;
  }

  for await (const event of parseUpstreamStream(res.body)) {
    if (event.type === 'done') return; // upstream stream finished
    yield event;
  }
}

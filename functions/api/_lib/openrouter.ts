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
    yield { type: 'error', message: mapUpstreamError(res.status) };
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

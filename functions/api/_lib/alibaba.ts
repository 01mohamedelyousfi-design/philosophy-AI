// Alibaba Cloud Bailian (DashScope) client, OpenAI-compatible mode.
//
// `chatStream` calls the chat-completions endpoint with the secret key and
// re-emits a normalized async iterable. Upstream failures (HTTP errors,
// mid-stream error JSON, network faults) are mapped to readable Arabic
// messages here so the handler never exposes upstream internals.
//
// Bailian supports the OpenAI chat-completions schema directly, so the wire
// body is the same as before. The differences from OpenRouter are:
//   - No `HTTP-Referer` / `X-Title` attribution headers.
//   - Web search is enabled via `enable_search: true` at the top level
//     (DashScope extension to the OpenAI-compatible schema) instead of
//     OpenRouter's `plugins: [{ id: 'web' }]`.

import { ALIBABA_CHAT_URL } from './types';
import type { ChatStreamEvent, WireMessage } from './types';
import { parseUpstreamStream } from './sse';

export interface ChatStreamParams {
  apiKey: string;
  model: string;
  messages: WireMessage[];
  webSearch: boolean;
  fetchImpl?: typeof fetch;
}

export const UPSTREAM_ERRORS = {
  unauthorized:
    'مفتاح Alibaba غير صالح أو منتهي الصلاحية. تحقق من قيمة ALIBABA_API_KEY.',
  payment: 'رصيد Alibaba غير كافٍ. اشحن حسابك في Bailian ثم أعد المحاولة.',
  rateLimited: 'طلبات كثيرة جدًا إلى Alibaba. أبطئ قليلًا ثم حاول.',
  modelUnavailable:
    'النموذج المطلوب غير متاح على Alibaba Bailian. اختر نموذجًا آخر (مثل qwen-plus أو qwen-max) ثم أعد المحاولة.',
  server: 'تعطل مؤقت في خدمة Alibaba. حاول لاحقًا.',
  network: 'تعذر الاتصال بخدمة Alibaba. تحقق من الشبكة وحاول لاحقًا.',
  unknown: 'حدث خطأ غير متوقع من خدمة Alibaba.',
} as const;

export type UpstreamStatus = number | 'network' | 'empty';

export function mapUpstreamError(status: UpstreamStatus): string {
  switch (status) {
    case 401:
      return UPSTREAM_ERRORS.unauthorized;
    case 402:
    case 403:
      // Bailian reports an exhausted free quota / unpaid account as 403
      // `insufficient_quota` rather than 402.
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

// Bailian surfaces an unusable model with 400 / 404 and phrasings like
// "model not found", "InvalidParameter: model", or "module not found".
const MODEL_ERROR_PATTERN =
  /model not found|invalid model|module not found|model does not exist|unknown model/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Extract the human-readable `error.message` from a Bailian error body. */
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
    return { type: 'error', message: `${base} (تفاصيل Alibaba: ${truncate(detail)})` };
  }
  return { type: 'error', message: base };
}

export async function* chatStream(params: ChatStreamParams): AsyncGenerator<ChatStreamEvent> {
  const { apiKey, model, messages, webSearch } = params;
  const fetchImpl = params.fetchImpl ?? fetch;

  const body: Record<string, unknown> = {
    model,
    messages,
    stream: true,
  };
  if (webSearch) {
    body.enable_search = true;
  }

  let res: Response;
  try {
    res = await fetchImpl(ALIBABA_CHAT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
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

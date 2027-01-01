// Typed fetch wrappers for the three backend endpoints.
//
// `streamChat` returns an async iterable of normalized stream events; the
// upstream Alibaba Bailian wire format never reaches the browser (see D6). A
// local fake-stream generator replaces the network when VITE_FAKE_STREAM=1,
// so the UI and component tests run without a key.

import { parseSSE } from './sse-parser';
import type { ChatRequestPayload, StreamEvent } from './types';

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface ModelsResponse {
  models: { id: string; name: string }[];
  error?: string;
}

export interface HealthResponse {
  ok: boolean;
  keyConfigured: boolean;
}

export interface ClientDeps {
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  fakeStream?: boolean;
  signal?: AbortSignal;
}

const FAKE_REPLY =
  'هذا رد تجريبي من وضع المحاكاة: يعمل حكيم دون اتصال فعلي بخدمة Alibaba. ' +
  'جرّب إضافة مفتاح حقيقي لتحصل على أجوبة حية.';

async function* readFakeStream(signal?: AbortSignal): AsyncGenerator<StreamEvent> {
  for (const word of FAKE_REPLY.split(' ')) {
    if (signal?.aborted) return;
    yield { type: 'delta', text: `${word} ` };
  }
  yield { type: 'done' };
}

async function* decodeStream(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      yield decoder.decode(value, { stream: true });
    }
    // Final flush (may be an empty string — harmless for the SSE parser).
    yield decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const data: unknown = await res.json();
    if (isRecord(data) && typeof data.error === 'string' && data.error.length > 0) {
      return data.error;
    }
  } catch {
    // Non-JSON error body — fall through to a generic status message.
  }
  return `HTTP ${res.status}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function streamChat(
  payload: ChatRequestPayload,
  deps: ClientDeps = {},
): Promise<AsyncGenerator<StreamEvent>> {
  if (deps.fakeStream) {
    return Promise.resolve(readFakeStream(deps.signal));
  }

  const fetchImpl = deps.fetchImpl ?? fetch;
  const baseUrl = deps.baseUrl ?? '';

  return (async () => {
    const res = await fetchImpl(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: deps.signal,
    });

    if (!res.ok) {
      const message = await readErrorMessage(res);
      throw new ApiError(message, res.status);
    }
    if (!res.body) {
      throw new ApiError('response-without-body', 500);
    }

    return parseSSE(decodeStream(res.body));
  })();
}

export async function getModels(deps: ClientDeps = {}): Promise<ModelsResponse> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const baseUrl = deps.baseUrl ?? '';

  try {
    const res = await fetchImpl(`${baseUrl}/api/models`);
    if (!res.ok) {
      return { models: [], error: 'تعذر جلب قائمة الموديلات' };
    }
    return (await res.json()) as ModelsResponse;
  } catch {
    return { models: [], error: 'تعذر جلب قائمة الموديلات' };
  }
}

export async function getHealth(deps: ClientDeps = {}): Promise<HealthResponse> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const baseUrl = deps.baseUrl ?? '';

  try {
    const res = await fetchImpl(`${baseUrl}/api/health`);
    if (!res.ok) {
      return { ok: false, keyConfigured: false };
    }
    const data = (await res.json()) as HealthResponse;
    return { ok: data.ok === true, keyConfigured: data.keyConfigured === true };
  } catch {
    return { ok: false, keyConfigured: false };
  }
}

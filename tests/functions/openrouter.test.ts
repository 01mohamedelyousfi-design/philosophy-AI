import { describe, expect, it, vi } from 'vitest';

import {
  chatStream,
  mapUpstreamError,
  UPSTREAM_ERRORS,
} from '../../functions/api/_lib/openrouter';
import type { ChatStreamEvent } from '../../functions/api/_lib/types';

function upstreamResponse(text: string): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(text));
      controller.close();
    },
  });
  return new Response(stream, { status: 200 });
}

async function collect(iterable: AsyncIterable<ChatStreamEvent>): Promise<ChatStreamEvent[]> {
  const out: ChatStreamEvent[] = [];
  for await (const event of iterable) out.push(event);
  return out;
}

const params = {
  apiKey: 'sk-test',
  model: 'm',
  messages: [{ role: 'user', content: 'hi' } as const],
  webSearch: false,
  referer: 'http://localhost:8788',
};

describe('mapUpstreamError', () => {
  it('maps known statuses and fallbacks', () => {
    expect(mapUpstreamError(401)).toBe(UPSTREAM_ERRORS.unauthorized);
    expect(mapUpstreamError(402)).toBe(UPSTREAM_ERRORS.payment);
    expect(mapUpstreamError(429)).toBe(UPSTREAM_ERRORS.rateLimited);
    expect(mapUpstreamError(500)).toBe(UPSTREAM_ERRORS.server);
    expect(mapUpstreamError(503)).toBe(UPSTREAM_ERRORS.server);
    expect(mapUpstreamError('network')).toBe(UPSTREAM_ERRORS.network);
    expect(mapUpstreamError('empty')).toBe(UPSTREAM_ERRORS.unknown);
    expect(mapUpstreamError(400)).toBe(UPSTREAM_ERRORS.unknown);
  });
});

describe('chatStream', () => {
  it('streams deltas and meta, stopping at [DONE]', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      upstreamResponse(
        'data: {"choices":[{"delta":{"content":"أ"}}]}\n\ndata: {"model":"m","usage":{"prompt_tokens":1}}\n\ndata: [DONE]\n\n',
      ),
    );
    const events = await collect(chatStream({ ...params, fetchImpl }));
    expect(events).toEqual([
      { type: 'delta', text: 'أ' },
      { type: 'meta', meta: { model: 'm', usage: { prompt_tokens: 1 } } },
    ]);
  });

  it('includes the web plugin when requested', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      upstreamResponse('data: [DONE]\n\n'),
    );
    await collect(chatStream({ ...params, webSearch: true, fetchImpl }));
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(init.body as string);
    expect(body.plugins).toEqual([{ id: 'web' }]);
  });

  it('sends the key and attribution headers', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(upstreamResponse('data: [DONE]\n\n'));
    await collect(chatStream({ ...params, fetchImpl }));
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer sk-test');
    expect((init.headers as Record<string, string>)['HTTP-Referer']).toBe('http://localhost:8788');
    expect((init.headers as Record<string, string>)['X-Title']).toBe('Hakeem (MahabatLhikma)');
  });

  it('maps a 401 upstream response to an error event', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }));
    const events = await collect(chatStream({ ...params, fetchImpl }));
    expect(events).toEqual([{ type: 'error', message: UPSTREAM_ERRORS.unauthorized }]);
  });

  it('maps a 402 upstream response to an error event', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{}', { status: 402 }));
    const events = await collect(chatStream({ ...params, fetchImpl }));
    expect(events).toEqual([{ type: 'error', message: UPSTREAM_ERRORS.payment }]);
  });

  it('maps a 429 upstream response to an error event', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{}', { status: 429 }));
    const events = await collect(chatStream({ ...params, fetchImpl }));
    expect(events).toEqual([{ type: 'error', message: UPSTREAM_ERRORS.rateLimited }]);
  });

  it('maps a 500 upstream response to an error event', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{}', { status: 500 }));
    const events = await collect(chatStream({ ...params, fetchImpl }));
    expect(events).toEqual([{ type: 'error', message: UPSTREAM_ERRORS.server }]);
  });

  it('maps a network failure to an error event', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('network down'));
    const events = await collect(chatStream({ ...params, fetchImpl }));
    expect(events).toEqual([{ type: 'error', message: UPSTREAM_ERRORS.network }]);
  });

  it('maps an empty ok body to an error event', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    const events = await collect(chatStream({ ...params, fetchImpl }));
    expect(events).toEqual([{ type: 'error', message: UPSTREAM_ERRORS.unknown }]);
  });

  it('maps a 400 model error to the model-unavailable message with upstream detail', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: { message: 'No endpoints found matching your query.' } }),
        { status: 400 },
      ),
    );
    const events = await collect(chatStream({ ...params, fetchImpl }));
    expect(events).toEqual([
      {
        type: 'error',
        message: `${UPSTREAM_ERRORS.modelUnavailable} (تفاصيل OpenRouter: No endpoints found matching your query.)`,
      },
    ]);
  });

  it('appends upstream detail to a non-model 400 error', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Invalid stream parameter.' } }), {
        status: 400,
      }),
    );
    const events = await collect(chatStream({ ...params, fetchImpl }));
    expect(events).toEqual([
      {
        type: 'error',
        message: `${UPSTREAM_ERRORS.unknown} (تفاصيل OpenRouter: Invalid stream parameter.)`,
      },
    ]);
  });

  it('keeps known status messages when the body is unparseable', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('<html>oops</html>', { status: 400 }));
    const events = await collect(chatStream({ ...params, fetchImpl }));
    expect(events).toEqual([{ type: 'error', message: UPSTREAM_ERRORS.unknown }]);
  });
});

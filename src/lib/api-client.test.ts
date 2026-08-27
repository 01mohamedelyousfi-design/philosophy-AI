import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError, getHealth, getModels, streamChat } from './api-client';
import type { ChatRequestPayload, StreamEvent } from './types';

function sseResponse(text: string): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(text));
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

async function collect(iterable: AsyncIterable<StreamEvent>): Promise<StreamEvent[]> {
  const out: StreamEvent[] = [];
  for await (const event of iterable) out.push(event);
  return out;
}

const payload: ChatRequestPayload = {
  messages: [{ role: 'user', content: 'ما الحقيقة؟' }],
  modeId: 'philosophy-tutor',
};

describe('streamChat (fake stream)', () => {
  it('streams Arabic delta chunks then done', async () => {
    const events = await collect(await streamChat(payload, { fakeStream: true }));
    expect(events.filter((e) => e.type === 'delta').length).toBeGreaterThan(0);
    expect(events.at(-1)).toEqual({ type: 'done' });
  });

  it('stops immediately with an already-aborted signal', async () => {
    const controller = new AbortController();
    controller.abort();
    const events = await collect(
      await streamChat(payload, { fakeStream: true, signal: controller.signal }),
    );
    expect(events).toEqual([]);
  });

  it('runs to completion with a non-aborted signal', async () => {
    const controller = new AbortController();
    const events = await collect(
      await streamChat(payload, { fakeStream: true, signal: controller.signal }),
    );
    expect(events.at(-1)).toEqual({ type: 'done' });
  });
});

describe('streamChat (network)', () => {
  it('POSTs to /api/chat and parses the normalized stream', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      sseResponse(
        'data: {"delta":"مرحبا"}\n\ndata: {"meta":{"model":"m"}}\n\ndata: {"error":"فشل"}\n\ndata: [DONE]\n\n',
      ),
    );
    const events = await collect(await streamChat(payload, { fetchImpl }));
    expect(events).toEqual([
      { type: 'delta', text: 'مرحبا' },
      { type: 'meta', meta: { model: 'm' } },
      { type: 'error', message: 'فشل' },
      { type: 'done' },
    ]);
    expect(fetchImpl).toHaveBeenCalledWith(
      '/api/chat',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('throws ApiError with the server message on a non-ok response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'خطأ عربي' }), { status: 400 }),
    );
    await expect(streamChat(payload, { fetchImpl })).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'خطأ عربي',
    });
  });

  it('falls back to HTTP status when the error body has no message', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: false }), { status: 500 }),
    );
    await expect(streamChat(payload, { fetchImpl })).rejects.toMatchObject({
      status: 500,
      message: 'HTTP 500',
    });
  });

  it('falls back to HTTP status when the error body is not JSON', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      body: null,
      json: () => Promise.reject(new Error('bad json')),
    } as unknown as Response);
    await expect(streamChat(payload, { fetchImpl })).rejects.toMatchObject({
      status: 502,
      message: 'HTTP 502',
    });
  });

  it('throws when an ok response has no body', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    await expect(streamChat(payload, { fetchImpl })).rejects.toMatchObject({
      name: 'ApiError',
      status: 500,
      message: 'response-without-body',
    });
  });
});

describe('getModels', () => {
  it('returns the model list on success', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ models: [{ id: 'a', name: 'A' }] }), { status: 200 }),
    );
    await expect(getModels({ fetchImpl })).resolves.toEqual({
      models: [{ id: 'a', name: 'A' }],
    });
  });

  it('returns a fallback on a non-ok response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('x', { status: 500 }));
    await expect(getModels({ fetchImpl })).resolves.toEqual({
      models: [],
      error: 'تعذر جلب قائمة الموديلات',
    });
  });

  it('returns a fallback on a network error', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('boom'));
    await expect(getModels({ fetchImpl })).resolves.toEqual({
      models: [],
      error: 'تعذر جلب قائمة الموديلات',
    });
  });
});

describe('global fetch fallback', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('streamChat uses the global fetch and a provided baseUrl', async () => {
    const globalFetch = vi.fn().mockResolvedValue(
      sseResponse('data: {"delta":"نص"}\n\ndata: [DONE]\n\n'),
    );
    vi.stubGlobal('fetch', globalFetch);

    const events = await collect(await streamChat(payload, { baseUrl: 'http://test' }));
    expect(events).toEqual([{ type: 'delta', text: 'نص' }, { type: 'done' }]);
    expect(globalFetch).toHaveBeenCalledWith('http://test/api/chat', expect.anything());
  });

  it('getModels uses the global fetch and a provided baseUrl', async () => {
    const globalFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ models: [{ id: 'a', name: 'A' }] }), { status: 200 }),
    );
    vi.stubGlobal('fetch', globalFetch);

    await expect(getModels({ baseUrl: 'http://test' })).resolves.toEqual({
      models: [{ id: 'a', name: 'A' }],
    });
    expect(globalFetch).toHaveBeenCalledWith('http://test/api/models');
  });

  it('getHealth uses the global fetch and a provided baseUrl', async () => {
    const globalFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, keyConfigured: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', globalFetch);

    await expect(getHealth({ baseUrl: 'http://test' })).resolves.toEqual({
      ok: true,
      keyConfigured: true,
    });
    expect(globalFetch).toHaveBeenCalledWith('http://test/api/health');
  });
});

describe('getHealth', () => {
  it('maps a healthy response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, keyConfigured: true }), { status: 200 }),
    );
    await expect(getHealth({ fetchImpl })).resolves.toEqual({ ok: true, keyConfigured: true });
  });

  it('coerces a non-boolean payload to false', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: 1, keyConfigured: 0 }), { status: 200 }),
    );
    await expect(getHealth({ fetchImpl })).resolves.toEqual({
      ok: false,
      keyConfigured: false,
    });
  });

  it('returns false on a non-ok response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('x', { status: 500 }));
    await expect(getHealth({ fetchImpl })).resolves.toEqual({ ok: false, keyConfigured: false });
  });

  it('returns false on a network error', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('boom'));
    await expect(getHealth({ fetchImpl })).resolves.toEqual({ ok: false, keyConfigured: false });
  });
});

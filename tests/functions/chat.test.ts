import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_MODEL } from '../../functions/api/_lib/types';
import { handleChat } from '../../functions/api/chat';
import { assembleSystemPrompt } from '../../functions/api/_lib/prompt';
import { UPSTREAM_ERRORS } from '../../functions/api/_lib/alibaba';
import type { RateLimiter } from '../../functions/api/_lib/rate-limit';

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

async function readBody(response: Response): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    out += decoder.decode(value, { stream: true });
  }
  out += decoder.decode();
  return out;
}

function chatRequest(body: unknown, method = 'POST'): Request {
  return new Request('http://localhost/api/chat', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
}

const allowAll: RateLimiter = { check: () => true };
const env = { ALIBABA_API_KEY: 'sk-test-123' };

describe('handleChat', () => {
  it('returns 405 for a non-POST method', async () => {
    const response = await handleChat(chatRequest({}, 'GET'), env, { limiter: allowAll });
    expect(response.status).toBe(405);
    const data = (await response.json()) as { error: string };
    expect(data.error).toBeTruthy();
  });

  it('returns 429 when rate limited', async () => {
    const denyAll: RateLimiter = { check: () => false };
    const response = await handleChat(chatRequest({ messages: [{ role: 'user', content: 'x' }], modeId: 'sophist' }), env, { limiter: denyAll });
    expect(response.status).toBe(429);
  });

  it('returns 400 for invalid JSON', async () => {
    const request = new Request('http://localhost/api/chat', {
      method: 'POST',
      body: 'not-json',
    });
    const response = await handleChat(request, env, { limiter: allowAll });
    expect(response.status).toBe(400);
  });

  it('returns 400 for a payload over the byte limit', async () => {
    const big = { messages: [{ role: 'user', content: 'a'.repeat(200_000) }], modeId: 'sophist' };
    const response = await handleChat(chatRequest(big), env, { limiter: allowAll });
    expect(response.status).toBe(400);
  });

  it('returns 400 for a validation failure', async () => {
    const response = await handleChat(
      chatRequest({ messages: [{ role: 'assistant', content: 'x' }], modeId: 'sophist' }),
      env,
      { limiter: allowAll },
    );
    expect(response.status).toBe(400);
  });

  it('returns 500 when no API key is configured', async () => {
    const response = await handleChat(
      chatRequest({ messages: [{ role: 'user', content: 'x' }], modeId: 'sophist' }),
      {},
      { limiter: allowAll },
    );
    expect(response.status).toBe(500);
    const data = (await response.json()) as { error: string };
    expect(data.error).toContain('ALIBABA_API_KEY');
  });

  it('strips leading BOMs and whitespace from the secret before sending', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(upstreamResponse('data: [DONE]\n\n'));
    await handleChat(
      chatRequest({ messages: [{ role: 'user', content: 'x' }], modeId: 'sophist' }),
      { ALIBABA_API_KEY: '\uFEFF\uFEFF  sk-ws-test-1234' },
      { limiter: allowAll, fetchImpl },
    );
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer sk-ws-test-1234');
  });

  it('streams a normalized reply and passes the assembled prompt upstream', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      upstreamResponse(
        'data: {"model":"m","choices":[{"delta":{"content":"مرحبا"}}]}\n\n' +
          'data: {"model":"m","choices":[{"delta":{"content":" بالحكمة"}}]}\n\n' +
          'data: {"model":"m","usage":{"prompt_tokens":10,"completion_tokens":5}}\n\n' +
          'data: [DONE]\n\n',
      ),
    );

    // Inject a no-op retriever so this test stays focused on the prompt
    // assembly + streaming path; RAG injection is covered by the RAG suite.
    const noopRetrieve = () => ({ sources: [], rankedIndices: [] });

    const response = await handleChat(
      chatRequest({ messages: [{ role: 'user', content: 'ما الحقيقة؟' }], modeId: 'philosophy-tutor' }),
      env,
      { limiter: allowAll, fetchImpl, retrieve: noopRetrieve },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('text/event-stream');

    const text = await readBody(response);
    expect(text).toContain('data: {"delta":"مرحبا"}\n\n');
    expect(text).toContain('data: {"delta":" بالحكمة"}\n\n');
    expect(text).toContain(
      'data: {"meta":{"model":"m","usage":{"prompt_tokens":10,"completion_tokens":5}}}\n\n',
    );
    expect(text).toContain('data: [DONE]\n\n');

    // Upstream request shape.
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://ws-io2ueneaeh2zy3ku.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions');
    const headers = init.headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer sk-test-123');
    expect(headers['HTTP-Referer']).toBeUndefined();
    expect(headers['X-Title']).toBeUndefined();

    const upstreamBody = JSON.parse(init.body as string);
    expect(upstreamBody.model).toBe(DEFAULT_MODEL);
    expect(upstreamBody.stream).toBe(true);
    expect(upstreamBody.plugins).toBeUndefined();
    expect(upstreamBody.enable_search).toBeUndefined();
    expect(upstreamBody.messages[0].role).toBe('system');
    expect(upstreamBody.messages[0].content).toBe(assembleSystemPrompt('philosophy-tutor'));
    expect(upstreamBody.messages[1]).toEqual({ role: 'user', content: 'ما الحقيقة؟' });
  });

  it('resolves auto to philosophy-tutor and enables web search', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(upstreamResponse('data: [DONE]\n\n'));
    const response = await handleChat(
      chatRequest({ messages: [{ role: 'user', content: 'سؤال' }], modeId: 'auto', webSearch: true }),
      env,
      { limiter: allowAll, fetchImpl },
    );
    expect(response.status).toBe(200);
    await readBody(response);

    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const upstreamBody = JSON.parse(init.body as string);
    expect(upstreamBody.messages[0].content).toBe(assembleSystemPrompt('philosophy-tutor'));
    expect(upstreamBody.enable_search).toBe(true);
  });

  it('maps a mid-stream upstream error to a normalized error event', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      upstreamResponse(
        'data: {"choices":[{"delta":{"content":"جزء"}}]}\n\ndata: {"error":{"message":"فشل داخلي","code":500}}\n\ndata: [DONE]\n\n',
      ),
    );
    const response = await handleChat(
      chatRequest({ messages: [{ role: 'user', content: 'x' }], modeId: 'sophist' }),
      env,
      { limiter: allowAll, fetchImpl },
    );
    const text = await readBody(response);
    expect(text).toContain('data: {"delta":"جزء"}\n\n');
    expect(text).toContain('data: {"error":"فشل داخلي"}\n\n');
    expect(text).toContain('data: [DONE]\n\n');
  });

  it.each([
    [401, UPSTREAM_ERRORS.unauthorized],
    [402, UPSTREAM_ERRORS.payment],
    [429, UPSTREAM_ERRORS.rateLimited],
    [500, UPSTREAM_ERRORS.server],
  ] as const)('maps a %i upstream response to a normalized error', async (status, message) => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{}', { status }));
    const response = await handleChat(
      chatRequest({ messages: [{ role: 'user', content: 'x' }], modeId: 'sophist' }),
      env,
      { limiter: allowAll, fetchImpl },
    );
    const text = await readBody(response);
    expect(text).toContain(`data: {"error":"${message}"}\n\n`);
    expect(text).toContain('data: [DONE]\n\n');
  });
});

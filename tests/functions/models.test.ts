import { describe, expect, it, vi } from 'vitest';

import { handleModels } from '../../functions/api/models';

const env = {};

describe('handleModels', () => {
  it('forwards the Authorization header with the sanitized key', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{"data":[]}', { status: 200 }));
    await handleModels(
      new Request('http://localhost/api/models'),
      { ALIBABA_API_KEY: '\uFEFF  sk-ws-test' },
      { fetchImpl },
    );
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer sk-ws-test');
  });

  it('omits the Authorization header when no key is configured', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{"data":[]}', { status: 200 }));
    await handleModels(new Request('http://localhost/api/models'), env, { fetchImpl });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const headers = (init.headers as Record<string, string>) ?? {};
    expect(headers['Authorization']).toBeUndefined();
  });

  it('trims and sorts the upstream model list by name', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            { id: 'b', name: 'Beta' },
            { id: 'a', name: 'Alpha' },
            { id: 'c', name: 'Gamma', extra: 'ignored' },
          ],
        }),
        { status: 200 },
      ),
    );

    const response = await handleModels(new Request('http://localhost/api/models'), env, {
      fetchImpl,
    });
    expect(response.status).toBe(200);
    const data = (await response.json()) as { models: { id: string; name: string }[] };
    expect(data.models).toEqual([
      { id: 'a', name: 'Alpha' },
      { id: 'b', name: 'Beta' },
      { id: 'c', name: 'Gamma' },
    ]);
  });

  it('returns an empty fallback on a non-ok upstream response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('x', { status: 500 }));
    const response = await handleModels(new Request('http://localhost/api/models'), env, {
      fetchImpl,
    });
    const data = (await response.json()) as { models: unknown[]; error: string };
    expect(data).toEqual({ models: [], error: 'تعذر جلب قائمة الموديلات' });
  });

  it('returns an empty fallback on a network error', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('boom'));
    const response = await handleModels(new Request('http://localhost/api/models'), env, {
      fetchImpl,
    });
    const data = (await response.json()) as { models: unknown[]; error: string };
    expect(data).toEqual({ models: [], error: 'تعذر جلب قائمة الموديلات' });
  });
});

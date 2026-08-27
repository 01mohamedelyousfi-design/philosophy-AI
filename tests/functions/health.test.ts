import { describe, expect, it } from 'vitest';

import { handleHealth } from '../../functions/api/health';

describe('handleHealth', () => {
  it('reports ok with the key configured', async () => {
    const response = await handleHealth(new Request('http://localhost/api/health'), {
      OPENROUTER_API_KEY: 'sk-test',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, keyConfigured: true });
  });

  it('reports ok without the key configured', async () => {
    const response = await handleHealth(new Request('http://localhost/api/health'), {});
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, keyConfigured: false });
  });
});

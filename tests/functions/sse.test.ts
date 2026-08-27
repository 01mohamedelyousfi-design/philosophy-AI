import { describe, expect, it } from 'vitest';

import {
  DONE_MARKER,
  parseUpstreamBlock,
  parseUpstreamStream,
  serializeEvent,
  type UpstreamEvent,
} from '../../functions/api/_lib/sse';

function upstreamBody(text: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(text));
      controller.close();
    },
  });
}

async function collectUpstream(stream: AsyncIterable<UpstreamEvent>): Promise<UpstreamEvent[]> {
  const out: UpstreamEvent[] = [];
  for await (const event of stream) out.push(event);
  return out;
}

describe('parseUpstreamBlock', () => {
  it('parses a delta', () => {
    expect(
      parseUpstreamBlock('data: {"choices":[{"delta":{"content":"نص"}}]}'),
    ).toEqual({ type: 'delta', text: 'نص' });
  });

  it('ignores empty delta content', () => {
    expect(parseUpstreamBlock('data: {"choices":[{"delta":{}}]}')).toBeNull();
    expect(parseUpstreamBlock('data: {"choices":[{"delta":{"content":""}}]}')).toBeNull();
  });

  it('parses usage into a meta event', () => {
    expect(
      parseUpstreamBlock('data: {"model":"m","usage":{"prompt_tokens":1,"completion_tokens":2}}'),
    ).toEqual({
      type: 'meta',
      meta: { model: 'm', usage: { prompt_tokens: 1, completion_tokens: 2 } },
    });
  });

  it('parses a string error payload', () => {
    expect(parseUpstreamBlock('data: {"error":"فشل"}')).toEqual({
      type: 'error',
      message: 'فشل',
    });
  });

  it('parses an object error payload', () => {
    expect(parseUpstreamBlock('data: {"error":{"message":"رصيد غير كاف","code":402}}')).toEqual({
      type: 'error',
      message: 'رصيد غير كاف',
    });
  });

  it('parses [DONE]', () => {
    expect(parseUpstreamBlock('data: [DONE]')).toEqual({ type: 'done' });
  });

  it('ignores comment lines', () => {
    expect(parseUpstreamBlock(': keep-alive\ndata: {"choices":[{"delta":{"content":"نص"}}]}')).toEqual(
      { type: 'delta', text: 'نص' },
    );
  });

  it('returns null for malformed JSON', () => {
    expect(parseUpstreamBlock('data: {broken')).toBeNull();
  });

  it('returns null for a chunk with no choices and no usage', () => {
    expect(parseUpstreamBlock('data: {"model":"m"}')).toBeNull();
  });
});

describe('parseUpstreamStream', () => {
  it('parses a complete upstream stream', async () => {
    const stream = parseUpstreamStream(
      upstreamBody(
        'data: {"choices":[{"delta":{"content":"أ"}}]}\n\ndata: {"choices":[{"delta":{"content":"ب"}}]}\n\ndata: [DONE]\n\n',
      ),
    );
    expect(await collectUpstream(stream)).toEqual([
      { type: 'delta', text: 'أ' },
      { type: 'delta', text: 'ب' },
      { type: 'done' },
    ]);
  });

  it('reassembles JSON split across chunks', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"ن'));
        controller.enqueue(encoder.encode('ص"}}]}\n\ndata: [DONE]\n\n'));
        controller.close();
      },
    });
    expect(await collectUpstream(parseUpstreamStream(stream))).toEqual([
      { type: 'delta', text: 'نص' },
      { type: 'done' },
    ]);
  });
});

describe('serializeEvent', () => {
  it('serializes delta, meta, and error events', () => {
    expect(serializeEvent({ type: 'delta', text: 'نص' })).toBe('data: {"delta":"نص"}\n\n');
    expect(serializeEvent({ type: 'meta', meta: { model: 'm' } })).toBe(
      'data: {"meta":{"model":"m"}}\n\n',
    );
    expect(serializeEvent({ type: 'error', message: 'فشل' })).toBe('data: {"error":"فشل"}\n\n');
  });

  it('provides the [DONE] marker', () => {
    expect(DONE_MARKER).toBe('data: [DONE]\n\n');
  });
});

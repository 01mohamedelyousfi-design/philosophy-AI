import { describe, expect, it } from 'vitest';

import { parseEventBlock, parseSSE } from './sse-parser';
import type { StreamEvent } from './types';

async function* chunks(items: string[]): AsyncGenerator<string> {
  for (const item of items) yield item;
}

async function collect(iterable: AsyncIterable<StreamEvent>): Promise<StreamEvent[]> {
  const out: StreamEvent[] = [];
  for await (const event of iterable) out.push(event);
  return out;
}

describe('parseEventBlock', () => {
  it('parses a delta', () => {
    expect(parseEventBlock('data: {"delta":"مرحبا"}')).toEqual({ type: 'delta', text: 'مرحبا' });
  });

  it('parses a delta without a space after data:', () => {
    expect(parseEventBlock('data:{"delta":"x"}')).toEqual({ type: 'delta', text: 'x' });
  });

  it('parses meta', () => {
    expect(
      parseEventBlock('data: {"meta":{"model":"m","usage":{"prompt_tokens":1}}}'),
    ).toEqual({ type: 'meta', meta: { model: 'm', usage: { prompt_tokens: 1 } } });
  });

  it('parses an error', () => {
    expect(parseEventBlock('data: {"error":"فشل"}')).toEqual({ type: 'error', message: 'فشل' });
  });

  it('parses the [DONE] terminator', () => {
    expect(parseEventBlock('data: [DONE]')).toEqual({ type: 'done' });
  });

  it('ignores comment lines and unknown fields', () => {
    expect(parseEventBlock(': keep-alive\ndata: {"delta":"x"}')).toEqual({
      type: 'delta',
      text: 'x',
    });
    expect(parseEventBlock('event: message\ndata: {"delta":"y"}')).toEqual({
      type: 'delta',
      text: 'y',
    });
  });

  it('joins multiple data lines into one payload', () => {
    expect(parseEventBlock('data: {\ndata: "delta":"x"}')).toEqual({ type: 'delta', text: 'x' });
  });

  it('returns null for a block with no data', () => {
    expect(parseEventBlock(': comment only')).toBeNull();
    expect(parseEventBlock('event: message')).toBeNull();
  });

  it('returns null for malformed JSON', () => {
    expect(parseEventBlock('data: {invalid')).toBeNull();
  });

  it('returns null for non-object JSON', () => {
    expect(parseEventBlock('data: "just a string"')).toBeNull();
  });

  it('returns null for an unknown object', () => {
    expect(parseEventBlock('data: {"foo":1}')).toBeNull();
  });

  it('strips a trailing carriage return from a line', () => {
    expect(parseEventBlock('data: {"delta":"x"}\r')).toEqual({ type: 'delta', text: 'x' });
  });
});

describe('parseSSE', () => {
  it('parses a complete stream', async () => {
    const events = await collect(
      parseSSE(chunks(['data: {"delta":"مرحبا"}\n\ndata: [DONE]\n\n'])),
    );
    expect(events).toEqual([{ type: 'delta', text: 'مرحبا' }, { type: 'done' }]);
  });

  it('parses multiple events in one chunk', async () => {
    const events = await collect(
      parseSSE(chunks(['data: {"delta":"a"}\n\ndata: {"delta":"b"}\n\ndata: [DONE]\n\n'])),
    );
    expect(events).toEqual([
      { type: 'delta', text: 'a' },
      { type: 'delta', text: 'b' },
      { type: 'done' },
    ]);
  });

  it('reassembles JSON split across chunks', async () => {
    const events = await collect(
      parseSSE(chunks(['data: {"del', 'ta":"x"}\n\ndata: [DONE]\n\n'])),
    );
    expect(events).toEqual([{ type: 'delta', text: 'x' }, { type: 'done' }]);
  });

  it('ignores comment lines between events', async () => {
    const events = await collect(
      parseSSE(chunks([': ping\n\ndata: {"delta":"a"}\n\n'])),
    );
    expect(events).toEqual([{ type: 'delta', text: 'a' }]);
  });

  it('normalizes CRLF line endings', async () => {
    const events = await collect(parseSSE(chunks(['data: {"delta":"a"}\r\n\r\n'])));
    expect(events).toEqual([{ type: 'delta', text: 'a' }]);
  });

  it('flushes a final event without a trailing blank line', async () => {
    const events = await collect(parseSSE(chunks(['data: {"delta":"a"}'])));
    expect(events).toEqual([{ type: 'delta', text: 'a' }]);
  });

  it('yields nothing for an empty stream', async () => {
    const events = await collect(parseSSE(chunks([])));
    expect(events).toEqual([]);
  });

  it('skips malformed events but keeps valid ones', async () => {
    const events = await collect(
      parseSSE(chunks(['data: {broken\n\ndata: {"delta":"ok"}\n\n'])),
    );
    expect(events).toEqual([{ type: 'delta', text: 'ok' }]);
  });
});

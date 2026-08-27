// Client parser for our normalized SSE protocol (see contracts/api.md).
//
// Consumes a stream of text chunks and yields normalized events:
//   data: {"delta":"..."}   -> { type: 'delta',  text }
//   data: {"meta":{...}}    -> { type: 'meta',   meta }
//   data: {"error":"..."}   -> { type: 'error',  message }
//   data: [DONE]            -> { type: 'done' }
// Comment lines (`: ...`) are ignored; malformed JSON is skipped.

import type { ChatMeta, StreamEvent } from './types';

/** Parse one complete SSE event block into a normalized event (or null). */
export function parseEventBlock(block: string): StreamEvent | null {
  const dataLines: string[] = [];

  for (const raw of block.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (line.startsWith(':')) continue; // SSE comment line
    if (line.startsWith('data:')) {
      // Strip the `data:` prefix and one optional leading space.
      dataLines.push(line.slice(5).replace(/^ /, ''));
    }
    // Any other field (event:, id:, retry:) is ignored.
  }

  if (dataLines.length === 0) return null;

  // Multiple `data:` lines belong to one event and are joined by newline.
  const data = dataLines.join('\n');
  if (data.trim() === '[DONE]') return { type: 'done' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null; // malformed / mid-stream junk — ignore, don't crash
  }

  if (typeof parsed !== 'object' || parsed === null) return null;
  const obj = parsed as Record<string, unknown>;

  if (typeof obj.delta === 'string') return { type: 'delta', text: obj.delta };
  if (obj.meta !== null && typeof obj.meta === 'object') {
    return { type: 'meta', meta: obj.meta as ChatMeta };
  }
  if (typeof obj.error === 'string') return { type: 'error', message: obj.error };
  return null;
}

/**
 * Convert an async iterable of raw text chunks into normalized stream events.
 * Handles partial JSON split across chunk boundaries by buffering until a
 * blank-line event terminator is seen.
 */
export async function* parseSSE(chunks: AsyncIterable<string>): AsyncGenerator<StreamEvent> {
  let buffer = '';

  for await (const chunk of chunks) {
    buffer += chunk.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    let idx = buffer.indexOf('\n\n');
    while (idx !== -1) {
      const block = buffer.slice(0, idx);
      const event = parseEventBlock(block);
      if (event) yield event;
      buffer = buffer.slice(idx + 2);
      idx = buffer.indexOf('\n\n');
    }
  }

  // Flush a final event that may lack a trailing blank line.
  if (buffer.trim().length > 0) {
    const event = parseEventBlock(buffer);
    if (event) yield event;
  }
}

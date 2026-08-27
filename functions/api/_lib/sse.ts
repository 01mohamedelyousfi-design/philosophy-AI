// Upstream (OpenRouter) SSE parsing + normalized SSE serialization.
//
// This is the only place that knows OpenRouter's wire format; the rest of the
// backend works with normalized events (delta / meta / error). The client
// talks a *different*, even simpler protocol — see src/lib/sse-parser.ts.

import type { ChatMeta, ChatStreamEvent } from './types';

export type UpstreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'meta'; meta: ChatMeta }
  | { type: 'error'; message: string }
  | { type: 'done' };

/** Parse one complete SSE event block into an upstream event (or null). */
export function parseUpstreamBlock(block: string): UpstreamEvent | null {
  const dataLines: string[] = [];

  for (const raw of block.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (line.startsWith(':')) continue; // OpenRouter keep-alive comment
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).replace(/^ /, ''));
    }
  }

  if (dataLines.length === 0) return null;
  const data = dataLines.join('\n');
  if (data.trim() === '[DONE]') return { type: 'done' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }

  if (!isRecord(parsed)) return null;

  // Upstream error payloads arrive as `{"error": { "message": "...", "code": N }}`
  // or `{"error": "..."}`.
  if (parsed.error !== undefined && parsed.error !== null) {
    const message =
      typeof parsed.error === 'string'
        ? parsed.error
        : isRecord(parsed.error) && typeof parsed.error.message === 'string'
          ? parsed.error.message
          : JSON.stringify(parsed.error);
    return { type: 'error', message };
  }

  // OpenRouter includes `usage` in the final chunk; emit one meta event.
  if (parsed.usage !== undefined && parsed.usage !== null) {
    return {
      type: 'meta',
      meta: {
        model: typeof parsed.model === 'string' ? parsed.model : undefined,
        usage: parsed.usage as ChatMeta['usage'],
      },
    };
  }

  const content = extractDeltaContent(parsed);
  if (content !== null) {
    return { type: 'delta', text: content };
  }

  return null;
}

function extractDeltaContent(obj: Record<string, unknown>): string | null {
  const choices = obj.choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0];
  if (!isRecord(first)) return null;
  const delta = first.delta;
  if (!isRecord(delta)) return null;
  const content = delta.content;
  if (typeof content === 'string' && content.length > 0) return content;
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Parse an upstream SSE body into normalized events (terminates on [DONE]). */
export async function* parseUpstreamStream(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<UpstreamEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n').replace(/\r/g, '\n');

      let idx = buffer.indexOf('\n\n');
      while (idx !== -1) {
        const block = buffer.slice(0, idx);
        const event = parseUpstreamBlock(block);
        if (event) yield event;
        buffer = buffer.slice(idx + 2);
        idx = buffer.indexOf('\n\n');
      }
    }

    const tail = decoder.decode();
    if (tail) {
      buffer += tail.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    }
    if (buffer.trim().length > 0) {
      const event = parseUpstreamBlock(buffer);
      if (event) yield event;
    }
  } finally {
    reader.releaseLock();
  }
}

/** Serialize a normalized event into our client-facing SSE protocol. */
export function serializeEvent(event: ChatStreamEvent): string {
  if (event.type === 'delta') {
    return `data: ${JSON.stringify({ delta: event.text })}\n\n`;
  }
  if (event.type === 'meta') {
    return `data: ${JSON.stringify({ meta: event.meta })}\n\n`;
  }
  return `data: ${JSON.stringify({ error: event.message })}\n\n`;
}

export const DONE_MARKER = 'data: [DONE]\n\n';

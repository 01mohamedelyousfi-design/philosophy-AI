// Client-side pre-validation / building of the POST /api/chat request body.
// Mirrors the server-side rules (see data-model.md) so obvious errors are
// caught before a round-trip. Returns a discriminated result, never throws.

import { strings } from './i18n';
import type { ChatRequestPayload, ModeId, WireMessage } from './types';

export const MAX_HISTORY = 30;
export const MAX_MESSAGE_CHARS = 24_000;
export const MAX_MODEL_CHARS = 200;

export type BuildResult =
  | { ok: true; payload: ChatRequestPayload }
  | { ok: false; error: string };

export interface BuildInput {
  messages: readonly WireMessage[];
  modeId: string;
  model?: string;
  webSearch?: boolean;
}

export function buildChatRequest(input: BuildInput): BuildResult {
  const { messages, modeId } = input;

  if (!Array.isArray(messages) || messages.length === 0) {
    return { ok: false, error: strings.errorEmpty };
  }

  if (typeof modeId !== 'string' || modeId.trim().length === 0) {
    return { ok: false, error: strings.errorModeRequired };
  }

  // Keep the conversation bounded to the most recent history.
  const trimmed = messages.slice(-MAX_HISTORY);

  for (const message of trimmed) {
    if (typeof message !== 'object' || message === null) {
      return { ok: false, error: strings.errorMessageInvalid };
    }
    if (message.role !== 'user' && message.role !== 'assistant' && message.role !== 'system') {
      return { ok: false, error: strings.errorRoleInvalid };
    }
    if (typeof message.content !== 'string') {
      return { ok: false, error: strings.errorContentInvalid };
    }
    if (message.content.length > MAX_MESSAGE_CHARS) {
      return { ok: false, error: strings.errorMessageTooLong };
    }
  }

  const last = trimmed[trimmed.length - 1];
  if (!last || last.role !== 'user') {
    return { ok: false, error: strings.errorLastMustBeUser };
  }

  if (input.model !== undefined) {
    const { model } = input;
    if (typeof model !== 'string' || model.length > MAX_MODEL_CHARS || /\s/.test(model)) {
      return { ok: false, error: strings.errorModelInvalid };
    }
  }

  if (input.webSearch !== undefined && typeof input.webSearch !== 'boolean') {
    return { ok: false, error: strings.errorWebSearchInvalid };
  }

  const payload: ChatRequestPayload = {
    messages: trimmed,
    modeId: modeId as ModeId,
  };
  if (input.model !== undefined && input.model !== '') payload.model = input.model;
  if (input.webSearch !== undefined) payload.webSearch = input.webSearch;

  return { ok: true, payload };
}

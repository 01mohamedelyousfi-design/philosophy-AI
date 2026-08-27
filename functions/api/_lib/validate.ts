// Server-side validation of the POST /api/chat body (see data-model.md).

import { DEFAULT_MODEL } from './types';
import type { ChatRequest, WireMessage } from './types';

export type ValidationResult =
  | { ok: true; value: ChatRequest }
  | { ok: false; error: string };

export const MAX_MESSAGES = 30;
export const MAX_MESSAGE_CHARS = 24_000;
export const MAX_MODEL_CHARS = 200;

export function validateChatRequest(
  body: unknown,
  registry: ReadonlySet<string>,
): ValidationResult {
  if (!isRecord(body)) {
    return fail('نص الطلب غير صالح.');
  }

  const messages = body.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return fail('يجب أن تحتوي الرسائل على 1 إلى 30 رسالة.');
  }

  const wire: WireMessage[] = [];
  for (const item of messages) {
    if (!isRecord(item)) return fail('رسالة غير صالحة.');
    if (item.role !== 'user' && item.role !== 'assistant' && item.role !== 'system') {
      return fail('دور رسالة غير معروف.');
    }
    if (typeof item.content !== 'string') {
      return fail('محتوى الرسالة غير صالح.');
    }
    if (item.content.length > MAX_MESSAGE_CHARS) {
      return fail('الرسالة أطول من الحد المسموح.');
    }
    wire.push({ role: item.role, content: item.content });
  }

  const last = wire[wire.length - 1];
  if (!last || last.role !== 'user') {
    return fail('آخر رسالة يجب أن تكون من المستخدم.');
  }

  const modeId = body.modeId;
  if (typeof modeId !== 'string' || modeId.length === 0) {
    return fail('اختر وضعًا للمحاور.');
  }
  if (modeId !== 'auto' && !registry.has(modeId)) {
    return fail('وضع غير معروف.');
  }

  let model = DEFAULT_MODEL;
  const rawModel = body.model;
  if (rawModel !== undefined) {
    if (typeof rawModel !== 'string' || rawModel.length > MAX_MODEL_CHARS || /\s/.test(rawModel)) {
      return fail('معرف النموذج غير صالح.');
    }
    if (rawModel.length > 0) model = rawModel;
  }

  const rawWebSearch = body.webSearch;
  if (rawWebSearch !== undefined && typeof rawWebSearch !== 'boolean') {
    return fail('قيمة البحث في الويب غير صالحة.');
  }

  return {
    ok: true,
    value: {
      messages: wire,
      modeId,
      model,
      webSearch: rawWebSearch === true,
    },
  };
}

function fail(error: string): ValidationResult {
  return { ok: false, error };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

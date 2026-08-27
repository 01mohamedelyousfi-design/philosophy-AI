import { describe, expect, it } from 'vitest';

import { strings } from './i18n';
import { buildChatRequest, MAX_MESSAGE_CHARS, MAX_MODEL_CHARS } from './payload-builder';
import type { WireMessage } from './types';

const user = (content: string): WireMessage => ({ role: 'user', content });
const assistant = (content: string): WireMessage => ({ role: 'assistant', content });

describe('buildChatRequest', () => {
  it('builds a valid payload', () => {
    const result = buildChatRequest({
      messages: [user('ما الحقيقة؟')],
      modeId: 'philosophy-tutor',
      model: 'some/model',
      webSearch: true,
    });
    expect(result).toEqual({
      ok: true,
      payload: {
        messages: [user('ما الحقيقة؟')],
        modeId: 'philosophy-tutor',
        model: 'some/model',
        webSearch: true,
      },
    });
  });

  it('omits optional model and webSearch when absent', () => {
    const result = buildChatRequest({ messages: [user('x')], modeId: 'sophist' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.model).toBeUndefined();
      expect(result.payload.webSearch).toBeUndefined();
    }
  });

  it('rejects empty messages', () => {
    const result = buildChatRequest({ messages: [], modeId: 'sophist' });
    expect(result).toEqual({ ok: false, error: strings.errorEmpty });
  });

  it('rejects a missing mode', () => {
    const result = buildChatRequest({ messages: [user('x')], modeId: '   ' });
    expect(result).toEqual({ ok: false, error: strings.errorModeRequired });
  });

  it('rejects a non-object message', () => {
    const result = buildChatRequest({
      messages: [null as unknown as WireMessage],
      modeId: 'sophist',
    });
    expect(result).toEqual({ ok: false, error: strings.errorMessageInvalid });
  });

  it('rejects an unknown role', () => {
    const result = buildChatRequest({
      messages: [{ role: 'admin', content: 'x' } as unknown as WireMessage],
      modeId: 'sophist',
    });
    expect(result).toEqual({ ok: false, error: strings.errorRoleInvalid });
  });

  it('rejects a non-string content', () => {
    const result = buildChatRequest({
      messages: [{ role: 'user', content: 5 } as unknown as WireMessage],
      modeId: 'sophist',
    });
    expect(result).toEqual({ ok: false, error: strings.errorContentInvalid });
  });

  it('rejects an over-long message', () => {
    const result = buildChatRequest({
      messages: [user('a'.repeat(MAX_MESSAGE_CHARS + 1))],
      modeId: 'sophist',
    });
    expect(result).toEqual({ ok: false, error: strings.errorMessageTooLong });
  });

  it('requires the last message to be from the user', () => {
    const result = buildChatRequest({
      messages: [assistant('جواب')],
      modeId: 'sophist',
    });
    expect(result).toEqual({ ok: false, error: strings.errorLastMustBeUser });
  });

  it('trims history to the most recent 30 messages', () => {
    const many = Array.from({ length: 35 }, (_, i) => assistant(`a${i}`));
    many.push(user('السؤال الأخير'));
    const result = buildChatRequest({ messages: many, modeId: 'sophist' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.messages).toHaveLength(30);
      expect(result.payload.messages[29]).toEqual(user('السؤال الأخير'));
    }
  });

  it('rejects a non-string model', () => {
    const result = buildChatRequest({
      messages: [user('x')],
      modeId: 'sophist',
      model: 5 as unknown as string,
    });
    expect(result).toEqual({ ok: false, error: strings.errorModelInvalid });
  });

  it('rejects an over-long model', () => {
    const result = buildChatRequest({
      messages: [user('x')],
      modeId: 'sophist',
      model: 'a'.repeat(MAX_MODEL_CHARS + 1),
    });
    expect(result).toEqual({ ok: false, error: strings.errorModelInvalid });
  });

  it('rejects a model containing whitespace', () => {
    const result = buildChatRequest({
      messages: [user('x')],
      modeId: 'sophist',
      model: 'bad model',
    });
    expect(result).toEqual({ ok: false, error: strings.errorModelInvalid });
  });

  it('rejects a non-boolean webSearch', () => {
    const result = buildChatRequest({
      messages: [user('x')],
      modeId: 'sophist',
      webSearch: 'yes' as unknown as boolean,
    });
    expect(result).toEqual({ ok: false, error: strings.errorWebSearchInvalid });
  });

  it('drops an empty model string from the payload', () => {
    const result = buildChatRequest({
      messages: [user('x')],
      modeId: 'sophist',
      model: '',
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.payload.model).toBeUndefined();
  });
});

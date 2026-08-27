import { describe, expect, it } from 'vitest';

import { DEFAULT_MODEL } from '../../functions/api/_lib/types';
import { validateChatRequest } from '../../functions/api/_lib/validate';

const registry = new Set([
  'philosophy-tutor',
  'sophist',
  'aflatoon',
  'storm-research',
  'education-ai-agent',
  'tafalsouf-lesson-prep',
  'tawjih-assistant',
  'teach',
]);

const valid = {
  messages: [{ role: 'user', content: 'ما الحقيقة؟' }],
  modeId: 'sophist',
};

describe('validateChatRequest', () => {
  it('accepts a valid request and applies defaults', () => {
    const result = validateChatRequest(valid, registry);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.model).toBe(DEFAULT_MODEL);
      expect(result.value.webSearch).toBe(false);
      expect(result.value.messages).toEqual([{ role: 'user', content: 'ما الحقيقة؟' }]);
    }
  });

  it('accepts "auto" as a mode id', () => {
    const result = validateChatRequest({ ...valid, modeId: 'auto' }, registry);
    expect(result.ok).toBe(true);
  });

  it('accepts model and webSearch overrides', () => {
    const result = validateChatRequest(
      { ...valid, model: 'openai/gpt-4o', webSearch: true },
      registry,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.model).toBe('openai/gpt-4o');
      expect(result.value.webSearch).toBe(true);
    }
  });

  it('rejects a non-object body', () => {
    expect(validateChatRequest(null, registry).ok).toBe(false);
    expect(validateChatRequest('x', registry).ok).toBe(false);
  });

  it('rejects empty or over-long messages', () => {
    expect(validateChatRequest({ ...valid, messages: [] }, registry).ok).toBe(false);
    const tooMany = Array.from({ length: 31 }, () => ({ role: 'user', content: 'x' }));
    expect(validateChatRequest({ ...valid, messages: tooMany }, registry).ok).toBe(false);
  });

  it('rejects a non-record message entry', () => {
    expect(
      validateChatRequest({ ...valid, messages: [null] }, registry).ok,
    ).toBe(false);
  });

  it('rejects an unknown role', () => {
    expect(
      validateChatRequest({ ...valid, messages: [{ role: 'admin', content: 'x' }] }, registry).ok,
    ).toBe(false);
  });

  it('rejects a non-string content', () => {
    expect(
      validateChatRequest({ ...valid, messages: [{ role: 'user', content: 5 }] }, registry).ok,
    ).toBe(false);
  });

  it('rejects an over-long message content', () => {
    const content = 'a'.repeat(24_001);
    expect(
      validateChatRequest({ ...valid, messages: [{ role: 'user', content }] }, registry).ok,
    ).toBe(false);
  });

  it('requires the last message to be from the user', () => {
    expect(
      validateChatRequest(
        { ...valid, messages: [{ role: 'assistant', content: 'جواب' }] },
        registry,
      ).ok,
    ).toBe(false);
  });

  it('rejects a missing mode', () => {
    expect(validateChatRequest({ ...valid, modeId: '' }, registry).ok).toBe(false);
  });

  it('rejects an unknown mode', () => {
    expect(validateChatRequest({ ...valid, modeId: 'does-not-exist' }, registry).ok).toBe(false);
  });

  it('rejects an invalid model', () => {
    expect(validateChatRequest({ ...valid, model: 'bad model' }, registry).ok).toBe(false);
    expect(validateChatRequest({ ...valid, model: 'a'.repeat(201) }, registry).ok).toBe(false);
    expect(validateChatRequest({ ...valid, model: 5 }, registry).ok).toBe(false);
  });

  it('rejects a non-boolean webSearch', () => {
    expect(validateChatRequest({ ...valid, webSearch: 'yes' }, registry).ok).toBe(false);
  });
});

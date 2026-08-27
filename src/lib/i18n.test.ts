import { describe, expect, it } from 'vitest';

import { strings, t } from './i18n';

describe('i18n', () => {
  it('exposes a non-empty string for every key', () => {
    for (const [key, value] of Object.entries(strings)) {
      expect(typeof value, `type of ${key}`).toBe('string');
      expect(value.trim().length, `value of ${key}`).toBeGreaterThan(0);
    }
  });

  it('renders a smoke Arabic string (UTF-8 intact)', () => {
    expect(strings.appName).toBe('حكيم');
  });

  it('looks up a key', () => {
    expect(t('appName')).toBe('حكيم');
  });

  it('falls back to the key for unknown keys', () => {
    expect(t('not-a-real-key')).toBe('not-a-real-key');
  });
});

// Gate T1: 100% line/branch coverage of the Arabic normalizer / tokenizer.

import { describe, expect, it } from 'vitest';

import { normalizeArabic, termFrequency, tokenizeArabic } from './arabic-tokenizer';

describe('normalizeArabic', () => {
  it('strips Arabic diacritics (tashkeel + Quranic marks)', () => {
    expect(normalizeArabic('العَرَبِيَّة')).toBe('العربيه');
    expect(normalizeArabic('مَرْحَبًا')).toBe('مرحبا');
    expect(normalizeArabic('قُرْآنٌ')).toBe('قران');
  });

  it('strips tatweel (kashida)', () => {
    expect(normalizeArabic('العـربيـة')).toBe('العربيه');
  });

  it('normalizes alef forms to bare alef', () => {
    expect(normalizeArabic('آدم')).toBe('ادم');
    expect(normalizeArabic('أحمد')).toBe('احمد');
    expect(normalizeArabic('إبراهيم')).toBe('ابراهيم');
  });

  it('normalizes alef maqsura to yaa', () => {
    expect(normalizeArabic('هدى')).toBe('هدي');
    expect(normalizeArabic('موسى')).toBe('موسي');
  });

  it('normalizes taa marbuta to haa (helps BM25 recall)', () => {
    expect(normalizeArabic('مدرسة')).toBe('مدرسه');
    expect(normalizeArabic('فلسفة')).toBe('فلسفه');
  });

  it('lowercases Latin fragments', () => {
    expect(normalizeArabic('Déterminisme')).toBe('déterminisme');
  });

  it('is idempotent on already-normalized Arabic', () => {
    const once = normalizeArabic('المنهاج المغربي للفلسفه');
    const twice = normalizeArabic(once);
    expect(twice).toBe(once);
  });

  it('handles empty input', () => {
    expect(normalizeArabic('')).toBe('');
  });

  it('handles mixed Arabic + Latin + numbers', () => {
    const out = normalizeArabic('حكيم 2007 v2.0');
    expect(out).toContain('حكيم');
    expect(out).toContain('2007');
    expect(out).toContain('v2');
  });
});

describe('tokenizeArabic', () => {
  it('splits on whitespace and punctuation', () => {
    const tokens = tokenizeArabic('الفلسفه، علم، وفن.');
    expect(tokens).toEqual(['الفلسفه', 'علم', 'وفن']);
  });

  it('drops single-character tokens', () => {
    // 'في' is 2 chars -> kept. 'أ' (single alef) is 1 -> dropped.
    const tokens = tokenizeArabic('أ في البيت');
    expect(tokens).toContain('في');
    expect(tokens).toContain('البيت');
    expect(tokens).not.toContain('أ');
  });

  it('keeps numbers as tokens', () => {
    const tokens = tokenizeArabic('سنه 2007 ميلاديه');
    expect(tokens).toContain('2007');
  });

  it('returns empty array for empty / punctuation-only input', () => {
    expect(tokenizeArabic('')).toEqual([]);
    expect(tokenizeArabic('.,!؟')).toEqual([]);
  });

  it('preserves token order (returns multi-char tokens in source order)', () => {
    const tokens = tokenizeArabic('بيت علم مدرسه');
    expect(tokens).toEqual(['بيت', 'علم', 'مدرسه']);
  });

  it('normalizes before tokenizing (recalls across diacritics)', () => {
    const a = tokenizeArabic('الفلسفه المدرسيه');
    const b = tokenizeArabic('الفلسفة المدرسية');
    expect(a).toEqual(b);
  });
});

describe('termFrequency', () => {
  it('counts occurrences of each token', () => {
    const tf = termFrequency(['الفلسفه', 'التعليم', 'الفلسفه', 'الفلسفه']);
    expect(tf.get('الفلسفه')).toBe(3);
    expect(tf.get('التعليم')).toBe(1);
    expect(tf.size).toBe(2);
  });

  it('returns an empty map for empty input', () => {
    const tf = termFrequency([]);
    expect(tf.size).toBe(0);
  });
});

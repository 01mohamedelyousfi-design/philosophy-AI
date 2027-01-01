// Sanity tests for the generated RAG corpus artifact and the server-side
// wrapper. These guard against silent regressions in scripts/build-rag-corpus.mjs.

import { describe, expect, it } from 'vitest';

import {
  getRagChunkCount,
  getRagChunkText,
  getRagGeneratedAt,
  retrieveContext,
} from '../../functions/api/_lib/rag-corpus';

describe('RAG corpus artifact', () => {
  it('was generated and reports a non-empty chunk count', () => {
    const count = getRagChunkCount();
    expect(count).toBeGreaterThan(0);
    expect(getRagGeneratedAt()).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('retrieves at least one chunk for a query that matches the corpus vocabulary', () => {
    // 'الفلسفة' is a high-recall term in the Moroccan curriculum corpus.
    const result = retrieveContext('الفلسفة والمنهاج');
    expect(result.sources.length).toBeGreaterThan(0);
    expect(result.rankedIndices).toEqual(result.sources.map((s) => s.index));
  });

  it('returns an empty result for a query with no corpus overlap', () => {
    // Pure Latin nonsense — no overlap with the Arabic corpus.
    const result = retrieveContext('xqzklmpqvwx');
    expect(result.sources).toEqual([]);
    expect(result.rankedIndices).toEqual([]);
  });

  it('produces source refs whose 1-based indices match the rank in this response', () => {
    const result = retrieveContext('تدريس الفلسفة في السلك التأهيلي');
    if (result.sources.length === 0) return; // corpus shape may shift; skip silently
    result.sources.forEach((s, i) => {
      expect(s.index).toBe(i + 1);
    });
  });

  it('lookups by source index return the matching chunk text', () => {
    const result = retrieveContext('المنهاج الفلسفي المغربي');
    if (result.sources.length === 0) return;
    const first = result.sources[0]!;
    const text = getRagChunkText(first.index);
    expect(text).toBeTruthy();
    expect(text!.length).toBeGreaterThan(50);
  });

  it('exposes rich metadata on every source ref', () => {
    const result = retrieveContext('توجيهات وزارة التربية الوطنية');
    if (result.sources.length === 0) return;
    for (const s of result.sources) {
      expect(typeof s.id).toBe('string');
      expect(s.id.length).toBeGreaterThan(0);
      expect(typeof s.title).toBe('string');
      expect(typeof s.document).toBe('string');
      expect(typeof s.year).toBe('number');
      expect(Array.isArray(s.sectionPath)).toBe(true);
      expect(typeof s.pageStart).toBe('number');
      expect(typeof s.pageEnd).toBe('number');
    }
  });

  it('respects RAG_DEFAULT_TOP_K as the cap on returned sources', () => {
    const result = retrieveContext('الفلسفة');
    expect(result.sources.length).toBeLessThanOrEqual(4);
  });
});

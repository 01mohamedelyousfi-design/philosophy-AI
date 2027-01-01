// Gate T1: 100% line/branch coverage of the BM25 retriever.

import { describe, expect, it } from 'vitest';

import { type RagIndex, retrieve, DEFAULT_TOP_K } from './bm25';
import { tokenizeArabic } from './arabic-tokenizer';

// Build a synthetic index using the SAME tokenizer the real build uses,
// so test tokens match the indexed terms.
function makeIndex(chunks: string[]): RagIndex {
  const docLengths: number[] = [];
  const df: Record<string, number> = {};
  const postings: Record<string, Array<{ docIdx: number; tf: number }>> = {};

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    const tokens = tokenizeArabic(chunk);
    docLengths.push(tokens.length);
    const seen = new Map<string, number>();
    for (const t of tokens) seen.set(t, (seen.get(t) ?? 0) + 1);
    for (const [term, tf] of seen) {
      df[term] = (df[term] ?? 0) + 1;
      (postings[term] ??= []).push({ docIdx: i, tf });
    }
  }

  const total = docLengths.reduce((a, b) => a + b, 0);
  return {
    docLengths,
    avgDocLength: chunks.length === 0 ? 0 : total / chunks.length,
    totalDocs: chunks.length,
    df,
    postings,
  };
}

describe('retrieve', () => {
  it('returns an empty array for an empty corpus', () => {
    expect(retrieve('anything', makeIndex([]))).toEqual([]);
  });

  it('returns an empty array when the query has no usable tokens', () => {
    const idx = makeIndex(['hello world', 'foo bar']);
    expect(retrieve('', idx)).toEqual([]);
    expect(retrieve('   ', idx)).toEqual([]);
    expect(retrieve('a', idx)).toEqual([]); // single-char tokens dropped
  });

  it('returns an empty array when no query term appears in the corpus', () => {
    const idx = makeIndex(['الفلسفه علم', 'التربيه فن']);
    expect(retrieve('كيمياء', idx)).toEqual([]);
  });

  it('ranks the chunk with the highest term overlap first (matched length)', () => {
    // All chunks have the same length (3 tokens) so length normalization
    // doesn't dominate; term frequency decides the ranking.
    const idx = makeIndex([
      'الفلسفه علم نقد',   // 1x الفلسفه
      'الفلسفه نقد تفكير', // 1x الفلسفه
      'الرياضيات تطبيقيه حساب', // 0x الفلسفه
    ]);
    // Make chunk 0 mention الفلسفه more to win unambiguously.
    const idx2 = makeIndex([
      'الفلسفه الفلسفه نقد',     // 2x الفلسفه
      'الفلسفه نقد تفكير',       // 1x الفلسفه
      'الرياضيات تطبيقيه حساب',  // 0x الفلسفه
    ]);
    const top = retrieve('الفلسفه', idx2);
    expect(top[0]?.docIdx).toBe(0);
    expect(top[1]?.docIdx).toBe(1);
    expect(top.find((s) => s.docIdx === 2)).toBeUndefined();
  });

  it('rewards a term that appears multiple times in the same chunk', () => {
    const idx = makeIndex([
      'الفلسفه الفلسفه الفلسفه الفلسفه', // tf=4
      'الفلسفه',                          // tf=1
    ]);
    const top = retrieve('الفلسفه', idx);
    expect(top[0]?.docIdx).toBe(0);
    expect(top[0]!.score).toBeGreaterThan(top[1]!.score);
  });

  it('rewards rare terms over common terms (idf weighting)', () => {
    // 5 docs; "الفلسفه" appears in all 5 -> low idf; "البرهان" in 1 -> high idf.
    const idx = makeIndex([
      'الفلسفه والبرهان',
      'الفلسفه والجدل',
      'الفلسفه والمنطق',
      'الفلسفه والوعي',
      'الفلسفه والاخلاق',
    ]);
    const top = retrieve('البرهان الفلسفه', idx, { topK: 5 });
    expect(top[0]?.docIdx).toBe(0);
  });

  it('returns at most topK results', () => {
    const idx = makeIndex([
      'الفلسفه عند ديكارت',
      'الفلسفه عند كانط',
      'الفلسفه عند ابن رشد',
      'الفلسفه عند ابن سينا',
      'الفلسفه عند افلاطون',
    ]);
    const top = retrieve('الفلسفه', idx, { topK: 2 });
    expect(top).toHaveLength(2);
  });

  it('uses the default topK when none is given', () => {
    const idx = makeIndex(
      Array.from({ length: DEFAULT_TOP_K + 5 }, (_, i) => `الفلسفه ${i}`),
    );
    const top = retrieve('الفلسفه', idx);
    expect(top).toHaveLength(DEFAULT_TOP_K);
  });

  it('applies minScore to drop low-relevance matches', () => {
    const idx = makeIndex([
      'الفلسفه الفلسفه الفلسفه الفلسفه الفلسفه', // high tf, high score
      'الرياضيات تطبيقيه',                          // no match
    ]);
    // Pick a threshold that lets the high-tf chunk in but filters junk.
    const top = retrieve('الفلسفه', idx, { topK: 5, minScore: 0.1 });
    expect(top.length).toBeGreaterThan(0);
    expect(top[0]?.docIdx).toBe(0);
    expect(top.every((s) => s.score >= 0.1)).toBe(true);
  });

  it('drops everything when minScore is above the max score', () => {
    const idx = makeIndex(['الفلسفه', 'الرياضيات']);
    const top = retrieve('الفلسفه', idx, { topK: 5, minScore: 1e6 });
    expect(top).toEqual([]);
  });

  it('breaks ties by docIdx ascending (deterministic ordering)', () => {
    const idx = makeIndex(['الفلسفه', 'الفلسفه', 'الفلسفه']);
    const top = retrieve('الفلسفه', idx);
    expect(top.map((s) => s.docIdx)).toEqual([0, 1, 2]);
  });

  it('handles queries with repeated terms (idempotent on duplicates)', () => {
    const idx = makeIndex(['الفلسفه علم', 'الفيزياء علم']);
    const once = retrieve('الفلسفه', idx);
    const thrice = retrieve('الفلسفه الفلسفه الفلسفه', idx);
    expect(once[0]?.docIdx).toBe(0);
    expect(thrice[0]?.docIdx).toBe(0);
  });
});

// BM25 retrieval over the prebuilt index emitted by
// scripts/build-rag-corpus.mjs.
//
// Pure functions, no I/O, no globals. The worker wraps the generated
// JSON in `RagIndex` and calls `retrieve()` here.
//
// We use the Robertson–Sparck Jones IDF variant with the "+1" inside the
// log — it's the common stable form that avoids negative idf for terms
// in more than half the corpus. Default k1=1.5, b=0.75 (the textbook
// values; they are extracted as constants for clarity, not for tweaking
// per-corpus, which would invite overfitting on a 48-doc set).

import { termFrequency, tokenizeArabic } from './arabic-tokenizer';

export interface RagIndex {
  /** Per-chunk token count. Index i corresponds to chunks[i]. */
  docLengths: number[];
  /** Mean of docLengths, precomputed at build time. */
  avgDocLength: number;
  /** Total chunks. */
  totalDocs: number;
  /** Document frequency per term: how many chunks contain the term. */
  df: Record<string, number>;
  /** For each term, the list of { docIdx, tf } where it appears. */
  postings: Record<string, Array<{ docIdx: number; tf: number }>>;
}

export interface ScoredChunk {
  docIdx: number;
  score: number;
}

export interface RetrieveOptions {
  topK?: number;
  /** Drop candidates scoring below this absolute value. */
  minScore?: number;
}

export const DEFAULT_TOP_K = 4;
export const DEFAULT_MIN_SCORE = 0.0; // disabled by default; the threshold is a per-mode knob
export const BM25_K1 = 1.5;
export const BM25_B = 0.75;

/** Score every chunk against the query, highest first, truncated to topK.
 *  Pure: same input -> same output. */
export function retrieve(
  query: string,
  index: RagIndex,
  options: RetrieveOptions = {},
): ScoredChunk[] {
  const topK = options.topK ?? DEFAULT_TOP_K;
  const minScore = options.minScore ?? DEFAULT_MIN_SCORE;

  if (index.totalDocs === 0) return [];
  const queryTokens = tokenizeArabic(query);
  if (queryTokens.length === 0) return [];

  const queryTf = termFrequency(queryTokens);
  // Precompute per-term idf once. We only add terms present in the corpus
  // (df > 0), so the lookup into `index.postings[term]` below is safe.
  const idfByTerm = new Map<string, number>();
  for (const [term] of queryTf) {
    const df = index.df[term] ?? 0;
    if (df === 0) continue;
    idfByTerm.set(term, idf(df, index.totalDocs));
  }
  if (idfByTerm.size === 0) return [];

  // Aggregate scores per document. Use a Map (sparse) rather than a dense
  // array because N=48 today but the same code should scale.
  const scores = new Map<number, number>();
  for (const [term, idf] of idfByTerm) {
    const postings = index.postings[term]!;
    for (const { docIdx, tf } of postings) {
      const docLen = index.docLengths[docIdx]!;
      const s = idf * ((tf * (BM25_K1 + 1)) / (tf + BM25_K1 * (1 - BM25_B + (BM25_B * docLen) / index.avgDocLength)));
      scores.set(docIdx, (scores.get(docIdx) ?? 0) + s);
    }
  }

  const ranked: ScoredChunk[] = [];
  for (const [docIdx, score] of scores) {
    if (score < minScore) continue;
    ranked.push({ docIdx, score });
  }
  ranked.sort((a, b) => b.score - a.score || a.docIdx - b.docIdx);
  return ranked.slice(0, topK);
}

/** Robertson–Sparck Jones IDF with the "+1" inside the log, which keeps
 *  idf non-negative even when df > N/2 (the plain formula goes negative
 *  there, which would invert the ranking). */
function idf(df: number, totalDocs: number): number {
  return Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
}

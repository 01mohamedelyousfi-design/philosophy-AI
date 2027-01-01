// Arabic text normalizer + tokenizer, used both for indexing and querying.
//
// Why hand-rolled (no `natural`, no `wink-tokenizer`): the constitution
// (C-4) forbids extra deps without justification. A 20-line normalizer
// covers our case (≈ 4 500 unique terms in the corpus) and the test
// suite pins its behavior. A drift between the build-time indexer
// (scripts/build-rag-corpus.mjs) and this runtime normalizer is guarded
// by tests/functions/rag-corpus.test.ts, which round-trips a known
// query against the generated artifact.
//
// Normalization order (see tests for the pinned behavior):
//   1. strip Arabic diacritics (tashkeel + Quranic marks)
//   2. strip tatweel ـ (a typesetting elongation that breaks matching)
//   3. آ أ إ -> ا   (alef forms -> bare alef)
//   4. ى -> ي         (alef maqsura -> yaa)
//   5. ة -> ه         (taa marbuta -> haa, optional but helps recall)
//   6. lowercase (Arabic has no case; only affects Latin fragments)
//   7. split on any non-letter / non-number run
//   8. drop tokens shorter than 2 chars
//
// Exported helpers stay pure: no regex state, no shared mutable maps.

/** Strip Arabic diacritics, tatweel, and apply the alef/yaa/taa marbuta
 *  normalizations the build-time indexer also applies. */
export function normalizeArabic(input: string): string {
  return input
    .replace(ARABIC_DIACRITICS, '')
    .replace(TATWEEL, '')
    .replace(ALIF_FORMS, ALEF)
    .replace(YAA_MAQSURA, YAA)
    .replace(TAA_MARBUTA, HAA)
    .toLowerCase();
}

/** Tokenize + normalize. Returns the dedup-preserving list of tokens in
 *  document order. Suitable for both indexing (use length for docLen) and
 *  querying. */
export function tokenizeArabic(input: string): string[] {
  const normalized = normalizeArabic(input);
  const tokens: string[] = [];
  for (const piece of normalized.split(NON_LETTER)) {
    if (piece.length >= MIN_TOKEN_LENGTH) tokens.push(piece);
  }
  return tokens;
}

/** Count occurrences of each token in a tokenized list. */
export function termFrequency(tokens: readonly string[]): Map<string, number> {
  const tf = new Map<string, number>();
  for (const t of tokens) {
    tf.set(t, (tf.get(t) ?? 0) + 1);
  }
  return tf;
}

// --- Internal: character classes --------------------------------------

const ARABIC_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/g;
const TATWEEL = /\u0640/g;
const NON_LETTER = /[^\p{L}\p{N}]+/u;

const ALEF = '\u0627';
const YAA = '\u064A';
const HAA = '\u0647';
const ALIF_FORMS = /[\u0622\u0623\u0625]/g; // آ أ إ
const YAA_MAQSURA = /\u0649/g; // ى
const TAA_MARBUTA = /\u0629/g; // ة

const MIN_TOKEN_LENGTH = 2;

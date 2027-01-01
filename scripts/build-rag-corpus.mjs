// Build-time RAG corpus bundler.
//
// Reads data/rag/philo_morocco_rag_dataset.jsonl, validates every chunk,
// builds a BM25 inverted index using the same Arabic normalizer the
// runtime uses (kept inline here so the build has zero runtime deps), and
// emits one committed-ready JSON the worker imports.
//
// Why bundle: the dataset is small (≈230 KB), static, and per-build
// deterministic. Mirroring scripts/build-skills.mjs keeps the data plane
// in the repo with no extra infrastructure. Worker bundle grows ≈ 250 KB;
// Cloudflare Workers' 10 MB limit is comfortable.
//
// Output shape: { generatedAt, chunks[], index: { docLengths, avgDocLength,
// totalDocs, df, postings } }
//
// All file I/O is explicit UTF-8 so Arabic survives Windows tooling.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const corpusPath = join(root, 'data', 'rag', 'philo_morocco_rag_dataset.jsonl');
const outDir = join(root, 'src', 'data', 'generated');
const outPath = join(outDir, 'rag.generated.json');

// --- Arabic normalizer (mirrors src/lib/arabic-tokenizer.ts) -----------
//
// Single source of truth would be nicer, but the build script is a
// plain Node ESM module and the runtime tokenizer is TypeScript. The
// normalizer is tiny and stable; we keep both copies in sync by shape
// and verify via tests that the runtime tokenizer behaves the same as
// the indexer (tests/functions/rag-corpus.test.ts asserts a known
// query against the build artifact).

const ARABIC_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/g;
const TATWEEL = /\u0640/g;
const NON_LETTER = /[^\p{L}\p{N}]+/u;
const ALIF_FORMS = /[\u0622\u0623\u0625]/g; // آ أ إ -> ا
const YAA_FORMS = /[\u0649]/g; // ى -> ي
const TAA_MARBUTA = /[\u0629]/g; // ة -> ه

export function normalizeArabic(text) {
  return text
    .replace(ARABIC_DIACRITICS, '')
    .replace(TATWEEL, '')
    .replace(ALIF_FORMS, '\u0627')
    .replace(YAA_FORMS, '\u064A')
    .replace(TAA_MARBUTA, '\u0647')
    .toLowerCase();
}

export function tokenizeArabic(text) {
  const normalized = normalizeArabic(text);
  const tokens = [];
  for (const piece of normalized.split(NON_LETTER)) {
    if (piece.length >= 2) tokens.push(piece);
  }
  return tokens;
}

// --- Validation -------------------------------------------------------

const REQUIRED_TOP_LEVEL = ['id', 'text', 'metadata'];
const REQUIRED_METADATA = [
  'source_document',
  'source_title',
  'country',
  'year',
  'issuer',
  'document_type',
  'section_path',
  'sections_included',
  'page_start',
  'page_end',
  'language',
  'word_count',
  'char_count',
  'extraction_method',
];

function validateChunk(raw, lineNumber) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`rag: line ${lineNumber} is not a JSON object`);
  }
  for (const field of REQUIRED_TOP_LEVEL) {
    if (!(field in raw)) {
      throw new Error(`rag: line ${lineNumber} is missing required field "${field}"`);
    }
  }
  if (typeof raw.id !== 'string' || raw.id.length === 0) {
    throw new Error(`rag: line ${lineNumber} has invalid id`);
  }
  if (typeof raw.text !== 'string' || raw.text.length === 0) {
    throw new Error(`rag: line ${lineNumber} (${raw.id}) has empty text`);
  }
  const md = raw.metadata;
  if (md === null || typeof md !== 'object' || Array.isArray(md)) {
    throw new Error(`rag: line ${lineNumber} (${raw.id}) metadata must be an object`);
  }
  for (const field of REQUIRED_METADATA) {
    if (!(field in md)) {
      throw new Error(`rag: line ${lineNumber} (${raw.id}) metadata is missing "${field}"`);
    }
  }
  if (typeof md.year !== 'number' || !Number.isFinite(md.year)) {
    throw new Error(`rag: line ${lineNumber} (${raw.id}) metadata.year must be a number`);
  }
  if (!Array.isArray(md.section_path)) {
    throw new Error(`rag: line ${lineNumber} (${raw.id}) metadata.section_path must be an array`);
  }
  if (!Array.isArray(md.sections_included)) {
    throw new Error(`rag: line ${lineNumber} (${raw.id}) metadata.sections_included must be an array`);
  }
  if (typeof md.page_start !== 'number' || typeof md.page_end !== 'number') {
    throw new Error(`rag: line ${lineNumber} (${raw.id}) metadata.page_start/page_end must be numbers`);
  }
}

// --- BM25 index build -------------------------------------------------

function buildIndex(chunks) {
  const docLengths = new Array(chunks.length);
  let totalLength = 0;
  const df = new Map(); // term -> number of docs containing term
  const postings = new Map(); // term -> [{ docIdx, tf }]

  for (let docIdx = 0; docIdx < chunks.length; docIdx++) {
    const tokens = tokenizeArabic(chunks[docIdx].text);
    docLengths[docIdx] = tokens.length;
    totalLength += tokens.length;

    // Count term frequency in this doc, deduplicating for df.
    const tf = new Map();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) ?? 0) + 1);
    }
    for (const [term, count] of tf) {
      df.set(term, (df.get(term) ?? 0) + 1);
      let list = postings.get(term);
      if (!list) {
        list = [];
        postings.set(term, list);
      }
      list.push({ docIdx, tf: count });
    }
  }

  // Convert Map -> plain object for JSON (smaller, faster at request time).
  const dfObj = Object.create(null);
  const postingsObj = Object.create(null);
  for (const [term, count] of df) dfObj[term] = count;
  for (const [term, list] of postings) postingsObj[term] = list;

  return {
    docLengths,
    avgDocLength: chunks.length === 0 ? 0 : totalLength / chunks.length,
    totalDocs: chunks.length,
    df: dfObj,
    postings: postingsObj,
  };
}

// --- Main -------------------------------------------------------------

function main() {
  const text = readFileSync(corpusPath, 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    throw new Error(`rag: corpus ${corpusPath} is empty`);
  }

  const chunks = [];
  const seenIds = new Set();
  for (let i = 0; i < lines.length; i++) {
    let raw;
    try {
      raw = JSON.parse(lines[i]);
    } catch (e) {
      throw new Error(`rag: line ${i + 1} is not valid JSON: ${e.message}`);
    }
    validateChunk(raw, i + 1);
    if (seenIds.has(raw.id)) {
      throw new Error(`rag: duplicate chunk id "${raw.id}" at line ${i + 1}`);
    }
    seenIds.add(raw.id);
    chunks.push({
      id: raw.id,
      text: raw.text,
      metadata: raw.metadata,
    });
  }

  const index = buildIndex(chunks);

  const out = {
    generatedAt: new Date().toISOString(),
    chunkCount: chunks.length,
    chunks,
    index,
  };

  mkdirSync(outDir, { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(out)}\n`, 'utf8');
  console.log(
    `build-rag: bundled ${chunks.length} chunks ` +
      `(vocab=${Object.keys(index.df).length}, avgLen=${index.avgDocLength.toFixed(1)}) ` +
      `-> src/data/generated/rag.generated.json`,
  );
}

main();

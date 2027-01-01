// Server-side RAG corpus wrapper.
//
// Imports the prebuilt BM25 index emitted by scripts/build-rag-corpus.mjs.
// The file is a static JSON committed to the repo; the worker bundles it
// at build time (matches the skills.generated.json pattern — see D4 in
// specs). No runtime filesystem reads.
//
// `retrieveContext` is the only function the chat handler needs: feed it
// the user's latest question, get back (1) the source list to surface in
// `meta.sources` and (2) the raw chunk texts to format into the prompt
// via rag-context.ts.

import type { RagIndex } from '../../../src/lib/bm25';
import { retrieve as bm25Retrieve } from '../../../src/lib/bm25';
import type { RagSourceRef } from './types';
import { RAG_DEFAULT_TOP_K } from './types';
// Generated JSON, no .d.ts emitted. Cast to the GeneratedCorpus shape below.
import generated from '../../../src/data/generated/rag.generated.json';

interface GeneratedChunk {
  id: string;
  text: string;
  metadata: {
    source_document: string;
    source_title: string;
    country: string;
    year: number;
    issuer: string;
    document_type: string;
    section_path: string[];
    sections_included: string[];
    page_start: number;
    page_end: number;
    language: string;
    word_count: number;
    char_count: number;
    extraction_method: string;
  };
}

interface GeneratedCorpus {
  generatedAt: string;
  chunkCount: number;
  chunks: GeneratedChunk[];
  index: RagIndex;
}

const corpus = generated as GeneratedCorpus;

/** Raw chunk metadata, indexed by the corpus's docIdx. The `index` field
 *  on RagSourceRef is the per-response rank (1, 2, 3, …), assigned in
 *  retrieveContext, so the LLM and the client can talk about the same
 *  citation numbers in a given response. The stable identity is `id`. */
const CORPUS_REFS: Omit<RagSourceRef, 'index'>[] = corpus.chunks.map((chunk) => ({
  id: chunk.id,
  title: chunk.metadata.source_title,
  year: chunk.metadata.year,
  document: chunk.metadata.source_document,
  sectionPath: chunk.metadata.section_path,
  pageStart: chunk.metadata.page_start,
  pageEnd: chunk.metadata.page_end,
}));

export function getRagChunkCount(): number {
  return corpus.chunkCount;
}

export function getRagGeneratedAt(): string {
  return corpus.generatedAt;
}

/** Look up the full chunk text by its 1-based source index. */
export function getRagChunkText(sourceIndex: number): string | undefined {
  const idx = sourceIndex - 1;
  return corpus.chunks[idx]?.text;
}

export interface RetrievedContext {
  /** Empty when the query had no relevant matches in the corpus. */
  sources: RagSourceRef[];
  /** 1-based source indices into `sources` (same as RagSourceRef.index). */
  rankedIndices: number[];
}

/** Score the user query against the BM25 index and return the top-K
 *  matches. Returns an empty result when the corpus is empty or the
 *  query has no usable tokens — never throws. Source `index` is the
 *  1-based rank within this response (not the global docIdx). */
export function retrieveContext(query: string): RetrievedContext {
  if (corpus.chunkCount === 0) {
    return { sources: [], rankedIndices: [] };
  }
  const ranked = bm25Retrieve(query, corpus.index, { topK: RAG_DEFAULT_TOP_K });
  if (ranked.length === 0) {
    return { sources: [], rankedIndices: [] };
  }
  const sources: RagSourceRef[] = [];
  for (let i = 0; i < ranked.length; i++) {
    const r = ranked[i]!;
    const ref = CORPUS_REFS[r.docIdx];
    if (ref) {
      sources.push({ ...ref, index: i + 1 });
    }
  }
  return { sources, rankedIndices: sources.map((s) => s.index) };
}

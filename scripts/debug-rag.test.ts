// One-off diagnostic: run the live production query through the real BM25
// module and the generated corpus, so we can see why the deployed worker
// returned `{"sources":[]}`.
// Remove after debugging.

import { describe, it } from 'vitest';
import { retrieve } from '../src/lib/bm25';
import { tokenizeArabic } from '../src/lib/arabic-tokenizer';
import generated from '../src/data/generated/rag.generated.json';

interface ChunkLike {
  id: string;
  metadata: { source_document: string; year: number; page_start: number; page_end: number };
}
const corpus = generated as unknown as { chunkCount: number; chunks: ChunkLike[]; index: import('../src/lib/bm25').RagIndex };

describe('debug-rag', () => {
  it('ranks the production query', () => {
    const query = 'ما المنهاج المغربي للفلسفة في السنة الأولى من البكالوريا؟';
    const tokens = tokenizeArabic(query);
    console.log('Query:   ', query);
    console.log('Tokens:  ', tokens.join(' | '));
    const ranked = retrieve(query, corpus.index, { topK: 4 });
    console.log(`Top-${ranked.length}:`);
    for (const r of ranked) {
      const c = corpus.chunks[r.docIdx]!;
      console.log(
        `  score=${r.score.toFixed(3)}  id=${c.id}  year=${c.metadata.year}  p.${c.metadata.page_start}-${c.metadata.page_end}`,
      );
    }
    if (ranked.length === 0) {
      const q = new Set(tokens);
      console.log('No match. Vocab intersection:');
      let hits = 0;
      for (const t of q) {
        if (corpus.index.df[t]) {
          hits++;
          console.log(`  ${t} -> df=${corpus.index.df[t]}`);
        }
      }
      console.log(`Query tokens: ${q.size}  In corpus: ${hits}`);
    }
  });
});

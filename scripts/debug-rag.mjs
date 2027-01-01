// Quick local debug of the RAG retrieval on the production query.
// Run: node scripts/debug-rag.mjs "<arabic query>"

import { retrieve } from '../src/lib/bm25.js';
import { tokenizeArabic } from '../src/lib/arabic-tokenizer.js';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const corpus = JSON.parse(fs.readFileSync(join(root, 'src/data/generated/rag.generated.json'), 'utf8'));

const query = process.argv[2] ?? 'ما المنهاج المغربي للفلسفة في السنة الأولى من البكالوريا؟';
console.log('Query:    ', query);
console.log('Tokens:   ', tokenizeArabic(query).join(' | '));

const ranked = retrieve(query, corpus.index, { topK: 4 });
console.log(`\nTop-${ranked.length} results:`);
for (const r of ranked) {
  const c = corpus.chunks[r.docIdx];
  console.log(`  score=${r.score.toFixed(3)}  id=${c.id}  year=${c.metadata.year}  p.${c.metadata.page_start}-${c.metadata.page_end}`);
}

if (ranked.length === 0) {
  console.log('\nNo match. Vocab intersection:');
  const qTokens = new Set(tokenizeArabic(query));
  let hits = 0;
  for (const t of qTokens) {
    if (corpus.index.df[t]) {
      hits++;
      console.log(`  ${t} -> df=${corpus.index.df[t]}`);
    }
  }
  console.log(`Total query tokens: ${qTokens.size}  In corpus: ${hits}`);
}

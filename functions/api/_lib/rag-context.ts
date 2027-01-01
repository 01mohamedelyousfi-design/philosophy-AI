// Pure formatter for the RAG context block injected into the LLM prompt.
//
// Returns a single system message that:
//   1. tells the model the block is from the official Moroccan curriculum,
//   2. tells it how to cite ([1], [2], ... matching the order below),
//   3. tells it to admit gaps honestly when the context doesn't cover
//      the question (the constitution's "no fabricated citations" rule
//      — see specs/philosophy-agent/constitution.md, principle 2).
//
// The block is truncated if the formatted text exceeds the budget so a
// noisy query can't blow up the prompt; in that case the [N] numbers in
// the footer still match the indices in RagSourceRef.index because we
// keep earlier (higher-ranked) chunks whole.

import { getRagChunkText } from './rag-corpus';
import { RAG_MAX_CONTEXT_CHARS } from './types';
import type { RagSourceRef, WireMessage } from './types';

const HEADER = `# السياق من المنهاج المغربي الرسمي للفلسفة

القطع أدناه مستمدة من وثائق وزارة التربية الوطنية المغربية. اعتمدها
مرجعًا رئيسيًا حين يكون السؤال متعلقًا بالمنهاج أو التقويم أو الكفايات
أو المجزوءات. إذا ذكرت شيئًا منها فاستخدم الترقيم [1] [2] ... حسب
ترتيبها أدناه، واذكر اسم الوثيقة وسنة الإصدار والصفحة. إذا لم يُجِب
السياق عن السؤال فصرّح بذلك بوضوح ولا تخترع إجابة.

`;

/** Render a single numbered chunk block. Pure: deterministic on input. */
export function formatRagChunk(index: number, source: RagSourceRef): string {
  const text = getRagChunkText(index) ?? '';
  const section = source.sectionPath.length > 0 ? ` — ${source.sectionPath.join(' / ')}` : '';
  const page =
    source.pageStart === source.pageEnd
      ? ` — ص ${source.pageStart}`
      : ` — ص ${source.pageStart}-${source.pageEnd}`;
  return `[${source.index}] ${source.title} (${source.year})${page}${section}\n${text.trim()}\n\n`;
}

/** Build the full system message. Returns null when the caller has no
 *  source refs at all — the chat handler then omits the message entirely
 *  and proceeds with the base + skill prompt. */
export function buildRagSystemMessage(sources: RagSourceRef[]): WireMessage | null {
  if (sources.length === 0) return null;

  // Greedy fill within the character budget. Earlier (higher-ranked)
  // chunks win; later ones are dropped if we run out of room.
  let body = '';
  const included: RagSourceRef[] = [];
  for (const source of sources) {
    const chunk = formatRagChunk(source.index, source);
    if (body.length + chunk.length > RAG_MAX_CONTEXT_CHARS && included.length > 0) break;
    body += chunk;
    included.push(source);
  }

  return {
    role: 'system',
    content: HEADER + body.trimEnd(),
  };
}

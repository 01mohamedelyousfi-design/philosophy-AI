// Deterministic system-prompt assembly: base persona + active skill prompt,
// plus an optional RAG context block when retrieval produced one.
//
// The final message order sent to the LLM is:
//   [ system: base + skill, system: rag context (optional), ...userMsgs ]
//
// Keeping the RAG context as its own system message (rather than appending
// to the base prompt) means the cache lifetime of the base+skill block is
// preserved across requests that hit different curriculum sections — which
// matters once we move to a non-free model with input-token pricing.

import { getRagChunkCount } from './rag-corpus';
import { buildRagSystemMessage } from './rag-context';
import { BASE_SYSTEM_PROMPT, getSkill } from './skills';
import type { RagSourceRef, WireMessage } from './types';

const SKILL_HEADER = '\n\n---\n\n# تعليمات المهارة النشطة\n\n';

export function assembleSystemPrompt(modeId: string): string {
  const skill = getSkill(modeId);
  if (!skill) {
    throw new Error(`Unknown skill id: ${modeId}`);
  }
  return BASE_SYSTEM_PROMPT + SKILL_HEADER + skill.promptText;
}

export interface AssembleOptions {
  /** 1-based source indices to embed in the prompt (already ranked by BM25). */
  sources?: RagSourceRef[];
}

/** Build the full messages array sent to the LLM. */
export function assembleMessages(
  modeId: string,
  userMessages: WireMessage[],
  options: AssembleOptions = {},
): WireMessage[] {
  const basePrompt = assembleSystemPrompt(modeId);
  const messages: WireMessage[] = [{ role: 'system', content: basePrompt }];
  const ragMessage = options.sources ? buildRagSystemMessage(options.sources) : null;
  if (ragMessage) messages.push(ragMessage);
  messages.push(...userMessages);
  return messages;
}

/** Re-export for tests / observability. */
export { getRagChunkCount };

// Server-side types and constants (mirrored client-side in src/lib/types.ts).

export const DEFAULT_MODEL = 'qwen4-max';

// Workspace-bound Alibaba Cloud Model Studio (Bailian / DashScope) endpoint.
// The API key is scoped to a specific workspace (`ws-io2ueneaeh2zy3ku`,
// Singapore region, `ap-southeast-1`) and is only valid at this host. To
// point at a different workspace or region, replace the host below — the
// rest of the URL path stays the same.
export const ALIBABA_CHAT_URL =
  'https://ws-io2ueneaeh2zy3ku.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions';
export const ALIBABA_MODELS_URL =
  'https://ws-io2ueneaeh2zy3ku.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/models';
export const MAX_PAYLOAD_BYTES = 128 * 1024;
export const DEFAULT_RATE_LIMIT_PER_MIN = 20;

/** Maximum number of retrieved chunks injected into a single request. */
export const RAG_DEFAULT_TOP_K = 4;
/** Soft cap on the total characters of the injected context block — keeps
 *  the prompt from growing unboundedly on noisy queries. */
export const RAG_MAX_CONTEXT_CHARS = 8_000;

export type SkillId =
  | 'philosophy-tutor'
  | 'sophist'
  | 'aflatoon'
  | 'tawjih-assistant';

export type ModeId = SkillId | 'auto';

export interface WireMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatRequest {
  messages: WireMessage[];
  /** `auto` has already been resolved to a concrete skill id by the caller. */
  modeId: string;
  model: string;
  webSearch: boolean;
}

export interface ChatUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}

/** One source surfaced to the client and shown under an assistant reply.
 *  `index` is the 1-based citation number the LLM sees in the context block
 *  (so the UI can render `[1] document — year, p. N` style footers). */
export interface RagSourceRef {
  index: number;
  id: string;
  title: string;
  year: number;
  document: string;
  sectionPath: string[];
  pageStart: number;
  pageEnd: number;
}

export interface ChatMeta {
  model?: string;
  usage?: ChatUsage;
  /** When the worker injected curriculum context, the source list that
   *  was given to the LLM. Empty array = "retrieval ran, nothing matched";
   *  absent field = "retrieval skipped for this mode" (e.g. the user's
   *  selected skill is opted out of RAG). */
  sources?: RagSourceRef[];
}

/** Normalized events emitted by our backend (the terminal [DONE] is added by chat.ts). */
export type ChatStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'meta'; meta: ChatMeta }
  | { type: 'error'; message: string };

export interface SkillRegistryEntry {
  id: string;
  nameAr: string;
  descriptionAr: string;
  helpAr: string;
  promptText: string;
  cues: string[];
  needsWeb: boolean;
  /** When true, the chat handler injects retrieved curriculum context for
   *  this skill. Default true; the build script propagates this from
   *  `skill.json`. */
  usesRag: boolean;
}

export interface Env {
  ALIBABA_API_KEY?: string;
  RATE_LIMIT_PER_MIN?: string;
  /** When '0' (or 'false'), forces RAG off for this environment. */
  RAG_DISABLED?: string;
}

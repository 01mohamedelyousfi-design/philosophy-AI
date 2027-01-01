// Client-side domain types (mirrored server-side in functions/api/_lib/types.ts).

export const DEFAULT_MODEL = 'qwen4-max';

export type SkillId =
  | 'philosophy-tutor'
  | 'sophist'
  | 'aflatoon'
  | 'tawjih-assistant';

/** `auto` is a client-only concept: the router resolves it before sending. */
export type ModeId = SkillId | 'auto';

export type ChatRole = 'user' | 'assistant' | 'system';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  /** Raw markdown for assistant messages, plain text for user messages. */
  text: string;
  /** Mode active when the message was produced (rendered as a chip). */
  modeId: ModeId;
  createdAt: number;
  /** Marks a backend error bubble (still a readable Arabic message). */
  error: boolean;
  /** Transient: a stream is still in flight (never persisted). */
  pending: boolean;
  /** Curriculum sources used for this assistant reply (RAG). Rendered as
   *  a "المصادر" footer in MessageBubble when present. */
  sources?: ClientRagSource[];
}

export interface Settings {
  model: string;
  webSearch: boolean;
  modeId: ModeId;
}

export interface PersistedState {
  version: number;
  messages: ChatMessage[];
  settings: Settings;
}

/** Wire message shape sent to POST /api/chat. */
export interface WireMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatRequestPayload {
  messages: WireMessage[];
  modeId: ModeId;
  model?: string;
  webSearch?: boolean;
}

export interface ChatUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}

/** Subset of the server RagSourceRef the client actually uses. */
export interface ClientRagSource {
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
  sources?: ClientRagSource[];
}

/** Normalized stream events emitted by our backend and consumed by the UI. */
export type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'meta'; meta: ChatMeta }
  | { type: 'error'; message: string }
  | { type: 'done' };

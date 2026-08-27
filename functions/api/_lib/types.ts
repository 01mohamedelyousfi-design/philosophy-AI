// Server-side types and constants (mirrored client-side in src/lib/types.ts).

export const DEFAULT_MODEL = 'deepseek/deepseek-chat-v3-0324:free';
export const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';
export const X_TITLE = 'Hakeem (MahabatLhikma)';
export const MAX_PAYLOAD_BYTES = 128 * 1024;
export const DEFAULT_RATE_LIMIT_PER_MIN = 20;
export const DEV_REFERER = 'http://localhost:8788';

export type SkillId =
  | 'philosophy-tutor'
  | 'sophist'
  | 'aflatoon'
  | 'storm-research'
  | 'education-ai-agent'
  | 'tafalsouf-lesson-prep'
  | 'tawjih-assistant'
  | 'teach';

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

export interface ChatMeta {
  model?: string;
  usage?: ChatUsage;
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
}

export interface Env {
  OPENROUTER_API_KEY?: string;
  RATE_LIMIT_PER_MIN?: string;
  APP_URL?: string;
}

// Versioned localStorage persistence with corrupt-state reset.
//
// State is stored under a versioned key; load validates version and shape and
// falls back to defaults on anything malformed (never crashes the app). The
// storage object is injected so tests can use an in-memory fake.

import skillsClient from '../skills/generated/skills.client.json';
import { DEFAULT_MODEL } from './types';
import type { ChatMessage, ClientRagSource, PersistedState, Settings } from './types';

export const STATE_KEY = 'hakeem-state-v1';
export const STATE_VERSION = 1;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function defaultSettings(): Settings {
  // `philosophy-tutor` is the platform's default mode: when a user hasn't
  // explicitly picked a skill, the philosophy tutor answers their question
  // directly instead of routing through auto-detection.
  return { model: DEFAULT_MODEL, webSearch: false, modeId: 'philosophy-tutor' };
}

export function defaultState(): PersistedState {
  return { version: STATE_VERSION, messages: [], settings: defaultSettings() };
}

export function loadState(storage: StorageLike): PersistedState {
  const raw = storage.getItem(STATE_KEY);
  if (raw === null) return defaultState();

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return defaultState();
  }

  return normalizeState(parsed);
}

export function saveState(storage: StorageLike, state: PersistedState): void {
  storage.setItem(STATE_KEY, JSON.stringify(state));
}

export function clearState(storage: StorageLike): void {
  storage.removeItem(STATE_KEY);
}

function normalizeState(parsed: unknown): PersistedState {
  if (!isRecord(parsed) || parsed.version !== STATE_VERSION) {
    // Unknown / future version: v1 has no migrations, so reset to defaults.
    return defaultState();
  }

  const messages = sanitizeMessages(parsed.messages);
  const settings = sanitizeSettings(parsed.settings);
  if (!messages || !settings) return defaultState();

  return { version: STATE_VERSION, messages, settings };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeMessages(value: unknown): ChatMessage[] | null {
  if (!Array.isArray(value)) return null;

  const messages: ChatMessage[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    if (
      typeof item.id !== 'string' ||
      typeof item.text !== 'string' ||
      typeof item.createdAt !== 'number' ||
      typeof item.modeId !== 'string'
    ) {
      return null;
    }
    if (item.role !== 'user' && item.role !== 'assistant' && item.role !== 'system') {
      return null;
    }

    messages.push({
      id: item.id,
      role: item.role,
      text: item.text,
      modeId: item.modeId as ChatMessage['modeId'],
      createdAt: item.createdAt,
      error: item.error === true,
      // A stream can never survive a reload; pending is always reset.
      pending: false,
      sources: sanitizeSources(item.sources),
    });
  }

  return messages;
}

/** Validate a persisted `sources` array. Drop the whole field on any
 *  malformed entry so a corrupted row never poisons a future reload. */
function sanitizeSources(value: unknown): ClientRagSource[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: ClientRagSource[] = [];
  for (const item of value) {
    if (!isRecord(item)) return undefined;
    if (
      typeof item.id !== 'string' ||
      typeof item.title !== 'string' ||
      typeof item.document !== 'string' ||
      typeof item.year !== 'number' ||
      typeof item.pageStart !== 'number' ||
      typeof item.pageEnd !== 'number' ||
      typeof item.index !== 'number' ||
      !Array.isArray(item.sectionPath) ||
      !item.sectionPath.every((p) => typeof p === 'string')
    ) {
      return undefined;
    }
    out.push({
      id: item.id,
      title: item.title,
      document: item.document,
      year: item.year,
      pageStart: item.pageStart,
      pageEnd: item.pageEnd,
      index: item.index,
      sectionPath: item.sectionPath as string[],
    });
  }
  return out.length === 0 ? undefined : out;
}

function sanitizeSettings(value: unknown): Settings | null {
  if (!isRecord(value)) return null;
  if (typeof value.model !== 'string' || value.model.length === 0) return null;
  if (typeof value.webSearch !== 'boolean') return null;
  if (typeof value.modeId !== 'string' || value.modeId.length === 0) return null;

  // Reject stale modeIds left over from older builds (the server will refuse
  // anything outside the live skill registry with "وضع غير معروف"). The
  // client also accepts 'auto' as a routing pseudo-mode.
  const validModeIds = new Set<string>([
    'auto',
    ...(skillsClient.skills as { id: string }[]).map((s) => s.id),
  ]);
  const modeId = validModeIds.has(value.modeId) ? value.modeId : 'philosophy-tutor';

  return {
    model: value.model,
    webSearch: value.webSearch,
    modeId: modeId as Settings['modeId'],
  };
}

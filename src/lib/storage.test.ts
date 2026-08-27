import { describe, expect, it } from 'vitest';

import {
  clearState,
  defaultState,
  loadState,
  saveState,
  STATE_KEY,
  STATE_VERSION,
  type StorageLike,
} from './storage';
import type { PersistedState } from './types';

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  map: Map<string, string>;
} {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

const validState: PersistedState = {
  version: STATE_VERSION,
  messages: [
    {
      id: '1',
      role: 'user',
      text: 'سؤال',
      modeId: 'philosophy-tutor',
      createdAt: 1000,
      error: false,
      pending: false,
    },
  ],
  settings: { model: 'deepseek/deepseek-chat-v3-0324:free', webSearch: false, modeId: 'auto' },
};

describe('loadState', () => {
  it('returns defaults when nothing is stored', () => {
    expect(loadState(memoryStorage())).toEqual(defaultState());
  });

  it('returns defaults on invalid JSON', () => {
    expect(loadState(memoryStorage({ [STATE_KEY]: '{not json' }))).toEqual(defaultState());
  });

  it('loads a valid v1 state', () => {
    const storage = memoryStorage({ [STATE_KEY]: JSON.stringify(validState) });
    expect(loadState(storage)).toEqual(validState);
  });

  it('resets on a future version', () => {
    const future = { ...validState, version: 2 };
    expect(loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(future) }))).toEqual(defaultState());
  });

  it('resets when version is missing', () => {
    const missing = { messages: validState.messages, settings: validState.settings };
    expect(loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(missing) }))).toEqual(defaultState());
  });

  it('resets when messages are not an array', () => {
    const bad = { ...validState, messages: 'nope' };
    expect(loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(bad) }))).toEqual(defaultState());
  });

  it('resets when a message entry is not a record', () => {
    const bad = { ...validState, messages: [null] };
    expect(loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(bad) }))).toEqual(defaultState());
  });

  it('resets when a message is missing a field', () => {
    const { id: _id, ...rest } = validState.messages[0]!;
    const bad = { ...validState, messages: [rest] };
    expect(loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(bad) }))).toEqual(defaultState());
  });

  it('resets when a message has an unknown role', () => {
    const bad = { ...validState, messages: [{ ...validState.messages[0]!, role: 'admin' }] };
    expect(loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(bad) }))).toEqual(defaultState());
  });

  it('resets when settings are invalid', () => {
    expect(
      loadState(memoryStorage({ [STATE_KEY]: JSON.stringify({ ...validState, settings: null }) })),
    ).toEqual(defaultState());

    expect(
      loadState(
        memoryStorage({
          [STATE_KEY]: JSON.stringify({ ...validState, settings: { model: '', webSearch: false, modeId: 'auto' } }),
        }),
      ),
    ).toEqual(defaultState());

    expect(
      loadState(
        memoryStorage({
          [STATE_KEY]: JSON.stringify({ ...validState, settings: { model: 'm', webSearch: 'yes', modeId: 'auto' } }),
        }),
      ),
    ).toEqual(defaultState());

    expect(
      loadState(
        memoryStorage({
          [STATE_KEY]: JSON.stringify({ ...validState, settings: { model: 'm', webSearch: false, modeId: '' } }),
        }),
      ),
    ).toEqual(defaultState());
  });

  it('coerces message.error to a boolean and resets pending', () => {
    const stored = {
      ...validState,
      messages: [{ ...validState.messages[0]!, error: 'yes', pending: true }],
    };
    const loaded = loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(stored) }));
    expect(loaded.messages[0]?.error).toBe(false);
    expect(loaded.messages[0]?.pending).toBe(false);
  });

  it('keeps error true when stored as true', () => {
    const stored = { ...validState, messages: [{ ...validState.messages[0]!, error: true }] };
    const loaded = loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(stored) }));
    expect(loaded.messages[0]?.error).toBe(true);
  });
});

describe('saveState / clearState', () => {
  it('writes the state as JSON', () => {
    const storage = memoryStorage();
    saveState(storage, validState);
    expect(JSON.parse(storage.map.get(STATE_KEY)!)).toEqual(validState);
  });

  it('removes the state key on clear', () => {
    const storage = memoryStorage({ [STATE_KEY]: JSON.stringify(validState) });
    clearState(storage);
    expect(storage.map.has(STATE_KEY)).toBe(false);
  });
});

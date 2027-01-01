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
  settings: { model: 'minimax/minimax-m3:free', webSearch: false, modeId: 'auto' },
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

  it('coerces a stale modeId from an older build back to the default', () => {
    // Regression: localStorage from an earlier build with a modeId the live
    // registry doesn't know (e.g. "lesson-builder") used to be sent as-is to
    // the server, which then returned "وضع غير معروف". Now we coerce the
    // stale id back to the safe default and keep the rest of the settings.
    const stored = {
      ...validState,
      settings: { model: 'm', webSearch: true, modeId: 'lesson-builder' },
    };
    const loaded = loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(stored) }));
    expect(loaded.settings.modeId).toBe('philosophy-tutor');
    expect(loaded.settings.model).toBe('m');
    expect(loaded.settings.webSearch).toBe(true);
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

  it('persists sources on assistant messages when valid', () => {
    const stored = {
      ...validState,
      messages: [
        validState.messages[0]!,
        {
          id: '2',
          role: 'assistant',
          text: 'جواب',
          modeId: 'philosophy-tutor',
          createdAt: 2000,
          error: false,
          pending: false,
          sources: [
            {
              index: 1,
              id: 'philo4u-2007-001',
              title: 'توجيهات 2007',
              year: 2007,
              document: 'Philo4u.pdf',
              sectionPath: ['القسم الأول'],
              pageStart: 1,
              pageEnd: 2,
            },
          ],
        },
      ],
    };
    const loaded = loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(stored) }));
    expect(loaded.messages[1]?.sources).toHaveLength(1);
    expect(loaded.messages[1]?.sources?.[0]?.id).toBe('philo4u-2007-001');
  });

  it('drops the sources field when the stored array is malformed', () => {
    const stored = {
      ...validState,
      messages: [
        validState.messages[0]!,
        {
          id: '2',
          role: 'assistant',
          text: 'جواب',
          modeId: 'philosophy-tutor',
          createdAt: 2000,
          error: false,
          pending: false,
          // Not an array -> sanitizeSources returns undefined.
          sources: 'oops',
        },
      ],
    };
    const loaded = loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(stored) }));
    expect(loaded.messages[1]?.sources).toBeUndefined();
  });

  it('drops the sources field when one entry has a non-string section path element', () => {
    const stored = {
      ...validState,
      messages: [
        validState.messages[0]!,
        {
          id: '2',
          role: 'assistant',
          text: 'جواب',
          modeId: 'philosophy-tutor',
          createdAt: 2000,
          error: false,
          pending: false,
          sources: [
            {
              index: 1,
              id: 'x',
              title: 't',
              year: 2020,
              document: 'd',
              sectionPath: ['ok', 42], // mixed types -> rejected
              pageStart: 1,
              pageEnd: 1,
            },
          ],
        },
      ],
    };
    const loaded = loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(stored) }));
    expect(loaded.messages[1]?.sources).toBeUndefined();
  });

  it('drops the sources field when a required field is missing', () => {
    const stored = {
      ...validState,
      messages: [
        validState.messages[0]!,
        {
          id: '2',
          role: 'assistant',
          text: 'جواب',
          modeId: 'philosophy-tutor',
          createdAt: 2000,
          error: false,
          pending: false,
          sources: [{ index: 1, id: 'x' /* missing title, year, etc. */ }],
        },
      ],
    };
    const loaded = loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(stored) }));
    expect(loaded.messages[1]?.sources).toBeUndefined();
  });

  it('drops the sources field when an entry is not a record', () => {
    const stored = {
      ...validState,
      messages: [
        validState.messages[0]!,
        {
          id: '2',
          role: 'assistant',
          text: 'جواب',
          modeId: 'philosophy-tutor',
          createdAt: 2000,
          error: false,
          pending: false,
          sources: [null],
        },
      ],
    };
    const loaded = loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(stored) }));
    expect(loaded.messages[1]?.sources).toBeUndefined();
  });

  it('treats an empty sources array as undefined on load', () => {
    const stored = {
      ...validState,
      messages: [
        validState.messages[0]!,
        {
          id: '2',
          role: 'assistant',
          text: 'جواب',
          modeId: 'philosophy-tutor',
          createdAt: 2000,
          error: false,
          pending: false,
          sources: [],
        },
      ],
    };
    const loaded = loadState(memoryStorage({ [STATE_KEY]: JSON.stringify(stored) }));
    expect(loaded.messages[1]?.sources).toBeUndefined();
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

// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { strings } from './lib/i18n';

import App from './App';

vi.mock('./lib/api-client', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
  streamChat: vi.fn(async () =>
    (async function* () {
      yield { type: 'delta', text: 'هذا ' };
      yield { type: 'delta', text: 'جواب.' };
      yield { type: 'done' };
    })(),
  ),
  getModels: vi.fn(async () => ({ models: [], error: undefined })),
}));

describe('App send flow', () => {
  beforeEach(() => {
    globalThis.localStorage.clear();
  });

  it('streams an assistant reply after sending a message', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByPlaceholderText(strings.composerPlaceholder), 'ما الحقيقة؟');
    await user.click(screen.getByRole('button', { name: strings.send }));

    expect(await screen.findByText('ما الحقيقة؟')).toBeTruthy();
    expect(await screen.findByText('هذا جواب.')).toBeTruthy();
  });
});

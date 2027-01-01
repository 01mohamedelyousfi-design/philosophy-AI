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
  getHealth: vi.fn(async () => ({ ok: true, keyConfigured: true })),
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

  it('switches mode and populates the draft when clicking a mode showcase card', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByText(strings.exampleLabelSophist));

    const textarea = screen.getByPlaceholderText(strings.composerPlaceholder) as HTMLTextAreaElement;
    expect(textarea.value).toBe(strings.exampleSophist);
    expect(
      screen.getByRole('button', {
        name: `${strings.currentModeTooltip}: ${strings.exampleLabelSophist}`,
      }),
    ).toBeTruthy();
  });

  it('toggles web search directly from the composer and supports undo after clearing chat', async () => {
    const user = userEvent.setup();
    render(<App />);

    const webBtn = screen.getByRole('button', { name: strings.webSearchInactiveTooltip });
    expect(webBtn.getAttribute('aria-pressed')).toBe('false');
    await user.click(webBtn);
    expect(
      screen
        .getByRole('button', { name: strings.webSearchActiveTooltip })
        .getAttribute('aria-pressed'),
    ).toBe('true');

    await user.type(screen.getByPlaceholderText(strings.composerPlaceholder), 'سؤال تجريبي');
    await user.click(screen.getByRole('button', { name: strings.send }));
    expect(await screen.findByText('هذا جواب.')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: strings.newChatTooltip }));
    expect(screen.queryByText('سؤال تجريبي')).toBeNull();
    expect(screen.getByText(strings.clearUndoToast)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: strings.undoAction }));
    expect(screen.getByText('سؤال تجريبي')).toBeTruthy();
  });
});

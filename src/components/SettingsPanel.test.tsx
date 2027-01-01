// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { strings } from '../lib/i18n';

import { SettingsPanel } from './SettingsPanel';

vi.mock('../lib/api-client', () => ({
  getModels: vi.fn(async () => ({
    models: [
      { id: 'free/model:free', name: 'Free Model' },
      { id: 'paid/model', name: 'Paid Model' },
    ],
    error: undefined,
  })),
}));

describe('SettingsPanel', () => {
  it('renders the fetched model list and the free badge', async () => {
    render(
      <SettingsPanel
        open
        onClose={() => {}}
        settings={{ model: 'free/model:free', webSearch: false, modeId: 'auto' }}
        onChange={() => {}}
      />,
    );

    expect(await screen.findByText('Free Model')).toBeTruthy();
    expect(await screen.findByText('Paid Model')).toBeTruthy();
    expect(screen.getByText(strings.modelFreeBadge)).toBeTruthy();
    expect(screen.getByText(strings.webSearchLabel)).toBeTruthy();
  });

  it('filters the model list by the search query', async () => {
    const user = userEvent.setup();
    render(
      <SettingsPanel
        open
        onClose={() => {}}
        settings={{ model: 'm', webSearch: false, modeId: 'auto' }}
        onChange={() => {}}
      />,
    );

    expect(await screen.findByText('Free Model')).toBeTruthy();
    await user.type(screen.getByPlaceholderText(strings.modelSearchPlaceholder), 'paid');
    expect(screen.queryByText('Free Model')).toBeNull();
    expect(screen.getByText('Paid Model')).toBeTruthy();
  });

  it('renders health pill and closes when Escape is pressed', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <SettingsPanel
        open
        onClose={onClose}
        settings={{ model: 'm', webSearch: false, modeId: 'auto' }}
        onChange={() => {}}
        health={{ ok: true, keyConfigured: true }}
      />,
    );

    expect(await screen.findByText(strings.healthReady)).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

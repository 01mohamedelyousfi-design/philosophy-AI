// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { strings } from '../lib/i18n';
import { SKILL_MODES } from '../skills/skills';

import { ModeSelector } from './ModeSelector';

describe('ModeSelector', () => {
  it('renders 9 cards: auto + 8 skills', () => {
    const { container } = render(
      <ModeSelector modes={SKILL_MODES} selectedId="auto" onSelect={() => {}} />,
    );
    expect(container.querySelectorAll('[data-mode-id]')).toHaveLength(9);
  });

  it('renders the auto card with its Arabic name', () => {
    render(<ModeSelector modes={SKILL_MODES} selectedId="auto" onSelect={() => {}} />);
    expect(screen.getByText(strings.autoName)).toBeTruthy();
  });

  it('marks the selected card as pressed', () => {
    render(<ModeSelector modes={SKILL_MODES} selectedId="sophist" onSelect={() => {}} />);
    const pressed = screen.getAllByRole('button', { pressed: true });
    expect(pressed.length).toBeGreaterThanOrEqual(1);
  });

  it('shows the needs-web hint only for web-dependent modes', () => {
    const needsWebCount = SKILL_MODES.filter((m) => m.needsWeb).length;
    render(<ModeSelector modes={SKILL_MODES} selectedId="auto" onSelect={() => {}} />);
    expect(screen.getAllByText(strings.needsWebHint)).toHaveLength(needsWebCount);
  });

  it('toggles details to reveal the help text', async () => {
    const user = userEvent.setup();
    render(<ModeSelector modes={SKILL_MODES} selectedId="auto" onSelect={() => {}} />);
    const toggles = screen.getAllByRole('button', { name: strings.details });
    expect(toggles).toHaveLength(9);
    await user.click(toggles[0]!);
    expect(screen.getByText(strings.autoHelp)).toBeTruthy();
  });

  it('calls onSelect with the chosen skill id', async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    const first = SKILL_MODES[0]!;
    render(<ModeSelector modes={SKILL_MODES} selectedId="auto" onSelect={onSelect} />);
    await user.click(screen.getByRole('button', { name: new RegExp(first.nameAr) }));
    expect(onSelect).toHaveBeenCalledWith(first.id);
  });
});

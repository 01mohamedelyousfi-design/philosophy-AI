// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { strings } from '../lib/i18n';
import type { ChatMessage } from '../lib/types';
import { getSkillName } from '../skills/skills';

import { ChatPane } from './ChatPane';

const messages: ChatMessage[] = [
  {
    id: '1',
    role: 'user',
    text: 'ما الحقيقة؟',
    modeId: 'philosophy-tutor',
    createdAt: 1,
    error: false,
    pending: false,
  },
  {
    id: '2',
    role: 'assistant',
    text: 'الحقيقة هي تطابق الفكر مع الواقع.',
    modeId: 'philosophy-tutor',
    createdAt: 2,
    error: false,
    pending: false,
  },
];

describe('ChatPane', () => {
  it('renders messages with mode chips and RTL direction', () => {
    const { container } = render(
      <ChatPane
        messages={messages}
        streaming={false}
        onCopy={() => {}}
        onRetry={() => {}}
        onExample={() => {}}
      />,
    );

    expect(screen.getByText('ما الحقيقة؟')).toBeTruthy();
    expect(screen.getByText('الحقيقة هي تطابق الفكر مع الواقع.')).toBeTruthy();

    // A mode chip for both the user and the assistant message.
    expect(screen.getAllByText(getSkillName('philosophy-tutor'))).toHaveLength(2);

    expect(container.querySelector('.chat-pane')?.getAttribute('dir')).toBe('rtl');
    expect(container.querySelector('.chat-pane')?.getAttribute('lang')).toBe('ar');
  });

  it('renders the welcome hero with 4 example prompts when empty', async () => {
    const onExample = vi.fn();
    const user = userEvent.setup();
    render(
      <ChatPane
        messages={[]}
        streaming={false}
        onCopy={() => {}}
        onRetry={() => {}}
        onExample={onExample}
      />,
    );

    expect(screen.getByText(strings.welcomeTitle)).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(4);

    await user.click(screen.getByText(strings.exampleTutor));
    expect(onExample).toHaveBeenCalledWith(strings.exampleTutor);
  });
});

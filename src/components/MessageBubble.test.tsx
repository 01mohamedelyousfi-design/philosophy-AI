// @vitest-environment jsdom
// Smoke tests for the assistant message bubble's RAG sources footer.

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { strings } from '../lib/i18n';
import { MessageBubble } from './MessageBubble';
import type { ChatMessage, ClientRagSource } from '../lib/types';

const baseAssistant: ChatMessage = {
  id: 'a1',
  role: 'assistant',
  text: 'الجواب الكامل هنا.',
  modeId: 'philosophy-tutor',
  createdAt: 1,
  error: false,
  pending: false,
};

const SAMPLE_SOURCES: ClientRagSource[] = [
  {
    index: 1,
    id: 'philo4u-tawjihat-2007-003',
    title: 'التوجيهات التربوية (2007)',
    year: 2007,
    document: 'Philo4u 2007.pdf',
    sectionPath: ['القسم الأول', 'الفصل الأول'],
    pageStart: 4,
    pageEnd: 5,
  },
  {
    index: 2,
    id: 'itmar-marjii-2014-001',
    title: 'الإطار المرجعي 2014',
    year: 2014,
    document: 'Itmar 2014.pdf',
    sectionPath: ['المبحث الأول'],
    pageStart: 1,
    pageEnd: 1,
  },
];

function renderBubble(message: ChatMessage) {
  return render(
    <MessageBubble
      message={message}
      modeName="المعلّم الفيلسوف"
      streaming={false}
      onCopy={() => {}}
      onRetry={() => {}}
    />,
  );
}

describe('MessageBubble sources footer', () => {
  it('renders nothing when sources are undefined (mode opted out)', () => {
    renderBubble(baseAssistant);
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('renders the footer heading in Arabic when sources are present', () => {
    renderBubble({ ...baseAssistant, sources: SAMPLE_SOURCES });
    // getByRole throws if not found — the assertion is the side-effect.
    const footer = screen.getByRole('complementary', { name: 'المصادر' });
    expect(footer.tagName.toLowerCase()).toBe('aside');
  });

  it('lists every source with its [index] and the document title', () => {
    renderBubble({ ...baseAssistant, sources: SAMPLE_SOURCES });
    const footer = screen.getByRole('complementary', { name: 'المصادر' });
    const list = within(footer).getByRole('list');
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText('[1]').textContent).toBe('[1]');
    expect(within(items[1]!).getByText('[2]').textContent).toBe('[2]');
    expect(within(items[0]!).getByText('التوجيهات التربوية (2007)').textContent).toBe(
      'التوجيهات التربوية (2007)',
    );
  });

  it('renders a single page when pageStart === pageEnd', () => {
    renderBubble({ ...baseAssistant, sources: [SAMPLE_SOURCES[1]!] });
    const footer = screen.getByRole('complementary', { name: 'المصادر' });
    expect(within(footer).getByText('ص 1').textContent).toBe('ص 1');
  });

  it('renders a range when pageStart !== pageEnd', () => {
    renderBubble({ ...baseAssistant, sources: [SAMPLE_SOURCES[0]!] });
    const footer = screen.getByRole('complementary', { name: 'المصادر' });
    expect(within(footer).getByText('ص 4–5').textContent).toBe('ص 4–5');
  });

  it('renders the empty hint when sources is an empty array', () => {
    renderBubble({ ...baseAssistant, sources: [] });
    expect(screen.getByText('لم يُعثر على قطع من المنهاج لهذه الإجابة.').textContent).toBe(
      'لم يُعثر على قطع من المنهاج لهذه الإجابة.',
    );
  });

  it('hides the footer for user messages even if sources are present', () => {
    const userMsg: ChatMessage = {
      id: 'u1',
      role: 'user',
      text: 'سؤال',
      modeId: 'philosophy-tutor',
      createdAt: 1,
      error: false,
      pending: false,
    };
    // The type does not allow sources on user messages, but assert defensively.
    renderBubble({ ...userMsg, sources: SAMPLE_SOURCES } as unknown as ChatMessage);
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('shows copy confirmation feedback when the copy button is clicked', async () => {
    const user = userEvent.setup();
    const onCopy = vi.fn();
    render(
      <MessageBubble
        message={baseAssistant}
        modeName="المعلّم الفيلسوف"
        streaming={false}
        onCopy={onCopy}
        onRetry={() => {}}
      />,
    );

    await user.click(screen.getByRole('button', { name: strings.copy }));
    expect(onCopy).toHaveBeenCalledWith(baseAssistant.text);
    expect(screen.getByText(strings.copied)).toBeTruthy();
  });
});

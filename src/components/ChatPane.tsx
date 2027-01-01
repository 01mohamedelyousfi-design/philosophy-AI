import { useCallback, useEffect, useRef, useState } from 'react';

import { strings } from '../lib/i18n';
import type { ChatMessage, ModeId } from '../lib/types';
import { getSkillName } from '../skills/skills';

import { Icon, modeIcon } from './Icon';
import { MessageBubble } from './MessageBubble';

import './ChatPane.css';

interface ChatPaneProps {
  messages: readonly ChatMessage[];
  streaming: boolean;
  onCopy: (text: string) => void;
  onRetry: (messageId: string) => void;
  onExample: (text: string) => void;
  /** Optional callback to switch mode when clicking a mode showcase card. */
  onSelectMode?: (modeId: ModeId) => void;
  /** Currently selected mode, highlighted on the showcase cards. */
  selectedMode?: ModeId;
  /** When true, renders the Mahabat Alhikma mode showcase cards inside the
   *  empty-state hero in App. */
  embedded?: boolean;
}

interface ExampleEntry {
  label: string;
  badge: string;
  text: string;
  mode: 'philosophy-tutor' | 'sophist' | 'aflatoon' | 'tawjih-assistant';
  variant: 'teal' | 'dark' | 'amber' | 'rose';
}

const EXAMPLES: ExampleEntry[] = [
  {
    label: strings.exampleLabelTutor,
    badge: strings.ragBadge,
    text: strings.exampleTutor,
    mode: 'philosophy-tutor',
    variant: 'teal',
  },
  {
    label: strings.exampleLabelSophist,
    badge: strings.sophistBadge,
    text: strings.exampleSophist,
    mode: 'sophist',
    variant: 'dark',
  },
  {
    label: strings.exampleLabelAflatoon,
    badge: strings.aflatoonBadge,
    text: strings.exampleAflatoon,
    mode: 'aflatoon',
    variant: 'amber',
  },
  {
    label: strings.exampleLabelTawjih,
    badge: strings.tawjihBadge,
    text: strings.exampleTawjih,
    mode: 'tawjih-assistant',
    variant: 'rose',
  },
];

function ModeShowcaseCards({
  onExample,
  onSelectMode,
  selectedMode,
}: {
  onExample: (text: string) => void;
  onSelectMode?: (modeId: ModeId) => void;
  selectedMode?: ModeId;
}) {
  return (
    <div className="mode-showcase">
      <div className="mode-showcase__header">
        <span className="mode-showcase__pill">
          <Icon name="sparkles" size={14} />
          <span>{strings.examplesTitle}</span>
        </span>
      </div>
      <div className="mode-showcase__grid">
        {EXAMPLES.map((example) => {
          const isSelected = selectedMode === example.mode;
          return (
            <button
              key={example.mode}
              type="button"
              className={`mode-showcase__card mode-showcase__card--${example.variant}${
                isSelected ? ' mode-showcase__card--active' : ''
              }`}
              data-mode={example.mode}
              onClick={() => {
                onSelectMode?.(example.mode);
                onExample(example.text);
              }}
            >
              <span className="mode-showcase__glow" aria-hidden="true" />
              <span className="mode-showcase__top">
                <span className="mode-showcase__icon" aria-hidden="true">
                  <Icon name={modeIcon(example.mode)} size={22} />
                </span>
                <span className="mode-showcase__badge">{example.badge}</span>
              </span>
              <span className="mode-showcase__title">{example.label}</span>
              <span className="mode-showcase__prompt">«{example.text}»</span>
              <span className="mode-showcase__cta">
                <span>{strings.tryExampleCta}</span>
                <Icon name="arrowLeft" size={15} className="mode-showcase__cta-arrow" />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function WelcomeHero({ onExample }: { onExample: (text: string) => void }) {
  return (
    <div className="welcome" dir="rtl" lang="ar">
      <h2 className="welcome__title">{strings.welcomeTitle}</h2>
      <p className="welcome__subtitle">{strings.welcomeSubtitle}</p>
      <p className="welcome__examples-title">{strings.examplesTitle}</p>
      <div className="welcome__examples">
        {EXAMPLES.map((example) => (
          <button
            key={example.label}
            type="button"
            className="welcome__example"
            onClick={() => onExample(example.text)}
          >
            <span className="welcome__example-label">{example.label}</span>
            <span className="welcome__example-text">{example.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ChatPane({
  messages,
  streaming,
  onCopy,
  onRetry,
  onExample,
  onSelectMode,
  selectedMode,
  embedded,
}: ChatPaneProps) {
  const paneRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const [stickToBottom, setStickToBottom] = useState(true);

  const lastMessage = messages[messages.length - 1];
  const lastTextLen = lastMessage?.text.length ?? 0;

  // Track user scroll position so we auto-follow streaming unless they scroll up.
  const handleScroll = useCallback(() => {
    const el = paneRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setStickToBottom(distanceFromBottom < 80);
  }, []);

  useEffect(() => {
    if (embedded || messages.length === 0 || !stickToBottom) return;
    const el = paneRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [embedded, messages.length, lastTextLen, stickToBottom]);

  const scrollToBottom = useCallback(() => {
    setStickToBottom(true);
    const el = paneRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  if (embedded) {
    if (messages.length === 0) {
      return (
        <div className="chat-pane chat-pane--embedded" dir="rtl" lang="ar">
          <ModeShowcaseCards
            onExample={onExample}
            onSelectMode={onSelectMode}
            selectedMode={selectedMode}
          />
        </div>
      );
    }
    return (
      <div className="chat-pane chat-pane--embedded" dir="rtl" lang="ar">
        {messages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            modeName={getSkillName(message.modeId)}
            streaming={streaming && message.pending}
            onCopy={onCopy}
            onRetry={onRetry}
          />
        ))}
      </div>
    );
  }

  if (messages.length === 0) {
    return <WelcomeHero onExample={onExample} />;
  }

  return (
    <div className="chat-pane-wrap">
      <div ref={paneRef} className="chat-pane-scroll" onScroll={handleScroll}>
        <div className="chat-pane" dir="rtl" lang="ar">
          {messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              modeName={getSkillName(message.modeId)}
              streaming={streaming && message.pending}
              onCopy={onCopy}
              onRetry={onRetry}
            />
          ))}
          <div ref={endRef} className="chat-pane__end" aria-hidden="true" />
        </div>
      </div>

      {!stickToBottom && (
        <button
          type="button"
          className="chat-pane__scroll-btn"
          onClick={scrollToBottom}
          aria-label={strings.scrollToBottom}
        >
          <Icon name="arrowDown" size={16} />
          <span>{strings.scrollToBottom}</span>
        </button>
      )}
    </div>
  );
}

import { strings } from '../lib/i18n';
import type { ChatMessage } from '../lib/types';
import { getSkillName } from '../skills/skills';

import { MessageBubble } from './MessageBubble';

import './ChatPane.css';

interface ChatPaneProps {
  messages: readonly ChatMessage[];
  streaming: boolean;
  onCopy: (text: string) => void;
  onRetry: (messageId: string) => void;
  onExample: (text: string) => void;
}

const EXAMPLES = [
  { label: strings.exampleLabelTutor, text: strings.exampleTutor },
  { label: strings.exampleLabelSophist, text: strings.exampleSophist },
  { label: strings.exampleLabelAflatoon, text: strings.exampleAflatoon },
  { label: strings.exampleLabelTawjih, text: strings.exampleTawjih },
];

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

export function ChatPane({ messages, streaming, onCopy, onRetry, onExample }: ChatPaneProps) {
  if (messages.length === 0) {
    return <WelcomeHero onExample={onExample} />;
  }

  return (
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
    </div>
  );
}

import { strings } from '../lib/i18n';
import { renderMarkdown } from '../lib/markdown';
import type { ChatMessage } from '../lib/types';

import './MessageBubble.css';

interface MessageBubbleProps {
  message: ChatMessage;
  modeName: string;
  streaming: boolean;
  onCopy: (text: string) => void;
  onRetry: (messageId: string) => void;
}

export function MessageBubble({
  message,
  modeName,
  streaming,
  onCopy,
  onRetry,
}: MessageBubbleProps) {
  const isUser = message.role === 'user';

  return (
    <article
      className={`message message--${isUser ? 'user' : 'assistant'}${
        message.error ? ' message--error' : ''
      }`}
      data-role={message.role}
    >
      <div className="message__meta">
        <span className="message__role">{isUser ? strings.you : strings.appName}</span>
        <span className="message__mode">{modeName}</span>
      </div>

      <div className="message__body">
        {isUser ? (
          <p className="message__text">{message.text}</p>
        ) : (
          <div
            className="message__markdown"
            // eslint-disable-next-line react/no-danger
            dangerouslySetInnerHTML={{ __html: renderMarkdown(message.text) }}
          />
        )}
        {streaming && <span className="message__cursor" aria-hidden="true" />}
      </div>

      {(message.error || (!isUser && !message.error && !streaming && message.text.length > 0)) && (
        <div className="message__actions">
          {message.error && (
            <button type="button" className="message__action" onClick={() => onRetry(message.id)}>
              {strings.retry}
            </button>
          )}
          {!isUser && !message.error && !streaming && message.text.length > 0 && (
            <button type="button" className="message__action" onClick={() => onCopy(message.text)}>
              {strings.copy}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

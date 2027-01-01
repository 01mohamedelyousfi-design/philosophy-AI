import { useEffect, useState } from 'react';

import { strings } from '../lib/i18n';
import { renderMarkdown } from '../lib/markdown';
import type { ChatMessage, ClientRagSource } from '../lib/types';

import { Icon, modeIcon } from './Icon';

import './MessageBubble.css';

interface MessageBubbleProps {
  message: ChatMessage;
  modeName: string;
  streaming: boolean;
  onCopy: (text: string) => void;
  onRetry: (messageId: string) => void;
}

function formatPageRange(source: ClientRagSource): string {
  if (source.pageStart === source.pageEnd) {
    return `${strings.sourcesPageLabel} ${source.pageStart}`;
  }
  return `${strings.sourcesPageLabel} ${source.pageStart}–${source.pageEnd}`;
}

function formatSection(source: ClientRagSource): string {
  return source.sectionPath.length === 0 ? source.document : source.sectionPath.join(' / ');
}

function SourcesFooter({ sources }: { sources: ClientRagSource[] | undefined }) {
  // sources === undefined  -> retrieval was skipped for this mode -> hide entirely.
  if (sources === undefined) return null;
  return (
    <aside className="message__sources" aria-label={strings.sourcesTitle}>
      <h4 className="message__sources-title">
        <Icon name="book" size={14} />
        <span>{strings.sourcesTitle}</span>
      </h4>
      {sources.length === 0 ? (
        <p className="message__sources-empty">{strings.sourcesEmpty}</p>
      ) : (
        <ol className="message__sources-list">
          {sources.map((s) => (
            <li key={`${s.index}-${s.id}`} className="message__source">
              <span className="message__source-index">[{s.index}]</span>{' '}
              <span className="message__source-title">{s.title}</span>{' '}
              <span className="message__source-year">({s.year})</span>{' '}
              <span className="message__source-page">{formatPageRange(s)}</span>{' '}
              <span className="message__source-section">— {formatSection(s)}</span>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}

const COPY_FEEDBACK_MS = 1800;

export function MessageBubble({
  message,
  modeName,
  streaming,
  onCopy,
  onRetry,
}: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
    return () => clearTimeout(id);
  }, [copied]);

  const handleCopyClick = () => {
    onCopy(message.text);
    setCopied(true);
  };

  const showThinking = !isUser && streaming && message.text.length === 0;

  return (
    <article
      className={`message message--${isUser ? 'user' : 'assistant'}${
        message.error ? ' message--error' : ''
      }`}
      data-role={message.role}
      data-mode={message.modeId}
    >
      <div className="message__meta">
        {!isUser && (
          <span className="message__avatar" aria-hidden="true">
            <Icon name={modeIcon(message.modeId)} size={14} />
          </span>
        )}
        <span className="message__role">{isUser ? strings.you : strings.appName}</span>
        <span className="message__mode" data-mode={message.modeId}>
          {modeName}
        </span>
      </div>

      <div className="message__body">
        {isUser ? (
          <p className="message__text">{message.text}</p>
        ) : showThinking ? (
          <div className="message__thinking" aria-live="polite">
            <span className="message__dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span>{strings.thinkingStatus}</span>
          </div>
        ) : (
          <div
            className="message__markdown"
            // eslint-disable-next-line react/no-danger
            dangerouslySetInnerHTML={{ __html: renderMarkdown(message.text) }}
          />
        )}
        {streaming && !showThinking && <span className="message__cursor" aria-hidden="true" />}
      </div>

      {(message.error || (!isUser && !message.error && !streaming && message.text.length > 0)) && (
        <div className="message__actions">
          {message.error && (
            <button type="button" className="message__action message__action--retry" onClick={() => onRetry(message.id)}>
              <Icon name="refresh" size={14} />
              <span>{strings.retry}</span>
            </button>
          )}
          {!isUser && !message.error && !streaming && message.text.length > 0 && (
            <button
              type="button"
              className={`message__action${copied ? ' message__action--copied' : ''}`}
              onClick={handleCopyClick}
            >
              <Icon name={copied ? 'check' : 'copy'} size={14} />
              <span>{copied ? strings.copied : strings.copy}</span>
            </button>
          )}
        </div>
      )}

      {!isUser && !message.error && !streaming && message.sources !== undefined && (
        <SourcesFooter sources={message.sources} />
      )}
    </article>
  );
}

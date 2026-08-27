import { useRef } from 'react';

import { strings } from '../lib/i18n';

import './Composer.css';

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  streaming: boolean;
}

export function Composer({ value, onChange, onSend, onStop, streaming }: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const canSend = value.trim().length > 0 && !streaming;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends; Shift+Enter inserts a newline.
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (canSend) onSend(value);
    }
  };

  const handleSend = () => {
    if (canSend) onSend(value);
  };

  return (
    <div className="composer">
      <textarea
        ref={textareaRef}
        className="composer__input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={strings.composerPlaceholder}
        rows={1}
        aria-label={strings.composerPlaceholder}
      />
      {streaming ? (
        <button type="button" className="composer__button composer__button--stop" onClick={onStop}>
          {strings.stop}
        </button>
      ) : (
        <button
          type="button"
          className="composer__button"
          onClick={handleSend}
          disabled={!canSend}
        >
          {strings.send}
        </button>
      )}
    </div>
  );
}

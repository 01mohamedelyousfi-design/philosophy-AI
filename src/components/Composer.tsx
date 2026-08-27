// ChatGPT-style pill composer. Auto-grows the textarea, shows a + button on
// the start side (which toggles the PlusMenu of modes), a current-mode chip
// next to it, and Think / mic / send controls on the end side. The send
// affordance morphs into a Stop square while streaming.

import { useEffect, useRef, useState, type CSSProperties } from 'react';

import { strings } from '../lib/i18n';
import type { ModeId } from '../lib/types';
import type { SkillModeMeta } from '../skills/skills';

import { Icon, modeIcon } from './Icon';
import { PlusMenu } from './PlusMenu';

import './Composer.css';

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  streaming: boolean;
  modes: readonly SkillModeMeta[];
  selectedMode: ModeId;
  onSelectMode: (id: ModeId) => void;
  getModeName: (id: ModeId) => string;
  /** When true the composer is rendered with a softer surface (used in the
   *  empty-state hero where the input is centered). */
  variant?: 'floating' | 'hero';
}

const MAX_HEIGHT = 220;

export function Composer({
  value,
  onChange,
  onSend,
  onStop,
  streaming,
  modes,
  selectedMode,
  onSelectMode,
  getModeName,
  variant = 'floating',
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const plusRef = useRef<HTMLButtonElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const canSend = value.trim().length > 0 && !streaming;

  // Auto-grow the textarea to fit content, up to MAX_HEIGHT.
  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = 'auto';
    const next = Math.min(node.scrollHeight, MAX_HEIGHT);
    node.style.height = `${next}px`;
  }, [value]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (canSend) onSend(value);
    }
  };

  const handleSend = () => {
    if (canSend) onSend(value);
  };

  const surfaceClass =
    variant === 'hero' ? 'composer composer--hero' : 'composer composer--floating';
  const wrapperStyle: CSSProperties = variant === 'hero' ? {} : {};

  return (
    <div className={surfaceClass} style={wrapperStyle}>
      <div className="composer__row">
        <div className="composer__plus-wrap">
          <button
            ref={plusRef}
            type="button"
            className={`composer__icon-btn composer__plus${menuOpen ? ' composer__plus--open' : ''}`}
            aria-label={strings.attachTooltip}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <Icon name="plus" size={20} />
          </button>
          <PlusMenu
            open={menuOpen}
            anchor={plusRef.current}
            modes={modes}
            selectedId={selectedMode}
            onSelect={onSelectMode}
            onClose={() => setMenuOpen(false)}
          />
        </div>

        <button
          type="button"
          className="composer__mode-chip"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label={`${strings.currentModeTooltip}: ${getModeName(selectedMode)}`}
          title={getModeName(selectedMode)}
        >
          <Icon name={modeIcon(selectedMode)} size={14} />
          <span className="composer__mode-name">{getModeName(selectedMode)}</span>
        </button>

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

        <div className="composer__tools">
          <button
            type="button"
            className="composer__icon-btn"
            aria-label={strings.thinkTooltip}
            title={strings.thinkTooltip}
            disabled
          >
            <Icon name="think" size={18} />
            <span className="composer__tool-label">{strings.thinkTooltip}</span>
          </button>
          <button
            type="button"
            className="composer__icon-btn"
            aria-label={strings.voiceTooltip}
            title={strings.voiceTooltip}
            disabled
          >
            <Icon name="mic" size={18} />
          </button>
          {streaming ? (
            <button
              type="button"
              className="composer__send composer__send--stop"
              onClick={onStop}
              aria-label={strings.stop}
              title={strings.stop}
            >
              <Icon name="stop" size={16} />
            </button>
          ) : (
            <button
              type="button"
              className="composer__send"
              onClick={handleSend}
              disabled={!canSend}
              aria-label={strings.send}
              title={strings.send}
            >
              <Icon name="arrowUp" size={18} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

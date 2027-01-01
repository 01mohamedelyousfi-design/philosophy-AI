// Spacious two-tier Mahabat Alhikma composer card:
// - Full-width auto-growing textarea above so prompts never collide with chips
// - Action bar below with: mode switcher (+ PlusMenu), live web-search toggle,
//   keyboard hint, and gradient Send / Stop button.

import { useEffect, useRef, useState } from 'react';

import { strings } from '../lib/i18n';
import type { ModeId } from '../lib/types';
import { getSkillMeta, type SkillModeMeta } from '../skills/skills';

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
  webSearch?: boolean;
  onToggleWebSearch?: () => void;
  /** Incrementing signal to focus the textarea (e.g., when a prompt card is clicked). */
  focusSignal?: number;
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
  webSearch = false,
  onToggleWebSearch,
  focusSignal = 0,
  variant = 'floating',
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const plusRef = useRef<HTMLButtonElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const canSend = value.trim().length > 0 && !streaming;
  const activeMeta = selectedMode === 'auto' ? undefined : getSkillMeta(selectedMode);
  const needsWebHint = activeMeta?.needsWeb === true && !webSearch;

  // Auto-grow the textarea to fit content, up to MAX_HEIGHT.
  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = 'auto';
    const next = Math.min(node.scrollHeight, MAX_HEIGHT);
    node.style.height = `${next}px`;
  }, [value]);

  // Focus textarea when a quick-prompt card fills the draft.
  useEffect(() => {
    if (focusSignal > 0) {
      textareaRef.current?.focus();
    }
  }, [focusSignal]);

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

  return (
    <div className={surfaceClass}>
      <div className="composer__card">
        <textarea
          ref={textareaRef}
          className="composer__input"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={strings.composerPlaceholder}
          rows={variant === 'hero' ? 2 : 1}
          aria-label={strings.composerPlaceholder}
        />

        <div className="composer__toolbar">
          <div className="composer__toolbar-start">
            <div className="composer__plus-wrap">
              <button
                ref={plusRef}
                type="button"
                className={`composer__icon-btn composer__plus${menuOpen ? ' composer__plus--open' : ''}`}
                aria-label={strings.attachTooltip}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                title={strings.attachTooltip}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <Icon name="plus" size={18} />
              </button>
              <PlusMenu
                open={menuOpen}
                anchor={plusRef.current}
                modes={modes}
                selectedId={selectedMode}
                onSelect={onSelectMode}
                onClose={() => setMenuOpen(false)}
                placement={variant === 'hero' ? 'down' : 'up'}
              />
            </div>

            <button
              type="button"
              className="composer__mode-chip"
              data-mode={selectedMode}
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={`${strings.currentModeTooltip}: ${getModeName(selectedMode)}`}
              title={getModeName(selectedMode)}
            >
              <Icon name={modeIcon(selectedMode)} size={14} />
              <span className="composer__mode-name">{getModeName(selectedMode)}</span>
            </button>

            {onToggleWebSearch && (
              <button
                type="button"
                className={`composer__web-btn${webSearch ? ' composer__web-btn--active' : ''}`}
                onClick={onToggleWebSearch}
                aria-pressed={webSearch}
                aria-label={
                  webSearch ? strings.webSearchActiveTooltip : strings.webSearchInactiveTooltip
                }
                title={
                  webSearch ? strings.webSearchActiveTooltip : strings.webSearchInactiveTooltip
                }
              >
                <Icon name="globe" size={15} />
                <span className="composer__web-label">{strings.webSearchToggleLabel}</span>
                {needsWebHint && (
                  <span className="composer__web-dot" title={strings.needsWebHint} aria-hidden="true" />
                )}
              </button>
            )}
          </div>

          <div className="composer__toolbar-end">
            <span className="composer__hint">{strings.composerShortcutHint}</span>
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
    </div>
  );
}

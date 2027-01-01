// Popover menu from the + / mode chip in the composer. Opens downward in the
// empty-state hero and upward when the composer is pinned at the bottom during
// an active chat so it is never clipped below the viewport.

import { useEffect, useRef } from 'react';

import { strings } from '../lib/i18n';
import type { ModeId } from '../lib/types';
import type { SkillModeMeta } from '../skills/skills';

import { Icon, modeIcon } from './Icon';

import './PlusMenu.css';

interface PlusMenuProps {
  open: boolean;
  anchor: HTMLElement | null;
  modes: readonly SkillModeMeta[];
  selectedId: ModeId;
  onSelect: (id: ModeId) => void;
  onClose: () => void;
  placement?: 'up' | 'down';
}

interface Row {
  id: ModeId;
  name: string;
  description: string;
  icon: ReturnType<typeof modeIcon>;
  isAuto: boolean;
  needsWeb: boolean;
  usesRag: boolean;
}

export function PlusMenu({
  open,
  anchor,
  modes,
  selectedId,
  onSelect,
  onClose,
  placement = 'down',
}: PlusMenuProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  // Close on outside click + Escape.
  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (ref.current?.contains(target)) return;
      if (anchor?.contains(target)) return;
      onClose();
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, anchor, onClose]);

  if (!open) return null;

  const rows: Row[] = [
    {
      id: 'auto',
      name: strings.autoName,
      description: strings.autoDescription,
      icon: modeIcon('auto'),
      isAuto: true,
      needsWeb: false,
      usesRag: false,
    },
    ...modes.map((mode) => ({
      id: mode.id,
      name: mode.nameAr,
      description: mode.descriptionAr,
      icon: modeIcon(mode.id),
      isAuto: false,
      needsWeb: mode.needsWeb,
      usesRag: mode.usesRag === true,
    })),
  ];

  return (
    <div
      ref={ref}
      className={`plus-menu plus-menu--${placement}`}
      role="menu"
      aria-label={strings.plusMenuTitle}
      dir="rtl"
    >
      <header className="plus-menu__header">
        <span className="plus-menu__title">{strings.plusMenuTitle}</span>
        <span className="plus-menu__hint">{strings.plusMenuHint}</span>
      </header>
      <ul className="plus-menu__list">
        {rows.map((row) => {
          const selected = row.id === selectedId;
          return (
            <li key={row.id}>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                data-mode-id={row.id}
                className={`plus-menu__item${selected ? ' plus-menu__item--selected' : ''}`}
                onClick={() => {
                  onSelect(row.id);
                  onClose();
                }}
              >
                <span className="plus-menu__icon" aria-hidden="true">
                  <Icon name={row.icon} size={20} />
                </span>
                <span className="plus-menu__text">
                  <span className="plus-menu__name">
                    <span>{row.name}</span>
                    {row.isAuto && <span className="plus-menu__chip">{strings.pinAuto}</span>}
                    {row.usesRag && (
                      <span className="plus-menu__badge plus-menu__badge--rag">{strings.ragBadge}</span>
                    )}
                    {row.needsWeb && (
                      <span className="plus-menu__badge plus-menu__badge--web">
                        {strings.needsWebHint}
                      </span>
                    )}
                  </span>
                  <span className="plus-menu__desc">{row.description}</span>
                </span>
                {selected && (
                  <span className="plus-menu__check" aria-hidden="true">
                    <Icon name="check" size={16} />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

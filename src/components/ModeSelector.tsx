import { useState } from 'react';

import { strings } from '../lib/i18n';
import type { ModeId } from '../lib/types';
import type { SkillModeMeta } from '../skills/skills';

import './ModeSelector.css';

interface ModeSelectorProps {
  modes: readonly SkillModeMeta[];
  selectedId: ModeId;
  onSelect: (id: ModeId) => void;
}

interface CardProps {
  id: ModeId;
  nameAr: string;
  descriptionAr: string;
  helpAr: string;
  needsWeb: boolean;
  selected: boolean;
  onSelect: () => void;
}

function ModeCard({
  id,
  nameAr,
  descriptionAr,
  helpAr,
  needsWeb,
  selected,
  onSelect,
}: CardProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className={`mode-card${selected ? ' mode-card--selected' : ''}`} data-mode-id={id}>
      <button
        type="button"
        className="mode-card__main"
        onClick={onSelect}
        aria-pressed={selected}
      >
        <span className="mode-card__name">{nameAr}</span>
        <span className="mode-card__desc">{descriptionAr}</span>
        {needsWeb && <span className="mode-card__chip">{strings.needsWebHint}</span>}
      </button>
      <button
        type="button"
        className="mode-card__toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {open ? strings.hideDetails : strings.details}
      </button>
      {open && <p className="mode-card__help">{helpAr}</p>}
    </div>
  );
}

export function ModeSelector({ modes, selectedId, onSelect }: ModeSelectorProps) {
  return (
    <section className="mode-selector" aria-label={strings.modesTitle}>
      <h2 className="mode-selector__title">{strings.modesTitle}</h2>
      <div className="mode-selector__grid">
        <ModeCard
          id="auto"
          nameAr={strings.autoName}
          descriptionAr={strings.autoDescription}
          helpAr={strings.autoHelp}
          needsWeb={false}
          selected={selectedId === 'auto'}
          onSelect={() => onSelect('auto')}
        />
        {modes.map((mode) => (
          <ModeCard
            key={mode.id}
            id={mode.id}
            nameAr={mode.nameAr}
            descriptionAr={mode.descriptionAr}
            helpAr={mode.helpAr}
            needsWeb={mode.needsWeb}
            selected={selectedId === mode.id}
            onSelect={() => onSelect(mode.id)}
          />
        ))}
      </div>
    </section>
  );
}

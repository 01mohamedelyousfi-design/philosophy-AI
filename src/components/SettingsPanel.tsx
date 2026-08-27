import { useEffect, useMemo, useState } from 'react';

import { getModels } from '../lib/api-client';
import { strings } from '../lib/i18n';
import type { Settings } from '../lib/types';

import './SettingsPanel.css';

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
}

interface ModelItem {
  id: string;
  name: string;
}

export function SettingsPanel({ open, onClose, settings, onChange }: SettingsPanelProps) {
  const [models, setModels] = useState<ModelItem[]>([]);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setModelsError(null);

    getModels()
      .then((res) => {
        if (cancelled) return;
        setModels(res.models);
        if (res.error) setModelsError(res.error);
      })
      .catch(() => {
        if (!cancelled) setModelsError(strings.noModels);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length === 0) return models;
    return models.filter(
      (model) => model.name.toLowerCase().includes(q) || model.id.toLowerCase().includes(q),
    );
  }, [models, query]);

  return (
    <div className="settings-backdrop" onClick={onClose}>
      <div
        className="settings"
        role="dialog"
        aria-modal="true"
        aria-label={strings.settingsTitle}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="settings__header">
          <h2 className="settings__title">{strings.settingsTitle}</h2>
          <button type="button" className="settings__close" onClick={onClose}>
            {strings.close}
          </button>
        </header>

        <section className="settings__section">
          <label className="settings__check">
            <input
              type="checkbox"
              checked={settings.webSearch}
              onChange={(event) => onChange({ webSearch: event.target.checked })}
            />
            <span>
              <span className="settings__check-label">{strings.webSearchLabel}</span>
              <span className="settings__check-desc">{strings.webSearchDescription}</span>
            </span>
          </label>
        </section>

        <section className="settings__section">
          <label className="settings__label" htmlFor="settings-model">
            {strings.modelLabel}
          </label>
          <input
            id="settings-model"
            className="settings__model-input"
            value={settings.model}
            onChange={(event) => onChange({ model: event.target.value })}
            spellCheck={false}
          />
          <p className="settings__hint">{strings.modelCustomHint}</p>

          <input
            type="search"
            className="settings__search"
            placeholder={strings.modelSearchPlaceholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />

          <div className="settings__models">
            {loading && <p className="settings__status">{strings.loadingModels}</p>}
            {!loading && modelsError && <p className="settings__status">{modelsError}</p>}
            {!loading &&
              !modelsError &&
              filtered.map((model) => (
                <button
                  key={model.id}
                  type="button"
                  className={`settings__model${model.id === settings.model ? ' settings__model--selected' : ''}`}
                  onClick={() => onChange({ model: model.id })}
                >
                  <span className="settings__model-name">{model.name}</span>
                  <span className="settings__model-id">{model.id}</span>
                  {model.id.includes(':free') && (
                    <span className="settings__model-free">{strings.modelFreeBadge}</span>
                  )}
                </button>
              ))}
            {!loading && !modelsError && filtered.length === 0 && models.length === 0 && (
              <p className="settings__status">{strings.noModels}</p>
            )}
          </div>
        </section>

        <footer className="settings__footer">
          <a className="settings__health" href="/api/health" target="_blank" rel="noreferrer">
            {strings.healthLink}
          </a>
        </footer>
      </div>
    </div>
  );
}

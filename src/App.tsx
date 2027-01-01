import { useCallback, useEffect, useRef, useState } from 'react';

import { ChatPane } from './components/ChatPane';
import { Composer } from './components/Composer';
import { ErrorBanner } from './components/ErrorBanner';
import { Icon, modeIcon } from './components/Icon';
import { SettingsPanel } from './components/SettingsPanel';
import { ApiError, getHealth, getModels, streamChat, type HealthResponse } from './lib/api-client';
import { strings } from './lib/i18n';
import { buildChatRequest } from './lib/payload-builder';
import { selectMode } from './lib/router';
import { clearState, loadState, saveState, STATE_VERSION } from './lib/storage';
import { getSkillName, SKILL_MODES } from './skills/skills';
import type { ChatMessage, ClientRagSource, ModeId, Settings } from './lib/types';

import './App.css';

const storage: Storage = globalThis.localStorage;

const PARTICLES = [
  { left: '8%', size: 6, duration: '18s', delay: '0s', color: 'rgba(15,118,110,0.16)' },
  { left: '19%', size: 8, duration: '22s', delay: '3s', color: 'rgba(124,58,237,0.12)' },
  { left: '31%', size: 5, duration: '16s', delay: '6s', color: 'rgba(217,119,6,0.14)' },
  { left: '46%', size: 7, duration: '24s', delay: '2s', color: 'rgba(15,118,110,0.14)' },
  { left: '62%', size: 6, duration: '19s', delay: '5s', color: 'rgba(124,58,237,0.11)' },
  { left: '77%', size: 9, duration: '21s', delay: '1s', color: 'rgba(217,119,6,0.12)' },
  { left: '91%', size: 5, duration: '17s', delay: '4s', color: 'rgba(15,118,110,0.16)' },
];

const UNDO_TIMEOUT_MS = 5000;

function newId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

export default function App() {
  const [initial] = useState(() => loadState(storage));
  const [messages, setMessages] = useState<ChatMessage[]>(initial.messages);
  const [settings, setSettings] = useState<Settings>(initial.settings);
  const [streaming, setStreaming] = useState(false);
  const [draft, setDraft] = useState('');
  const [focusSignal, setFocusSignal] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [undoMessages, setUndoMessages] = useState<ChatMessage[] | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const settingsRef = useRef<Settings>(initial.settings);

  // Persist (debounced) — pending streams are never written to storage.
  useEffect(() => {
    settingsRef.current = settings;
    const id = setTimeout(() => {
      saveState(storage, {
        version: STATE_VERSION,
        messages: messages.filter((m) => !m.pending),
        settings,
      });
    }, 300);
    return () => clearTimeout(id);
  }, [messages, settings]);

  // Navbar shadow on scroll (matches mahabatalhikma.app nav-scrolled).
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Auto-dismiss undo toast after 5 seconds.
  useEffect(() => {
    if (!undoMessages) return;
    const id = setTimeout(() => setUndoMessages(null), UNDO_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [undoMessages]);

  // Validate model + fetch live health indicator once on mount.
  useEffect(() => {
    let cancelled = false;
    getModels()
      .then((res) => {
        if (cancelled || res.models.length === 0) return;
        const known = new Set(res.models.map((m) => m.id));
        if (!known.has(settingsRef.current.model)) {
          const fallback = res.models[0];
          if (fallback) setSettings((prev) => ({ ...prev, model: fallback.id }));
        }
      })
      .catch(() => {
        // Model list unavailable — server error mapping handles invalid ids if needed.
      });

    getHealth()
      .then((res) => {
        if (!cancelled) setHealth(res);
      })
      .catch(() => {
        // Ignore offline health errors.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const appendAssistant = useCallback((id: string, text: string) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, text: m.text + text } : m)));
  }, []);

  const setAssistantError = useCallback((id: string, message: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, text: message, error: true, pending: false } : m)),
    );
  }, []);

  const setAssistantSources = useCallback((id: string, sources: ClientRagSource[]) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, sources } : m)));
  }, []);

  const finalizeAssistant = useCallback((id: string) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, pending: false } : m)));
  }, []);

  const runStream = useCallback(
    async (modeId: ModeId, history: ChatMessage[], assistantId: string) => {
      setStreaming(true);

      const wire = history.map((m) => ({ role: m.role, content: m.text }));
      const built = buildChatRequest({
        messages: wire,
        modeId,
        model: settings.model,
        webSearch: settings.webSearch,
      });

      if (!built.ok) {
        setAssistantError(assistantId, built.error);
        setStreaming(false);
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const events = await streamChat(built.payload, {
          fakeStream: import.meta.env.VITE_FAKE_STREAM === '1',
          signal: controller.signal,
        });

        for await (const event of events) {
          if (event.type === 'delta') {
            appendAssistant(assistantId, event.text);
          } else if (event.type === 'meta') {
            if (event.meta.sources) {
              setAssistantSources(assistantId, event.meta.sources);
            }
          } else if (event.type === 'error') {
            setAssistantError(assistantId, event.message);
          }
        }
        finalizeAssistant(assistantId);
      } catch (err) {
        if (isAbortError(err)) {
          finalizeAssistant(assistantId);
        } else if (err instanceof ApiError) {
          setAssistantError(assistantId, err.message);
        } else {
          setAssistantError(assistantId, strings.errorNetwork);
        }
      } finally {
        abortRef.current = null;
        setStreaming(false);
      }
    },
    [appendAssistant, finalizeAssistant, setAssistantError, setAssistantSources, settings],
  );

  const sendMessage = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (trimmed.length === 0 || streaming) return;

      setUndoMessages(null);
      const modeId =
        settings.modeId === 'auto' ? selectMode(trimmed, SKILL_MODES) : settings.modeId;

      const userMsg: ChatMessage = {
        id: newId(),
        role: 'user',
        text: trimmed,
        modeId,
        createdAt: Date.now(),
        error: false,
        pending: false,
      };
      const assistantId = newId();
      const assistantMsg: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        text: '',
        modeId,
        createdAt: Date.now(),
        error: false,
        pending: true,
      };

      const history = [...messages, userMsg];
      setMessages([...history, assistantMsg]);
      void runStream(modeId, history, assistantId);
    },
    [messages, runStream, settings.modeId, streaming],
  );

  const retry = useCallback(
    (errorId: string) => {
      if (streaming) return;
      const errorIdx = messages.findIndex((m) => m.id === errorId);
      if (errorIdx < 0) return;

      let userIdx = -1;
      for (let i = errorIdx - 1; i >= 0; i -= 1) {
        if (messages[i]?.role === 'user') {
          userIdx = i;
          break;
        }
      }
      if (userIdx < 0) return;

      const user = messages[userIdx];
      if (!user) return;
      const history = messages.slice(0, errorIdx);
      const assistantId = newId();
      const assistantMsg: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        text: '',
        modeId: user.modeId,
        createdAt: Date.now(),
        error: false,
        pending: true,
      };
      setMessages([...history, assistantMsg]);
      void runStream(user.modeId, history, assistantId);
    },
    [messages, runStream, streaming],
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleSend = useCallback(
    (text: string) => {
      sendMessage(text);
      setDraft('');
    },
    [sendMessage],
  );

  const handleCopy = useCallback((text: string) => {
    void navigator.clipboard?.writeText(text);
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleClear = useCallback(() => {
    abortRef.current?.abort();
    const snapshot = messages.filter((m) => !m.pending);
    if (snapshot.length > 0) {
      setUndoMessages(snapshot);
    }
    setMessages([]);
    clearState(storage);
  }, [messages]);

  const handleUndoClear = useCallback(() => {
    if (!undoMessages) return;
    setMessages(undoMessages);
    setUndoMessages(null);
  }, [undoMessages]);

  const updateSettingsMode = useCallback(
    (modeId: ModeId) => {
      updateSettings({ modeId });
    },
    [updateSettings],
  );

  const handleExample = useCallback((text: string) => {
    setDraft(text);
    setFocusSignal((n) => n + 1);
  }, []);

  const toggleWebSearch = useCallback(() => {
    setSettings((prev) => ({ ...prev, webSearch: !prev.webSearch }));
  }, []);

  const getModeLabel = useCallback(
    (id: ModeId) => (id === 'auto' ? strings.autoName : getSkillName(id)),
    [],
  );

  const isEmpty = messages.length === 0;

  return (
    <div className={`app${isEmpty ? '' : ' app--chatting'}`} dir="rtl" lang="ar">
      {/* Ambient Mahabat Alhikma blobs + subtle floating particles */}
      <div className="app__atmosphere" aria-hidden="true">
        <div className="app__blob app__blob--teal" />
        <div className="app__blob app__blob--purple" />
        <div className="app__blob app__blob--amber" />
        {PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="app__particle"
            style={{
              left: p.left,
              width: p.size,
              height: p.size,
              background: p.color,
              animationDuration: p.duration,
              animationDelay: p.delay,
            }}
          />
        ))}
      </div>

      {/* Glassmorphic Navbar matching mahabatalhikma.app */}
      <header className={`app__header glass${scrolled ? ' app__header--scrolled' : ''}`}>
        <div className="app__header-inner">
          <a
            className="app__brand"
            href="#top"
            onClick={(e) => {
              if (!isEmpty) {
                e.preventDefault();
                handleClear();
              }
            }}
            aria-label={strings.appName}
          >
            <img
              src="/logo-mark.png"
              alt={strings.brandPlatform}
              width={44}
              height={44}
              className="app__brand-logo"
            />
            <span className="app__brand-copy">
              <span className="app__brand-row">
                <span className="app__brand-name">{strings.appName}</span>
                <span className="app__brand-tag">{strings.brandPlatform}</span>
              </span>
              <span className="app__brand-sub">{strings.brandEnglish}</span>
            </span>
          </a>

          <div className="app__header-center">
            {!isEmpty && (
              <span className="app__active-mode-pill" data-mode={settings.modeId}>
                <span className="app__active-mode-dot" aria-hidden="true" />
                <Icon name={modeIcon(settings.modeId)} size={14} />
                <span>{getModeLabel(settings.modeId)}</span>
              </span>
            )}
          </div>

          <div className="app__actions">
            <a
              className="app__nav-link"
              href="https://mahabatalhikma.app/"
              target="_blank"
              rel="noopener noreferrer"
              title={strings.platformLinkLabel}
            >
              <Icon name="externalLink" size={16} />
              <span className="app__nav-link-text">{strings.platformLinkLabel}</span>
            </a>

            {!isEmpty && (
              <button
                type="button"
                className="app__action-btn app__action-btn--primary"
                onClick={handleClear}
                aria-label={strings.newChatTooltip}
                title={strings.newChatTooltip}
              >
                <Icon name="pen" size={16} />
                <span className="app__action-label">{strings.clearConversation}</span>
              </button>
            )}

            <button
              type="button"
              className="app__action-btn"
              onClick={() => setSettingsOpen(true)}
              aria-label={strings.settings}
              title={strings.settings}
            >
              <Icon name="settings" size={17} />
              <span className="app__action-label">{strings.settings}</span>
              {health?.ok && (
                <span
                  className={`app__health-dot ${
                    health.keyConfigured ? 'app__health-dot--ok' : 'app__health-dot--warn'
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        </div>
      </header>

      <div id="top" className={`app__body${isEmpty ? ' app__body--empty' : ''}`}>
        {isEmpty ? (
          <section className="app__hero" aria-label={strings.welcomeGreeting}>
            <div className="app__hero-head">
              <div className="app__badge">
                <span className="app__badge-ping-wrap" aria-hidden="true">
                  <span className="app__badge-ping" />
                  <span className="app__badge-dot" />
                </span>
                <span>{strings.tagline}</span>
              </div>

              <h1 className="app__hero-greeting">
                {strings.heroLeadBefore}{' '}
                <span className="gradient-text">{strings.heroLeadAccent}</span>{' '}
                {strings.heroLeadAfter}
              </h1>

              <p className="app__hero-sub">{strings.welcomeSubtitle}</p>
            </div>

            <div className="app__hero-composer">
              <Composer
                value={draft}
                onChange={setDraft}
                onSend={handleSend}
                onStop={stop}
                streaming={streaming}
                modes={SKILL_MODES}
                selectedMode={settings.modeId}
                onSelectMode={updateSettingsMode}
                getModeName={getModeLabel}
                webSearch={settings.webSearch}
                onToggleWebSearch={toggleWebSearch}
                focusSignal={focusSignal}
                variant="hero"
              />
            </div>

            <div className="app__hero-prompts">
              <ChatPane
                messages={messages}
                streaming={streaming}
                onCopy={handleCopy}
                onRetry={retry}
                onExample={handleExample}
                onSelectMode={updateSettingsMode}
                selectedMode={settings.modeId}
                embedded
              />
            </div>

            <div className="app__stats" aria-label={strings.brandPlatform}>
              <div className="app__stat">
                <div className="app__stat-val app__stat-val--teal">{strings.statModesValue}</div>
                <div className="app__stat-label">{strings.statModesLabel}</div>
              </div>
              <div className="app__stat-divider" aria-hidden="true" />
              <div className="app__stat">
                <div className="app__stat-val app__stat-val--purple">{strings.statRagValue}</div>
                <div className="app__stat-label">{strings.statRagLabel}</div>
              </div>
              <div className="app__stat-divider" aria-hidden="true" />
              <div className="app__stat">
                <div className="app__stat-val app__stat-val--amber">{strings.statFreeValue}</div>
                <div className="app__stat-label">{strings.statFreeLabel}</div>
              </div>
            </div>

            <footer className="app__footer">
              <span>{strings.footerTagline}</span>
              <nav className="app__footer-links" aria-label={strings.platformLinkLabel}>
                <a
                  className="app__footer-link"
                  href="https://mahabatalhikma.app/lessons/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {strings.footerLessons}
                </a>
                <a
                  className="app__footer-link"
                  href="https://mahabatalhikma.app/philomedia/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {strings.footerPhilomedia}
                </a>
                <a
                  className="app__footer-link"
                  href="https://mahabatalhikma.app/skills/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {strings.footerSkills}
                </a>
                <a
                  className="app__footer-link"
                  href="https://mahabatalhikma.app/games/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {strings.footerGames}
                </a>
              </nav>
            </footer>
          </section>
        ) : (
          <main className="app__main">
            <ChatPane
              messages={messages}
              streaming={streaming}
              onCopy={handleCopy}
              onRetry={retry}
              onExample={handleExample}
            />
            <div className="app__composer-wrap">
              <Composer
                value={draft}
                onChange={setDraft}
                onSend={handleSend}
                onStop={stop}
                streaming={streaming}
                modes={SKILL_MODES}
                selectedMode={settings.modeId}
                onSelectMode={updateSettingsMode}
                getModeName={getModeLabel}
                webSearch={settings.webSearch}
                onToggleWebSearch={toggleWebSearch}
                focusSignal={focusSignal}
                variant="floating"
              />
            </div>
          </main>
        )}
      </div>

      {settingsOpen && (
        <SettingsPanel
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onChange={updateSettings}
          health={health}
        />
      )}

      {undoMessages && (
        <div className="app__toast" role="status" aria-live="polite">
          <span>{strings.clearUndoToast}</span>
          <button type="button" className="app__toast-btn" onClick={handleUndoClear}>
            {strings.undoAction}
          </button>
        </div>
      )}

      {banner && <ErrorBanner message={banner} onDismiss={() => setBanner(null)} />}
    </div>
  );
}

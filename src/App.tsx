import { useCallback, useEffect, useRef, useState } from 'react';

import { ChatPane } from './components/ChatPane';
import { Composer } from './components/Composer';
import { ErrorBanner } from './components/ErrorBanner';
import { Icon } from './components/Icon';
import { SettingsPanel } from './components/SettingsPanel';
import { ApiError, streamChat } from './lib/api-client';
import { strings } from './lib/i18n';
import { buildChatRequest } from './lib/payload-builder';
import { selectMode } from './lib/router';
import { clearState, loadState, saveState, STATE_VERSION } from './lib/storage';
import { getSkillName, SKILL_MODES } from './skills/skills';
import type { ChatMessage, ModeId, Settings } from './lib/types';

import './App.css';

const storage: Storage = globalThis.localStorage;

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
  const [banner, setBanner] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Persist (debounced) — pending streams are never written to storage.
  useEffect(() => {
    const id = setTimeout(() => {
      saveState(storage, {
        version: STATE_VERSION,
        messages: messages.filter((m) => !m.pending),
        settings,
      });
    }, 300);
    return () => clearTimeout(id);
  }, [messages, settings]);

  const appendAssistant = useCallback((id: string, text: string) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, text: m.text + text } : m)));
  }, []);

  const setAssistantError = useCallback((id: string, message: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, text: message, error: true, pending: false } : m)),
    );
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
    [appendAssistant, finalizeAssistant, setAssistantError, settings],
  );

  const sendMessage = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (trimmed.length === 0 || streaming) return;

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
    setMessages([]);
    clearState(storage);
  }, []);

  const updateSettingsMode = useCallback(
    (modeId: ModeId) => {
      updateSettings({ modeId });
    },
    [updateSettings],
  );

  const isEmpty = messages.length === 0;

  return (
    <div className="app" dir="rtl" lang="ar">
      <header className="app__header">
        <a className="app__brand" href="#" aria-label={strings.appName}>
          <span className="app__brand-mark" aria-hidden="true">
            <Icon name="think" size={18} />
          </span>
          <span className="app__brand-name">{strings.appName}</span>
        </a>
        <div className="app__actions">
          {messages.length > 0 && (
            <button
              type="button"
              className="app__icon-btn"
              onClick={handleClear}
              aria-label={strings.newChatTooltip}
              title={strings.newChatTooltip}
            >
              <Icon name="pen" size={18} />
            </button>
          )}
          <button
            type="button"
            className="app__icon-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label={strings.settings}
            title={strings.settings}
          >
            <Icon name="settings" size={18} />
          </button>
        </div>
      </header>

      <div className={`app__body${isEmpty ? ' app__body--empty' : ''}`}>
        {isEmpty ? (
          <section className="app__hero" aria-label={strings.welcomeGreeting}>
            <h1 className="app__hero-greeting">{strings.welcomeGreeting}</h1>
            <p className="app__hero-sub">{strings.welcomeTitle}</p>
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
                getModeName={getSkillName}
                variant="hero"
              />
            </div>
            <div className="app__hero-prompts">
              <ChatPane
                messages={messages}
                streaming={streaming}
                onCopy={handleCopy}
                onRetry={retry}
                onExample={setDraft}
                embedded
              />
            </div>
          </section>
        ) : (
          <main className="app__main">
            <ChatPane
              messages={messages}
              streaming={streaming}
              onCopy={handleCopy}
              onRetry={retry}
              onExample={setDraft}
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
                getModeName={getSkillName}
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
        />
      )}

      {banner && <ErrorBanner message={banner} onDismiss={() => setBanner(null)} />}
    </div>
  );
}

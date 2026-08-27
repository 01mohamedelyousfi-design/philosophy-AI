/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** When set to "1", the API client streams a local Arabic fake reply. */
  readonly VITE_FAKE_STREAM?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

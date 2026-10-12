/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_USE_MOCKS?: string;
  readonly VITE_ROUTER?: 'browser' | 'hash' | 'memory';
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

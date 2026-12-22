/// <reference types="vite/client" />
/// <reference types="vitest/globals" />

interface ImportMetaEnv {
  readonly REACT_APP_BGG_TOKEN?: string;
  readonly REACT_APP_BGG_PROXY_URL?: string;
  readonly REACT_APP_CF_ANALYTICS_TOKEN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

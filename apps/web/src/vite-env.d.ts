/// <reference types="vite/client" />

// set by vite.config.ts from the git release tag (see VersionTag.tsx)
declare const __APP_VERSION__: string;
declare const __APP_COMMIT__: string;
declare const __APP_TAG__: string;

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_AGENTS_URL?: string;
  readonly VITE_CORE_URL?: string;
  readonly VITE_FOCUS_MODEL_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API base URL. Defaults to "/api" (same origin, or the Vite dev proxy). */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

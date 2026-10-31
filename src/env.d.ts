/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DATA_SOURCE?: 'yahoo' | 'mock'
  readonly VITE_YAHOO_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

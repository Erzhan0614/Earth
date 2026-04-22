/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BOOK_API_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/// <reference types="vitest/config" />
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    // React Compiler: automatic memoization, no manual useMemo/useCallback.
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
  ],
  // '@/…' imports, as declared in tsconfig (used by shadcn/ui components).
  resolve: { tsconfigPaths: true },
  server: {
    host: true,
    port: 5173,
    // Development only: /api goes to Rails, so the browser sees a single origin (no CORS).
    // In Docker the backend is reachable as http://backend:3000 (set in compose.yaml).
    // changeOrigin: false keeps the browser's Host (localhost:5173), which Rails' host
    // authorization allows in development; "backend:3000" would be blocked.
    proxy: {
      '/api': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:3000', changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
})

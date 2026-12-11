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
  server: { host: true, port: 5173 },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
})

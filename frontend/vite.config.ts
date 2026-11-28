/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/**
 * In `npm run dev`, serve /config.json from config.local.json (written by
 * `npm run config:local` after a deploy). Production gets config.json from the CDK deploy,
 * so this file is never part of the build.
 */
function localRuntimeConfig(): Plugin {
  const file = new URL('./config.local.json', import.meta.url);
  return {
    name: 'local-runtime-config',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/config.json', (_req, res) => {
        if (!existsSync(file)) {
          res.statusCode = 404;
          res.end('config.local.json not found: run "npm run deploy" then "npm run config:local"');
          return;
        }
        res.setHeader('content-type', 'application/json');
        res.end(readFileSync(file));
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localRuntimeConfig()],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    clearMocks: true,
    coverage: {
      provider: 'v8',
      // The task asks for ~80% line coverage on the frontend forms.
      include: ['src/pages/**/*.tsx', 'src/components/**/*.tsx'],
      exclude: ['src/**/*.test.tsx'],
      reporter: ['text', 'html', 'lcov'],
      thresholds: { lines: 80 },
    },
  },
});

import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // These tests run the real app against the real Postgres from
    // src/config/.env.local (run `npm run migration:run && npm run seed` first).
    // Vitest would otherwise set NODE_ENV=test and the env file would not load.
    env: { NODE_ENV: 'local' },
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});

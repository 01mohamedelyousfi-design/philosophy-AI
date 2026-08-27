import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Pure lib modules and Functions handlers run under Node; DOM-touching
    // suites (markdown sanitizer, component smoke tests) opt into jsdom via a
    // `// @vitest-environment jsdom` docblock at the top of each file.
    environment: 'node',
    // Globals are enabled so @testing-library/react can register its
    // afterEach auto-cleanup (tests still use explicit vitest imports).
    globals: true,
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      reportsDirectory: './coverage',
      include: ['src/lib/**/*.ts'],
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
});

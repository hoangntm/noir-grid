import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      include: ['packages/core/src/**/*.ts'],
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
    },
    projects: ['core', 'react', 'angular', 'cli'].map((name) => ({
      test: { name, include: [`packages/${name}/test/**/*.test.ts`] },
    })),
  },
});

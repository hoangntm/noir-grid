import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['core', 'react', 'angular', 'cli'].map((name) => ({
      test: { name, include: [`packages/${name}/test/**/*.test.ts`] },
    })),
  },
});

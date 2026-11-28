import { defineConfig } from 'vitest/config';

// CDK assertion tests: synthesise the stack in memory and check the template.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    passWithNoTests: true,
  },
});

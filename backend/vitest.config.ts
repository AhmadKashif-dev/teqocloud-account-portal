import { defineConfig } from 'vitest/config';

// Unit tests: fast, no Docker, AWS SDK mocked with aws-sdk-client-mock.
export default defineConfig({
  test: {
    include: ['test/unit/**/*.test.ts'],
    environment: 'node',
    passWithNoTests: true,
    clearMocks: true,
    coverage: {
      provider: 'v8',
      // The task asks for ~80% line coverage on the service layer.
      include: ['src/services/**/*.ts', 'src/repositories/**/*.ts', 'src/identity/**/*.ts'],
      reporter: ['text', 'html', 'lcov'],
      thresholds: { lines: 80 },
    },
  },
});

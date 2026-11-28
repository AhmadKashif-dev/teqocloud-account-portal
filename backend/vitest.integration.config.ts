import { defineConfig } from 'vitest/config';

// Integration tests: handlers and repositories against DynamoDB Local in Docker.
// globalSetup starts one container for the whole run; tests read its URL with inject().
export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    environment: 'node',
    globalSetup: ['test/support/dynamodb-local.setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    // Tests share one DynamoDB Local; run files one at a time so tables don't collide.
    fileParallelism: false,
  },
});

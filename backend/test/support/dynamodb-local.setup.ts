import { GenericContainer, Wait } from 'testcontainers';
import type { TestProject } from 'vitest/node';
import { useColimaIfNeeded } from './docker-host.js';

// Pinned so every run uses the same DynamoDB Local build.
const IMAGE = 'amazon/dynamodb-local:3.3.2';
const PORT = 8000;

declare module 'vitest' {
  export interface ProvidedContext {
    dynamodbEndpoint: string;
  }
}

export default async function setup(project: TestProject) {
  useColimaIfNeeded();

  const container = await new GenericContainer(IMAGE)
    .withExposedPorts(PORT)
    .withCommand(['-jar', 'DynamoDBLocal.jar', '-inMemory', '-sharedDb'])
    .withWaitStrategy(Wait.forListeningPorts())
    .start();

  project.provide(
    'dynamodbEndpoint',
    `http://${container.getHost()}:${container.getMappedPort(PORT)}`,
  );

  return async () => {
    await container.stop();
  };
}

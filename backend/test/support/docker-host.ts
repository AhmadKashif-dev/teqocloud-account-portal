import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Testcontainers looks for Docker at /var/run/docker.sock. Colima (a common Docker runtime
 * on macOS) puts its socket in ~/.colima instead, so point Testcontainers at it when
 * nothing else is configured. Docker Desktop and Linux need no change.
 */
export function useColimaIfNeeded(): void {
  if (process.env.DOCKER_HOST || existsSync('/var/run/docker.sock')) return;

  const colimaSocket = join(homedir(), '.colima', 'default', 'docker.sock');
  if (!existsSync(colimaSocket)) return;

  process.env.DOCKER_HOST = `unix://${colimaSocket}`;
  // The Ryuk cleanup container mounts the socket from inside the Colima VM.
  process.env.TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE ??= '/var/run/docker.sock';
}

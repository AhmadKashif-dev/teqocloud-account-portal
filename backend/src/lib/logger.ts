/**
 * Minimal structured logger: one JSON line per entry, which CloudWatch Logs Insights can
 * query. Never pass passwords, tokens or whole request bodies to it.
 */
type Level = 'info' | 'warn' | 'error';

function serializeError(err: unknown): unknown {
  if (err instanceof Error) return { name: err.name, message: err.message, stack: err.stack };
  return err;
}

function write(level: Level, message: string, detail?: unknown): void {
  const line = JSON.stringify({
    level,
    message,
    ...(detail === undefined ? {} : { detail: serializeError(detail) }),
  });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  info: (message: string, detail?: unknown) => write('info', message, detail),
  warn: (message: string, detail?: unknown) => write('warn', message, detail),
  error: (message: string, detail?: unknown) => write('error', message, detail),
};

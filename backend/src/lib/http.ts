import type { APIGatewayProxyResultV2 } from 'aws-lambda';
import { AppError, ValidationError } from './errors.js';
import { logger } from './logger.js';

export interface ErrorBody {
  error: { code: string; message: string; fieldErrors?: Record<string, string> };
}

export function json(status: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode: status,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

/** Parses a JSON request body, turning bad JSON into a 400 instead of a crash. */
export function parseJsonBody(body: string | undefined, isBase64Encoded = false): unknown {
  if (!body) throw new ValidationError('Request body is required');
  const text = isBase64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body;
  try {
    return JSON.parse(text);
  } catch {
    throw new ValidationError('Request body must be valid JSON');
  }
}

/** Maps any thrown value to an HTTP response. Unknown errors are logged and hidden. */
export function errorResponse(err: unknown): APIGatewayProxyResultV2 {
  if (err instanceof AppError) {
    const body: ErrorBody = { error: { code: err.code, message: err.message } };
    if (err.fieldErrors) body.error.fieldErrors = err.fieldErrors;
    return json(err.status, body);
  }

  logger.error('Unhandled error', err);
  return json(500, {
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
  } satisfies ErrorBody);
}

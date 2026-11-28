/**
 * Errors the service layer can raise on purpose. Handlers turn them into HTTP responses
 * (see lib/http.ts); anything else becomes a generic 500 so internals never leak.
 */

export type FieldErrors = Record<string, string>;

export abstract class AppError extends Error {
  abstract readonly status: number;
  abstract readonly code: string;

  constructor(
    message: string,
    readonly fieldErrors?: FieldErrors,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** Input failed validation. `fieldErrors` maps a form field to a message for that field. */
export class ValidationError extends AppError {
  readonly status = 400;
  readonly code = 'VALIDATION_ERROR';
}

/** Missing or unusable identity (the authorizer should normally stop these first). */
export class UnauthorizedError extends AppError {
  readonly status = 401;
  readonly code = 'UNAUTHORIZED';
}

export class NotFoundError extends AppError {
  readonly status = 404;
  readonly code = 'NOT_FOUND';
}

/** The resource already exists, e.g. registering an email that is taken. */
export class ConflictError extends AppError {
  readonly status = 409;
  readonly code = 'CONFLICT';
}

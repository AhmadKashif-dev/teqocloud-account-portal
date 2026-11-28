import { CognitoError } from './cognito';

/** Plain-language messages for Cognito errors the user can act on. */
export function cognitoMessage(
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (!(err instanceof CognitoError)) return fallback;
  switch (err.code) {
    case 'NetworkError':
      return err.message;
    case 'TooManyRequestsException':
    case 'LimitExceededException':
    case 'TooManyFailedAttemptsException':
      return 'Too many attempts. Please wait a few minutes and try again.';
    default:
      return fallback;
  }
}

/**
 * Client-side 5-minute lifetime for email verification codes.
 *
 * Cognito itself accepts a sign-up confirmation code for 24 hours and that is not
 * configurable. The UI enforces a shorter window: it remembers when a code was sent (per
 * email, for this tab) and locks the code input once it is older than 5 minutes, so the
 * user has to request a fresh one. Enforcing it on the server would mean sending our own codes
 * (for example through Amazon SES) instead of Cognito's.
 */
export const CODE_LIFETIME_MS = 5 * 60 * 1000;

const key = (email: string) => `portal.codeSentAt.${email.trim().toLowerCase()}`;

export function recordCodeSent(email: string, at = Date.now()): number {
  try {
    sessionStorage.setItem(key(email), String(at));
  } catch {
    /* storage unavailable: the countdown lasts for this page only */
  }
  return at;
}

/** When the latest code for `email` was sent, or null if this tab doesn't know. */
export function codeSentAt(email: string): number | null {
  try {
    const value = Number(sessionStorage.getItem(key(email)));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/** "4:05" style countdown text. */
export function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

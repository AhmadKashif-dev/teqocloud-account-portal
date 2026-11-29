import { z } from 'zod';

/**
 * Zod 4 normally probes for `new Function` support to compile faster validators. The
 * site's Content-Security-Policy forbids eval, so the browser reports a CSP violation on
 * every page load (Zod catches the error, but the report still fires). jitless mode skips
 * the probe; validation behaves the same.
 */
z.config({ jitless: true });

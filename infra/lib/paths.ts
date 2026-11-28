import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Absolute paths used by the CDK app, independent of the directory `cdk` runs from. */
export const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const BACKEND_HANDLERS = join(REPO_ROOT, 'backend', 'src', 'handlers');
export const FRONTEND_DIST = join(REPO_ROOT, 'frontend', 'dist');
export const LOCK_FILE = join(REPO_ROOT, 'package-lock.json');

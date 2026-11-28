import { z } from 'zod';

/**
 * Runtime configuration, fetched from /config.json when the app starts. The CDK stack
 * generates that file at deploy time, so the same build works in any account or region
 * and nothing environment-specific is baked into the bundle.
 */
const configSchema = z.object({
  region: z.string().min(1),
  apiUrl: z.url(),
  userPoolId: z.string().min(1),
  userPoolClientId: z.string().min(1),
});

export type AppConfig = z.infer<typeof configSchema>;

export async function loadConfig(fetchImpl: typeof fetch = fetch): Promise<AppConfig> {
  const response = await fetchImpl('/config.json', { cache: 'no-store' });
  if (!response.ok) throw new Error(`Could not load /config.json (HTTP ${response.status})`);
  const parsed = configSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error('config.json is missing required values');
  return { ...parsed.data, apiUrl: parsed.data.apiUrl.replace(/\/+$/, '') };
}

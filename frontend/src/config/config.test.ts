import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from './config';

const valid = {
  region: 'eu-west-1',
  apiUrl: 'https://abc.execute-api.eu-west-1.amazonaws.com/',
  userPoolId: 'eu-west-1_abc',
  userPoolClientId: 'client',
};

function fetchReturning(status: number, body: unknown) {
  return vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
}

describe('loadConfig', () => {
  it('loads /config.json without caching and trims a trailing slash from the API URL', async () => {
    const fetchImpl = fetchReturning(200, valid);
    await expect(loadConfig(fetchImpl)).resolves.toEqual({
      ...valid,
      apiUrl: 'https://abc.execute-api.eu-west-1.amazonaws.com',
    });
    expect(fetchImpl).toHaveBeenCalledWith('/config.json', { cache: 'no-store' });
  });

  it('fails clearly when the file is missing or incomplete', async () => {
    await expect(loadConfig(fetchReturning(404, {}))).rejects.toThrow('HTTP 404');
    await expect(loadConfig(fetchReturning(200, { region: 'x' }))).rejects.toThrow(
      'missing required values',
    );
  });
});

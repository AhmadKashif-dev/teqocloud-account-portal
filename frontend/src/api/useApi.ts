import { useMemo } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useConfig } from '../config/ConfigContext';
import { ApiClient } from './client';

export function useApi(): ApiClient {
  const { apiUrl } = useConfig();
  const { getAccessToken, expireSession } = useAuth();
  return useMemo(
    () => new ApiClient({ baseUrl: apiUrl, getAccessToken, onUnauthorized: expireSession }),
    [apiUrl, getAccessToken, expireSession],
  );
}

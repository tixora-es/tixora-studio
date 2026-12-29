// ¿La clave guardada funciona? Lo comparten los campos de clave, Ajustes y la guía.
import { useQuery } from '@tanstack/react-query';
import { api, type Provider } from './api';

export const keyCheckKey = (provider: Provider) => ['key-check', provider];

export function useKeyCheck(provider: Provider, configured: boolean) {
  const query = useQuery({ queryKey: keyCheckKey(provider), queryFn: () => api.checkKey(provider), enabled: configured, staleTime: 60_000 });
  const problem = configured && query.data?.ok === false ? (query.data.message ?? 'La clave no ha pasado la comprobación.') : null;
  return { problem, checking: configured && query.isLoading };
}

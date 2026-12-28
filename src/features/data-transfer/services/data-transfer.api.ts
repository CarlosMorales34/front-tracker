import { apiFetch } from '../../../shared/lib/api-client';
import type { ImportReport } from '../utils/data-file';

const authHeaders = (accessToken: string) => ({ Authorization: `Bearer ${accessToken}` });

// What the Next proxy lets through; more is cut off on the way to the server.
const PROXY_BODY_LIMIT = 10 * 1024 * 1024;

// Compressed, a file up to the server's limit fits under the proxy's.
async function packed(data: object): Promise<{ body: BodyInit; headers: Record<string, string> }> {
  const json = new Blob([JSON.stringify(data)]);
  if (typeof CompressionStream === 'undefined') {
    if (json.size > PROXY_BODY_LIMIT) throw new Error('El archivo es demasiado grande para este navegador.');
    return { body: await json.text(), headers: {} };
  }
  const body = await new Response(json.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  return { body, headers: { 'Content-Encoding': 'gzip' } };
}

export const dataTransferApi = {
  // Too large and too private for the offline cache.
  export: (accessToken: string): Promise<object> =>
    apiFetch<object>('/api/data/export', { headers: authHeaders(accessToken) }, { offlineCache: false }),

  // Needs the server now: it is never queued to be sent later.
  import: async (data: object, accessToken: string): Promise<ImportReport> => {
    const { body, headers } = await packed(data);
    return apiFetch<ImportReport>(
      '/api/data/import',
      { method: 'POST', body, headers: { ...authHeaders(accessToken), ...headers } },
      { queueOffline: false },
    );
  },
};

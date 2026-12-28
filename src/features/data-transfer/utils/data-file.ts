// Same limit as the server.
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

export interface ImportReport {
  added: number;
  skipped: number;
}

export const exportFileName = (todayIso: string) => `vitalis-datos-${todayIso}.json`;

const NOT_OURS = 'Ese no es un archivo de datos de vitalis.';

// A quick look before sending; the server checks every value.
export async function readImportFile(file: { size: number; text: () => Promise<string> }): Promise<object> {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('El archivo es demasiado grande (máximo 20 MB).');
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error(NOT_OURS);
  }
  if (typeof data !== 'object' || data === null || (data as { app?: unknown }).app !== 'vitalis') throw new Error(NOT_OURS);
  return data;
}

export function importSummary({ added, skipped }: ImportReport): string {
  const already = skipped === 1 ? '1 ya estaba y no se tocó.' : `${skipped} ya estaban y no se tocaron.`;
  if (added === 0) return skipped === 0 ? 'El archivo no tiene registros.' : `No había nada nuevo: ${already}`;
  const done = added === 1 ? 'Se agregó 1 registro.' : `Se agregaron ${added} registros.`;
  return skipped === 0 ? done : `${done} ${already}`;
}

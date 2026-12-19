/**
 * Save export/import as gzip-compressed JSON (CompressionStream, available in
 * browsers, workers and Node >= 18). Plain JSON is also accepted on import.
 */
import { parseSaveFile, type SaveFile } from './saveFile';

export const EXPORT_FILE_EXTENSION = '.ultras.json.gz';

async function pipeBytes(
  bytes: Uint8Array,
  transform: CompressionStream | DecompressionStream,
): Promise<Uint8Array> {
  const stream = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function gzipText(text: string): Promise<Uint8Array> {
  return pipeBytes(new TextEncoder().encode(text), new CompressionStream('gzip'));
}

export async function gunzipText(bytes: Uint8Array): Promise<string> {
  return new TextDecoder().decode(await pipeBytes(bytes, new DecompressionStream('gzip')));
}

function isGzip(bytes: Uint8Array): boolean {
  return bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

export async function exportSaveFile(file: SaveFile): Promise<Uint8Array> {
  return gzipText(JSON.stringify(file));
}

/** Decompresses (if needed), parses, migrates and validates. */
export async function importSaveFile(bytes: Uint8Array): Promise<SaveFile> {
  const text = isGzip(bytes) ? await gunzipText(bytes) : new TextDecoder().decode(bytes);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return parseSaveFile(json);
}

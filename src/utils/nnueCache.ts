/**
 * Persistent browser IndexedDB cache + streaming downloader for the
 * SparkFish Pairwise Deep FullThreats NNUE weights (Fish_123026FTRP3.bin, ~108.5 MiB).
 */

export const SPARKFISH_NNUE_RAW_BYTES = 113_773_344;
export const SPARKFISH_NNUE_PADDED_BYTES = 113_773_344;
const NNUE_ENDPOINT = `${import.meta.env.BASE_URL}nnue/Fish_123026FTRP3.bin`;
const DB_NAME = 'sparkfish_nnue_db_v4';
const STORE_NAME = 'weights';
const CACHE_KEY = 'Fish_123026FTRP3.bin:v1';

function isValidNnueBuffer(buf: ArrayBuffer | null | undefined): buf is ArrayBuffer {
  if (!buf) return false;
  return (
    buf.byteLength === SPARKFISH_NNUE_RAW_BYTES ||
    buf.byteLength === SPARKFISH_NNUE_PADDED_BYTES
  );
}

function openNnueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function getCachedNnueWeights(): Promise<ArrayBuffer | null> {
  try {
    const db = await openNnueDb();
    try {
      const record = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(CACHE_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });

      if (record instanceof ArrayBuffer && isValidNnueBuffer(record)) {
        return record;
      }
      if (
        record &&
        typeof record === 'object' &&
        'buffer' in record &&
        (record as { buffer: unknown }).buffer instanceof ArrayBuffer
      ) {
        const buf = (record as { buffer: ArrayBuffer }).buffer;
        if (isValidNnueBuffer(buf)) return buf;
      }
      return null;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function saveCachedNnueWeights(
  buffer: ArrayBuffer
): Promise<boolean> {
  if (!isValidNnueBuffer(buffer)) return false;
  try {
    const db = await openNnueDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(
          {
            byteLength: buffer.byteLength,
            buffer,
            savedAt: Date.now(),
          },
          CACHE_KEY
        );
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB tx aborted'));
      });
      return true;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

export async function downloadNnueWeights(options?: {
  signal?: AbortSignal;
  onProgress?: (pct: number) => void;
}): Promise<ArrayBuffer> {
  const { signal, onProgress } = options || {};
  onProgress?.(1);

  const resp = await fetch(NNUE_ENDPOINT, {
    method: 'GET',
    signal,
    cache: 'no-store',
  });

  if (!resp.ok || !resp.body) {
    throw new Error(`NNUE download failed (HTTP ${resp.status})`);
  }

  const contentLength = Number(resp.headers.get('content-length') || 0);
  const expectedTotal =
    contentLength === SPARKFISH_NNUE_RAW_BYTES ||
    contentLength === SPARKFISH_NNUE_PADDED_BYTES
      ? contentLength
      : SPARKFISH_NNUE_RAW_BYTES;

  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let lastReportedPct = 1;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value || value.byteLength === 0) continue;

    chunks.push(value);
    totalBytes += value.byteLength;

    const pct = Math.min(
      95,
      Math.max(1, Math.round((totalBytes / expectedTotal) * 95))
    );
    if (pct !== lastReportedPct) {
      lastReportedPct = pct;
      onProgress?.(pct);
    }
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const c of chunks) {
    combined.set(c, offset);
    offset += c.byteLength;
  }

  if (!isValidNnueBuffer(combined.buffer)) {
    throw new Error(
      `Invalid NNUE file size (${totalBytes} bytes, expected ${SPARKFISH_NNUE_RAW_BYTES} or ${SPARKFISH_NNUE_PADDED_BYTES})`
    );
  }

  return combined.buffer;
}

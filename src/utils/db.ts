const DB_NAME = 'paaru_db';
const STORE_NAME = 'cache';
const DB_VERSION = 1;
const DEFAULT_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const MAX_CACHE_ENTRIES = 600;

interface CacheEnvelope<T> {
  timestamp: number;
  data: T;
}

let dbPromise: Promise<IDBDatabase> | null = null;
let pruneScheduled = false;

function scheduleIdlePrune(ttlMs: number = DEFAULT_TTL_MS): void {
  if (pruneScheduled || typeof window === 'undefined') return;
  pruneScheduled = true;

  const run = () => {
    void pruneExpiredCache(ttlMs);
  };

  if ('requestIdleCallback' in window) {
    (window as Window & { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback(run);
  } else {
    setTimeout(run, 3000);
  }
}

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      dbPromise = null;
      return reject(new Error('IndexedDB not supported'));
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      scheduleIdlePrune();
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });

  return dbPromise;
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore storage quota or private-mode IndexedDB errors
  }
}

async function idbDelete(key: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore storage errors
  }
}

export async function idbGetCached<T>(key: string, ttlMs: number = DEFAULT_TTL_MS): Promise<T | null> {
  const raw = await idbGet<CacheEnvelope<T> | T>(key);
  if (!raw) return null;

  if (typeof raw === 'object' && raw !== null && 'timestamp' in raw && 'data' in raw) {
    const envelope = raw as CacheEnvelope<T>;
    if (Date.now() - envelope.timestamp < ttlMs) {
      return envelope.data;
    }
    void idbDelete(key);
    return null;
  }

  return raw as T;
}

export async function idbSetCached<T>(key: string, data: T): Promise<void> {
  const envelope: CacheEnvelope<T> = { timestamp: Date.now(), data };
  await idbSet(key, envelope);
}

async function pruneExpiredCache(
  maxAgeMs: number = DEFAULT_TTL_MS * 2,
  maxEntries: number = MAX_CACHE_ENTRIES
): Promise<void> {
  try {
    const db = await openDB();
    const now = Date.now();
    const validEntries: Array<{ key: IDBValidKey; timestamp: number }> = [];

    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();

      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve();
          return;
        }

        const val = cursor.value as Partial<CacheEnvelope<unknown>> | undefined;
        const ts = typeof val?.timestamp === 'number' ? val.timestamp : 0;

        if (!ts || now - ts >= maxAgeMs) {
          cursor.delete();
        } else {
          validEntries.push({ key: cursor.key, timestamp: ts });
        }
        cursor.continue();
      };
      req.onerror = () => resolve();
    });

    if (validEntries.length > maxEntries) {
      validEntries.sort((a, b) => a.timestamp - b.timestamp);
      const toEvict = validEntries.slice(0, validEntries.length - maxEntries);
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const item of toEvict) {
          store.delete(item.key);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
  } catch {
    // Ignore cleanup errors
  }
}

export function withSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

/**
 * The resume file, kept in the extension's own IndexedDB (chrome.storage has size limits).
 * Only extension pages and the background worker can reach it; content scripts ask the
 * background worker for it (see GET_RESUME in messages.ts).
 */
export interface StoredResume {
  name: string;
  type: string;
  data: ArrayBuffer;
  savedAt: string;
}

const DB = 'hiremehelper';
const STORE = 'files';
const KEY = 'resume';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = op(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function saveResume(file: File): Promise<void> {
  const record: StoredResume = {
    name: file.name,
    type: file.type || 'application/pdf',
    data: await file.arrayBuffer(),
    savedAt: new Date().toISOString(),
  };
  await run('readwrite', (s) => s.put(record, KEY));
}

export function loadResume(): Promise<StoredResume | undefined> {
  return run('readonly', (s) => s.get(KEY));
}

export async function deleteResume(): Promise<void> {
  await run('readwrite', (s) => s.delete(KEY));
}

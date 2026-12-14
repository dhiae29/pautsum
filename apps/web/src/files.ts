let db: Promise<IDBDatabase> | undefined;
const STORES = ['projects', 'library'] as const;
const opened = () =>
  (db ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('ultrasim', 2);
    r.onupgradeneeded = () => {
      for (const name of STORES)
        if (!r.result.objectStoreNames.contains(name)) r.result.createObjectStore(name, { keyPath: 'id' });
    };
    r.onsuccess = () => {
      // A newer version of the app in another tab must be able to change the stores.
      r.result.onversionchange = () => {
        r.result.close();
        db = undefined;
      };
      resolve(r.result);
    };
    r.onerror = () => reject(r.error ?? new Error('storage'));
  }));

/** One request to a store of this browser. */
export async function ask<T>(
  store: (typeof STORES)[number],
  mode: IDBTransactionMode,
  what: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const tx = (await opened()).transaction(store, mode);
  const r = what(tx.objectStore(store));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(r.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('storage'));
  });
}

export function pickFile(accept: string, then: (file: File) => Promise<void>) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void then(file);
  };
  input.click();
}

export const saveText = (name: string, text: string, type: string) =>
  saveBlob(name, new Blob([text], { type }));

export function saveBlob(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  // Characters that Windows, macOS or Linux refuse in file names.
  a.download = name.replace(/[\\/:*?"<>|\p{Cc}]/gu, '-');
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

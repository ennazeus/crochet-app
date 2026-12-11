export const DB_NAME = "virk-app";
export const DB_VERSION = 1;

export function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("patterns")) {
        db.createObjectStore("patterns", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("progress")) {
        db.createObjectStore("progress", { keyPath: "patternId" });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB-databasen kunde inte öppnas."));
  });
}

function getTransactionError(tx, request) {
  return tx.error || request.error || new Error("IndexedDB-transaktionen misslyckades.");
}

export async function idbGet(store, key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readonly");
    const st = tx.objectStore(store);
    const req = st.get(key);
    let result = null;
    req.onsuccess = () => {
      result = req.result ?? null;
    };
    req.onerror = () => reject(getTransactionError(tx, req));
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(getTransactionError(tx, req));
    tx.onabort = () => reject(getTransactionError(tx, req));
  });
}

export async function idbGetAll(store) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readonly");
    const st = tx.objectStore(store);
    const req = st.getAll();
    let result = [];
    req.onsuccess = () => {
      result = req.result ?? [];
    };
    req.onerror = () => reject(getTransactionError(tx, req));
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(getTransactionError(tx, req));
    tx.onabort = () => reject(getTransactionError(tx, req));
  });
}

export async function idbPut(store, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    const st = tx.objectStore(store);
    const req = st.put(value);
    req.onerror = () => reject(getTransactionError(tx, req));
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(getTransactionError(tx, req));
    tx.onabort = () => reject(getTransactionError(tx, req));
  });
}

export async function idbDelete(store, key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    const st = tx.objectStore(store);
    const req = st.delete(key);
    req.onerror = () => reject(getTransactionError(tx, req));
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(getTransactionError(tx, req));
    tx.onabort = () => reject(getTransactionError(tx, req));
  });
}

export async function idbRunTransaction(stores, mode, executor) {
  const db = await openDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);

    const wrappedStores = {};
    for (const storeName of stores) {
      wrappedStores[storeName] = tx.objectStore(storeName);
    }

    try {
      executor(wrappedStores, tx);
    } catch (err) {
      tx.abort();
      reject(err);
    }

    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function idbClearAll() {
  return idbRunTransaction(["patterns", "progress"], "readwrite", (stores) => {
    stores.patterns.clear();
    stores.progress.clear();
  });
}
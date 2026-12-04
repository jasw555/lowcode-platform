/** 预览快照单独存入 IndexedDB，避免与项目草稿争用 localStorage 配额。 */
export const PREVIEW_DATABASE_NAME = "low-code:preview:v2";
export const PREVIEW_OBJECT_STORE = "snapshots";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject): void => {
    const request = indexedDB.open(PREVIEW_DATABASE_NAME, 1);
    let blocked = false;
    request.onupgradeneeded = (): void => {
      const store = request.result.createObjectStore(PREVIEW_OBJECT_STORE);
      store.createIndex("createdAt", "createdAt");
    };
    request.onerror = (): void => reject(request.error ?? new Error("无法打开预览存储"));
    request.onblocked = (): void => {
      blocked = true;
      reject(new Error("预览存储升级被旧窗口阻止，请关闭旧预览窗口后重试"));
    };
    request.onsuccess = (): void => {
      const database = request.result;
      if (blocked) {
        database.close();
        return;
      }
      database.onversionchange = (): void => database.close();
      resolve(database);
    };
  });
}

/** 等待事务提交后再通知调用方，防止预览窗口读到尚未写完的快照。 */
async function runRequest<T>(
  mode: IDBTransactionMode,
  createRequest: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject): void => {
      const transaction = database.transaction(PREVIEW_OBJECT_STORE, mode);
      transaction.onabort = (): void => reject(transaction.error ?? new Error("预览存储操作已取消"));
      try {
        const request = createRequest(transaction.objectStore(PREVIEW_OBJECT_STORE));
        transaction.oncomplete = (): void => resolve(request.result);
      } catch (error: unknown) {
        transaction.abort();
        reject(error instanceof Error || error instanceof DOMException ? error : new Error(String(error)));
      }
    });
  } finally {
    database.close();
  }
}

export function readPreviewRecord(key: string): Promise<unknown> {
  return runRequest<unknown>("readonly", (store: IDBObjectStore): IDBRequest<unknown> => store.get(key));
}

export async function writePreviewRecord(
  key: string,
  snapshot: Readonly<{ createdAt: number }>,
  expiresBefore: number,
): Promise<void> {
  await runRequest("readwrite", (store: IDBObjectStore): IDBRequest<IDBValidKey> => {
    // 只遍历过期键，不加载仍有效的大图片快照。
    const request = store.index("createdAt").openKeyCursor(IDBKeyRange.upperBound(expiresBefore, true));
    request.onsuccess = (): void => {
      const cursor = request.result;
      if (cursor !== null) {
        store.delete(cursor.primaryKey);
        cursor.continue();
      }
    };
    return store.put(snapshot, key);
  });
}

export async function deletePreviewRecord(key: string): Promise<void> {
  await runRequest("readwrite", (store: IDBObjectStore): IDBRequest<undefined> => store.delete(key));
}

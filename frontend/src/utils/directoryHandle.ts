/*
 * @Author: your name
 * @Date: 2026-04-05 23:20:10
 * @LastEditTime: 2026-04-05 23:20:10
 * @LastEditors: your name
 * @Description: In User Settings Edit
 * @FilePath: /XCXHY-Watermark/frontend/src/utils/directoryHandle.ts
 */
const DB_NAME = 'xcxhy-watermark-fs';
const STORE_NAME = 'directory-handles';

type PermissionOptions = {
  mode: 'read' | 'readwrite';
};

type PermissionAwareDirectoryHandle = FileSystemDirectoryHandle & {
  queryPermission?: (descriptor: PermissionOptions) => Promise<PermissionState>;
  requestPermission?: (descriptor: PermissionOptions) => Promise<PermissionState>;
};

type StoredDirectoryRecord = {
  key: string;
  handle: FileSystemDirectoryHandle;
  name: string;
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('无法打开目录存储')); 
  });
}

export async function saveDirectoryHandle(
  key: string,
  handle: FileSystemDirectoryHandle,
  name: string
): Promise<void> {
  const database = await openDatabase();

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.put({ key, handle, name } satisfies StoredDirectoryRecord);

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('保存目录失败'));
  });

  database.close();
}

export async function loadDirectoryHandle(
  key: string
): Promise<{ handle: FileSystemDirectoryHandle; name: string } | null> {
  const database = await openDatabase();

  const record = await new Promise<StoredDirectoryRecord | null>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(key);

    request.onsuccess = () => resolve((request.result as StoredDirectoryRecord | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error('读取目录失败'));
  });

  database.close();

  if (!record) {
    return null;
  }

  return {
    handle: record.handle,
    name: record.name,
  };
}

export async function ensureDirectoryPermission(
  handle: FileSystemDirectoryHandle,
  requestWrite = false
): Promise<boolean> {
  const options: PermissionOptions = {
    mode: 'readwrite',
  };

  const permissionHandle = handle as PermissionAwareDirectoryHandle;

  if (!permissionHandle.queryPermission || !permissionHandle.requestPermission) {
    return true;
  }

  const currentPermission = await permissionHandle.queryPermission(options);
  if (currentPermission === 'granted') {
    return true;
  }

  if (!requestWrite) {
    return false;
  }

  const requestedPermission = await permissionHandle.requestPermission(options);
  return requestedPermission === 'granted';
}
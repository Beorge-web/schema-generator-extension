import type { Workspace, WorkspaceMetadata, WorkspaceUpdate } from './types';

let database: Promise<IDBDatabase> | undefined;
function openDatabase() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('schema-workspaces', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('metadata');
      request.result.createObjectStore('texts');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = undefined; reject(request.error); };
  });
}

function complete(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('Workspace transaction aborted.'));
    transaction.onerror = () => reject(transaction.error ?? new Error('Workspace could not be saved.'));
  });
}

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export const workspaceStorage = {
  async load(tabId: number): Promise<Workspace | undefined> {
    const database = await openDatabase();
    const transaction = database.transaction(['metadata', 'texts'], 'readonly');
    const metadata = await result(transaction.objectStore('metadata').get(tabId)) as WorkspaceMetadata | undefined;
    if (!metadata) return;
    const samples = await Promise.all(metadata.samples.map(async sample => ({
      ...sample, text: await result(transaction.objectStore('texts').get([tabId, sample.id])) as string ?? '',
    })));
    return { ...metadata, samples };
  },
  async save(tabId: number, update: WorkspaceUpdate) {
    const database = await openDatabase();
    const transaction = database.transaction(['metadata', 'texts'], 'readwrite');
    transaction.objectStore('metadata').put(update.metadata, tabId);
    for (const sample of update.texts) transaction.objectStore('texts').put(sample.text, [tabId, sample.id]);
    for (const id of update.removed) transaction.objectStore('texts').delete([tabId, id]);
    await complete(transaction);
  },
  async remove(tabId: number) {
    const database = await openDatabase();
    const transaction = database.transaction(['metadata', 'texts'], 'readwrite');
    const done = complete(transaction);
    const request = transaction.objectStore('metadata').get(tabId);
    request.onsuccess = () => {
      const metadata = request.result as WorkspaceMetadata | undefined;
      for (const sample of metadata?.samples ?? []) transaction.objectStore('texts').delete([tabId, sample.id]);
      transaction.objectStore('metadata').delete(tabId);
    };
    await done;
  },
  async clear() {
    const database = await openDatabase();
    const transaction = database.transaction(['metadata', 'texts'], 'readwrite');
    transaction.objectStore('metadata').clear();
    transaction.objectStore('texts').clear();
    await complete(transaction);
  },
};

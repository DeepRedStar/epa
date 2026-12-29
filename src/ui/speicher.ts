/** Einfache Ablage im Browser für Größeres als localStorage: Schlüssel und Wert in IndexedDB. */
let db: Promise<IDBDatabase> | null = null;
function oeffnen() {
  return (db ??= new Promise<IDBDatabase>((ok, nein) => {
    const a = indexedDB.open('elektroplaner', 1);
    a.onupgradeneeded = () => { a.result.createObjectStore('kv'); };
    a.onsuccess = () => ok(a.result);
    a.onerror = () => nein(a.error);
  }).catch((e) => { db = null; throw e; }));
}
async function tun<T>(art: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await oeffnen();
  return new Promise((ok, nein) => {
    const t = d.transaction('kv', art), r = f(t.objectStore('kv'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => nein(t.error);
  });
}
export const holen = <T>(k: string) => tun<T | undefined>('readonly', (s) => s.get(k));
export const merken = (k: string, v: unknown) => tun('readwrite', (s) => s.put(v, k)).then(() => {});
export const vergessen = (k: string) => tun('readwrite', (s) => s.delete(k)).then(() => {});
export const schluessel = async (anfang: string) => (await tun('readonly', (s) => s.getAllKeys(IDBKeyRange.bound(anfang, anfang + '\uffff')))) as string[];
export const alle = <T>(anfang: string) => tun<T[]>('readonly', (s) => s.getAll(IDBKeyRange.bound(anfang, anfang + '\uffff')));

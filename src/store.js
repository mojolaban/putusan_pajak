// Penyimpanan lokal di peramban (IndexedDB). Data tidak pernah meninggalkan perangkat.
const DB = 'putusan-pajak';
let dbp;
function db() {
  dbp ??= new Promise((res, rej) => {
    const q = indexedDB.open(DB, 1);
    q.onupgradeneeded = () => { q.result.createObjectStore('docs', { keyPath: 'f' }); q.result.createObjectStore('kv'); };
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
  return dbp;
}
const done = (tx) => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });

export async function allDocs() {
  const d = await db();
  return new Promise((res, rej) => { const q = d.transaction('docs').objectStore('docs').getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
export async function putDocs(recs) {
  const tx = (await db()).transaction('docs', 'readwrite');
  recs.forEach((r) => tx.objectStore('docs').put(r));
  return done(tx);
}
export async function delDocs(names) {
  const tx = (await db()).transaction('docs', 'readwrite');
  names.forEach((n) => tx.objectStore('docs').delete(n));
  return done(tx);
}
export async function kvGet(k) {
  const d = await db();
  return new Promise((res) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); });
}
export async function kvSet(k, v) {
  const tx = (await db()).transaction('kv', 'readwrite');
  tx.objectStore('kv').put(v, k);
  return done(tx);
}
export async function wipe() {
  const tx = (await db()).transaction(['docs', 'kv'], 'readwrite');
  tx.objectStore('docs').clear(); tx.objectStore('kv').clear();
  return done(tx);
}

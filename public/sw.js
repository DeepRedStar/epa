/* Hält die App für Starts ohne Netz bereit. Daten unter api/ laufen immer am Zwischenspeicher vorbei. */
const LAGER = 'elektroplaner-1';
const eigene = (url) => url.startsWith(self.registration.scope) && !url.slice(self.registration.scope.length).startsWith('api/');
const fest = (url) => url.slice(self.registration.scope.length).startsWith('assets/');

self.addEventListener('install', (e) => {
  self.skipWaiting();
  // Sonst geht beim Schließen des Fensters die Freigabe der Bearbeitungssperre verloren
  const api = new URL('api/*', self.registration.scope).pathname;
  if (e.addRoutes) e.waitUntil(e.addRoutes({ condition: { urlPattern: new URLPattern({ pathname: api }) }, source: 'network' }).catch(() => {}));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/* Die Seite meldet nach dem Start, was sie geladen hat. Dateien älterer Versionen fallen dabei weg. */
self.addEventListener('message', (e) => {
  const liste = Array.isArray(e.data?.dateien) ? e.data.dateien.filter((u) => typeof u === 'string' && eigene(u)) : [];
  if (!liste.length) return;
  e.waitUntil((async () => {
    const lager = await caches.open(LAGER), da = new Set((await lager.keys()).map((r) => r.url));
    await Promise.all(liste.filter((u) => !da.has(u)).map((u) => lager.add(u).catch(() => {})));
    if (liste.some((u) => fest(u) && !da.has(u))) for (const u of da) if (fest(u) && !liste.includes(u)) await lager.delete(u);
  })());
});

async function ausNetz(anfrage, key) {
  const lager = await caches.open(LAGER);
  try {
    // Bei schlechtem Empfang nicht ewig warten, wenn eine Kopie da ist
    const kopie = await lager.match(key);
    const antwort = await Promise.race([fetch(anfrage), ...(kopie ? [new Promise((_, nein) => setTimeout(() => nein(Error('langsam')), 5000))] : [])]);
    if (antwort.ok) await lager.put(key, antwort.clone());
    return antwort;
  } catch (e) {
    const kopie = await lager.match(key);
    if (kopie) return kopie;
    throw e;
  }
}
async function ausLager(anfrage) {
  const lager = await caches.open(LAGER), kopie = await lager.match(anfrage.url);
  if (kopie) return kopie;
  const antwort = await fetch(anfrage);
  if (antwort.ok) await lager.put(anfrage.url, antwort.clone());
  return antwort;
}
self.addEventListener('fetch', (e) => {
  const { request: r } = e, url = r.url.split('#')[0];
  if (r.method !== 'GET' || !eigene(url)) return;
  if (r.mode === 'navigate') e.respondWith(ausNetz(r, self.registration.scope));
  else if (fest(url)) e.respondWith(ausLager(r));
  else e.respondWith(ausNetz(r, url));
});

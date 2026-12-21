/* Mini GMAO · service worker (étape B2.4)
   Garde une copie des fichiers de l'application pour qu'elle s'ouvre sans réseau.
   Stratégie « réseau d'abord » : avec du réseau on prend toujours la dernière version publiée,
   sans réseau on utilise la copie. Les appels à Supabase (données) ne passent pas par ici. */
const CACHE = 'mini-gmao-b362-1';
const FILES = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png'];
/* B3.44 : les scripts de l'application sont aussi copiés dès l'installation, pour qu'elle s'ouvre sans réseau même juste après une mise à jour */
const V = CACHE.replace('mini-gmao-', '');
const JS = ['jspdf.umd.min.js', 'supabase.js', 'config.js', 'droits.js', 'db.js', 'sync.js', 'outillage.js', 'prestations.js', 'conges.js', 'planning.js', 'equip.js', 'plans.js', 'personnes.js', 'ot.js', 'rondes.js', 'rapport.js', 'soustraitants.js', 'equipes.js', 'chart.umd.min.js', 'analyses.js', 'organigramme.js', 'grille.js', 'outil2.js', 'outil3.js', 'outil4.js', 'outil5.js', 'notif.js', 'outil6.js', 'photo.js', 'outil7.js', 'paramxl.js', 'sauvegarde.js', 'demandes.js', 'jszip.min.js', 'qrgen.js', 'jsqr.js'].map(f => f + '?v=' + V);
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all([...FILES, ...JS].map(f => c.add(f).catch(() => null)))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (u.origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); } return res; })
    .catch(() => caches.match(r).then(m => m || (r.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});

const VERSAO = 'supervisao-v5';
const SHELL = [
  './', 'index.html', 'manifest.json', 'css/style.css',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  'js/config.js', 'js/utils.js', 'js/db.js', 'js/auth.js', 'js/email.js',
  'js/tarefas.js', 'js/notas.js', 'js/agenda.js', 'js/hoje.js',
  'js/drive.js', 'js/links.js', 'js/edocs.js', 'js/legislacoes.js', 'js/modelos.js', 'js/biblioteca.js', 'js/pareceres.js', 'js/app.js'
];
const CDN = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Arquivos do próprio app: rede primeiro, cache como reserva
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(req).then(res => {
        const copia = res.clone();
        caches.open(VERSAO).then(c => c.put(req, copia));
        return res;
      }).catch(() => caches.match(req).then(r => r || caches.match('index.html')))
    );
    return;
  }

  // Bibliotecas e fontes: cache primeiro
  if (CDN.includes(url.hostname)) {
    e.respondWith(
      caches.match(req).then(r => r || fetch(req).then(res => {
        const copia = res.clone();
        caches.open(VERSAO).then(c => c.put(req, copia));
        return res;
      }))
    );
  }
  // Supabase e demais: não intercepta
});

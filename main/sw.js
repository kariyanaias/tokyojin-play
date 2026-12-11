// 電波がなくても遊べるようにする（Service Worker）
//   ネットにつながるときは毎回最新のファイルを取りにいき（直したものがすぐ反映される）、取れたものを手元にしまっておく。
//   つながらないとき（圏外・機内モードなど）は、しまっておいたものを使う。
//   https のサイトでだけ動く（家の中の確認用サーバー http://…:8100 では動かない）
const CACHE = "tokyojin-v1";
const CORE = [
  "./", "index.html", "game.js", "main.css", "norm.js", "manifest.webmanifest", "icon-180.png", "icon-512.png",
  "data/items.js", "data/config.js", "data/addr.js", "data/route.js", "data/fac.js", "se/correct.mp3", "se/wrong.mp3",
  "../style.css", "../explain.js", "../realmap.js",
  "../data/areas.js", "../data/stations.js", "../data/station_info.js",
  "../p1/p1.css", "../p1/data/roads.js", "../p1/roads_prep.js",
  "../p3/x.css", "../p3/data/base.js", "../p3/data/notes.js",
];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// つながりが悪いときに待ち続けないよう、少し待ってだめなら手元のものを使う
const withTimeout = (p, ms) => new Promise((ok, ng) => { const t = setTimeout(() => ng(new Error("timeout")), ms); p.then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); ng(e); }); });
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!same && !font) return; // 地図の写真・外部のページなどは、そのまま
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await withTimeout(fetch(req, same ? { cache: "no-cache" } : undefined), 6000);
      if (res && (res.ok || res.type === "opaque")) cache.put(same ? url.pathname : req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(same ? url.pathname : req) || await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});

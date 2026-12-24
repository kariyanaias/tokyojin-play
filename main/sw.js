// 電波がなくても遊べるようにする（Service Worker）
//   ネットにつながるときは毎回最新のファイルを取りにいき（直したものがすぐ反映される）、取れたものを手元にしまっておく。
//   つながらないとき（圏外・機内モードなど）は、しまっておいたものを使う。
//   https のサイトでだけ動く（家の中の確認用サーバー http://…:8100 では動かない）
const CACHE = "tokyojin-v1";
const CORE = [
  "./", "index.html", "game.js", "main.css", "norm.js", "manifest.webmanifest", "icon-180.png", "icon-512.png",
  "data/items.js", "data/config.js", "data/addr.js", "data/route.js", "data/line_order.js", "data/line_track.js", "data/fac.js", "data/near.js", "data/near/list.json", "se/correct.mp3", "se/wrong.mp3",
  "../style.css", "../explain.js", "../realmap.js",
  "../data/areas.js", "../data/stations.js", "../data/station_info.js",
  "../p1/p1.css", "../p1/data/roads.js", "../p1/roads_prep.js",
  "../p3/x.css", "../p3/data/base.js", "../p3/data/notes.js",
  // 下地の地図（MapLibre。2026-12-15）。英数字・記号の文字の形は、よく使う所だけ先にしまう（ほかは使ったときにしまう）
  "../map2/style.js", "../map2/vendor/maplibre-gl.js", "../map2/vendor/maplibre-gl.css", "../map2/vendor/pmtiles.js",
  ...["Regular", "Bold"].flatMap(w => ["0-255", "256-511", "8192-8447", "8448-8703", "9472-9727", "9728-9983", "12288-12543", "65024-65279", "65280-65535"].map(r => `../map2/fonts/Noto%20Sans%20${w}/${r}.pbf`)),
];
// 地図のデータ（../map2/tokyo.pmtiles・約53MB）：ゲームが開いたときに丸ごとしまう（game.js の saveMapData）。
//   MapLibre はファイルの一部ずつ（Range）求めるので、しまったものから切り出して返す
const MAPDATA = "tokyojin-map";
// まわりの詳しい地図の本体（data/near/<区画>.js）は、一覧（data/near/list.json）を見て全部しまう（電波がなくても寄って見られるように）
const nearAll = c => fetch("data/near/list.json", { cache: "no-cache" }).then(r => r.json()).then(l => c.addAll(l.map(k => "data/near/" + k + ".js"))).catch(() => {});
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE).catch(() => {}).then(() => nearAll(c))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  // 消すのは、このゲームの古い版のしまい場所だけ（地図のデータ・地図の試作（map2）のものは残す）
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && /^tokyojin-v/.test(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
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
  if (same && url.pathname.endsWith("/map2/tokyo.pmtiles")) { if (!url.searchParams.has("dl")) e.respondWith(mapData(req)); return; } // ?dl はしまうための取り寄せ（ネットからそのまま）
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

// 地図のデータの一部を、しまったものから返す（しまっていなければネットから）
let mapBlob = null, mapBlobAt = 0;
async function mapData(req) {
  let blob = mapBlob;
  if (!blob || Date.now() - mapBlobAt > 60000) { // 取り替えられたかもしれないので、ときどき確かめ直す
    const hit = await (await caches.open(MAPDATA)).match(new URL("../map2/tokyo.pmtiles", self.location.href).href);
    blob = mapBlob = hit ? await hit.blob() : null; mapBlobAt = Date.now();
  }
  if (!blob) return fetch(req);
  const n = blob.size, rg = req.headers.get("range"), m = rg && /bytes=(\d+)-(\d*)/.exec(rg);
  if (!m) return new Response(blob, { status: 200, headers: { "Content-Type": "application/octet-stream", "Content-Length": String(n) } });
  const a = +m[1], b = m[2] ? Math.min(+m[2], n - 1) : n - 1;
  return new Response(blob.slice(a, b + 1), { status: 206, headers: { "Content-Type": "application/octet-stream", "Content-Range": `bytes ${a}-${b}/${n}`, "Content-Length": String(b - a + 1) } });
}

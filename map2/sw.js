// 地図の試作の、電波がない所でも動くしくみ（2026-12-15）
//   ページ・スタイル・地図エンジンなどの小さいファイルは、開いたときに保存しておく（ネットにつながれば新しいものに取り替える）
//   地図のデータ（tokyo.pmtiles・数十MB）は「電波なし用に保存」を押したときに保存し、その一部（Range）を求められたら保存したものから切り出して返す
const CORE = "map2-core-v2", DATA = "map2-data-v2";   // 地図のデータを作り直したら DATA の番号を上げる（index.html も）。古いものは消す
const FILES = ["./", "index.html", "style.js?v=2", "vendor/maplibre-gl.js", "vendor/maplibre-gl.css", "vendor/pmtiles.js",
  // 英数字・記号の文字の形
  "fonts/Noto%20Sans%20Bold/0-255.pbf",
  "fonts/Noto%20Sans%20Bold/12288-12543.pbf",
  "fonts/Noto%20Sans%20Bold/256-511.pbf",
  "fonts/Noto%20Sans%20Bold/65024-65279.pbf",
  "fonts/Noto%20Sans%20Bold/65280-65535.pbf",
  "fonts/Noto%20Sans%20Bold/8192-8447.pbf",
  "fonts/Noto%20Sans%20Bold/8448-8703.pbf",
  "fonts/Noto%20Sans%20Bold/9472-9727.pbf",
  "fonts/Noto%20Sans%20Bold/9728-9983.pbf",
  "fonts/Noto%20Sans%20Regular/0-255.pbf",
  "fonts/Noto%20Sans%20Regular/12288-12543.pbf",
  "fonts/Noto%20Sans%20Regular/256-511.pbf",
  "fonts/Noto%20Sans%20Regular/65024-65279.pbf",
  "fonts/Noto%20Sans%20Regular/65280-65535.pbf",
  "fonts/Noto%20Sans%20Regular/8192-8447.pbf",
  "fonts/Noto%20Sans%20Regular/8448-8703.pbf",
  "fonts/Noto%20Sans%20Regular/9472-9727.pbf",
  "fonts/Noto%20Sans%20Regular/9728-9983.pbf"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CORE).then(c => c.addAll(FILES)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("map2-") && k !== CORE && k !== DATA).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  if (u.pathname.endsWith("/tokyo.pmtiles")) { e.respondWith(pm(e.request)); return; }
  // そのほか：ネットを先に、つながらなければ保存したもの
  e.respondWith(fetch(e.request).then(r => { if (r.ok && e.request.method === "GET") { const cp = r.clone(); caches.open(CORE).then(c => c.put(e.request, cp)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: false }).then(r => r || caches.match(e.request, { ignoreSearch: true }))));
});
async function pm(req) {
  const c = await caches.open(DATA), hit = await c.match(req.url);
  if (!hit) return fetch(req);
  // Blob の切り出しは、ファイル全体を読み込まずにその部分だけ読む
  const blob = await hit.blob(), n = blob.size, rg = req.headers.get("range");
  if (!rg) return new Response(blob, { status: 200, headers: { "Content-Type": "application/octet-stream", "Content-Length": String(n) } });
  const m = /bytes=(\d+)-(\d*)/.exec(rg), a = +m[1], b = m[2] ? Math.min(+m[2], n - 1) : n - 1;
  return new Response(blob.slice(a, b + 1), { status: 206, headers: { "Content-Type": "application/octet-stream", "Content-Range": `bytes ${a}-${b}/${n}`, "Content-Length": String(b - a + 1) } });
}

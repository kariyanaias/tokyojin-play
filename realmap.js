// 「実際の地図で確認」：答え合わせのあとに、置いた所と正解を本物の地図（MapLibre + OpenFreeMap）に重ねて見る。
// 地図は答えを置いたあとにだけ開く（出題中に開くと、道路名や駅名がそのまま見えてしまうため）。
// 地図を読み込めないとき（通信や公開ページの制限）は、Googleマップとストリートビューへのリンクだけでも使える。
//
// 使い方：RealMap.open({ title, guess: [lon, lat], truth: [lon, lat], guessLabel, truthLabel })
// 出典：© OpenFreeMap © OpenMapTiles Data from OpenStreetMap
(() => {
  "use strict";
  const ML_VER = "4.7.1";
  const ML_JS = `https://unpkg.com/maplibre-gl@${ML_VER}/dist/maplibre-gl.js`;
  const STYLE = "https://tiles.openfreemap.org/styles/liberty";
  // このファイルの場所から、手元に置いた maplibre-gl.css の場所を決める（P0 は直下、P1・交差点版は1つ下の階層から読む）
  const BASE = (document.currentScript && document.currentScript.src || "").replace(/[^/]*$/, "");

  let loading = null;
  function loadLib() {
    if (window.maplibregl) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise((res, rej) => {
      const css = document.createElement("link");
      css.rel = "stylesheet"; css.href = BASE + "vendor/maplibre-gl.css";
      document.head.appendChild(css);
      const s = document.createElement("script");
      s.src = ML_JS; s.onload = () => res(); s.onerror = () => { loading = null; rej(new Error("script")); };
      document.head.appendChild(s);
    });
    return loading;
  }

  const css = `
  #realmap { position: fixed; inset: 0; z-index: 50; display: flex; flex-direction: column; background: var(--paper, #f3eee2); overflow: hidden; }
  #realmap .maplibregl-ctrl-attrib { max-width: calc(100% - 20px); }
  #realmap .rm-head { display: flex; align-items: center; gap: 8px; padding: max(10px, env(safe-area-inset-top)) 12px 8px; }
  #realmap .rm-title { flex: 1; font-size: 16px; line-height: 1.35; }
  #realmap .rm-title small { display: block; font-size: 12px; color: var(--ink-soft, #5d574e); }
  #realmap .rm-map { flex: 1; position: relative; min-height: 0; overflow: hidden; background: #e9e4d6; }
  #realmap .rm-msg { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; font-size: 14px; color: var(--ink-soft, #5d574e); line-height: 1.7; }
  #realmap .rm-foot { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; padding: 10px 12px max(12px, env(safe-area-inset-bottom)); }
  #realmap .rm-foot a, #realmap .rm-close { font: inherit; font-size: 14px; color: var(--ink, #2a2724); text-decoration: none; background: var(--land, #fbf8f0); border: 1px solid rgba(60,45,20,.18); border-radius: 999px; padding: 8px 12px; cursor: pointer; white-space: nowrap; }
  #realmap .rm-close { background: var(--ink, #2a2724); color: var(--land, #fbf8f0); }
  .rm-pin { padding: 2px 7px; border-radius: 999px; font: 600 12px/1.5 var(--font, sans-serif); white-space: nowrap; box-shadow: 0 2px 6px rgba(0,0,0,.25); transform: translateY(-16px); }
  .rm-pin.guess { background: #2a2724; color: #fbf8f0; }
  .rm-pin.truth { background: #3f7d4a; color: #fff; }
  `;
  let styled = false;
  function addStyle() {
    if (styled) return; styled = true;
    const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s);
  }
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  let root = null, map = null;
  function close() {
    if (map) { try { map.remove(); } catch (e) { /* 消すときの失敗は無視する */ } map = null; }
    if (root) { root.remove(); root = null; }
    document.removeEventListener("keydown", onKey, true);
  }
  function onKey(e) {
    if (e.key === "Escape" || e.key === "Enter") { e.stopPropagation(); e.preventDefault(); close(); }
  }

  function open(o) {
    addStyle(); close();
    const truth = o.truth || o.guess;
    const [tl, ta] = [truth[1].toFixed(6), truth[0].toFixed(6)];
    root = document.createElement("div");
    root.id = "realmap";
    root.innerHTML = `
      <div class="rm-head"><div class="rm-title">${esc(o.title || "実際の地図")}<small>${esc(o.sub || "")}</small></div></div>
      <div class="rm-map"><div class="rm-msg">地図を読み込んでいます…</div></div>
      <div class="rm-foot">
        <a href="https://www.google.com/maps/search/?api=1&query=${tl},${ta}" target="_blank" rel="noopener">Googleマップ</a>
        <a href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${tl},${ta}" target="_blank" rel="noopener">ストリートビュー</a>
        <button class="rm-close" type="button">閉じる</button>
      </div>`;
    document.body.appendChild(root);
    root.querySelector(".rm-close").addEventListener("click", close);
    document.addEventListener("keydown", onKey, true);
    const box = root.querySelector(".rm-map"), msg = root.querySelector(".rm-msg");
    const myRoot = root;
    const fail = why => {
      if (root !== myRoot) return;
      msg.style.display = "flex";
      msg.innerHTML = `地図を読み込めませんでした（${esc(why)}）。<br>下のリンクから、正解の場所をGoogleマップで開けます。`;
    };
    const timer = setTimeout(() => fail("時間切れ"), 12000);

    loadLib().then(() => {
      if (root !== myRoot) return;
      const ml = window.maplibregl;
      map = new ml.Map({
        container: box, style: STYLE, center: truth, zoom: 15, attributionControl: { compact: true },
        localIdeographFontFamily: "'Hiragino Sans', 'Yu Gothic', 'Noto Sans JP', sans-serif",
      });
      map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      map.on("error", e => { if (!map || !map.loaded()) console.warn("realmap", e && e.error); });
      map.on("styledata", () => {
        // 地名を日本語で出す（元の表示は「ローマ字 + 日本語」）
        if (!map || map.__ja) return; map.__ja = true;
        for (const l of map.getStyle().layers) {
          if (l.type === "symbol" && l.layout && l.layout["text-field"])
            map.setLayoutProperty(l.id, "text-field", ["coalesce", ["get", "name:ja"], ["get", "name:nonlatin"], ["get", "name"]]);
        }
      });
      map.on("load", () => {
        clearTimeout(timer);
        msg.style.display = "none";
        if (o.guess && o.truth) {
          map.addSource("rm-off", { type: "geojson", data: { type: "Feature", geometry: { type: "LineString", coordinates: [o.guess, o.truth] } } });
          map.addLayer({ id: "rm-off", type: "line", source: "rm-off", paint: { "line-color": "#c2553f", "line-width": 3, "line-dasharray": [2, 1.5] } });
        }
        const pts = [];
        const addPin = (lnglat, cls, label) => {
          const dot = document.createElement("div");
          dot.style.cssText = `width:14px;height:14px;border-radius:50%;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);background:${cls === "truth" ? "#3f7d4a" : "#2a2724"}`;
          new ml.Marker({ element: dot }).setLngLat(lnglat).addTo(map);
          const tag = document.createElement("div"); tag.className = "rm-pin " + cls; tag.textContent = label;
          new ml.Marker({ element: tag, anchor: "bottom" }).setLngLat(lnglat).addTo(map);
          pts.push(lnglat);
        };
        if (o.truth) addPin(o.truth, "truth", o.truthLabel || "正解");
        if (o.guess) addPin(o.guess, "guess", o.guessLabel || "あなた");
        if (pts.length > 1) {
          const b = new ml.LngLatBounds(pts[0], pts[0]); pts.forEach(p => b.extend(p));
          map.fitBounds(b, { padding: 70, maxZoom: 17, duration: 0 });
        } else map.jumpTo({ center: pts[0], zoom: 16 });
      });
    }).catch(() => { clearTimeout(timer); fail("地図の部品を読み込めない"); });
  }

  window.RealMap = { open, close };
})();

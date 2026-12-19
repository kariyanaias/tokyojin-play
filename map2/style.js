// 試作の地図の見た目（MapLibre のスタイル）。2026-12-15
//   色はゲームの紙の色に合わせる。道は種類で太さと色を分け（OSM の標準の地図に近い分け方）、寄るほど太く・細かく。
//   建物・細い道などは、縮尺に合わせて少しずつ濃くする（急に現れないように）
//   データ：tokyo.pmtiles（tools/build_tiles.py）。出典 © OpenStreetMap contributors
// opt.game：ゲームの中で使う（駅の名前はゲームが自分で描くので出さない。道の名前は最初は出さず、ゲームが出し入れする）
window.MAP2_STYLE = ((base, opt = {}) => {
  const C = {
    land: "#fbf8f0", water: "#bcd8ea", waterLine: "#9fc3da", park: "#d6e8c4", green: "#c9e0b4", cemetery: "#dfe6d2",
    edu: "#f1e6cf", medical: "#f3dcd6", rail_area: "#ebe4d6", dev: "#f4efe4", plaza: "#f1ece1",
    bldg: "#e7dcc6", bldgLine: "#d2c3a4",
    mw: "#d98f85", mwCase: "#a9574c", tr: "#e8ccaa", trCase: "#c4a582", pr: "#eddbb2", prCase: "#c8b58a",
    se: "#f3e9ca", seCase: "#cbbf9c", te: "#ffffff", teCase: "#c7bca6", mi: "#ffffff", miCase: "#d5cbb7",
    sv: "#ffffff", svCase: "#ddd4c2", ft: "#c4b49a",
    rail: "#8a8174", subway: "rgba(160, 60, 60, 0.55)",
    text: "#3e382f", textSoft: "#6f6656", halo: "rgba(251, 248, 240, 0.92)",
  };
  const z = (...stops) => ["interpolate", ["exponential", 1.6], ["zoom"], ...stops];
  const lin = (...stops) => ["interpolate", ["linear"], ["zoom"], ...stops];
  const cls = v => ["==", ["get", "c"], v];
  const notTn = ["!=", ["get", "tn"], 1], isTn = ["==", ["get", "tn"], 1], isBr = ["==", ["get", "br"], 1];
  // 道の太さ（px）：種類ごとに、ズーム 10・13・16・19 での太さ
  const WS = {
    mw: [8, 1.2, 12, 3, 16, 14, 19, 48], tr: [8, 0.8, 12, 2.6, 16, 13, 19, 44], pr: [9, 0.6, 12, 2.2, 16, 12, 19, 40],
    se: [10, 0.5, 12, 1.8, 16, 10, 19, 34], te: [11, 0.4, 13, 1.6, 16, 8, 19, 28], mi: [12, 0.3, 14, 1.2, 16, 5, 19, 18],
    sv: [13, 0.2, 15, 1, 17, 3.5, 19, 10], ft: [14, 0.4, 17, 1.4, 19, 3],
  };
  const W = Object.fromEntries(Object.entries(WS).map(([k, v]) => [k, z(...v)]));
  // ふち：同じ段で、ズームに合わせて 0.6〜3px 足す
  const edge = zz => zz <= 12 ? 0.6 : zz >= 19 ? 3 : zz <= 16 ? 0.6 + (zz - 12) * 0.25 : 1.6 + (zz - 16) * (1.4 / 3);
  const ROADS = ["sv", "mi", "te", "se", "pr", "tr", "mw"]; // 下に描くものから
  const caseW = k => z(...WS[k].map((v, i) => i % 2 ? v + edge(WS[k][i - 1]) : v));
  const minZ = { mw: 7, tr: 8, pr: 9, se: 10, te: 11, mi: 12, sv: 13 };
  const fadeIn = (a, b, to = 1) => lin(a, 0, b, to); // ズーム a から b にかけて 0 → to
  const roadLayers = (sfx, filt, op) => [
    ...ROADS.map(k => ({ id: `road-case-${k}${sfx}`, type: "line", source: "t", "source-layer": "road", minzoom: minZ[k],
      filter: ["all", cls(k), filt], layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": C[k + "Case"], "line-width": caseW(k), "line-opacity": k === "sv" ? fadeIn(13, 14.5, op) : k === "mi" ? fadeIn(12, 13.2, op) : op } })),
    ...ROADS.map(k => ({ id: `road-${k}${sfx}`, type: "line", source: "t", "source-layer": "road", minzoom: minZ[k],
      filter: ["all", cls(k), filt], layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": C[k], "line-width": W[k], "line-opacity": k === "sv" ? fadeIn(13, 14.5, op) : k === "mi" ? fadeIn(12, 13.2, op) : op } })),
  ];
  const st = {
    version: 8,
    glyphs: base + "fonts/{fontstack}/{range}.pbf",
    sources: { t: { type: "vector", url: "pmtiles://" + base + "tokyo.pmtiles", attribution: "© OpenStreetMap contributors" } },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": C.land } },
      { id: "landuse", type: "fill", source: "t", "source-layer": "landuse",
        paint: { "fill-color": ["match", ["get", "c"], "park", C.park, "cemetery", C.cemetery, "edu", C.edu, "medical", C.medical,
          "rail", C.rail_area, "plaza", C.plaza, "farm", C.green, C.dev], "fill-opacity": fadeIn(10, 12) } },
      { id: "green", type: "fill", source: "t", "source-layer": "green", paint: { "fill-color": C.green, "fill-opacity": fadeIn(10, 12, 0.9) } },
      { id: "water", type: "fill", source: "t", "source-layer": "water", paint: { "fill-color": C.water } },
      { id: "waterway", type: "line", source: "t", "source-layer": "waterway", minzoom: 12,
        paint: { "line-color": C.water, "line-width": z(12, 1, 16, 4, 19, 10), "line-opacity": fadeIn(12, 13) } },
      // 地下を走るもの（地下鉄・トンネルの道）は、地面の下に薄く
      { id: "subway", type: "line", source: "t", "source-layer": "rail", minzoom: 11, filter: ["any", cls("subway"), isTn],
        paint: { "line-color": C.subway, "line-width": z(11, 0.8, 16, 2.5, 19, 5), "line-dasharray": [3, 2], "line-opacity": fadeIn(11, 12.5) } },
      ...roadLayers("-tn", isTn, 0.35),
      { id: "building", type: "fill", source: "t", "source-layer": "building", minzoom: 14,
        paint: { "fill-color": C.bldg, "fill-outline-color": C.bldgLine, "fill-opacity": fadeIn(14, 15.5) } },
      { id: "footway", type: "line", source: "t", "source-layer": "road", minzoom: 14, filter: ["all", cls("ft"), notTn],
        paint: { "line-color": C.ft, "line-width": W.ft, "line-dasharray": [2, 1.5], "line-opacity": fadeIn(14.5, 16, 0.8) } },
      ...roadLayers("", ["all", notTn, ["!=", ["get", "br"], 1]], 1),
      // 地上の線路（JR・私鉄）
      { id: "rail-case", type: "line", source: "t", "source-layer": "rail", filter: ["all", ["!=", ["get", "c"], "subway"], notTn],
        paint: { "line-color": C.rail, "line-width": z(9, 1, 14, 2.6, 19, 7) } },
      { id: "rail-dash", type: "line", source: "t", "source-layer": "rail", minzoom: 13, filter: ["all", ["!=", ["get", "c"], "subway"], notTn],
        paint: { "line-color": C.land, "line-width": z(13, 0.8, 19, 4), "line-dasharray": [4, 4], "line-opacity": fadeIn(13, 14) } },
      // 橋の道（高架の首都高など）は最後に、ふちを付けて上に
      ...roadLayers("-br", isBr, 1),
      // 名前
      { id: "road-name", type: "symbol", source: "t", "source-layer": "road", minzoom: 13,
        filter: ["all", ["has", "n"], ["match", ["get", "c"], ["mw", "tr", "pr", "se", "te"], true, ["mi"], ["==", 1, 1], false]],
        layout: { "symbol-placement": "line", "text-field": ["get", "n"], "text-font": ["Noto Sans Regular"],
          "text-size": z(13, 10, 17, 13), "symbol-spacing": 280, "text-max-angle": 30, "text-padding": 6 },
        paint: { "text-color": C.textSoft, "text-halo-color": C.halo, "text-halo-width": 1.6, "text-opacity": fadeIn(13, 13.8) } },
      // 公園・学校・池などの名前（広いものほど早く出す）
      { id: "area-name", type: "symbol", source: "t", "source-layer": "label", minzoom: 12,
        layout: { "text-field": ["get", "n"], "text-font": ["Noto Sans Regular"], "text-size": z(12, 10, 17, 12.5),
          "text-max-width": 7, "text-padding": 4, "symbol-sort-key": ["-", 0, ["get", "a"]] },
        paint: { "text-color": ["match", ["get", "c"], "park", "#4f7a3a", "cemetery", "#5f7350", "water", "#3f7aa3", "medical", "#a0584a", "#7d6a4a"],
          "text-halo-color": C.halo, "text-halo-width": 1.4, "text-opacity": fadeIn(12, 13) } },
      { id: "place-quarter", type: "symbol", source: "t", "source-layer": "place", minzoom: 12, filter: ["match", ["get", "c"], ["suburb", "quarter", "locality", "island"], true, false],
        layout: { "text-field": ["get", "n"], "text-font": ["Noto Sans Regular"], "text-size": z(12, 11, 16, 15), "text-letter-spacing": 0.15, "text-padding": 8 },
        paint: { "text-color": "#8a8296", "text-halo-color": C.halo, "text-halo-width": 1.5, "text-opacity": fadeIn(12, 12.8) } },
      { id: "place-nbhd", type: "symbol", source: "t", "source-layer": "place", minzoom: 14, filter: cls("neighbourhood"),
        layout: { "text-field": ["get", "n"], "text-font": ["Noto Sans Regular"], "text-size": z(14, 10, 17, 13), "text-padding": 6 },
        paint: { "text-color": "#958da0", "text-halo-color": C.halo, "text-halo-width": 1.4, "text-opacity": fadeIn(14, 14.8) } },
      // 駅：引いた縮尺では同じ名前の駅を1つに（g=1）、ズーム 16 から会社・路線ごとの点（g=0）
      { id: "station", type: "symbol", source: "t", "source-layer": "place", minzoom: 11, maxzoom: 16, filter: ["all", cls("station"), ["==", ["get", "g"], 1]],
        layout: { "text-field": ["get", "n"], "text-font": ["Noto Sans Bold"], "text-size": z(11, 10, 16, 14), "text-anchor": "top", "text-offset": [0, 0.4],
          "icon-image": "dot", "icon-size": z(11, 0.5, 16, 0.9), "text-optional": true, "text-padding": 4,
          "symbol-sort-key": ["match", ["get", "s"], "rail", 0, 1] },
        paint: { "text-color": C.text, "text-halo-color": C.halo, "text-halo-width": 1.6, "icon-opacity": fadeIn(11, 12), "text-opacity": fadeIn(11, 12) } },
      { id: "station-each", type: "symbol", source: "t", "source-layer": "place", minzoom: 16, filter: ["all", cls("station"), ["==", ["get", "g"], 0]],
        layout: { "text-field": ["get", "n"], "text-font": ["Noto Sans Bold"], "text-size": z(11, 10, 16, 14), "text-anchor": "top", "text-offset": [0, 0.4],
          "icon-image": "dot", "icon-size": z(11, 0.5, 16, 0.9), "text-optional": true, "text-padding": 4,
          "symbol-sort-key": ["match", ["get", "s"], "rail", 0, 1] },
        paint: { "text-color": C.text, "text-halo-color": C.halo, "text-halo-width": 1.6, "icon-opacity": 1, "text-opacity": 1 } },
    ],
  };
  if (opt.game) for (const l of st.layers) if (/^station|^road-name$/.test(l.id)) l.layout = { ...l.layout, visibility: "none" };
  return st;
});

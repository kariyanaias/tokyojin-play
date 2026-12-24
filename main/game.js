// 東京人への道（統合版）
// 駅・交差点・通りを1枚の地図で覚える。地点ごとに「段階」を持ち、段階が出題の形を決める（プレイヤーは形を選ばない）。
//
//   段階0 提示     … 地図に名前と位置を見せる（初めて出会ったとき。4択で外したときも、もう一度）
//   段階1 認識     … 4択（提示のあと、ほかの問題を数問挟んでから）。2回正解で段階3へ。外したら段階0へ
//   段階2 位置     … 置く（段階1以降と並行。駅と交差点だけ）。1回目は画面の中央に初期ピンがあり、ドラッグかタップで動かす
//   段階3 産出     … 名前を入力（「ヒント」ボタンで頭文字と文字数、入力の途中で候補。使うと「ヒントあり」）
//                    ヒントなしで正解し、置く問題を1回以上やっていたら段階4（＝覚えた）
//   段階4 産出     … 入力だけ。3回続けて正解で段階5。外したら段階3へ
//   段階5          … 入力だけ（テストに出す段階）。外したら段階4へ
//   テスト         … メニューから。範囲と問題数を選び、制限時間つきで入力。外した地点は復習に回し、段階を戻す
//
// 「覚えた」は段階4以上（入力で1回以上正解したか、「もう知ってた」を押した地点）。
// 置く問題の精度（ずれ・ぼやけ・自己ベスト）は「覚えた」とは別に記録し、判定には使わない。
(() => {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const { P, fmt, ease, dirOf, Grid, STATIONS, MAJOR, ROADS, RBY } = window.P1_PREP;
  const unP = P.inv;
  const C = window.TOKYO_CONFIG;
  const TN = window.TNorm;
  // phone.html（パソコンでスマホの大きさを確かめる）から開いたときは、本番と別の記録を使う（2026-12-11 開発者の希望）
  const PHONE_TEST = new URLSearchParams(location.search).has("phone");
  const STORE_KEY = PHONE_TEST ? "tokyojin.phonetest.v1" : "tokyojin.main.v1";
  const KIND = {
    station: { label: "駅", this: "この駅", color: "#2a2724" },
    x: { label: "交差点", this: "この交差点", color: "#b88a2a" },
    road: { label: "通り", this: "この通り", color: "#c0392b" },
    exit: { label: "出口", this: "この出口", color: "#5b6f8a" },
    facility: { label: "施設", this: "この施設", color: "#7a5a8c" },
    ic: { label: "IC・JCT", this: "このIC・JCT", color: "#2f7d5b" },
  };
  const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- 地図の背景（交差点版と同じ） ----------
  const svg = $("map");
  const G = {};
  for (const id of ["outline", "land", "base", "wards", "hl", "roads", "fb", "marks", "labels"]) G[id] = $("g-" + id);
  const bounds = { x0: 1e12, y0: 1e12, x1: -1e12, y1: -1e12 };
  const WARDS = [], WARD_D = {};
  for (const a of window.TOKYO_AREAS) {
    let d = "";
    for (const ring of a.rings) {
      ring.forEach(([lon, lat], i) => {
        const [x, y] = P(lon, lat);
        bounds.x0 = Math.min(bounds.x0, x); bounds.x1 = Math.max(bounds.x1, x);
        bounds.y0 = Math.min(bounds.y0, y); bounds.y1 = Math.max(bounds.y1, y);
        d += (i ? "L" : "M") + x.toFixed(0) + " " + y.toFixed(0);
      });
      d += "Z";
    }
    WARD_D[a.name] = d;
    for (const [g, cls] of [[G.outline, "outline"], [G.land, "land"], [G.wards, "ward"]]) {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", d); p.setAttribute("class", cls); g.appendChild(p);
    }
    const ring = a.rings.reduce((p, r) => r.length > p.length ? r : p, a.rings[0]);
    let sx = 0, sy = 0;
    for (const [lon, lat] of ring) { const [x, y] = P(lon, lat); sx += x; sy += y; }
    WARDS.push({ name: a.name, x: sx / ring.length, y: sy / ring.length });
  }
  // 23区の外を薄く覆う（下地の地図 MapLibre があるとき。2026-12-15）：大きな四角から 23区の形をくり抜いたもの
  {
    const p = document.createElementNS(NS, "path"), b = 1e6;
    p.setAttribute("d", `M${bounds.x0 - b} ${bounds.y0 - b}H${bounds.x1 + b}V${bounds.y1 + b}H${bounds.x0 - b}Z` + Object.values(WARD_D).join(""));
    p.setAttribute("class", "outside"); G.outline.appendChild(p);
  }
  // 制覇した区の塗り（覚えた地点のまわりを、区の形で切り抜いて塗る）
  G.paint = document.createElementNS(NS, "g"); G.paint.id = "g-paint"; G.land.after(G.paint);
  const defs = document.createElementNS(NS, "defs"); svg.insertBefore(defs, svg.firstChild);
  const CLIP = {};
  Object.keys(WARD_D).forEach((w, i) => {
    const cp = document.createElementNS(NS, "clipPath"); cp.id = "clip-w" + i;
    const pa = document.createElementNS(NS, "path"); pa.setAttribute("d", WARD_D[w]); cp.appendChild(pa); defs.appendChild(cp);
    CLIP[w] = "url(#clip-w" + i + ")";
  });
  const BASE = window.X_BASE;
  const BASE_LINES = {};
  for (const [k, list] of Object.entries(BASE.layers)) {
    BASE_LINES[k] = list.map(a => {
      const pts = [[a[1], a[2]]];
      for (let i = 3; i < a.length; i += 2) { const p = pts[pts.length - 1]; pts.push([p[0] + a[i], p[1] + a[i + 1]]); }
      return { n: a[0], pts };
    });
    // マス目（一辺 BASE_CELL）ごとに1本の path にまとめる。描画側が画面外のマスを丸ごと飛ばせる
    const BASE_CELL = 3000, cells = new Map();
    for (const l of BASE_LINES[k]) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const q of l.pts) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
      const key = Math.floor((x0 + x1) / 2 / BASE_CELL) + "," + Math.floor((y0 + y1) / 2 / BASE_CELL);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push("M" + l.pts.map(q => q[0] + " " + q[1]).join("L"));
    }
    for (const parts of cells.values()) {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", parts.join(""));
      p.setAttribute("class", "base-" + k);
      G.base.appendChild(p);
    }
  }
  // 答え合わせのあとに出す通り名（交差点版と同じ）
  const nameGrid = new Grid(300), minorGrid = new Grid(300);
  const CROSS_NAMES = new Set(window.TOKYO_ITEMS.flatMap(it => it.cross || []));
  const plainName = n => n.startsWith("首都高") || CROSS_NAMES.has(n) || !/(都道|県道|区道|号線|線$|^国道\d|地下道|\d+-\d+)/.test(n);
  for (const k of ["major", "motorway"]) for (const l of BASE_LINES[k] || []) {
    if (l.n < 0 || !plainName(BASE.names[l.n])) continue;
    for (let i = 0; i < l.pts.length; i++) nameGrid.add(l.pts[i][0], l.pts[i][1], { n: l.n, l, i });
  }
  for (const l of BASE_LINES.minor || []) {
    const n = BASE.names[l.n];
    if (l.n < 0 || !plainName(n) || /(橋|踏切|トンネル|ガード)$/.test(n) || !/[^\x00-\x7f]/.test(n)) continue;
    for (let i = 0; i < l.pts.length; i++) minorGrid.add(l.pts[i][0], l.pts[i][1], { n: l.n, l, i });
  }
  const ROAD_NAME_M = 14, MINOR_NAME_M = 8, MINOR_FULL_M = 4.5;

  // ---------- 駅のまわりの詳しい地図（2026-12-14） ----------
  //   寄ったときだけ描く：駅の範囲・ホーム（地下は赤の斜線）・地下通路・道（本当の幅）・建物・線路。名前は描かない（形だけ）。
  //   データ（data/near.js）は大きいので、はじめて寄ったときに読み込む。マス（1km）ごとに、見えた所から描き足す
  //   段階（#map の data-d）：3＝100m の縮尺くらいまで寄った（すべて）、2＝200m くらい（駅・ホーム・地下通路・道）、1＝描かない
  const NEAR_W = { r_big: 18, r_mid: 13, r_small: 9, r_lane: 5.5, r_service: 3.5, r_foot: 2.2, pass_u: 3.5, rail: 2.4, subway: 1.8, plat_u: 2.5, plat: 2.5, r_link: 8, river: 6 };
  const NEAR_ROADS = ["r_foot", "r_service", "r_lane", "r_small", "r_mid", "r_big", "r_link"]; // 細い道から順に重ねる（首都高などのランプはいちばん上）
  let NEAR = null, nearLoading = false;
  // 建物まで描く縮尺（1px あたりの m）。2026-12-14：1.3 → 1.8（IC・JCT の出題の縮尺 1.5 でも建物が出るように）
  const NEAR_D3 = 1.8;
  // 2026-12-15：急に現れないよう、縮尺に合わせて少しずつ濃くする（開発者の希望）。
  //   まわりの地図（道・水・緑・駅）は 3.2 から出はじめて 2.4 で濃さいっぱい。建物・歩道などは 2.2 から出はじめて 1.6 でいっぱい。
  //   濃さは #map の --nearA・--bldgA（指で拡大している途中も毎コマ変える）
  const NEAR_IN = [3.2, 2.4], BLDG_IN = [2.2, 1.6];
  // 下地の地図（MapLibre）があるときも、ここで描くもの（2026-12-15）
  const NEAR_KEEP = new Set(["station", "station_u", "band", "band_u", "plat", "plat_u", "pass_u"]);
  const ramp = (m, [a, b]) => Math.max(0, Math.min(1, (a - m) / (a - b)));
  let fadeKey = "";
  function updFade(m) {
    const lv = m < BLDG_IN[0] ? "3" : m < NEAR_IN[0] ? "2" : "1";
    if (svg.dataset.d !== lv) svg.dataset.d = lv;
    const na = ramp(m, NEAR_IN).toFixed(2), ba = ramp(m, BLDG_IN).toFixed(2), key = na + "|" + ba;
    if (key === fadeKey) return;
    fadeKey = key; svg.style.setProperty("--nearA", na); svg.style.setProperty("--bldgA", ba);
  }
  // IC・JCT の名前から種類を除いたもの（代々木出入口 → 代々木）。出題中は、これを含む町名・建物名なども伏せる（答えが分かるため）
  // 2026-12-19（再試遊）：交差点・駅の名前の「入口」「前」などを除いた部分。名前が短いと、4文字ずつの照合（nameOverlap）では
  //   「五小入口」の横の「武蔵野市立第五小学校」を伏せられなかった。除いた部分（2文字以上）も伏せる名前に入れる
  const nameStem = it => {
    if (it.kind === "ic") return icStem(it);
    if (it.kind !== "x" && it.kind !== "station") return null;
    const s = it.name.replace(/(駅前|駅入口|駅北口|駅南口|駅東口|駅西口|入口|前|下|上|口|北|南|東|西)$/, "");
    return s.length >= 2 && s !== it.name ? s : null;
  };
  // 略称の照合（2026-12-19 再試遊）：「東京農大前」の横の「東京農業大学」、「多摩美大前」の横の「多摩美術大学」のように、
  //   交差点・駅・IC の名前が近くの施設の名前を縮めたものだと、その施設の名前が答えになる。
  //   名前から「前」「入口」などを除いた部分（略称）が、施設の名前の中に順に並んでいて（頭の2文字は続けて）、
  //   略称が学校・病院などで終わるか4文字以上のとき、その施設の名前を伏せる。5文字以上なら1文字ちがってもよい
  //   （「杉並工業高校南」の横の「東京都立杉並工科高等学校」）
  const ABBR_END = /(大|小|中|高|高校|工高|商|病院|学園|大学|学校|医大)$/;
  const abbrCores = it => {
    if (!it || (it.kind !== "x" && it.kind !== "station" && it.kind !== "ic")) return [];
    const s = normN(it.name).replace(/交差点$/, "").replace(/(駅前|駅入口|出入口|入口|出口|前|下|上|口|北|南|東|西|ic|jct)$/, "");
    return s.length >= 2 && (ABBR_END.test(s) || s.length >= 4) ? [s] : [];
  };
  function abbrMatch(core, nn) {
    if (!nn || nn === core) return false;
    if (nn.includes(core)) return true;
    if (!nn.includes(core.slice(0, 2))) return false;
    // 略称の文字を順に探す（見つからない文字は飛ばして数える）
    const rest = nn.slice(nn.indexOf(core.slice(0, 2)));
    let pos = 0, miss = 0;
    for (const ch of core) { const j = rest.indexOf(ch, pos); if (j < 0) miss++; else pos = j + 1; }
    return miss <= (core.length >= 5 ? 1 : 0);
  }
  const icStem = it => { if (it.kind !== "ic") return null; const s = it.name.replace(/(出入口|入口|出口|IC|JCT)$/, ""); return s.length >= 2 && s !== it.name ? s : null; };
  const nearDone = new Set(), NG = {};
  G.near = document.createElementNS(NS, "g"); G.near.id = "g-near"; G.base.before(G.near);
  for (const k of ["park", "water", "bldg", "foot_a", "station", "plat", "plat_u", "pass_u", "cas", "road", "ug", "rail", "subway", "circ"]) {
    NG[k] = document.createElementNS(NS, "g"); NG[k].setAttribute("class", "n-" + k); G.near.appendChild(NG[k]);
  }
  {
    // 地下の駅・通路の斜線（Google マップの駅の中の赤い斜線に近い見た目）
    const pt = document.createElementNS(NS, "pattern");
    //   2026-12-14：線を細く薄く、点線に（濃すぎて駅名が埋もれていた）。地下は点線の斜線、地上の駅は塗り（CSS）で描き分ける
    Object.entries({ id: "hatch-ug", patternUnits: "userSpaceOnUse", width: 3, height: 3, patternTransform: "rotate(45)" }).forEach(([k, v]) => pt.setAttribute(k, v));
    pt.innerHTML = `<rect width="3" height="3" fill="rgba(222,96,96,0.10)"/><rect width="0.6" height="1.8" fill="rgba(200,60,60,0.5)"/>`;
    defs.appendChild(pt);
  }
  function loadNear() {
    if (NEAR || nearLoading) return;
    if (window.TOKYO_NEAR) { NEAR = window.TOKYO_NEAR; requestRender(); return; }
    nearLoading = true;
    const sc = document.createElement("script"), v = (document.querySelector('script[src*="game.js"]').getAttribute("src").match(/\?v=[^"&]*/) || [""])[0];
    sc.src = "data/near.js" + v;
    sc.onload = () => { nearLoading = false; if (window.TOKYO_NEAR) { NEAR = window.TOKYO_NEAR; requestRender(); } };
    sc.onerror = () => { nearLoading = false; };
    document.head.appendChild(sc);
  }
  // 本体は 4km 四方ごとのファイル（data/near/<区画>.js）。見る所の区画だけ読み、読めたら目次の tiles・names に足す（2026-12-14）
  const nearChunkOf = key => { const [i, j] = key.split(",").map(Number), c = NEAR.chunk || 4; return Math.floor(i / c) + "_" + Math.floor(j / c); };
  const nearChunkSt = new Map(); // 区画 → "loading" | "ok"
  function nearReady(key) {
    if (!NEAR.chunks) return true; // 古い形（1つのファイル）
    const ck = nearChunkOf(key);
    if (!NEAR.chunks.includes(ck)) return true; // データのない区画
    if (nearChunkSt.get(ck) === "ok") return true;
    if (!nearChunkSt.has(ck)) {
      nearChunkSt.set(ck, "loading");
      NEAR.tiles = NEAR.tiles || {}; NEAR.names = NEAR.names || {};
      const sc = document.createElement("script"), v = (document.querySelector('script[src*="game.js"]').getAttribute("src").match(/\?v=[^"&]*/) || [""])[0];
      sc.src = "data/near/" + ck + ".js" + v;
      sc.onload = () => {
        const d = (window.TOKYO_NEAR_C || {})[ck];
        if (d) { Object.assign(NEAR.tiles, d.tiles); Object.assign(NEAR.names, d.names); delete window.TOKYO_NEAR_C[ck]; }
        nearChunkSt.set(ck, "ok"); ansPolyCache.clear(); requestRender();
      };
      sc.onerror = () => { nearChunkSt.delete(ck); };
      document.head.appendChild(sc);
    }
    return false;
  }
  function nearPath(g, d, attrs) {
    const p = document.createElementNS(NS, "path"); p.setAttribute("d", d);
    for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
    g.appendChild(p);
  }
  function drawNearTile(key) {
    if (!nearReady(key)) return;
    nearDone.add(key);
    const list = (NEAR.tiles || {})[key]; if (!list) return;
    const by = {};
    for (const f of list) {
      const cls = NEAR.cls[f[0] >> 1], area = f[0] & 1;
      if (ml && !NEAR_KEEP.has(cls)) continue; // 道・建物・水などは下地の地図（MapLibre）が描く。駅の範囲・ホーム・地下通路だけ
      let x = f[1], y = f[2], d = "M" + x + " " + y;
      for (let i = 3; i < f.length; i += 2) { x += f[i]; y += f[i + 1]; d += "L" + x + " " + y; }
      const k = cls + (area ? "|a" : "");
      by[k] = (by[k] || "") + d + (area ? "Z" : "");
    }
    for (const [k, d] of Object.entries(by)) {
      const [cls, a] = k.split("|");
      if (a) { // 面
        // 地下の駅の範囲・帯は道の上に重ねる（地下鉄はたいてい道の下なので、道の下に描くと隠れてしまう）
        const g = cls === "water" ? NG.water : cls === "park" ? NG.park : cls === "bldg" ? NG.bldg : cls === "station" || cls === "band" ? NG.station : cls === "station_u" || cls === "band_u" ? NG.ug : cls === "plat" ? NG.plat : cls === "plat_u" || cls === "pass_u" ? NG.plat_u : NG.foot_a;
        nearPath(g, d, { class: "na-" + cls });
      } else if (NEAR_ROADS.includes(cls)) {
        nearPath(NG.cas, d, { class: "nc-" + cls, "stroke-width": NEAR_W[cls] + 1.2 });
        nearPath(NG.road, d, { class: "nr-" + cls, "stroke-width": NEAR_W[cls] });
      } else {
        const g = cls === "river" ? NG.water : cls === "pass_u" ? NG.pass_u : cls === "subway" ? NG.subway : cls === "plat_u" || cls === "plat" ? NG.plat_u : NG.rail;
        nearPath(g, d, { class: "nl-" + cls, "stroke-width": NEAR_W[cls] || 2 });
      }
    }
    // 駅の範囲もホームも、路線の線路も見つからない駅だけ、円で代わりに描く（2026-12-14 の時点では0駅。帯は build_near.py で作る）
    const [ti, tj] = key.split(",").map(Number);
    for (const [cx, cy] of NEAR.circ) if (Math.floor(cx / NEAR.cell) === ti && Math.floor(cy / NEAR.cell) === tj) {
      const c = document.createElementNS(NS, "circle");
      Object.entries({ cx, cy, r: 50, class: "na-circ" }).forEach(([k, v]) => c.setAttribute(k, v));
      NG.circ.appendChild(c);
    }
  }
  // ---------- 駅・施設のまわりの名前（2026-12-14） ----------
  //   名前のある建物・敷地・店、入口・駐車場の入口・タクシー乗り場。出題中も出す（まわりの名前が手がかり）。
  //   伏せるのは答え（と4択の選択肢）の名前だけ：名前が重なるもの（英語名・別名を含む）と、答えの建物の中にあるもの
  const nearNameTiles = new Map();
  const normN = s => String(s || "").toLowerCase().normalize("NFKC").replace(/[\s・･\-‐－ー_.,'’()（）「」]/g, "");
  function nearNamesOf(key) {
    if (!nearReady(key)) return [];
    if (!nearNameTiles.has(key)) nearNameTiles.set(key, ((NEAR.names || {})[key] || []).map(([x, y, n, k, a], i) => ({ x, y, n, k, a, nn: normN(n), id: key + ":" + i, junk: junkName(n, k) })));
    return nearNameTiles.get(key);
  }
  // 出さない名前（2026-12-19 スマホの試遊：ローマ字の「Keio Department Store Shinjuku」、「17号館」などが邪魔だった）
  //   ・番号だけの建物（17号館・3号棟・C館）
  //   ・ローマ字だけの名前：店など（建物・敷地でないもの）と、3語以上の建物（英語の書き方）。2語までの建物（GINZA SIX、Hilton Tokyo）は残す
  function junkName(n, k) {
    if (!n || k === 5) return false;
    const t = String(n).trim();
    // 2026-12-19（再試遊）：「120-5 号館」のように、ハイフンや空白の入った番号も
    if (/^第?[0-9０-９A-Za-zＡ-Ｚ][0-9０-９A-Za-zＡ-Ｚ\-‐－―ー\s　]{0,8}号?(館|棟)$/.test(t)) return true;
    if (/^[\x20-\x7e]+$/.test(t) && /[A-Za-z]/.test(t)) return k !== 0 || t.split(/\s+/).length >= 3;
    return false;
  }
  // 名前が重なるか：答えの書き方（日本語名・英語名・別名）のどれかから、長さ min(4, 全体)（ローマ字は10）の切れ端が、ラベルに入っていたら重なる
  function nameOverlap(nn, names) {
    for (const raw of names) {
      const a = normN(raw); if (!a) continue;
      const k = /^[\x00-\x7f]+$/.test(a) ? Math.min(10, a.length) : Math.min(4, a.length);
      for (let i = 0; i + k <= a.length; i++) if (nn.includes(a.slice(i, i + k))) return true;
    }
    return false;
  }
  // 地点を含む建物（いちばん小さいもの）。施設の答えの建物の色付けと、その中の名前を伏せるのに使う
  const ansPolyCache = new Map();
  function polyContains(pts, x, y) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  // 2026-12-19：下地の地図（MapLibre）があるときは、その建物の層（Overture の建物＝建物ひとつ分の外形）から探す。
  //   まわりの名前のデータ（NEAR）の建物は駅の近くのものだけで、建物の一部（高さの違う部分など）しかないことがあった
  //   （ハイアットリージェンシー東京：塗られたのが建物の小さな切れ端だった）。タイルを読み終えていなければ、読み終えたら（idle）描き直す
  let mlBldgWait = false;
  function mlBldgAt(it) {
    let fs; try { fs = ml.querySourceFeatures("t", { sourceLayer: "building" }); } catch (e) { fs = []; }
    const [lon, lat] = unP(it.xy);
    let best = null, bestA = Infinity;
    for (const f of fs) {
      const g = f.geometry, polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
      for (const pc of polys) {
        const ring = pc[0];
        if (!ring || ring.length < 4 || !polyContains(ring, lon, lat)) continue;
        let a = 0; for (let k = 0, l = ring.length - 1; k < ring.length; l = k++) a += ring[l][0] * ring[k][1] - ring[k][0] * ring[l][1];
        a = Math.abs(a); if (a < bestA) { bestA = a; best = ring; }
      }
    }
    return best && best.map(([x, y]) => P(x, y));
  }
  function bldgAt(it) {
    if (ansPolyCache.has(it.id)) return ansPolyCache.get(it.id);
    if (ml) { const b = mlBldgAt(it); if (b) ansPolyCache.set(it.id, b); else mlBldgWait = true; return b; }
    if (!NEAR) return null;
    const [x, y] = it.xy, c = NEAR.cell, bi = NEAR.cls.indexOf("bldg") * 2 + 1;
    let best = null, bestA = Infinity;
    for (let i = Math.floor(x / c) - 1; i <= Math.floor(x / c) + 1; i++) for (let j = Math.floor(y / c) - 1; j <= Math.floor(y / c) + 1; j++) {
      if (!nearReady(i + "," + j)) return null; // まだ読んでいない（覚えない）
      for (const f of (NEAR.tiles || {})[i + "," + j] || []) {
        if (f[0] !== bi) continue;
        const pts = [[f[1], f[2]]];
        for (let k = 3; k < f.length; k += 2) { const p = pts[pts.length - 1]; pts.push([p[0] + f[k], p[1] + f[k + 1]]); }
        if (!polyContains(pts, x, y)) continue;
        let a = 0; for (let k = 0, l = pts.length - 1; k < pts.length; l = k++) a += pts[l][0] * pts[k][1] - pts[k][0] * pts[l][1];
        a = Math.abs(a / 2); if (a < bestA) { bestA = a; best = pts; }
      }
    }
    ansPolyCache.set(it.id, best);
    return best;
  }
  function drawNearNames(m, hideFor) {
    if (!NEAR || m >= 2.6) return;
    // 作るのは、今の縮尺で出るものだけ・画面のまわり 300px の中だけ（描き直すまでに動かせる幅より広く）（2026-12-14：寄ると数千できて重かった）
    let vw = (W + 600) * m, vh = (H + 600) * m; const c = NEAR.cell;
    if (view.rot) vw = vh = Math.hypot(vw, vh); // 回しているときは、回した画面を含む正方形
    const x0 = view.cx - vw / 2, x1 = view.cx + vw / 2, y0 = view.cy - vh / 2, y1 = view.cy + vh / 2;
    // 伏せる名前：答え（と選択肢）の書き方すべて
    const targets = hideFor.map(it => ({ it, names: [it.name, it.baseName, nameStem(it), ...(it.aliases || []), ...((NEAR.alias || {})[it.name] || []), ...((NEAR.alias || {})[it.baseName] || [])].filter(Boolean), poly: it.kind === "facility" ? bldgAt(it) : null }));
    const cores = hideFor.flatMap(abbrCores);
    const hidden = o => targets.some(t => nameOverlap(o.nn, t.names) || (t.poly && polyContains(t.poly, o.x, o.y))) || cores.some(c => abbrMatch(c, o.nn));
    for (let i = Math.floor((view.cx - vw / 2) / c); i <= Math.floor((view.cx + vw / 2) / c); i++)
      for (let j = Math.floor((view.cy - vh / 2) / c); j <= Math.floor((view.cy + vh / 2) / c); j++) {
        for (const o of nearNamesOf(i + "," + j)) {
          if (o.x < x0 || o.x > x1 || o.y < y0 || o.y > y1) continue;
          const mx = o.k === 0 ? (o.a >= 8000 ? 2.6 : o.a >= 1500 ? NEAR_D3 : 0.8) : o.k === 1 ? 0.55 : o.k === 2 ? 1.0 : o.k === 5 ? 2.6 : 1.3;
          if (m >= mx) continue;
          if (o.n && (o.junk || hidden(o))) continue;
          if (ml && mlPlaces && o.k !== 5 && mlArea.has(o.nn)) continue; // 下地の地図が同じ名前を出している
          const key = "nn:" + o.id;
          if (o.k === 5 && ml) continue; // 町名は下地の地図（MapLibre）が出す
          if (o.k === 5) { // 町名・丁目（OSM の place=neighbourhood など）。OSM の地図のように、灰色で少し大きく
            label(key, o.x, o.y, o.n, "ntown", 12, { anchor: "middle", dy: 4, prio: 4, maxM: mx, sw: 3, est: 1 });
          } else if (o.k === 0) {
            const big = o.a >= 8000;
            label(key, o.x, o.y, o.n, "nname" + (big ? " big" : ""), big ? 12 : 11, { anchor: "middle", dy: 4, prio: big ? 5 : 6, maxM: mx, sw: 3, est: 1 });
          } else if (o.k === 1) {
            // 店などは点と名前を1つの文字にする（重なって名前が出ないときは点も出さない。点だけが数百並ぶと重く、見にくい）
            label(key, o.x, o.y, "• " + o.n, "npoi-l", 10, { dx: -3, dy: 3.5, prio: 7, maxM: mx, sw: 3, est: 1 });
          } else if (o.k === 2) {
            O(key + ":d", o.x, o.y, OVM, "polygon", { points: "0,-4 4,0 0,4 -4,0", class: "nent" }, undefined, { maxM: 1.0 });
            if (o.n) label(key, o.x, o.y, o.n, "nent-l", 9, { dx: 5, dy: 3, prio: 7, maxM: 0.8, sw: 3, est: 1 });
          } else {
            const t = o.k === 3 ? "P" : "T";
            O(key + ":d", o.x, o.y, OVM, "rect", { x: -6, y: -6, width: 12, height: 12, rx: 2, class: o.k === 3 ? "npark" : "ntaxi" }, undefined, { maxM: 1.3, obst: 6 });
            O(key + ":t", o.x, o.y, OVM, "text", { x: 0, y: 4, "text-anchor": "middle", "font-size": 9, class: "nsym-t" }, t, { maxM: 1.3 });
            label(key, o.x, o.y, o.n, o.k === 3 ? "npark-l" : "ntaxi-l", 10, { dx: 9, dy: 4, prio: 5, maxM: 1.0, sw: 3, est: 1 });
          }
        }
      }
  }
  function label(...a) { return L(...a); }
  function drawNear(m) {
    updFade(m);
    if (m >= NEAR_IN[0]) return;
    if (!NEAR) { loadNear(); return; }
    let vw = (W + 2 * padX()) * m, vh = (H + 2 * padY()) * m; const c = NEAR.cell;
    if (view.rot) vw = vh = Math.hypot(W, H) * 2 * m; // 回しているときは、回した画面（のりしろ込み）を含む正方形
    for (let i = Math.floor((view.cx - vw / 2) / c); i <= Math.floor((view.cx + vw / 2) / c); i++)
      for (let j = Math.floor((view.cy - vh / 2) / c); j <= Math.floor((view.cy + vh / 2) / c); j++) {
        const key = i + "," + j;
        if (!nearDone.has(key)) drawNearTile(key);
      }
  }

  // ---------- 地点 ----------
  // 交差点の名前は、解説の窓の中だけ「〜交差点」と書く（橋の名前などと区別するため）。ほかの場面ではデータの名前のまま
  const withX = n => !n ? n : /交差点$/.test(n) ? n : n + "交差点";
  const ITEMS = window.TOKYO_ITEMS.map(it => ({ ...it, baseName: it.name, xy: P(it.lon, it.lat), ramps: it.ramps ? it.ramps.map(g => ({ ...g, xy: P(g.lon, g.lat) })) : undefined }));
  // 首都高などの出入口の、入口・出口の位置（2026-12-14）。地上の道からランプが始まる点・ランプが地上の道に着く点（items.js の ramps）。
  //   地点は1つのまま（記録も1つ）。置く問題は「入口はどこ？」「出口はどこ？」を交互に出す
  //   2026-12-15：上りの出口・下りの出口のように同じ種類が2方向あるものは、方向（ramps の dir）まで聞く：「出口（下り）はどこ？」。
  //   dir のないランプ（両方向につながる）は、どの方向を聞かれても正解の候補
  const gateKey = g => g.t + (g.dir ? "（" + g.dir + "）" : "");
  const gateTypes = it => {
    const ks = [];
    for (const t of ["入口", "出口"]) {
      const gs = (it.ramps || []).filter(g => g.t === t), ds = [...new Set(gs.filter(g => g.dir).map(g => g.dir))];
      if (!gs.length) continue;
      ks.push(ds.length ? ds.map(dd => t + "（" + dd + "）") : [t]);
    }
    // 入口と出口を交互に（入口（上り）→出口（上り）→入口（下り）→出口（下り）…）
    const out = [];
    for (let i = 0; i < Math.max(0, ...ks.map(v => v.length)); i++) for (const v of ks) if (i < v.length) out.push(v[i]);
    return out;
  };
  const gateHit = (g, key) => !!key && (gateKey(g) === key || (g.t === key.slice(0, 2) && !g.dir));
  // 置く問題の正解の点：入口（出口）が2か所あるときは、置いた所に近いほう
  function placeTarget(qq, from) {
    const gs = qq.gateT ? qq.it.ramps.filter(g => gateHit(g, qq.gateT)) : [];
    if (!gs.length) return qq.it.xy;
    return gs.reduce((a, g) => Math.hypot(g.xy[0] - from[0], g.xy[1] - from[1]) < Math.hypot(a[0] - from[0], a[1] - from[1]) ? g.xy : a, gs[0].xy);
  }
  // IC・JCT の種別（出入口・出口・入口・JCT・IC）と路線の短い名前
  const icType = it => it.icType === "jct" ? "ジャンクション" : it.icType === "ic" ? "インターチェンジ" : it.rampType || "出入口";
  const shortRoute = r => r.replace(/^首都高速/, "").replace(/^(\d+号)/, "$1");
  const icRoutes = it => (it.routes || []).map(shortRoute).join("・");
  const xl = it => it.kind === "x" ? withX(it.name) : it.kind === "exit" ? `${it.station}駅 ${it.name}` : it.name; // 解説用の名前
  // 駅の名前のうしろに付ける語。都電の停留場は「停留場」を付けず名前だけ。
  // ただし同じ名前の駅がほかにあるとき（早稲田など）は、どちらか分かるように路線名を添える
  const SAME_NAME_ST = new Set(ITEMS.filter(x => x.kind === "station" && x.stopLabel !== "停留場").map(x => x.name));
  const stLabel = it => it.kind !== "station" ? "" : it.stopLabel === "停留場" ? (SAME_NAME_ST.has(it.name) && it.lines && it.lines.length ? `（${it.lines[0]}）` : "") : (it.stopLabel || "駅");
  // 道路番号（例：国道246号、都道306号・305号）。答えの前には出さない（ヒントになるため）
  const refText = it => {
    if (!it.refs || !it.refs.length) return "";
    const by = {};
    for (const r of it.refs) (by[r.kind] = by[r.kind] || []).push(r.no);
    return Object.entries(by).map(([k, ns]) => k + ns.join("号・") + "号").join("・");
  };
  const withRef = it => it.kind === "road" && refText(it) ? `${it.name}（${refText(it)}）` : it.name;
  // 交わる路線名に番号を添える（例：本郷赤羽線（都道455号））
  const crossName = (it, c) => it.crossRefs && it.crossRefs[c] ? `${c}（${it.crossRefs[c].kind}${it.crossRefs[c].no}号）` : c;
  const IBY = Object.fromEntries(ITEMS.map(i => [i.id, i]));
  // 出口の種類（2026-12-08）：固有名（烏森口など）＝名前と位置、方角（東口など）＝位置だけ、記号（A3 など）＝名前だけ
  const EXIT_DIR = /^(東|西|南|北|中央|東南|西南|南東|南西|北東|北西|新南|中央東|中央西|東中央|西中央|中央南|中央北)+(口|改札|出口)$/;
  const exitType = it => it.exitType || (/^[A-Za-z]{1,2}\d|^\d+番?(出口|出入口)?$/.test(it.name) ? "code" : EXIT_DIR.test(it.name) ? "dir" : "name");
  const onlyPlace = it => it.kind === "exit" && exitType(it) === "dir";
  const onlyName = it => it.kind === "exit" && exitType(it) === "code";
  // 出口の駅（stationId があればそれ、なければ同じ名前のいちばん近い駅）
  const STATION_ITEMS = ITEMS.filter(i => i.kind === "station");
  const stationOfExit = new Map();
  for (const e of ITEMS.filter(i => i.kind === "exit")) {
    const so = (e.stationId && IBY[e.stationId]) || STATION_ITEMS.filter(o => o.name === e.station).sort((a, b) => Math.hypot(a.xy[0] - e.xy[0], a.xy[1] - e.xy[1]) - Math.hypot(b.xy[0] - e.xy[0], b.xy[1] - e.xy[1]))[0];
    if (so) stationOfExit.set(e, so);
  }
  const exitsOf = st => ITEMS.filter(e => e.kind === "exit" && stationOfExit.get(e) === st);
  const placeable = it => it.kind !== "road";
  // 優先度（2026-12-08）：主要／やりこみ。やりこみは通常の出題に混ぜず、制覇・称号の分母にも入れない（記録に別に数える）
  //   駅：1路線の駅も含めて全部主要（開発者の判断。条件を変えるときは stMain だけ直す）
  //   出口：固有名＝主要、方角＝主要駅なら主要、記号・番号＝やりこみ。交差点・施設・通り・IC は主要
  const stMain = st => !!st;
  const isDeep = it => it.kind === "exit" && (exitType(it) === "code" || (exitType(it) === "dir" && !stMain(stationOfExit.get(it)))) || (it.kind === "station" && !stMain(it));
  const deepOn = () => !!(S && S.prac && S.prac.deep); // 設定の「やりこみを含める」（2026-12-19 に練習タブから移した）
  const usable = it => !isDeep(it) || deepOn();
  const ST_BY = Object.fromEntries(STATIONS.map(s => [s.id, s]));
  const roadGrid = new Grid(400); // 通りの線の点（近さの計算用）
  // 交差点の道路：交差点版の5本（ROADS）と、2026-12-14 に足した通り（通りの地点 kind road。id は "r:甲州街道" など）。
  // 足した通りは背骨を持たず、並びは交差点の rpos（items_patch_x_20261214.py で求めた背骨の道のり）、線は通りの地点の線を使う
  const XR_COLORS = ["#c2410c", "#0f766e", "#7c3aed", "#b91c1c", "#1d4ed8", "#a16207", "#be185d", "#15803d"];
  const XROADS = ROADS.slice();
  {
    const cnt = {};
    for (const it of ITEMS) if (it.kind === "x") for (const r of it.roads) if (!RBY[r]) cnt[r] = (cnt[r] || 0) + 1;
    const RI = Object.fromEntries(ITEMS.filter(it => it.kind === "road").map(it => [it.id, it]));
    Object.keys(cnt).filter(id => RI[id]).sort((a, b) => cnt[b] - cnt[a] || RI[b].len - RI[a].len)
      .forEach((id, i) => XROADS.push({ id, name: RI[id].name, light: true, item: RI[id], color: XR_COLORS[i % XR_COLORS.length] }));
  }
  const XRBY = Object.fromEntries(XROADS.map(r => [r.id, r]));
  // 交差点の通りを地図でなぞる線（road-ref）は、色の彩度を落として使う（2026-12-18：地図の色とけんかしないように）
  const muteColor = (() => {
    const memo = {};
    return h => {
      if (memo[h] || !/^#[0-9a-f]{6}$/i.test(h)) return memo[h] || h;
      let [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
      let hh = 0, sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
      if (d) hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      sat *= 0.6; const l2 = l + (1 - l) * 0.1;
      const c = (1 - Math.abs(2 * l2 - 1)) * sat, x = c * (1 - Math.abs((hh % 2 + 2) % 2 - 1)), m = l2 - c / 2;
      const [r1, g1, b1] = hh < 0 ? [c, 0, x] : hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x];
      return (memo[h] = "#" + [r1, g1, b1].map(v => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join(""));
    };
  })();
  for (const it of ITEMS) {
    if (it.kind === "station") { it.sid = it.id.slice(2); it.info = (window.STATION_INFO || {})[it.sid] || null; }
    if (it.kind === "x") { it.roadNames = it.roads.map(id => XRBY[id] ? XRBY[id].name : id); it.xid = it.id.slice(2); }
    if (it.kind === "road") {
      it.polys = it.lines.map(i => BASE_LINES.major[i].pts).concat((it.linesMinor || []).map(i => BASE_LINES.minor[i].pts), it.gaps || []);
      it.pts = it.polys.flat();
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of it.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      it.bbox = [[x0, y0], [x1, y1]];
      it.d = it.polys.map(pts => "M" + pts.map(p => p[0] + " " + p[1]).join("L")).join("");
      for (const [x, y] of it.pts) roadGrid.add(x, y, { it, x, y });
      // 起点と終点（出典で確かめたもの）。地図の印は、交差点の信号の位置が分かった端だけ
      it.endPts = [["起点", it.kiten], ["終点", it.shuten]].filter(([, e]) => e).map(([role, e]) => ({ ...e, role,
        xy: e.signal ? P(e.signal.lon, e.signal.lat) : null, near: !e.signal && e.toward ? P(e.toward.lon, e.toward.lat) : null }));
      it.outside = it.endPts.some(e => e.outside);
    }
  }
  const XS = ITEMS.filter(i => i.kind === "x");
  const EXITS = ITEMS.filter(i => i.kind === "exit"), FACS = ITEMS.filter(i => i.kind === "facility");
  const ICS = ITEMS.filter(i => i.kind === "ic");
  // 交差点：道路ごとの並び（解説の「道路沿いの並び」とダミーに使う）
  const ORDER = {};
  for (const r of XROADS) {
    if (r.light) { ORDER[r.id] = XS.filter(x => x.roads.includes(r.id)).sort((a, b) => a.rpos[r.id] - b.rpos[r.id]); continue; }
    ORDER[r.id] = XS.filter(x => x.roads.includes(r.id)).map(x => {
      let best = null, bd = Infinity;
      for (const a of r.axis) { const d = Math.hypot(a.x - x.xy[0], a.y - x.xy[1]); if (d < bd) { bd = d; best = a; } }
      return { x, s: best.s };
    }).sort((a, b) => a.s - b.s).map(o => o.x);
  }
  // 地点のいちばん近い駅（説明用）
  for (const it of ITEMS) {
    if (!placeable(it)) continue;
    let bd = Infinity, bs = null;
    for (const s of STATIONS) { if ("s:" + s.id === it.id) continue; const d = Math.hypot(s.xy[0] - it.xy[0], s.xy[1] - it.xy[1]); if (d < bd) { bd = d; bs = s; } }
    it.st = bs; it.stD = bd;
  }
  // 通りどうしの近さ（ダミーと「交わる通り」に使う）
  const roadNear = new Map(); // it → Map(other → 最短距離)
  for (const it of ITEMS) if (it.kind === "road") {
    const m = new Map();
    for (let i = 0; i < it.pts.length; i += 2) {
      const [x, y] = it.pts[i];
      roadGrid.near(x, y, 1500, v => {
        if (v.it === it) return;
        const d = Math.hypot(v.x - x, v.y - y);
        if (d <= 1500 && d < (m.get(v.it) ?? Infinity)) m.set(v.it, d);
      });
    }
    roadNear.set(it, m);
  }
  function distTo(it, x, y) {
    if (placeable(it)) return Math.hypot(it.xy[0] - x, it.xy[1] - y);
    let bd = Infinity;
    for (let i = 0; i < it.pts.length; i++) { const d = Math.hypot(it.pts[i][0] - x, it.pts[i][1] - y); if (d < bd) bd = d; }
    return bd;
  }

  // ---------- 地点の区 ----------
  const UC = C.units;
  const WARD = new Map(), ROAD_WARDS = new Map();
  for (const it of ITEMS) {
    if (it.kind === "exit") { const so = ITEMS.find(o => o.kind === "station" && o.name === it.station); WARD.set(it, so ? window.Explain.wardOf(so.lon, so.lat) : window.Explain.wardOf(it.lon, it.lat)); continue; }
    if (placeable(it)) { WARD.set(it, window.Explain.wardOf(it.lon, it.lat)); continue; }
    const c = new Map();
    for (let i = 0; i < it.pts.length; i += 2) { const w = window.Explain.wardOf(...unP(it.pts[i])); if (w) c.set(w, (c.get(w) || 0) + 1); }
    ROAD_WARDS.set(it, c);
  }
  const AREA_NAMES = window.TOKYO_AREAS.map(a => a.name);
  const TAB_OF = w => /市$/.test(w) ? "musako" : "ku";
  const chunk = (arr, n) => { if (arr.length <= n) return [arr]; const k = Math.ceil(arr.length / n), size = Math.ceil(arr.length / k), out = []; for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size)); return out; };
  const passes = (it, w) => (ROAD_WARDS.get(it).get(w) || 0) >= UC.minRoadPts;
  // 地点が区に入るか（通りは、その区の中を一定以上通るもの）
  const inWard = (it, w) => placeable(it) ? WARD.get(it) === w : passes(it, w);

  // ---------- 街（駅まわり） ----------
  // 置ける地点（駅・交差点・建物・出口）を、いちばん近い主要駅（東京駅は最終称号と重なるので除く）で機械的に分ける。
  //   townR より遠い地点は入れない。townMin（10）地点に満たない街は使わない（称号も絞り込みも）
  const TOWNS = [];
  for (const sid of MAJOR) {
    const s0 = ST_BY[sid]; if (!s0 || sid === "tokyo") continue;
    const xs = ITEMS.filter(x => placeable(x) && x.kind !== "ic" && !isDeep(x) && x.id !== "s:" + sid).filter(x => {
      let best = null, bd = Infinity;
      for (const m of MAJOR) { const sm = ST_BY[m]; if (!sm) continue; const d = Math.hypot(sm.xy[0] - x.xy[0], sm.xy[1] - x.xy[1]); if (d < bd) { bd = d; best = m; } }
      return best === sid && bd <= C.titles.townR;
    });
    if (xs.length >= C.titles.townMin) TOWNS.push({ sid, name: s0.name, items: xs, center: s0 });
  }
  const TOWN_BY = Object.fromEntries(TOWNS.map(t => [t.sid, t]));
  // 街に入るか：置ける地点は上の分け方。通りは、主要駅から townRoadR 以内を通るもの。中心の駅も入れる
  const inTown = (it, t) => it.id === "s:" + t.sid || (placeable(it) ? t.items.includes(it) : distTo(it, t.center.xy[0], t.center.xy[1]) <= C.titles.townRoadR);

  // ---------- 分野と単元 ----------
  // 2026-12-08 の組み替え：単元＝分野 × 対象物。地理（区・駅まわり）は絞り込み。
  // 記憶の段階は地点（S.it[地点ID]）にだけあり、単元は地点の集まりの「見え方」にすぎない（進み具合はその場で数える）。
  // 同じ地点が複数の単元に入っていても、段階は1つ。区の制覇・街の称号も地点から数える（単元とは切り離す）
  const FIELDS = [
    { id: "all", label: "すべて", filters: ["all", "ward", "town"], has: () => true },
    { id: "road", label: "通り名", filters: ["all", "ward", "town"], has: it => it.kind === "road" },
    // 交差点：単独では出さない。道路か区で絞る。2026-12-14 に交差点版の5本から、名前のある通り全部に広げた
    { id: "x", label: "交差点", filters: ["road", "ward"], has: it => it.kind === "x" },
    // IC・JCT：全域は路線ごと、区で絞ると1単元。称号（区の制覇・街）には数えない
    { id: "ic", label: "高速道路", filters: ["all", "ward"], has: it => it.kind === "ic" },
    // 駅（2026-12-08 に「駅・出口」と「地下鉄」を統合）：路線で絞り、駅1つ＝1単元（駅の位置・乗り入れ路線・出口をまとめて）
    { id: "station", label: "駅", filters: ["line", "ward"], has: it => it.kind === "station" || it.kind === "exit" },
    { id: "facility", label: "施設", filters: ["all", "ward", "town"], has: it => it.kind === "facility" },
  ];
  const FIELD_BY = Object.fromEntries(FIELDS.map(f => [f.id, f]));
  const FILTER_LABEL = { all: "全域", ward: "区", town: "駅まわり", road: "道路", line: "路線" };
  // 路線の並び：乗り入れ路線の多い駅を通る路線・都心の路線から（各駅の乗り入れ路線の数の合計 ÷（1 ＋ 東京駅からの平均距離 km ÷ 5））
  const LINE_ST = {};
  for (const st of STATION_ITEMS) for (const l of st.lines || []) (LINE_ST[l] = LINE_ST[l] || []).push(st);
  const TOKYO_XY = (IBY["s:tokyo"] || STATION_ITEMS[0]).xy;
  const dTokyo = it => Math.hypot(it.xy[0] - TOKYO_XY[0], it.xy[1] - TOKYO_XY[1]);
  // 路線の並び（2026-12-21 開発者の希望）：JR → 東京メトロ → 都営 → 私鉄 → 新交通・モノレールなど。
  //   メトロ・都営は駅ナンバリングの公式の順。JR と同じ会社の私鉄の中は、乗り入れの多い駅・都心の路線から（点数 k）
  const LINE_K = l => { const ss = LINE_ST[l]; return ss.reduce((a, s) => a + s.lines.length, 0) / (1 + ss.reduce((a, s) => a + dTokyo(s), 0) / ss.length / 5000); };
  const LINE_FIXED = [
    ["東京メトロ", ["銀座線", "丸ノ内線", "日比谷線", "東西線", "千代田線", "有楽町線", "半蔵門線", "南北線", "副都心線"]],
    ["都営", ["浅草線", "三田線", "新宿線", "大江戸線"]],
  ];
  const PRIVATE_CO = ["東急", "京王", "小田急", "西武", "東武", "京成", "京急", "つくばエクスプレス", "北総"];
  const TRANSIT = ["ゆりかもめ", "東京モノレール", "りんかい線", "日暮里・舎人ライナー"];
  const lineRank = l => {
    if (l.startsWith("JR")) return [0, 0];
    if (l.startsWith("東京メトロ")) { const i = LINE_FIXED[0][1].indexOf(l.slice(5)); return [1, i < 0 ? 99 : i]; }
    if (l.startsWith("都営")) { const i = LINE_FIXED[1][1].indexOf(l.slice(2)); return [2, i < 0 ? 99 : i]; }
    if (l.startsWith("都電")) return [2, 100];
    const t = TRANSIT.indexOf(l); if (t >= 0) return [4, t];
    const c = PRIVATE_CO.findIndex(co => l.startsWith(co)); return [3, c < 0 ? 99 : c];
  };
  const LINE_ORDER = Object.keys(LINE_ST).map(l => ({ l, r: lineRank(l), k: LINE_K(l) })).sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1] || b.k - a.k).map(o => o.l);
  // 路線の中の駅の並び：乗り入れ路線の多い駅から、同じなら東京駅に近い順
  const lineStations = l => (LINE_ST[l] || []).slice().sort((a, b) => b.lines.length - a.lines.length || dTokyo(a) - dTokyo(b));
  // 絞り込みの値ごとの地点
  function filterItems(ft, fv) {
    if (ft === "all") return ITEMS;
    if (ft === "ward") return ITEMS.filter(it => inWard(it, fv));
    if (ft === "town") { const t = TOWN_BY[fv]; return t ? ITEMS.filter(it => inTown(it, t)) : []; }
    if (ft === "road") return ORDER[fv] || [];
    if (ft === "line") { const ss = new Set(LINE_ST[fv] || []); return ITEMS.filter(it => ss.has(it) || (it.kind === "exit" && ss.has(stationOfExit.get(it)))); }
    return [];
  }
  const fvLabel = (ft, fv) => ft === "line" ? fv : ft === "all" ? "全域" : ft === "town" ? `${(TOWN_BY[fv] || {}).name || fv}駅まわり` : ft === "road" ? ((XRBY[fv] || {}).name || fv) : fv;
  // 交差点の区間：道路に沿った並びを、多くても maxItems ずつに分け、両端の交差点の名前で呼ぶ
  function xSections(r, xs) {
    if (!xs.length) return [];
    return chunk(xs, UC.maxItems).map(part => ({ key: part[0].id, title: `${r.name} ${part[0].name}〜${part[part.length - 1].name}`, items: part }));
  }
  // 施設の単元の分け方：用途の順に並べ、用途のまとまりを崩さずに maxItems までつめる（1つの用途が多いときは分けて番号）
  const FAC_USE_ORDER = ["官公署", "病院", "大学", "ホテル", "百貨店", "駅ビル・商業施設", "会場"];
  const facUseLabel = u => u === "駅ビル・商業施設" ? "商業施設" : u;
  function facGroups(pool) {
    const gs = FAC_USE_ORDER.map(u => pool.filter(it => it.use === u));
    gs.push(pool.filter(it => !FAC_USE_ORDER.includes(it.use)));
    const parts = []; let cur = [];
    const flush = () => { if (cur.length) parts.push(cur); cur = []; };
    for (const g of gs.filter(g => g.length)) {
      if (g.length > UC.maxItems) { flush(); chunk(g, UC.maxItems).forEach(c => parts.push(c)); continue; }
      if (cur.length + g.length > UC.maxItems) flush();
      cur = cur.concat(g);
    }
    flush();
    const label = its => [...new Set(its.map(it => facUseLabel(it.use)))].join("・");
    const cnt = {}, seen = {};
    for (const its of parts) cnt[label(its)] = (cnt[label(its)] || 0) + 1;
    return parts.map(its => { const l = label(its); seen[l] = (seen[l] || 0) + 1; return { key: "u:" + its[0].id, title: cnt[l] > 1 ? `${l} ${seen[l]}` : l, items: its }; });
  }
  // 駅ごとの単元（駅と出口）：出口のある駅だけ。やりこみ（主要駅の記号・番号出口、やりこみ駅）は設定で「含める」のときだけ見せる（deep）
  function stationExitUnits(sts, add, out) {
    const stName = st => st.name + (st.stopLabel === "停留場" ? "停留場" : "駅");
    for (const st of sts) { if (isDeep(st)) continue; const ex = exitsOf(st).filter(e => !isDeep(e)); if (ex.length) add("st:" + st.id, stName(st), [st, ...ex]); }
    const deepU = [];
    for (const st of sts) { const ex = exitsOf(st).filter(isDeep); if (ex.length && stMain(st)) deepU.push({ key: "dx:" + st.id, title: stName(st) + "の番号出口", items: ex }); }
    for (const st of sts) if (!stMain(st)) deepU.push({ key: "ds:" + st.id, title: stName(st), items: [st, ...exitsOf(st)] });
    for (const d of deepU) { const n0 = out.length; add(d.key, d.title, d.items); if (out.length > n0) out[out.length - 1].deep = true; }
  }
  // なるべく同じ大きさで、max 以下ずつに分ける（103本・10本まで → 11組・9〜10本）
  function evenChunks(list, max) {
    const n = Math.ceil(list.length / max), out = [];
    if (!n) return out;
    const base = Math.floor(list.length / n), extra = list.length % n;
    for (let i = 0, at = 0; i < n; i++) { const k = base + (i < extra ? 1 : 0); out.push(list.slice(at, at + k)); at += k; }
    return out;
  }
  const unitCache = new Map();
  // 道路名の単元：道路1本＝1単元（対象物）。どの絞り込みから開いても同じ単元（ID は road|obj:地点ID|main）
  const roadUnitCache = new Map();
  function roadUnit(it) {
    if (!roadUnitCache.has(it.id)) roadUnitCache.set(it.id, { id: `road|obj:${it.id}|main`, field: "road", ft: "obj", fv: it.id, title: it.name, full: it.name, items: [it] });
    return roadUnitCache.get(it.id);
  }
  // 分野 × 絞り込みの単元の一覧
  function unitsFor(field, ft, fv) {
    const ck = `${field}|${ft}:${fv}`;
    if (unitCache.has(ck)) return unitCache.get(ck);
    const F = FIELD_BY[field], out = [];
    const add = (key, title, items, full) => { if (items.length) out.push({ id: `${ck}|${key}`, field, ft, fv, title, full: full || (ft === "road" || ft === "all" || title === fv ? title : `${title}（${fvLabel(ft, fv)}）`), items }); };
    const stName = st => st.name + (st.stopLabel === "停留場" ? "停留場" : "駅");
    if (field === "road" && ft === "obj") { const it = IBY[fv]; if (it) out.push(roadUnit(it)); }
    else if (F && !F.prep) {
      const pool = filterItems(ft, fv).filter(F.has).filter(it => field === "station" || !isDeep(it));
      if (field === "road") {
        // 長い順（区で絞ったときは、その区の中を通る長さの順）
        const k = it => ft === "ward" ? (ROAD_WARDS.get(it).get(fv) || 0) : (it.len || it.pts.length);
        // 2026-12-19（開発者の希望）：道路1本＝1単元だと「覚えた 0/1」が100枚並んだので、長い順に10本までずつ、なるべく同じ本数に分けて「通り名1」「通り名2」…
        const sorted = pool.slice().sort((a, b) => k(b) - k(a));
        evenChunks(sorted, UC.roadGroup || 10).forEach((its, i) => {
          add("g" + (i + 1), "通り名" + (i + 1), its, ft === "ward" ? `通り名${i + 1}（${fv}）` : null);
          out[out.length - 1].sub = its.slice(0, 2).map(r => r.name).join("・") + (its.length > 2 ? " ほか" : "");
        });
      } else if (field === "x") {
        if (ft === "road") { const r = XRBY[fv]; if (r) for (const s of xSections(r, pool)) add(s.key, s.title, s.items); }
        else for (const r of XROADS) { const xs = (ORDER[r.id] || []).filter(x => pool.includes(x)); for (const s of xSections(r, xs)) add(r.id + ":" + s.key, s.title, s.items); }
      } else if (field === "station") {
        // 駅1つ＝1単元（駅と、その駅の出口）。路線の中の並びは lineStations
        // 路線で絞ったとき（2026-12-08 開発者の希望）：路線1本＝1単元（中身は駅だけ。出口は区の駅ごとの単元で）と、その路線の駅名ドリル
        //   2026-12-19：路線のページで、出口のある駅は駅ごとの単元（駅と出口）も。出口のない駅は「まとめて」だけ（1地点の単元を並べない）
        if (ft === "line") {
          const sts = lineStations(fv).filter(st => !isDeep(st));
          add("all", fv, sts);
          if (sts.length) out.push({ id: `${ck}|drill`, field, ft, fv, title: "駅名ドリル", full: `駅名ドリル（${fv}）`, items: lineStations(fv), drill: true });
          stationExitUnits(sts, add, out);
          unitCache.set(ck, out);
          return out;
        }
        // 区で絞ったときは、先頭に「駅名ドリル」（駅名の4択だけを20問。単元の items は区の駅）
        const sts = pool.filter(it => it.kind === "station").sort((a, b) => b.lines.length - a.lines.length || dTokyo(a) - dTokyo(b));
        if (ft === "ward" && sts.length) out.push({ id: `${ck}|drill`, field, ft, fv, title: "駅名ドリル", full: `駅名ドリル（${fv}）`, items: sts, drill: true });
        // 2026-12-19：区のページでも、駅は「まとめて」と、出口のある駅ごとの単元
        add("all", "駅をまとめて", sts.filter(st => !isDeep(st)), `${fv}の駅`);
        stationExitUnits(sts, add, out);
      } else if (field === "ic" && ft === "all") {
        const rs = [...new Set(pool.flatMap(it => it.routes || []))].sort((a, b) => pool.filter(it => it.routes.includes(b)).length - pool.filter(it => it.routes.includes(a)).length);
        for (const r of rs) add("r:" + r, shortRoute(r), pool.filter(it => it.routes.includes(r)));
      } else if (field === "facility" && ft === "all") {
        // 施設の全域：区・市ごとに1単元（2026-12-14 に全域へ広げたため）
        for (const w of AREA_NAMES) add("w:" + w, w + "の施設", pool.filter(it => WARD.get(it) === w));
      } else if (field === "facility" && ft === "ward" && pool.length > UC.maxItems) {
        // 施設の区：用途のまとまりごとに、多くても maxItems ずつ（官公署・病院・大学…の順）
        for (const g of facGroups(pool)) add(g.key, g.title, g.items);
      } else add("main", F.label, pool);
    }
    unitCache.set(ck, out);
    return out;
  }
  // 単元のIDから単元を引く（前回の単元・直近の単元の記録から）
  function unitById(id) {
    if (!id) return null;
    const m = String(id).match(/^([^|]+)\|([^:|]+):([^|]*)\|/);
    if (!m) return null;
    const us = unitsFor(m[1], m[2], m[3]);
    // 前の版の「路線の中の駅1つ」の単元（station|line:〇〇線|st:…）は、その路線の単元に読み替える
    return us.find(u => u.id === id) || (m[1] === "station" && m[2] === "line" ? us.find(u => !u.drill) || null : null);
  }
  const mainUnits = us => us.filter(u => !u.drill && (!u.deep || deepOn()));
  const unitStat = u => { const mem = u.items.filter(isMemorized).length; return { mem, n: u.items.length, done: mem === u.items.length }; };
  const unitDone = u => u.items.every(isMemorized);
  // 区の制覇は派生の値：その区に入る地点（すべての分野）が全部「覚えた」
  const wardItemsCache = new Map();
  const wardItems = w => { if (!wardItemsCache.has(w)) wardItemsCache.set(w, ITEMS.filter(it => it.kind !== "ic" && !isDeep(it) && inWard(it, w))); return wardItemsCache.get(w); };
  const wardDone = w => wardItems(w).length > 0 && wardItems(w).every(isMemorized);
  // はじめて開いたときのおすすめ（分野 × 区）
  const RECOMMEND = { field: "station", ft: "line", fv: "JR山手線" };
  const recommendUnit = () => mainUnits(unitsFor(RECOMMEND.field, RECOMMEND.ft, RECOMMEND.fv))[0] || null;

  // ---------- 称号 ----------
  // IDは地点のデータから独立させる（あとで思い出の投稿とつなぐため）。成立の条件はどれも「範囲の地点が全部、段階4に届いた」
  // 地点が1つもない区は「準備中」（称号の一覧の頭に1回だけ注記）
  const KU = AREA_NAMES.filter(w => TAB_OF(w) === "ku"), MUSAKO = AREA_NAMES.filter(w => TAB_OF(w) === "musako");
  const wardPrep = w => !wardItems(w).length;
  const doneKu = () => KU.filter(wardDone).length;
  // 称号の今の値（覚えた地点の数 / 範囲の地点の数）
  const memCount = its => [its.filter(isMemorized).length, its.length];
  const wardsItems = ws => [...new Set(ws.flatMap(wardItems))];
  const TITLE_DEFS = [
    ...[...KU, ...MUSAKO].map(w => ({ id: "ward:" + w, name: `${w}制覇`, group: "区の制覇", desc: `${w}の全地点を覚えた`, wards: [w], test: () => wardDone(w), cur: () => memCount(wardItems(w)) })),
    ...TOWNS.map(t => ({ id: "town:" + t.sid, name: `${t.name}人`, group: "街", desc: `${t.name}駅のまわりの地点 ${t.items.length}か所（駅・交差点・建物など）をすべて覚えた`, wards: [...new Set(t.items.map(x => WARD.get(x)))], test: () => t.items.every(isMemorized), cur: () => memCount(t.items) })),
    ...C.titles.tiers.map(n => ({ id: "tier:" + n, name: n >= KU.length ? "二十三区制覇" : `${n}区を制覇`, group: "区の数", desc: `23区のうち ${n} の区の全地点を覚えた`, wards: KU, test: () => doneKu() >= n, cur: () => [doneKu(), n] })),
    { id: "set:toshin", name: "都心通", group: "まとまり", desc: "千代田区・中央区・港区の全地点を覚えた", wards: ["千代田区", "中央区", "港区"], test: () => ["千代田区", "中央区", "港区"].every(wardDone), cur: () => memCount(wardsItems(["千代田区", "中央区", "港区"])) },
    { id: "set:fukutoshin", name: "副都心通", group: "まとまり", desc: "新宿区・渋谷区・豊島区の全地点を覚えた", wards: ["新宿区", "渋谷区", "豊島区"], test: () => ["新宿区", "渋谷区", "豊島区"].every(wardDone), cur: () => memCount(wardsItems(["新宿区", "渋谷区", "豊島区"])) },
    { id: "set:musako", name: "武三制覇", group: "まとまり", desc: "武蔵野市・三鷹市の全地点を覚えた", wards: MUSAKO, test: () => MUSAKO.length > 0 && MUSAKO.every(wardDone), cur: () => memCount(wardsItems(MUSAKO)) },
    { id: "final:tokyojin", name: "東京人", group: "最終", desc: "23区と武蔵野市・三鷹市の全地点を覚えた", wards: [...KU, ...MUSAKO], test: () => [...KU, ...MUSAKO].every(wardDone), cur: () => memCount(wardsItems([...KU, ...MUSAKO])) },
  ];
  const TITLE_BY = Object.fromEntries(TITLE_DEFS.map(t => [t.id, t]));
  const titlePrep = t => t.wards.some(wardPrep); // 準備中の区（地点がまだない区）を含む称号
  function checkTitles() {
    const got = [];
    for (const t of TITLE_DEFS) if (!S.titles[t.id] && t.test()) { S.titles[t.id] = Date.now(); got.push(t); if (!S.profile.title) S.profile.title = t.id; }
    got.forEach((t, i) => toast(`称号を得た！　<b>${esc(t.name)}</b>`, "big", 900 + i * 900));
  }

  // ---------- 保存される状態 ----------
  function freshSt() { return { stage: null, presentQ: null, lastQ: null, ok1: 0, streak: 0, nIn: 0, okIn: 0, close: 0, hintOk: 0, known: false, place: { n: 0, r: null, best: null, last: null } }; }
  function freshState() { return { v: 1, it: {}, qn: 0, answers: 0, reviewQ: [], yomiAdd: {}, settings: { startAt4: false }, tests: [], days: {}, titles: {}, profile: {} }; }
  const fixNew = S => { S.days = S.days || {}; S.titles = S.titles || {}; S.profile = S.profile || {}; S.recent = S.recent || []; S.unitOpen = S.unitOpen || {}; return S; };
  function load() {
    try { const o = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); return o && o.v === 1 ? o : null; } catch (e) { return null; }
  }
  function save() { checkTitles(); try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 保存できなくても遊べる */ } }
  // 前の版（駅版・交差点版）の記録を、はじめて開いたときに1回だけ引き継ぐ
  function migrate(S) {
    let n = 0;
    try {
      const p3 = JSON.parse(localStorage.getItem("tokyojin.p3.v1") || "null");
      if (p3 && p3.x) for (const [id, o] of Object.entries(p3.x)) {
        const it = IBY["x:" + id]; if (!it || !o.seen) continue;
        const st = S.it[it.id] = freshSt();
        st.stage = o.sharp || o.known ? 4 : o.nameOK ? 3 : 1;
        if (o.sharp || o.known) { st.known = true; st.srs = { lvl: 0, due: Date.now() + 864e5 }; }
        st.presentQ = -10; st.lastQ = -10;
        if (o.n) st.place = { n: o.n, r: o.r, best: o.best, last: o.last };
        n++;
      }
      const p0 = JSON.parse(localStorage.getItem("tokyojin.p0.v1") || "null");
      if (p0 && p0.st) for (const [id, o] of Object.entries(p0.st)) {
        const it = IBY["s:" + id]; if (!it || !o.n) continue;
        const st = S.it[it.id] || (S.it[it.id] = freshSt());
        if (st.stage == null) { st.stage = 1; st.presentQ = -10; st.lastQ = -10; }
        st.place = { n: o.n, r: o.r, best: o.best ?? o.r, last: o.last ?? null };
        n++;
      }
    } catch (e) { /* 読めなければ引き継がない */ }
    S.migrated = n;
    return S;
  }
  let S = load() || (PHONE_TEST ? freshState() : migrate(freshState())); // 確認用の記録には、前の版の記録を引き継がない
  // 2026-12-08：駅名ドリルで上がっただけの駅の段階を、紹介の前に戻す（ドリルは段階を上げないことにした）。
  //   通常の出題の跡（4択・路線の正解 ok1、入力 nIn、置く place.n、知ってる、正解の日）が1つもない段階1〜3の駅。段階2は通常の出題ではならない
  if (!S.fixDrill1) {
    for (const it of window.TOKYO_ITEMS) if (it.kind === "station") { const st = S.it[it.id]; if (st && st.stage >= 1 && st.stage <= 3 && !st.ok1 && !st.nIn && !(st.place && st.place.n) && !st.claimed && !(st.okDays || []).length) delete S.it[it.id]; }
    S.fixDrill1 = 1;
  }
  const stOf = it => S.it[it.id] || (S.it[it.id] = freshSt());
  const peek = it => S.it[it.id];
  const isSeen = it => { const s = peek(it); return !!(s && s.stage != null); };
  // 方角の出口（東口など）は置く問題だけで段階4まで進む（入力に出さない）ので、入力の正解（okIn）を求めない。
  //   2026-12-14 まで求めていて、方角の出口がいつまでも「覚えた」にならず、新宿区などが制覇できなかった
  const isMemorized = it => { const s = peek(it); return !!(s && s.stage >= 4 && (s.okIn > 0 || s.known || onlyPlace(it))); };
  // 読み：利用者が登録した読み ＞ 出典で確かめた読み
  // 読みは複数持てる：出典で確かめた正式な読み（yomi）＋通称・旧称（yomiAlt）＋利用者が追加した読み（S.yomiAdd）。どれで答えても正解
  //   前の形（S.yomi：地点ごとに1つの上書き）は、追加した読みとして引き継ぐ
  function fixYomi(S) {
    if (!S.yomiAdd) S.yomiAdd = {};
    if (S.yomi) { for (const [id, v] of Object.entries(S.yomi)) if (v) S.yomiAdd[id] = [...new Set([...(S.yomiAdd[id] || []), v])]; delete S.yomi; }
    return S;
  }
  fixYomi(S); fixNew(S);
  // 「新しい〇〇」は最初の1回だけ：前の仕組みで段階0に戻っていた地点は段階1にする
  for (const st of Object.values(S.it)) if (st.stage === 0 && st.presentQ != null) st.stage = 1;
  function readingsOf(it) {
    const out = [];
    if (it.yomi) out.push({ kana: it.yomi.kana, kind: "正式", src: it.yomi.src });
    for (const a of it.yomiAlt || []) out.push({ kana: a.kana, kind: a.kind || "通称", src: a.src });
    for (const k of S.yomiAdd[it.id] || []) if (!out.some(o => o.kana === k)) out.push({ kana: k, kind: "あなたの登録", user: true });
    return out;
  }
  const PLAIN_KIND = new Set(["正式", "組み立て", "町名の読み"]); // 種類を表示しない読み
  const yomiOf = it => readingsOf(it)[0] || null; // 読み上げ・表示に使う代表の読み（正式があれば正式）
  const keyCache = new Map();
  const keysOf = it => { const ys = readingsOf(it).map(r => r.kana), k = it.id + "|" + ys.join(","); if (!keyCache.has(k)) keyCache.set(k, TN.keysOf(it, ys)); return keyCache.get(k); };
  const allKeys = () => ITEMS.map(item => ({ item, keys: keysOf(item) }));

  // ---------- 画面の状態 ----------
  let mode = "title";   // title | play | test | testsetup | testresult | data | sources | settings
  let q = null;         // 今の問題
  let pin = null;
  let lastId = null;
  let test = null;      // テストの進行
  const fresh = new Set();

  // ---------- 表示範囲 ----------
  // rot：地図の回し具合（ラジアン。時計回りが正。0 で北が上）。2026-12-15：2本指で回す・パソコンは Ctrl を押しながらドラッグ
  const view = { cx: 0, cy: 0, mpp: 60, rot: 0 };
  let scaleBox = null; // 縮尺の線と方位の丸の範囲（updateScale で見積もる）
  // 画面上のずれ（px、画面の中心から）を地図の向きのずれ（m）に：R(-rot)·(dx, dy)·mpp
  const unrot = (dx, dy, mpp) => { const c = Math.cos(view.rot), s = Math.sin(view.rot); return [(dx * c + dy * s) * mpp, (-dx * s + dy * c) * mpp]; };
  // 地図の点 (wx, wy) が、画面の (sx, sy)（#app の左上から）に来るときの中心
  const centerAt = (wx, wy, sx, sy, mpp) => { const [ux, uy] = unrot(sx - W / 2, sy - H / 2, mpp); return { cx: wx - ux, cy: wy - uy }; };
  // 北が上のつもりで作った出題位置（上下の帯のぶん中心をずらしたもの）を、今の向きに合わせる：見たい点が画面の同じ所に来るように
  function rotTarget(t) {
    if (!view.rot || !t || t.raw) return t;
    const o = (PAD_TOP - PAD_BOT) / 2;
    return { ...t, ...centerAt(t.cx, t.cy + o * t.mpp, W / 2, H / 2 + o, t.mpp) };
  }
  let W = 0, H = 0, fitMpp = 60, camTween = null;
  const PAD_TOP = 190, PAD_BOT = 240; // 2026-12-18：上の帯を高くしたので 150→190
  function fitAll() {
    const mpp = Math.max((bounds.x1 - bounds.x0) / Math.max(120, W - 24), (bounds.y1 - bounds.y0) / Math.max(120, H - PAD_TOP - PAD_BOT));
    fitMpp = mpp;
    return { cx: (bounds.x0 + bounds.x1) / 2, cy: (bounds.y0 + bounds.y1) / 2 - ((PAD_TOP - PAD_BOT) / 2) * mpp, mpp };
  }
  function frameOf(pts, minSpan) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const bw = Math.max(minSpan, (x1 - x0) * 1.3), bh = Math.max(minSpan, (y1 - y0) * 1.3);
    const mpp = Math.max(bw / Math.max(120, W - 32), bh / Math.max(120, H - PAD_TOP - PAD_BOT));
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 - ((PAD_TOP - PAD_BOT) / 2) * mpp, mpp };
  }
  // IC：入口と出口の両方（2026-12-14 開発者の希望：最低でも入口と出口が見える所で出題する）
  const framePts = it => it.ramps ? it.ramps.map(g => g.xy) : placeable(it) ? [it.xy] : it.bbox;
  // 1地点を映すときの最小の幅。IC・JCT はランプの形が見える 200m 目盛りくらい（約 650m 幅）
  const spanOf = (it, base) => it.kind === "ic" ? 650 : base;
  function clampView() {
    view.mpp = Math.min(fitMpp * 1.8, Math.max(C.view.minMpp || 1.5, view.mpp)); // いちばん寄ったとき（1px あたりの m）
    view.cx = Math.min(bounds.x1, Math.max(bounds.x0, view.cx));
    view.cy = Math.min(bounds.y1, Math.max(bounds.y0, view.cy));
  }
  let rafPending = false;
  const appEl = $("app") || svg.parentNode;
  // 実際に描いている範囲（viewBox）。指で動かしている間は view と違い、差は transform で見せる
  const drawn = { cx: 0, cy: 0, mpp: 1 };
  let shifted = false, commitT = 0;
  // のりしろ：画面の上下左右に、それぞれ画面1枚ぶん（OVER 倍）余分に描いておく
  const OVER = 1;
  const padX = () => Math.round(W * OVER), padY = () => Math.round(H * OVER);
  function sizeMap() {
    const px = padX(), py = padY();
    Object.assign(svg.style, { left: -px + "px", top: -py + "px", right: "auto", bottom: "auto", width: W + 2 * px + "px", height: H + 2 * py + "px" });
  }
  // ---------- 下地の地図（地図エンジン MapLibre。2026-12-15 開発者「こちらの地図に差し替える前提で」） ----------
  //   道・建物・水・緑・町名などは MapLibre が描く（データ：../map2/tokyo.pmtiles。作り方は tools/build_tiles.py）。
  //   ゲームの印・文字・区の境界・駅のまわりの形（ホーム・地下の駅）は、今までどおり上の svg に描く。
  //   地図の動かし方はゲームのまま（view）で、MapLibre はそれに合わせるだけ（指の操作は受けない）。
  //   WebGL が使えない端末では、今までの地図（svg）のまま
  const ML_BASE = new URL("../map2/", location.href).href;
  const KX = P(1, 0)[0] - P(0, 0)[0], KY = P(0, 0)[1] - P(0, 1)[1]; // 経度・緯度1度あたりの m（ゲームの座標）
  let ml = null, mlKey = "", mlPending = null;
  // 下地の地図（MapLibre）が出している公園・学校などの名前（label の層）。同じ名前を、まわりの名前（drawNearNames）で重ねて出さない
  //   （2026-12-18：「荒川区少年サッカー場」が下地の2行の名前と重なって二重に見えた）
  let mlArea = new Set(), mlAreaRaw = [], mlPlaces = true;
  const ML_FILT = {};
  try {
    const el = $("ml");
    if (el && window.maplibregl && window.pmtiles && window.MAP2_STYLE && (!maplibregl.supported || maplibregl.supported() !== false)) {
      if (!window.__pmProto) { window.__pmProto = new pmtiles.Protocol(); maplibregl.addProtocol("pmtiles", window.__pmProto.tile); }
      const style = window.MAP2_STYLE(ML_BASE, { game: true });
      // 2026-12-19（再試遊）：道の名前のうち英字を含むもの（「丸の内 5th」「Yoyogi Pkwy.」）は出さない。
      //   地図のデータ（タイル）は作り直さず、表示の決まりで外す（日本の道の名前に英字は使わない）
      const noLatin = ["all", ..."abcdefghijklmnopqrstuvwxyz".split("").map(c => ["!", ["in", c, ["downcase", ["get", "n"]]]])];
      for (const l of style.layers) if (l.id === "road-name") l.filter = l.filter ? ["all", l.filter, noLatin] : noLatin;
      for (const l of style.layers) if (l.type === "symbol") ML_FILT[l.id] = l.filter || null;
      ml = new maplibregl.Map({
        container: el, style, interactive: false, attributionControl: false, fadeDuration: 150,
        center: [139.75, 35.68], zoom: 10, maxZoom: 22, minZoom: 0, renderWorldCopies: false,
        localIdeographFontFamily: '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", sans-serif',
      });
      ml.on("error", () => {}); // タイルが読めないなどは、その部分が出ないだけ
      ml.on("load", () => { if (mlPending) { const st = mlPending; mlPending = null; mlLabels(st); } });
      ml.on("idle", () => {
        let fs; try { fs = ml.querySourceFeatures("t", { sourceLayer: "label" }); } catch (e) { return; }
        const ns = new Set(fs.map(f => normN(f.properties && f.properties.n)).filter(Boolean));
        if (ns.size !== mlArea.size || [...ns].some(n => !mlArea.has(n))) { mlArea = ns; mlAreaRaw = [...new Set(fs.map(f => f.properties && f.properties.n).filter(Boolean))]; mlBldgWait = false; render(); }
        else if (mlBldgWait) { mlBldgWait = false; render(); }
      });
      // 2026-12-19（再試遊）：縮尺線の下に下地の地図の名前（五小入口の「武蔵野市立千川小学校」）が隠れていた。
      //   縮尺線と方位の丸の所に、見えない四角（40px）を並べた層をいちばん上に置き、ほかの名前がそこを避けるようにする
      ml.on("load", () => {
        try {
          mlEdge();
          ml.addImage("scale-block", { width: 40, height: 40, data: new Uint8Array(40 * 40 * 4) });
          ml.addSource("scale-block", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          ml.addLayer({ id: "scale-block", type: "symbol", source: "scale-block",
            layout: { "icon-image": "scale-block", "icon-allow-overlap": true, "icon-ignore-placement": false, "icon-rotation-alignment": "viewport", "icon-padding": 0 } });
          mlScaleKey = ""; mlScaleBlock();
        } catch (e) { /* 出せなければ、そのまま */ }
      });
      appEl0().classList.add("ml");
    }
  } catch (e) { ml = null; console.warn("MapLibre", e); }
  function appEl0() { return $("app") || svg.parentNode; }
  // 地図のデータ（map2/tokyo.pmtiles）の範囲：東経 139.50〜139.95（2026-12-21 に西を 139.55 から広げた。三鷹市・武蔵野市）・北緯 35.50〜35.83（tools/build_tiles.py）。
  //   範囲の外は紙の色で覆い、内側 5 段で少しずつ薄くして、端が直線で切れて見えないようにする。範囲の縁に淡い点線
  function mlEdge() {
    const W = 139.50, S0 = 35.50, E = 139.95, N = 35.83, K = 5, sx = 0.0011, sy = 0.0009;
    const box = (i) => { const x = i * sx, y = i * sy; return [[W + x, S0 + y], [E - x, S0 + y], [E - x, N - y], [W + x, N - y], [W + x, S0 + y]]; };
    const feats = [{ type: "Feature", properties: { o: 1 }, geometry: { type: "Polygon", coordinates: [[[100, 0], [180, 0], [180, 60], [100, 60], [100, 0]], box(0).slice().reverse()] } }];
    for (let i = 0; i < K; i++) feats.push({ type: "Feature", properties: { o: +(0.85 * (K - i) / K).toFixed(2) }, geometry: { type: "Polygon", coordinates: [box(i), box(i + 1).slice().reverse()] } });
    ml.addSource("edge", { type: "geojson", data: { type: "FeatureCollection", features: feats } });
    ml.addLayer({ id: "edge-fill", type: "fill", source: "edge", paint: { "fill-color": "#f1ebdd", "fill-opacity": ["get", "o"], "fill-antialias": false } });
    ml.addSource("edge-line", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: box(0) } } });
    ml.addLayer({ id: "edge-line", type: "line", source: "edge-line", paint: { "line-color": "#b9ab90", "line-width": 1, "line-dasharray": [3, 3], "line-opacity": 0.7 } });
  }
  // 地図のデータが読めない所（一部だけ読む Range に答えないサーバー・データを置いていない所・電波がなくてしまってもいない）では、
  //   今までの地図（svg）に戻す
  function mlOff() {
    if (!ml) return;
    try { ml.remove(); } catch (e) { /* そのまま */ }
    ml = null; mlKey = ""; ansPolyCache.clear(); appEl0().classList.remove("ml");
    for (const g of Object.values(NG)) g.textContent = "";
    nearDone.clear(); nearNameTiles.clear(); requestRender();
  }
  if (ml) fetch(ML_BASE + "tokyo.pmtiles", { headers: { Range: "bytes=0-15" } }).then(r => { if (r.status !== 206) mlOff(); }).catch(() => mlOff());
  // 今の表示範囲（view）に合わせる。ゲームの座標は経度・緯度をそのまま伸ばしたもの（東西は MapLibre と同じく経度に比例）なので、
  //   東西の縮尺をそろえる。南北のずれは 23区の中で 0.2% 以下（画面の端で 1px くらい）
  //   南北は、ゲームの座標（緯度1度＝KY m）と MapLibre（メルカトル）で 0.7% ほど縮み方が違う（画面の端で 3px くらい）。
  //   そこで MapLibre の絵を、地図の南北の向きにだけ f 倍する（#ml は画面より少し大きくしてあるので、縮めても端があかない）
  let mlTf = "", mlScaleKey = "";
  function mlScaleBlock() {
    const src = ml && ml.getSource && ml.getSource("scale-block");
    if (!src) return;
    const feats = [];
    if (scaleBox) {
      const r = ml.getContainer().getBoundingClientRect(), a = appEl0().getBoundingClientRect();
      const cy = scaleBox.y + scaleBox.h / 2;
      for (let x = scaleBox.x + 20; x < scaleBox.x + scaleBox.w + 20; x += 36) {
        const ll = ml.unproject([a.left + Math.min(x, scaleBox.x + scaleBox.w - 16) - r.left, a.top + cy - r.top]);
        feats.push({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [ll.lng, ll.lat] } });
      }
    }
    const key = feats.map(f => f.geometry.coordinates.map(v => v.toFixed(6)).join(",")).join(";");
    if (key === mlScaleKey) return;
    mlScaleKey = key;
    src.setData({ type: "FeatureCollection", features: feats });
  }
  function syncMl() {
    if (!ml) return;
    const [lon, lat] = unP([view.cx, view.cy]), deg = view.rot * 180 / Math.PI;
    ml.jumpTo({ center: [lon, lat], zoom: Math.log2(KX * 360 / (512 * view.mpp)), bearing: -deg });
    const f = (KY * Math.cos(lat * Math.PI / 180) / KX).toFixed(5);
    const tf = deg ? `rotate(${deg.toFixed(3)}deg) scaleY(${f}) rotate(${(-deg).toFixed(3)}deg)` : `scaleY(${f})`;
    if (tf !== mlTf) { mlTf = tf; ml.getContainer().style.transform = tf; }
    mlScaleBlock();
  }
  // 地図のデータ（約53MB）を端末にしまう（電波がない所でも地図が出るように。2026-12-15 開発者の希望）。
  //   遊ぶ用サイト（sw.js が動く所）だけ。しまったあとは sw.js がそこから返す。サイトのデータが新しくなったら（ETag が変わったら）しまい直す
  const mapStore = { st: "none" }; // none：しまっていない／saving：しまっている途中／ok：しまってある／fail
  async function saveMapData() {
    if (!ml || !window.caches || !/\.github\.io$/.test(location.hostname)) return;
    const url = ML_BASE + "tokyo.pmtiles";
    try {
      const c = await caches.open("tokyojin-map"), hit = await c.match(url);
      if (hit) mapStore.st = "ok";
      if (navigator.onLine === false) return;
      const h = await fetch(url, { method: "HEAD", cache: "no-store" });
      const et = h.headers.get("etag"), len = h.headers.get("content-length");
      if (hit && (et ? hit.headers.get("etag") === et : hit.headers.get("content-length") === len)) return;
      if (!hit) mapStore.st = "saving";
      const r = await fetch(url + "?dl=1", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      await c.put(url, r);
      mapStore.st = "ok";
    } catch (e) { if (mapStore.st !== "ok") mapStore.st = "fail"; }
    if (mode === "title") updateUI();
  }
  // 地図の名前（道・町名・公園など）を出すか・伏せるか。出題中は答え（と選択肢）の名前を含むものを伏せる（ゲームの nameOverlap と同じ考え方）
  const mlOrigVis = {};
  function mlLabels(st) {
    if (!ml) return;
    const key = JSON.stringify(st);
    if (key === mlKey) return;
    if (!ml.loaded() && !ml.getLayer("road-name")) { mlPending = st; return; } // スタイルを読み終えたら（下の load）
    mlKey = key;
    mlPlaces = !!st.places;
    const frags = new Set();
    for (const raw of st.hide) for (const v of new Set([raw, String(raw).normalize("NFKC")])) {
      const a = v.replace(/[\s・･]/g, ""); if (!a) continue;
      const k = /^[\x00-\x7f]+$/.test(a) ? Math.min(10, a.length) : Math.min(4, a.length);
      for (let i = 0; i + k <= a.length; i++) frags.add(a.slice(i, i + k));
    }
    const ex = st.exact || [];
    const hideF0 = frags.size ? ["!", ["any", ...[...frags].map(f => ["in", f, ["get", "n"]])]] : null;
    const hideE = ex.length ? ["!", ["in", ["get", "n"], ["literal", ex]]] : null;
    const hideF = hideF0 && hideE ? ["all", hideF0, hideE] : hideF0 || hideE;
    const set = (id, on) => {
      if (!ml.getLayer(id)) return;
      ml.setLayoutProperty(id, "visibility", on ? "visible" : "none");
      const base = ML_FILT[id], f = base && hideF ? ["all", base, hideF] : hideF || base;
      ml.setFilter(id, f || null);
    };
    set("road-name", st.roads);
    for (const id of ["place-quarter", "place-nbhd", "area-name"]) set(id, st.places);
    // そのほかの名前の層（駅・施設など）：順番ドリルでは全部消す（none）。元の見え方は最初に覚えておく
    for (const l of (ml.getStyle().layers || [])) {
      if (l.type !== "symbol" || l.id in ML_FILT || ["road-name", "place-quarter", "place-nbhd", "area-name"].includes(l.id)) continue;
      if (!(l.id in mlOrigVis)) mlOrigVis[l.id] = ml.getLayoutProperty(l.id, "visibility") || "visible";
      ml.setLayoutProperty(l.id, "visibility", st.none ? "none" : mlOrigVis[l.id]);
    }
  }

  function setViewBox() {
    const vw = (W + 2 * padX()) * view.mpp, vh = (H + 2 * padY()) * view.mpp;
    svg.setAttribute("viewBox", `${view.cx - vw / 2} ${view.cy - vh / 2} ${vw} ${vh}`);
    drawn.cx = view.cx; drawn.cy = view.cy; drawn.mpp = view.mpp;
    const rt = view.rot ? `rotate(${(view.rot * 180 / Math.PI).toFixed(3)}deg)` : "";
    if (shifted || svg.style.transform !== rt) { svg.style.transform = rt; shifted = false; }
    syncMl();
    updNorth();
    layoutOv();
  }
  // 見た目のずれを本当の表示範囲に反映する（描き直しは縮尺が変わったときだけ）
  function commitView() {
    clearTimeout(commitT);
    if (!shifted) return;
    setViewBox();
    if (view.mpp !== renderedM) requestRender();
  }
  function applyView() {
    clampView();
    clearTimeout(commitT);
    setViewBox();
    updateScale();
    requestRender();
  }
  // 縮尺（90〜180pxになるきりのよい長さ）。地図は北が上
  const scaleEl = $("scale");
  const topEl = $("top");
  // 問題中の「メニュー」：下のボタンの列から、上の帯のすぐ下の右端へ（2026-12-15。下の列を「解説・地図・知ってる」だけに）
  const menuBtnEl = document.createElement("button");
  menuBtnEl.id = "menubtn"; menuBtnEl.type = "button"; menuBtnEl.setAttribute("aria-label", "中断する"); menuBtnEl.title = "中断する";
  // 2026-12-18：アイコンだけ（文字は外した）。押せる範囲は 40px 四方。ハンバーガーから「×」に変えた（開発者の希望。押すと「中断しますか？」）
  menuBtnEl.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`; menuBtnEl.hidden = true;
  menuBtnEl.addEventListener("click", () => askQuit());
  (topEl ? topEl.parentNode : document.body).appendChild(menuBtnEl);
  // 報告（答えのあと、上の帯の右上の旗。2026-12-20 開発者の希望：Duolingo のように答えのあとに報告できる）
  const flagBtnEl = document.createElement("button");
  flagBtnEl.id = "flagbtn"; flagBtnEl.type = "button"; flagBtnEl.setAttribute("aria-label", "この問題を報告する"); flagBtnEl.title = "報告";
  flagBtnEl.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 21V3.5"/><path class="fl" d="M5.5 4.2c2.6-1.5 4.7-.2 6.7.6 2 .8 3.8 1 6.3-.2v8.6c-2.5 1.2-4.3 1-6.3.2-2-.8-4.1-2.1-6.7-.6z"/></svg>`; flagBtnEl.hidden = true;
  flagBtnEl.addEventListener("click", () => askReport());
  (topEl ? topEl.parentNode : document.body).appendChild(flagBtnEl);
  // 2026-12-18：「×」は上の帯の左上、問題文の1行目の高さに（地図の上に浮かせない。位置は main.css）
  const placeScale = () => {
    if (scaleEl && topEl) { const y = Math.round(topEl.getBoundingClientRect().bottom + 8) + "px"; scaleEl.style.top = y; }
  };
  if (window.ResizeObserver && topEl) new ResizeObserver(placeScale).observe(topEl);
  // 縮尺の線と方位の丸の範囲（#app の中の px）。地図の文字をここに出さない（layoutOv）。毎コマ測ると重いので、ここで見積もる
  function updateScale() {
    if (!scaleEl) return;
    const L = [10, 20, 30, 50, 100, 200, 250, 500, 1000, 2000, 3000, 5000, 10000, 20000].find(l => l / view.mpp >= 90) || 20000;
    scaleBox = mode === "play" || mode === "test" ? { x: 12, y: parseFloat(scaleEl.style.top) || 128, w: 32 + 10 + L / view.mpp, h: 34 } : null;
    scaleEl.querySelector(".sb i").style.width = (L / view.mpp).toFixed(0) + "px";
    scaleEl.querySelector(".sb span").textContent = fmt(L);
    scaleEl.style.display = mode === "play" || mode === "test" ? "" : "none";
    if (ml) mlScaleBlock();
    updHome();
  }
  // 「出題位置に戻る」は、地図を出題位置から動かしたときだけ出す（2026-12-14 開発者の希望：答えたあとのボタンを減らす）
  function updHome() {
    const b = document.querySelector("#bar > button.home");
    if (!b || camTween) return;
    const h = q && q.home;
    const hh = rotTarget(h), away = !!h && (Math.hypot(view.cx - hh.cx, view.cy - hh.cy) / view.mpp > 60 || Math.abs(Math.log(view.mpp / h.mpp)) > Math.log(1.3));
    if (b.classList.contains("away") !== away) b.classList.toggle("away", away);
  }
  function requestRender() { if (!rafPending) { rafPending = true; requestAnimationFrame(() => { rafPending = false; render(); }); } }
  // 指やホイールでの移動：表示範囲だけ変える（印や文字の大きさは縮尺に合わせて描くので、縮尺が変わったときだけ描き直す）
  let renderedM = 0;
  function moveView() {
    clampView();
    shiftView();
    // のりしろを使い切りそう・大きく拡大したときだけ、その場でそろえる
    if (needCommit()) commitView();
    else if (!ptrs.size && drawn.mpp !== view.mpp) { clearTimeout(commitT); commitT = setTimeout(commitView, 200); } // ホイールでの拡大縮小
  }
  // 描いてある絵を transform でずらして、今の表示範囲に見せる（描き直しはしない）
  let shiftK = 1, shiftX = 0, shiftY = 0;
  function shiftView() {
    shiftK = drawn.mpp / view.mpp;
    // 見た目＝rotate(rot)·translate(ずらし)·scale(k)。ずらしは回す前の地図の向きで測る（地図の座標の差をそのまま px に）
    shiftX = (drawn.cx - view.cx) / view.mpp; shiftY = (drawn.cy - view.cy) / view.mpp;
    svg.style.transform = (view.rot ? `rotate(${(view.rot * 180 / Math.PI).toFixed(3)}deg) ` : "") + `translate(${shiftX}px, ${shiftY}px) scale(${shiftK})`;
    shifted = true;
    syncMl();
    updNorth();
    updateScale();
    updFade(view.mpp);
    // 指で寄っている途中で、まわりの地図を描く縮尺に入ったら、その場で描く（描かないまま濃くなって、離したときに急に出ないように）
    if (view.mpp < NEAR_IN[0] && renderedM >= NEAR_IN[0]) { clearTimeout(commitT); commitT = setTimeout(commitView, 0); }
    layoutOv();
  }
  function needCommit() {
    // 画面の端が、描いてある範囲の端にどれだけ近いか（のりしろの残り）
    //   回しているとき：画面の四隅（1割増し）を、描いてある絵の向きに戻して比べる
    const hw = (W / 2 + padX()) * shiftK, hh = (H / 2 + padY()) * shiftK;
    if (shiftK > 2.5) return true;
    const c = Math.cos(view.rot), s = Math.sin(view.rot);
    for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const px = x * W * 0.6, py = y * H * 0.6, ux = px * c + py * s - shiftX, uy = -px * s + py * c - shiftY;
      if (Math.abs(ux) > hw || Math.abs(uy) > hh) return true;
    }
    return false;
  }
  function animateView(to, dur) {
    camTween = { from: { ...view }, to: rotTarget(to), orig: to, start: performance.now(), dur: dur || 600 };
    const tw = camTween;
    const step = () => {
      if (camTween !== tw) return;
      const p = Math.min(1, (performance.now() - camTween.start) / camTween.dur), e = ease(p);
      const f = camTween.from, t = camTween.to;
      view.cx = f.cx + (t.cx - f.cx) * e; view.cy = f.cy + (t.cy - f.cy) * e;
      view.mpp = Math.exp(Math.log(f.mpp) + (Math.log(t.mpp) - Math.log(f.mpp)) * e);
      if (p < 1) { clampView(); shiftView(); if (needCommit()) commitView(); requestAnimationFrame(step); }
      else { camTween = null; applyView(); }
    };
    requestAnimationFrame(step);
  }
  const mapRect = () => appEl.getBoundingClientRect();
  const screenToWorld = (sx, sy) => {
    const rc = mapRect();
    const [ux, uy] = unrot(sx - rc.left - W / 2, sy - rc.top - H / 2, view.mpp);
    return [view.cx + ux, view.cy + uy];
  };
  const worldToScreen = (x, y) => {
    const rc = mapRect();
    const dx = (x - view.cx) / view.mpp, dy = (y - view.cy) / view.mpp, c = Math.cos(view.rot), s = Math.sin(view.rot);
    return [dx * c - dy * s + W / 2 + rc.left, dx * s + dy * c + H / 2 + rc.top];
  };
  function zoomAt(sx, sy, f) {
    const [wx, wy] = screenToWorld(sx, sy), rc = mapRect();
    view.mpp *= f; clampView();
    Object.assign(view, centerAt(wx, wy, sx - rc.left, sy - rc.top, view.mpp));
    moveView();
  }
  // ダブルタップ：その場所を指の下に置いたまま、なめらかに2倍に寄る（Google マップのように。2026-12-21 開発者の希望）
  function zoomAnim(sx, sy, f, dur) {
    const [wx, wy] = screenToWorld(sx, sy), rc = mapRect(), m0 = view.mpp;
    const m1 = Math.min(fitMpp * 1.8, Math.max(C.view.minMpp || 1.5, m0 * f));
    if (Math.abs(Math.log(m1 / m0)) < 0.01) return;
    const tw = { orig: null }, t0 = performance.now(); camTween = tw;
    const step = () => {
      if (camTween !== tw) return;
      const p = Math.min(1, (performance.now() - t0) / dur), e = ease(p);
      view.mpp = Math.exp(Math.log(m0) + (Math.log(m1) - Math.log(m0)) * e);
      Object.assign(view, centerAt(wx, wy, sx - rc.left, sy - rc.top, view.mpp));
      clampView();
      if (p < 1) { shiftView(); if (needCommit()) commitView(); requestAnimationFrame(step); }
      else { camTween = null; applyView(); }
    };
    requestAnimationFrame(step);
  }
  function onResize() {
    const first = !W, oldH = H, oldW = W;
    W = appEl.clientWidth || svg.clientWidth; H = appEl.clientHeight || svg.clientHeight;
    // 高さだけ変わったとき（キーボードの出し入れ）は、地図の上の端をそのままにする（地図が跳ねない）
    if (!first && W === oldW && H !== oldH) { const [ux, uy] = unrot(0, (H - oldH) / 2, view.mpp); view.cx += ux; view.cy += uy; }
    sizeMap();
    if (ml) ml.resize();
    if (first) Object.assign(view, fitAll()); else fitAll();
    applyView();
  }
  window.addEventListener("resize", onResize);
  // iPhone：キーボードが出ると画面全体が押し上げられ、上の設問と地図の目印が見えなくなる。
  // そこで画面（#app）を「キーボードの上の見えている範囲」に合わせる（押し上げを打ち消す）。上の設問はそのまま、
  // 入力欄はキーボードのすぐ上に来て低く詰まり（main.css の #app.kb）、地図と目印だけが、設問と入力欄のあいだの真ん中へ寄る。
  // 見分け方：Safari ではキーボードが出ると window.innerHeight も縮むので使わない。見えている高さ（visualViewport）の最大と比べる
  const vv = window.visualViewport;
  // barShift：入力欄がこれから上がる量（キーボードが出きったあとの位置で考えるため）
  function askTarget(barShift) {
    if (!q || q.kind !== "input" || q.answered || !q.home) return null;
    const h = q.home, fx = h.cx, fy = h.cy + ((PAD_TOP - PAD_BOT) / 2) * h.mpp;
    const rc = appEl.getBoundingClientRect();
    const t = topEl ? topEl.getBoundingClientRect().bottom - rc.top : 0;
    const barEl = $("bar"), b = (barEl ? barEl.getBoundingClientRect().top - rc.top : H) - (barShift || 0);
    const mid = b > t + 40 ? (t + b) / 2 : H / 2;
    return { ...centerAt(fx, fy, W / 2, mid, view.mpp), raw: true };
  }
  // iPhone に押し上げさせない：入力欄に入った瞬間だけ、入力欄を画面のずっと上へ動かしておく。
  // iPhone は「入力欄が見えるように」ページを動かそうとするが、上の端より上へは動かせないので、押し上げが起きない。
  // 次のフレームで元に戻す（見た目には出ない）。押し上げとその打ち消しがぶつかって画面が跳ねるのを防ぐ
  // こちらから入力欄に入ったとき（問題が出たとき）は、iPhone はキーボードを出さない。そのあと指でタップしても
  // 「入力欄に入った瞬間」が来ないので、下の仕組みが働かず押し上げが起きていた（初回だけ大きくずれる）。
  // そこで、すでに入っている入力欄を指で触ったら、いったん外す。タップでもう一度入るので、下の仕組みが働く
  if (navigator.maxTouchPoints > 0) document.addEventListener("touchstart", e => {
    const el = e.target;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") && document.activeElement === el && !appEl.classList.contains("kb")) el.blur();
  }, { capture: true, passive: true });
  // 画面の入れ物（#app）は、はみ出しを隠しているだけで、ブラウザが入力欄を見せようとすると中身をスクロールさせてしまう
  // （上の問題文が画面の上にはみ出していた）。中身は動かさない決まりなので、スクロールしたらすぐ戻す
  appEl.addEventListener("scroll", () => { if (appEl.scrollTop || appEl.scrollLeft) { appEl.scrollTop = 0; appEl.scrollLeft = 0; } });
  if (navigator.maxTouchPoints > 0) document.addEventListener("focusin", e => {
    const el = e.target;
    if (!el || (el.tagName !== "INPUT" && el.tagName !== "TEXTAREA")) return;
    el.style.transform = "translateY(-100000px)";
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transform = ""; }));
  });
  // キーボードと一緒に動かす：iPhone は「見えている高さ」をキーボードが動き出した瞬間に最終の値にするが、
  // キーボード自体は約0.3秒かけて、初めが速く終わりがゆっくりの動き（イーズアウト）で上がってくる。
  // そこで入力欄（#bar）を transform で同じ時間・同じ動き方で上げ、地図と目印も同じ進み方で寄せる。
  // 動き終わってから #app の高さを本当に変える（地図の上の端は動かさないので、見た目は変わらない）
  // KB_LEAD：知らせが届くのはキーボードが動き出して1コマほどあと（実機の画面録画で測った）なので、その分先から始める
  const KB_MS = 300, KB_LEAD = 17, kbEase = p => 1 - Math.pow(1 - p, 4);
  if (vv) {
    let vvMaxH = vv.height, kbOn = false, anim = null;
    const barEl = $("bar");
    const settle = () => { // 押し上げが起きていたら打ち消し、#app を見えている範囲に合わせる
      if (!kbOn) return;
      if (window.scrollY) window.scrollTo(0, 0);
      const cur = parseFloat(appEl.style.top) || 0, off = appEl.getBoundingClientRect().top - vv.offsetTop;
      const top = Math.round(cur - off) + "px", hh = Math.round(vv.height) + "px";
      if (appEl.style.top !== top || appEl.style.height !== hh) { Object.assign(appEl.style, { top, height: hh, bottom: "auto" }); onResize(); }
    };
    const run = a => {
      if (anim !== a) return; // 途中で次の動きに替わった
      const p = Math.min(1, (performance.now() - a.t0) / KB_MS), e = kbEase(p);
      barEl.style.transform = `translateY(${a.from + (a.to - a.from) * e}px)`;
      if (a.v0 && !ptrs.size) { view.cx = a.v0.cx + (a.v1.cx - a.v0.cx) * e; view.cy = a.v0.cy + (a.v1.cy - a.v0.cy) * e; moveView(); }
      if (p < 1) { requestAnimationFrame(() => run(a)); return; }
      anim = null; barEl.style.transform = "";
      settle(); commitView();
    };
    const onVV = () => {
      vvMaxH = Math.max(vvMaxH, vv.height);
      const kb = Math.abs(vv.scale - 1) < 0.01 && vvMaxH - vv.height > 80;
      if (kb === kbOn) { if (kb && !anim) settle(); return; }
      kbOn = kb;
      // 地図が動いている途中なら、止めっぱなしにしない（2026-12-14：名前の入力のあとの問題で、キーボードが引っ込んだ瞬間に
      // 出題位置への移動が止まり、IC が画面の端に出ていた）。入力欄に合わせて動かさないときは、あとで動きを続ける
      const tw = camTween;
      camTween = null;
      // 入力欄の今の位置（画面上）を覚えておき、並びを変えたあとの位置との差から動かし始める（跳ねない。動いている途中でも）
      const before = barEl.getBoundingClientRect().top;
      anim = null; barEl.style.transform = "";
      let to;
      if (kb) { // 出る：#app はまだ全体の高さのまま、入力欄を上げていく
        appEl.classList.add("kb");
        to = -(H - vv.height);
      } else { // 引っ込む：#app を先に全体の高さに戻し、入力欄を下げていく
        appEl.classList.remove("kb");
        Object.assign(appEl.style, { top: "", height: "", bottom: "" });
        onResize();
        to = 0;
      }
      const from = before - barEl.getBoundingClientRect().top;
      const tgt = askTarget(-to); // 動き終わったときの入力欄の位置で、目印の行き先を決める
      anim = { t0: performance.now() - KB_LEAD, from, to, v0: tgt ? { cx: view.cx, cy: view.cy } : null, v1: tgt };
      barEl.style.transform = `translateY(${from}px)`;
      const a = anim; requestAnimationFrame(() => run(a));
      if (!tgt && tw && tw.orig) {
        let to = tw.orig;
        // まだ答えていない問題の出題位置なら、広くなった画面に合わせて出し直す（置く問題は初期ピンがあるのでそのまま）
        if (q && q.home === tw.orig && !q.answered && q.kind !== "place") to = q.home = homeFor(q);
        animateView(to, 450);
      }
    };
    vv.addEventListener("resize", onVV);
    vv.addEventListener("scroll", onVV);
    window.addEventListener("scroll", () => { if (kbOn && !anim) settle(); });
  }

  // ---------- 地図の操作（ピンのドラッグつき） ----------
  // 2本指で回し始める角度（指を結ぶ線の向きの変わり）。拡大縮小だけのつもりで回ってしまわないように
  const ROT_START = 12 * Math.PI / 180;
  // 回し具合を -180〜180度に。北から 3度以内なら北に吸い付ける
  const normRot = r => { r = Math.atan2(Math.sin(r), Math.cos(r)); return Math.abs(r) < 3 * Math.PI / 180 ? 0 : r; };
  // 方位の印（N）：地図と一緒に回す。回しているときは押すと北が上に戻る
  function updNorth() {
    const northEl = document.querySelector("#scale .north");
    if (!northEl) return;
    const t = view.rot ? `rotate(${(view.rot * 180 / Math.PI).toFixed(1)}deg)` : "";
    if (northEl.style.transform !== t) { northEl.style.transform = t; northEl.classList.toggle("rotated", !!view.rot); }
  }
  function resetRot() {
    if (!view.rot) return;
    camTween = null;
    const r0 = view.rot, t0 = performance.now(), tw = {};
    rotTween = tw;
    const step = () => {
      if (rotTween !== tw) return;
      const p = Math.min(1, (performance.now() - t0) / 350), e = ease(p);
      view.rot = r0 * (1 - e);
      if (p < 1) { shiftView(); if (needCommit()) commitView(); requestAnimationFrame(step); }
      else { view.rot = 0; rotTween = null; applyView(); }
    };
    requestAnimationFrame(step);
  }
  let rotTween = null;
  { const el = document.querySelector("#scale .north"); if (el) el.addEventListener("click", resetRot); }
  const ptrs = new Map();
  let gesture = null, lastTap = null;
  const placing = () => mode === "play" && q && (q.kind === "place" || q.kind === "addr") && !q.answered;
  svg.addEventListener("pointerdown", e => {
    camTween = null; rotTween = null; clearTimeout(commitT);
    svg.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) {
      // 置く問題：ピンの近く（指で30px以内）を押したら、ピンをつかむ
      if (placing() && pin) {
        const [px, py] = worldToScreen(pin[0], pin[1]);
        // 2026-12-22（Codex のレビュー 2）：触れた時点では仮につかむだけ。指が動いたらドラッグ、動かずに離したらタップ（ダブルタップで寄れるように）
        if (Math.hypot(px - e.clientX, py - e.clientY) < 30) { gesture = { type: "pintap", x0: e.clientX, y0: e.clientY, ox: pin[0] - screenToWorld(e.clientX, e.clientY)[0], oy: pin[1] - screenToWorld(e.clientX, e.clientY)[1] }; return; }
      }
      // パソコン：Ctrl（Mac は command）を押しながらドラッグで地図を回す（画面の中心のまわり。横に動かした量で回す）
      if (e.pointerType === "mouse" && (e.ctrlKey || e.metaKey)) { gesture = { type: "rot", x0: e.clientX, rot0: view.rot }; svg.classList.add("dragging"); return; }
      gesture = { type: "tap", x0: e.clientX, y0: e.clientY, cx0: view.cx, cy0: view.cy };
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      // 2本指：広げる・つまむで拡大縮小。指を結ぶ線の向きが ROT_START 以上変わったら（片方の指を置いたまま、もう片方をはらう など）回し始める
      gesture = { type: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y), a0: Math.atan2(b.y - a.y, b.x - a.x), mpp0: view.mpp, rot0: view.rot, rotOn: false, w: screenToWorld((a.x + b.x) / 2, (a.y + b.y) / 2) };
    }
  });
  svg.addEventListener("pointermove", e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesture) return;
    if (gesture.type === "pintap" && Math.hypot(e.clientX - gesture.x0, e.clientY - gesture.y0) > 5) gesture.type = "drag";
    if (gesture.type === "drag") {
      const [wx, wy] = screenToWorld(e.clientX, e.clientY);
      pin = [wx + gesture.ox, wy + gesture.oy]; q.moved = true; requestRender(); return;
    }
    if (gesture.type === "tap" || gesture.type === "pan") {
      const dx = e.clientX - gesture.x0, dy = e.clientY - gesture.y0;
      if (gesture.type === "tap" && Math.hypot(dx, dy) > 5) { gesture.type = "pan"; if (e.pointerType === "mouse") svg.classList.add("dragging"); }
      if (gesture.type === "pan") { const [ux, uy] = unrot(dx, dy, view.mpp); view.cx = gesture.cx0 - ux; view.cy = gesture.cy0 - uy; moveView(); }
    } else if (gesture.type === "rot") {
      view.rot = normRot(gesture.rot0 + (e.clientX - gesture.x0) * 0.006);
      moveView();
    } else if (gesture.type === "pinch" && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const rc = mapRect(), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      let da = Math.atan2(b.y - a.y, b.x - a.x) - gesture.a0;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (!gesture.rotOn && Math.abs(da) > ROT_START) { gesture.rotOn = true; gesture.aOff = Math.sign(da) * ROT_START; }
      if (gesture.rotOn) view.rot = normRot(gesture.rot0 + da - gesture.aOff);
      view.mpp = gesture.mpp0 * gesture.d0 / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
      clampView();
      Object.assign(view, centerAt(gesture.w[0], gesture.w[1], mx - rc.left, my - rc.top, view.mpp));
      moveView();
    }
  });
  function endPointer(e) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (gesture && gesture.type === "drag" && ptrs.size === 0) updateUI();
    // ダブルタップ（0.3秒以内に、ほぼ同じ所をもう1度）で寄る
    if (gesture && gesture.type === "pintap") gesture.type = "tap";
    if (gesture && gesture.type === "tap" && ptrs.size === 0 && e.type === "pointerup") {
      const now = performance.now(), lt = lastTap;
      if (lt && now - lt.t < 300 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 40) { lastTap = null; zoomAnim(e.clientX, e.clientY, 0.5, 280); }
      else lastTap = { t: now, x: e.clientX, y: e.clientY };
    } else if (ptrs.size === 0) lastTap = null;
    if (gesture && gesture.type === "tap" && ptrs.size === 0 && e.type === "pointerup" && placing()) {
      pin = screenToWorld(e.clientX, e.clientY); q.moved = true; // タップで置き直し
      render(); updateUI();
    }
    if (ptrs.size === 0) {
      gesture = null; if (e.pointerType === "mouse") svg.classList.remove("dragging");
      if (shifted && drawn.mpp !== view.mpp) commitView();
      else if (shifted && (Math.abs(shiftX) > padX() / 2 || Math.abs(shiftY) > padY() / 2)) { clearTimeout(commitT); commitT = setTimeout(commitView, 350); }
      if (view.mpp !== renderedM) requestRender();
    }
    else if (gesture && gesture.type === "pinch") gesture = { type: "done" };
  }
  svg.addEventListener("pointerup", endPointer);
  svg.addEventListener("contextmenu", e => { if (e.ctrlKey) e.preventDefault(); }); // Mac の Ctrl＋クリック（右クリックのメニュー）を出さない
  svg.addEventListener("pointercancel", endPointer);
  svg.addEventListener("wheel", e => { e.preventDefault(); camTween = null; zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * 0.0015)); }, { passive: false });
  // 横に並べてスマホでは指で左右に送る所（区の進み具合など）：パソコンでは縦のマウスホイールで左右に動かす。
  //   端まで行ったら、そのまま外側（画面の縦）のスクロールに渡す
  document.addEventListener("wheel", e => {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; // 横の操作（トラックパッド）と拡大はそのまま
    if (e.target instanceof SVGElement) return; // 地図の上は、拡大縮小（上の svg の処理）だけ
    for (let el = e.target; el && el !== document.body; el = el.parentElement) {
      if (!(el instanceof HTMLElement) || el.scrollWidth <= el.clientWidth + 1) continue;
      const ox = getComputedStyle(el).overflowX;
      if (ox !== "auto" && ox !== "scroll") continue;
      const dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * el.clientWidth : e.deltaY;
      const max = el.scrollWidth - el.clientWidth;
      if ((dy > 0 && el.scrollLeft >= max - 1) || (dy < 0 && el.scrollLeft <= 0)) return;
      e.preventDefault(); el.scrollLeft += dy; return;
    }
  }, { passive: false });

  // ---------- 描画 ----------
  const reg = new Map();
  let touched = new Set();
  function E(key, tag, attrs, parent, text) {
    let e = reg.get(key);
    if (!e || e.parentNode !== parent) {
      if (e) e.remove();
      e = document.createElementNS(NS, tag);
      parent.appendChild(e); reg.set(key, e);
      if (fresh.has(key)) { e.classList.add("bloom"); fresh.delete(key); }
    }
    for (const k in attrs) {
      if (k === "class") e.setAttribute("class", attrs[k] + (e.classList.contains("bloom") ? " bloom" : ""));
      else e.setAttribute(k, attrs[k]);
    }
    if (text !== undefined && e.textContent !== text) e.textContent = text;
    touched.add(key);
    return e;
  }
  const diamond = (x, y, k) => `${x},${y - k} ${x + k},${y} ${x},${y + k} ${x - k},${y}`;
  const hexa = (x, y, k) => [0, 1, 2, 3, 4, 5].map(i => { const t = Math.PI / 3 * i; return `${(x + k * Math.cos(t)).toFixed(2)},${(y + k * Math.sin(t)).toFixed(2)}`; }).join(" ");
  const tri = (x, y, k) => `${x},${y - k * 1.15} ${x + k},${y + k * 0.6} ${x - k},${y + k * 0.6}`;
  function placeNames(xy, grid, max, gap, avoid, skip) {
    const by = new Map();
    grid.near(xy[0], xy[1], 700, v => {
      const p = v.l.pts[v.i], d = Math.hypot(p[0] - xy[0], p[1] - xy[1]);
      if (d > 700) return;
      const name = BASE.names[v.n];
      if (skip.has(name)) return;
      if (!by.has(name)) by.set(name, []);
      by.get(name).push({ name, score: Math.abs(d - 260), l: v.l, i: v.i, x: p[0], y: p[1] });
    });
    const groups = [...by.values()].map(c => c.sort((a, b) => a.score - b.score)).sort((a, b) => a[0].score - b[0].score);
    const placed = [];
    for (const cands of groups) {
      if (placed.length >= max) break;
      const o = cands.find(o => !placed.some(p => Math.hypot(p.x - o.x, p.y - o.y) < gap) && !avoid.some(p => Math.hypot(p.x - o.x, p.y - o.y) < 160));
      if (o) placed.push(o);
    }
    return placed.map(o => {
      const a = o.l.pts[Math.max(0, o.i - 1)], b = o.l.pts[Math.min(o.l.pts.length - 1, o.i + 1)];
      let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      return { name: o.name, x: o.x, y: o.y, ang };
    });
  }
  // いちばん近い名前のある道（出口の「面する通り」が出典にないとき、地図データから計算して出す）
  function nearestRoad(xy, max) {
    let best = null;
    for (const g of [nameGrid, minorGrid]) g.near(xy[0], xy[1], max + 300, v => {
      const pts = v.l.pts;
      for (const j of [v.i - 1, v.i]) {
        if (j < 0 || j + 1 >= pts.length) continue;
        const a = pts[j], b = pts[j + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
        const u = L ? Math.max(0, Math.min(1, ((xy[0] - a[0]) * dx + (xy[1] - a[1]) * dy) / L)) : 0;
        const d = Math.hypot(a[0] + u * dx - xy[0], a[1] + u * dy - xy[1]);
        if (d <= max && (!best || d < best.d)) best = { name: BASE.names[v.n], d };
      }
    });
    return best;
  }
  const nameCache = new Map();
  function nearNames(it) {
    if (!nameCache.has(it.id)) nameCache.set(it.id, placeNames(it.xy, nameGrid, 8, 250, [], new Set()));
    return nameCache.get(it.id);
  }
  function nearMinorNames(it, wide) {
    const k = it.id + (wide ? "|w" : "|n");
    if (!nameCache.has(k)) {
      const major = nearNames(it), skip = new Set();
      for (const o of major) { skip.add(o.name); skip.add(o.name + "り"); skip.add(o.name.replace(/り$/, "")); }
      nameCache.set(k, wide ? placeNames(it.xy, minorGrid, 5, 300, major, skip) : placeNames(it.xy, minorGrid, 10, 160, major, skip));
    }
    return nameCache.get(k);
  }
  // 通りの名前を、線に沿って数か所に出す（答え合わせのあと）
  function roadLabelSpots(it, n) {
    const out = [], pts = it.pts, step = Math.max(1, Math.floor(pts.length / (n + 1)));
    for (let i = step; i < pts.length - 1 && out.length < n; i += step) {
      const a = pts[i - 1], b = pts[i + 1];
      let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      out.push({ x: pts[i][0], y: pts[i][1], ang });
    }
    return out;
  }


  // ---------- 地図の上の文字と印（画面の大きさで描く層） ----------
  // 文字と印は、地図の絵（#map、拡大・縮小の途中は transform で伸び縮みさせている）とは別の層（#ov）に、画面のピクセルで描く。
  // 位置だけを毎コマ「地図上の点 → 画面の点」で置き直すので、拡大・縮小の途中も文字の大きさは変わらない（Google マップと同じ。2026-12-08 開発者の希望）。
  // 文字どうしが重なるときは、大事なもの（prio が小さいもの）を先に置き、重なる文字は隠す。
  // 文字ごとに「この縮尺より寄ったら出す」（maxM：1px あたりの m）を持たせ、出る・隠れるときはふわっと（main.css の #ov .ov）
  // 層が index.html に無いとき（公開の途中で古い index.html と新しい game.js が混ざったときなど）は、ここで作る
  if (!$("ov")) svg.insertAdjacentHTML("afterend", '<svg id="ov" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none"><defs><filter id="mk-sh" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="0" dy="1.2" stdDeviation="1.6" flood-color="#2a2118" flood-opacity="0.4"/></filter></defs><g id="ov-marks"></g><g id="ov-labels"></g></svg>');
  const OVM = $("ov-marks"), OVL = $("ov-labels");
  // 2026-12-18：駅の印は電車のアイコン（Google マップのような角丸の札）。交差点の名前は白い四角の札に入れる（札の層は文字の下）
  if (!$("ic-train")) {
    const ovs = OVL.ownerSVGElement;
    let defs = ovs.querySelector("defs"); if (!defs) { defs = document.createElementNS(NS, "defs"); ovs.insertBefore(defs, ovs.firstChild); }
    defs.insertAdjacentHTML("beforeend", '<symbol id="ic-train" viewBox="0 0 24 24"><rect x="0.9" y="0.9" width="22.2" height="22.2" rx="6" fill="#3d4654" stroke="#fff" stroke-width="1.8"/><path fill="#fff" d="M8.4 4.6h7.2a2.6 2.6 0 0 1 2.6 2.6v7.6a2.2 2.2 0 0 1-2.2 2.2H8a2.2 2.2 0 0 1-2.2-2.2V7.2a2.6 2.6 0 0 1 2.6-2.6z"/><rect x="7.6" y="7" width="8.8" height="4.2" rx="1" fill="#3d4654"/><circle cx="9" cy="14.2" r="1.1" fill="#3d4654"/><circle cx="15" cy="14.2" r="1.1" fill="#3d4654"/><path d="M9 17.4l-2 2.8M15 17.4l2 2.8" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/></symbol>');
  }
  const OVB = OVL.parentNode.insertBefore(document.createElementNS(NS, "g"), OVL); OVB.id = "ov-boxes";
  const ovReg = new Map();
  let ovTouched = new Set(), ovSeq = 0, bornN = 0;
  // key ごとに1つ。(wx, wy) は地図上の点、attrs はその点を原点にしたピクセル
  function O(key, wx, wy, layer, tag, attrs, text, opt) {
    let r = ovReg.get(key);
    if (!r || r.layer !== layer || r.tag !== tag) {
      if (r) r.g.remove();
      const g = document.createElementNS(NS, "g"), el = document.createElementNS(NS, tag);
      g.setAttribute("class", "ov off"); g.appendChild(el); layer.appendChild(g);
      r = { g, el, layer, tag, on: false, born: true }; bornN++;
      ovReg.set(key, r);
    }
    for (const k in attrs) r.el.setAttribute(k, attrs[k]);
    if (text !== undefined && r.el.textContent !== text) { r.el.textContent = text; r.tw = 0; }
    Object.assign(r, { wx, wy, ang: 0, prio: 4, maxM: Infinity, lab: null, obst: 0, seq: ovSeq++ }, opt);
    ovTouched.add(key);
    return r.el;
  }
  // 文字。o：dx, dy（ずらし、px）、anchor、ang（傾き、度）、prio（0 は必ず出す）、maxM
  let labelGate = null; // 文字を出してよいか（キーで判定）。順番ドリルでは「sq:」の文字だけ（2026-12-21）
  function L(key, wx, wy, text, cls, size, o) {
    if (labelGate && !labelGate(key)) return;
    o = o || {};
    const anchor = o.anchor || "start", dx = o.dx || 0, dy = o.dy || 0;
    O(key, wx, wy, OVL, "text", { x: dx, y: dy, class: "label " + (cls || ""), "font-size": size, "text-anchor": anchor, "stroke-width": o.sw || 3.5 }, text,
      { ang: o.ang || 0, along: o.ang != null, prio: o.prio == null ? 4 : o.prio, maxM: o.maxM || Infinity, lab: { size, anchor, dx, dy }, lab0: { anchor, dx }, est: !!o.est });
    // 札（box）：文字の後ろに白い四角。出る・隠れるは文字と一緒（layoutOv）
    const r = ovReg.get(key);
    if (o.box) { O(key + ":bx", wx, wy, OVB, "rect", { rx: 2.5, class: "lbox " + (cls || "") }, undefined, { follow: true }); r.bx = ovReg.get(key + ":bx"); r.bxKey = null; }
    else r.bx = null;
  }
  // 重なりの判定：傾いた長方形どうし（分離軸）
  const obb = (x, y, a, hw, hh) => ({ x, y, c: Math.cos(a), s: Math.sin(a), hw, hh });
  function obbHit(A, B) {
    const dx = B.x - A.x, dy = B.y - A.y;
    for (const [nx, ny] of [[A.c, A.s], [-A.s, A.c], [B.c, B.s], [-B.s, B.c]]) {
      const ra = A.hw * Math.abs(nx * A.c + ny * A.s) + A.hh * Math.abs(-nx * A.s + ny * A.c);
      const rb = B.hw * Math.abs(nx * B.c + ny * B.s) + B.hh * Math.abs(-nx * B.s + ny * B.c);
      if (Math.abs(nx * dx + ny * dy) > ra + rb) return false;
    }
    return true;
  }
  // 文字の幅の見積もり（測ると画面の計算が走って重いので、数の多いまわりの名前はこれで）。全角1字＝1文字ぶん、半角は0.58
  const estW = (t, size) => { let w = 0; for (const ch of t) w += ch.charCodeAt(0) < 0x2000 ? 0.58 : 1; return w * size; };
  function labBox(r) {
    const l = r.lab;
    if (!r.tw) r.tw = r.est ? estW(r.el.textContent, l.size) : (r.el.getComputedTextLength && r.el.getComputedTextLength()) || r.el.textContent.length * l.size;
    const x0 = l.anchor === "middle" ? l.dx - r.tw / 2 : l.anchor === "end" ? l.dx - r.tw : l.dx;
    const lx = x0 + r.tw / 2, ly = l.dy - l.size * 0.33, a = (r.ea || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const px = r.bx ? 5 : 3, py = r.bx ? 4 : 2;
    return obb(r.sx + lx * c - ly * s, r.sy + lx * s + ly * c, a, r.tw / 2 + px, l.size * 0.62 + py);
  }
  function ovShow(r, on) {
    if (r.on !== on) { r.on = on; r.g.classList.toggle("off", !on); }
  }
  function layoutOv() {
    if (!W) return;
    const k = 1 / view.mpp, M = view.mpp, rc = Math.cos(view.rot), rs = Math.sin(view.rot), rdeg = view.rot * 180 / Math.PI;
    const labs = [];
    // 重なりの判定は、画面を 96px のます目に分けて、近くの枠とだけ比べる（文字が数百あっても軽く）
    const GC = 96, grid = new Map(); let stamp = 0;
    const span = b => { const ex = b.hw * Math.abs(b.c) + b.hh * Math.abs(b.s), ey = b.hw * Math.abs(b.s) + b.hh * Math.abs(b.c);
      return [Math.floor((b.x - ex) / GC), Math.floor((b.x + ex) / GC), Math.floor((b.y - ey) / GC), Math.floor((b.y + ey) / GC)]; };
    const boxes = {
      push(b) { const [i0, i1, j0, j1] = span(b); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const key = i * 4096 + j; let a = grid.get(key); if (!a) grid.set(key, a = []); a.push(b); } },
      some(f) { const [i0, i1, j0, j1] = span(this.q); stamp++;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const o of grid.get(i * 4096 + j) || []) { if (o.st === stamp) continue; o.st = stamp; if (f(o)) return true; }
        return false; },
    };
    // 画面からかなり外れた印・文字は、隠して位置も動かさない（2026-12-08）。大きく寄ると、出口などが画面の数千px外に並び、
    //   それを毎コマ動かすと（#ov ははみ出しを見せる svg なので）描く範囲が大きくなって、iPhone で動き出しが重くなっていた
    const FAR = 450;
    // 出たばかりの印・文字：いったん透明を確定させてから、ふわっと出す。確定は全部まとめて1回（1つずつ確定させると、
    //   寄って名前が数百出たときに、そのたびに画面全体の見た目を計算し直して、とても重かった。2026-12-14）
    if (bornN) { void getComputedStyle(OVL).opacity; for (const r of ovReg.values()) r.born = false; bornN = 0; }
    for (const r of ovReg.values()) {
      const ddx = (r.wx - view.cx) * k, ddy = (r.wy - view.cy) * k, sx = W / 2 + ddx * rc - ddy * rs, sy = H / 2 + ddx * rs + ddy * rc;
      if (sx < -FAR || sx > W + FAR || sy < -FAR || sy > H + FAR) { if (!r.hid) { r.hid = true; r.g.style.display = "none"; } continue; }
      if (r.hid) { r.hid = false; r.g.style.display = ""; }
      // 文字は立てたまま。道に沿う文字（ang あり）だけ、地図と一緒に回し、逆さにならないよう ±90度に収める
      let ea = r.along ? r.ang + rdeg : r.ang;
      if (r.along) { ea = ((ea % 360) + 540) % 360 - 180; if (ea > 90) ea -= 180; else if (ea < -90) ea += 180; }
      r.ea = ea;
      const tf = `translate(${sx.toFixed(1)},${sy.toFixed(1)})` + (ea ? ` rotate(${ea.toFixed(1)})` : "");
      if (r.tf !== tf) { r.g.setAttribute("transform", tf); r.tf = tf; }
      r.sx = sx; r.sy = sy;
      if (r.lab) { labs.push(r); continue; }
      if (r.follow) continue; // 文字の札：文字と一緒に出す
      const on = M < r.maxM;
      ovShow(r, on);
      if (on && r.obst) boxes.push(obb(sx, sy, 0, r.obst, r.obst));
    }
    labs.sort((a, b) => a.prio - b.prio || a.seq - b.seq);
    // 縮尺の線と方位の丸のまわりには、地図の文字を出さない（2026-12-19 スマホの試遊：縮尺の線が地名に重なった）
    if (scaleBox) boxes.push(obb(scaleBox.x + scaleBox.w / 2, scaleBox.y + scaleBox.h / 2, 0, scaleBox.w / 2 + 4, scaleBox.h / 2 + 3));
    for (const r of labs) {
      let on = M < r.maxM && r.sx > -400 && r.sx < W + 400 && r.sy > -200 && r.sy < H + 200;
      // 画面の端（2026-12-14）：点は画面の中なのに文字がはみ出すときは、文字を点の反対側へ回す（「都庁前」が左端で切れていた）
      //   2026-12-15：真ん中に置く文字（区・建物の名前など）を画面の内側へずらすのはやめた。地図を動かすと名前が画面の端に
      //   ついてくるように見えるため（開発者の希望）。まわりの地図の名前（建物・店・町名など）は反対側へ回すこともしない
      if (on && !r.ea && !r.est) {
        const l = r.lab, b0 = r.lab0;
        if (!r.tw) labBox(r);
        let anchor = b0.anchor, dx = b0.dx;
        if (anchor !== "middle" && r.sx >= 0 && r.sx <= W) {
          if (anchor === "start" && r.sx + dx + r.tw > W - 2) { anchor = "end"; dx = -dx; }
          else if (anchor === "end" && r.sx + dx - r.tw < 2) { anchor = "start"; dx = -dx; }
        }
        if (anchor !== l.anchor || dx !== l.dx) { l.anchor = anchor; l.dx = dx; r.el.setAttribute("text-anchor", anchor); r.el.setAttribute("x", dx); }
      }
      if (on) {
        const b = labBox(r);
        boxes.q = b;
        if (r.prio > 0 && boxes.some(o => obbHit(o, b))) on = false;
        else boxes.push(b);
      }
      ovShow(r, on);
      if (r.bx) {
        const l = r.lab, x0 = l.anchor === "middle" ? l.dx - r.tw / 2 : l.anchor === "end" ? l.dx - r.tw : l.dx;
        const kk = `${x0.toFixed(1)},${r.tw.toFixed(1)}`;
        if (r.bxKey !== kk) { r.bxKey = kk; Object.entries({ x: (x0 - 4).toFixed(1), y: (l.dy - l.size * 0.38 - (l.size + 6) / 2).toFixed(1), width: (r.tw + 8).toFixed(1), height: (l.size + 6).toFixed(1) }).forEach(([a, v]) => r.bx.el.setAttribute(a, v)); }
        ovShow(r.bx, on && !!r.tw);
      }
    }
  }

  function render() {
    if (shifted) { clearTimeout(commitT); setViewBox(); }
    touched = new Set(); ovTouched = new Set(); ovSeq = 0;
    const m = view.mpp; renderedM = m;
    const z = m > 30 ? "far" : m > 9 ? "mid" : "near";
    if (svg.dataset.z !== z) svg.dataset.z = z;
    drawNear(m);
    const label = L;
    const playing = (mode === "play" || mode === "test") && q;
    // 順番ドリル：地図の名前（区・駅・町名・通りなど）は出さない。通ってきた駅の名前だけ（2026-12-21 開発者：まわりの地名に答えが載っていることが多い）
    labelGate = playing && q.seq ? (k => k.startsWith("sq:")) : null;
    const t = playing ? q.it : null;
    // 初期ピンのある置く問題では、区の境界と区の名前を出さない（区で答えが分かってしまうため）
    const hideWards = playing && q.kind === "place" && q.noWards && !q.answered;
    // 下地の地図の名前：答える前は、答えと選択肢の名前を含むものを伏せる。通りの名前は答えたあと（IC・JCT の名前の問題は出題中も）。
    //   住所の問題は、答える前は町名を出さない
    if (ml && playing && q.seq) mlLabels({ roads: false, places: false, hide: [], exact: [], none: true });
    else if (ml) {
      const asking = !!playing && !q.answered && q.kind !== "present";
      const hideN = asking ? [q.it, ...(q.opts || [])].filter(o => o && o.name).flatMap(o => [o.name, o.baseName, nameStem(o), ...(o.aliases || [])]).filter(Boolean) : [];
      const icAsk = asking && t && t.kind === "ic" && q.kind !== "place";
      const cores = asking ? [q.it, ...(q.opts || [])].flatMap(abbrCores) : [];
      const exact = cores.length ? mlAreaRaw.filter(n => cores.some(c => abbrMatch(c, normN(n)))) : [];
      mlLabels({ roads: !asking || icAsk, places: !(asking && q.kind === "addr"), hide: [...new Set(hideN)], exact });
    }
    G.wards.style.display = hideWards ? "none" : "";

    for (const w of AREA_NAMES) {
      if (!wardDone(w)) continue;
      for (const it of wardItems(w)) if (placeable(it)) E(`pa:${w}:${it.id}`, "circle", { cx: it.xy[0], cy: it.xy[1], r: UC.paintR, class: "paint", "clip-path": CLIP[w] }, G.paint);
    }
    if (mode === "play" || mode === "test") {
      // 2026-12-19（再試遊）：名前を答える問題では、答えと選択肢の名前を含む区市の名前を伏せる（三鷹駅の横の「三鷹市」、渋谷出入口の横の「渋谷区」）
      const askName = !!q && !q.answered && (q.kind === "choice" || q.kind === "input");
      const wardHide = askName ? [q.it, ...(q.opts || [])].filter(o => o && o.name).flatMap(o => [o.name, nameStem(o)]).map(normN).filter(s => s && s.length >= 2) : [];
      if (!hideWards) for (const w of WARDS) if (!wardHide.some(s => normN(w.name).includes(s))) label("wd:" + w.name, w.x, w.y, w.name, "ward", 15, { anchor: "middle", dy: 5, prio: 7, maxM: 45 });
      // 紹介（新しい地点）は覚える場面なので、答え合わせのあとと同じく、まわりの施設・出口・通りの名前も出す（2026-12-08 開発者の希望）
      // 順番ドリルでは、答えたあとも、まわりの出口・施設・名前は出さない（ヒントの名残になる。2026-12-21 開発者の指摘）
      const reveal = !!q && !q.seq && (q.answered || q.kind === "present");
      // 出題中は、選択肢と正解の名前を地図に出さない
      const hide = new Set(q && !reveal ? [q.it, ...(q.opts || [])] : []);
      if (q && !reveal && placeable(q.it)) for (const o of ITEMS) if (o !== q.it && placeable(o) && o.name.slice(0, 2) === q.it.name.slice(0, 2)) hide.add(o);
      // 順番ドリル：この先の駅（答える前は問われている駅から、答えたあとはその次から）の名前は出さない。同じ名前のほかの路線の駅も（2026-12-21 開発者の希望）
      if (q && q.seq && session && session.unit && session.unit.ids) {
        const ids = session.unit.ids, i0 = ids.indexOf(q.it.id) + (q.answered ? 1 : 0);
        const ahead = new Set(ids.slice(Math.max(0, i0)).map(id => IBY[id] && IBY[id].name));
        for (const o of ITEMS) if (o.kind === "station" && ahead.has(o.name) && !(q.answered && o === q.it)) hide.add(o);
      }
      const hideMark = q && !q.answered && (q.kind === "place") ? q.it : null;
      // 駅・施設のまわりの名前（伏せるのは答えと選択肢だけ）。施設の答えの建物は、置く問題の答え合わせ前を除いて色を付ける
      if (q && q.it) {
        drawNearNames(m, reveal ? [] : [q.it, ...(q.opts || [])].filter(o => o && o.name));
        const ap = q.it.kind === "facility" && (q.kind !== "place" || q.answered) ? bldgAt(q.it) : null;
        if (ap) E("ansb:" + q.it.id, "path", { d: "M" + ap.map(p => p[0] + " " + p[1]).join("L") + "Z", class: "ans-bldg" }, G.hl);
      }
      // 交差点の問題では、その交差点が通る道路（5本のうち）を色で示す（交わる通りを答える問題は、答え合わせのあとだけ）
      // 2026-12-19：置く問題も、答える前は出さない（交わる2本の色で答えの場所が分かってしまう。新大久保駅前の大久保通り）
      if (t && t.kind === "x") for (const rid of (q && (q.kind === "aspect" || q.kind === "place") && !q.answered ? [] : t.roads)) {
        const r = XRBY[rid]; if (!r) continue;
        if (r.light) { r.item.lines.forEach((li, a) => E(`rr:${rid}:${a}`, "polyline", { points: BASE_LINES.major[li].pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), class: "road-ref", stroke: muteColor(r.color) }, G.roads)); continue; }
        r.pieces.forEach((list, a) => list.forEach((pc, b) => E(`rr:${rid}:${a}:${b}`, "polyline", { points: pc.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), class: "road-ref", stroke: muteColor(r.color) }, G.roads)));
      }
      // 見た交差点
      for (const x of XS) {
        if (!isSeen(x) || x === hideMark || x === t) continue;
        if (q && q.kind === "place" && !q.answered && t && t.kind === "x" && x.roads.some(r => t.roads.includes(r))) continue;
        if (q && q.answered && q.opts && q.opts.includes(x)) continue;
        const sh = isMemorized(x);
        // 2026-12-18：点は小さな四角、名前は白い四角の札に（Google マップの交差点名のように）
        // 2026-12-18：名前の札を交差点のちょうど真ん中に（点は出さない）。名前を伏せているときだけ小さな四角の点
        if (hide.has(x)) O("x:" + x.id, x.xy[0], x.xy[1], OVM, "rect", { x: -2.5, y: -2.5, width: 5, height: 5, rx: 1, class: "xd" + (sh ? " sharp" : "") }, undefined, { maxM: SHOW_M.x.icon });
        else label("xl:" + x.id, x.xy[0], x.xy[1], x.name, "xname" + (sh ? "" : " faint"), 11, { anchor: "middle", dy: 4, prio: 4, maxM: SHOW_M.x.label, box: true });
      }
      svg.classList.toggle("ic-mode", !!(t && t.kind === "ic")); // IC・JCT の問題では首都高・高速道路の線を濃くする
      // IC・JCT の問題では、見た IC・JCT を手がかりに出す（交差点と同じ扱い）
      if (t && t.kind === "ic") for (const x of ICS) {
        if (!isSeen(x) || x === hideMark || x === t) continue;
        if (q && q.answered && q.opts && q.opts.includes(x)) continue;
        const sh = isMemorized(x);
        O("ic:" + x.id, x.xy[0], x.xy[1], OVM, "polygon", { points: hexa(0, 0, sh ? 5 : 4), class: "icd" + (sh ? " sharp" : "") }, undefined, { maxM: SHOW_M.ic.icon });
        if (!hide.has(x)) label("icl:" + x.id, x.xy[0], x.xy[1], x.name, sh ? "" : "faint", 11, { dx: 8, dy: -6, prio: 4, maxM: SHOW_M.ic.label });
      }
      // 出口と施設：出題中は出さない（地図は道路と駅の点だけ）。答え合わせのあと、正解のまわりだけ名前つきで出す
      if (reveal && t && placeable(t)) {
        const dOf = o => Math.hypot(o.xy[0] - t.xy[0], o.xy[1] - t.xy[1]);
        for (const e of EXITS) {
          if (e === t || (q.opts && q.opts.includes(e))) continue;
          const d = dOf(e); if (d > C.review.exitR) continue;
          if (onlyName(e)) {
            // 番号の出口：番号（A1・3 など）だけを四角の札に入れて、出口の位置に置く（2026-12-08 開発者の希望。Google マップの出口の札のような見せ方）
            const c = e.name.replace(/番?出口$/, ""), w = Math.max(16, c.length * 7 + 7);
            O("ex:" + e.id, e.xy[0], e.xy[1], OVM, "rect", { x: -w / 2, y: -8, width: w, height: 16, rx: 2, class: "exb" }, undefined, { maxM: C.view.exitCodeM });
            O("ext:" + e.id, e.xy[0], e.xy[1], OVM, "text", { x: 0, y: 4, "text-anchor": "middle", "font-size": 11, class: "exb-t" }, c, { maxM: C.view.exitCodeM });
            continue;
          }
          O("ex:" + e.id, e.xy[0], e.xy[1], OVM, "rect", { x: -3.5, y: -3.5, width: 7, height: 7, class: "exd" });
          label("exl:" + e.id, e.xy[0], e.xy[1], `${e.station}駅 ${e.name}`, "", 11, { dx: 6, dy: -5, prio: 4, maxM: 8 });
        }
        // 施設：150m以内はいつも名前つき。その外（facR以内）は、近づいたときだけ。多すぎないよう近い順に facMax まで
        const fs = FACS.filter(f => f !== t && !(q.opts && q.opts.includes(f))).map(f => ({ f, d: dOf(f) })).filter(o => o.d <= C.review.facR).sort((a, b) => a.d - b.d).slice(0, C.review.facMax);
        for (const { f, d } of fs) {
          const near = d <= C.review.facNear;
          const pres = q.kind === "present"; // 紹介では、まわりの施設はいつも名前つき（覚える場面）
          const always = near || pres;
          O("fc:" + f.id, f.xy[0], f.xy[1], OVM, "polygon", { points: tri(0, 0, 4.5), class: "fcd" + facTone(f) }, undefined, { maxM: always ? Infinity : 10 });
          label("fcl:" + f.id, f.xy[0], f.xy[1], f.name, near ? "" : "faint", near ? 11 : 10, { dx: 7, dy: -5, prio: near ? 4 : 5, maxM: always ? Infinity : 5 });
        }
      }
      // 駅：主要8駅と、見た駅（手がかり）
      for (const it of ITEMS) {
        if (it.kind !== "station" || it === hideMark || it === t) continue;
        if (!MAJOR.has(it.sid) && !isSeen(it)) continue;
        if (q && q.answered && q.opts && q.opts.includes(it)) continue;
        const major = MAJOR.has(it.sid), tier = stTier(it);
        const sz = major ? 17 : 15;
        O("st:" + it.id, it.xy[0], it.xy[1], OVM, "use", { href: "#ic-train", x: -sz / 2, y: -sz / 2, width: sz, height: sz, class: "st-ic" }, undefined, { obst: sz / 2, maxM: tier.icon });
        if (!hide.has(it)) label("stl:" + it.id, it.xy[0], it.xy[1], it.name, "", 13, { dx: sz / 2 + 4, dy: 4, prio: major ? 2 : 3, maxM: tier.label });
      }
    }

    if (playing) {
      const answered = q.answered;
      // 答え合わせのあと・紹介：まわりの通りの名前
      // IC・JCT の名前の問題では、出題中も通りの名前を出す（2026-12-14 開発者「OSM の情報量を見習って」。甲州街道の上、などが手がかり）。
      //   答えと選択肢の名前（種類を除いた部分も）を含む通りの名前は伏せる（目黒通り → 目黒出入口 など）
      const icAsk = !answered && t.kind === "ic" && q.kind !== "place" && q.kind !== "present";
      if (!ml && (answered || q.kind === "present" || icAsk) && placeable(t)) { // 下地の地図（MapLibre）があるときは、通りの名前はそちらが出す
        const hideN = icAsk ? [t, ...(q.opts || [])].flatMap(o => [o.name, icStem(o)]).filter(Boolean) : null;
        const ok = n => !hideN || !nameOverlap(normN(n), hideN);
        // 通りの名前は、ある程度寄ってから出す（幹線 ROAD_NAME_M、細い通りは MINOR_NAME_M、さらに寄ると MINOR_FULL_M でもっと）
        for (const nl of nearNames(t)) if (ok(nl.name)) label("nl:" + nl.name, nl.x, nl.y, nl.name, "roadname", 12, { anchor: "middle", dy: 4, ang: nl.ang, prio: 3, maxM: ROAD_NAME_M });
        const wide = new Set(nearMinorNames(t, true).map(o => o.name));
        for (const nl of nearMinorNames(t, false)) if (ok(nl.name)) label("nm:" + nl.name, nl.x, nl.y, nl.name, "roadname minor", 11, { anchor: "middle", dy: 4, ang: nl.ang, sw: 3.2, prio: 6, maxM: wide.has(nl.name) ? MINOR_NAME_M : MINOR_FULL_M });
      }
      const showTarget = q.kind !== "place" || answered;
      if (q.kind === "aspect") { drawItem(t, "t", answered ? "right" : "ask", label, m, answered || q.aspect !== "use"); }
      // 選択肢の本当の場所（4択の答え合わせ）
      if (answered && q.opts) for (const o of q.opts) {
        if (o === t) continue;
        const cls = o === q.picked ? "wrong" : "";
        drawItem(o, "o", cls, label, m, true);
      }
      if (answered && q.other) drawItem(q.other, "other", "wrong", label, m, true);
      if (showTarget && !q.seq && q.kind !== "aspect" && q.kind !== "addr" && q.kind !== "route" && q.kind !== "fac") drawItem(t, "t", answered ? "right" : "ask", label, m, answered || q.kind === "present");
      if (q.kind === "addr") drawAddr(label);
      if (q.kind === "route") drawRoute(label);
      if (q.kind === "fac") drawFac(label);
      if (q.seq) drawSeq(label);
      if (q.kind === "place") {
        if (!answered && pin) {
          O("pinring", pin[0], pin[1], OVM, "circle", { cx: 0, cy: 0, r: 15, class: "pin-ring" + (q.noWards && !q.moved ? " start" : "") });
          O("pin", pin[0], pin[1], OVM, "circle", { cx: 0, cy: 0, r: 7, class: "pin" }, undefined, { obst: 8 });
        }
        if (answered) {
          const res = q.result, tg = res.tgt || t.xy;
          E("err", "line", { x1: res.tap[0], y1: res.tap[1], x2: tg[0], y2: tg[1], class: "err" }, G.marks);
          O("g:ans", res.tap[0], res.tap[1], OVM, "circle", { cx: 0, cy: 0, r: 6, class: "pin placed" }, undefined, { obst: 7 });
          // 2026-12-19（スマホの試遊）：答えの名前・ずれ・「置いた所」が重なってピンと印を隠していた（銀座西六丁目）。
          //   ずれは線の横（上側）、「置いた所」はピンの答えと反対側、答えの名前はピンと反対側に出す
          const [ux, uy] = ansDir(res, tg);
          let nx = -uy, ny = ux; if (ny > 0) { nx = -nx; ny = -ny; }
          label("gd:ans", (res.tap[0] + tg[0]) / 2, (res.tap[1] + tg[1]) / 2, fmt(res.d), "dist " + (gradeOf(t, res.d) <= 1 ? "good" : "miss"), 14, { ...sideOff(nx, ny, 12), prio: 0 });
          // 置いた所の名前（いちばん近い地点）
          if (res.near && res.near !== t) label("gn:ans", res.tap[0], res.tap[1], `置いた所：${res.near.kind === "exit" ? res.near.station + "駅 " : ""}${res.near.name}の${res.nearDir} ${fmt(res.nearD)}`, "guesslabel", 11, { ...sideOff(-ux, -uy, 12), prio: 0 });
        }
      }
    }
    for (const [k, e] of reg) if (!touched.has(k)) { e.remove(); reg.delete(k); }
    for (const [k, r] of ovReg) if (!ovTouched.has(k)) { r.g.remove(); ovReg.delete(k); }
    layoutOv();
  }
  // 施設の用途ごとの色（2026-12-17）：官公署・病院・大学・ホテル・商業施設・会場。答えの印（金）とは別の色
  const FAC_TONE = { 官公署: "gov", 病院: "hosp", 大学: "univ", ホテル: "hotel", 百貨店: "shop", "駅ビル・商業施設": "shop", 会場: "venue" };
  const facTone = it => " u-" + (FAC_TONE[it.use] || "etc");
  // 見た地点（覚えた地点）の印と名前を出す縮尺（2026-12-18 開発者の希望：Google マップのように、引いたら大きいものだけ）。
  //   数字は 1px あたりの m（これより寄ったら出す）。縮尺の線（90〜180px）の目安：5.5〜11＝1km、2.8〜5.5＝500m、11〜22＝2km。
  //   印だけ出て名前のない駅が多いとうるさいので、印と名前はほぼ同じ縮尺で出す
  //   駅は乗り入れる路線の数で4段：主要8駅はいつも、4路線以上、2〜3路線、1路線
  const SHOW_M = {
    st: [{ icon: Infinity, label: Infinity }, { icon: 22, label: 22 }, { icon: 11, label: 11 }, { icon: 6, label: 6 }],
    x: { icon: 4.5, label: 4 }, ic: { icon: 30, label: 12 },
  };
  const stTier = it => {
    if (it._stTier == null) {
      const n = it.lines ? it.lines.length : it.info ? new Set(it.info.lines.flatMap(l => l.lines)).size : 1;
      it._stTier = MAJOR.has(it.sid) ? 0 : n >= 4 ? 1 : n >= 2 ? 2 : 3;
    }
    return SHOW_M.st[it._stTier];
  };
  // 置く問題の答え合わせ：ピンから答えへの向き（単位ベクトル）と、向きに合わせた文字の置き方（その向きの側に、r px 離して）
  const ansDir = (res, tg) => { const vx = tg[0] - res.tap[0], vy = tg[1] - res.tap[1], l = Math.hypot(vx, vy); return l > 0.5 ? [vx / l, vy / l] : [0, -1]; };
  const sideOff = (x, y, r) => { const h = Math.abs(x) > 0.35; return { anchor: x > 0.35 ? "start" : x < -0.35 ? "end" : "middle", dx: x * r, dy: y * r + 4 + (h ? 0 : y > 0 ? 8 : -2) }; };
  // 地点を1つ描く。kind ごとの形（駅＝丸、交差点＝ひし形、通り＝太い線）
  function drawItem(it, key, cls, label, m, named) {
    const k = key + ":" + it.id, pr = key === "t" ? 0 : 1;
    if (it.kind === "road") {
      E(k, "path", { d: it.d, class: "road-hl " + cls }, G.hl);
      // 起点と終点（新しい通りを見せるとき・答え合わせのあと）。位置の分かった端だけ印を出す
      if (named && key === "t") for (const e of it.endPts) {
        if (e.xy) {
          O(k + ":e" + e.role, e.xy[0], e.xy[1], OVM, "rect", { x: -5, y: -5, width: 10, height: 10, class: "road-end" }, undefined, { obst: 6 });
          label(k + ":el" + e.role, e.xy[0], e.xy[1], `${e.role}：${endLabel(e)}`, "endlabel", 12, { dx: 9, dy: 4, prio: pr });
        } else if (e.near) {
          // 位置を確かめられない端：線の端に、方向だけを示す（都外は「この先」、都内は「付近」）
          O(k + ":e" + e.role, e.near[0], e.near[1], OVM, "circle", { cx: 0, cy: 0, r: 4, class: "road-end near" }, undefined, { obst: 5 });
          label(k + ":el" + e.role, e.near[0], e.near[1], `${e.role}：${endLabel(e)}（${e.outside || e.beyond ? "この先" : "付近"}）`, "endlabel near", 12, { dx: 9, dy: 4, prio: pr });
        }
      }
      if (named) for (const [i, s] of roadLabelSpots(it, 3).entries()) label(k + ":l" + i, s.x, s.y, it.name, "roadname " + (cls === "right" ? "good" : cls === "wrong" ? "miss" : ""), 13, { anchor: "middle", dy: 4, ang: s.ang, prio: 1 });
      return;
    }
    // 2026-12-17：問われている印（ask）は、白い太いふち・影・下に白い円（地図の色に沈まないように）。交差点・駅・出口は 1.5 倍
    const big = cls === "ask" || cls === "right", ask = cls === "ask", [X, Y] = it.xy, ob = { obst: ask ? 12 : big ? 9 : 7 };
    if (it.kind === "facility") {
      // 2026-12-14：答えの施設の印を 1.5 倍に（9→13.5）
      // 2026-12-19（m121。開発者の判断「印を小さくする」）：問われている印・答えの印が建物を隠していたので小さく（15・13.5→8）。
      //   金の輪も小さく（26→14）、中の白い地をなくして、輪の内側の建物が見えるように
      if (ask) O(k + ":ring", X, Y, OVM, "circle", { cx: 0, cy: 0, r: 14, class: "xq-ring fac-ring" });
      O(k, X, Y, OVM, "polygon", { points: tri(0, 0, big ? 8 : 6), class: "fco " + cls + (big ? "" : facTone(it)) }, undefined, big ? { obst: 9 } : ob);
    } else if (it.kind === "exit") {
      if (ask) O(k + ":ring", X, Y, OVM, "circle", { cx: 0, cy: 0, r: 19, class: "xq-ring" });
      const r = ask ? 9 : big ? 6 : 4.5;
      O(k, X, Y, OVM, "rect", { x: -r, y: -r, width: 2 * r, height: 2 * r, class: "exo " + cls }, undefined, ob);
    } else if (it.kind === "ic") {
      // 2026-12-14：印を 1.5 倍に（8→12）。入口・出口のある地点は、その2か所に「入」「出」の印（置く問題の答え合わせでは、聞いたほうを濃く）
      const gs = it.ramps || [{ xy: it.xy }];
      gs.forEach((g, i) => {
        const [gx, gy] = g.xy, kk = k + (i ? ":g" + i : ""), dim = q && q.gateT && q.it === it && g.t && !gateHit(g, q.gateT) ? " dim" : "";
        if (ask) O(kk + ":ring", gx, gy, OVM, "circle", { cx: 0, cy: 0, r: 26, class: "xq-ring" });
        O(kk, gx, gy, OVM, "polygon", { points: hexa(0, 0, big ? 12 : 7), class: "ico " + cls + dim }, undefined, big ? { obst: 13 } : ob);
        if (g.t && big) O(kk + ":t", gx, gy, OVM, "text", { x: 0, y: 4, "text-anchor": "middle", "font-size": 11, class: "ico-t " + cls + dim }, g.t[0], { obst: 0 });
      });
    } else if (it.kind === "station") {
      if (ask) O(k + ":ring", X, Y, OVM, "circle", { cx: 0, cy: 0, r: 24, class: "xq-ring" });
      O(k, X, Y, OVM, "circle", { cx: 0, cy: 0, r: ask ? 12 : big ? 8 : 6, class: "sto " + cls }, undefined, ob);
    } else {
      if (ask) O(k + ":ring", X, Y, OVM, "circle", { cx: 0, cy: 0, r: 24, class: "xq-ring" });
      O(k, X, Y, OVM, "polygon", { points: diamond(0, 0, ask ? 12 : big ? 8 : 6), class: (ask ? "xq" : "xo ") + " " + cls }, undefined, ob);
    }
    // 置く問題の答え合わせでは、答えの名前をピンと反対側に（2026-12-19）
    const pl = key === "t" && q && q.kind === "place" && q.answered && q.result ? sideOff(...ansDir(q.result, q.result.tgt || it.xy), 14) : { dx: 11, dy: -9 };
    if (named) label(k + ":l", X, Y, it.name, cls === "right" || cls === "ask" ? "good" : cls === "wrong" ? "miss" : "", big ? 15 : 12, { ...pl, prio: pr });
  }

  // ---------- 反復（覚えた地点の出題の間隔） ----------
  const DAY = 864e5, SRS = C.srs.days;
  function srsSet(st, lvl) { lvl = Math.max(0, Math.min(SRS.length - 1, lvl)); st.srs = { lvl, due: Date.now() + SRS[lvl] * DAY }; }
  const isDue = it => { const st = peek(it); return !!(st && st.srs && st.srs.due <= Date.now()); };
  // 覚えた地点に入力で答えたとき：日が来ていて正解なら間隔をのばす。外したら1段戻す
  function srsAnswer(st, ok) {
    if (!st.srs) { if (ok) srsSet(st, 0); return; }
    if (!ok) srsSet(st, st.srs.lvl - 1);
    else if (st.srs.due <= Date.now()) srsSet(st, st.srs.lvl + 1);
  }
  function addReview(it) { if (!S.reviewQ.includes(it.id)) S.reviewQ.push(it.id); }

  // ---------- 出題 ----------
  const cfg = C.stage;
  const since = (st, k) => st[k] == null ? Infinity : S.qn - st[k];
  // 新しく出会える地点：見た地点（はじめは主要8駅）の近く
  function frontier() {
    const anchors = new Grid(1000);
    let nA = 0;
    for (const it of ITEMS) if (isSeen(it) && placeable(it)) { anchors.add(it.xy[0], it.xy[1], it); nA++; }
    for (const s of STATIONS) if (MAJOR.has(s.id)) { anchors.add(s.xy[0], s.xy[1], s); nA++; }
    const R = C.frontierR, out = [];
    const near = (x, y) => { let hit = false; anchors.near(x, y, R, v => { if (!hit && Math.hypot(v.xy[0] - x, v.xy[1] - y) <= R) hit = true; }); return hit; };
    for (const it of ITEMS) {
      if (isSeen(it) || !usable(it)) continue;
      if (placeable(it)) { if (near(it.xy[0], it.xy[1])) out.push(it); }
      else { for (let i = 0; i < it.pts.length; i += 3) if (near(it.pts[i][0], it.pts[i][1])) { out.push(it); break; } }
    }
    if (!out.length) {
      const rest = ITEMS.filter(it => !isSeen(it) && placeable(it) && usable(it));
      if (rest.length) {
        // 見た地点にいちばん近いもの
        let best = rest[0], bd = Infinity;
        for (const it of rest) for (const a of ITEMS) if (isSeen(a) && placeable(a)) { const d = Math.hypot(a.xy[0] - it.xy[0], a.xy[1] - it.xy[1]); if (d < bd) { bd = d; best = it; } }
        out.push(best);
      } else out.push(...ITEMS.filter(it => !isSeen(it) && usable(it)));
    }
    return out;
  }
  // 4択のダミー：同じ種類で近いもの（交差点は同じ道路を優先、通りは交わる・近い通り）
  function distractors(t) {
    let cands;
    if (t.kind === "road") cands = [...(roadNear.get(t) || new Map()).entries()].filter(([o]) => o.name !== t.name).sort((a, b) => a[1] - b[1]).map(([o]) => o);
    else cands = ITEMS.filter(o => o.kind === t.kind && o !== t && o.name !== t.name)
      // 出口（2026-12-19 スマホの試遊）：外れの書き方を答えにそろえる。番号・記号の出口（A1出口）には番号・記号の出口だけ、
      //   名前の出口（甲州街道改札）には名前・方角の出口（東口など）だけ（外れが「2番出口」ばかりで、名前の答えが一目で分かった）
      .filter(o => t.kind !== "exit" || (exitType(t) === "code" ? exitType(o) === "code" : exitType(o) !== "code" && !(exitType(t) === "dir" && onlyPlace(o))))
      .map(o => ({ o, d: Math.hypot(o.xy[0] - t.xy[0], o.xy[1] - t.xy[1]) * (t.kind === "x" && o.roads.some(r => t.roads.includes(r)) ? 0.6 : t.kind === "exit" && stationOfExit.get(o) === stationOfExit.get(t) ? 0.3 : 1) }))
      .sort((a, b) => a.d - b.d).map(v => v.o);
    if (cands.length < 3) cands = cands.concat(shuffle(ITEMS.filter(o => o.kind === t.kind && o !== t && !cands.includes(o))));
    return shuffle(cands.slice(0, 6)).slice(0, 3);
  }
  function make(kind, it, extra) {
    const qq = { kind, it, ...(extra || {}) };
    if (kind === "choice") qq.opts = shuffle([it, ...distractors(it)]);
    if (kind === "input") qq.hintable = (peek(it) || {}).stage === 3 && !(peek(it) || {}).claimed;
    if (kind === "place" && it.ramps) { const ts = gateTypes(it), st = peek(it); qq.gateT = ts[((st && st.place && st.place.n) || 0) % ts.length]; }
    return qq;
  }
  // 路線・交わる通りの問題（「aspect」）。当てはまるものは1つとは限らない（複数選んで「答える」）。
  // ダミーは近くの駅・交差点の路線・通りのうち、ここに当てはまらないもの
  // 路線名の書き方をそろえる：新宿区の駅（items.js の lines）は「JR山手線」「東京メトロ東西線」、
  // 駅の情報（station_info.js）は会社と路線が別（「JR東日本」「山手線」）。そろえないと同じ路線が別物になり、
  // 正解の「山手線」がダミーに入っていた（2026-12-08）。駅の情報の側を lines の書き方に直す
  const LINE_FIX = { "中央・総武線各駅停車": "JR中央・総武線（各駅停車）", "中央線快速": "JR中央線（快速）", "井の頭線": "京王井の頭線", "小田原線": "小田急小田原線" };
  const OP_PREFIX = { "JR東日本": "JR", "JR東海": "JR", "東京メトロ": "東京メトロ", "都営地下鉄": "都営", "東京都交通局": "", "西武鉄道": "西武", "東武鉄道": "東武", "東急電鉄": "東急", "京王電鉄": "京王", "小田急電鉄": "小田急", "京成電鉄": "京成", "京急電鉄": "京急" };
  const lineName = (op, name) => {
    if (LINE_FIX[name]) return LINE_FIX[name];
    const pre = OP_PREFIX[op] || "";
    return pre && !name.startsWith(pre) ? pre + name : name;
  };
  const linesOf = it => it.lines || (it.info ? [...new Set(it.info.lines.flatMap(l => l.lines.map(n => lineName(l.operator, n))))] : []);
  const crossOf = it => it.kind === "x" ? [...it.roadNames.slice(1), ...(it.cross || [])] : [];
  // 施設の用途の問題（「この施設の用途は？」）は出さない：東京は施設が密集していて、印だけで用途を当てるのは大ざっぱ（2026-12-08 開発者の判断）
  function makeAspect(it) {
    let aspect, correct, pool;
    if (it.kind === "station" && linesOf(it).length) {
      aspect = "line"; correct = linesOf(it);
      const near = ITEMS.filter(o => o.kind === "station" && o !== it).sort((a, b) => Math.hypot(a.xy[0] - it.xy[0], a.xy[1] - it.xy[1]) - Math.hypot(b.xy[0] - it.xy[0], b.xy[1] - it.xy[1]));
      pool = [...new Set(near.flatMap(linesOf))].filter(l => !correct.includes(l));
    } else if (it.kind === "x" && crossOf(it).length) {
      // 2026-12-17：交差点の通りはすべて答え（載っている通りも選択肢に入れる。問題文で1本を明かさない）。当てはまるものは2つ以上
      aspect = "cross"; correct = [...new Set([it.roadNames[0], ...crossOf(it).map(c => crossName(it, c))])];
      const near = XS.filter(o => o !== it).sort((a, b) => Math.hypot(a.xy[0] - it.xy[0], a.xy[1] - it.xy[1]) - Math.hypot(b.xy[0] - it.xy[0], b.xy[1] - it.xy[1]));
      pool = [...new Set(near.flatMap(o => [...o.roadNames, ...(o.cross || []).map(c => crossName(o, c))]))].filter(n => !correct.includes(n));
    } else return null;
    if (pool.length < 3 || (aspect === "cross" && correct.length < 2)) return null;
    // 4つの選択肢のうち、当てはまるものを1〜3つ（当てはまるものの数まで）入れる。少なくとも1つはダミー
    // 交わる通りは、当てはまるものを2つ以上入れる（2026-12-17 開発者の希望）
    const kMin = aspect === "cross" ? 2 : 1, k = kMin + Math.floor(Math.random() * (Math.min(3, correct.length) - kMin + 1));
    const rights = shuffle(correct.slice()).slice(0, k);
    return { kind: "aspect", it, aspect, correct, rights, sel: [], choices: shuffle([...rights, ...shuffle(pool.slice(0, 8)).slice(0, 4 - k)]) };
  }
  // 選択肢を選ぶ・外す（「答える」で答え合わせ）
  function toggleAspect(c) {
    if (!q || q.answered || q.kind !== "aspect") return;
    q.sel = q.sel.includes(c) ? q.sel.filter(x => x !== c) : [...q.sel, c];
    updateUI();
  }
  function answerAspect() {
    if (!q || q.answered || !q.sel.length) return;
    // 正解：当てはまるものを全部選び、当てはまらないものを1つも選んでいない
    const it = q.it, st = stOf(it), ok = q.rights.every(c => q.sel.includes(c)) && q.sel.every(c => q.correct.includes(c));
    touch(st);
    if (ok) { st.ok1 += 1; if (st.ok1 >= cfg.choiceToInput && st.stage < 3) { st.stage = 3; toast(`段階が上がった　<b>${esc(it.name)}</b>：次からは名前を入力`, "", 500); } }
    else st.ok1 = 0;
    save();
    q.answered = true; q.ok = ok; sRec(ok);
    playSE(ok ? "ok" : "ng");
    render(); updateUI();
  }
  // 段階から、その地点に今出す問題を決める（出せないときは null）
  function questionFor(it, relax) {
    const st = stOf(it), pc = C.pick.placeShare;
    const gapOK = relax || since(st, "lastQ") > cfg.gapAny;
    const presentOK = relax || since(st, "presentQ") > cfg.gapAfterPresent;
    if (!gapOK) return null;
    if (st.claimed && st.stage < 4) return onlyPlace(it) ? make("place", it, { claimedQ: true }) : make("input", it, { claimedQ: true }); // 「知ってる」の確かめ
    const canPlace = placeable(it) && presentOK && !onlyName(it);
    // 方角の出口（東口など）は位置の問題だけ（名前が答えを漏らすので、4択・入力には出さない）
    if (onlyPlace(it) && st.stage != null && st.stage !== 0) {
      if (!presentOK) return null;
      if (st.stage === 3 && !relax && (st.okDays || []).includes(today())) return null;
      return make("place", it);
    }
    switch (st.stage) {
      case null: return S.settings.startAt4 ? make("input", it, { skipped: true }) : make("present", it);
      case 0: return make("present", it);
      case 1: case 2: {
        if (!presentOK) return null;
        if (Math.random() < C.pick.aspectShare) { const a = makeAspect(it); if (a) return a; }
        return canPlace && Math.random() < pc ? make("place", it) : make("choice", it);
      }
      case 3:
        // 今日すでにヒントなしで正解した地点は、今日はもう入力では出さない（「覚えた」は別の日の2回目の正解で決まる）
        if (!relax && (st.okDays || []).includes(today())) return canPlace && st.place.n === 0 ? make("place", it) : null;
        // まだ一度も置いていない地点は、置く問題を多めに（覚えた＝入力の正解＋置く1回）
        if (canPlace && (C.stage.placeToMemorize && st.place.n === 0 ? Math.random() < 0.6 : Math.random() < pc * 0.6)) return make("place", it);
        return make("input", it);
      default:
        if (Math.random() < C.pick.aspectShare * 0.6) { const a = makeAspect(it); if (a) return a; }
        if (canPlace && Math.random() < pc) return make("place", it);
        return make("input", it);
    }
  }
  // 単元の中の新しい地点：小さい単元は並び順の先頭から。大きい単元（区全体・全域など）は、見た地点の近くから
  function frontierIn(scope) {
    const rest = scope.filter(it => !isSeen(it));
    if (rest.length <= 12) return rest.slice(0, 1);
    const set = new Set(rest), f = frontier().filter(it => set.has(it));
    return f.length ? f : rest.slice(0, 1);
  }
  // おまかせの1回（10問）で、同じ地点を出しすぎない（2026-12-19 スマホの試遊：同じ出口が3回出た）：2回まで・続けては3問あける
  const tooSoon = it => { if (!session || session.type !== "omakase" || !session.hist) return false; const h = session.hist; return h.filter(id => id === it.id).length >= 2 || h.slice(-3).includes(it.id); };
  function choose(scope) {
    S.reviewQ = (S.reviewQ || []).filter(id => IBY[id]);
    const inScope = it => !scope || scope.includes(it);
    const seen = (scope || ITEMS.filter(usable)).filter(isSeen);
    const learning = seen.filter(it => stOf(it).stage < 4 || !isMemorized(it));
    const known = seen.filter(isMemorized);
    const due = known.filter(isDue);
    const notDue = known.filter(it => !isDue(it) && placeable(it)); // 日が来ていない地点は、置く問題（精度）にだけ使う
    for (let relax = 0; relax < 2; relax++) {
      // テストで外した地点を優先して復習する
      const rid = S.reviewQ.find(id => inScope(IBY[id]));
      if (rid && Math.random() < 0.5) {
        const it = IBY[rid], qq = questionFor(it, relax);
        if (qq && qq.it.id !== lastId) { S.reviewQ = S.reviewQ.filter(id => id !== rid); return qq; }
      }
      const cats = [];
      const front = scope ? frontierIn(scope) : frontier();
      if (front.length) cats.push({ w: learning.length > C.pick.busyLearning ? C.pick.freshBusy : C.pick.fresh, list: front });
      if (learning.length) cats.push({ w: C.pick.learning, list: learning });
      if (due.length) cats.push({ w: C.pick.due, list: due, inputOnly: true }); // 復習は名前の入力で
      if (notDue.length) cats.push({ w: C.pick.known, list: notDue, placeOnly: true });
      for (let tries = 0; tries < 30 && cats.length; tries++) {
        const total = cats.reduce((s, c) => s + c.w, 0);
        let r = Math.random() * total;
        const c = cats.find(c => (r -= c.w) < 0) || cats[cats.length - 1];
        const it = pick(c.list);
        if (it.id === lastId || (!relax && tooSoon(it))) continue;
        const gapOK = relax || since(stOf(it), "lastQ") > cfg.gapAny;
        const qq = c.placeOnly ? (gapOK ? make("place", it) : null) : c.inputOnly ? (gapOK ? make("input", it) : null) : questionFor(it, relax);
        if (qq) return qq;
      }
    }
    const rest = scope ? scope.filter(x => x.id !== lastId) : null;
    const it = pick(scope ? (rest.length ? rest : scope) : frontier());
    return questionFor(it, true);
  }
  // ---------- 駅名ドリル（2026-12-08） ----------
  // 区の駅の名前を4択だけで20問。段階は正解で1つ上がるが 3 まで（4 は通常の出題の入力でだけ）。解説は出さない
  // ダミー：同じ路線の前後の駅（items.js の nb。OSM の停車順から）→ その先の駅 → 近い駅
  function drillDistractors(t) {
    const ok = o => o && o !== t && o.name !== t.name && usable(o);
    // 路線のドリルでは、その路線の駅を優先する
    const L = session && session.unit && session.unit.ft === "line" ? new Set(LINE_ST[session.unit.fv] || []) : null;
    const onL = o => !L || L.has(o);
    const nb = o => (o.nb || []).map(id => IBY[id]).filter(Boolean);
    // 前後の駅（その路線）→ その先の駅（その路線）→ 前後の駅（ほかの路線）→ 近い駅（その路線を先に）
    const n0 = nb(t).filter(ok), out = [];
    const put = list => { for (const o of list) if (out.length < 3 && !out.some(x => x.name === o.name)) out.push(o); };
    put(shuffle(n0.filter(onL)));
    if (out.length < 3) put(shuffle([...new Set(n0.filter(onL).flatMap(nb))].filter(o => ok(o) && onL(o))));
    if (out.length < 3) put(shuffle(n0.filter(o => !onL(o))));
    if (out.length < 3) for (const o of STATION_ITEMS.filter(ok).sort((a, b) => (onL(b) ? 1 : 0) - (onL(a) ? 1 : 0)).sort((a, b) => Math.hypot(a.xy[0] - t.xy[0], a.xy[1] - t.xy[1]) - Math.hypot(b.xy[0] - t.xy[0], b.xy[1] - t.xy[1]))) if (out.length < 3 && !out.some(x => x.name === o.name)) out.push(o);
    return out;
  }
  function drillQuestion() {
    const pool = session.unit.items.filter(usable);
    // 段階の低い駅ほど出やすく。同じ駅を続けない
    const cands = pool.filter(it => it.id !== lastId), list = cands.length ? cands : pool;
    const w = it => { const st = peek(it); const g = st && st.stage != null ? st.stage : 0; return g >= 4 ? 1 : 4 - Math.min(3, g); };
    const tot = list.reduce((a, it) => a + w(it), 0); let r = Math.random() * tot;
    const it = list.find(it => (r -= w(it)) < 0) || list[list.length - 1];
    return { kind: "choice", it, drill: true, opts: shuffle([it, ...drillDistractors(it)]) };
  }
  // 順番ドリル（2026-12-20。開発者の希望）：路線を向きごとに、始めの駅から終点まで「〇〇の次の駅は？」を名前の入力で。
  //   駅順は data/line_order.js（OpenStreetMap の停車順。tools/line_order_20261220.py）。範囲（ゲームの駅）の外の駅は除く。
  //   全部通しだけ。外しても答えを見せて次へ。段階（覚えた）は変えない（駅名ドリルと同じ）。記録は向きごとに S.seq
  const LINE_SEQ = window.LINE_SEQ || {};
  const seqKey = (l, o) => l + "|" + o.label;
  const seqList = l => (LINE_SEQ[l] || []).filter(o => o.ids.length >= 3 && o.ids.every(id => IBY[id])).sort((a, b) => b.ids.length - a.ids.length); // 本線（長い並び）を先に
  // 線路の形（data/line_track.js。となりの駅の間。なければ駅と駅を直線で）。ゲームの座標の点の並び
  const LINE_TRACK = window.LINE_TRACK || {};
  function trackXY(line, a, b) {
    const T = LINE_TRACK[line] || {}, f = T[a + "|" + b], r = T[b + "|" + a];
    if (f) return f.map(([lon, lat]) => P(lon, lat));
    if (r) return r.slice().reverse().map(([lon, lat]) => P(lon, lat));
    return [IBY[a].xy, IBY[b].xy];
  }
  const trackAlong = (line, ids) => { const out = []; for (let i = 1; i < ids.length; i++) { const p = trackXY(line, ids[i - 1], ids[i]); out.push(...(i > 1 ? p.slice(1) : p)); } return out.length ? out : ids.map(id => IBY[id].xy); };
  // 2026-12-21：設問は「この駅の名前は？」で、始めの駅から聞く（開発者の希望。山手線は東京から）。一周する路線は最後の東京（始めと同じ）は聞かない
  function startSeq(l, o) {
    const loop = o.ids.length > 2 && o.ids[0] === o.ids[o.ids.length - 1];
    session = { type: "seq", unit: { line: l, label: o.label, ids: o.ids, key: seqKey(l, o) }, n: 0, len: o.ids.length - (loop ? 1 : 0), ok: 0, ms: 0 };
    if (seqVoiceMode()) { if (seqVoiceStart()) { if (!drillTip()) seqVoiceTip(); } else seqVoiceFail(""); } else drillTip(); // ドリルを始めるボタンを押したとき（マイクの許可はこの操作で）
    nextQuestion();
  }
  function startSeqQuestion() {
    const u = session.unit, from = session.n > 0 ? IBY[u.ids[session.n - 1]] : null, to = IBY[u.ids[session.n]];
    const qq = make("input", to); qq.hintable = false; qq.seq = { from, line: u.line, label: u.label };
    SV.base = SV.full.length; SV.move = null;
    startQuestion(qq);
  }
  function seqRecord(ok) {
    session.n += 1; session.ms += Date.now() - (q.t0 || Date.now()); if (ok && !q.miss) session.ok += 1; // 声で言い直して正解したときは、外れとして数える
    if (!ok || q.miss) (session.stumble = session.stumble || []).push({ id: q.it.id, pass: !ok }); // 結果に「つまずいた駅」として出す（2026-12-22 開発者）
    S.answers += 1; S.days[today()] = (S.days[today()] || 0) + 1; S.qn += 1; dayTally("seq");
    save();
    if (seqVoiceMode()) { seqVoiceAdvance(ok); return; }
    q.home = frameOf([...(q.seq.from ? framePts(q.seq.from) : []), ...framePts(q.it)], 1500);
    animateView(q.home, 500);
    render(); updateUI();
  }
  const seqBest = (l, o) => ((S.seq || {})[seqKey(l, o)] || {}).best;
  // 復習：復習の日が来た「覚えた」地点と、テストで外した地点だけ（新しい地点は混ぜない。新しい地点は「続きから」で）
  function reviewPool() {
    const due = ITEMS.filter(it => usable(it) && isMemorized(it) && isDue(it));
    const rev = []; // 復習は「復習の日が来た地点」だけ（2026-12-08。テストで外した地点は単元の出題で優先する）
    return { due, rev, n: due.length + rev.length };
  }
  function reviewQuestion() {
    const R = reviewPool();
    for (let relax = 0; relax < 2; relax++) {
      for (const [list, kind] of [[R.due, "input"], [R.rev, null]]) for (const it of shuffle(list.slice())) {
        if (it.id === lastId && R.n > 1) continue;
        const qq = kind === "input" ? make("input", it) : questionFor(it, relax);
        if (qq) { if (list === R.rev) S.reviewQ = S.reviewQ.filter(id => id !== it.id); return qq; }
      }
    }
    return null;
  }
  // おまかせ（2026-12-17）：全地域・全分野から。復習の日が来た地点 → 覚えかけ → 新しい地点 の順に重く（完全なランダムにしない）。
  //   「復習」のボタンをなくしたので、復習の日が来た地点はここで出す（名前の入力で）。テストで外した地点も優先する
  // 分野ごとのおまかせ（2026-12-19）：その分野の地点（使える地点）
  const fieldPool = f => ITEMS.filter(it => FIELD_BY[f].has(it) && usable(it));
  const fieldDue = f => fieldPool(f).filter(it => isMemorized(it) && isDue(it)).length;
  function omakaseQuestion() {
    if (session && session.field) return choose(fieldPool(session.field));
    if (session && session.first && session.firstQ.length >= 2) {
      const it = IBY[session.firstQ.shift()];
      if (it && it.id !== lastId) return placeable(it) && !onlyName(it) ? make("place", it) : make("choice", it);
    }
    const W = C.omakase;
    S.reviewQ = (S.reviewQ || []).filter(id => IBY[id]);
    const seen = ITEMS.filter(it => usable(it) && isSeen(it));
    const known = seen.filter(isMemorized), learning = seen.filter(it => !isMemorized(it));
    const due = known.filter(isDue), notDue = known.filter(it => !isDue(it) && placeable(it));
    for (let relax = 0; relax < 2; relax++) {
      const rid = S.reviewQ.find(id => usable(IBY[id]));
      if (rid && Math.random() < 0.3) {
        const qq = questionFor(IBY[rid], relax);
        if (qq && qq.it.id !== lastId) { S.reviewQ = S.reviewQ.filter(id => id !== rid); return qq; }
      }
      const cats = [];
      if (due.length) cats.push({ w: W.due, list: due, inputOnly: true });
      if (learning.length) cats.push({ w: W.learning, list: learning });
      const front = frontier();
      if (front.length) cats.push({ w: W.fresh, list: front });
      if (notDue.length) cats.push({ w: W.known, list: notDue, placeOnly: true });
      for (let tries = 0; tries < 30 && cats.length; tries++) {
        const total = cats.reduce((s, c) => s + c.w, 0);
        let r = Math.random() * total;
        const c = cats.find(c => (r -= c.w) < 0) || cats[cats.length - 1];
        const it = pick(c.list);
        if (it.id === lastId || (!relax && tooSoon(it))) continue;
        const gapOK = relax || since(stOf(it), "lastQ") > cfg.gapAny;
        const qq = c.placeOnly ? (gapOK ? make("place", it) : null) : c.inputOnly ? (gapOK ? make("input", it) : null) : questionFor(it, relax);
        if (qq) return qq;
      }
    }
    return choose(null);
  }
  // 直近の単元（最大5件）：覚え終わった単元と、制覇した区の単元は出さない
  function recentUnits() {
    return (S.recent || []).map(unitById).filter(u => u && !unitDone(u) && !(u.ft === "ward" && wardDone(u.fv))).slice(0, 5);
  }
  // 開いたまま始めていない（どの地点も答えていない）単元：開いてから3日たったら知らせる
  const notStarted = u => { const t = (S.unitOpen || {})[u.id]; return !!t && Date.now() - t >= 3 * DAY && !u.items.some(it => { const st = peek(it); return st && st.stage != null && st.stage >= 1; }); };
  // 遊ぶ区切り：復習（review）・単元（unit）・全域で自由に（free）
  let session = null;
  function startSession(type, unit, field) {
    if (type === "unit" && unit) {
      S.lastUnit = unit.id;
      S.recent = [unit.id, ...(S.recent || []).filter(id => id !== unit.id)].slice(0, 20);
      S.unitOpen = S.unitOpen || {}; if (!S.unitOpen[unit.id]) S.unitOpen[unit.id] = Date.now();
      save();
    }
    const len = type === "review" ? Math.min(UC.reviewLen, reviewPool().n) : type === "omakase" ? UC.omakaseLen : type === "unit" ? UC.sessionLen : type === "drill" ? C.drill.len : type === "ex" ? C.ex.len : type === "route" ? C.route.len : type === "fac" ? C.ex.len : Infinity;
    session = { type, unit: unit || null, field: type === "omakase" && FIELD_BY[field] ? field : null, n: 0, len, wasDone: unit && type === "unit" ? unitDone(unit) : false, ok: 0, ms: 0, due0: reviewPool().n,
      // 初めての回（まだ見た地点がない）のおまかせ：紹介が続かないよう、2地点を紹介したら先に見た地点を置いてもらう（2026-12-22 Codex のレビュー 3・開発者の了承）
      first: type === "omakase" && !field && !ITEMS.some(it => usable(it) && isSeen(it)), firstQ: [] };
    nextQuestion();
  }
  function homeFor(qq) {
    const it = qq.it;
    if (qq.kind === "place" && it.kind === "exit") {
      // 出口を置く問題：その駅の出口が全部入る範囲
      return frameOf(ITEMS.filter(o => o.kind === "exit" && o.station === it.station).map(o => o.xy), 400); // 2026-12-14：700m→400m（寄って、駅の形・ホーム・建物が見えるところから始める）
    }
    if (qq.kind === "place") {
      if (it.kind === "x") {
        const pts = []; for (const rid of it.roads) { const r = XRBY[rid]; if (!r) continue; if (r.light) r.item.pts.forEach((p, i) => { if (i % 4 === 0) pts.push(p); }); else for (const a of r.axis) pts.push([a.x, a.y]); } if (!pts.length) pts.push(it.xy);
        const h = frameOf(pts, 5000);
        // 2026-12-19（スマホの試遊）：初期ピン（画面の中央）が交差点のほぼ上に出て、動かさずに正解になった（新大久保駅前）。区のときと同じく、中央を答えから離す
        if (qq.noWards) {
          const off = ((PAD_TOP - PAD_BOT) / 2) * h.mpp, cx = h.cx, cy = h.cy + off;
          const dx = cx - it.xy[0], dy = cy - it.xy[1], d = Math.hypot(dx, dy), need = C.place.offsetMin;
          if (d < need) { const a = d > 1 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2; return { cx: it.xy[0] + Math.cos(a) * need, cy: it.xy[1] + Math.sin(a) * need - off, mpp: h.mpp }; }
        }
        return h;
      }
      // 「〇〇はどこ？」：引きすぎると拡大の手間がかかるので、1.6km が約100px の縮尺（config の place.viewMpp）で、
      // その単元の区（単元でないときは地点の区）のおよそ中央を映す（開発者の希望）
      const wn = (session && session.type === "unit" && session.unit && session.unit.ft === "ward" && session.unit.fv) || WARD.get(it);
      const wc = WARDS.find(w => w.name === wn) || WARDS.find(w => w.name === WARD.get(it));
      const mpp = C.place.viewMpp || 16;
      if (wc) {
        let cx = wc.x, cy = wc.y;
        if (qq.noWards) {
          // 初期ピンあり（ピンは画面の中央から始まる）：正解が中央に近すぎたら、中央を正解から離す（中央＝正解にならないように）
          const dx = cx - it.xy[0], dy = cy - it.xy[1], d = Math.hypot(dx, dy), need = C.place.offsetMin;
          if (d < need) { const a = d > 1 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2; cx = it.xy[0] + Math.cos(a) * need; cy = it.xy[1] + Math.sin(a) * need; }
        }
        return { cx, cy: cy - ((PAD_TOP - PAD_BOT) / 2) * mpp, mpp };
      }
      const a = Math.random() * Math.PI * 2, d = 2500;
      return frameOf([[it.xy[0] + Math.cos(a) * d - 6000, it.xy[1] + Math.sin(a) * d - 6000], [it.xy[0] + Math.cos(a) * d + 6000, it.xy[1] + Math.sin(a) * d + 6000]], 12000);
    }
    // 施設（置く問題のほか）：縮尺の線が 200m くらいの寄ったところから（2026-12-18 開発者の希望。1km では建物の形が分からない）
    if (it.kind === "facility") { const mpp = C.view.facMpp || 1.3; return { cx: it.xy[0], cy: it.xy[1] - ((PAD_TOP - PAD_BOT) / 2) * mpp, mpp }; }
    if (it.kind === "x" || it.kind === "exit") { const mpp = C.view.xScaleM / (it.kind === "exit" ? 250 : 100); return { cx: it.xy[0], cy: it.xy[1] - ((PAD_TOP - PAD_BOT) / 2) * mpp, mpp }; }
    return frameOf(framePts(it), spanOf(it, it.kind === "road" ? 3000 : 2600));
  }
  function startQuestion(qq) {
    q = qq; pin = null;
    if (!q) return;
    if (!q.test) mode = "play";
    lastId = q.it.id;
    if (session) (session.hist = session.hist || []).push(q.it.id);
    if (q.kind === "place") {
      q.noWards = stOf(q.it).place.n === 0 && q.it.kind !== "exit"; // 1回目だけ初期ピン（2回目以降は何もない所から）。改札は駅のまわりだけ
    }
    q.home = homeFor(q); q.t0 = Date.now();
    if (q.kind === "place" && q.noWards) { pin = [q.home.cx, q.home.cy + ((PAD_TOP - PAD_BOT) / 2) * q.home.mpp]; q.moved = false; }
    animateView(q.home, q.seq && seqVoiceMode() ? 300 : 600);
    render(); updateUI();
    if (q.kind === "input") setTimeout(() => { const f = document.querySelector("#bar input.answer"); if (f) f.focus({ preventScroll: true }); }, 650);
  }
  function nextQuestion() {
    if (session && session.type === "unit" && !session.wasDone && unitDone(session.unit)) { session.wasDone = true; mode = "unitdone"; q = null; render(); updateUI(); return; }
    if (session && session.n >= session.len) { mode = "sessionend"; q = null; render(); updateUI(); return; }
    mode = "play";
    if (session && session.type === "drill") return startQuestion(drillQuestion());
    if (session && session.type === "seq") return startSeqQuestion();
    if (session && session.type === "ex") return startExQuestion();
    if (session && session.type === "route") return startRouteQuestion();
    if (session && session.type === "fac") return startFxQuestion();
    if (session && session.type === "omakase") return startQuestion(omakaseQuestion());
    if (session && session.type === "review") {
      const qq = reviewQuestion();
      if (!qq) { mode = "sessionend"; q = null; render(); updateUI(); return; }
      return startQuestion(qq);
    }
    startQuestion(choose(session && session.type === "unit" ? session.unit.items : null));
  }

  // ---------- 採点 ----------
  // ずれの評価（0 ぴったり・1 近い・2 おしい・3 遠い）。近い以上なら緑で出す。駅は駅版、交差点は交差点版と同じ目安
  const GRADE = { station: [300, 1000, 3000], x: [60, 200, 600], exit: [150, 300, 600], facility: [100, 300, 900], ic: [200, 500, 1200] }; // 出口は半径150m（2026-12-08）
  const gradeOf = (it, d) => { const g = GRADE[it.kind] || GRADE.x; return d <= g[0] ? 0 : d <= g[1] ? 1 : d <= g[2] ? 2 : 3; };
  const today = () => new Date().toLocaleDateString("sv");
  // count=false：新しい地点の紹介。今日の問題数・連続日数・セッションの問題数に数えない
  function touch(st, count = true) {
    st.lastQ = S.qn; S.qn += 1;
    if (!count) return;
    S.answers += 1; S.days[today()] = (S.days[today()] || 0) + 1; if (session) session.n += 1;
  }
  // 2026-12-19（m120 デザインの見直し）：ひと区切りのまとめ用に、このセッションの答えを数える（正解・置いたずれ・自己ベスト・覚えた）
  // 今日やったこと（記録の先頭の一行。2026-12-22 Codex のレビュー 8）：置いた地点・覚えた地点・順番ドリルで答えた駅。日が変わったら数え直す
  function dayTally(k, n = 1) {
    if (!n) return;
    if (!S.dayLog || S.dayLog.d !== today()) S.dayLog = { d: today() };
    S.dayLog[k] = (S.dayLog[k] || 0) + n; save();
  }
  function sRec(ok, o) {
    if (o && o.d != null) dayTally("place");
    if (o && o.mem) dayTally("mem", o.mem);
    if (!session || mode === "test") return;
    const r = session.res = session.res || { n: 0, ok: 0, pd: [], best: 0, mem: 0 };
    r.n += 1; if (ok) r.ok += 1;
    if (o && o.d != null) r.pd.push(o.d);
    if (o && o.best) r.best += 1;
    if (o && o.mem) r.mem += o.mem;
  }
  // 続けて遊んだ日数（1問でも答えた日が何日続いているか。今日まだ答えていなければ昨日まで）
  function streak() {
    const d = new Date(); let n = 0;
    if (!(S.days[today()] > 0)) d.setDate(d.getDate() - 1);
    for (;;) { const k = d.toLocaleDateString("sv"); if (S.days[k] > 0) { n++; d.setDate(d.getDate() - 1); } else break; }
    return n;
  }
  // ---------- 効果音（正解・不正解） ----------
  const SE_FILES = { ok: "se/correct.mp3", ng: "se/wrong.mp3" };
  // 鳴らし始める位置（秒）。外れの音は頭に約0.19秒の無音があり、印の震えと音がずれて感じられるので、正解の音（約0.02秒）にそろえて飛ばす
  //   （ファイルは加工しない。2026-12-22 Codex のレビュー 13）
  const SE_OFF = { ok: 0, ng: 0.165 };
  const SE_AC = window.AudioContext || window.webkitAudioContext;
  let seCtx = null;
  const seBuf = {}, seTag = {};
  // iPhone の消音スイッチに従い、ほかのアプリの音楽を止めない
  try { if (navigator.audioSession) navigator.audioSession.type = "ambient"; } catch (e) {}
  // 2026-12-21：ちょくちょく音が鳴らなくなり、そのまま戻らない（開発者の指摘）。iPhone では、マイク（音声認識）を使ったとき・
  //   アプリを切り替えたときなどに、音の仕組み（AudioContext）が「interrupted」になったり、「running」のまま時間が進まず
  //   音が出なくなったりする。そこで：止まっていたら（interrupted を含む）再開する／鳴らしたあと時間が進んでいなければ、
  //   次に画面に触れたときに作り直す／仕組みが動いていない間は、ふつうの音声ファイルの再生（Audio）で鳴らす
  const seRaw = {};
  let seBroken = false;
  function seMake() {
    if (seCtx) { try { seCtx.close(); } catch (e) {} }
    seCtx = null; for (const k in seBuf) delete seBuf[k];
    try { seCtx = new SE_AC(); } catch (e) { seCtx = null; return; }
    const c = seCtx;
    for (const [k, raw] of Object.entries(seRaw)) c.decodeAudioData(raw.slice(0), b => { if (seCtx === c) seBuf[k] = b; }, () => {});
  }
  function seInit() {
    if (seCtx || !SE_AC) return;
    seMake();
    for (const [k, url] of Object.entries(SE_FILES))
      fetch(url).then(r => r.arrayBuffer()).then(a => { seRaw[k] = a; const c = seCtx; if (c) c.decodeAudioData(a.slice(0), b => { if (seCtx === c) seBuf[k] = b; }, () => {}); }).catch(() => {});
  }
  // iPhone では、画面に触れたときでないと音を出す準備ができない。触れたときに：作り直しが要れば作り直し、止まっていれば再開し、
  //   ふつうの再生（Audio）も一度だけ音を消して鳴らしておく（触れていないとき＝声で答えたときにも鳴らせるように）
  let seTagPrimed = false;
  const seUnlock = () => {
    if (seBroken && SE_AC) { seBroken = false; seMake(); }
    seInit();
    if (seCtx && seCtx.state !== "running" && seCtx.state !== "closed") seCtx.resume().catch(() => {});
    if (seCtx && seCtx.state === "closed") seMake();
    if (!seTagPrimed) {
      seTagPrimed = true;
      for (const [k, url] of Object.entries(SE_FILES)) {
        try { const a = seTag[k] || (seTag[k] = new Audio(url)); a.muted = true; const pr = a.play(); const done = () => { a.pause(); a.currentTime = 0; a.muted = false; }; if (pr && pr.then) pr.then(done, () => { a.muted = false; seTagPrimed = false; }); else done(); } catch (e) {}
      }
    }
  };
  window.addEventListener("pointerdown", seUnlock, true);
  window.addEventListener("touchend", seUnlock, true);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && seCtx && seCtx.state !== "running" && seCtx.state !== "closed") seCtx.resume().catch(() => {}); });
  // 声で進めるドリル（マイクが入りっぱなし）の間は、効果音を半分の大きさに（2026-12-21 開発者：ドリルの音だけ大きい。
  //   マイクを使っている間は iPhone が音の出し方を切り替えるため）。Audio の volume は iPhone では効かないので、Web Audio のときだけ効く
  const seVol = () => (seqVoiceActive() ? 0.5 : 1);
  function playTag(k) {
    try { const a = seTag[k] || (seTag[k] = new Audio(SE_FILES[k])); a.muted = false; a.volume = seVol(); a.currentTime = SE_OFF[k] || 0; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  function playSE(k) {
    if (S.settings && S.settings.seOff) return;
    seInit();
    if (seCtx && seCtx.state !== "running" && seCtx.state !== "closed") seCtx.resume().catch(() => {});
    if (seCtx && seCtx.state === "running" && seBuf[k] && !seBroken) {
      const c = seCtx, t0 = c.currentTime;
      try { const src = c.createBufferSource(); src.buffer = seBuf[k]; const g = c.createGain(); g.gain.value = seVol(); src.connect(g); g.connect(c.destination); src.start(0, SE_OFF[k] || 0); } catch (e) { seBroken = true; playTag(k); return; }
      // 時間が進んでいなければ（音が出ていない）、代わりに Audio で鳴らし、次に触れたときに作り直す
      setTimeout(() => { if (seCtx === c && c.currentTime === t0) { seBroken = true; playTag(k); } }, 150);
      return;
    }
    if (seCtx && seCtx.state !== "running") seBroken = true;
    playTag(k);
  }
  function finishPresent() {
    const it = q.it, st = stOf(it);
    st.stage = 1; st.presentQ = S.qn; touch(st, false);
    if (session && session.first) session.firstQ.push(it.id);
    save(); nextQuestion();
  }
  // 下の操作部（#bar）で、押した直後（0.25秒以内）の同じ所（30px 以内）の2度押しは無視する。
  //   4択を押した指がそのまま「次へ」を押して、答え合わせを飛ばしていた（揺れる車内など。2026-12-22 Codex のレビュー 5）
  let lastBarClick = null;
  document.addEventListener("click", e => {
    const bar0 = document.getElementById("bar");
    if (!bar0 || !bar0.contains(e.target)) return;
    const now = performance.now(), l = lastBarClick;
    if (l && now - l.t < 250 && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 30 && e.detail > 0) { e.stopPropagation(); e.preventDefault(); return; }
    lastBarClick = { t: now, x: e.clientX, y: e.clientY };
  }, true);
  function answerChoice(o) {
    if (!q || q.answered) return;
    if (q.drill) return answerDrill(o);
    const it = q.it, st = stOf(it), ok = o === it;
    touch(st);
    if (ok) { st.ok1 += 1; if (st.ok1 >= cfg.choiceToInput && st.stage < 3) { st.stage = 3; toast(`段階が上がった　<b>${esc(it.name)}</b>：次からは名前を入力`, "", 500); } else if (st.stage === 1) st.stage = 1; }
    else { st.ok1 = 0; } // 4択で外したら、正解の数をやり直す（「新しい〇〇」の提示は最初の1回だけなので、段階0には戻さない）
    save();
    q.answered = true; q.picked = o; q.ok = ok;
    sRec(ok);
    playSE(ok ? "ok" : "ng");
    q.home = it.kind === "road" ? frameOf([...framePts(it), ...(ok ? [] : framePts(o))], 1500) : frameOf(q.opts.flatMap(framePts), 1500);
    animateView(q.home, 600);
    render(); updateUI();
  }
  function answerDrill(o) {
    const it = q.it, st = S.it[it.id] || freshSt(), ok = o === it, ms = Date.now() - (q.t0 || Date.now());
    // ドリルは段階を変えない（2026-12-08 開発者の判断。前は正解で段階が上がり、通常の出題で紹介を飛ばして入力になっていた）
    st.lastQ = S.qn; S.qn += 1; S.answers += 1; S.days[today()] = (S.days[today()] || 0) + 1; session.n += 1;
    if (!S.it[it.id] || S.it[it.id].stage == null) delete S.it[it.id]; // 見たことにしない
    session.ms += ms; if (ok) session.ok += 1;
    save();
    q.answered = true; q.picked = o; q.ok = ok;
    playSE(ok ? "ok" : "ng");
    // 正解でも外しても、次へは手で（2026-12-08 開発者の希望。前は正解なら 0.2秒で自動で次へ）
    if (ok) { render(); updateUI(); return; }
    // 外したとき：正解の駅とそのまわりを映す
    q.home = frameOf(framePts(it), spanOf(it, 2600));
    animateView(q.home, 500);
    render(); updateUI();
  }
  // ---------- 演習：住所即答（2026-12-10） ----------
  //   住所（町名 → 丁目 → 番）を見て、その場所を地図に置く。1問 C.ex.sec 秒・C.ex.len 問。覚えた・見たには数えない（別の技能）
  //   正解：町名・丁目は、その範囲の中に置けたら。番は、置いた所に一番近い番の点が、その番のものなら（丁目の中だけ）。外れたら範囲までのずれを出す
  //   データ（data/addr.js）は大きいので、演習を開いたときに読み込む
  let ADDR = null, addrLoading = false;
  const EX_LV = [{ id: 1, label: "町名", ex: "広尾" }, { id: 2, label: "丁目", ex: "広尾4丁目" }, { id: 3, label: "番", ex: "広尾4丁目1番" }];
  function loadAddr(cb) {
    if (ADDR) return cb && cb();
    if (!window.TOKYO_ADDR) {
      if (addrLoading) return; addrLoading = true;
      const sc = document.createElement("script"), v = (document.querySelector('script[src*="game.js"]').getAttribute("src").match(/\?v=[^"&]*/) || [""])[0];
      sc.src = "data/addr.js" + v;
      sc.onload = () => { addrLoading = false; loadAddr(cb); };
      sc.onerror = () => { addrLoading = false; toast("住所のデータを読み込めませんでした", "", 0); };
      document.head.appendChild(sc); return;
    }
    const D = window.TOKYO_ADDR, towns = [];
    const unflat = f => { const out = []; let x = 0, y = 0; for (let i = 0; i < f.length; i += 2) { x += f[i]; y += f[i + 1]; out.push([x, y]); } return out; };
    for (const [ci, name, chs] of D.towns) {
      const t = { city: D.cities[ci], name, ch: [] };
      for (const e of chs) {
        const rings = e.p.map(unflat);
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const r of rings) for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        const ban = (e.b || []).map(a => ({ no: a[0], pts: unflat(a.slice(1)) }));
        const big = rings.reduce((p, r) => r.length > p.length ? r : p, rings[0]);
        // 名前を出す位置：番の点があれば範囲の中心に近い点、なければ一番大きい輪の頂点の平均
        let c = [big.reduce((s, p) => s + p[0], 0) / big.length, big.reduce((s, p) => s + p[1], 0) / big.length];
        if (ban.length) { const m = [(x0 + x1) / 2, (y0 + y1) / 2]; let bd = Infinity; for (const b of ban) for (const p of b.pts) { const d = Math.hypot(p[0] - m[0], p[1] - m[1]); if (d < bd) { bd = d; c = p; } } }
        t.ch.push({ town: t, c: e.c, rings, bb: [x0, y0, x1, y1], ban, cxy: c, d: rings.map(r => "M" + r.map(p => p[0] + " " + p[1]).join("L") + "Z").join("") });
      }
      towns.push(t);
    }
    ADDR = { towns, cities: D.cities, chomes: towns.flatMap(t => t.ch) };
    cb && cb();
  }
  const zen = n => String(n);
  const chName = ch => ch.c ? `${ch.town.name}${zen(ch.c)}丁目` : ch.town.name;
  const inRings = (p, rings) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [x1, y1] = r[j], [x2, y2] = r[i]; if ((y1 > p[1]) !== (y2 > p[1]) && p[0] < (x2 - x1) * (p[1] - y1) / (y2 - y1) + x1) c = !c; } return c; };
  const inCh = (p, ch) => p[0] >= ch.bb[0] && p[0] <= ch.bb[2] && p[1] >= ch.bb[1] && p[1] <= ch.bb[3] && inRings(p, ch.rings);
  // 範囲の縁でいちばん近い点
  function nearEdge(p, chs) {
    let best = null, bd = Infinity;
    for (const ch of chs) for (const r of ch.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[j], b = r[i], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
      const u = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
      const x = a[0] + u * dx, y = a[1] + u * dy, d = Math.hypot(p[0] - x, p[1] - y);
      if (d < bd) { bd = d; best = [x, y]; }
    }
    return { xy: best, d: bd };
  }
  const chAt = p => ADDR.chomes.find(ch => inCh(p, ch)) || null;
  function nearBan(p, ch) {
    let best = null, bd = Infinity;
    for (const b of ch.ban) for (const q2 of b.pts) { const d = Math.hypot(q2[0] - p[0], q2[1] - p[1]); if (d < bd) { bd = d; best = { b, xy: q2, d }; } }
    return best;
  }
  const exAreaLabel = a => a === "all" ? "全域" : a;
  const exKey = (lv, area) => lv + "|" + area;
  // 出題の候補（区で絞る）。番は住居表示を実施している丁目だけ
  function exPool(lv, area) {
    const ts = ADDR.towns.filter(t => area === "all" || t.city === area);
    if (lv === 1) return ts.map(t => ({ t }));
    const chs = ts.flatMap(t => t.ch);
    if (lv === 2) return chs.map(ch => ({ ch }));
    return chs.flatMap(ch => ch.ban.map(b => ({ ch, b })));
  }
  function exQuestion() {
    const { lv, area } = session.unit;
    const pool = exPool(lv, area), used = session.used || (session.used = new Set());
    const keyOf = o => o.t ? o.t.city + o.t.name : o.b ? chName(o.ch) + o.ch.town.city + "|" + o.b.no : o.ch.town.city + chName(o.ch);
    let o = null;
    for (let k = 0; k < 50 && !o; k++) { const c = pick(pool); if (!used.has(keyOf(c))) o = c; }
    if (!o) o = pick(pool);
    used.add(keyOf(o));
    const t = o.t || o.ch.town, chs = o.t ? o.t.ch : [o.ch];
    const name = o.t ? t.name : o.b ? `${chName(o.ch)}${o.b.no}番` : chName(o.ch);
    const cxy = o.b ? o.b.pts[0] : chs[0].cxy;
    return { kind: "addr", lv, it: { id: "addr:" + keyOf(o), kind: "addr", name, xy: cxy }, city: t.city, chs, ban: o.b || null, tgt: o, sec: C.ex.sec };
  }
  function exHome() {
    const { area } = session.unit;
    // 2026-12-19（スマホの試遊）：全域のとき、23区全体の縮尺で8秒のうちに丁目を押すのは厳しかった。問題の区・市を映す（区・市は問題文に出ている）
    const city = area === "all" ? q && q.city : area;
    if (!city) return fitAll();
    const pts = [];
    for (const t of ADDR.towns) if (t.city === city) for (const ch of t.ch) pts.push([ch.bb[0], ch.bb[1]], [ch.bb[2], ch.bb[3]]);
    if (!pts.length) return fitAll();
    return frameOf(pts, 3000);
  }
  let exTimer = null;
  function startEx(lv, area) {
    loadAddr(() => {
      S.lastEx = { lv, area }; save();
      startSession("ex", { lv, area, full: `住所即答（${EX_LV[lv - 1].label}・${exAreaLabel(area)}）` });
    });
  }
  function startExQuestion() {
    const qq = exQuestion();
    q = qq; pin = null; mode = "play"; lastId = q.it.id;
    q.home = exHome(); q.t0 = q.start = Date.now();
    animateView(q.home, 500);
    render(); updateUI();
    clearInterval(exTimer);
    exTimer = setInterval(() => {
      if (!q || q.kind !== "addr" || q.answered || mode !== "play") { clearInterval(exTimer); return; }
      const left = q.sec - (Date.now() - q.start) / 1000;
      const bar = document.querySelector(".timer i"); if (bar) bar.style.width = Math.max(0, 100 * left / q.sec) + "%";
      if (left <= 0) { clearInterval(exTimer); answerAddr(true); }
    }, 100);
  }
  function answerAddr(timeout) {
    if (!q || q.answered) return;
    if (!timeout && !pin) return;
    clearInterval(exTimer);
    const ms = Date.now() - q.start, p = timeout ? null : pin;
    let ok = false, d = null, near = null, dir = "", land = null, landBan = null;
    if (p) {
      land = chAt(p);
      if (q.ban) {
        const ch = q.chs[0];
        if (land === ch) { landBan = nearBan(p, ch); ok = !!landBan && landBan.b === q.ban; }
        if (!ok) { let bd = Infinity; for (const x of q.ban.pts) { const dd = Math.hypot(x[0] - p[0], x[1] - p[1]); if (dd < bd) { bd = dd; near = x; } } d = bd; }
      } else {
        ok = q.chs.some(ch => inCh(p, ch));
        if (!ok) { const e = nearEdge(p, q.chs); d = e.d; near = e.xy; }
      }
      if (near) dir = dirOf(p[0] - near[0], p[1] - near[1]);
      if (land && land.ban.length && !landBan) landBan = nearBan(p, land);
    }
    session.n += 1; session.ms += ms; if (ok) session.ok += 1; else if (d != null) session.dsum = (session.dsum || 0) + d;
    S.answers += 1; S.days[today()] = (S.days[today()] || 0) + 1; save();
    q.answered = true; q.ok = ok; q.result = { tap: p, d, near, dir, land, landBan, ms, timeout: !!timeout };
    pin = null;
    playSE(ok ? "ok" : "ng");
    const pts = [];
    for (const ch of q.chs) pts.push([ch.bb[0], ch.bb[1]], [ch.bb[2], ch.bb[3]]);
    if (p) pts.push(p);
    q.home = frameOf(pts, q.ban ? 400 : 900);
    animateView(q.home, 600);
    render(); updateUI();
  }
  function exUI() {
    const lvl = EX_LV[q.lv - 1].label;
    const addr = `${esc(q.city)} <span class="big">${esc(q.it.name)}</span>`;
    if (!q.answered) {
      top.innerHTML = `<span class="tag">住所即答・${esc(lvl)}</span><div class="pname">${addr}</div>`;
      sub.innerHTML = q.ban ? "その番の場所をタップして「ここに置く」" : `その${q.lv === 1 ? "町" : "丁目"}の中をタップして「ここに置く」`;
      const tb = document.createElement("div"); tb.className = "timer"; tb.innerHTML = `<i style="width:${Math.max(0, 100 - 100 * (Date.now() - q.start) / 1000 / q.sec)}%"></i>`; bar.appendChild(tb);
      bar.appendChild(btn("ここに置く", "primary", () => answerAddr(false), !pin));
      bar.appendChild(menuRow());
      return;
    }
    const r = q.result;
    top.innerHTML = ansTop(`${esc(q.city)} ${esc(q.it.name)}`, "", r.timeout ? `<span class="miss">時間切れ</span>` : "");
    const lines = [];
    if (r.tap) {
      if (!q.ok && r.d != null) lines.push(r.d < 1 ? "範囲の境目" : `${q.ban ? "その番" : "範囲"}から${r.dir}に ${fmt(r.d)} ずれた`);
      const landTxt = r.land ? `${r.land.town.city !== q.city ? esc(r.land.town.city) + " " : ""}${esc(chName(r.land))}${r.landBan ? " " + r.landBan.b.no + "番" : ""}` : "範囲の外（23区・武蔵野市・三鷹市の外か、海・川など）";
      lines.push(`置いた所：${landTxt}`);
    }
    // 近くの駅（2026-12-19 スマホの試遊：答えの画面に駅の名前がなかった）。地図にも駅の印と名前を出す（drawAddr）
    const ns = addrStations();
    lines.push(`${fmtSec(r.ms)}${ns.length ? `　近くの駅：${ns.map(o => esc(o.name)).join("・")}` : ""}`);
    sub.innerHTML = lines.join("<br>");
    bar.appendChild(row(btn("次へ", "primary next", nextQuestion)));
    bar.appendChild(menuRow());
  }
  // 地図に描く（render から）
  // 住所の答えに近い駅（1.5km 以内、近い順に2つまで）
  function addrStations() {
    const c = q.it.xy;
    return STATION_ITEMS.map(st => ({ st, d: Math.hypot(st.xy[0] - c[0], st.xy[1] - c[1]) })).filter(o => o.d <= 1500).sort((a, b) => a.d - b.d).slice(0, 2).map(o => o.st);
  }
  function drawAddr(label) {
    if (!q || q.kind !== "addr") return;
    const r = q.result;
    if (!q.answered) {
      if (pin) {
        O("pinring", pin[0], pin[1], OVM, "circle", { cx: 0, cy: 0, r: 15, class: "pin-ring" });
        O("pin", pin[0], pin[1], OVM, "circle", { cx: 0, cy: 0, r: 7, class: "pin" }, undefined, { obst: 8 });
      }
      return;
    }
    // 置いた所の丁目（正解の範囲と別のとき）：点線の枠と名前
    if (r.land && !q.chs.includes(r.land)) {
      E("ad:land", "path", { d: r.land.d, class: "addr-land" }, G.hl);
      label("adl:land", r.land.cxy[0], r.land.cxy[1], chName(r.land), "miss", 12, { anchor: "middle", dy: 4, prio: 2 });
    }
    // 正解の範囲（町名なら丁目ごとに番号も）
    q.chs.forEach((ch, i) => {
      E("ad:" + i, "path", { d: ch.d, class: "addr-area" + (q.ban ? " sub" : "") }, G.hl);
      if (!q.ban) label("adl:" + i, ch.cxy[0], ch.cxy[1], q.lv === 1 && ch.c ? ch.c + "丁目" : chName(ch), "good", q.lv === 1 ? 12 : 14, { anchor: "middle", dy: 4, prio: q.lv === 1 ? 2 : 0 });
    });
    // 番：その丁目の番の位置を番号で（正解の番は大きく）
    if (q.ban) {
      const ch = q.chs[0];
      for (const b of ch.ban) {
        const me = b === q.ban;
        b.pts.forEach((p2, k) => {
          if (me) O(`ab:${b.no}:${k}`, p2[0], p2[1], OVM, "circle", { cx: 0, cy: 0, r: 7, class: "addr-ban" }, undefined, { obst: 7 });
          label(`abl:${b.no}:${k}`, p2[0], p2[1], me ? b.no + "番" : String(b.no), me ? "good" : "faint", me ? 14 : 11, { anchor: "middle", dy: me ? -10 : 4, prio: me ? 0 : 5, maxM: me ? Infinity : 4 });
        });
      }
    }
    for (const st of addrStations()) {
      O("ads:" + st.id, st.xy[0], st.xy[1], OVM, "use", { href: "#ic-train", x: -7.5, y: -7.5, width: 15, height: 15, class: "st-ic" }, undefined, { obst: 8 });
      label("adsl:" + st.id, st.xy[0], st.xy[1], st.name, "", 13, { dx: 11, dy: 4, prio: 1 });
    }
    if (r.tap) {
      if (r.near) E("err", "line", { x1: r.tap[0], y1: r.tap[1], x2: r.near[0], y2: r.near[1], class: "err" }, G.marks);
      O("g:ans", r.tap[0], r.tap[1], OVM, "circle", { cx: 0, cy: 0, r: 6, class: "pin" }, undefined, { obst: 7 });
      if (r.near && r.d >= 1) label("gd:ans", (r.tap[0] + r.near[0]) / 2, (r.tap[1] + r.near[1]) / 2, fmt(r.d), "dist miss", 14, { anchor: "middle", dy: 18, prio: 0 });
    }
  }
  // ---------- 演習：経路選択（2026-12-10） ----------
  //   目的地（駅・交差点・施設）に向かって車が走り、交差点の手前で止まる。どちらへ曲がるかを選ぶ（1問＝交差点3つ・C.route.len 問）
  //   正解：その道から目的地までの距離（一方通行と、地図データにある右折禁止などの規制を守った最短）がいちばん短いもの。
  //     ほぼ同じ距離（C.route.tieM 以内）も正解。規制のデータがない交差点は、2番目に短い道も C.route.lenientM 以内の遠回りなら正解
  //     （データにない右折禁止で、正しい道を×にしないため）
  //   外したら、選んだ道をそのまま走る。余計にかかった距離を足していく（LIFE はなし）。外した交差点は、あとの問題でもう一度出やすくする
  //   道路網（data/route.js）は大きいので、演習を開いたときに読み込む
  let RT = null, rtLoading = false;
  function loadRoute(cb) {
    if (RT) return cb && cb();
    if (!window.TOKYO_ROUTE) {
      if (rtLoading) return; rtLoading = true;
      const sc = document.createElement("script"), v = (document.querySelector('script[src*="game.js"]').getAttribute("src").match(/\?v=[^"&]*/) || [""])[0];
      sc.src = "data/route.js" + v;
      sc.onload = () => { rtLoading = false; loadRoute(cb); };
      sc.onerror = () => { rtLoading = false; toast("道路のデータを読み込めませんでした", "", 0); };
      document.head.appendChild(sc); return;
    }
    const D = window.TOKYO_ROUTE, NN = D.nodes.length / 2;
    const xy = i => [D.nodes[2 * i], D.nodes[2 * i + 1]];
    const E2 = [], outE = Array.from({ length: NN }, () => []), inE = Array.from({ length: NN }, () => []);
    D.segs.forEach((s, si) => {
      const [a, b, w, o, len] = s, pts = [xy(a)];
      let x = pts[0][0], y = pts[0][1];
      for (let i = 5; i < s.length; i += 2) { x += s[i]; y += s[i + 1]; pts.push([x, y]); }
      pts.push(xy(b));
      const add = (f, t, p) => { const e = { id: E2.length, seg: si, from: f, to: t, w, len, pts: p }; E2.push(e); outE[f].push(e); inE[t].push(e); };
      if (o >= 0) add(a, b, pts);
      if (o <= 0) add(b, a, pts.slice().reverse());
    });
    const cid = new Int32Array(NN).map((_, i) => -1 - i);
    D.clusters.forEach((m, k) => m.forEach(n => { cid[n] = k; }));
    const restr = new Map();
    for (const [v, f, t, k] of D.restr) { if (!restr.has(v)) restr.set(v, []); restr.get(v).push({ f, t, k }); }
    const unsure = new Set(D.unsure);
    const members = c => c >= 0 ? D.clusters[c] : [-1 - c];
    RT = { E: E2, outE, inE, xy, cid, restr, unsure, members, ways: D.ways, NN, ver: D.segs.length + ":" + NN };
    cb && cb();
  }
  // 曲がってよいか（同じ区間の折り返しはしない。規制：入る道 → 出る道）
  function rtAllowed(e1, e2) {
    if (e1.seg === e2.seg) return false;
    const rs = RT.restr.get(e1.to);
    if (rs) for (const r of rs) if (r.f === e1.w) { if (r.k === 0 && r.t === e2.w) return false; if (r.k === 1 && r.t !== e2.w) return false; }
    return true;
  }
  // 目的地までの距離（各道の終わりから）：目的地から逆にたどる
  function rtDist(dest) {
    const dist = new Float64Array(RT.E.length).fill(Infinity), heap = [];
    const push = (d, e) => { heap.push([d, e]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    for (const e of RT.inE[dest]) { dist[e.id] = 0; push(0, e.id); }
    while (heap.length) {
      const [d, id] = pop(); if (d > dist[id]) continue;
      const e = RT.E[id], nd = d + e.len;
      for (const p of RT.inE[e.from]) if (nd < dist[p.id] && rtAllowed(p, e)) { dist[p.id] = nd; push(nd, p.id); }
    }
    return dist;
  }
  const angOf = (a, b) => Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  // 線の始まりから m メートル先の点
  function along(pts, m) { let acc = 0; for (let i = 1; i < pts.length; i++) { const L2 = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc + L2 >= m) { const u = (m - acc) / (L2 || 1); return [pts[i - 1][0] + u * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + u * (pts[i][1] - pts[i - 1][1])]; } acc += L2; } return pts[pts.length - 1]; }
  const tailPt = (pts, m) => along(pts.slice().reverse(), m);
  // 交差点（まとめた点の束）に e で入ったときの出口。束の中は規制を守ってたどる
  function rtExits(e, dist) {
    const c = RT.cid[e.to], inC = n => RT.cid[n] === c;
    const best = new Map(), seen = new Map(), st = [[e, 0, []]];
    while (st.length) {
      const [cur, d, path] = st.pop();
      for (const x of RT.outE[cur.to]) {
        if (!rtAllowed(cur, x)) continue;
        if (inC(x.to) && x.len <= 120) { const k = x.id, nd = d + x.len; if ((seen.get(k) ?? Infinity) <= nd || path.length > 6) continue; seen.set(k, nd); st.push([x, nd, [...path, x]]); continue; }
        const cost = d + x.len + dist[x.id];
        if (!best.has(x.id) || best.get(x.id).inner > d) best.set(x.id, { x, inner: d, path: [...path, x], cost });
      }
    }
    const a0 = angOf(tailPt(e.pts, 30), e.pts[e.pts.length - 1]);
    const opts = [];
    for (const o of best.values()) {
      const x = o.x; let r = (angOf(x.pts[0], along(x.pts, 30)) - a0) * 180 / Math.PI;
      while (r > 180) r -= 360; while (r <= -180) r += 360;
      o.turn = r; o.uturn = Math.abs(r) > 155;
      opts.push(o);
    }
    const real = opts.filter(o => !o.uturn && isFinite(o.cost));
    return real.length ? real : opts.filter(o => isFinite(o.cost));
  }
  // 選択肢の道の名前：東京都の通称道路名（ゲームの通りのデータ）に重なる道は通称で（2026-12-19 スマホの試遊：「北品川四谷線」など
  //   OSM の名前が都道の正式な路線名で、現場の呼び方とちがった）。重ならない道は OSM の名前のまま
  let rtRoadGrid = null;
  function rtWayName(x) {
    const osm = RT.ways[x.w][0] || "";
    if (!rtRoadGrid) {
      rtRoadGrid = new Grid(150);
      for (const it of ITEMS) if (it.kind === "road") {
        const n = it.lines.length + (it.linesMinor || []).length;
        for (const pts of it.polys.slice(0, n)) for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          for (let t = 0; t <= L; t += 60) rtRoadGrid.add(a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L, { it, a, b });
        }
      }
    }
    // 道の中ほど（交差点から離れた所）の点と向き
    const L = x.pts.reduce((s, p, i) => i ? s + Math.hypot(p[0] - x.pts[i - 1][0], p[1] - x.pts[i - 1][1]) : 0, 0);
    let best = null, bd = 25;
    for (const f of [0.35, 0.65]) {
      const m = Math.min(L * f, 200), p = along(x.pts, m), p2 = along(x.pts, Math.min(L, m + 20)), ang = Math.atan2(p2[1] - p[1], p2[0] - p[0]);
      rtRoadGrid.near(p[0], p[1], 90, v => {
        const { a, b } = v, dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; if (!L2) return;
        const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)), d = Math.hypot(a[0] + u * dx - p[0], a[1] + u * dy - p[1]);
        let da = Math.abs(Math.atan2(dy, dx) - ang) % Math.PI; if (da > Math.PI / 2) da = Math.PI - da;
        if (d < bd && da < 0.45) { bd = d; best = v.it; }
      });
    }
    return best ? best.name : osm;
  }
  const turnLabel = r => Math.abs(r) < 25 ? "直進" : Math.abs(r) < 65 ? (r > 0 ? "斜め左" : "斜め右") : (r > 0 ? "左折" : "右折");
  const rtHasData = c => { const ms = RT.members(c); return ms.some(n => RT.restr.has(n)) && !ms.some(n => RT.unsure.has(n)); };
  function rtJudge(e, opts) {
    const s = opts.slice().sort((a, b) => a.cost - b.cost), best = s[0].cost, data = rtHasData(RT.cid[e.to]);
    for (const o of opts) o.ok = o.cost - best <= C.route.tieM;
    if (!data && s[1] && !s[1].ok && s[1].cost - best <= C.route.lenientM) s[1].ok = s[1].lenient = true;
    // 同じ向きの名前が重なったら番号を付ける
    const cnt = {}; for (const o of opts) { o.label = turnLabel(o.turn); cnt[o.label] = (cnt[o.label] || 0) + 1; }
    opts.sort((a, b) => b.turn - a.turn);
    const k = {}; for (const o of opts) if (cnt[o.label] > 1) { k[o.label] = (k[o.label] || 0) + 1; o.label += "（" + "①②③④"[k[o.label] - 1] + "）"; }
    return { best, data };
  }
  // 次に止まる交差点まで走る（曲がる所のない交差点は、そのまま進む）。戻り値：走った道の列と、止まった交差点
  function rtRun(e, dist, dest) {
    const path = [e]; let cur = e, total = 0;
    for (let guard = 0; guard < 60; guard++) {
      if (RT.cid[cur.to] === RT.cid[dest] || cur.to === dest) return { path, arrived: true };
      const opts = rtExits(cur, dist);
      if (!opts.length) return { path, arrived: false, stuck: true };
      if (opts.length >= 2) return { path, stop: cur, opts };
      for (const x of opts[0].path) path.push(x);
      cur = opts[0].path[opts[0].path.length - 1]; total += cur.len;
      if (total > 8000) return { path, stop: cur, opts: rtExits(cur, dist) };
    }
    return { path, arrived: false, stuck: true };
  }
  // 最短の道順（e の終わりから目的地まで）
  function rtBestPath(e, dist, dest) {
    const out = []; let cur = e;
    for (let g = 0; g < 400 && cur.to !== dest && dist[cur.id] > 0; g++) {
      let nx = null, nb = Infinity;
      for (const x of RT.outE[cur.to]) if (rtAllowed(cur, x) && x.len + dist[x.id] < nb) { nb = x.len + dist[x.id]; nx = x; }
      if (!nx) break; out.push(nx); cur = nx;
    }
    return out;
  }
  const rtTargets = area => ITEMS.filter(it => (it.kind === "station" || it.kind === "x" || it.kind === "facility") && usable(it) && (area === "all" || WARD.get(it) === area));
  function rtNearestNode(p) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < RT.NN; i++) { const q2 = RT.xy(i), d = Math.hypot(q2[0] - p[0], q2[1] - p[1]); if (d < bd) { bd = d; best = i; } }
    return { n: best, d: bd };
  }
  // 問題を作る：目的地を選び、そこまでの距離が段階に合う道のうち、次の交差点で曲がる道を選べるものを出発点にする
  function rtQuestion() {
    const { area } = session.unit, i = session.n, ladder = C.route.ladder, want = ladder[Math.min(i, ladder.length - 1)];
    const lo = want * 0.7, hi = want * 1.3, targets = rtTargets(area);
    S.rtMiss = (S.rtMiss || []).filter(m => m.v === RT.ver);
    for (let tries = 0; tries < 30; tries++) {
      const it = pick(targets); if (!it) break;
      const nn = rtNearestNode(it.xy); if (nn.d > 250) continue;
      const dist = rtDist(nn.n);
      let cands = null;
      // 前に外した交差点（4割ほど）
      if (S.rtMiss.length && Math.random() < 0.4) cands = S.rtMiss.map(m => RT.E[m.e]).filter(e => e && dist[e.id] > 400 && dist[e.id] < hi * 2);
      if (!cands || !cands.length) cands = RT.E.filter(e => dist[e.id] >= lo && dist[e.id] <= hi && e.len >= 60);
      const used = session.rtUsed || (session.rtUsed = []);
      if (tries < 20 && used.some(u => u.t === it.id)) continue; // 同じ目的地を1回の中で続けない
      for (let k = 0; k < 40 && cands.length; k++) {
        const e = pick(cands), opts = rtExits(e, dist);
        if (opts.length < 2) continue;
        const s = opts.map(o => o.cost).sort((a, b) => a - b);
        if (s[1] - s[0] < 60) continue; // どれでもほぼ同じ距離の交差点は出さない
        // 2026-12-19（スマホの試遊）：白金台でほぼ同じ交差点を2回続けて出した。1回（5問）の中で、前の問題の出発点・止まった交差点から 500m 以内では始めない
        const p0 = RT.xy(e.to);
        if (tries < 25 && used.some(u => u.pts.some(q2 => Math.hypot(q2[0] - p0[0], q2[1] - p0[1]) < 500))) continue;
        // 2026-12-19：「交差点3つ」なのに2つで着いて、直進だけだった（同愛記念病院）。最短で走ったときに、止まる交差点が steps 個あり、
        //   そのうち1つは曲がる（直進でない）ものだけを出す
        const sim = rtSimulate(e, dist, nn.n);
        if (tries < 25 && (sim.stops.length < C.route.steps || !sim.turn)) continue;
        used.push({ t: it.id, pts: [p0, ...sim.stops.map(n => RT.xy(n))] });
        return { kind: "route", it: { id: "rt:" + e.id + ":" + it.id, kind: "route", name: it.name, xy: RT.xy(nn.n) }, dest: nn.n, target: it, dist, start: e, cur: e, step: 0, steps: C.route.steps, picks: [], extra: 0, ok: 0, trail: [e], startCost: dist[e.id], phase: "drive" };
      }
    }
    return null;
  }
  // 最短の道を選び続けたときに止まる交差点（rtRun と同じ止まり方）と、曲がる所があるか
  function rtSimulate(e, dist, dest) {
    const stops = []; let cur = e, turn = false;
    for (let g = 0; g < C.route.steps; g++) {
      const run = rtRun(cur, dist, dest);
      if (!run.stop) break;
      stops.push(run.stop.to);
      const best = run.opts.slice().sort((a, b) => a.cost - b.cost)[0];
      if (Math.abs(best.turn) >= 25) turn = true;
      cur = best.path[best.path.length - 1];
    }
    return { stops, turn };
  }
  function rtHome(qq, p) { return frameOf([p], C.route.viewM); }
  let rtAnim = null;
  // 車を道の列に沿って動かす（描き直さず、車と走った線だけ動かす）
  function rtDrive(edges, done) {
    const pts = [];
    for (const e of edges) for (const p of e.pts) { const l = pts[pts.length - 1]; if (!l || l[0] !== p[0] || l[1] !== p[1]) pts.push(p); }
    let total = 0; const cum = [0];
    for (let i = 1; i < pts.length; i++) { total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(total); }
    const stopAt = Math.max(0, total - 25); // 交差点の手前で止まる
    // 今の車の位置から走りだす（最初の道の上で、いちばん近い所）
    let m0 = 0;
    if (q.car) { let bd = Infinity; const lim = edges[0].len + 5; for (let i = 1; i < pts.length && cum[i - 1] <= lim; i++) { const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, u = L2 ? Math.max(0, Math.min(1, ((q.car[0] - a[0]) * dx + (q.car[1] - a[1]) * dy) / L2)) : 0, d = Math.hypot(a[0] + u * dx - q.car[0], a[1] + u * dy - q.car[1]); if (d < bd) { bd = d; m0 = cum[i - 1] + u * Math.sqrt(L2); } } }
    m0 = Math.min(m0, stopAt);
    const dur = Math.min(2600, Math.max(500, (stopAt - m0) / C.route.speed * 1000));
    const q0 = q, t0 = performance.now();
    animateView(rtHome(q, along(pts, stopAt)), dur);
    cancelAnimationFrame(rtAnim);
    const step = now => {
      if (q !== q0) return;
      const u = Math.min(1, (now - t0) / dur), m = m0 + ease(u) * (stopAt - m0);
      q.car = along(pts, m); let j = 1; while (j < cum.length - 1 && cum[j] < m) j++;
      q.carAng = angOf(pts[j - 1], pts[j]);
      { let j0 = 1; while (j0 < cum.length - 1 && cum[j0] < m0) j0++; q.drivePts = [along(pts, m0), ...pts.slice(j0, j), q.car]; }
      rtPaint();
      if (u < 1) rtAnim = requestAnimationFrame(step); else done();
    };
    rtAnim = requestAnimationFrame(step);
  }
  // 車と走った線（毎コマ）
  function rtPaint() {
    if (!q || q.kind !== "route") return;
    const trailPts = [...(q.donePts || []), ...(q.drivePts || [])];
    const tr = reg.get("rt:trail"); if (tr && trailPts.length) tr.setAttribute("points", trailPts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "));
    const car = reg.get("rt:car");
    if (car && q.car) car.setAttribute("transform", `translate(${q.car[0]} ${q.car[1]}) rotate(${-(q.carAng || 0) * 180 / Math.PI}) scale(${view.mpp})`);
  }
  function startRoute(area, hint) {
    loadRoute(() => {
      S.lastRt = { area }; save();
      startSession("route", { area, hint, full: `経路選択（${exAreaLabel(area)}）` });
    });
  }
  function startRouteQuestion() {
    const qq = rtQuestion();
    if (!qq) { toast("この範囲では問題を作れませんでした", "", 0); mode = "sessionend"; q = null; render(); updateUI(); return; }
    q = qq; pin = null; mode = "play"; lastId = q.it.id; q.t0 = Date.now();
    const e = q.start;
    q.car = along(e.pts, 0); q.carAng = angOf(e.pts[0], e.pts[1]); q.donePts = []; q.drivePts = [];
    q.home = rtHome(q, q.car); { const hv = rotTarget(q.home); view.cx = hv.cx; view.cy = hv.cy; view.mpp = hv.mpp; } applyView();
    render(); updateUI();
    rtAdvance([e]);
  }
  // 走って、次の交差点で止まる
  function rtAdvance(edges) {
    q.phase = "drive"; updateUI();
    const last = edges[edges.length - 1], run = rtRun(last, q.dist, q.dest), all = [...edges, ...run.path.slice(1)];
    q.trail.push(...all.slice(1));
    rtDrive(all, () => {
      q.donePts = [...(q.donePts || []), ...(q.drivePts || [])]; q.drivePts = [];
      if (run.stop && q.step < q.steps) {
        q.cur = run.stop; q.opts = run.opts; q.judge = rtJudge(run.stop, run.opts); q.phase = "choose";
        q.home = rtHome(q, q.car);
        render(); updateUI();
      } else rtFinish(run.arrived);
    });
  }
  function rtPick(o) {
    if (!q || q.kind !== "route" || q.phase !== "choose") return;
    const best = q.judge.best, extra = Math.max(0, o.cost - best);
    q.step += 1; session.steps = (session.steps || 0) + 1;
    if (o.ok) { q.ok += 1; session.ok += 1; S.rtMiss = (S.rtMiss || []).filter(m => m.e !== q.cur.id); }
    else { q.extra += extra; session.extra = (session.extra || 0) + extra; S.rtMiss = [{ e: q.cur.id, v: RT.ver }, ...(S.rtMiss || []).filter(m => m.e !== q.cur.id)].slice(0, 60); }
    const bestO = q.opts.slice().sort((a, b) => a.cost - b.cost)[0];
    q.picks.push({ at: q.cur.to, label: o.label, ok: o.ok, extra: o.ok ? 0 : extra, bestLabel: bestO.label, lenient: !!o.lenient, data: q.judge.data, name: rtWayName(o.x) });
    q.last = q.picks[q.picks.length - 1];
    playSE(o.ok ? "ok" : "ng");
    save();
    q.opts = null; q.phase = "drive";
    render();
    rtAdvance([q.cur, ...o.path]);
  }
  function rtFinish(arrived) {
    q.phase = "done"; q.answered = true; q.arrived = !!arrived;
    session.n += 1; S.answers += 1; S.days[today()] = (S.days[today()] || 0) + 1; save();
    // 出発点からの最短の道順と、走った道
    q.bestPath = [q.start, ...rtBestPath(q.start, q.dist, q.dest)];
    const pts = [...q.bestPath.flatMap(e => e.pts), ...(q.donePts || []), RT.xy(q.dest)];
    q.home = frameOf(pts, 800); animateView(q.home, 700);
    render(); updateUI();
  }
  function rtUI() {
    const dest = `${esc(q.target.name)}${esc(stLabel(q.target))}`;
    const hint = session.unit.hint && q.car ? (() => { const p = RT.xy(q.dest), dx = p[0] - q.car[0], dy = p[1] - q.car[1]; return `（${dirOf(dx, dy)} 約${fmt(Math.hypot(dx, dy))}）`; })() : "";
    top.innerHTML = `<span class="tag">経路選択</span><div class="pname">目的地 <span class="big">${dest}</span></div>`;
    const lastTxt = q.last ? (q.last.ok ? `<span class="good">○ ${esc(q.last.label)}</span>${q.last.lenient ? "（2番目に短い道。規制データのない交差点なので正解扱い）" : ""}` : `<span class="miss">× ${esc(q.last.label)}</span>　遠回り +${fmt(q.last.extra)}（最短は${esc(q.last.bestLabel)}）`) : "";
    if (q.phase === "done") {
      top.innerHTML = `<span class="tag">経路選択</span><div class="pname">${q.ok === q.picks.length ? `<span class="good">全問正解</span>` : `<span class="big">${q.ok}</span> / ${q.picks.length} 正解`}</div>`;
      sub.innerHTML = `目的地 ${dest}${q.extra ? `　余計な距離 <b>+${fmt(q.extra)}</b>` : ""}<br>${lastTxt}<br><span class="small">緑の点線：出発点からの最短の道順（${fmt(q.startCost + q.start.len)}）</span>`;
      bar.appendChild(row(btn("次へ", "primary next", nextQuestion)));
      bar.appendChild(menuRow());
      return;
    }
    if (q.phase === "drive") {
      sub.innerHTML = lastTxt || `交差点 ${q.step + 1} / ${q.steps}　走行中…`;
      const box = document.createElement("div"); box.className = "choices rt-choices"; box.innerHTML = `<p class="small">走行中…</p>`; bar.appendChild(box);
      bar.appendChild(menuRow());
      return;
    }
    sub.innerHTML = `${lastTxt ? lastTxt + "<br>" : ""}交差点 ${q.step + 1} / ${q.steps}　どちらへ？${hint}`;
    const box = document.createElement("div"); box.className = "choices rt-choices";
    q.opts.forEach((o, i) => {
      const nm = rtWayName(o.x);
      // 矢印は地図の向き（2026-12-19 スマホの試遊：地図は北が上なのに、矢印が運転席から見た向きで食い違っていた）。「右折」などの言葉は運転席から
      const ma = angOf(o.x.pts[0], along(o.x.pts, 30)) * 180 / Math.PI, rotA = 90 - ma + view.rot * 180 / Math.PI;
      const b = btn(`<svg class="rt-arrow" viewBox="-12 -12 24 24"><g transform="rotate(${rotA.toFixed(1)})"><path d="M0 10 L0 -6 M-5 -1 L0 -7 L5 -1" /></g></svg><b class="rt-num">${i + 1}</b><span>${esc(o.label)}${nm ? `<small>${esc(nm)}</small>` : ""}</span>`, "rt-opt", () => rtPick(o));
      box.appendChild(b);
    });
    bar.appendChild(box);
    bar.appendChild(menuRow());
  }
  // 順番ドリル：ここまでに通った駅を線で、今の駅（「〇〇の次」）に印と名前、今の駅から問われている駅へ点線
  // 順番ドリルの地図（2026-12-21）：通ってきた駅（印と名前）と線路伝いの線、問われている駅の印（声で進めるときは、正解で次の駅へ線路伝いに動き、外れでその場で震える）
  function drawSeq(label) {
    const u = session && session.unit; if (!u || !u.ids) return;
    const ti = session.n - (q.answered ? 1 : 0), passed = u.ids.slice(0, ti + (q.answered ? 1 : 0));
    const pts = a => a.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
    if (passed.length > 1) E("sq:done", "polyline", { points: pts(trackAlong(u.line, passed)), class: "sq-done" }, G.hl);
    if (!q.answered && ti > 0) E("sq:next", "polyline", { points: pts(trackXY(u.line, u.ids[ti - 1], u.ids[ti])), class: "sq-next" }, G.hl);
    for (const id of new Set(passed)) {
      const o = IBY[id], last = id === passed[passed.length - 1];
      O("sq:pi:" + id, o.xy[0], o.xy[1], OVM, "use", { href: "#ic-train", x: -8, y: -8, width: 16, height: 16, class: "st-ic" }, undefined, { obst: 9 });
      label("sq:pl:" + id, o.xy[0], o.xy[1], o.name, last ? "endlabel good" : "endlabel", last ? 14 : 12, { dx: 12, dy: 5, prio: 0 }); // 通ってきた駅の名前は必ず出す
    }
    // 問われている印（駅の印の代わり。drawItem では描かない）
    const mv = SV.move, at = mv ? mv.at : !q.answered ? q.it.xy : null;
    if (at) {
      O("sq:ring", at[0], at[1], OVM, "circle", { cx: 0, cy: 0, r: 24, class: "xq-ring" });
      O("sq:dot", at[0], at[1], OVM, "circle", { cx: 0, cy: 0, r: 12, class: "sto ask" }, undefined, { obst: 12 });
    }
  }
  function drawRoute(label) {
    if (!q || q.kind !== "route") return;
    const done = q.phase === "done";
    if (done && q.bestPath) {
      const pts = q.bestPath.flatMap(e => e.pts);
      E("rt:best", "polyline", { points: pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), class: "rt-best" }, G.hl);
    }
    E("rt:trail", "polyline", { points: "", class: "rt-trail" }, G.hl);
    if (session.unit.hint || done) {
      const p = RT.xy(q.dest);
      O("rt:dest", p[0], p[1], OVM, "circle", { cx: 0, cy: 0, r: 8, class: "rt-dest" }, undefined, { obst: 8 });
      label("rt:destl", p[0], p[1], q.target.name, "good", 13, { dx: 11, dy: -8, prio: 0 });
    }
    if (q.phase === "choose" && q.opts) q.opts.forEach((o, i) => {
      const stub = [];
      let acc = 0; for (const x of o.path) { for (const p of x.pts) stub.push(p); acc += x.len; if (acc > 90) break; }
      const cut = []; let m = 0; for (let k = 0; k < stub.length; k++) { if (k) m += Math.hypot(stub[k][0] - stub[k - 1][0], stub[k][1] - stub[k - 1][1]); cut.push(stub[k]); if (m > 90) break; }
      E("rt:o" + i, "polyline", { points: cut.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), class: "rt-optline" }, G.hl);
      const lp = along(cut, Math.min(70, m));
      O("rt:ol" + i, lp[0], lp[1], OVM, "circle", { cx: 0, cy: 0, r: 10, class: "rt-optdot" }, undefined, { obst: 10, prio: 0 });
      O("rt:ot" + i, lp[0], lp[1], OVM, "text", { x: 0, y: 4, "text-anchor": "middle", "font-size": 12, class: "rt-optnum" }, String(i + 1), { obst: 0, prio: 0 });
    });
    E("rt:car", "path", { d: "M-9 -6 L9 0 L-9 6 L-5 0 Z", class: "rt-car" }, G.marks);
    rtPaint();
  }
  // ---------- 演習：住所から施設（2026-12-10。やりこみ） ----------
  //   住所を見て、そこにある施設を4択で選ぶ。ダミーは近くの施設から、その住所にも当てはまってしまうものを除いて選ぶ
  //   （住所が丁目までの施設なら、同じ丁目の施設はダミーにしない。番まであれば、同じ丁目でも番が分かっていてちがう施設はダミーにできる）
  let FAC = null, facLoading = false;
  function loadFac(cb) {
    if (FAC) return cb && cb();
    if (!window.TOKYO_FAC) {
      if (facLoading) return; facLoading = true;
      const sc = document.createElement("script"), v = (document.querySelector('script[src*="game.js"]').getAttribute("src").match(/\?v=[^"&]*/) || [""])[0];
      sc.src = "data/fac.js" + v;
      sc.onload = () => { facLoading = false; loadFac(cb); };
      sc.onerror = () => { facLoading = false; toast("施設のデータを読み込めませんでした", "", 0); };
      document.head.appendChild(sc); return;
    }
    const D = window.TOKYO_FAC;
    FAC = D.f.map(([name, x, y, ci, ti, ch, ban, go, cat], i) => ({ i, name, xy: [x, y], city: D.cities[ci], town: D.towns[ti], ch, ban, go, cat: D.cats[cat], ck: ci + "|" + ti + "|" + ch }));
    cb && cb();
  }
  const facAddr = f => `${f.town}${f.ch ? f.ch + "丁目" : ""}${f.ban ? f.ban + "番" : ""}${f.go ? f.go + "号" : ""}`;
  // ダミーにしてよいか（その住所にも当てはまらないか）
  const facOkDummy = (t, f) => f.name !== t.name && (f.ck !== t.ck || (t.ban && f.ban && f.ban !== t.ban));
  function fxQuestion() {
    const { area } = session.unit;
    const pool = FAC.filter(f => area === "all" || f.city === area), used = session.used || (session.used = new Set());
    let t = null;
    for (let k = 0; k < 50 && !t; k++) { const c = pick(pool); if (!used.has(c.i)) t = c; }
    t = t || pick(pool); used.add(t.i);
    const near = FAC.filter(f => facOkDummy(t, f)).map(f => ({ f, d: Math.hypot(f.xy[0] - t.xy[0], f.xy[1] - t.xy[1]) })).sort((a, b) => a.d - b.d).slice(0, 12);
    const ds = []; for (const o of shuffle(near)) if (ds.length < 3 && !ds.some(x => x.name === o.f.name)) ds.push(o.f);
    return { kind: "fac", it: { id: "fx:" + t.i, kind: "fac", name: t.name, xy: t.xy }, t, opts: shuffle([t, ...ds]) };
  }
  function startFx(area) {
    loadFac(() => { startSession("fac", { area, full: `住所から施設（${exAreaLabel(area)}）` }); });
  }
  function startFxQuestion() {
    q = fxQuestion(); pin = null; mode = "play"; lastId = q.it.id; q.t0 = Date.now();
    q.home = frameOf([q.t.xy], 2500); animateView(q.home, 500);
    render(); updateUI();
  }
  function answerFx(o) {
    if (!q || q.answered) return;
    const ok = o === q.t, ms = Date.now() - q.t0;
    session.n += 1; session.ms += ms; if (ok) session.ok += 1;
    S.answers += 1; S.days[today()] = (S.days[today()] || 0) + 1; save();
    q.answered = true; q.ok = ok; q.picked = o; q.ms = ms;
    playSE(ok ? "ok" : "ng");
    q.home = frameOf(q.opts.map(f => f.xy), 600); animateView(q.home, 600);
    render(); updateUI();
  }
  function fxUI() {
    const t = q.t;
    if (!q.answered) {
      top.innerHTML = `<span class="tag">住所から施設</span><div class="pname">${esc(t.city)} <span class="big">${esc(facAddr(t))}</span></div>`;
      sub.innerHTML = `この住所にある施設は？`;
      const box = document.createElement("div"); box.className = "choices";
      q.opts.forEach((o, i) => box.appendChild(btn(`${numTag(i)}${esc(o.name)}`, "", () => answerFx(o))));
      bar.appendChild(box); bar.appendChild(menuRow());
      return;
    }
    top.innerHTML = ansTop(esc(t.name));
    sub.innerHTML = `${esc(t.cat)}・${esc(t.city)} ${esc(facAddr(t))}<br>${fmtSec(q.ms)}`;
    const box = document.createElement("div"); box.className = "choices";
    q.opts.forEach(o => box.appendChild(btn(`${esc(o.name)}<small class="fx-addr">${esc(o.cat)}・${o.city !== t.city ? esc(o.city) + " " : ""}${esc(facAddr(o))}</small>`, o === t ? "right" : o === q.picked ? "wrong" : "", () => animateView(frameOf([o.xy], 400), 500))));
    bar.appendChild(box);
    bar.appendChild(row(btn("次へ", "primary next", nextQuestion)));
    bar.appendChild(menuRow());
  }
  function drawFac(label) {
    if (!q || q.kind !== "fac" || !q.answered) return;
    q.opts.forEach((o, i) => {
      const cls = o === q.t ? "right" : o === q.picked ? "wrong" : "";
      O("fx:" + i, o.xy[0], o.xy[1], OVM, "polygon", { points: tri(0, 0, o === q.t ? 9 : 6), class: "fco " + cls }, undefined, { obst: 8, prio: 0 });
      label("fxl:" + i, o.xy[0], o.xy[1], o.name, cls === "right" ? "good" : cls === "wrong" ? "miss" : "", o === q.t ? 14 : 12, { dx: 10, dy: -8, prio: 0 });
    });
  }
  // 段階3：ヒントなしの入力の正解が「別の日に2回」そろい、置く問題を1回以上やっていたら「覚えた」
  //   「知ってる」を押した地点は、次の入力でヒントなしで正解したら、そのまま「覚えた」
  function maybeMemorize(it, events) {
    const st = stOf(it);
    if (st.stage === 3 && (st.okDays || []).length >= C.stage.okDaysToMemorize && (!C.stage.placeToMemorize || !placeable(it) || st.place.n > 0)) { st.stage = 4; st.streak = 0; srsSet(st, st.srs ? st.srs.lvl : 0); events.push({ t: "mem", it }); }
  }
  function answerInput(text, opts) {
    if (!q || q.answered) return;
    const it = q.it, st = stOf(it), events = [];
    const res = opts && opts.timeout ? { r: "wrong", timeout: true } : opts && opts.giveup ? { r: "wrong", giveup: true } : TN.judge(text, { item: it, keys: keysOf(it) }, allKeys());
    const ok = res.r !== "wrong", hinted = !!q.hintUsed;
    q.answered = true; q.res = res; q.text = text; q.ok = ok; q.other = res.other || res.ambiguous || null;
    if (q.tipShown) S.tipHint = 1; // ヒントの吹き出しは初めの1問だけ
    if (mode === "test") { testRecord(); return; }
    if (q.seq) { playSE(ok ? "ok" : "ng"); seqRecord(ok); return; }
    playSE(ok ? "ok" : "ng");
    touch(st);
    st.nIn += 1;
    if (ok) {
      st.okIn += 1; if (res.r === "close") st.close += 1;
      if (hinted) st.hintOk += 1;
      else { st.okNoHint = (st.okNoHint || 0) + 1; st.okDays = [...new Set([...(st.okDays || []), today()])].slice(-5); }
      if (st.claimed && st.stage < 4) {
        if (!hinted) { st.stage = 4; st.claimed = false; st.streak = 0; srsSet(st, st.srs ? st.srs.lvl : 0); events.push({ t: "mem", it }); }
      } else
      if (q.skipped && st.stage == null) { st.stage = 4; st.presentQ = S.qn; srsSet(st, 0); events.push({ t: "mem", it }); }
      else if (st.stage === 3) maybeMemorize(it, events);
      else if (st.stage >= 4) { srsAnswer(st, true); if (st.stage === 4) { st.streak += 1; if (st.streak >= cfg.streakToTest) { st.stage = 5; st.streak = 0; events.push({ t: "s5", it }); } } }
    } else {
      st.streak = 0;
      if (st.stage >= 4) srsAnswer(st, false);
      if (st.stage != null) addReview(it); // 外した地点は、少しあとでもう一度出す
      if (q.skipped && st.stage == null) { st.stage = 1; st.presentQ = S.qn; } // 「最初から段階4」で答えられなかった地点は、答え合わせで見たので4択から
      else if (st.stage === 5) st.stage = 4;
      else if (st.stage === 4) { st.stage = 3; st.okDays = []; } // 覚えた地点をまちがえたら、もう一度名前の入力で正解するまで「覚えた」に戻さない
      if (st.stage === 3) st.okNoHint = 0;
      if (st.claimed) { st.claimed = false; events.push({ t: "unclaim", it }); } // 「知ってる」で答えられなかったら、ふつうの段階に戻る
    }
    save();
    q.home = frameOf([...framePts(it), ...(q.other ? framePts(q.other) : [])], 1500);
    animateView(q.home, 600);
    sRec(ok, { mem: events.filter(e => e.t === "mem").length });
    render(); updateUI(); play(events, 400);
  }
  function nearestItem(xy, except) {
    let best = null, bd = Infinity;
    for (const it of ITEMS) { if (!placeable(it) || it === except) continue; const d = Math.hypot(it.xy[0] - xy[0], it.xy[1] - xy[1]); if (d < bd) { bd = d; best = it; } }
    return { it: best, d: bd };
  }
  function answerPlace() {
    if (!q || q.answered || !pin) return;
    const it = q.it, st = stOf(it), events = [], p = st.place;
    const tgt = placeTarget(q, pin), d = Math.hypot(pin[0] - tgt[0], pin[1] - tgt[1]);
    playSE(gradeOf(it, d) <= 1 ? "ok" : "ng");
    const prevLast = p.last, prevBest = p.best, prevR = p.r;
    p.r = p.r == null ? d : 0.5 * p.r + 0.5 * d;
    p.n += 1; p.last = d;
    if (p.best == null || d < p.best) p.best = d;
    if (prevBest != null && d < prevBest && d < 600) events.push({ t: "best", it, d });
    touch(st);
    if (st.stage === 1) st.stage = 2; // 段階2（位置）を一度やった印。4択の進み方は段階1と同じ
    const sharpOk = d <= (C.place.sharp[it.kind] || 100);
    if (onlyPlace(it)) {
      // 方角の出口は置く問題だけなので、くっきり（150m）以内を正解として、4択・入力と同じように段階を進める
      const ok = d <= (C.place.sharp.exit || 150);
      if (ok) {
        st.ok1 = (st.ok1 || 0) + 1;
        if (st.stage < 3 && st.ok1 >= cfg.choiceToInput) st.stage = 3;
        else if (st.stage === 3) { st.okDays = [...new Set([...(st.okDays || []), today()])]; if (st.claimed) st.claimed = false; }
        else if (st.stage >= 4) srsAnswer(st, true);
      } else if (st.stage >= 4) { srsAnswer(st, false); st.stage = 3; st.okDays = []; }
    }
    // 「覚えた」にするのは、置く問題だけの地点（方角の出口）でくっきり以内に置けたとき、または置く問題を条件にする設定でくっきり以内のときだけ
    //   （2026-12-15：420m 外したのに「覚えた！」が出ていた。前に覚えて入力をまちがえ段階3に戻った地点は、正解した日（okDays）が残っていて、
    //    置く問題を答えただけで「覚えた」に戻っていた）
    if (onlyPlace(it) ? d <= (C.place.sharp.exit || 150) : C.stage.placeToMemorize && sharpOk) maybeMemorize(it, events);
    save();
    const nn = nearestItem(pin, null);
    q.answered = true;
    q.result = { tap: pin, tgt, d, dir: dirOf(pin[0] - tgt[0], pin[1] - tgt[1]), prevLast, prevR, prevBest, near: nn.it, nearD: nn.d, nearDir: nn.it ? dirOf(pin[0] - nn.it.xy[0], pin[1] - nn.it.xy[1]) : "" };
    pin = null;
    // 答え合わせの範囲：近いずれは寄って見せる（2026-12-19：130m のずれを 500m の縮尺で見せていて、文字と印が重なった）
    const span0 = it.kind === "exit" ? 300 : it.kind === "ic" ? 400 : 1200;
    q.home = frameOf([q.result.tap, tgt], Math.max(it.kind === "exit" ? 200 : 300, Math.min(span0, d * 5)));
    animateView(q.home, 650);
    // 自己ベストの更新数は、前のベストを下回ったかで数える（知らせは 600m 未満のときだけ。2026-12-22 Codex のレビュー 4）
    sRec(gradeOf(it, d) <= 1, { d, best: prevBest != null && d < prevBest, mem: events.filter(e => e.t === "mem").length });
    render(); updateUI(); play(events, 450);
  }
  // 「知ってる」：すぐには「覚えた」にしない。次に出たとき、ヒントなしの名前の入力で正解したら「覚えた」
  //   答えたあとに押したときは、もう一度押すと取り消せる
  function knewIt() {
    if (!q) return;
    const it = q.it, st = stOf(it);
    if (q.answered && q.marked) { Object.assign(st, q.marked); q.marked = null; save(); render(); updateUI(); return; }
    const before = JSON.parse(JSON.stringify(st));
    if (st.stage == null) st.presentQ = S.qn;
    st.stage = Math.max(3, st.stage || 0); st.claimed = true; st.streak = 0;
    const msg = `知ってる　<b>${esc(it.name)}</b>：次に出たとき、名前を入力して正解したら「覚えた」`;
    playSE("ok"); // 「知ってる」も正解の音（2026-12-09 開発者の希望。取り消しでは鳴らさない）
    if (!q.answered) { touch(st); save(); toast(msg, "", 0); nextQuestion(); return; }
    q.marked = before; save(); toast(msg, "", 0); render(); updateUI();
  }
  // 「覚えた」地点の「知ってる」：答えずに、その復習を正解として扱う（次に出るまでの間隔を1段のばす）
  function knewReview() {
    if (!q) return;
    const it = q.it, st = stOf(it);
    const before = JSON.parse(JSON.stringify(st));
    srsSet(st, (st.srs ? st.srs.lvl : 0) + 1);
    S.reviewQ = S.reviewQ.filter(id => id !== it.id);
    const msg = `知ってる　<b>${esc(it.name)}</b>：次は ${SRS[st.srs.lvl]} 日後に出します`;
    playSE("ok"); // 「知ってる」も正解の音（2026-12-09 開発者の希望。取り消しでは鳴らさない）
    if (!q.answered) { touch(st); save(); toast(msg, "", 0); nextQuestion(); return; }
    q.marked = before; save(); toast(msg, "", 0); render(); updateUI();
  }
  function play(events, delay) {
    events.forEach((e, i) => {
      const d = delay + i * 700;
      if (e.t === "mem") toast(`覚えた！　<b>${esc(e.it.name)}</b>`, "big", d);
      else if (e.t === "s5") toast(`${esc(e.it.name)}　3回続けて正解（段階5）`, "", d);
      else if (e.t === "best") toast(`${esc(e.it.name)}　自己ベスト ${fmt(e.d)}`, "", d);
      else if (e.t === "unclaim") toast(`${esc(e.it.name)}　「知ってる」を外しました。ふつうの順で覚えます`, "", d);
    });
  }

  // ---------- テスト ----------
  function testPool(range) {
    let pool = ITEMS.filter(it => isSeen(it) && !onlyPlace(it) && usable(it));
    if (range.type === "ward") pool = pool.filter(it => placeable(it) ? window.Explain.wardOf(it.lon, it.lat) === range.ward : it.pts.some((p, i) => i % 6 === 0 && window.Explain.wardOf(...unP(p)) === range.ward));
    if (range.type === "road") pool = pool.filter(it => (it.kind === "x" && it.roads.includes(range.road)) || (it.kind === "road" && it.name === RBY[range.road].name) || (it.kind === "station" && ROADS && RBY[range.road].axis.some(a => Math.hypot(a.x - it.xy[0], a.y - it.xy[1]) < 600)));
    return pool;
  }
  function startTest(range, count) {
    const pool = shuffle(testPool(range));
    if (pool.length < 3) { toast("この範囲で、まだ見た地点が足りません（3つ以上必要）", "", 0); return; }
    test = { range, items: pool.slice(0, count), i: 0, rec: [], t0: Date.now() };
    mode = "test";
    testQuestion();
  }
  let timer = null;
  function testQuestion() {
    const it = test.items[test.i];
    const st = peek(it);
    const sec = st && st.stage >= 4 ? C.test.secKnown : C.test.secLearning;
    startQuestion({ kind: "input", it, test: true, sec, start: Date.now() });
    clearInterval(timer);
    timer = setInterval(() => {
      if (!q || q.answered || mode !== "test") { clearInterval(timer); return; }
      const left = q.sec - (Date.now() - q.start) / 1000;
      const bar = document.querySelector(".timer i"); if (bar) bar.style.width = Math.max(0, 100 * left / q.sec) + "%";
      if (left <= 0) { clearInterval(timer); const f = document.querySelector("#bar input.answer"); answerInput(f ? f.value : "", { timeout: true }); }
    }, 100);
  }
  function testRecord() {
    clearInterval(timer);
    const it = q.it;
    test.rec.push({ id: it.id, r: q.res.r, hint: !!q.hintUsed, timeout: !!q.res.timeout, sec: (Date.now() - q.start) / 1000, text: q.text });
    // 外した地点は復習に回し、段階を戻す（覚えたは戻ることがある）
    if (q.res.r === "wrong") {
      const st = stOf(it);
      if (st.stage >= 4) { srsAnswer(st, false); st.stage = 3; st.streak = 0; st.okNoHint = 0; st.okDays = []; }
      addReview(it);
    }
    save();
    q.home = frameOf([...framePts(it), ...(q.other ? framePts(q.other) : [])], 1500);
    animateView(q.home, 500);
    render(); updateUI();
  }
  function testNext() {
    test.i += 1;
    if (test.i >= test.items.length) {
      const sum = { n: test.rec.length, exact: 0, norm: 0, close: 0, wrong: 0, hint: 0 };
      for (const r of test.rec) { sum[r.r] += 1; if (r.hint) sum.hint += 1; }
      S.tests.push({ at: new Date().toISOString(), range: test.range, ...sum });
      save();
      mode = "testresult"; q = null; render(); updateUI(); return;
    }
    testQuestion();
  }

  // ---------- 説明の文 ----------
  const crossNote = t => { const all = [...(t.roadNames || []), ...(t.cross || []).map(c => crossName(t, c))]; return all.length > 1 ? all.join(" × ") : all.length ? `${all[0]}沿い` : ""; };
  const dirFrom = (a, b) => dirOf(b.xy[0] - a.xy[0], b.xy[1] - a.xy[1]);
  function whereNote(it) {
    if (it.kind === "road") return endsNote(it) + tokyoNote(it);
    const parts = [];
    if (it.kind === "x") parts.push(crossNote(it));
    if (it.kind === "exit") parts.push(`${it.station}駅の出口`, it.faces ? `面する通り：${it.faces}` : "");
    if (it.kind === "facility") parts.push(it.use);
    if (it.kind === "ic") parts.push(`${icType(it)}　${icRoutes(it)}`, q && q.it === it && q.kind === "place" && q.gateT ? `聞いたのは${q.gateT}` : "");
    if (it.kind === "station" && it.lines) parts.push(it.lines.join("・"));
    else if (it.kind === "station" && it.info) parts.push(it.info.lines.map(l => l.operator).join("・"));
    return parts.filter(Boolean).join("　");
  }
  // 起点・終点の表示：交差点名（交差点名板の表記）があればそれ、なければ出典の住所
  // 注記（「標識なし」など）は名前のあとに付ける
  const withNote = (t, e) => e.note ? `${t}（${e.note}）` : t;
  const endLabel = e => withNote(e.name ? e.name.replace(/(交差点|交叉点)$/, "") : e.place || "（出典で確認中）", e);
  const endLabelX = e => withNote(e.name ? (e.isX ? withX(e.name) : e.name) : e.place || "（出典で確認中）", e); // 解説用。橋などの名前には「交差点」を付けない
  // 起点か終点が都外の通りは、答えと解説に都内の区間を添える
  const tokyoNote = it => it.outside && it.tokyoSection ? `（都内の区間は ${it.tokyoSection.kiten} 〜 ${it.tokyoSection.shuten}）` : "";
  const endsNote = it => it.endPts.length ? it.endPts.map(e => `${e.role} ${endLabel(e)}`).join(" → ") : "起点・終点は出典で確認中";
  function endDetail(e) {
    const nm = e.name ? (e.isX ? withX(e.name) : e.name) : e.place || "（出典で確認中）";
    let h = `<b>${e.role}：${esc(nm)}</b>${e.yomi ? `<span class="muted">（${esc(e.yomi)}）</span>` : ""}${e.note ? `<b>（${esc(e.note)}）</b>` : ""}`;
    if (e.name && e.place) h += `<br>${esc(e.place)}${e.outside ? "（東京都の外）" : ""}`;
    else if (!e.name && e.outside) h += `<br><span class="muted">東京都の外</span>`;
    if (e.signal && e.signal.by) h += `<br><span class="muted">地図の印：${e.signal.by === "開発者調べ" ? "開発者調べの位置" : "開発者が確認した位置"}</span>`;
    else if (e.signal) h += `<br><span class="muted">地図の印：同じ名前の信号の位置（OpenStreetMap）</span>`;
    else if (e.near) h += `<br><span class="muted">地図の印はありません。描いている線の${e.outside ? "端の先（都外）" : e.beyond ? "端の先" : "端の付近"}にあります</span>`;
    else h += `<br><span class="muted">地図の印はありません（${e.outside ? "地図の範囲の外" : "位置を確かめられないため"}）</span>`;
    return h;
  }
  const crossRoads = it => [...(roadNear.get(it) || new Map()).entries()].filter(([, d]) => d < 40).map(([o]) => o.name);
  const OPP = { 東: "西", 西: "東", 南: "北", 北: "南", 北東: "南西", 南西: "北東", 北西: "南東", 南東: "北西" };
  function explain() {
    const X = window.Explain; if (!X || !q) return;
    const t = q.it, secs = [], sources = [];
    const rs = readingsOf(t);
    // 読みは解説のいちばん下に小さく1行（2026-12-15。答え合わせの画面からは外した。データは入力のひらがなの判定に使う）
    for (const r of rs) if (r.src) sources.push({ ...r.src, note: "読み" });
    if (t.kind === "exit") {
      secs.push({ h: "出口", html: `<b>${esc(t.station)}駅 ${esc(t.name)}</b>${t.aliases && t.aliases.length ? `<br><span class="muted">「${esc(t.aliases.join("・"))}」と答えても正解です</span>` : ""}` });
      if (t.faces) secs.push({ h: "面する通り", html: `<b>${esc(t.faces)}</b>` });
      else { const r = nearestRoad(t.xy, 60); if (r) secs.push({ h: "近くの通り", html: `<b>${esc(r.name)}</b><span class="muted">（約${Math.round(r.d / 5) * 5 || 5}m。地図データから計算）</span>` }); }
      if (t.exitType && t.station) { const st = STATION_ITEMS.find(s => s.id === t.stationId); if (st && st.exitsUnnamed) secs.push({ h: "ほかの出口", html: `<span class="muted">OpenStreetMap に名前・番号のない出入口が ${st.exitsUnnamed} か所あります（収録していません）</span>` }); }
      if (t.gates) secs.push({ h: "つながる改札", html: esc(t.gates) });
      if (t.gatesSrc) sources.push({ ...t.gatesSrc, note: "出口と改札" });
      for (const f of t.facesSrc || []) sources.push({ ...f, note: "面する通り" });
      if (t.posSrc) sources.push({ ...t.posSrc, note: "出口の位置" });
      // 近くの施設（この出口から 300m 以内を近い順に3つまで）
      const nf = FACS.map(f => ({ f, d: Math.hypot(f.xy[0] - t.xy[0], f.xy[1] - t.xy[1]) })).filter(o => o.d <= 300).sort((a, b) => a.d - b.d).slice(0, 3);
      if (nf.length) secs.push({ h: "近くの施設", html: nf.map(o => `${esc(o.f.name)}<span class="muted">（${esc(dirFrom(t, o.f))}へ ${fmt(o.d)}）</span>`).join("<br>") });
    }
    if (t.kind === "ic") {
      secs.push({ h: "種別", html: `<b>${esc(icType(t))}</b>${t.aliases && t.aliases.length ? `<br><span class="muted">「${esc(t.aliases.join("・"))}」と答えても正解です</span>` : ""}` });
      secs.push({ h: "路線", html: esc((t.routes || []).join("・")) });
      if (t.ramps) secs.push({ h: "入口・出口", html: t.ramps.map(g => `<b>${esc(gateKey(g))}</b>${g.road ? "　" + esc(g.road) + (g.t === "入口" ? "から入る" : "へ出る") : ""}${g.by === "near" ? `<span class="muted">（ランプに名前がなく、近さで決めた入口）</span>` : ""}`).join("<br>") });
      if (t.posNote) secs.push({ h: "地図の印", html: `<span class="muted">${esc(t.posNote)}</span>` });
      for (const s of t.srcs || []) sources.push(s);
    }
    if (t.kind === "facility") {
      secs.push({ h: "用途", html: `<b>${esc(t.use)}</b>` });
      // 最寄りの出口（400m 以内を近い順に2つまで）
      const ne = EXITS.map(e => ({ e, d: Math.hypot(e.xy[0] - t.xy[0], e.xy[1] - t.xy[1]) })).filter(o => o.d <= 400).sort((a, b) => a.d - b.d).slice(0, 2);
      if (ne.length) secs.push({ h: "最寄りの出口", html: ne.map(o => `${esc(xl(o.e))}<span class="muted">（${esc(dirFrom(t, o.e))}へ ${fmt(o.d)}）</span>`).join("<br>") });
      if (t.src) sources.push({ ...t.src, note: "名前・位置・用途の区分" });
      if (t.wpSrc) sources.push({ ...t.wpSrc, note: "施設の記事" });
      if (t.nameNote) sources.push({ title: "名前の決め方", url: null, quote: t.nameNote, note: "名前" });
      if (t.pickNote) sources.push({ title: "選び方", url: null, quote: t.pickNote, note: "選んだ理由" });
      if (t.added) sources.push({ title: t.added, url: null, quote: "候補に足した施設", note: "選んだ理由" });
    }
    if (t.kind === "station" && t.lines && !t.info) {
      secs.push({ h: "乗り入れ路線", html: esc(t.lines.join("・")) });
      if (t.linesSrc) sources.push({ ...t.linesSrc, note: "乗り入れ路線" });
    }
    if (t.kind === "station") {
      const info = t.info;
      if (info) {
        secs.push({ h: "所在地", html: esc(info.address) });
        secs.push({ h: "乗り入れ路線", html: "<ul>" + info.lines.map(l => `<li><b>${esc(l.operator)}</b>　${esc(l.lines.join("・"))}</li>`).join("") + "</ul>" });
        if (info.roads && info.roads.length) secs.push({ h: "駅の近く（250m以内）を通る道路", html: esc(info.roads.join("・")) });
        if (info.src) sources.push({ ...info.src, note: "所在地・乗り入れ路線" });
      }
    }
    if (t.kind === "x") {
      secs.push({ h: "場所", html: `<b>${esc(crossNote(t))}</b>` });
      const seq = [];
      for (const rid of t.roads) {
        const o = ORDER[rid] || [], i = o.indexOf(t);
        if (i < 0 || o.length < 2) continue;
        const a = Math.max(0, i - 2), b = Math.min(o.length - 1, i + 2), win = o.slice(a, b + 1);
        const d = dirFrom(win[0], win[win.length - 1]);
        // 地名は行の途中で折り返さない（「新宿五丁目北交／差点」にならない。2026-12-22 Codex のレビュー 12）
        seq.push(`<b>${esc(XRBY[rid].name)}</b>を${esc(OPP[d])}から${esc(d)}へ<br>${a > 0 ? "… → " : ""}${win.map(x => x === t ? `<span class="hl nw">${esc(xl(x))}</span>` : `<span class="nw">${esc(xl(x))}</span>`).join(" → ")}${b < o.length - 1 ? " → …" : ""}`);
      }
      if (seq.length) secs.push({ h: "道路沿いの並び", html: seq.join("<br><br>") });
      if (t.src) sources.push({ ...t.src, note: t.src.note || "交差点の名前と位置（交差点の一覧）" });
      if (t.nameNote) sources.push({ title: "名前の決め方", url: null, quote: t.nameNote, note: "名前" });
      for (const [c, r] of Object.entries(t.crossRefs || {})) sources.push({ ...r.src, note: `${c}の道路番号` });
      const note = (window.X_NOTES || {})[t.xid];
      if (note) { secs.push({ h: "名前のもと", html: esc(note.text) }); sources.push({ ...note.src, note: "名前のもと" }); }
    }
    if (t.kind === "road") {
      const cr = crossRoads(t);
      let eh = t.endPts.length ? t.endPts.map(endDetail).join("<br><br>") : `<span class="muted">起点・終点は、まだ出典で確かめられていません</span>`;
      if (t.tokyoSection) eh += `<br><br>${t.outside ? "<b>都内の区間</b>" : "都内の区間"}（東京都通称道路名一覧表）：${esc(t.tokyoSection.kiten)} 〜 ${esc(t.tokyoSection.shuten)}`;
      if (t.endsStatus === "conflict") eh += `<br><span class="muted">出典によって起点・終点の書き方が分かれています</span>`;
      secs.push({ h: "起点と終点", html: eh });
      if (refText(t)) {
        secs.push({ h: "道路番号", html: `${esc(refText(t))}<br><span class="muted">${t.refs.map(r => `${r.kind}${r.no}号：地図に描いている区間の約${Math.round(r.share * 100)}%`).join("<br>")}</span>` });
        for (const sr of t.refSrc || []) sources.push({ ...sr, note: "道路番号" });
      }
      for (const e of t.endPts) {
        for (const sr of e.sources || []) sources.push({ title: sr.title, url: sr.url, quote: sr.quote, note: `${e.role}` });
        if (e.signal && e.signal.osm) sources.push({ title: `OpenStreetMap node ${e.signal.osm}`, url: `https://www.openstreetmap.org/node/${e.signal.osm}`, note: `${e.role}の位置` });
      }
      secs.push({ h: "この通りについて", html: `地図に描いている区間の長さ 約${(t.len / 1000).toFixed(1)}km${cr.length ? `<br>交わる主な通り：${esc(cr.slice(0, 12).join("・"))}` : ""}` });
      const wards = [...new Set(t.pts.filter((p, i) => i % 4 === 0).map(p => X.wardOf(...unP(p))).filter(Boolean))];
      if (wards.length) secs.push({ h: "通る区・市", html: esc(wards.join("・")) });
    }
    if (q.picked && q.picked !== t) secs.push({ h: "あなたが選んだもの", html: `<b>${esc(xl(q.picked))}</b>${placeable(t) && placeable(q.picked) ? `：ここから${esc(dirFrom(t, q.picked))}へ ${fmt(Math.hypot(t.xy[0] - q.picked.xy[0], t.xy[1] - q.picked.xy[1]))}` : ""}` });
    if (q.other) secs.push({ h: "あなたが答えた名前", html: `<b>${esc(xl(q.other))}</b>は別の${esc(KIND[q.other.kind].label)}です。${placeable(t) && placeable(q.other) ? `ここから${esc(dirFrom(t, q.other))}へ ${fmt(Math.hypot(t.xy[0] - q.other.xy[0], t.xy[1] - q.other.xy[1]))}` : ""}` });
    if (q.kind === "place" && q.result) {
      const r = q.result, [lon, lat] = unP(r.tap), w = X.wardOf(lon, lat);
      secs.push({ h: "あなたが置いた所", html: `${w ? esc(w) + "の中。" : ""}正解から${esc(r.dir)}に ${fmt(r.d)}${r.near && r.near !== t ? `<br>いちばん近い地点は<b>${esc(xl(r.near))}</b>（${esc(KIND[r.near.kind].label)}）。そこから${esc(r.nearDir)}に ${fmt(r.nearD)}` : ""}` });
    }
    sources.push(X.SRC.osm, X.SRC.ksj);
    const ward = placeable(t) ? X.wardOf(t.lon, t.lat) : "";
    // 読みは見出しにルビで、読み上げのボタンは見出しのすぐ右に（2026-12-18 開発者の希望。下の読みの行はなくした）
    const ttl = t.kind === "road" ? withRef(t) : xl(t), yh = onlyName(t) ? null : titleYomi(t, ttl);
    X.open({ title: ttl, titleHtml: yh && yh.html, titleAfter: yh && yh.after, sub: `${ward || ""}　${KIND[t.kind].label}`, sections: secs, sources });
  }
  function mapBtn() {
    const t = q.it;
    return btn("詳しい地図", "ghost", () => window.RealMap && RealMap.open({
      title: `${t.name}（${KIND[t.kind].label}）`, sub: whereNote(t),
      guess: q.kind === "place" && q.result ? unP(q.result.tap) : null, truth: q.kind === "place" && q.result && q.result.tgt ? unP(q.result.tgt) : [t.lon, t.lat], truthLabel: t.name + (q.gateT ? "の" + q.gateT : ""),
    }));
  }

  // ---------- 画面 ----------
  const top = $("prompt"), sub = $("sub"), stats = $("stats"), bar = $("bar"), card = $("card");
  function btn(label, cls, fn, disabled) {
    const b = document.createElement("button");
    b.className = cls || ""; b.innerHTML = label; b.disabled = !!disabled; b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function row(...els) { const d = document.createElement("div"); d.className = "row"; els.filter(Boolean).forEach(e => d.appendChild(e)); return d; }
  function armed(b, msg) {
    if (b.dataset.armed) return true;
    b.dataset.armed = "1"; b.textContent = msg; return false;
  }
  function counts() {
    const by = {};
    for (const k of Object.keys(KIND)) by[k] = { all: 0, mem: 0, seen: 0 };
    // 主要だけを数える。やりこみは deep に別に数える
    const MAIN = ITEMS.filter(it => !isDeep(it)), DEEP = ITEMS.filter(isDeep);
    for (const it of MAIN) { const b = by[it.kind]; b.all++; if (isSeen(it)) b.seen++; if (isMemorized(it)) b.mem++; }
    const all = MAIN.length, mem = MAIN.filter(isMemorized).length, seen = MAIN.filter(isSeen).length;
    return { by, all, mem, seen, deep: { all: DEEP.length, mem: DEEP.filter(isMemorized).length, seen: DEEP.filter(isSeen).length } };
  }
  const yomiChip = it => yomiOf(it) || onlyName(it) ? "" : `<span class="yomi-un" title="読みを出典で確かめられていない地点です。漢字で答えてください">読み未確認</span>`;
  function stageText(it) {
    const st = peek(it); if (!st || st.stage == null) return "はじめて";
    return ["見る", "4択", "4択・置く", "入力（ヒントあり）", "入力", "入力（3回連続正解）"][st.stage];
  }
  function speak(kana) {
    try { const u = new SpeechSynthesisUtterance(kana); u.lang = "ja-JP"; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* 読み上げできない環境 */ }
  }
  // 読みの登録（読み未確認の地点、または出典の読みに自分の読みを足す）。解説の中の読みの行に出す
  function yomiEditor(it, line) {
    const box = document.createElement("div"); box.className = "row yomi-edit";
    const f = document.createElement("input"); f.type = "text"; f.placeholder = "追加する読み（ひらがな）";
    f.setAttribute("lang", "ja");
    // 変換中の Enter は変換の確定。確定のあとの Enter で登録する（解説は閉じない）
    f.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return;
      e.preventDefault(); ok.click();
    });
    const ok = btn("登録", "ghost tiny", () => {
      const v = TN.kataToHira(f.value.trim().normalize("NFKC"));
      if (!v) { box.remove(); return; }
      if (!/^[ぁ-ゟー]+$/.test(v)) { toast("ひらがなで入力してください", "", 0); return; }
      if (readingsOf(it).some(r => r.kana === v)) { toast("その読みはもう入っています", "", 0); return; }
      S.yomiAdd[it.id] = [...(S.yomiAdd[it.id] || []), v];
      save(); toast(`読みを追加しました：${esc(v)}（この端末だけ。書き出しに含まれます）`, "", 0); line.replaceWith(yomiLine(it));
    });
    box.append(f, ok, btn("やめる", "ghost tiny", () => box.remove()));
    line.appendChild(box);
    f.focus({ preventScroll: true });
  }
  // 表に出す読み：出入口・JCT などは地名の部分だけ（いいだばしでいりぐち → いいだばし。2026-12-15）。データ（判定）は元の読みのまま
  const coreKana = (it, k) => it.kind === "ic" ? k.replace(/(でいりぐち|いりぐち|でぐち|いんたーちぇんじ|じゃんくしょん)$/, "") || k : k;
  // 読みの行（解説のいちばん下に小さく）：読み・読み上げ・読みの追加
  function yomiLine(it) {
    const rs = readingsOf(it), y = rs[0];
    // 出口の読みは当面「未確認」のまま。読みを追加する所も出さない（2026-12-14）
    if (it.kind === "exit" && !rs.length) return null;
    const s = document.createElement("div"); s.className = "yomi-line ex-yomi";
    s.innerHTML = y ? `読み：` : `読み：<span class="yomi-un">未確認</span><span class="muted">（ひらがなの答えは正解にしていません）</span>`;
    const shown = new Set();
    for (const r of rs) {
      const k = r.user ? r.kana : coreKana(it, r.kana); // 自分で足した読みは、足したとおりに
      if (shown.has(k) && !r.user) continue; shown.add(k);
      const sp = document.createElement("span"); sp.className = "yomi-item";
      // 1行に収める（2026-12-15）：自分で足した読みは「（追加）」と短く
      sp.innerHTML = `<b>${esc(k)}</b>${r.user ? `<small>（追加）</small>` : PLAIN_KIND.has(r.kind) ? "" : `<small>（${esc(r.kind)}）</small>`}`;
      // 自分で追加した読みは消せる
      if (r.user) sp.appendChild(btn("×", "ghost tiny x", () => { S.yomiAdd[it.id] = (S.yomiAdd[it.id] || []).filter(k2 => k2 !== r.kana); if (!S.yomiAdd[it.id].length) delete S.yomiAdd[it.id]; save(); toast(`読みを消しました：${esc(r.kana)}`, "", 0); s.replaceWith(yomiLine(it)); }));
      s.appendChild(sp);
    }
    if (y) { const b = btn("🔊", "ghost tiny", () => speak(coreKana(it, y.kana))); b.title = "読み上げ"; s.appendChild(b); }
    if (it.kind !== "exit") s.appendChild(btn("読みを追加", "ghost tiny", () => { if (!s.querySelector(".yomi-edit")) yomiEditor(it, s); }));
    return s;
  }
  // 解説の見出しの読み（2026-12-18）：名前の部分に読みのルビ（漢字の部分だけ。rubySplit）、見出しのすぐ右に読み上げのボタン。
  //   読みが確かめられていないときは「読み未確認」の小さな札（出口は何も出さない）
  function titleYomi(it, ttl) {
    const y = readingsOf(it)[0];
    if (!y) {
      if (it.kind === "exit") return null;
      const tag = document.createElement("span"); tag.className = "ex-yomi-un"; tag.textContent = "読み未確認";
      return { html: null, after: tag };
    }
    const kana = y.kana, nm = it.name;
    // 切り分けられないとき（英字の入った名前など）は、名前全体のルビにすると字の間が広がるので、読みを見出しの上に小さく1行で
    const rb = rubySplit(nm, kana);
    const html = rb && ttl.startsWith(nm) ? rb + esc(ttl.slice(nm.length)) : `<span class="ex-rd">${esc(kana)}</span>${esc(ttl)}`;
    const b = document.createElement("button"); b.type = "button"; b.className = "ex-speak"; b.title = "読み上げ"; b.setAttribute("aria-label", "読み上げ");
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none"/></svg>`;
    b.addEventListener("click", () => speak(y.user ? kana : coreKana(it, kana)));
    return { html, after: b };
  }
  // 地点を、上の帯と下の帯のあいだの見えている範囲の真ん中へ、なめらかに動かす（縮尺はそのまま。通りは全体が入る縮尺）
  function focusItem(o) {
    const rc = appEl.getBoundingClientRect();
    const t = topEl ? topEl.getBoundingClientRect().bottom - rc.top : 0;
    const barEl = $("bar"), b = barEl ? barEl.getBoundingClientRect().top - rc.top : H;
    const mid = b > t + 40 ? (t + b) / 2 : H / 2;
    let to;
    if (placeable(o)) to = { cx: o.xy[0], cy: o.xy[1], mpp: view.mpp };
    else { const f = frameOf(framePts(o), 3000); to = { cx: f.cx, cy: f.cy + ((PAD_TOP - PAD_BOT) / 2) * f.mpp, mpp: f.mpp }; }
    animateView({ ...centerAt(to.cx, to.cy, W / 2, mid, to.mpp), mpp: to.mpp, raw: true }, 650);
  }
  function homeBtn() { const b = btn(`<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" class="dot"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>出題位置へ`, "ghost home", () => { if (q && q.home) animateView(q.home, 500); }); return b; }
  // 問題の途中の「メニュー」：一発で戻らず、「中断しますか？」と1段階たずねる（開発者の希望）
  //   2026-12-15：メニューは上の帯の下の右端（#menubtn）へ移した。ここはほかのボタンだけの行
  function menuRow(...extra) {
    return extra.filter(Boolean).length ? row(...extra) : document.createDocumentFragment();
  }
  function askQuit() {
    if (document.getElementById("quitask")) return;
    const ov = document.createElement("div"); ov.id = "quitask";
    ov.innerHTML = mode === "test" ? `<div class="sheet quit"><h2>力試しをやめますか？</h2><p class="small">外した地点は復習に回してあります。この回の結果は残りません。</p></div>`
      : `<div class="sheet quit"><h2>中断しますか？</h2><p class="small">ここまでに答えた分の記録は残ります。</p></div>`;
    const close = () => ov.remove();
    const acts = document.createElement("div"); acts.className = "actions";
    acts.append(btn("中断してメニューへ", "primary", () => { close(); clearInterval(timer); mode = "title"; q = null; session = null; test = null; render(); updateUI(); }), btn("続ける", "ghost wide", close));
    ov.firstChild.appendChild(acts);
    ov.addEventListener("click", e => { if (e.target === ov) close(); });
    appEl.appendChild(ov);
  }
  // ===== 報告（2026-12-20）=====
  // 答えのあと、右上の旗から。理由を選ぶ（いくつでも）＋自由記入。報告はまず端末に残し（S.reports）、
  // 送り先（config.js の report.url）があれば送る。送れなかったものは次に開いたとき・電波が戻ったときに送り直す。
  // 送るのは問題と答えと報告の中身と版だけ（名前・メールなど人の情報は入れない）
  const REPORT_REASONS = [
    ["pos", "<b>位置</b>がずれている"],
    ["name", "<b>名前・読み</b>が間違っている"],
    ["mine", "<b>私の答え</b>も正解のはずでは？"],
    ["lines", "<b>路線・通りの情報</b>が間違っている／足りない"],
    ["opts", "<b>選択肢</b>が重複している・紛らわしい"],
    ["map", "<b>地図の表示</b>がおかしい（重なる・見えない）"],
    ["exp", "<b>解説</b>の内容が間違っている"],
    ["other", "<b>その他</b>"],
  ];
  const appVer = () => (((document.querySelector('script[src*="game.js?v="]') || {}).src || "").match(/v=([^&]+)/) || [])[1] || "?";
  const r6 = v => Math.round(v * 1e6) / 1e6;
  // 報告に付ける「問題と答え」（あとで何の問題だったか分かるように）
  function reportCtx() {
    // 順番ドリルで答える前：まだ答えていない駅の名前は出さない。直前に答えた駅（なければ路線）について
    if (q.seq && !q.answered) {
      const f = q.seq.from, c = { qkind: q.kind, mode, seq: q.seq.label || true, line: q.seq.line, asking: q.it.id, before: true };
      if (f) Object.assign(c, { id: f.id, name: f.name, kind: f.kind, shown: `${f.name}（直前に答えた駅）` }, f.lon != null ? { at: [r6(f.lon), r6(f.lat)] } : {});
      else Object.assign(c, { name: `${q.seq.line}（${q.seq.label}）`, kind: "line" });
      return c;
    }
    const it = q.it, t = q.t || q.target || it, c = { qkind: q.kind, mode, id: t.id || it.id, name: t.name || it.name, kind: t.kind || it.kind, ok: q.ok === undefined ? null : !!q.ok };
    if (q.seq) c.seq = q.seq.label || true;
    if (q.picked) c.answer = q.picked.name;
    else if (typeof q.text === "string") c.answer = q.text;
    else if (q.sel) c.answer = q.sel.join("・");
    if (q.result && q.result.tap) { const [lon, lat] = unP(q.result.tap); c.tap = [r6(lon), r6(lat)]; if (q.result.d != null) c.d = Math.round(q.result.d); }
    if (q.opts) c.opts = q.opts.map(o => o.name);
    if (q.aspect) c.aspect = q.aspect;
    if (placeable(t) && t.lon != null) c.at = [r6(t.lon), r6(t.lat)];
    return c;
  }
  function askReport() {
    if (!q || !(q.answered || q.seq) || document.getElementById("quitask")) return;
    const ctx = reportCtx();
    const ov = document.createElement("div"); ov.id = "quitask"; ov.className = "report";
    ov.innerHTML = `<div class="sheet quit rp"><button type="button" class="rp-x" aria-label="閉じる"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <h2>報告</h2><p class="small rp-of">${esc(ctx.shown || ctx.name)}${ctx.answer ? `<br>あなたの答え：「${esc(ctx.answer)}」` : ctx.d != null ? `<br>ずれ ${esc(fmt(ctx.d))}` : ""}</p>
      <div class="rp-list">${REPORT_REASONS.map(([k, l]) => `<label class="rp-row"><input type="checkbox" value="${k}"><span>${l}</span></label>`).join("")}</div>
      <textarea class="rp-note" rows="3" maxlength="500" placeholder="くわしく（自由記入・なくてもよい）"></textarea>
      <p class="small rp-warn" hidden>「その他」を選んだときは、内容を書いてください。</p></div>`;
    const sh = ov.firstChild, note = sh.querySelector(".rp-note"), warn = sh.querySelector(".rp-warn");
    const close = () => { ov.remove(); SV.base = SV.full.length; }; // 開いている間に言ったことは答えにしない
    const acts = document.createElement("div"); acts.className = "actions";
    const send = btn("送信", "primary", () => {
      const reasons = [...sh.querySelectorAll(".rp-list input:checked")].map(i => i.value), text = note.value.trim();
      if (!reasons.length && !text) return;
      if (reasons.includes("other") && !text) { warn.hidden = false; note.focus(); return; }
      S.reports = S.reports || [];
      S.reports.push({ rid: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), t: new Date().toISOString(), v: appVer(), reasons, note: text, ...ctx, sent: false });
      save(); close(); toast("報告を受け付けました。ありがとうございます", "", 0); sendReports();
    });
    const upd = () => { send.disabled = !sh.querySelector(".rp-list input:checked") && !note.value.trim(); if (!sh.querySelector('.rp-list input[value="other"]:checked') || note.value.trim()) warn.hidden = true; };
    sh.addEventListener("input", upd); sh.addEventListener("change", upd); upd();
    acts.append(send);
    sh.appendChild(acts);
    sh.querySelector(".rp-x").addEventListener("click", close);
    ov.addEventListener("click", e => { if (e.target === ov) close(); });
    appEl.appendChild(ov);
  }
  // 送り先（C.report.url）があれば、まだ送っていない報告を送る。text/plain の POST（受け取り側は JSON として読む）
  let reportSending = false;
  async function sendReports() {
    const url = C.report && C.report.url;
    if (!url || reportSending || !navigator.onLine) return;
    const todo = (S.reports || []).filter(r => !r.sent);
    if (!todo.length) return;
    reportSending = true;
    try {
      for (const r of todo) {
        const { sent, ...body } = r;
        await fetch(url, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) });
        r.sent = true; save();
      }
    } catch (e) { /* 次の機会に送り直す */ }
    reportSending = false;
  }
  window.addEventListener("online", () => sendReports());
  setTimeout(sendReports, 4000);
  const REASON_TXT = Object.fromEntries(REPORT_REASONS.map(([k, l]) => [k, l.replace(/<[^>]+>/g, "")]));
  const localT = iso => { const d = new Date(iso), z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; };
  const reportLine = r => `${localT(r.t)}（${r.v}）${r.name}［${r.id}］ ${r.qkind}${r.answer ? "・答え「" + r.answer + "」" : ""}${r.d != null ? "・ずれ" + r.d + "m" : ""}${r.tap ? "・置いた所 " + r.tap.join(",") : ""}\n  理由：${r.reasons.map(k => REASON_TXT[k] || k).join("／") || "なし"}${r.note ? "\n  記入：" + r.note : ""}`;
  function reportsScreen() {
    const rs = (S.reports || []).slice().reverse(), url = C.report && C.report.url;
    const s = sheet(`<h2>送った報告</h2>
      <p class="small">${url ? "送れなかった報告は、電波があるときに送り直します。" : "報告はこの端末に保存してあります（まだ送り先がありません）。下の「まとめてコピー」で、開発者に渡せます。"}</p>
      <div class="rp-hist">${rs.map(r => `<div class="rp-item"><div><b>${esc(r.name)}</b> <span class="small">${esc(localT(r.t))}${url ? r.sent ? "・送信済み" : "・未送信" : ""}</span></div>
        <div class="small">${esc(r.reasons.map(k => REASON_TXT[k] || k).join("／"))}${r.note ? "<br>" + esc(r.note) : ""}</div></div>`).join("")}</div>
      <div class="actions"></div>`);
    const act = s.querySelector(".actions");
    act.appendChild(btn("まとめてコピー", "primary", async e => {
      const txt = "東京人への道 報告 " + rs.length + "件\n" + rs.map(reportLine).join("\n") + "\n\n" + JSON.stringify(rs);
      try { await navigator.clipboard.writeText(txt); toast("コピーしました", "", 0); } catch (er) { if (navigator.share) navigator.share({ text: txt }).catch(() => {}); }
    }));
    act.appendChild(btn("戻る", "ghost wide", () => { mode = "title"; updateUI(); }));
  }
  function knewBtn() {
    const it = q.it;
    if (q.answered && q.marked) return btn("「知ってる」を取り消す", "ghost know on", knewIt);
    const st = peek(it) || {};
    // 「覚えた」に届く問題（「知ってる」の確かめ、別の日の2回目の入力）には出さない
    if (q.claimedQ || st.claimed) return null;
    if (q.kind === "input" && st.stage === 3 && (st.okDays || []).filter(d => d !== today()).length >= C.stage.okDaysToMemorize - 1 && (!C.stage.placeToMemorize || !placeable(it) || st.place.n > 0)) return null;
    return holdBtn(`知ってる<small class="hold-note">長押し</small>`, "ghost know", isMemorized(it) ? knewReview : knewIt, C.holdMs);
  }
  // 長押しで働くボタン。押しているあいだ、ボタンの中が左から満ちていく
  function holdBtn(label, cls, fn, ms) {
    const b = btn(label, cls + " hold", () => {});
    b.style.setProperty("--hold", ms + "ms");
    let tm = null;
    const stop = () => { clearTimeout(tm); tm = null; b.classList.remove("holding"); };
    b.addEventListener("pointerdown", e => {
      e.preventDefault(); b.classList.add("holding");
      tm = setTimeout(() => { stop(); fn(); }, ms);
    });
    for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, () => { if (tm) { stop(); toast(`${ms / 1000}秒ほど押し続けると記録します`, "", 0); } });
    b.addEventListener("contextmenu", e => e.preventDefault());
    return b;
  }
  // 答えたあと（と紹介）のボタン：「次へ」を大きく1つ、解説・地図・知ってる・メニューは小さく1行に（2026-12-14 開発者の希望）
  function answeredRow(onNext, ...extra) {
    const f = document.createDocumentFragment();
    f.appendChild(row(btn("次へ", "primary next big-next", onNext)));
    const r = row(btn("解説", "ghost", explain), mapBtn(), ...extra); r.classList.add("subrow"); f.appendChild(r);
    return f;
  }

  function inputBox(onSubmit, onHint) {
    const it = q.it, wrap = document.createElement("div"); wrap.className = "answer-box";
    const f = document.createElement("input");
    f.type = "text"; f.className = "answer"; f.setAttribute("lang", "ja"); f.autocomplete = "off"; f.spellcheck = false;
    f.placeholder = yomiOf(it) ? "名前を入力（ひらがなも可）" : "名前を漢字で入力";
    const go = () => f.value.trim() ? onSubmit(f.value) : onSubmit("", { giveup: true });
    // 変換中の Enter は変換の確定に使う。確定後の Enter で送信
    f.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      if (e.isComposing || e.keyCode === 229) return;
      e.preventDefault(); e.stopPropagation(); go();
    });
    // 入力の途中に出していた独自の地点名の候補は、2026-12-08 になくした（開発者の希望）
    // 2026-12-18：「わからない」はなくした。送るボタンはいつも「答えを見る」。空のまま押すと、不正解として答えを出す（グレーにしない）
    const send = btn("答えを見る", "primary", go);
    // 2026-12-22（Codex のレビュー 9）：入力があれば「答える」、空なら「答えを見る」（幅と位置はそのまま）
    const label = () => { const t = f.value.trim() ? "答える" : "答えを見る"; if (send.textContent !== t) send.textContent = t; };
    f.addEventListener("input", label);
    send.classList.add("send-ans");
    const fw = document.createElement("div"); fw.className = "answer-field"; fw.appendChild(f);
    // ヒントは入力欄の右端の電球。押しても入力欄から出ない（キーボードを閉じない）
    if (onHint) {
      const hb = document.createElement("button"); hb.type = "button"; hb.className = "hint-bulb" + (q.hintUsed ? " used" : ""); hb.setAttribute("aria-label", "ヒント"); hb.title = "ヒント";
      hb.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/></svg>`;
      hb.addEventListener("pointerdown", e => e.preventDefault());
      hb.addEventListener("click", () => { hb.classList.add("used"); const tip = fw.querySelector(".tip-bubble"); if (tip) tip.remove(); onHint(); });
      fw.appendChild(hb); f.classList.add("with-bulb");
      // 初めてのときだけ、吹き出しで知らせる（その問題に答えるか、電球を押すまで出しておく）
      if (!S.tipHint) { const tip = document.createElement("div"); tip.className = "tip-bubble"; tip.textContent = "ヒントを使えます"; tip.addEventListener("click", () => tip.remove()); fw.appendChild(tip); q.tipShown = true; }
    }
    if (voiceOn()) voiceMic(fw, f, onSubmit);
    wrap.append(row(fw, send));
    return wrap;
  }
  // ===== 音声で答える（2026-12-20 開発者の希望：文字を打つより速い）=====
  // 入力欄の右端のマイクを押して話す。認識の候補（いくつか）のどれかが正解なら、それで答える。
  // どれも違うときは「『〇〇』と聞こえました」と出して、もう一度話すか、そのまま「答えを見る」かを選ぶ（聞き違いで外れにしない）。
  // iPhone の Safari の音声認識（webkitSpeechRecognition）。音声は認識のために Apple に送られる。使えない端末ではマイクを出さない
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceOn = () => !!SpeechRec && !S.settings.voiceOff;
  let voiceRec = null;
  const voiceStop = () => { if (voiceRec) { try { voiceRec.abort(); } catch (e) { /* 止まっている */ } voiceRec = null; } };
  // 認識した文の整え：句読点・空白・うしろの「駅」「です」を取る
  const voiceClean = t => String(t || "").replace(/[。、．，.,!?！？\s]/g, "").replace(/(です|駅)+$/, "");
  // 候補のうち、ぴったり・正規化で一致する正解（惜しいは含めない。話している途中の判定に使う）
  function voiceStrong(alts) {
    if (!q || !alts.length) return null;
    const others = allKeys(), tgt = { item: q.it, keys: keysOf(q.it) };
    return alts.find(t => { const r = TN.judge(t, tgt, others).r; return r === "exact" || r === "norm"; }) || null;
  }
  // 候補の判定：正解（惜しいを含む）→ その候補。正解でなく地名に聞こえた → その候補（外れ）。地名に聞こえない → null
  function voicePick(alts) {
    const others = allKeys(), tgt = { item: q.it, keys: keysOf(q.it) }, rank = { exact: 0, norm: 1, close: 2 };
    const hit = alts.map(t => ({ t, r: TN.judge(t, tgt, others).r })).filter(x => x.r in rank).sort((a, b) => rank[a.r] - rank[b.r])[0];
    if (hit) return hit.t;
    return alts.find(t => { const n = TN.norm(t), kana = TN.isKana(t), y = kana ? TN.normYomi(t) : null; return others.some(o => o.keys.names.includes(n) || (kana && o.keys.yomi.includes(y))); }) || null;
  }

  // ===== 順番ドリルを声で進める（2026-12-21 開発者の希望：都度マイクを押す・正誤の画面・「次へ」でテンポが悪い）=====
  // 入力欄を引っ込め、ドリルのあいだマイクを入れっぱなし（continuous）。言った言葉を、その時の問題の答えにする。
  //   話している途中の認識が正解になったら、すぐ正解。外れ（地名に聞こえたが正解でない）は、言い終わり（0.9秒の間）を待って外れ。
  //   正解は短い音だけで次へ。外れ・パスは上に正解を約1秒出して次へ（「次へ」は押さない）。地名に聞こえない言葉は無視して聞き続ける。
  //   認識が途切れたら（iPhone は時々止まる）つなぎ直す。つなぎ直せないときは「マイクを押して再開」を出す。
  //   切り替えはドリルの画面の下（「キーボード」／入力欄のマイク）。最後に使ったほうを S.settings.seqVoice に覚える
  const SV = { rec: null, full: "", base: 0, timer: null, next: null, want: false, lastAlts: [], lastStart: 0, move: null };
  const seqVoiceMode = () => !!SpeechRec && !S.settings.voiceOff && !!S.settings.seqVoice;
  const seqVoiceActive = () => mode === "play" && session && session.type === "seq" && q && q.seq && seqVoiceMode();
  function seqVoiceStop() { SV.want = false; clearTimeout(SV.timer); if (SV.rec) { const r = SV.rec; SV.rec = null; try { r.abort(); } catch (e) { /* 止まっている */ } } }
  function seqVoiceStart() {
    if (SV.rec) return true;
    if (!SpeechRec) return false;
    const rec = new SpeechRec();
    rec.lang = "ja-JP"; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 5;
    SV.want = true; SV.full = ""; SV.base = 0; SV.lastAlts = []; SV.lastStart = 0;
    rec.onresult = e => {
      if (rec !== SV.rec) return;
      let full = "", lastStart = 0;
      for (let i = 0; i < e.results.length; i++) { if (i === e.results.length - 1) lastStart = full.length; full += e.results[i][0].transcript; }
      const last = e.results[e.results.length - 1];
      SV.full = full; SV.lastStart = lastStart; SV.lastAlts = [...last].map(a => a.transcript);
      seqVoiceHeard(last.isFinal);
    };
    rec.onerror = e => {
      if (rec !== SV.rec) return;
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") seqVoiceFail("マイクを使えません（端末の設定で、マイクと音声認識を許可すると使えます）。");
      else if (e.error === "network") seqVoiceFail("声で答えるには電波が要ります。");
    };
    rec.onend = () => {
      if (rec !== SV.rec) return;
      SV.rec = null;
      if (SV.want && seqVoiceActive() && seqVoiceStart()) return;
      SV.want = false; if (seqVoiceActive()) updateUI();
    };
    try { rec.start(); SV.rec = rec; } catch (e) { SV.rec = null; return false; }
    return true;
  }
  // 声を使えないとき（許可がない・電波がない・始められない）：同じ駅のまま文字の入力に戻す（2026-12-22 Codex のレビュー 1）
  function seqVoiceFail(why) {
    SV.want = false; seqVoiceStop();
    S.settings.seqVoice = false; save();
    toast(why + "文字で続けられます", "", 0);
    if (seqVoiceActive() || (mode === "play" && q && q.seq)) updateUI();
  }
  // 声で答え始めたとき（ドリルの開始・途中で声に切り替え）：初めの3回だけ「パス」と文字入力への戻し方を知らせる（レビュー 7）
  // ドリル（駅名・順番）を初めて始めたときだけ（2026-12-22 Codex のレビュー 8）
  function drillTip() { if (S.tipDrill) return false; S.tipDrill = 1; save(); toast("ドリルは速さと正確さの練習です。覚えた地点の数は変わりません", "", 0); return true; }
  function seqVoiceTip() {
    if ((S.tipSeqPass || 0) >= 3) return;
    S.tipSeqPass = (S.tipSeqPass || 0) + 1; save();
    toast("分からないときは「パス」と言うと、答えを見て次へ。マイクを押すと文字で答えられます", "", 0);
  }
  // この問題で言った分（SV.base から先）の候補
  function seqVoiceAlts() {
    const head = SV.full.slice(SV.base), out = [voiceClean(head)];
    if (SV.lastStart >= SV.base) { const pre = SV.full.slice(SV.base, SV.lastStart); for (const a of SV.lastAlts) out.push(voiceClean(pre + a)); }
    return [...new Set(out.filter(Boolean))];
  }
  // 「パス」と言ったら答えを見て次へ（声で進めるときは画面のボタンをマイクだけにしたので、声で）
  const PASS_WORDS = /^(パス|ぱす|pass|スキップ|すきっぷ|わからない|分からない|わかんない|分かんない)$/i;
  function seqVoiceHeard(isFinal) {
    if (!seqVoiceActive() || q.answered || SV.move || document.getElementById("quitask")) return;
    const alts = seqVoiceAlts();
    if (!alts.length) return;
    if (alts.some(t => PASS_WORDS.test(t))) return seqVoicePass();
    const strong = voiceStrong(alts);
    if (strong) return seqVoiceAnswer(strong, true);
    clearTimeout(SV.timer);
    // 2026-12-21：正しく言ったのに外れにされることがある（言い切る前の区切り「高輪」＋「ゲートウェイ」、似た音の聞きちがい）ため、
    //   はっきり別の地名（読みも名前も似ていない）のときだけ外れ。怪しいとき・地名に聞こえないときは、少し待って続きがなければ
    //   「もう1度お話しください」を出す（外れにしない）。待つあいだに続きが来たら、つなげて判定しなおす
    const decide = () => {
      if (!seqVoiceActive() || q.answered || SV.move) return;
      const a = seqVoiceAlts(); if (!a.length) return;
      const t = voicePick(a);
      if (t && (voiceStrong([t]) || isRight(t))) return seqVoiceAnswer(t, true);
      const v = seqVoiceVerdict(a);
      if (v.wrong) return seqVoiceAnswer(v.wrong, false);
      SV.timer = setTimeout(() => {
        if (!seqVoiceActive() || q.answered || SV.move) return;
        const long = voiceClean(SV.full.slice(SV.base)).length >= 2;
        SV.base = SV.full.length;
        if (long) seqVoiceRetry();
      }, isFinal ? 1100 : 500);
    };
    if (isFinal) decide(); else SV.timer = setTimeout(decide, 900);
  }
  // 候補のうち、ほかの地点の名前に聞こえたものを調べる。どれかが正解と似ていれば（名前の一部が重なる・読みが近い）怪しい。
  //   はっきり別の地名だけのときは、その候補を外れとして返す
  function seqVoiceVerdict(alts) {
    const others = allKeys(), tgt = { item: q.it, keys: keysOf(q.it) };
    let wrong = null, doubt = false;
    for (const t of alts) {
      const o = TN.judge(t, tgt, others);
      const it = o.other || o.ambiguous || o.sameStem;
      if (!it) continue;
      if (voiceSimilar(it, q.it)) doubt = true; else if (!wrong) wrong = t;
    }
    return doubt ? { doubt: true } : { wrong };
  }
  function voiceSimilar(a, b) {
    const na = TN.norm(a.name), nb = TN.norm(b.name);
    if (na.includes(nb) || nb.includes(na)) return true;
    for (let i = 0; i + 2 <= na.length; i++) if (nb.includes(na.slice(i, i + 2))) return true;
    const ya = keysOf(a).yomi, yb = keysOf(b).yomi;
    for (const x of ya) for (const y of yb) {
      if (x.includes(y) || y.includes(x)) return true;
      if (lev(x, y) <= Math.max(1, Math.floor(Math.max(x.length, y.length) / 3))) return true;
    }
    return false;
  }
  function lev(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  // 「もう1度お話しください」：マイクの上に、下から上へフェードインして出し、少しして消す
  function seqVoiceRetry() {
    const old = document.getElementById("svretry"); if (old) old.remove();
    const mic = document.querySelector("#bar button.sv-mic"); if (!mic) return;
    const r = mic.getBoundingClientRect(), el = document.createElement("div");
    el.id = "svretry"; el.className = "sv-retry"; el.textContent = "もう1度お話しください";
    el.style.left = (r.left + r.width / 2) + "px"; el.style.bottom = (innerHeight - r.top + 12) + "px";
    document.body.appendChild(el);
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 300); }, 1600);
  }
  const isRight = t => { const r = TN.judge(t, { item: q.it, keys: keysOf(q.it) }, allKeys()).r; return r === "exact" || r === "norm" || r === "close"; };
  // 正解なら答えて進む。外れ（地名に聞こえたが違う）は、印がその場で震えて、同じ駅で言い直し（記録は外れ）
  function seqVoiceAnswer(t, right) {
    clearTimeout(SV.timer); SV.base = SV.full.length;
    const rt = document.getElementById("svretry"); if (rt) rt.remove();
    if (right) return answerInput(t);
    q.miss = true; playSE("ng"); seqVoiceShake();
  }
  function seqVoicePass() { clearTimeout(SV.timer); SV.base = SV.full.length; answerInput("", { giveup: true }); }
  // 印を左右に震わせる（障壁があって進めないイメージ）
  function seqVoiceShake() {
    const t0 = performance.now(), dur = 420;
    const step = () => {
      const p = (performance.now() - t0) / dur, off = p >= 1 ? 0 : Math.sin(p * Math.PI * 6) * 7 * (1 - p);
      for (const k of ["sq:ring", "sq:dot"]) { const r = ovReg.get(k); if (r && r.sx != null) { r.tf = null; r.g.setAttribute("transform", `translate(${(r.sx + off).toFixed(1)},${r.sy.toFixed(1)})`); } }
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // 答えたあと：正解はすぐ、パスは駅名を約1秒見せてから、印が線路伝いに次の駅へ動き、次の問題へ
  function seqVoiceAdvance(ok) {
    const qq = q; clearTimeout(SV.next);
    render(); updateUI();
    const go = () => {
      if (q !== qq || mode !== "play" || !session || session.type !== "seq") return;
      const u = session.unit, i = session.n; // 次に問う駅の番号
      if (i >= session.len) return nextQuestion();
      const path = trackXY(u.line, u.ids[i - 1], u.ids[i]);
      const seg = path.slice(1).map((p, k) => Math.hypot(p[0] - path[k][0], p[1] - path[k][1])), total = seg.reduce((a, b) => a + b, 0) || 1;
      const dur = Math.max(450, Math.min(900, 250 + total / 4)); // 1km で約0.5秒
      const to = IBY[u.ids[i]];
      animateView(homeFor({ kind: "input", it: to }), dur);
      SV.move = { at: path[0] };
      const t0 = performance.now();
      const step = () => {
        if (q !== qq) { SV.move = null; return; }
        const e = ease(Math.min(1, (performance.now() - t0) / dur));
        let d = e * total, k = 0; while (k < seg.length - 1 && d > seg[k]) { d -= seg[k]; k++; }
        const f = seg[k] ? Math.min(1, d / seg[k]) : 1, a = path[k], b = path[k + 1] || a;
        SV.move.at = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        for (const key of ["sq:ring", "sq:dot"]) { const r = ovReg.get(key); if (r) { r.wx = SV.move.at[0]; r.wy = SV.move.at[1]; } }
        if (e < 1) { requestRender(); requestAnimationFrame(step); }
        else { SV.move = null; nextQuestion(); }
      };
      render(); requestAnimationFrame(step);
    };
    if (ok) go(); else SV.next = setTimeout(go, 1000);
  }
  // 下はマイクだけ（聞いている間は脈打つ）。聞いている間に押すとキーボード（入力欄）に戻す。止まっているときに押すと聞き始める
  function seqVoicePanel() {
    const p = document.createElement("div"); p.className = "sv-panel";
    const on = !!SV.rec;
    const b = btn(`<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>`, "sv-mic" + (on ? " on" : ""), () => {
      if (SV.rec) { S.settings.seqVoice = false; save(); seqVoiceStop(); updateUI(); setTimeout(() => { const f = document.querySelector("#bar input.answer"); if (f) f.focus({ preventScroll: true }); }, 50); return; }
      if (!seqVoiceStart()) return seqVoiceFail("");
      updateUI();
    });
    b.setAttribute("aria-label", on ? "キーボードで答える" : "声で答える（押して話す）");
    p.appendChild(b);
    return p;
  }
  function voiceMic(fw, f, onSubmit) {
    const mb = document.createElement("button"); mb.type = "button"; mb.className = "voice-mic"; mb.setAttribute("aria-label", "声で答える"); mb.title = "声で答える";
    mb.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>`;
    fw.appendChild(mb); fw.classList.add("with-mic");
    const ph = f.placeholder;
    const reset = () => { mb.classList.remove("on"); f.placeholder = ph; };
    mb.addEventListener("pointerdown", e => e.preventDefault()); // 入力欄から出ない
    mb.addEventListener("click", () => {
      if (!q || q.answered) return;
      // 順番ドリル：マイクは「声で進める」への切り替え（入力欄を引っ込めて、ドリルのあいだ聞きっぱなし）
      if (q.seq) { voiceStop(); if (seqVoiceStart()) { S.settings.seqVoice = true; save(); seqVoiceTip(); } else toast("マイクを使えません。文字で続けられます", "", 0); updateUI(); return; }
      if (voiceRec) { voiceStop(); reset(); return; }
      f.blur();
      const rec = new SpeechRec(); voiceRec = rec;
      rec.lang = "ja-JP"; rec.interimResults = true; rec.maxAlternatives = 5; rec.continuous = false;
      mb.classList.add("on"); f.value = ""; f.placeholder = "聞いています…";
      let done = false;
      rec.onresult = e => {
        if (rec !== voiceRec) return;
        const res = e.results[e.results.length - 1];
        const alts = [...new Set([...res].map(a => voiceClean(a.transcript)).filter(Boolean))];
        if (!res.isFinal) {
          f.value = alts[0] || "";
          // 話している途中でも、正解（ぴったり・正規化で一致）になったら、言い終わりを待たずに答える（2026-12-21）
          const strong = voiceStrong(alts);
          if (strong) { done = true; voiceStop(); reset(); f.value = strong; onSubmit(strong); }
          return;
        }
        done = true;
        if (!alts.length) { f.value = ""; toast("聞き取れませんでした", "", 0); return; }
        // 候補のどれかが正解（惜しいを含む）なら、それで答える。ぴったりの正解を先に
        const others = allKeys(), tgt = { item: q.it, keys: keysOf(q.it) };
        const rs = alts.map(t => ({ t, r: TN.judge(t, tgt, others) })), rank = { exact: 0, norm: 1, close: 2 };
        const hit = rs.filter(x => x.r.r in rank).sort((a, b) => rank[a.r.r] - rank[b.r.r])[0];
        voiceRec = null; reset();
        if (hit) { f.value = hit.t; onSubmit(hit.t); return; }
        // 正解でないとき：地名として聞き取れた候補があれば、それをそのまま答えにする（2026-12-21 開発者：
        //   「〇〇と聞こえました」は、暗に「間違っています」と言っているように感じる）。地名に聞こえないときだけ、もう一度話してもらう
        const known = alts.find(t => { const n = TN.norm(t), kana = TN.isKana(t), y = kana ? TN.normYomi(t) : null; return others.some(o => o.keys.names.includes(n) || (kana && o.keys.yomi.includes(y))); });
        if (known) { f.value = known; onSubmit(known); return; }
        f.value = ""; toast("地名として聞き取れませんでした。もう一度マイクを押して話してください", "", 0);
      };
      rec.onerror = e => {
        if (rec !== voiceRec) return;
        voiceRec = null; reset(); done = true;
        if (e.error === "not-allowed" || e.error === "service-not-allowed") toast("マイクが使えません。端末の設定で、このサイト（アプリ）のマイクと音声認識を許可してください", "", 0);
        else if (e.error === "no-speech") toast("聞き取れませんでした。もう一度マイクを押して話してください", "", 0);
        else if (e.error === "network") toast("音声で答えるには、電波が要ります", "", 0);
        else if (e.error !== "aborted") toast("音声を認識できませんでした", "", 0);
      };
      rec.onend = () => { if (rec !== voiceRec) return; voiceRec = null; reset(); if (!done) { f.value = ""; toast("聞き取れませんでした。もう一度マイクを押して話してください", "", 0); } };
      try { rec.start(); } catch (e) { voiceRec = null; reset(); toast("音声を認識できませんでした", "", 0); }
    });
  }
  let updateHint = () => {};
  function hintText(it) {
    const n = it.name;
    return `${n[0]}${"＿".repeat(Math.max(0, n.length - 1))}（${n.length}文字）`;
  }

  // 上の問題文が変わったとき（答え合わせ・次の問題）は、パッと入れ替えずに、ふわっと出す
  // 選択肢の番号（1〜4 のキーで選べる）は、キーボードのあるパソコンでだけ出す（スマホでは幅を食うだけ）
  const numTag = i => navigator.maxTouchPoints > 0 ? "" : `${i + 1}. `;
  // 選択肢は1行に収める（開発者の希望）：はみ出す名前は、収まるまで文字を小さくする（最小 10px）
  function fitChoices() {
    for (const b of bar.querySelectorAll(".choices button")) {
      b.style.fontSize = ""; b.classList.remove("two");
      // 答え合わせのあと：読み上げでも、どれが正しい答え・選んだ答えか分かるように（2026-12-22 Codex のレビュー 10）
      const nm = b.textContent.replace(/^\d+\. /, "");
      if (b.classList.contains("right")) b.setAttribute("aria-label", `正しい答え：${nm}${b.classList.contains("missed") ? "（選ばなかった）" : ""}`);
      else if (b.classList.contains("wrong")) b.setAttribute("aria-label", `選んだ答え（ちがう）：${nm}`);
      let fs = parseFloat(getComputedStyle(b).fontSize);
      while (b.scrollWidth > b.clientWidth + 0.5 && fs > 10) { fs -= 0.5; b.style.fontSize = fs + "px"; }
      // 最小の 10px でも収まらない長い名前だけ、2行にする（末尾が切れて読めなかった。2026-12-24）
      if (b.scrollWidth > b.clientWidth + 0.5) { b.classList.add("two"); b.style.fontSize = "12px"; }
    }
  }
  // 名前を1行に収める：はみ出す間、名前の文字を小さくする（最小 16px）
  // 紹介の名前：読みが出典で確かめられているときだけ、名前の上に読み（ルビ）をふる（2026-12-09 開発者の希望）
  const toHira = t => t.replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  // 2026-12-21（開発者の希望）：読みは部分ごとに分けず、名前全体の上に読み全体をそのまま1つのルビで載せる（かなの部分にも読みが付く）
  function rubySplit(name, kana) {
    if (!kana) return null;
    return `<ruby>${esc(name)}<rt>${esc(toHira(kana))}</rt></ruby>`;
  }
  function presentName(it) {
    const y = yomiOf(it);
    if (!(y && y.kana) || onlyName(it)) return esc(it.name);
    return rubySplit(it.name, y.kana) || `<ruby>${esc(it.name)}<rt>${esc(y.kana)}</rt></ruby>`;
  }
  // 答え合わせの上の行（2026-12-18）：答えの名前だけを大きく。「正解」「ちがう」の見出しは付けない（帯の色と音で分かる）。
  //   head：意味の変わる見出し（「時間切れ」「惜しい（正解扱い）」）だけ。名前の位置と大きさは fitPrompt・main.css（#prompt.ans）
  const ansTop = (name, ref, head) => `<span class="ans-line">${head ? head + "　" : ""}<span class="ans-name">${name}</span>${ref ? `<span class="ref">${ref}</span>` : ""}</span>`;
  function fitPrompt() {
    // 名前の入力の答え合わせ（2026-12-18）：答えの名前は、帯の上端と下の行（交わる通りなど）のちょうど間に（#prompt.ans、main.css）。
    //   1行に収まるまで字を小さくする（28px から、最小 18px）
    const al = top.querySelector(".ans-line");
    top.classList.toggle("ans", !!al);
    // 設問のときも、上の行の高さを答え合わせ（#prompt.ans の 52px）にそろえる（帯の高さが答える前とあとで変わらないように）
    top.style.paddingTop = top.style.paddingBottom = ""; top.style.fontSize = "";
    // 設問（2026-12-18 大きくした）：1行に収まらないときは、収まるまで字を小さくする（最小 13px。紹介の名前の段は別：.pname）
    if (!al && !top.querySelector(".pname, .tag") && (mode === "play" || mode === "test")) {
      let fs = parseFloat(getComputedStyle(top).fontSize);
      const oneLine = () => { const rg = document.createRange(); rg.selectNodeContents(top); const rs = [...rg.getClientRects()].filter(r => r.width > 0); return !rs.length || Math.max(...rs.map(r => r.top)) - Math.min(...rs.map(r => r.top)) < fs * 0.6; };
      while (!oneLine() && fs > 13) { fs -= 1; top.style.fontSize = fs + "px"; }
    }
    if (!al && (mode === "play" || mode === "test")) { const h = top.offsetHeight; if (h < 52) top.style.paddingTop = top.style.paddingBottom = (52 - h) / 2 + "px"; }
    if (al) {
      const b = al.querySelector(".ans-name"); b.style.fontSize = "";
      let fs = parseFloat(getComputedStyle(b).fontSize);
      al.classList.remove("wrap");
      while (al.scrollWidth > top.clientWidth + 0.5 && fs > 18) { fs -= 1; b.style.fontSize = fs + "px"; }
      if (al.scrollWidth > top.clientWidth + 0.5) al.classList.add("wrap"); // 18px でも収まらないときは折り返す（× と重ならないように）
    }
    for (const box of top.querySelectorAll(".pname")) {
      const b = box.querySelector(".big"); if (!b) continue;
      b.style.fontSize = "";
      let fs = parseFloat(getComputedStyle(b).fontSize);
      while (box.scrollWidth > box.clientWidth + 0.5 && fs > 16) { fs -= 1; b.style.fontSize = fs + "px"; }
    }
  }
  let lastTopText = null;
  function updateUI() {
    closeHelp(); updateUI0(); placeScale(); tintResult(); fitChoices(); fitPrompt(); updHome();
    const tt = top.textContent + "|" + sub.textContent;
    // 順番ドリルでは、問題ごとのフェードインはしない（「〇 / 〇」の数が上がるだけ。2026-12-21 開発者の希望）
    if (lastTopText !== null && tt !== lastTopText && top.animate && !(mode === "play" && q && q.seq)) {
      for (const el of [top, sub]) el.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
    }
    lastTopText = tt;
  }
  // 答え合わせの色（画面の上下の帯）。次の問題・ほかの画面になったら外す
  let untintT = 0;
  function tintResult() {
    let r = "";
    if (mode === "play" && q && q.kind === "route") { if (q.phase === "done") r = q.ok === q.picks.length ? "ok" : "ng"; else if (q.phase === "drive" && q.last) r = q.last.ok ? "ok" : "ng"; }
    else if (mode === "play" && q && q.kind === "present") r = "new"; // 紹介（新しい地点）は青い帯
    else if (mode === "play" && q && q.seq && seqVoiceMode()) r = ""; // 声で進める順番ドリル：正誤の帯の色は出さない（2026-12-21）
    else if (mode === "play" && q && q.answered) {
      if (q.kind === "addr" || q.kind === "fac") r = q.ok ? "ok" : "ng";
      else if (q.kind === "place") r = q.result ? (gradeOf(q.it, q.result.d) <= 1 ? "ok" : "ng") : "";
      else if (q.ok === true) r = "ok";
      else if (q.ok === false) r = "ng";
    }
    // 色（data-tint）は戻る動きの間も残す。染める・戻すは class "res-on" の付け外し（main.css で上下から伸び縮み）
    if (r) { clearTimeout(untintT); appEl.dataset.tint = r; }
    if (r && !appEl.classList.contains("res-on")) {
      // 答え合わせの文字は作り直したばかり。いったん元の色（赤・緑）で描かせてから帯を付けると、白へ少しずつ変わる
      void appEl.offsetHeight;
      appEl.classList.add("res-on");
      followStatusColor();
    } else if (!r && appEl.classList.contains("res-on")) {
      appEl.classList.remove("res-on"); followStatusColor();
      // 戻りきったら色そのもの（data-tint）も外す。帯は縮めて透明にしただけで、色は青・緑・赤のまま残っていた。
      // iPhone は画面の上の端にある要素の色を時計の部分に使うらしく、見えない帯の青を拾い続けていた（紹介の青が残る）
      clearTimeout(untintT);
      untintT = setTimeout(() => { if (!appEl.classList.contains("res-on")) { delete appEl.dataset.tint; followStatusColor(); } }, 650);
    }
  }
  // 画面の上の時計・電池の部分も帯と一緒に染める：#app の地の色（main.css で帯と同じ進み方で変わる）を、
  // 色が変わっている間は毎フレーム theme-color にも写す（iPhone はこのどちらかの色をその部分に使う）
  // iPhone で効かなかった（#app の色が --wash の変化で変わるだけだと、iPhone は拾い直さないらしい）ので、
  // 拾われそうな所すべてに、その色を毎フレーム直接書き込む：画面のいちばん上に貼り付けた細い帯（#statusbg）・#app・html・body・theme-color
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const statusBg = document.createElement("div"); statusBg.id = "statusbg"; document.body.appendChild(statusBg); // いちばん前面（iPhone が時計〜電池の部分の色に使う）
  const tintProbe = document.createElement("div"); tintProbe.className = "tintprobe"; appEl.appendChild(tintProbe);
  let statusT = 0;
  function followStatusColor() {
    const until = performance.now() + 900, id = ++statusT;
    const step = () => {
      if (id !== statusT) return;
      let c = getComputedStyle(tintProbe).backgroundColor; // main.css の色（帯と同じ進み方）
      const m = c.match(/^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/); // 「color(srgb …)」は rgb() に直す（theme-color で確実に効くように）
      if (m) c = `rgb(${m.slice(1, 4).map(v => Math.round(v * 255)).join(", ")})`;
      for (const el of [statusBg, document.documentElement, document.body]) el.style.backgroundColor = c;
      if (themeMeta) themeMeta.setAttribute("content", c);
      if (performance.now() < until) requestAnimationFrame(step);
      else for (const ms of [250, 1200]) setTimeout(() => { // 終わったあと、少しおいて最後の色を打ち直す（iPhone が途中の色のまま止まることがあった：紹介の青が次の問題でも残る）
        if (id !== statusT || !themeMeta) return;
        const mm = c.match(/(\d+), (\d+), (\d+)/);
        if (mm) themeMeta.setAttribute("content", `rgb(${mm[1]}, ${mm[2]}, ${Math.max(0, mm[3] - 1)})`);
        requestAnimationFrame(() => { if (id === statusT) { themeMeta.setAttribute("content", c); for (const el of [statusBg, document.documentElement, document.body]) el.style.backgroundColor = c; } });
      }, ms);
    };
    requestAnimationFrame(step);
  }
  function updateUI0() {
    saveScroll();
    for (const nb of appEl.querySelectorAll(":scope > nav.tabbar")) nb.remove();
    bar.innerHTML = ""; stats.innerHTML = ""; sub.innerHTML = ""; top.innerHTML = "";
    card.hidden = true; card.innerHTML = ""; menuBtnEl.hidden = true; flagBtnEl.hidden = true; voiceStop();
    if (!(mode === "play" && session && session.type === "seq" && seqVoiceMode())) { seqVoiceStop(); clearTimeout(SV.next); }
    updateScale();
    if (mode === "title" && !S.tut && !S.answers) mode = "tutorial";
    if (mode === "tutorial") return tutorialScreen();
    if (mode === "title") return titleScreen();
    if (mode === "testsetup") return testSetupScreen();
    if (mode === "testresult") return testResultScreen();
    if (mode === "data") return dataScreen();
    if (mode === "sources") return sourcesScreen();
    if (mode === "reports") return reportsScreen();
    if (mode === "more") return moreScreen();
    if (mode === "unitdone") return unitDoneScreen();
    if (mode === "sessionend") return sessionEndScreen();
    menuBtnEl.hidden = !((mode === "play" || mode === "test") && q);
    // 順番ドリルでは、旗はいつも出す（2026-12-21 開発者の希望）
    flagBtnEl.hidden = !((mode === "play" || mode === "test") && q && (q.answered || q.seq) && q.it);
    if (!q) return;
    // 上の「覚えた 〇/〇」「〇/〇問」は出さない（2026-12-14 開発者の希望。地図を広く）。テストの何問目かだけ残す
    // 2026-12-22（Codex のレビュー 3）：おまかせ・単元・復習では、答える問題の何問目かを小さく（紹介は数えないので出さない）
    const cntOn = mode === "play" && session && ["omakase", "unit", "review"].includes(session.type) && isFinite(session.len) && q && q.kind !== "present";
    stats.innerHTML = mode === "test" ? `<span class="tcount">テスト <b>${test.i + 1}</b> / ${test.items.length}</span>`
      : cntOn ? `<span class="tcount"><b>${Math.min(session.len, session.n + (q.answered ? 0 : 1))}</b> / ${session.len}</span>` : "";
    if (q.kind === "addr") { bar.appendChild(homeBtn()); return exUI(); }
    if (q.kind === "route") { bar.appendChild(homeBtn()); return rtUI(); }
    if (q.kind === "fac") { bar.appendChild(homeBtn()); return fxUI(); }
    const it = q.it, kl = KIND[it.kind].label;
    bar.appendChild(homeBtn());

    if (q.kind === "present") {
      // 「新しい〇〇」を上に、名前はその下に中央揃えで1行（長い名前は文字を小さくして収める。fitPrompt）
      top.innerHTML = `<span class="tag">新しい${kl}</span><div class="pname"><span class="big">${presentName(it)}</span>${refText(it) ? `<span class="ref">${esc(refText(it))}</span>` : ""}</div>`;
      sub.innerHTML = esc(whereNote(it));
      // 読みの行は出さない（情報を減らし、地図を広く見せる。2026-12-08 開発者の希望）
      bar.appendChild(answeredRow(finishPresent, knewBtn()));
      return;
    }
    if (q.kind === "choice") {
      if (!q.answered) {
        top.innerHTML = `${KIND[it.kind].this}の<span class="big">名前</span>は？`;
        sub.innerHTML = (it.kind === "x" ? esc(it.roadNames.join("・")) + "の上" : it.kind === "exit" ? esc(it.station) + "駅の出口" : it.kind === "facility" ? esc(it.use) : "") + yomiChip(it);
        const box = document.createElement("div"); box.className = "choices";
        q.opts.forEach((o, i) => box.appendChild(btn(`${numTag(i)}${esc(o.name)}`, "", () => answerChoice(o))));
        bar.appendChild(box);
        bar.appendChild(q.drill ? menuRow() : menuRow(knewBtn()));
      } else {
        top.innerHTML = ansTop(esc(it.name), refText(it) ? esc(refText(it)) : "");
        sub.innerHTML = q.drill ? "" : esc(whereNote(it)); // ドリルは路線などを出さない
        const box = document.createElement("div"); box.className = "choices";
        // 答え合わせのあと：選択肢を押すと、その地点へ地図がすっと動く（2026-12-08 開発者の希望）
        q.opts.forEach(o => box.appendChild(btn(esc(o.name), o === it ? "right" : o === q.picked ? "wrong" : "", () => focusItem(o))));
        bar.appendChild(box);
        if (q.drill) { bar.appendChild(row(btn("次へ", "primary next", nextQuestion))); bar.appendChild(menuRow()); return; }
        bar.appendChild(answeredRow(nextQuestion, knewBtn()));
      }
      return;
    }
    if (q.kind === "aspect") {
      const what = q.aspect === "line" ? "に乗り入れている路線は？" : q.aspect === "use" ? "の用途は？" : "で交わる通りは？";
      const nm = it.kind === "station" ? it.name + stLabel(it) : it.name;
      if (!q.answered) {
        top.innerHTML = q.aspect === "use" ? `この<span class="big">施設</span>${what}` : `<span class="big">${esc(nm)}</span>${what}`;
        sub.innerHTML = q.aspect === "use" ? "地図の印の建物は何？　当てはまるものを選んで「答える」" : q.aspect === "cross" ? "当てはまるものをすべて選んで「答える」（2つ以上）" : "当てはまるものをすべて選んで「答える」（1つとは限りません）";
        const box = document.createElement("div"); box.className = "choices multi";
        q.choices.forEach((c, i) => box.appendChild(btn(`${numTag(i)}${esc(c)}`, q.sel.includes(c) ? "on" : "", () => toggleAspect(c))));
        bar.appendChild(box);
        const go = btn("答える", "primary next", answerAspect); go.disabled = !q.sel.length;
        bar.appendChild(row(go));
        bar.appendChild(menuRow(knewBtn()));
      } else {
        // 2026-12-18：見出しは地点の名前（当てはまる路線を並べると長くて帯からはみ出した）。当てはまるものは下の行と、選択肢の緑で
        top.innerHTML = ansTop(esc(nm));
        sub.innerHTML = q.aspect === "use" ? esc(it.use) : esc(q.correct.join("・"));
        const box = document.createElement("div"); box.className = "choices";
        // 当てはまるもの：緑（選び忘れたものは点線の枠）。当てはまらないのに選んだもの：赤
        q.choices.forEach(c => { const r = q.correct.includes(c), on = q.sel.includes(c); const b = btn(esc(c), r ? "right" + (on ? "" : " missed") : on ? "wrong" : "", () => {}); b.disabled = true; box.appendChild(b); });
        bar.appendChild(box);
        bar.appendChild(answeredRow(nextQuestion, knewBtn()));
      }
      return;
    }
    if (q.kind === "input" && q.seq) {
      // 声で進めるときは、正解した時点（正解の音と同時）で数を上げる（2026-12-21 開発者の希望）
      const up = !q.answered || (seqVoiceMode() && q.ok && session.n < session.len) ? 1 : 0;
      const sq = q.seq, cnt = `${session.n + up} / ${session.len}`;
      if (!q.answered) {
        top.innerHTML = `この駅の<span class="big">名前</span>は？`;
        sub.innerHTML = `${esc(sq.line)}（${esc(sq.label)}）　${cnt}`;
        if (seqVoiceMode()) bar.appendChild(seqVoicePanel());
        else bar.appendChild(inputBox((text, o) => answerInput(text, o), null));
      } else if (seqVoiceMode()) {
        // 声で進める：答え合わせの画面は出さない（正解は印が次の駅へ進むだけ。パスは駅名を上に）
        top.innerHTML = q.ok ? `この駅の<span class="big">名前</span>は？` : `正解は<span class="big">${esc(it.name)}</span>`;
        sub.innerHTML = `${esc(sq.line)}（${esc(sq.label)}）　${cnt}`;
        bar.appendChild(seqVoicePanel());
      } else {
        const r = q.res;
        top.innerHTML = ansTop(esc(it.name), "", r.r === "close" ? `<span class="good">惜しい（正解扱い）</span>` : "");
        sub.innerHTML = `${q.text ? `あなたの答え：「${esc(q.text)}」${r.r === "close" ? "　1文字ちがい" : ""}<br>` : ""}${esc(sq.line)}（${esc(sq.label)}）　${cnt}`;
        const f = answeredRow(nextQuestion); f.firstChild.firstChild.textContent = session.n >= session.len ? "結果を見る" : "次へ"; bar.appendChild(f);
      }
      return;
    }
    if (q.kind === "input") {
      if (!q.answered) {
        top.innerHTML = `${KIND[it.kind].this}の<span class="big">名前</span>は？`;
        sub.innerHTML = (it.kind === "x" ? esc(it.roadNames.join("・")) + "の上　" : it.kind === "exit" ? esc(it.station) + "駅の出口　" : "") + yomiChip(it) + (q.hintUsed ? `<span class="hint-shown">${esc(hintText(it))}</span>` : "");
        if (q.claimedQ) sub.innerHTML += `<span class="hint-shown">「知ってる」の確かめ</span>`;
        if (q.test) { const tb = document.createElement("div"); tb.className = "timer"; tb.innerHTML = "<i></i>"; bar.appendChild(tb); }
        updateHint = () => { sub.innerHTML = (it.kind === "x" ? esc(it.roadNames.join("・")) + "の上　" : it.kind === "exit" ? esc(it.station) + "駅の出口　" : "") + yomiChip(it) + (q.hintUsed ? `<span class="hint-shown">${esc(hintText(it))}</span>` : ""); };
        // 2026-12-18：下は「入力欄＋答えを見る」の1段だけ。ヒントは入力欄の電球、「知ってる」は答えたあとの行に、
        //   力試しをやめるのは右上のメニューから
        const onHint = (q.hintable || q.test) ? () => { S.tipHint = 1; q.hintUsed = true; updateHint(); const f = document.querySelector("#bar input.answer"); if (f) f.focus({ preventScroll: true }); } : null;
        bar.appendChild(inputBox((text, o) => answerInput(text, o), onHint));
      } else {
        const r = q.res;
        // 2026-12-18：「正解」「ちがう」は出さない（帯の色と音で分かる）。意味の変わる「惜しい（正解扱い）」「時間切れ」だけ残す
        const head = r.r === "close" ? `<span class="good">惜しい（正解扱い）</span>` : r.timeout ? `<span class="miss">時間切れ</span>` : "";
        top.innerHTML = ansTop(esc(it.name), refText(it) ? esc(refText(it)) : "", head);
        let s = q.text ? `あなたの答え：「${esc(q.text)}」` : "";
        if (r.r === "close") s += "　1文字ちがい";
        if (r.byYomi) { const rs = readingsOf(it), used = rs[r.yomiIdx]; s += "　読みで正解"; if (used && !PLAIN_KIND.has(used.kind) && rs[0] && PLAIN_KIND.has(rs[0].kind)) s += `（正式な読みは「${esc(rs[0].kana)}」）`; }
        if (r.other) s += `<br>「${esc(r.other.name)}」は別の${esc(KIND[r.other.kind].label)}です（地図に赤で表示）`;
        if (r.ambiguous) s += `<br>「${esc(r.ambiguous.name)}」とも1文字ちがいのため、正解にしていません`;
        if (r.sameStem) s += `<br>「${esc(r.sameStem.name)}」もあるので、「${esc((it.name.match(/(出入口|入口|出口|IC|JCT)$/) || ["", icType(it)])[1])}」まで付けて答えてください`;
        if (q.hintUsed) s += "　（ヒントあり）";
        sub.innerHTML = s + (s ? "<br>" : "") + esc(whereNote(it));
        if (q.test) { const f = answeredRow(testNext); f.firstChild.firstChild.textContent = test.i + 1 >= test.items.length ? "結果を見る" : "次へ"; bar.appendChild(f); return; }
        bar.appendChild(answeredRow(nextQuestion, knewBtn()));
      }
      return;
    }
    if (q.kind === "place") {
      if (!q.answered) {
        top.innerHTML = `<span class="big">${it.kind === "exit" ? esc(it.station) + "駅 " : ""}${esc(it.name)}${esc(stLabel(it))}</span>${q.gateT ? `の<span class="big">${q.gateT}</span>` : ""}はどこ？`;
        sub.innerHTML = q.noWards ? `${it.kind === "station" ? "駅の位置に" : ""}ピンをドラッグするか、タップして置き直してください` : (it.kind === "x" ? `${esc(it.roadNames.join("・"))}の上の交差点をタップ` : it.kind === "exit" ? `${esc(it.station)}駅の出口の位置をタップ` : it.kind === "facility" ? `${esc(it.use)}の位置を、白地図をタップして置く` : it.kind === "ic" ? (q.gateT ? `${esc(icRoutes(it))}の${esc(icType(it))}。${q.gateT.startsWith("入口") ? "地上の道からランプに入る所" : "ランプから地上の道に出る所"}をタップして置く` : `${esc(icRoutes(it))}の${esc(icType(it))}。位置をタップして置く`) : `${it.stopLabel === "停留場" ? esc(it.name + stLabel(it)) : esc(stLabel(it))}の位置を、白地図をタップして置く`);
        bar.appendChild(btn("ここに置く", "primary", answerPlace, !pin));
        bar.appendChild(menuRow(knewBtn()));
      } else {
        const res = q.result, p = stOf(it).place, goal = C.place.sharp[it.kind] || 100;
        const g = gradeOf(it, res.d);
        // 2026-12-22（Codex のレビュー 6・開発者の了承）：主役は「今回、どちらに、どれだけ」と、前回・自己ベストからの縮み（ぴたりの喜び）。
        //   「くっきり」（ぼやけ：前のぼやけと今回のずれを半分ずつ。続けて近くに置けているか）は小さく添える。駅の路線の一覧は出さない（紹介・解説で読める）
        const nw = s => `<span class="nw">${s}</span>`;
        const nm = esc((it.kind === "exit" ? it.station + "駅 " : "") + it.name + stLabel(it));
        top.innerHTML = res.d < 20 ? `<span class="big good">ほぼ真上</span>` : `${nm}より${esc(res.dir)}に <span class="big ${g <= 1 ? "good" : "miss"}">${fmt(res.d)}</span>`;
        const better = res.prevBest != null && res.d < res.prevBest;
        const line1 = res.prevLast == null ? nw("初記録") : `${nw(`前回 ${fmt(res.prevLast)} → 今回 ${fmt(res.d)}`)}　${better ? nw("<b>自己ベスト更新！</b>") : nw(`自己ベスト ${fmt(p.best)}`)}`;
        const line2 = `<span class="sharp-note">${p.r <= goal ? nw("くっきり") : nw(`くっきりまで あと ${fmt(p.r - goal)}`)}</span>`;
        sub.innerHTML = `${line1}<br>${line2}${it.kind === "station" ? "" : "<br>" + esc(whereNote(it))}`;
        bar.appendChild(answeredRow(nextQuestion, knewBtn()));
      }
    }
  }

  // ---------- タイトル・メニュー ----------
  function sheet(html) {
    card.hidden = false;
    const s = document.createElement("div"); s.className = "sheet"; s.innerHTML = html;
    card.appendChild(s); return s;
  }
  // ---------- メニュー：下のナビ（学習／演習／記録／設定。2026-12-19 に ホーム／練習 から組み替え） ----------
  let nav = "home";
  const backTitle = () => { mode = "title"; session = null; updateUI(); };
  // 演習の選択（住所即答の段階・範囲など）と「やりこみを含める」。端末に残す（名前は前の練習タブのまま）
  const prac = () => (S.prac = S.prac || { field: "all", ft: null, fv: null });
  // 描き直しても、横スクロールの位置と縦の位置を保つ
  const keepScroll = {};
  function saveScroll() {
    if (!card.querySelector(".sheet.menu")) return;
    keepScroll.card = keepScroll.skip ? 0 : card.scrollTop; keepScroll.skip = false;
    for (const el of card.querySelectorAll("[data-keep]")) keepScroll[el.dataset.keep] = el.scrollLeft;
  }
  function restoreScroll() {
    card.scrollTop = keepScroll.card || 0;
    for (const el of card.querySelectorAll("[data-keep]")) el.scrollLeft = keepScroll[el.dataset.keep] || 0;
  }
  function titleScreen() {
    const s = sheet(`<div class="navpage"></div>`);
    s.classList.add("menu");
    const pg = s.querySelector(".navpage");
    if (nav === "ex") exPage(pg);
    else if (nav === "record") recordPage(pg);
    else if (nav === "settings") settingsPage(pg);
    else learnPage(pg);
    const nb = document.createElement("nav"); nb.className = "tabbar";
    // アイコンは線で描いた SVG（文字の記号だと iPhone で絵文字になり、⚙ などが浮いていた）
    const sv = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const ICON = {
      home: sv('<path d="M12 6.5C9.6 4.9 6.6 4.6 3.5 5.4v13.2c3.1-.8 6.1-.5 8.5 1.1 2.4-1.6 5.4-1.9 8.5-1.1V5.4c-3.1-.8-6.1-.5-8.5 1.1z"/><path d="M12 6.5v13.2"/>'),
      ex: sv('<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V10M9.8 3.5h4.4M12 3.5v3M17.6 7.4l1.3-1.3"/>'),
      record: sv('<path d="M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6L12 16.5l-5 2.7 1-5.6-4.1-3.9 5.6-.7z"/>'),
      settings: sv('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.3"/>'),
    };
    for (const [k, label] of [["home", "学習"], ["ex", "演習"], ["record", "記録"], ["settings", "設定"]])
      nb.appendChild(btn(`<i>${ICON[k]}</i><span>${label}</span>`, "navbtn" + (nav === k ? " on" : ""), () => {
        if (nav !== k) { nav = k; keepScroll.skip = true; updateUI(); }
        else if (k === "home" && learn().page) goPage(null); // 学習を開いているときにもう一度押すと、区・路線のページから戻る
      }));
    appEl.appendChild(nb); // #card の外に置く（#card はスクロールするので、その中だと一緒に動く）
    requestAnimationFrame(restoreScroll);
  }
  // 単元のボタン（覚えた数つき）
  function unitBtn(u, opt = {}) {
    const st = unitStat(u), ns = opt.home && notStarted(u);
    return btn(`<span>${esc(opt.full ? u.full : u.title)}${u.sub ? `<em class="usub">${esc(u.sub)}</em>` : ""}${ns ? `<em class="notyet">まだ始めていません</em>` : ""}</span><small>覚えた ${st.mem} / ${st.n}${st.done ? "　✓" : ""}</small>`, "unit" + (st.done ? " done" : ""), () => startSession("unit", u));
  }
  const drillBest = u => ((S.drill || {})[u.fv] || {}).best;
  const fmtSec = ms => (ms / 1000).toFixed(1) + "秒";
  function drillBtn(u) {
    const b = drillBest(u);
    return btn(`<span>駅名ドリル<em class="drill-sub">駅名の4択 ${C.drill.len}問</em></span><small>${b ? `自己ベスト ${b.ok}/${b.n}・平均 ${fmtSec(b.avg)}` : "まだ記録なし"}</small>`, "unit drill", () => { startSession("drill", u); drillTip(); });
  }
  // 学習タブ（2026-12-19 に組み替え：ホームと練習をまとめて「学習」）。おまかせ → 分野の切り替え（2行×3）→ 分野の中身。
  //   区：進み具合の輪（押すと区のページ：その区の分野ごとの単元）。交差点：道路で。駅：路線で（押すと路線のページ）。
  //   通り名：長い順に10本までずつ。施設：区ごと。高速道路：路線ごと。分野の一覧の先頭に「〇〇をおまかせ」
  //   直近の単元はなくした。かわりに、選んでいた分野と開いていたページを端末に残す（S.learn）
  const LEARN_FIELDS = [["ward", "区"], ["x", "交差点"], ["station", "駅"], ["road", "通り名"], ["facility", "施設"], ["ic", "高速道路"]];
  const learn = () => (S.learn = S.learn || { field: "ward", page: null });
  const unitsSorted = us => [...us.filter(u => !unitDone(u)), ...us.filter(unitDone)];
  function unitList(us, opt = {}) {
    const ul = document.createElement("div"); ul.className = "units";
    for (const u of unitsSorted(us)) ul.appendChild(unitBtn(u, opt));
    return ul;
  }
  function fieldOmakaseBtn(f) {
    const F = FIELD_BY[f], due = fieldDue(f);
    return btn(`<span>${esc(F.label)}をおまかせ<em class="drill-sub">${esc(F.label)}だけから。復習の日が来た地点を先に出します</em></span><small>${due ? `復習 ${due}件` : `${UC.omakaseLen}問`}</small>`, "unit fomakase", () => startSession("omakase", null, f));
  }
  const goPage = page => { const L = learn(); L.page = page; keepScroll.skip = true; save(); updateUI(); };
  function learnPage(pg) {
    const L = learn();
    if (L.page && L.page.type === "ward" && AREA_NAMES.includes(L.page.w)) return wardPage(pg, L.page.w);
    if (L.page && L.page.type === "line" && LINE_ST[L.page.l]) return linePage(pg, L.page.l);
    L.page = null;
    if (!LEARN_FIELDS.some(([k]) => k === L.field)) L.field = "ward";
    const mem = counts().mem, sk = streak(), R = reviewPool();
    pg.innerHTML = `
      <h1>東京人への道</h1>
      <div class="profile"><span>覚えた <b>${mem}</b> 地点</span>${sk ? `<span>連続 <b>${sk}</b> 日</span>` : ""}</div>
      <div class="actions a-main"></div>
      <p class="small center">${R.n ? "全分野から、復習の日が来た地点を先に出します。" : "迷ったら、おまかせから（全分野から出します）。"}</p>
      <div class="lfields"></div>
      <div class="lbody"></div>
      ${S.migrated ? `<p class="small">前の版の記録を ${S.migrated} 件引き継ぎました。</p>` : ""}`;
    pg.querySelector(".a-main").appendChild(btn(`おまかせ<small>全分野　${R.n ? `復習 ${R.n}件` : `${UC.omakaseLen}問`}</small>`, "primary omakase", () => startSession("omakase")));
    const fb = pg.querySelector(".lfields"), body = pg.querySelector(".lbody");
    for (const [k, label] of LEARN_FIELDS) fb.appendChild(btn(esc(label), "chip-btn" + (L.field === k ? " on" : ""), () => { if (L.field !== k) { L.field = k; save(); updateUI(); } }));
    const f = L.field;
    if (f === "ward") {
      body.innerHTML = `<h3>区の進み具合<small class="h-note">押すと、その区の分野ごとの単元。濃い緑＝覚えた、淡い緑＝覚えかけ</small></h3><div class="rings grid"></div>`;
      // 区の進捗リング：全区・市を決まった並びで（並びが変わらないので、埋まっていくのが見える）。準備中の区は灰色
      const rg = body.querySelector(".rings");
      for (const w of AREA_NAMES) {
        const its = wardItems(w), prep = !its.length, m = its.filter(isMemorized).length;
        const fr = its.length ? m / its.length : 0, R0 = 26, Lc = 2 * Math.PI * R0, done = !prep && m === its.length;
        const d = document.createElement("button"); d.type = "button"; d.className = "ring" + (done ? " done" : "") + (prep ? " prep" : "");
        // 2026-12-19（スマホの試遊：15問ほど答えても 0% のままだった）：見た地点（覚えかけ）を淡い色で重ねる。数字は今までどおり「覚えた」
        const sn = its.filter(isSeen).length, fs = its.length ? sn / its.length : 0;
        const zero = !prep && !m && !sn;
        if (zero) d.classList.add("zero");
        d.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="${R0}" class="rbg"/>${prep || !sn ? "" : `<circle cx="32" cy="32" r="${R0}" class="rseen" stroke-dasharray="${(Lc * fs).toFixed(1)} ${Lc.toFixed(1)}" transform="rotate(-90 32 32)"/>`}${prep || !m ? "" : `<circle cx="32" cy="32" r="${R0}" class="rfg" stroke-dasharray="${(Lc * fr).toFixed(1)} ${Lc.toFixed(1)}" transform="rotate(-90 32 32)"/>`}<text x="32" y="36" text-anchor="middle">${prep ? "－" : done ? "制覇" : zero ? "" : Math.floor(fr * 100) + "%"}</text></svg><span>${esc(w)}</span><small>${prep ? "準備中" : zero ? `${its.length} 地点` : `${m}/${its.length}`}</small>`;
        d.addEventListener("click", () => { if (prep) { toast(`${esc(w)}は準備中です`, "", 0); return; } goPage({ type: "ward", w }); });
        rg.appendChild(d);
      }
      return;
    }
    const om = document.createElement("div"); om.className = "units"; om.appendChild(fieldOmakaseBtn(f)); body.appendChild(om);
    if (f === "x") {
      // 道路のチップ（進み具合つき。覚え終わった道路は末尾に淡く）→ その道路の区間の単元
      const rows = XROADS.map(r => { const items = filterItems("road", r.id).filter(FIELD_BY.x.has).filter(usable), mem = items.filter(isMemorized).length; return { r, n: items.length, mem, done: items.length > 0 && mem === items.length }; }).filter(o => o.n);
      rows.sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0));
      if (!rows.some(o => o.r.id === L.xr)) L.xr = rows.length ? rows[0].r.id : null;
      const vr = document.createElement("div"); vr.className = "valrow hscroll lroads"; vr.dataset.keep = "vals:lx";
      for (const o of rows) vr.appendChild(btn(`${esc(o.r.name)}<small>${o.mem}/${o.n}</small>`, "chip-btn val" + (L.xr === o.r.id ? " on" : "") + (o.done ? " done" : ""), () => { L.xr = o.r.id; save(); updateUI(); }));
      body.appendChild(vr);
      if (L.xr) body.appendChild(unitList(unitsFor("x", "road", L.xr)));
    } else if (f === "station") {
      // 路線の一覧：路線1本＝1行（押すと路線のページ。右は駅名ドリル）。並びは LINE_ORDER（JR → 東京メトロ → 都営 → 私鉄 → 新交通など）
      const ul = document.createElement("div"); ul.className = "units lines";
      for (const l of LINE_ORDER) {
        const us = unitsFor("station", "line", l), u = us.find(v => v.id.endsWith("|all")), d = us.find(v => v.drill);
        if (!u) continue;
        const st = unitStat(u), r = document.createElement("div"); r.className = "linerow";
        r.appendChild(btn(`<span>${esc(l)}</span><small>覚えた ${st.mem} / ${st.n}${st.done ? "　✓" : ""}<i class="go">›</i></small>`, "unit" + (st.done ? " done" : ""), () => goPage({ type: "line", l })));
        ul.appendChild(r);
      }
      body.appendChild(ul);
    } else {
      // 通り名（長い順に10本までずつ）・施設（区ごと）・高速道路（路線ごと）
      if (f === "facility") body.insertAdjacentHTML("beforeend", `<div class="flegend-box"><small>地図の三角の色</small>${facLegend()}</div>`);
      body.appendChild(unitList(mainUnits(unitsFor(f, "all", "all"))));
    }
  }
  function pageHead(pg, title, sub) {
    pg.innerHTML = `<div class="lback"></div><h2 class="lp-h">${esc(title)}</h2>${sub ? `<div class="profile">${sub}</div>` : ""}<div class="lbody"></div>`;
    pg.querySelector(".lback").appendChild(btn("‹ 戻る", "ghost tiny", () => goPage(null)));
    return pg.querySelector(".lbody");
  }
  function fieldSection(body, label, us, head) {
    if (!us.length && !head) return;
    const rest = us.filter(u => !unitDone(u));
    const sec = document.createElement("div"); sec.className = "fsec";
    sec.innerHTML = `<div class="fsec-h"><h4>${esc(label)}</h4>${us.length ? `<small>覚え終わった単元 ${us.length - rest.length} / ${us.length}</small>` : ""}</div>`;
    const ul = unitList(us);
    if (head) for (const h of head.reverse()) ul.prepend(h);
    sec.appendChild(ul);
    body.appendChild(sec);
  }
  // 区のページ：その区の「おまかせ」（区のすべての地点）と、分野ごとの単元（交差点・駅・通り名・施設。高速道路は区の制覇に数えないので出さない）
  function wardPage(pg, w) {
    const its = wardItems(w), m = its.filter(isMemorized).length;
    const body = pageHead(pg, w, `<span>覚えた <b>${m}</b> / ${its.length}</span>`);
    const all = mainUnits(unitsFor("all", "ward", w))[0];
    if (all) { const ul = document.createElement("div"); ul.className = "units"; ul.appendChild(btn(`<span>${esc(w)}をおまかせ<em class="drill-sub">この区のすべての分野から</em></span><small>${UC.sessionLen}問</small>`, "unit fomakase", () => startSession("unit", all))); body.appendChild(ul); }
    for (const f of ["x", "station", "road", "facility"]) {
      const us = unitsFor(f, "ward", w), drill = us.find(u => u.drill);
      const main = mainUnits(us), deep = deepOn() ? us.filter(u => u.deep) : [];
      fieldSection(body, FIELD_BY[f].label, main, drill ? [drillBtn(drill)] : null);
      if (deep.length) fieldSection(body, "やりこみ", deep);
    }
  }
  // 路線のページ：「駅をまとめて」（路線の駅すべて）・駅名ドリル・出口のある駅ごとの単元（駅と出口）
  function linePage(pg, l) {
    const us = unitsFor("station", "line", l), all = us.find(u => u.id.endsWith("|all")), drill = us.find(u => u.drill);
    const st = all ? unitStat(all) : { mem: 0, n: 0 };
    const body = pageHead(pg, l, `<span>駅 ${st.n}　覚えた <b>${st.mem}</b></span>`);
    const ul = document.createElement("div"); ul.className = "units";
    if (all) ul.appendChild(btn(`<span>駅をまとめて<em class="drill-sub">場所と名前を覚える・${esc(l)}の駅 ${st.n}</em></span><small>覚えた ${st.mem} / ${st.n}${st.done ? "　✓" : ""}</small>`, "unit" + (st.done ? " done" : ""), () => startSession("unit", all)));
    body.appendChild(ul);
    // 2026-12-20：ドリルは路線のページだけに、大きく（一覧の行の右の小さい枠はやめた。開発者の判断）
    if (drill) {
      const bx = document.createElement("div"); bx.className = "ex-box dr-box";
      bx.innerHTML = `<h3>駅名ドリル</h3><p class="small">地図の印の駅の名前を、4択で。${C.drill.len}問。</p>`;
      const us2 = document.createElement("div"); us2.className = "units"; us2.appendChild(drillBtn(drill)); bx.appendChild(us2); body.appendChild(bx);
    }
    const sqs = seqList(l);
    if (sqs.length) {
      const bx = document.createElement("div"); bx.className = "ex-box dr-box";
      bx.innerHTML = `<h3>順番ドリル</h3><p class="small">始めの駅から終点まで、順に駅の名前を答える（声でも答えられる）。</p>`;
      const us2 = document.createElement("div"); us2.className = "units";
      for (const o of sqs) { const b = seqBest(l, o); us2.appendChild(btn(`<span>${esc(o.label)}<em class="drill-sub">${o.ids.length - 1}問</em></span><small>${b ? `自己ベスト ${b.ok}/${b.n}・平均 ${fmtSec(b.avg)}` : "まだ記録なし"}</small>`, "unit drill", () => startSeq(l, o))); }
      bx.appendChild(us2); body.appendChild(bx);
    }
    const stU = us.filter(u => u !== all && !u.drill && !u.deep), deep = deepOn() ? us.filter(u => u.deep) : [];
    fieldSection(body, "駅と出口", stU);
    if (deep.length) fieldSection(body, "やりこみ", deep);
  }
  // 演習タブ（2026-12-19：練習タブの「演習」から独立）：テスト・住所即答・経路選択・住所から施設
  function exPage(pg) {
    pg.innerHTML = `<h2>演習</h2><div class="ts"></div><div class="pbody"></div>`;
    exPracticeBody(prac(), pg.querySelector(".pbody"));
    const ts = pg.querySelector(".ts");
    ts.innerHTML = `<div class="ex-box ts-box"><h3>テスト</h3><p class="small">これまでに見た地点から、名前を入力して答えます。制限時間あり。範囲（ランダム・道路・区）と問題数を選んで始めます。外した地点は復習に回します。</p></div>`;
    const tl = document.createElement("div"); tl.className = "units";
    const last = S.tests.length ? S.tests[S.tests.length - 1] : null;
    tl.appendChild(btn(`<span>始める<em class="drill-sub">範囲と問題数を選ぶ</em></span><small>${last ? `前回 ${last.exact + last.norm + last.close} / ${last.n}` : "まだ記録なし"}</small>`, "unit drill", () => { mode = "testsetup"; updateUI(); }));
    ts.firstChild.appendChild(tl);
  }
  const w2short = w => w;
  // 演習タブの中身：住所即答の段階（町名・丁目・番）と範囲（全域・区・市）を選んで始める。経路選択・住所から施設
  function exPracticeBody(P, body) {
    P.exLv = P.exLv || 1; P.exArea = P.exArea || "all";
    body.innerHTML = `<div class="ex-box"><h3>住所即答</h3><p class="small">住所が出たら、その場所を地図に置く。1問 ${C.ex.sec}秒・${C.ex.len}問。配車の住所を聞いて、すぐ場所が浮かぶように。<br>「覚えた」「見た」には数えません。</p></div>`;
    const box = body.querySelector(".ex-box");
    const lr = document.createElement("div"); lr.className = "ftrow";
    for (const L of EX_LV) lr.appendChild(btn(`${esc(L.label)}<small>例：${esc(L.ex)}</small>`, "chip-btn small-chip ex-lv" + (P.exLv === L.id ? " on" : ""), () => { P.exLv = L.id; save(); updateUI(); }));
    box.appendChild(lr);
    if (P.exLv === 3) box.insertAdjacentHTML("beforeend", `<p class="small fnote">番は住居表示を実施している所だけ。号はまだありません（出典を確かめています）。</p>`);
    // 範囲（2026-12-19 スマホの試遊：区のボタンが3か所に並んで縦に長かった）：演習の上に1か所だけ。住所即答・経路選択・住所から施設で共通
    const cities = ["all", ...AREA_NAMES];
    P.rtArea = P.fxArea = P.exArea;
    const ar = document.createElement("div"); ar.className = "ex-area";
    ar.innerHTML = `<h3>範囲<small class="h-note">下の3つの演習（住所即答・経路選択・住所から施設）で使う範囲</small></h3>`;
    const vr = document.createElement("div"); vr.className = "valrow hscroll"; vr.dataset.keep = "vals:ex";
    for (const a of cities) vr.appendChild(btn(esc(exAreaLabel(a)), "chip-btn" + (P.exArea === a ? " on" : ""), () => { P.exArea = P.rtArea = P.fxArea = a; save(); updateUI(); }));
    ar.appendChild(vr);
    body.insertBefore(ar, box);
    const b = ((S.ex || {})[exKey(P.exLv, P.exArea)] || {}).best;
    const go = btn(`<span>始める<em class="drill-sub">${esc(EX_LV[P.exLv - 1].label)}・${esc(exAreaLabel(P.exArea))}・${C.ex.len}問</em></span><small>${b ? `自己ベスト ${b.ok}/${b.n}${b.ok < b.n ? `・ずれ平均 ${fmt(b.md)}` : ""}・平均 ${fmtSec(b.avg)}` : "まだ記録なし"}</small>`, "unit drill", () => startEx(P.exLv, P.exArea));
    const ul = document.createElement("div"); ul.className = "units"; ul.appendChild(go); box.appendChild(ul);
    loadAddr(); // 先に読み込んでおく
    // 経路選択
    if (P.rtHint == null) P.rtHint = true;
    body.insertAdjacentHTML("beforeend", `<div class="ex-box rt-box"><h3>経路選択</h3><p class="small">目的地に向かって走る車が、交差点の手前で止まる。いちばん近道になる方へ。1問＝交差点 ${C.route.steps}つ・${C.route.len}問。外したら遠回りした距離を足していきます。<br>道は国道・都道クラスだけ。一方通行と、地図データにある右折禁止などを守った最短で判定します。</p></div>`);
    const rb = body.querySelector(".rt-box");
    const hr = document.createElement("div"); hr.className = "ftrow";
    hr.appendChild(btn(`目的地の印と方角：${P.rtHint ? "出す" : "出さない"}`, "ghost tiny deep-toggle" + (P.rtHint ? " on" : ""), () => { P.rtHint = !P.rtHint; save(); updateUI(); }));
    rb.appendChild(hr);
    const b3 = ((S.rt || {})[P.rtArea] || {}).best;
    const go2 = btn(`<span>始める<em class="drill-sub">${esc(exAreaLabel(P.rtArea))}・${C.route.len}問</em></span><small>${b3 ? `自己ベスト ${b3.ok}/${b3.n}・${b3.extra ? "+" + fmt(b3.extra) : "遠回りなし"}` : "まだ記録なし"}</small>`, "unit drill", () => startRoute(P.rtArea, P.rtHint));
    const ul2 = document.createElement("div"); ul2.className = "units"; ul2.appendChild(go2); rb.appendChild(ul2);
    loadRoute();
    // 住所から施設（やりこみ）
    body.insertAdjacentHTML("beforeend", `<div class="ex-box fx-box"><h3>住所から施設 <small class="deep-tag">やりこみ</small></h3><p class="small">住所を見て、そこにある施設を4択で。ホテル・病院・学校・役所・大使館・寺社・観光地・公園・名前のあるビルなど（店・飲食店は除く）。${C.ex.len}問。<br>住所は分かる所まで（番地のデータがない施設は丁目まで）。</p></div>`);
    const fb2 = body.querySelector(".fx-box");
    const b5 = ((S.fx || {})[P.fxArea] || {}).best;
    const go3 = btn(`<span>始める<em class="drill-sub">${esc(exAreaLabel(P.fxArea))}・${C.ex.len}問</em></span><small>${b5 ? `自己ベスト ${b5.ok}/${b5.n}・平均 ${fmtSec(b5.avg)}` : "まだ記録なし"}</small>`, "unit drill", () => startFx(P.fxArea));
    const ul3 = document.createElement("div"); ul3.className = "units"; ul3.appendChild(go3); fb2.appendChild(ul3);
  }
  // 記録：覚えた地点の数・区の制覇の進み具合・称号・テストの結果
  // 記録ページ（2026-12-14 組み替え）：上の切り替えで「進捗」と「成績」に分ける。見出しと数は左揃え
  let recTab = "prog";
  function recordPage(pg) {
    pg.classList.add("recpage");
    pg.innerHTML = `<div class="fieldbar recseg" data-keep="recseg"></div><div class="recbody"></div>`;
    const sg = pg.querySelector(".recseg");
    for (const [k, l] of [["prog", "進捗"], ["score", "成績"]]) sg.appendChild(btn(l, "chip-btn" + (recTab === k ? " on" : ""), () => { recTab = k; keepScroll.skip = true; updateUI(); }));
    const body = pg.querySelector(".recbody");
    if (recTab === "score") recScore(body); else recProgress(body);
  }
  // 「?」：押すと説明が開く（毎回読むものではないので畳む）
  // 2026-12-20（開発者の希望）：押すと吹き出し（ポップアップ）で出す。前は押すとその場に文が開き、下の中身が押し下げられた
  const helpTip = text => `<button type="button" class="qhelp" aria-label="説明" data-help="${esc(text)}">?</button>`;
  function closeHelp() { const el = document.getElementById("helppop"); if (el) el.remove(); }
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("button.qhelp");
    const open = document.getElementById("helppop");
    if (open && open.contains(e.target)) return;
    const same = open && b && open.dataset.for === b.dataset.help;
    closeHelp();
    if (!b || same) return;
    e.stopPropagation();
    const pop = document.createElement("div"); pop.id = "helppop"; pop.dataset.for = b.dataset.help; pop.setAttribute("role", "tooltip");
    pop.textContent = b.dataset.help;
    document.body.appendChild(pop);
    const r = b.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight, pw = pop.offsetWidth, ph = pop.offsetHeight;
    const left = Math.max(10, Math.min(W - pw - 10, r.left + r.width / 2 - pw / 2));
    const below = r.bottom + 10 + ph < H - 10;
    pop.style.left = left + "px"; pop.style.top = (below ? r.bottom + 10 : r.top - 10 - ph) + "px";
    pop.style.setProperty("--ax", (r.left + r.width / 2 - left) + "px"); pop.classList.add(below ? "below" : "above");
  }, true);
  window.addEventListener("scroll", closeHelp, true);
  const ymd = t => { const d = new Date(t); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
  function recProgress(body) {
    const c = counts(), sk = streak();
    const B = c.by, parts = [["駅", B.station], ["交差点", B.x], ["通り", B.road], ["施設", B.facility], ["出口", B.exit], ["IC・JCT", B.ic]];
    body.innerHTML = `
      ${recToday()}
      <div class="recbig"><b>${c.mem}</b><span class="den">／${c.all} 地点を覚えた</span></div>
      <p class="recline">${sk ? `連続 ${sk} 日　` : ""}見た ${c.seen} 地点${c.deep.mem ? `　やりこみ（番号出口など）${c.deep.mem} 地点` : ""}</p>
      ${recDays()}
      <details class="recbreak" open><summary>分野ごとの内訳</summary>
        <ul class="testlog">${parts.map(([l, b]) => `<li><span>${l}</span><span></span><b>${b.mem} / ${b.all}</b></li>`).join("")}</ul></details>
      <div class="rech"><h3>称号</h3>${helpTip("称号は、取った時点でその範囲の全地点を覚えていた印です。あとで復習に戻った地点があっても、称号は消えません。区の今の進み具合は、ホームの「区の進み具合」で見られます。")}</div>
      <div class="titles"></div>`;
    // 称号：取ったものだけ横に並べ、取った日を小さく添える（今の値は出さない）。まだのものは畳む
    const td = body.querySelector(".titles");
    const got = TITLE_DEFS.filter(t => S.titles[t.id]).sort((a, b) => S.titles[b.id] - S.titles[a.id]), yet = TITLE_DEFS.filter(t => !S.titles[t.id]);
    if (got.length) td.insertAdjacentHTML("beforeend", `<div class="title-list hscroll" data-keep="titles">${got.map(t => `<div class="title-chip" title="${esc(t.desc)}"><b>${esc(t.name)}</b><small>${ymd(S.titles[t.id])} 取得</small></div>`).join("")}</div>`);
    else td.insertAdjacentHTML("beforeend", `<p class="small">まだありません。区の全地点を覚えると「〇〇区制覇」がつきます。</p>`);
    const li = t => { const [a, n] = t.cur(); return `<li><b>${esc(t.name)}</b>　${esc(t.desc)}<span class="cur">現在 ${a}/${n}</span>${titlePrep(t) ? "（準備中の区を含む）" : ""}</li>`; };
    const anyPrep = yet.some(titlePrep);
    td.insertAdjacentHTML("beforeend", `<details class="yet"><summary>まだの称号（${yet.length}）</summary>${anyPrep ? `<p class="prep-note">「準備中の区を含む」称号は、その区の地点がそろってから取れます。</p>` : ""}<ul>${yet.map(li).join("")}</ul></details>`);
  }
  // 今日やったこと：あるものだけを先に（2026-12-22 Codex のレビュー 8。ドリルだけ遊んだ日に「0」ばかりが目立っていた）
  function recToday() {
    const n = S.days[today()] || 0, L = S.dayLog && S.dayLog.d === today() ? S.dayLog : {};
    if (!n) return "";
    const parts = [`<b>${n}</b> 問`];
    if (L.place) parts.push(`置いた <b>${L.place}</b> 地点`);
    if (L.mem) parts.push(`覚えた <b>${L.mem}</b> 地点`);
    if (L.seq) parts.push(`順番ドリル <b>${L.seq}</b> 駅`);
    return `<p class="rectoday">今日は ${parts.map(x => `<span class="nw">${x}</span>`).join("・")}</p>`;
  }
  // この2週間：答えた数を棒で（2026-12-19 m120。記録の画面が半分空いていた）
  function recDays() {
    const d = new Date(), cols = [];
    d.setDate(d.getDate() - 13);
    for (let i = 0; i < 14; i++) { const k = d.toLocaleDateString("sv"); cols.push([k, S.days[k] || 0, d.getDay()]); d.setDate(d.getDate() + 1); }
    const mx = Math.max(10, ...cols.map(c => c[1])), tot = cols.reduce((a, c) => a + c[1], 0);
    return `<div class="rech"><h3>この2週間</h3><small class="rech-n">${tot} 問</small></div><div class="days14">${cols.map(([k, n, w], i) =>
      `<div class="dcol${i === 13 ? " today" : ""}" title="${k}　${n}問"><i style="height:${n ? Math.max(8, Math.round(n / mx * 100)) : 0}%"></i><span>${i === 13 ? "今日" : w === 1 ? k.slice(5).replace("-", "/").replace(/^0/, "") : ""}</span></div>`).join("")}</div>`;
  }
  // 置く問題の手ごたえ：置いた地点の数・自己ベストの中央値・ぴったり（その種類の「ぴったり」の目安以内）の数
  function recPlace() {
    const ps = Object.entries(S.it).map(([id, st]) => ({ it: IBY[id], p: st && st.place })).filter(o => o.it && o.p && o.p.n > 0 && o.p.best != null);
    if (!ps.length) return `<div class="rech"><h3>置く精度</h3></div><p class="small">まだ置いた地点がありません。「〇〇はどこ？」で地図に印を置くと、ここに自己ベストが出ます。</p>`;
    const bs = ps.map(o => o.p.best).sort((a, b) => a - b), h = bs.length >> 1, med = bs.length % 2 ? bs[h] : (bs[h - 1] + bs[h]) / 2;
    const sharp = ps.filter(o => gradeOf(o.it, o.p.best) === 0).length;
    const top = ps.slice().sort((a, b) => a.p.best - b.p.best).slice(0, 5);
    return `<div class="rech"><h3>置く精度</h3>${helpTip("置いた地点ごとの自己ベスト（いちばん近く置けたときのずれ）から。「ぴったり」は、駅 300m・交差点 60m・出口 150m・施設 100m・IC 200m 以内です。")}</div>
      <div class="sumgrid three"><div><b>${ps.length}</b><span>置いた地点</span></div><div><b>${fmt(med)}</b><span>自己ベストの<br>中央値</span></div><div><b>${sharp}</b><span>ぴったり<br>置けた地点</span></div></div>
      <details class="recbreak"><summary>近く置けた地点</summary><ul class="testlog">${top.map(o => `<li><span>${esc(KIND[o.it.kind].label)}</span><span>${esc(o.it.name)}</span><b>${fmt(o.p.best)}</b></li>`).join("")}</ul></details>`;
  }
  function recScore(body) {
    const sec = [], none = [];
    const add = (title, rows, row) => { if (rows.length) sec.push(`<h3>${title}</h3><ul class="testlog">${rows.map(row).join("")}</ul>`); else none.push(title); };
    const drOrder = k => AREA_NAMES.includes(k) ? AREA_NAMES.indexOf(k) : 1000 + LINE_ORDER.indexOf(k);
    add("駅名ドリル", Object.entries(S.drill || {}).filter(([, r]) => r.best).sort((a, b) => drOrder(a[0]) - drOrder(b[0])),
      ([w, r]) => `<li><span>${esc(r.best.at || "")}</span><span>${esc(w)}</span><b>${r.best.ok}/${r.best.n}　${fmtSec(r.best.avg)}</b></li>`);
    add("順番ドリル", Object.entries(S.seq || {}).filter(([, r]) => r.best).sort((a, b) => drOrder(a[0].split("|")[0]) - drOrder(b[0].split("|")[0])),
      ([k, r]) => { const i = k.indexOf("|"); return `<li><span>${esc(r.best.at || "")}</span><span>${esc(k.slice(0, i))}・${esc(k.slice(i + 1))}</span><b>${r.best.ok}/${r.best.n}　${fmtSec(r.best.avg)}</b></li>`; });
    add("住所即答", Object.entries(S.ex || {}).filter(([, r]) => r.best).sort((a, b) => a[0] < b[0] ? -1 : 1),
      ([k, r]) => { const [lv, area] = k.split("|"); return `<li><span>${esc(r.best.at || "")}</span><span>${esc(EX_LV[lv - 1].label)}・${esc(exAreaLabel(area))}</span><b>${r.best.ok}/${r.best.n}${r.best.ok < r.best.n ? `　ずれ ${fmt(r.best.md)}` : ""}　${fmtSec(r.best.avg)}</b></li>`; });
    add("住所から施設", Object.entries(S.fx || {}).filter(([, r]) => r.best),
      ([a, r]) => `<li><span>${esc(r.best.at || "")}</span><span>${esc(exAreaLabel(a))}</span><b>${r.best.ok}/${r.best.n}　${fmtSec(r.best.avg)}</b></li>`);
    add("経路選択", Object.entries(S.rt || {}).filter(([, r]) => r.best),
      ([a, r]) => `<li><span>${esc(r.best.at || "")}</span><span>${esc(exAreaLabel(a))}</span><b>${r.best.ok}/${r.best.n}　${r.best.extra ? "+" + fmt(r.best.extra) : "遠回りなし"}</b></li>`);
    add("テスト", (S.tests || []).slice(-10).reverse(), t => {
      const ok = (t.exact || 0) + (t.norm || 0) + (t.close || 0), r = t.range || {};
      const rl = r.type === "road" ? `道路：${(RBY[r.road] || {}).name || r.road}` : r.type === "ward" ? `区：${r.ward}` : "ランダム";
      return `<li><span>${esc(String(t.at || "").slice(0, 10))}</span><span>${esc(rl)}</span><b>${ok} / ${t.n}</b></li>`;
    });
    body.innerHTML = recPlace() + `<div class="rech"><h3>演習・テストの自己ベスト</h3></div><p class="recline">テストは最近の10回</p>${sec.join("")}` +
      (none.length ? `<p class="small recnone">まだ記録がないもの：${none.join("・")}。駅名ドリル・順番ドリルは「学習」→「駅」→ 路線名から、演習とテストは「演習」から遊べます。</p>` : "");
  }
  // 設定
  function settingsPage(pg) {
    pg.innerHTML = `<h2>設定</h2>
      <div class="actions"></div>
      <details class="old"><summary>前の版（しばらく残します）</summary>
        <a href="../p0.html">駅（39駅）</a>　<a href="../p1/index.html">道路</a>　<a href="../p3/index.html">交差点</a></details>`;
    const act = pg.querySelector(".actions");
    // 2026-12-19（m120）：オン・オフは右のつまみで見せる（前は「…：オン」の文字だけで、押せる切り替えに見えなかった）
    const tgl = (label, note, on, fn) => { const b = btn(`<span class="tg-l">${label}${note ? `<small>${note}</small>` : ""}</span><span class="tg-sw" aria-hidden="true"></span>`, "toggle" + (on ? " on" : ""), fn); b.setAttribute("role", "switch"); b.setAttribute("aria-checked", on ? "true" : "false"); return b; };
    act.appendChild(tgl("最初から入力で出題", "地理に詳しい人向け", !!S.settings.startAt4, () => { S.settings.startAt4 = !S.settings.startAt4; save(); updateUI(); }));
    act.appendChild(tgl("やりこみを含める", "駅の番号出口など", deepOn(), () => { prac().deep = !deepOn(); unitCache.clear(); save(); updateUI(); }));
    act.appendChild(tgl("効果音", "正解・不正解", !S.settings.seOff, () => { S.settings.seOff = !S.settings.seOff; save(); updateUI(); if (!S.settings.seOff) playSE("ok"); }));
    if (SpeechRec) act.appendChild(tgl("声で答える", "名前の入力にマイクのボタン。順番ドリルでは続けて話せます（電波が要ります）", !S.settings.voiceOff, () => { S.settings.voiceOff = !S.settings.voiceOff; save(); updateUI(); }));
    act.appendChild(btn("記録の書き出し・読み込み", "ghost wide", () => { mode = "data"; updateUI(); }));
    if ((S.reports || []).length) act.appendChild(btn(`送った報告（${S.reports.length}件）`, "ghost wide", () => { mode = "reports"; updateUI(); }));
    // 版（index.html の ?v=。スマホに最新が届いているかの確かめ用）
    const vm = (document.querySelector('script[src*="game.js?v="]') || {}).src || "";
    const mapSt = !ml ? "この端末では今までの地図で表示しています" : mapStore.st === "ok" ? "地図のデータ：端末に保存済み（電波がなくても見られます）" : mapStore.st === "saving" ? "地図のデータ：端末に保存しています（約53MB）…" : mapStore.st === "fail" ? "地図のデータ：保存できませんでした（次に開いたときにもう一度）" : "";
    act.insertAdjacentHTML("afterend", `<p class="small center">版 ${esc((vm.match(/v=([^&]+)/) || [])[1] || "?")}${PHONE_TEST ? "（スマホ確認用の記録）" : ""}${mapSt ? "<br>" + mapSt : ""}</p>`);
    act.appendChild(btn("遊び方をもう一度見る", "ghost wide", () => { mode = "tutorial"; updateUI(); }));
    act.appendChild(btn("地図・名称データの出典", "ghost wide", () => { mode = "sources"; updateUI(); }));
    if (S.answers) act.appendChild(btn("最初からやり直す（記録を消す）", "ghost wide", e => {
      if (!armed(e.currentTarget, "もう一度押すと、記録を消して最初からやり直します")) return;
      const keep = { yomiAdd: S.yomiAdd, settings: S.settings, reports: S.reports };
      S = freshState(); Object.assign(S, keep); fixNew(S); session = null; save(); updateUI();
    }));
  }
  // 初回のチュートリアル：はじめて開いたときに1回だけ（設定から見直せる）。段階の説明はここに置く
  function tutorialScreen() {
    const s = sheet(`
      <h2>遊び方</h2>
      <p class="tut-lead">地図の上の地点を、1つずつ覚えます。<br>地点ごとに、次の順に進みます。</p>
      <ol class="tut">
        <li><b>見る</b><span>名前と位置を見る</span></li>
        <li><b>4択</b><span>印の名前を選ぶ</span></li>
        <li><b>置く</b><span>地図に印を置く。ずれが出る</span></li>
        <li><b>入力</b><span>名前を入力。ヒントなしで正解すると「覚えた」</span></li>
      </ol>
      <p class="small">覚えた地点は、1・3・7・21日あけて「おまかせ」で復習に出ます。</p>
      <details class="legend-d"><summary>地図の印の見方</summary>${mapLegend()}</details>
      <div class="actions"></div>`);
    s.querySelector(".actions").appendChild(btn("わかった", "primary", () => { S.tut = 1; save(); mode = "title"; updateUI(); }));
  }
  // 地図の印の見方（2026-12-19 m120。施設の三角の色などに説明がなかった）
  const FAC_LEGEND = [["gov", "官公署"], ["hosp", "病院"], ["univ", "大学"], ["hotel", "ホテル"], ["shop", "百貨店・商業施設"], ["venue", "会場"], ["etc", "そのほか"]];
  const triSvg = u => `<svg class="lg-ic" viewBox="-8 -8 16 16"><polygon points="${tri(0, 1, 6)}" class="fco u-${u}"/></svg>`;
  function facLegend() {
    return `<div class="flegend">${FAC_LEGEND.map(([u, l]) => `<span>${triSvg(u)}${l}</span>`).join("")}</div>`;
  }
  function mapLegend() {
    return `<ul class="mlegend">
      <li><svg class="lg-ic" viewBox="0 0 24 24"><use href="#ic-train"/></svg><span>駅</span></li>
      <li><svg class="lg-ic" viewBox="-8 -8 16 16"><rect x="-3.6" y="-3.6" width="7.2" height="7.2" transform="rotate(45)" class="lg-x"/></svg><span>交差点（名前は白い札）</span></li>
      <li><svg class="lg-ic" viewBox="-8 -8 16 16"><circle r="6.5" class="lg-ask"/></svg><span>いま問われている地点（金の輪）</span></li>
      <li class="lg-fac"><span>施設（三角の色は用途）</span>${facLegend()}</li>
    </ul>`;
  }
  // 以前の「設定・記録」の画面は、下のナビの設定へ
  function moreScreen() { mode = "title"; nav = "settings"; updateUI(); }
  // 単元を終えたとき：祝って、同じ一覧の次の単元を1つだけ出す
  function nextUnitAfter(u) {
    const us = mainUnits(unitsFor(u.field, u.ft, u.fv)), i = us.findIndex(v => v.id === u.id);
    return us.slice(i + 1).concat(us.slice(0, Math.max(0, i))).find(v => v.id !== u.id && !unitDone(v)) || null;
  }
  function unitDoneScreen() {
    const u = session.unit, nx = nextUnitAfter(u), w = u.ft === "ward" ? u.fv : null;
    const s = sheet(`
      <div class="cheer">🎉</div>
      <h2>単元クリア！</h2>
      <div class="progress">${esc(u.full)}</div>
      <p class="small">${u.items.length} 地点をすべて覚えました。覚えた地点は、間をあけて「おまかせ」で復習に出ます。</p>
      ${w && wardDone(w) ? `<p class="cheer-ward"><b>${esc(w)}制覇！</b>　地図の${esc(w)}を、覚えた地点のまわりから塗りました</p>` : ""}
      <div class="actions"></div>`);
    const act = s.querySelector(".actions");
    if (nx) act.appendChild(btn(`次の単元へ：${esc(nx.full)}`, "primary", () => startSession("unit", nx)));
    act.appendChild(btn("メニュー", "ghost wide", backTitle));
  }
  const sumGrid = cells => `<div class="sumgrid">${cells.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join("")}</div>`;
  // ひと区切りのまとめ（2026-12-19 m120）：正解の数・置いたずれ（中央値）・自己ベストの更新・新しく覚えた地点
  function sessSummary() {
    const r = session && session.res;
    if (!r || !r.n) return "";
    const pd = r.pd.slice().sort((a, b) => a - b), h = pd.length >> 1;
    const med = !pd.length ? null : pd.length % 2 ? pd[h] : (pd[h - 1] + pd[h]) / 2;
    const cells = [[`${r.ok}<small> / ${r.n}</small>`, `正解（${Math.round(r.ok / r.n * 100)}%）`]];
    if (med != null) cells.push([fmt(med), pd.length > 1 ? "置いたずれ<br>（中央値）" : "置いたずれ"]);
    cells.push([String(r.best), "自己ベスト<br>更新"], [String(r.mem), "新しく<br>覚えた"]);
    return sumGrid(cells);
  }
  // 区切りの問題数を終えたとき
  function sessionEndScreen() {
    const sk = streak();
    if (session.type === "fac") {
      const u = session.unit, n = session.n, avg = n ? session.ms / n : 0;
      S.fx = S.fx || {}; const rec = S.fx[u.area] = S.fx[u.area] || {};
      const prev = rec.best, better = n && (!prev || session.ok > prev.ok || (session.ok === prev.ok && avg < prev.avg));
      if (!session.saved && n) { session.saved = true; rec.last = { ok: session.ok, n, avg, at: today() }; if (better) rec.best = { ok: session.ok, n, avg, at: today() }; save(); }
      const s = sheet(`<h2>住所から施設　おわり</h2><div class="progress small-prog">${esc(exAreaLabel(u.area))}</div>${sumGrid([[`${session.ok}<small> / ${n}</small>`, "正解"], [fmtSec(avg), "平均"]])}
        <p class="small">${better ? "自己ベスト！" : rec.best ? `自己ベスト ${rec.best.ok}/${rec.best.n}・平均 ${fmtSec(rec.best.avg)}` : ""}</p><div class="actions"></div>`);
      const act = s.querySelector(".actions");
      act.appendChild(btn(`もう一度（${C.ex.len}問）`, "primary", () => startFx(u.area)));
      act.appendChild(btn("メニュー", "ghost wide", backTitle));
      return;
    }
    if (session.type === "route") {
      const u = session.unit, steps = session.steps || 0, extra = session.extra || 0;
      S.rt = S.rt || {}; const rec = S.rt[u.area] = S.rt[u.area] || {};
      const prev = rec.best, better = steps && (!prev || session.ok > prev.ok || (session.ok === prev.ok && extra < prev.extra));
      if (!session.saved && steps) { session.saved = true; rec.last = { ok: session.ok, n: steps, extra, at: today() }; if (better) rec.best = { ok: session.ok, n: steps, extra, at: today() }; save(); }
      const s = sheet(`<h2>経路選択　おわり</h2><div class="progress small-prog">${esc(exAreaLabel(u.area))}</div>${sumGrid([[`${session.ok}<small> / ${steps}</small>`, "交差点で正解"], [extra ? "+" + fmt(extra) : "なし", "余計な距離"]])}
        <p class="small">${better ? "自己ベスト！" : rec.best ? `自己ベスト ${rec.best.ok}/${rec.best.n}・余計な距離 ${rec.best.extra ? "+" + fmt(rec.best.extra) : "なし"}` : ""}</p><div class="actions"></div>`);
      const act = s.querySelector(".actions");
      act.appendChild(btn(`もう一度（${C.route.len}問）`, "primary", () => startRoute(u.area, u.hint)));
      act.appendChild(btn("メニュー", "ghost wide", backTitle));
      return;
    }
    if (session.type === "ex") {
      const u = session.unit, n = session.n, avg = n ? session.ms / n : 0, miss = n - session.ok, md = miss ? (session.dsum || 0) / miss : 0;
      S.ex = S.ex || {}; const rec = S.ex[exKey(u.lv, u.area)] = S.ex[exKey(u.lv, u.area)] || {};
      const prev = rec.best, better = !prev || session.ok > prev.ok || (session.ok === prev.ok && md < prev.md) || (session.ok === prev.ok && md === prev.md && avg < prev.avg);
      if (!session.saved) { session.saved = true; rec.last = { ok: session.ok, n, avg, md, at: today() }; if (better) rec.best = { ok: session.ok, n, avg, md, at: today() }; save(); }
      const s = sheet(`<h2>住所即答　おわり</h2><div class="progress small-prog">${esc(EX_LV[u.lv - 1].label)}・${esc(exAreaLabel(u.area))}</div>${sumGrid([[`${session.ok}<small> / ${n}</small>`, "正解"], [fmtSec(avg), "平均"], ...(miss ? [[fmt(md), "外したときの<br>ずれ（平均）"]] : [])])}
        <p class="small">${better ? "自己ベスト！" : `自己ベスト ${rec.best.ok}/${rec.best.n}${rec.best.ok < rec.best.n ? `・ずれ平均 ${fmt(rec.best.md)}` : ""}・平均 ${fmtSec(rec.best.avg)}`}</p><div class="actions"></div>`);
      const act = s.querySelector(".actions");
      act.appendChild(btn(`もう一度（${C.ex.len}問）`, "primary", () => startEx(u.lv, u.area)));
      act.appendChild(btn("メニュー", "ghost wide", backTitle));
      return;
    }
    if (session.type === "seq") {
      const u = session.unit, n = session.n, avg = n ? session.ms / n : 0;
      S.seq = S.seq || {}; const rec = S.seq[u.key] = S.seq[u.key] || {};
      const prev = rec.best, better = n && (!prev || session.ok > prev.ok || (session.ok === prev.ok && avg < prev.avg));
      if (!session.saved && n) { session.saved = true; rec.last = { ok: session.ok, n, avg, at: today() }; if (better) rec.best = { ok: session.ok, n, avg, at: today() }; save(); }
      const s = sheet(`<h2>順番ドリル　おわり</h2><div class="progress small-prog">${esc(u.line)}<br>${esc(u.label)}</div>${sumGrid([[`${session.ok}<small> / ${n}</small>`, "一度で正解"], [fmtSec(avg), "平均"]])}
        <p class="small">${better ? "自己ベスト！" : rec.best ? `自己ベスト ${rec.best.ok}/${rec.best.n}・平均 ${fmtSec(rec.best.avg)}` : ""}</p>
        ${(session.stumble || []).length ? `<div class="seq-stumble"><h3>つまずいた駅</h3><p>${session.stumble.map(x => `<span class="nw">${esc(IBY[x.id].name)}<small>${x.pass ? "（パス）" : "（言い直し）"}</small></span>`).join("　")}</p></div>` : `<p class="small">つまずいた駅はありません</p>`}<div class="actions"></div>`);
      const act = s.querySelector(".actions");
      const o = { label: u.label, ids: u.ids }, rv = seqList(u.line).find(v => v.label !== u.label && v.ids[0] === u.ids[u.ids.length - 1] && v.ids[v.ids.length - 1] === u.ids[0]); // 一周する路線（始めと終わりが同じ駅）で自分を選ばない
      act.appendChild(btn(`もう一度（${n}問）`, "primary", () => startSeq(u.line, o)));
      if (rv) act.appendChild(btn(`逆向き：${esc(rv.label)}`, "ghost wide", () => startSeq(u.line, rv)));
      act.appendChild(btn("メニュー", "ghost wide", backTitle));
      return;
    }
    if (session.type === "drill") {
      const u = session.unit, n = session.n, avg = n ? session.ms / n : 0;
      S.drill = S.drill || {}; const rec = S.drill[u.fv] = S.drill[u.fv] || {};
      const prev = rec.best, better = !prev || session.ok > prev.ok || (session.ok === prev.ok && avg < prev.avg);
      if (!session.saved) { session.saved = true; rec.last = { ok: session.ok, n, avg, at: today() }; if (better) rec.best = { ok: session.ok, n, avg, at: today() }; save(); }
      const s = sheet(`<h2>駅名ドリル　おわり</h2><div class="progress small-prog">${esc(u.fv)}</div>${sumGrid([[`${session.ok}<small> / ${n}</small>`, "正解"], [fmtSec(avg), "平均"]])}
        <p class="small">${better ? "自己ベスト！" : `自己ベスト ${rec.best.ok}/${rec.best.n}・平均 ${fmtSec(rec.best.avg)}`}</p><div class="actions"></div>`);
      const act = s.querySelector(".actions");
      act.appendChild(btn(`もう一度（${C.drill.len}問）`, "primary", () => startSession("drill", u)));
      act.appendChild(btn("メニュー", "ghost wide", backTitle));
      return;
    }
    if (session.type === "omakase") {
      const left = reviewPool().n;
      const fl = session.field ? FIELD_BY[session.field].label : "";
      const s = sheet(`<h2>${fl ? esc(fl) + "を" : ""}おまかせ　ひと区切り</h2>${sessSummary()}<div class="progress small-prog">覚えた <b>${counts().mem}</b> 地点${sk ? `　連続 <b>${sk}</b> 日` : ""}</div>
        <p class="small">${left ? `復習の日が来た地点が、あと ${left} あります。` : session.due0 ? "復習の日が来た地点は、すべて答えました。" : `${session.n}問、おつかれさまでした。`}</p><div class="actions"></div>`);
      const act = s.querySelector(".actions");
      act.appendChild(btn(`続ける（${UC.omakaseLen}問）`, "primary", () => startSession("omakase", null, session.field)));
      act.appendChild(btn("メニュー", "ghost wide", backTitle));
      return;
    }
    if (session.type === "unit") {
      const u = session.unit, st = unitStat(u);
      const s = sheet(`<h2>ひと区切り</h2>${sessSummary()}<div class="progress small-prog">${esc(u.full)}　覚えた <b>${st.mem}</b> / ${st.n}</div>
        ${sk ? `<p class="small">連続 ${sk} 日</p>` : ""}<div class="actions"></div>`);
      const act = s.querySelector(".actions");
      act.appendChild(btn(`続ける（${UC.sessionLen}問）`, "primary", () => startSession("unit", u)));
      act.appendChild(btn("メニュー", "ghost wide", backTitle));
    } else {
      const left = reviewPool().n;
      const s = sheet(`<h2>復習　おわり</h2>${sessSummary()}<div class="progress small-prog">${sk ? `連続 <b>${sk}</b> 日` : "おつかれさまでした"}</div>
        <p class="small">${left ? `復習の日が来た地点が、あと ${left} あります。` : session.due0 ? "復習の日が来た地点は、すべて答えました。" : `${session.n}問、おつかれさまでした。`}</p><div class="actions"></div>`);
      const act = s.querySelector(".actions");
      if (left) act.appendChild(btn(`続けて復習（${Math.min(UC.reviewLen, left)}問）`, "primary", () => startSession("review")));
      act.appendChild(btn("メニュー", "ghost wide", backTitle));
    }
  }
  function testSetupScreen() {
    const wardsWithItems = [...new Set(ITEMS.filter(it => isSeen(it) && placeable(it)).map(it => window.Explain.wardOf(it.lon, it.lat)).filter(Boolean))].sort();
    const s = sheet(`
      <h2>テスト</h2>
      <p class="small">名前を入力して答えます。制限時間は1問 ${C.test.secKnown} 秒（覚えかけの地点は ${C.test.secLearning} 秒）。<br>出題は、これまでに見た地点から。外した地点は復習に回り、段階が戻ります。</p>
      <label>範囲 <select id="t-range"><option value="random">ランダム</option>
        ${ROADS.map(r => `<option value="road:${r.id}">道路：${esc(r.name)}</option>`).join("")}
        ${wardsWithItems.map(w => `<option value="ward:${esc(w)}">区：${esc(w)}</option>`).join("")}</select></label>
      <label>問題数 <select id="t-count"><option>10</option><option selected>${C.test.count}</option></select></label>
      <div class="actions"></div>
      ${S.tests.length ? `<p class="small">前回：${S.tests[S.tests.length - 1].exact + S.tests[S.tests.length - 1].norm + S.tests[S.tests.length - 1].close} / ${S.tests[S.tests.length - 1].n} 問正解</p>` : ""}`);
    const act = s.querySelector(".actions");
    act.appendChild(btn("はじめる", "primary", () => {
      const v = s.querySelector("#t-range").value, n = +s.querySelector("#t-count").value;
      const range = v === "random" ? { type: "random" } : v.startsWith("road:") ? { type: "road", road: v.slice(5) } : { type: "ward", ward: v.slice(5) };
      startTest(range, n);
    }));
    act.appendChild(btn("戻る", "ghost wide", backTitle));
  }
  function testResultScreen() {
    const rec = test.rec, ok = rec.filter(r => r.r !== "wrong").length;
    const byKind = {};
    for (const r of rec) { const k = IBY[r.id].kind; byKind[k] = byKind[k] || { n: 0, ok: 0 }; byKind[k].n++; if (r.r !== "wrong") byKind[k].ok++; }
    const miss = rec.filter(r => r.r === "wrong").map(r => IBY[r.id]);
    const avg = rec.reduce((s, r) => s + r.sec, 0) / Math.max(1, rec.length);
    const s = sheet(`
      <h2>テストの結果</h2>
      <div class="progress"><b>${ok}</b> / ${rec.length} 問正解</div>
      <p class="small">完全正解 ${rec.filter(r => r.r === "exact").length}・正解 ${rec.filter(r => r.r === "norm").length}・惜しい ${rec.filter(r => r.r === "close").length}・ちがう ${miss.length}
        ${rec.some(r => r.hint) ? `（うちヒントあり ${rec.filter(r => r.hint).length}）` : ""}<br>1問の平均 ${avg.toFixed(1)} 秒</p>
      <h3>種類ごと</h3><p class="small">${Object.entries(byKind).map(([k, v]) => `${KIND[k].label} ${v.ok}/${v.n}`).join("　")}</p>
      ${miss.length ? `<h3>外した地点（復習に回しました）</h3><p class="small">${miss.map(it => esc(it.name)).join("・")}</p>` : ""}
      <div class="actions"></div>`);
    const act = s.querySelector(".actions");
    act.appendChild(btn("もう一度", "primary", () => startTest(test.range, test.items.length)));
    act.appendChild(btn("メニュー", "ghost wide", () => { mode = "title"; updateUI(); }));
  }
  // iPhone版（Capacitor のアプリの中）で動いているか。2026-12-12
  const IS_APP = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
  function dataScreen() {
    const json = JSON.stringify({ app: "tokyojin", kind: "record", v: 1, exportedAt: new Date().toISOString(), state: S });
    const s = sheet(`
      <h2>記録の書き出し・読み込み</h2>
      <p class="small">${IS_APP ? "記録はこの端末のアプリの中にだけ保存されています。機種変更やアプリの削除に備えて、ときどき書き出してください（コピーして、メモなどに貼っておく）。" : "記録はこの端末のブラウザの中にだけ保存されています。機種変更やブラウザのデータ削除に備えて、ときどき書き出してください。"}登録した読みも含まれます。</p>
      <h3>書き出し</h3>
      <textarea id="d-out" readonly rows="4"></textarea>
      <div class="actions a1"></div>
      <h3>読み込み</h3>
      <textarea id="d-in" rows="4" placeholder="書き出した文字をここに貼り付け" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>
      <p class="small" id="d-len"></p>
      <div class="actions a2"></div>
      <p class="small">長い文字は、送るアプリによって途中で切れたり、いくつかに分かれたりします（LINE など）。分かれたときは、順に続けて貼り付けてください。「ファイルに保存」で作ったファイルを、そのまま選んで読み込むこともできます。</p>
      <input type="file" id="d-file" accept=".json,application/json,text/plain" hidden>`);
    s.querySelector("#d-out").value = json;
    const a1 = s.querySelector(".a1");
    a1.appendChild(btn("コピー", "ghost wide", async () => {
      try { await navigator.clipboard.writeText(json); toast("コピーしました", "", 0); } catch (e) { const t = s.querySelector("#d-out"); t.select(); toast("選択しました。コピーしてください", "", 0); }
    }));
    // iPhone版（アプリの中）ではファイルのダウンロードが動かないので、コピーだけにする
    if (!IS_APP) a1.appendChild(btn("ファイルに保存", "ghost wide", () => {
      try {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
        a.download = `tokyojin-record-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a); a.click(); a.remove();
      } catch (e) { toast("保存できませんでした。コピーを使ってください", "", 0); }
    }));
    const a2 = s.querySelector(".a2");
    // 貼り付けた文字から記録を取り出す。送るアプリで入りがちな崩れを直してから読む：
    //   前後の余計な文字（「document:」など）、見えない文字、“ ” などの曲がった引用符、途中の改行（長い文字の折り返し）
    const parseRec = raw => {
      let t = String(raw || "").replace(/[\u200b-\u200d\u2060\ufeff]/g, "").replace(/[\u201c\u201d\u201e\u201f\u2033\uff02]/g, '"');
      const i = t.indexOf("{"), j = t.lastIndexOf("}");
      if (i < 0 || j < i) return { err: "記録の文字が見つかりません" };
      t = t.slice(i, j + 1);
      for (const c of [t, t.replace(/[\r\n]+/g, "")]) { try { return { o: JSON.parse(c) }; } catch (e) { /* 次を試す */ } }
      return { err: `途中で切れているか、形がくずれています（${t.length.toLocaleString()}字。書き出したときの字数と比べてください）` };
    };
    const inEl = s.querySelector("#d-in"), lenEl = s.querySelector("#d-len");
    const showLen = () => { const n = inEl.value.length; lenEl.textContent = n ? `貼り付けた文字：${n.toLocaleString()}字` : ""; };
    inEl.addEventListener("input", showLen);
    s.querySelector("#d-out").insertAdjacentHTML("afterend", `<p class="small">書き出した文字：${json.length.toLocaleString()}字</p>`);
    const doImport = (raw, b) => {
      const r = parseRec(raw);
      if (r.err) { toast(`読み込めませんでした：${r.err}`, "", 0); return; }
      const o = r.o;
      if (!o || o.app !== "tokyojin" || !o.state || o.state.v !== 1 || typeof o.state.it !== "object") { toast("このゲームの記録ではありません", "", 0); return; }
      if (b && !armed(b, "もう一度押すと、今の記録を置き換えます")) return;
      S = fixNew(fixYomi(o.state)); keyCache.clear(); save();
      toast(`読み込みました（${Object.keys(S.it).length}地点・${S.answers || 0}回答）`, "", 0); mode = "title"; updateUI();
    };
    a2.appendChild(btn("読み込む（今の記録は置き換わります）", "ghost wide", e => doImport(inEl.value, e.currentTarget)));
    const fileEl = s.querySelector("#d-file");
    a2.appendChild(btn("ファイルから読み込む", "ghost wide", () => fileEl.click()));
    fileEl.addEventListener("change", () => {
      const f = fileEl.files && fileEl.files[0]; if (!f) return;
      f.text().then(t => {
        inEl.value = t; showLen();
        const r = parseRec(t);
        if (r.err) { toast(`読み込めませんでした：${r.err}`, "", 0); return; }
        toast("ファイルを読みました。「読み込む」を2回押すと置き換えます", "", 0);
      }).catch(() => toast("ファイルを読めませんでした", "", 0));
    });
    a2.appendChild(btn("戻る", "ghost wide", () => { mode = "title"; updateUI(); }));
  }
  function sourcesScreen() {
    const s = sheet(`
      <h2>地図・名称データの出典</h2>
      <h3>地図・名称</h3>
      <p class="small">道路・川・線路の形、駅・交差点・通りの名前と位置、一部の読み（name:ja-Hira）：<br>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>。
        <a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noopener">Open Database License（ODbL）</a> のもとで提供されているデータを加工して使っています（Overpass API で 2026年10〜11月に取得）。
        このゲームに入っている名称一覧も、ODbL のもとで同じ扱いになります。</p>
      <p class="small">区・市の範囲：「国土数値情報（行政区域データ）」（国土交通省）N03-20250101_13 を加工。</p>
      <h3>読み・解説</h3>
      <p class="small">駅・通りの読み、駅の所在地と乗り入れ路線、交差点の名前のもと：ウィキペディア日本語版の各記事（<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ja" target="_blank" rel="noopener">CC BY-SA 4.0</a>）。解説の中に、版を固定した記事へのリンクと、根拠にした文を出しています。名前のもとの一部は、区の公式サイトなど。</p>
      <p class="small">町名の読み：<a href="https://www.post.japanpost.jp/zipcode/dl/kogaki-zip.html" target="_blank" rel="noopener">郵便番号データ（日本郵便）</a>の東京都の町域名の読み（2026年10月版）。交差点の名前を、読みの確かな町名・駅名・通り名と「丁目」「前」「入口」などの一般の語に分けられるときだけ、読みを組み立てています（分け方で読みが変わるときは組み立てません）。</p>
      <p class="small">バス停の名前の読み：<a href="https://ckan.odpt.org/dataset/b_bus_gtfs_jp-toei" target="_blank" rel="noopener">都営バス（東京都交通局）</a>、日立自動車交通（文京区 B-ぐる・北区 K バス）、京成バス千葉ウエストの GTFS-JP データ（<a href="https://www.odpt.org/" target="_blank" rel="noopener">公共交通オープンデータセンター</a>、<a href="https://creativecommons.org/licenses/by/4.0/deed.ja" target="_blank" rel="noopener">CC BY 4.0</a>、2026年12月に取得）。交差点の名前の地名の部分が、すぐ近くのバス停と同じときだけ使っています。</p>
      <p class="small">橋の名前の読み：東京都建設局 第一・第五建設事務所「事業概要」の管理橋梁の表、<a href="https://www.city.chuo.lg.jp/documents/984/kyoryo.csv" target="_blank" rel="noopener">中央区「区内の橋梁一覧」</a>（CC BY）、江東区の「都道橋」「国道橋」の一覧。</p>
      <p class="small">そのほかの読み：区・市の公開データ（公共施設一覧などの名称の読み）、<a href="https://www.wikidata.org/" target="_blank" rel="noopener">ウィキデータ</a>の読み仮名（CC0）、新宿区「道路通称名」、港区の坂の一覧。</p>
      <p class="small">読みは、出典で確かめられたものだけを使っています（自治体の資料＞ウィキペディアの記事の冒頭＞OpenStreetMap の読みのタグ、の順）。確かめられない地点は「読み未確認」と表示し、ひらがなの答えを正解にしません。</p>
      <h3>住所（演習の住所即答）</h3>
      <p class="small">町丁目の範囲：「令和2年国勢調査 小地域（町丁・字等別）境界データ」（<a href="https://www.e-stat.go.jp/" target="_blank" rel="noopener">政府統計の総合窓口（e-Stat）</a>）を加工して作成。町名は下の位置参照情報の書き方にそろえています（令和2年より後に町名が変わった所を含む）。</p>
      <p class="small">番の位置：「位置参照情報 街区レベル（2025年版）」（<a href="https://nlftp.mlit.go.jp/isj/" target="_blank" rel="noopener">位置参照情報ダウンロードサービス（国土交通省）</a>）を加工して作成。住居表示を実施している所だけ。番の範囲は、番の代表点のうちいちばん近いもので決めています（実際の街区の形ではありません）。</p>
      <h3>施設（演習の住所から施設）</h3>
      <p class="small">施設の名前・位置・番と号：© OpenStreetMap contributors（ODbL）を加工（Overpass API で 2026年12月に取得）。町丁目は施設の位置と上の町丁目の範囲から決めています。番・号は、地図データの住所の町丁目が位置と一致するときだけ出し、それ以外は丁目まで出しています。</p>
      <h3>道路網（演習の経路選択）</h3>
      <p class="small">道・一方通行・右折禁止などの規制：© OpenStreetMap contributors（ODbL）を加工（Overpass API で 2026年12月に取得）。国道・都道クラスの道（trunk〜tertiary）だけで、細い道は入っていません。規制は地図データにあるものだけで、すべてではありません。</p>
      <h3>実際の地図</h3>
      <p class="small">下地の地図（道・建物・川・緑・町名など）：© OpenStreetMap contributors（ODbL）を加工。Overture Maps Foundation の配布（2026年11月版）のうち、出典が OpenStreetMap のものだけを使っています。表示に <a href="https://maplibre.org/" target="_blank" rel="noopener">MapLibre GL JS</a>・<a href="https://github.com/protomaps/PMTiles" target="_blank" rel="noopener">PMTiles</a>、英数字の文字の形に Noto Sans（SIL Open Font License）を使っています。</p>
      <p class="small">「地図」ボタンの地図：<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a>、<a href="https://openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a>、データは © OpenStreetMap contributors。表示に <a href="https://maplibre.org/" target="_blank" rel="noopener">MapLibre GL JS</a> を使っています。</p>
      <div class="actions"></div>`);
    s.querySelector(".actions").appendChild(btn("戻る", "ghost wide", () => { mode = "title"; updateUI(); }));
  }

  const toasts = $("toasts");
  function toast(html, cls, delay) {
    setTimeout(() => {
      const el = document.createElement("div");
      el.className = "toast " + (cls || ""); el.innerHTML = html;
      toasts.appendChild(el);
      setTimeout(() => el.remove(), 2700);
    }, delay || 0);
  }
  window.addEventListener("keydown", e => {
    if (!q || (mode !== "play" && mode !== "test")) return;
    // 文字の入力中（答え・読みの登録）の Enter は、その欄で扱う
    if (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
    if (e.key === "Enter") {
      if (document.getElementById("explain")) return;
      if (q.kind === "present") finishPresent();
      else if (q.answered) (mode === "test" ? testNext : nextQuestion)();
      else if (q.kind === "place") answerPlace();
      else if (q.kind === "addr") answerAddr(false);
      else if (q.kind === "route") { if (q.phase === "done") nextQuestion(); }
      else if (q.kind === "aspect") answerAspect();
    } else if (q.kind === "choice" && !q.answered && /^[1-4]$/.test(e.key)) answerChoice(q.opts[+e.key - 1]);
    else if (q.kind === "fac" && !q.answered && /^[1-4]$/.test(e.key)) answerFx(q.opts[+e.key - 1]);
    else if (q.kind === "route" && q.phase === "choose" && /^[1-6]$/.test(e.key) && q.opts[+e.key - 1]) rtPick(q.opts[+e.key - 1]);
    else if (q.kind === "aspect" && !q.answered && /^[1-4]$/.test(e.key)) toggleAspect(q.choices[+e.key - 1]);
  });

  // ---------- 起動 ----------
  onResize();
  render();
  updateUI();
  save();
  setTimeout(saveMapData, 4000);

  // 動作確認用
  window.__main = {
    startSeq, seqList,
    ITEMS, IBY, S: () => S, makeAspect, answerAspect, FIELDS, unitsFor, unitById, wardItems, TITLE_DEFS, TOWNS, startSession, session: () => session, q: () => q, next: nextQuestion, start: startQuestion, make, answerChoice, answerInput, answerPlace, finishPresent, knewIt,
    ml: () => ml, applyView: () => applyView(), startTest, testNext, setPin: xy => { pin = xy; q.moved = true; render(); updateUI(); }, view, render, updateUI, mode: () => mode, setMode: m => { mode = m; updateUI(); },
  };
})();

// P1 道路の前処理（「置く」版と、旧「引く」版の考え方を共有する部分）
// data/roads.js の線から、道路の背骨・小区間・出題区間・枝を作り、駅とのつながり候補と道路どうしの交点を求める。
// 結果は window.P1_PREP に入れる。
(() => {
  "use strict";
  // ---------- 定数（数値はv0.3 §4の暫定値） ----------
  const STEP = 40;          // 線を区切る間隔（m）
  const LINK_R = 90;        // この距離以内の点を「同じ道路のつながり」とみなす（上下線の間隔より広く）
  const AXIS_TOL = 130;     // 道路の背骨からこれ以上離れた部分は、枝か付属物
  const BRANCH_MIN = 600;   // これ以上の長さの枝は、独立した区間として出題する
  const SUB_LEN = 1500;     // くっきり度を持つ小区間の長さ
  const SEC_LEN = 6000;     // 1問で引く区間の長さ
  const REL_R = 400;        // 駅と道路がこの距離以内なら「つながる」（250mでは新宿駅と靖国通りもつながらなかった）
  const P0_KEY = "tokyojin.p0.v1";

  // ---------- 投影（P0と同じ） ----------
  const LAT0 = 35.69, LON0 = 139.70;
  const KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110574;
  const P = (lon, lat) => [(lon - LON0) * KX, -(lat - LAT0) * KY];
  P.inv = ([x, y]) => [x / KX + LON0, -y / KY + LAT0]; // [経度, 緯度] に戻す
  const fmt = m => m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)}m` : `${(m / 1000).toFixed(1)}km`;
  const ease = t => 1 - Math.pow(1 - t, 3);
  const DIRS = ["東", "北東", "北", "北西", "西", "南西", "南", "南東"];
  const dirOf = (dx, dy) => DIRS[((Math.round(Math.atan2(-dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];

  // 点の近傍探索用の格子
  class Grid {
    constructor(cell) { this.cell = cell; this.m = new Map(); }
    add(x, y, v) {
      const k = Math.floor(x / this.cell) + "," + Math.floor(y / this.cell);
      let a = this.m.get(k); if (!a) { a = []; this.m.set(k, a); } a.push(v);
    }
    near(x, y, r, fn) {
      const c = this.cell;
      for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++)
        for (let j = Math.floor((y - r) / c); j <= Math.floor((y + r) / c); j++) {
          const a = this.m.get(i + "," + j); if (a) for (const v of a) fn(v);
        }
    }
    nearest(x, y, xy, maxR) {
      let best = null, bd = Infinity;
      for (let r = this.cell; r <= maxR * 2; r *= 2) {
        this.near(x, y, r, v => { const [vx, vy] = xy(v); const d = Math.hypot(vx - x, vy - y); if (d < bd) { bd = d; best = v; } });
        if (best && bd <= r) break;
      }
      return { v: best, d: bd };
    }
  }
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(ax + dx * t - px, ay + dy * t - py);
  }

  // ---------- 駅（39駅）と、P0の記録 ----------
  const STATIONS = window.STATIONS.map(s => ({ ...s, xy: P(s.lon, s.lat) }));
  const MAJOR = new Set(window.DIAG_ORDER);
  let p0Sharp = new Set();
  try {
    const s = JSON.parse(localStorage.getItem(P0_KEY) || "null");
    if (s && s.st) p0Sharp = new Set(Object.keys(s.st).filter(id => s.st[id].sharp));
  } catch (e) { /* 記録がなくても遊べる */ }
  const usingP0 = p0Sharp.size > 0;
  // 手がかりとして見せる駅：P0でくっきりした駅。記録がなければ主要8駅
  const REF = new Set(usingP0 ? p0Sharp : MAJOR);
  function placeLabel(x, y) {
    let best = null, bd = Infinity;
    for (const s of STATIONS) { const d = Math.hypot(s.xy[0] - x, s.xy[1] - y); if (d < bd) { bd = d; best = s; } }
    if (bd <= 1000) return `${best.name}駅付近`;
    return `${best.name}駅の${dirOf(x - best.xy[0], y - best.xy[1])} ${fmt(bd)}`;
  }

  // ---------- 道路の前処理：背骨・区間・小区間を作る ----------
  function prepRoad(raw) {
    const lines = raw.lines.map(l => { const a = []; for (let i = 0; i < l.length; i += 2) a.push(P(l[i], l[i + 1])); return a; });
    // 1) 線を STEP ごとの点に区切る
    const S = [];
    lines.forEach((pts, li) => {
      S.push({ x: pts[0][0], y: pts[0][1], li });
      let carry = 0;
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
        const L = Math.hypot(bx - ax, by - ay);
        let t = STEP - carry;
        while (t <= L) { S.push({ x: ax + (bx - ax) * t / L, y: ay + (by - ay) * t / L, li }); t += STEP; }
        carry = L - (t - STEP);
      }
      const last = pts[pts.length - 1], ps = S[S.length - 1];
      if (Math.hypot(last[0] - ps.x, last[1] - ps.y) > 5) S.push({ x: last[0], y: last[1], li });
    });
    S.forEach((s, i) => { s.i = i; });
    const grid = new Grid(LINK_R);
    S.forEach(s => grid.add(s.x, s.y, s));

    // 2) 近い点どうしを結び、最小全域木を作る（上下線や小さな切れ目をまたいで1つにまとめる）
    const edges = [];
    for (const s of S) grid.near(s.x, s.y, LINK_R, t => {
      if (t.i > s.i) { const d = Math.hypot(t.x - s.x, t.y - s.y); if (d <= LINK_R) edges.push([d, s.i, t.i]); }
    });
    edges.sort((a, b) => a[0] - b[0]);
    const par = S.map((_, i) => i);
    const find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    const adj = S.map(() => []);
    const link = (d, a, b) => { adj[a].push([b, d]); adj[b].push([a, d]); par[find(a)] = find(b); };
    for (const [d, a, b] of edges) if (find(a) !== find(b)) link(d, a, b);
    // 離れたかたまりが残っていれば、いちばん近い点どうしでつなぐ
    for (;;) {
      const groups = new Map();
      S.forEach(s => { const r = find(s.i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(s); });
      if (groups.size <= 1) break;
      const small = [...groups.values()].sort((a, b) => a.length - b.length)[0];
      const root = find(small[0].i);
      let best = null;
      for (const s of small) for (const t of S) {
        if (find(t.i) === root) continue;
        const d = Math.hypot(t.x - s.x, t.y - s.y);
        if (!best || d < best[0]) best = [d, s.i, t.i];
      }
      link(...best);
    }

    // 3) 木のいちばん長い経路を「背骨」にする
    function farthest(src) {
      const dist = new Float64Array(S.length).fill(-1), prev = new Int32Array(S.length).fill(-1);
      dist[src] = 0;
      const stack = [src];
      let far = src;
      while (stack.length) {
        const u = stack.pop();
        if (dist[u] > dist[far]) far = u;
        for (const [v, d] of adj[u]) if (dist[v] < 0) { dist[v] = dist[u] + d; prev[v] = u; stack.push(v); }
      }
      return { far, prev };
    }
    const a = farthest(0).far;
    const { far: b, prev } = farthest(a);
    const path = [];
    for (let u = b; u !== -1; u = prev[u]) path.push(S[u]);
    // 上下線をまたぐジグザグをならす
    const axis = path.map((p, i) => {
      let sx = 0, sy = 0, n = 0;
      for (let k = Math.max(0, i - 3); k <= Math.min(path.length - 1, i + 3); k++) { sx += path[k].x; sy += path[k].y; n++; }
      return { x: sx / n, y: sy / n, s: 0 };
    });
    for (let i = 1; i < axis.length; i++) axis[i].s = axis[i - 1].s + Math.hypot(axis[i].x - axis[i - 1].x, axis[i].y - axis[i - 1].y);
    const L = axis[axis.length - 1].s;
    const agrid = new Grid(150);
    axis.forEach((p, i) => agrid.add(p.x, p.y, i));
    const axisAt = s => {
      let lo = 0, hi = axis.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (axis[mid].s < s) lo = mid + 1; else hi = mid; }
      return axis[lo];
    };

    // 4) 各点を背骨に投影し、背骨から離れたかたまりを「枝」として切り出す
    for (const s of S) {
      const { v, d } = agrid.nearest(s.x, s.y, i => [axis[i].x, axis[i].y], 20000);
      s.s = axis[v].s; s.dAxis = d; s.on = d <= AXIS_TOL;
    }
    const offPar = new Map();
    const ofind = i => { while (offPar.get(i) !== i) { offPar.set(i, offPar.get(offPar.get(i))); i = offPar.get(i); } return i; };
    S.filter(s => !s.on).forEach(s => offPar.set(s.i, s.i));
    for (const [, i, j] of edges) if (offPar.has(i) && offPar.has(j)) { const ri = ofind(i), rj = ofind(j); if (ri !== rj) offPar.set(ri, rj); }
    const clusters = new Map();
    for (const i of offPar.keys()) { const r = ofind(i); if (!clusters.has(r)) clusters.set(r, []); clusters.get(r).push(S[i]); }
    const branches = [...clusters.values()].filter(c => c.length * STEP / 2 >= BRANCH_MIN);

    // 5) 小区間と出題区間
    const m = Math.max(1, Math.round(L / SUB_LEN)), subLen = L / m;
    const k = Math.max(1, Math.round(L / SEC_LEN));
    for (const s of S) { s.sub = Math.min(m - 1, Math.floor(s.s / subLen)); s.req = s.on; s.sec = null; }
    const sections = [];
    for (let j = 0; j < k; j++) {
      const a0 = Math.floor(j * m / k), a1 = Math.floor((j + 1) * m / k);
      const subs = []; for (let x = a0; x < a1; x++) subs.push(x);
      const s0 = a0 * subLen, s1 = a1 * subLen;
      const st = axisAt(s0), en = axisAt(Math.min(L, s1));
      sections.push({ j, subs, s0, s1, start: [st.x, st.y], end: [en.x, en.y], branch: false, len: s1 - s0 });
    }
    branches.forEach((c, bi) => {
      const sub = m + bi;
      c.forEach(s => { s.sub = sub; s.req = true; });
      // 枝の両端：重心から最も遠い点と、そこから最も遠い点
      const cx = c.reduce((x, s) => x + s.x, 0) / c.length, cy = c.reduce((y, s) => y + s.y, 0) / c.length;
      const e1 = c.reduce((p, s) => Math.hypot(s.x - cx, s.y - cy) > Math.hypot(p.x - cx, p.y - cy) ? s : p, c[0]);
      const e2 = c.reduce((p, s) => Math.hypot(s.x - e1.x, s.y - e1.y) > Math.hypot(p.x - e1.x, p.y - e1.y) ? s : p, c[0]);
      sections.push({ j: k + bi, subs: [sub], start: [e1.x, e1.y], end: [e2.x, e2.y], branch: true, len: c.length * STEP / 2 });
    });
    const nSubs = m + branches.length;
    for (const sec of sections) {
      const set = new Set(sec.subs);
      sec.samples = S.filter(s => s.req && set.has(s.sub));
      sec.startLabel = placeLabel(...sec.start);
      sec.endLabel = placeLabel(...sec.end);
    }

    // 6) 描画用：小区間ごとの線のかけら
    const pieces = Array.from({ length: nSubs }, () => []);
    let run = null;
    for (let i = 0; i < S.length; i++) {
      const s = S[i], p = S[i - 1];
      if (run && p && p.li === s.li && p.sub === s.sub) { run.push([s.x, s.y]); continue; }
      if (run && run.length >= 2) pieces[run.sub].push(run);
      run = p && p.li === s.li ? [[p.x, p.y], [s.x, s.y]] : [[s.x, s.y]];
      run.sub = s.sub;
    }
    if (run && run.length >= 2) pieces[run.sub].push(run);

    return { ...raw, S, grid, axis, L, m, nSubs, sections, pieces, branchCount: branches.length };
  }

  const t0 = performance.now();
  const ROADS = window.P1_ROADS.map(prepRoad);
  const RBY = Object.fromEntries(ROADS.map(r => [r.id, r]));
  const prepMs = Math.round(performance.now() - t0);

  // 駅と道路のつながり候補（駅から REL_R 以内を通る小区間）
  const RELS = [];
  for (const st of STATIONS) for (const r of ROADS) {
    const { v, d } = r.grid.nearest(st.xy[0], st.xy[1], s => [s.x, s.y], REL_R);
    if (v && d <= REL_R) RELS.push({ key: `${st.id}|${r.id}`, st, road: r, sub: v.sub, px: v.x, py: v.y });
  }
  // 道路どうしの交点
  // 背骨（ならした線）どうしの交わりで交点を見つけ、位置は実際の道路の線どうしの交わりで決め直す。
  // 背骨は上下線の間をならしているため、そのままだと実際の交差点から数百mずれることがある
  function segX(p, q, r, s) {
    const d = (q.x - p.x) * (s.y - r.y) - (q.y - p.y) * (s.x - r.x);
    if (!d) return null;
    const t = ((r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x)) / d;
    const u = ((r.x - p.x) * (q.y - p.y) - (r.y - p.y) * (q.x - p.x)) / d;
    if (t < 0 || t > 1 || u < 0 || u > 1) return null;
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
  }
  // (x, y) の近くにある、実際の線の区切り（同じ線で隣り合う2点）
  function segsNear(road, x, y, R) {
    const out = [];
    road.grid.near(x, y, R, s => {
      const n = road.S[s.i + 1];
      if (n && n.li === s.li && Math.hypot(s.x - x, s.y - y) <= R) out.push([s, n]);
    });
    return out;
  }
  const CROSS = [];
  for (let i = 0; i < ROADS.length; i++) for (let j = i + 1; j < ROADS.length; j++) {
    const A = ROADS[i], B = ROADS[j];
    for (let a = 1; a < A.axis.length; a++) {
      for (let b = 1; b < B.axis.length; b++) {
        const hit = segX(A.axis[a - 1], A.axis[a], B.axis[b - 1], B.axis[b]);
        if (!hit) continue;
        if (CROSS.some(c => c.a === A && c.b === B && Math.hypot(c.ax - hit.x, c.ay - hit.y) < 400)) continue;
        // 実際の線どうしの交わり（上下線があると最大4つ）の平均を交差点の位置にする
        const pts = [];
        for (const [p, q] of segsNear(A, hit.x, hit.y, 800)) for (const [r, s] of segsNear(B, hit.x, hit.y, 800)) {
          const h = segX(p, q, r, s); if (h) pts.push(h);
        }
        const x = pts.length ? pts.reduce((t, h) => t + h.x, 0) / pts.length : hit.x;
        const y = pts.length ? pts.reduce((t, h) => t + h.y, 0) / pts.length : hit.y;
        const sa = A.grid.nearest(x, y, v => [v.x, v.y], 2000).v, sb = B.grid.nearest(x, y, v => [v.x, v.y], 2000).v;
        // key は背骨の交わりから作る（保存済みの記録と合わせるため）
        CROSS.push({ key: `${A.id}|${B.id}|${Math.round(hit.x / 100)},${Math.round(hit.y / 100)}`, a: A, b: B, x, y, ax: hit.x, ay: hit.y, moved: Math.hypot(x - hit.x, y - hit.y), subA: sa.sub, subB: sb.sub });
      }
    }
  }


  window.P1_PREP = { P, fmt, ease, dirOf, Grid, segDist, STATIONS, MAJOR, p0Sharp, usingP0, REF, placeLabel, ROADS, RBY, RELS, CROSS, prepMs, STEP, SUB_LEN, REL_R };
})();

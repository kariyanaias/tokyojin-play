// 「解説」：答え合わせのあとに、プレイヤーが開きたいときだけ開く解説の画面（駅版・道路版・交差点版で共通）。
//
// 使い方：Explain.open({ title, sub, sections: [{ h, html }], sources: [{ title, url, quote, note }], foot })
//   titleHtml：見出しを HTML で（読みのルビつきなど。2026-12-18）。titleAfter：見出しのすぐ右に入れる要素（DOM）
//   foot：いちばん下（出典の下）に入れる要素（DOM。ボタンつきの読みの行など）
//   sections の html はそのまま差し込む（呼び出す側で Explain.esc を使って文字をエスケープすること）
// あわせて、位置から区・市を求める Explain.wardOf(lon, lat) を用意する（data/areas.js の行政区域を使う）。
(() => {
  "use strict";
  const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // 画面の中央に出す窓（下から少し浮き上がりながらフェードイン）。外側を押すか「閉じる」で閉じる
  const css = `
  #explain { position: fixed; inset: 0; z-index: 40; display: flex; align-items: center; justify-content: center; padding: 16px;
    background: rgba(42, 39, 36, 0.28); animation: ex-bg .25s ease-out both; }
  #explain .ex-sheet { width: 100%; max-width: 560px; max-height: calc(100vh - 32px); max-height: calc(100dvh - 32px); display: flex; flex-direction: column;
    background: #fbf8f0; border-radius: 18px; box-shadow: 0 6px 24px rgba(60,45,20,.18);
    font-family: var(--font, serif); color: var(--ink, #2a2724); user-select: text; -webkit-user-select: text;
    animation: ex-up .32s cubic-bezier(.2,.8,.3,1) both; }
  #explain .ex-grab { flex: 0 0 auto; padding: 18px 18px 4px; }
  #explain .ex-scroll { flex: 1 1 auto; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 0 18px 16px; }
  #explain h2 { margin: 0; font-size: 22px; line-height: 1.35; }
  #explain h2 ruby { ruby-position: over; ruby-align: center; }
  #explain h2 rt { font-size: 0.45em; font-weight: 400; letter-spacing: 0; color: var(--ink-soft, #5d574e); }
  #explain .ex-sub { font-size: 14px; color: var(--ink-soft, #5d574e); margin-top: 2px; }
  #explain h3 { margin: 16px 0 4px; font-size: 14px; color: var(--ink-soft, #5d574e); font-weight: 600; letter-spacing: 0.05em; }
  #explain .ex-body { font-size: 16px; line-height: 1.75; }
  #explain .ex-body b { font-weight: 600; }
  #explain .ex-body .hl { background: rgba(184, 138, 42, 0.22); padding: 0 3px; border-radius: 3px; font-weight: 600; }
  #explain .ex-body .muted { color: var(--ink-soft, #5d574e); font-size: 14px; }
  #explain .ex-body ul { margin: 2px 0; padding-left: 1.2em; }
  #explain .ex-src { margin-top: 18px; padding-top: 10px; border-top: 1px dashed rgba(60,45,20,.25); font-size: 13px; line-height: 1.6; color: var(--ink, #2a2724); }
  #explain .ex-src a { color: inherit; }
  #explain .ex-src details { margin: 4px 0; }
  #explain .ex-src summary { cursor: pointer; }
  #explain .ex-src .ex-all > summary { font-weight: 600; }
  #explain .ex-src blockquote { margin: 4px 0 6px 0; padding: 4px 8px; border-left: 3px solid rgba(60,45,20,.2); background: rgba(60,45,20,.04); }
  #explain .ex-close { display: block; margin: 16px auto 0; min-width: 160px; background: transparent; color: var(--ink, #2a2724); border: 1.5px solid var(--ink-soft, #5d574e); box-shadow: none; font-size: 16px; padding: 9px 20px; }
  @keyframes ex-bg { from { opacity: 0; } to { opacity: 1; } }
  @keyframes ex-up { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { #explain, #explain .ex-sheet { animation: none; } }
  `;
  let styled = false, root = null;
  function addStyle() {
    if (styled) return; styled = true;
    const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s);
  }
  function close() {
    if (root) { root.remove(); root = null; }
    document.removeEventListener("keydown", onKey, true);
  }
  function onKey(e) {
    // 窓の中の入力欄（読みの追加）での Enter は、入力欄のもの（窓を閉じない）
    if (e.key === "Enter" && e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key === "Escape" || e.key === "Enter") { e.stopPropagation(); e.preventDefault(); close(); }
  }
  function open(o) {
    addStyle(); close();
    root = document.createElement("div");
    root.id = "explain";
    const secs = (o.sections || []).filter(s => s && s.html).map(s => `${s.h ? `<h3>${esc(s.h)}</h3>` : ""}<div class="ex-body">${s.html}</div>`).join("");
    const list = (o.sources || []).filter(Boolean);
    const srcs = list.map(s => {
      const link = s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title);
      const note = s.note ? `（${esc(s.note)}）` : "";
      return s.quote
        ? `<details><summary>${link}${note}</summary><blockquote>${esc(s.quote)}</blockquote></details>`
        : `<div>${link}${note}</div>`;
    }).join("");
    // 出典は1行に畳む（開くと一覧。▶で根拠の文）
    root.innerHTML = `<div class="ex-sheet" role="dialog" aria-label="解説">
      <div class="ex-grab"><h2>${o.titleHtml || esc(o.title)}</h2>${o.sub ? `<div class="ex-sub">${esc(o.sub)}</div>` : ""}</div>
      <div class="ex-scroll">
      ${secs}
      ${srcs ? `<div class="ex-src"><details class="ex-all"><summary>出典（${list.length}件）</summary>${srcs}<div style="margin-top:4px">▶を押すと根拠の文が出ます</div></details></div>` : ""}
      <button class="ex-close" type="button">閉じる</button></div></div>`;
    if (o.foot) root.querySelector(".ex-close").before(o.foot);
    if (o.titleAfter) root.querySelector("h2").appendChild(o.titleAfter); // 見出しのすぐ右（読み上げのボタンなど）
    document.body.appendChild(root);
    const sheet = root.querySelector(".ex-sheet");
    root.querySelector(".ex-close").addEventListener("click", close);
    // 地図の操作が板の下に伝わらないようにする
    for (const ev of ["pointerdown", "wheel"]) root.addEventListener(ev, e => e.stopPropagation()); // 窓の後ろの地図を動かさない
    root.addEventListener("click", e => { if (e.target === root) close(); }); // 外側を押しても閉じる
    document.addEventListener("keydown", onKey, true);
  }

  // ---------- 位置から区・市 ----------
  function inRing(lon, lat, r) {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [x1, y1] = r[j], [x2, y2] = r[i];
      if ((y1 > lat) !== (y2 > lat) && lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1) c = !c;
    }
    return c;
  }
  function wardOf(lon, lat) {
    for (const a of window.TOKYO_AREAS || []) if (a.rings.some(r => inRing(lon, lat, r))) return a.name;
    // 範囲は簡略化してある（許容 0.00025 度＝約25m）ので、境目のすぐ外（40m 以内）は一番近い区にする
    // （大井競馬場前駅：元の行政区域では品川区の内側 12m、簡略化した範囲では外側 4m。2026-12-20）
    const kx = 90.6, ky = 111.0; let best = null, bd = 0.04;
    for (const a of window.TOKYO_AREAS || []) for (const r of a.rings) for (let i = 1; i < r.length; i++) {
      const ax = (r[i - 1][0] - lon) * kx, ay = (r[i - 1][1] - lat) * ky, dx = (r[i][0] - r[i - 1][0]) * kx, dy = (r[i][1] - r[i - 1][1]) * ky;
      const L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0, d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < bd) { bd = d; best = a.name; }
    }
    return best;
  }

  // 出典の決まり文句
  const SRC = {
    osm: { title: "© OpenStreetMap contributors（ODbL）", url: "https://www.openstreetmap.org/copyright", note: "道路・交差点名・駅の位置" },
    ksj: { title: "国土数値情報（行政区域データ）国土交通省", url: "https://nlftp.mlit.go.jp/ksj/", note: "区・市の範囲" },
  };

  window.Explain = { open, close, esc, wardOf, SRC };
})();

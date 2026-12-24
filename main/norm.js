// 入力した名前の判定（表記ゆれの吸収）
//
// 判定は3段：
//   exact … 完全正解（正式名と同じ文字）
//   norm  … 正解（正規化したら同じ。全角半角・カタカナ/ひらがな・送り仮名・漢数字/算用数字・「丁目」の有無・「駅」「交差点」の有無、
//            許容する別名（data/items.js の aliases）、読みが確認できている地点はひらがな）
//   close … 惜しい（正規化したあと1文字ちがい。正解扱いだが、記録は別にする）
//   wrong … ちがう。ほかの地点の名前と同じなら other にその地点を入れる
// 「惜しい」は3文字以上の名前だけ。入力がほかの地点の名前とも1文字ちがいなら、どちらか決められないので「ちがう」にする。
(() => {
  "use strict";
  const KANJI_NUM = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  // 「十一」「二十」などの漢数字を算用数字にする（丁目・番の前だけで使う）
  function kanjiToNum(s) {
    if (/^\d+$/.test(s)) return +s;
    let n = 0, cur = 0;
    for (const c of s) {
      if (c === "十") { n += (cur || 1) * 10; cur = 0; }
      else if (c in KANJI_NUM) cur = cur * 10 + KANJI_NUM[c];
      else return null;
    }
    return n + cur;
  }
  const kataToHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

  // 漢字の名前の正規化
  function norm(s) {
    s = String(s || "").normalize("NFKC");
    s = s.replace(/[\s・･\-‐ー－—()（）「」『』]/g, m => (m === "ー" ? "ー" : "")); // 長音は残す
    s = s.replace(/[ヶケ]/g, "が"); // 阿佐ヶ谷・阿佐ケ谷・阿佐が谷（カタカナのケを「が」に寄せてからひらがなにする）
    s = kataToHira(s);
    s = s.replace(/通り/g, "通").replace(/入り口/g, "入口").replace(/乗り/g, "乗").replace(/渡り/g, "渡");
    // 丁目：漢数字を算用数字にして、「丁目」は落とす（新宿五丁目 = 新宿5丁目 = 新宿5）
    s = s.replace(/([〇一二三四五六七八九十\d]+)丁目/g, (m, n) => { const v = kanjiToNum(n); return v == null ? m : String(v); });
    s = s.replace(/駅/g, "").replace(/交差点$/, "");
    return s;
  }
  // 読みの中の「丁目」：数字・漢数字で打っても（しんでん1ちょうめ・しんでん一丁目）、読みで打っても同じにする
  //   読みのゆれ（いち／いっ、しち／なな、はち／はっ、じっ／じゅっ）もそろえる
  const CHOME = ["", "いっ", "に", "さん", "よん", "ご", "ろく", "なな", "はっ", "きゅう", "じゅっ"];
  function chomeYomi(s) {
    s = s.replace(/([0-9]+|[〇一二三四五六七八九十]+)\s*(ちょうめ|丁目)/g, (m, n) => { const v = kanjiToNum(n); return v != null && v >= 1 && v <= 10 ? CHOME[v] + "ちょうめ" : m; });
    return s.replace(/いちちょうめ/g, "いっちょうめ").replace(/しちちょうめ/g, "ななちょうめ").replace(/はちちょうめ/g, "はっちょうめ")
      .replace(/じっちょうめ/g, "じゅっちょうめ").replace(/じゅうちょうめ/g, "じゅっちょうめ");
  }
  // 読み（ひらがな）の正規化
  function normYomi(s) {
    s = kataToHira(String(s || "").normalize("NFKC")).replace(/[\s・･\-‐－—]/g, "");
    s = chomeYomi(s);
    s = s.replace(/えき$/, "").replace(/こうさてん$/, "");
    return s;
  }
  // かなの答えかどうか（「丁目」の数字だけは混ざっていてもよい）
  const isKana = s => /^[ぁ-ゟァ-ヿー\s・]+$/.test(chomeYomi(kataToHira(String(s || "").normalize("NFKC"))));

  // 編集距離（1を超えたら打ち切る）
  function within1(a, b) {
    if (a === b) return true;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    let i = 0, j = 0, diff = 0;
    while (i < la && j < lb) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++diff > 1) return false;
      if (la > lb) i++; else if (lb > la) j++; else { i++; j++; }
    }
    return diff + (la - i) + (lb - j) <= 1;
  }

  // 「惜しい」にしてよい1文字ちがいか：
  //   端の1文字の足し引き（大久保⇔新大久保、新宿⇔西新宿）、頭の1文字の置きかえ（北品川⇔南品川）、数字の置きかえ（新宿3⇔新宿5）は、
  //   別の地名になりやすいので「惜しい」にしない（打ちまちがいは名前の途中か、末尾の文字の置きかえとして拾う）
  function closeOK(a, b) {
    if (a === b || !within1(a, b)) return false;
    if (a.length !== b.length) {
      const [s, l] = a.length < b.length ? [a, b] : [b, a];
      if (l.startsWith(s) || l.endsWith(s)) return false;
      return true;
    }
    let i = 0; while (a[i] === b[i]) i++;
    if (i === 0) return false;
    if (/\d/.test(a[i]) || /\d/.test(b[i])) return false;
    return true;
  }
  // 地点の比較用の形（items の各地点に、最初に1回だけ作る）
  //   yomis は正解にする読みの配列（出典で確かめた読み・通称・旧称・利用者が追加した読み）。なければ空
  function keysOf(item, yomis) {
    const all = [item.name, ...(item.aliases || [])];
    const k = { names: [...new Set(all.map(norm))], light: [...new Set(all.map(normLight))], yomi: (yomis || []).filter(Boolean).map(normYomi) };
    // IC・JCT：「出入口」「入口」「出口」「IC」「JCT」を付けない答え（代々木出入口 → 代々木）も正解にする（2026-12-14 開発者の判断）
    if (item.kind === "ic") {
      const stem = (xs, re) => [...new Set(xs.map(x => x.replace(re, "")).filter((x, i) => x && x !== xs[i]))];
      k.stems = {
        names: stem(all.map(x => String(x).normalize("NFKC")), /(出入口|入口|出口|IC|JCT|インターチェンジ|ジャンクション)$/i).map(norm),
        yomi: stem(k.yomi, /(でいりぐち|いりぐち|でぐち|いんたーちぇんじ|じゃんくしょん)$/),
      };
    }
    return k;
  }
  // 「惜しい」を見るための軽い正規化（丁目などはそのまま。「五町目」のような打ち間違いを1文字ちがいとして拾う）
  function normLight(s) {
    s = String(s || "").normalize("NFKC").replace(/[\s・･]/g, "").replace(/[ヶケ]/g, "が");
    return kataToHira(s).replace(/通り/g, "通").replace(/駅/g, "").replace(/交差点$/, "");
  }

  // judge(入力, 正解の地点のキー, ほかの地点 [{item, keys}])
  function judge(input, target, others) {
    const raw = String(input || "").trim();
    if (!raw) return { r: "wrong", empty: true };
    const nf = raw.normalize("NFKC");
    if (nf === target.item.name.normalize("NFKC") || (target.item.baseName && nf === target.item.baseName.normalize("NFKC"))) return { r: "exact" };
    const kana = isKana(raw);
    const n = norm(raw), nl = normLight(raw), ny = kana ? normYomi(raw) : null;
    const tk = target.keys;
    if (tk.names.includes(n)) return { r: "norm" };
    if (kana && tk.yomi.includes(ny)) return { r: "norm", byYomi: true, yomiIdx: tk.yomi.indexOf(ny) };
    // IC・JCT の種類を付けない答え。同じ名前の IC・JCT がほかにもあるとき（大井出入口と大井JCT など）は、決められないので正解にしない
    const stemHit = keys => keys.stems && (keys.stems.names.includes(n) || (kana && keys.stems.yomi.includes(ny)));
    if (stemHit(tk)) {
      for (const o of others) if (o.item !== target.item && stemHit(o.keys)) return { r: "wrong", sameStem: o.item };
      return { r: "norm", byStem: true };
    }
    // ほかの地点の名前（または確認済みの読み）とぴったり同じなら、その地点を答えたことになる
    for (const o of others) {
      if (o.item === target.item) continue;
      if (o.keys.names.includes(n) || (kana && o.keys.yomi.includes(ny))) return { r: "wrong", other: o.item };
    }
    // 惜しい：3文字以上で、1文字ちがい。ほかの地点とも1文字ちがいなら、決められないので「ちがう」
    const near = (keys) => keys.names.some(k => k.length >= 3 && n.length >= 2 && closeOK(n, k)) ||
      keys.light.some(k => k.length >= 3 && closeOK(nl, k)) ||
      (kana && keys.yomi.some(y => y.length >= 3 && closeOK(ny, y)));
    if (near(tk)) {
      for (const o of others) if (o.item !== target.item && near(o.keys)) return { r: "wrong", ambiguous: o.item };
      return { r: "close" };
    }
    return { r: "wrong" };
  }

  // 入力の途中で出す候補（前方一致）。pool は [{item, keys}]
  function suggest(input, pool, max) {
    const raw = String(input || "").trim();
    if (!raw) return [];
    const kana = isKana(raw), n = norm(raw), ny = kana ? normYomi(raw) : null;
    const out = [];
    for (const o of pool) {
      if (o.keys.names.some(k => k.startsWith(n)) || (kana && o.keys.yomi.some(y => y.startsWith(ny)))) out.push(o.item);
      if (out.length >= (max || 5)) break;
    }
    return out;
  }

  window.TNorm = { norm, normYomi, isKana, within1, keysOf, judge, suggest, kataToHira };
})();

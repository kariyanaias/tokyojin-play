// P0 プロトタイプ用：山手線30駅＋中央線（東京〜三鷹）
// 座標の出典：© OpenStreetMap contributors（ODbL）。Overpass APIで取得（2026-10-08）
//   条件：railway=station かつ operator=東日本旅客鉄道。osm はノードID
//   東京駅はOSMに複数のノードがあるため、丸の内側の在来線ホームのノード（2149761647）を採用した
window.STATIONS = [
  // 山手線
  { id: "tokyo",           name: "東京",             lat: 35.6812546, lon: 139.7667060, osm: 2149761647 },
  { id: "yurakucho",       name: "有楽町",           lat: 35.6749572, lon: 139.7630446, osm: 2558121955 },
  { id: "shimbashi",       name: "新橋",             lat: 35.6661713, lon: 139.7582202, osm: 4011643453 },
  { id: "hamamatsucho",    name: "浜松町",           lat: 35.6551115, lon: 139.7570576, osm: 2558121907 },
  { id: "tamachi",         name: "田町",             lat: 35.6457378, lon: 139.7476874, osm: 3708279828 },
  { id: "takanawagateway", name: "高輪ゲートウェイ", lat: 35.6353992, lon: 139.7406635, osm: 7502284289 },
  { id: "shinagawa",       name: "品川",             lat: 35.6286688, lon: 139.7391673, osm: 4011643454 },
  { id: "osaki",           name: "大崎",             lat: 35.6193903, lon: 139.7284866, osm: 241815384 },
  { id: "gotanda",         name: "五反田",           lat: 35.6262562, lon: 139.7236303, osm: 427973657 },
  { id: "meguro",          name: "目黒",             lat: 35.6340669, lon: 139.7157332, osm: 2558121925 },
  { id: "ebisu",           name: "恵比寿",           lat: 35.6464413, lon: 139.7102082, osm: 2558121904 },
  { id: "shibuya",         name: "渋谷",             lat: 35.6580800, lon: 139.7017647, osm: 241896099 },
  { id: "harajuku",        name: "原宿",             lat: 35.6702145, lon: 139.7024266, osm: 6806051378 },
  { id: "yoyogi",          name: "代々木",           lat: 35.6839514, lon: 139.7020806, osm: 2558121954 },
  { id: "shinjuku",        name: "新宿",             lat: 35.6902618, lon: 139.7005142, osm: 2389061844 },
  { id: "shinokubo",       name: "新大久保",         lat: 35.7013007, lon: 139.7002421, osm: 236579696 },
  { id: "takadanobaba",    name: "高田馬場",         lat: 35.7126839, lon: 139.7036425, osm: 2559434166 },
  { id: "mejiro",          name: "目白",             lat: 35.7211919, lon: 139.7064645, osm: 832289046 },
  { id: "ikebukuro",       name: "池袋",             lat: 35.7301850, lon: 139.7111512, osm: 2558121915 },
  { id: "otsuka",          name: "大塚",             lat: 35.7316851, lon: 139.7285879, osm: 236579274 },
  { id: "sugamo",          name: "巣鴨",             lat: 35.7334119, lon: 139.7394273, osm: 236579126 },
  { id: "komagome",        name: "駒込",             lat: 35.7365848, lon: 139.7472412, osm: 236579053 },
  { id: "tabata",          name: "田端",             lat: 35.7373723, lon: 139.7617070, osm: 236578838 },
  { id: "nishinippori",    name: "西日暮里",         lat: 35.7322021, lon: 139.7666684, osm: 236578741 },
  { id: "nippori",         name: "日暮里",           lat: 35.7281495, lon: 139.7706579, osm: 236578667 },
  { id: "uguisudani",      name: "鶯谷",             lat: 35.7217035, lon: 139.7779166, osm: 236578577 },
  { id: "ueno",            name: "上野",             lat: 35.7134128, lon: 139.7765418, osm: 236578444 },
  { id: "okachimachi",     name: "御徒町",           lat: 35.7069531, lon: 139.7746303, osm: 236578383 },
  { id: "akihabara",       name: "秋葉原",           lat: 35.6983666, lon: 139.7730325, osm: 6780109836 },
  { id: "kanda",           name: "神田",             lat: 35.6917939, lon: 139.7709112, osm: 2558121917 },
  // 中央線（山手線と重ならない駅）
  { id: "ochanomizu",      name: "御茶ノ水",         lat: 35.6995980, lon: 139.7650173, osm: 2559434143 },
  { id: "yotsuya",         name: "四ツ谷",           lat: 35.6860348, lon: 139.7306162, osm: 4406983223 }, // operatorタグなし。train=yes・開業1894年のノードをJR駅と判断
  { id: "nakano",          name: "中野",             lat: 35.7058282, lon: 139.6655370, osm: 2559434134 },
  { id: "koenji",          name: "高円寺",           lat: 35.7053348, lon: 139.6499530, osm: 2558121920 },
  { id: "asagaya",         name: "阿佐ケ谷",         lat: 35.7048403, lon: 139.6354724, osm: 2559434097 },
  { id: "ogikubo",         name: "荻窪",             lat: 35.7044803, lon: 139.6201587, osm: 2558121936 },
  { id: "nishiogikubo",    name: "西荻窪",           lat: 35.7037331, lon: 139.5996053, osm: 2559434141 },
  { id: "kichijoji",       name: "吉祥寺",           lat: 35.7031389, lon: 139.5802187, osm: 2559434118 },
  { id: "mitaka",          name: "三鷹",             lat: 35.7027159, lon: 139.5609329, osm: 2559434129 },
];

// 路線と駅の並び（隣り合う駅どうしが「つながり」になる）
// 並びはOSMの路線リレーション（JR山手線 1972960 / JR中央線快速（下り） 10363876）の停車駅順と照合済み
window.LINES = {
  yamanote: {
    name: "山手線", color: "#7fb83a", loop: true,
    order: ["tokyo", "yurakucho", "shimbashi", "hamamatsucho", "tamachi", "takanawagateway", "shinagawa",
      "osaki", "gotanda", "meguro", "ebisu", "shibuya", "harajuku", "yoyogi", "shinjuku", "shinokubo",
      "takadanobaba", "mejiro", "ikebukuro", "otsuka", "sugamo", "komagome", "tabata", "nishinippori",
      "nippori", "uguisudani", "ueno", "okachimachi", "akihabara", "kanda"],
  },
  chuo: {
    name: "中央線", color: "#e8711f", loop: false,
    order: ["tokyo", "kanda", "ochanomizu", "yotsuya", "shinjuku", "nakano", "koenji", "asagaya",
      "ogikubo", "nishiogikubo", "kichijoji", "mitaka"],
  },
};

window.LINKS = [];
for (const [line, def] of Object.entries(window.LINES)) {
  const o = def.order;
  const n = def.loop ? o.length : o.length - 1;
  for (let i = 0; i < n; i++) window.LINKS.push({ a: o[i], b: o[(i + 1) % o.length], line });
}

// 診断は、多くの人が知っている8駅で行う
window.DIAG_ORDER = ["tokyo", "shinjuku", "shibuya", "ikebukuro", "ueno", "shinagawa", "kichijoji", "mitaka"];
// 診断で「自分の東京」の形を描くときに結ぶ順番（8駅のみで山手線・中央線をなぞる）
window.DIAG_RING = ["tokyo", "shinagawa", "shibuya", "shinjuku", "ikebukuro", "ueno"];
window.DIAG_CHUO = ["tokyo", "shinjuku", "kichijoji", "mitaka"];

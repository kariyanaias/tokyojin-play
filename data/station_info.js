// 駅の解説データ（build_explain.py で生成）
// 所在地・乗り入れ路線：ウィキペディア日本語版の各駅の記事（版を固定したリンクと、根拠の原文を src に入れた）
// roads：駅から250m以内を通る幹線道路・首都高（© OpenStreetMap contributors、近い順に5つまで）
window.STATION_INFO = {
 "nippori": {
  "address": "東京都荒川区西日暮里二丁目19-1",
  "ward": "荒川区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "京浜東北線",
     "山手線",
     "常磐線（快速）"
    ]
   },
   {
    "operator": "京成電鉄",
    "lines": [
     "京成本線"
    ]
   },
   {
    "operator": "東京都交通局",
    "lines": [
     "日暮里・舎人ライナー"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "尾久橋通り"
  ],
  "src": {
   "title": "日暮里駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E6%97%A5%E6%9A%AE%E9%87%8C%E9%A7%85&oldid=111072425",
   "quote": "東京都荒川区西日暮里二丁目19-1 … 京成電鉄の本線、東京都交通局の日暮里・舎人ライナーの3社局の路線が乗り入れ … 本線経由の電車線で運行される京浜東北線電車および山手線電車のみが停車する。一方、常磐線に関しては中距離電車および常磐線快速電車が停車する"
  }
 },
 "ikebukuro": {
  "address": "東京都豊島区南池袋一丁目28-2",
  "ward": "豊島区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線",
     "埼京線",
     "湘南新宿ライン"
    ]
   },
   {
    "operator": "東武鉄道",
    "lines": [
     "東上本線"
    ]
   },
   {
    "operator": "西武鉄道",
    "lines": [
     "池袋線"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "丸ノ内線",
     "有楽町線",
     "副都心線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "明治通り"
  ],
  "src": {
   "title": "池袋駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E6%B1%A0%E8%A2%8B%E9%A7%85&oldid=111577673",
   "quote": "東京都豊島区南池袋一丁目28-2 … 以下の4社8路線が乗り入れる巨大ターミナル駅となっている。"
  }
 },
 "tokyo": {
  "address": "東京都千代田区丸の内一丁目9-1",
  "ward": "千代田区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "東北新幹線",
     "北海道新幹線",
     "山形新幹線",
     "秋田新幹線",
     "上越新幹線",
     "北陸新幹線",
     "東海道線",
     "宇都宮線",
     "高崎線",
     "常磐線",
     "京浜東北線",
     "山手線",
     "中央線快速",
     "横須賀線",
     "総武快速線",
     "京葉線",
     "武蔵野線"
    ]
   },
   {
    "operator": "JR東海",
    "lines": [
     "東海道新幹線"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "丸ノ内線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "行幸通り",
   "外堀通り",
   "八重洲通り",
   "大名小路"
  ],
  "src": {
   "title": "東京駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E6%9D%B1%E4%BA%AC%E9%A7%85&oldid=111748773",
   "quote": "東京都千代田区丸の内一丁目9-1 … 当駅にはJRの新幹線と在来線各線（後述）、東京メトロの丸ノ内線が乗り入れている。 … 管轄会社は東海道新幹線がJR東海、東北新幹線と在来線がJR東日本となっている。"
  }
 },
 "mejiro": {
  "address": "東京都豊島区目白三丁目3-1",
  "ward": "豊島区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "目白通り"
  ],
  "src": {
   "title": "目白駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E7%9B%AE%E7%99%BD%E9%A7%85&oldid=111566745",
   "quote": "東京都豊島区目白三丁目3-1 … 当駅には山手線電車のみが停車し、山手貨物線を走行する埼京線・湘南新宿ラインやその他の列車は通過する。"
  }
 },
 "takanawagateway": {
  "address": "東京都港区港南二丁目1番220号",
  "ward": "港区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "京浜東北線",
     "山手線"
    ]
   }
  ],
  "transfer": [
   "泉岳寺駅（都営浅草線・京急本線）"
  ],
  "roads": [
   "第一京浜"
  ],
  "src": {
   "title": "高輪ゲートウェイ駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E9%AB%98%E8%BC%AA%E3%82%B2%E3%83%BC%E3%83%88%E3%82%A6%E3%82%A7%E3%82%A4%E9%A7%85&oldid=111250272",
   "quote": "東京都港区港南二丁目1番220号 … 当駅には同線の電車線である京浜東北線および山手線のみが停車し … 泉岳寺駅 - 当駅から300メートルほどに位置する都営地下鉄浅草線・京急本線の駅。"
  }
 },
 "shibuya": {
  "address": "東京都渋谷区道玄坂一丁目1番1号",
  "ward": "渋谷区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線",
     "埼京線",
     "湘南新宿ライン"
    ]
   },
   {
    "operator": "京王電鉄",
    "lines": [
     "井の頭線"
    ]
   },
   {
    "operator": "東急電鉄",
    "lines": [
     "東横線",
     "田園都市線"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "銀座線",
     "半蔵門線",
     "副都心線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "玉川通り",
   "首都高速3号渋谷線",
   "明治通り",
   "六本木通り",
   "青山通り"
  ],
  "src": {
   "title": "渋谷駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E6%B8%8B%E8%B0%B7%E9%A7%85&oldid=111809820",
   "quote": "東京都渋谷区道玄坂一丁目1番1号 … JR東日本、京王電鉄、東急電鉄および東京メトロの4社線が乗り入れるターミナル駅。 … 線路名称上は山手線のみであるが、以下の3系統が停車し"
  }
 },
 "mitaka": {
  "address": "東京都三鷹市下連雀三丁目46-1",
  "ward": "三鷹市・武蔵野市",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "中央線快速",
     "中央・総武線各駅停車"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "三鷹通り"
  ],
  "src": {
   "title": "三鷹駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E4%B8%89%E9%B7%B9%E9%A7%85&oldid=111717685",
   "quote": "東京都三鷹市下連雀三丁目46-1{{Refnest|group=\"*\"|正式な所在地。東側は武蔵野市中町一丁目に跨る。}} … 急行線を走る中央線快速電車、及び緩行線を走る中央・総武線各駅停車（地下鉄東西線直通列車を含む）が停車する。"
  }
 },
 "shinokubo": {
  "address": "東京都新宿区百人町一丁目10-15",
  "ward": "新宿区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "大久保通り"
  ],
  "src": {
   "title": "新大久保駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E6%96%B0%E5%A4%A7%E4%B9%85%E4%BF%9D%E9%A7%85&oldid=110537308",
   "quote": "東京都新宿区百人町一丁目10-15 … 当駅には環状線としての山手線電車のみが停車し"
  }
 },
 "yoyogi": {
  "address": "東京都渋谷区代々木一丁目34-1",
  "ward": "渋谷区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線",
     "中央・総武線各駅停車"
    ]
   },
   {
    "operator": "都営地下鉄",
    "lines": [
     "大江戸線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "明治通り"
  ],
  "src": {
   "title": "代々木駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E4%BB%A3%E3%80%85%E6%9C%A8%E9%A7%85&oldid=111566898",
   "quote": "東京都渋谷区代々木一丁目34-1 … JR東日本の中央本線と山手線の2路線、都営地下鉄の大江戸線が乗り入れ … 中央本線は緩行線を走る中央・総武線各駅停車のみ、山手線は電車線で運行される環状路線としての山手線電車のみがそれぞれ停車し"
  }
 },
 "nishinippori": {
  "address": "東京都荒川区西日暮里五丁目22-1",
  "ward": "荒川区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "京浜東北線",
     "山手線"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "千代田線"
    ]
   },
   {
    "operator": "東京都交通局",
    "lines": [
     "日暮里・舎人ライナー"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "道灌山通り",
   "尾久橋通り"
  ],
  "src": {
   "title": "西日暮里駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E8%A5%BF%E6%97%A5%E6%9A%AE%E9%87%8C%E9%A7%85&oldid=111730301",
   "quote": "東京都荒川区西日暮里五丁目22-1 … 以下の3路線が乗り入れており、相互間の接続駅となっている。 … 当駅には電車線で運行される京浜東北線電車および山手線電車のみが停車し"
  }
 },
 "meguro": {
  "address": "東京都品川区上大崎二丁目16-9",
  "ward": "品川区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線"
    ]
   },
   {
    "operator": "東急電鉄",
    "lines": [
     "目黒線"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "南北線"
    ]
   },
   {
    "operator": "都営地下鉄",
    "lines": [
     "三田線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "目黒通り"
  ],
  "src": {
   "title": "目黒駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E7%9B%AE%E9%BB%92%E9%A7%85&oldid=111564610",
   "quote": "東京都品川区上大崎二丁目16-9 … 以下の4社局4路線が乗り入れ、相互間の接続駅となっている。"
  }
 },
 "gotanda": {
  "address": "東京都品川区東五反田一丁目26-14",
  "ward": "品川区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線"
    ]
   },
   {
    "operator": "東急電鉄",
    "lines": [
     "池上線"
    ]
   },
   {
    "operator": "都営地下鉄",
    "lines": [
     "浅草線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "桜田通り"
  ],
  "src": {
   "title": "五反田駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E4%BA%94%E5%8F%8D%E7%94%B0%E9%A7%85&oldid=110933975",
   "quote": "東京都品川区東五反田一丁目26-14 … 以下の3社3路線が乗り入れ、相互間の接続駅となっている … * 東急電鉄：15px|IK 池上線 … * 都営地下鉄：15px|A 浅草線"
  }
 },
 "akihabara": {
  "address": "東京都千代田区外神田一丁目",
  "ward": "千代田区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線",
     "京浜東北線",
     "中央・総武線各駅停車"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "日比谷線"
    ]
   },
   {
    "operator": "首都圏新都市鉄道",
    "lines": [
     "つくばエクスプレス"
    ]
   }
  ],
  "transfer": [
   "岩本町駅（都営新宿線）"
  ],
  "roads": [
   "中央通り",
   "昌平橋通り",
   "昭和通り",
   "首都高速1号上野線"
  ],
  "src": {
   "title": "秋葉原駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E7%A7%8B%E8%91%89%E5%8E%9F%E9%A7%85&oldid=111604404",
   "quote": "東京都千代田区外神田一丁目 … JR東日本の各線（後述）、東京メトロの日比谷線、首都圏新都市鉄道のつくばエクスプレスの3社の鉄道路線が乗り入れ … 総武本線については、中央・総武線各駅停車のみが発着する。"
  }
 },
 "asagaya": {
  "address": "東京都杉並区阿佐谷南三丁目36-2",
  "ward": "杉並区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "中央線快速",
     "中央・総武線各駅停車"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "中杉通り"
  ],
  "src": {
   "title": "阿佐ケ谷駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E9%98%BF%E4%BD%90%E3%82%B1%E8%B0%B7%E9%A7%85&oldid=110670734",
   "quote": "東京都杉並区阿佐谷南三丁目36-2 … 運転系統としては、急行線を走る中央線快速電車、及び緩行線を走る中央・総武線各駅停車の2系統が停車する。ただし中央線快速電車は平日ダイヤ時のみ停車する"
  }
 },
 "ebisu": {
  "address": "東京都渋谷区恵比寿南一丁目5-5",
  "ward": "渋谷区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線",
     "埼京線",
     "湘南新宿ライン"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "日比谷線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "恵比寿通り",
   "駒沢通り"
  ],
  "src": {
   "title": "恵比寿駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E6%81%B5%E6%AF%94%E5%AF%BF%E9%A7%85&oldid=111369708",
   "quote": "東京都渋谷区恵比寿南一丁目5-5 … JR東日本の各線（後述）が地上の高架上に、東京メトロの日比谷線が地下にそれぞれ乗り入れ … 山手貨物線を走行する埼京線と湘南新宿ラインが停車し"
  }
 },
 "hamamatsucho": {
  "address": "東京都港区海岸一丁目3-1",
  "ward": "港区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "京浜東北線",
     "山手線"
    ]
   },
   {
    "operator": "東京モノレール",
    "lines": [
     "東京モノレール羽田空港線"
    ]
   }
  ],
  "transfer": [
   "大門駅（都営浅草線・大江戸線）"
  ],
  "roads": [
   "第一京浜",
   "首都高速都心環状線",
   "首都高速1号羽田線"
  ],
  "src": {
   "title": "浜松町駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E6%B5%9C%E6%9D%BE%E7%94%BA%E9%A7%85&oldid=111580347",
   "quote": "東京都港区海岸一丁目3-1 … JR東日本の各線（後述）と、東京モノレールの東京モノレール羽田空港線が乗り入れている。 … 当駅には電車線を走る京浜東北線電車および山手線電車のみが停車し"
  }
 },
 "harajuku": {
  "address": "東京都渋谷区神宮前一丁目18-20",
  "ward": "渋谷区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線"
    ]
   }
  ],
  "transfer": [
   "明治神宮前駅（東京メトロ千代田線・副都心線）"
  ],
  "roads": [
   "表参道",
   "代々木公園通り"
  ],
  "src": {
   "title": "原宿駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E5%8E%9F%E5%AE%BF%E9%A7%85&oldid=111566955",
   "quote": "東京都渋谷区神宮前一丁目18-20 … 東日本旅客鉄道（JR東日本）山手線の駅である。 … 明治神宮前駅 … （東京メトロ千代田線・副都心線）"
  }
 },
 "kanda": {
  "address": "東京都千代田区鍛冶町二丁目13-1",
  "ward": "千代田区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "中央線快速",
     "京浜東北線",
     "山手線"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "銀座線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "中央通り"
  ],
  "src": {
   "title": "神田駅_(東京都) - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E7%A5%9E%E7%94%B0%E9%A7%85_%28%E6%9D%B1%E4%BA%AC%E9%83%BD%29&oldid=111579075",
   "quote": "東京都千代田区鍛冶町二丁目13-1 … JR東日本の各線（後述）と、東京メトロの銀座線が乗り入れ、接続駅となっている。 … 当駅には中央線電車のほか、東北本線の電車線を走行する京浜東北線電車と山手線電車が停車する"
  }
 },
 "kichijoji": {
  "address": "東京都武蔵野市吉祥寺南町一丁目1-24",
  "ward": "武蔵野市",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "中央線快速",
     "中央・総武線各駅停車"
    ]
   },
   {
    "operator": "京王電鉄",
    "lines": [
     "井の頭線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "平和通り",
   "井ノ頭通り",
   "吉祥寺通り"
  ],
  "src": {
   "title": "吉祥寺駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E5%90%89%E7%A5%A5%E5%AF%BA%E9%A7%85&oldid=111717647",
   "quote": "東京都武蔵野市吉祥寺南町一丁目1-24 … JR東日本中央本線と、京王電鉄井の頭線が乗入れ、接続駅となっている。 … 急行線を走る中央線快速電車および緩行線を走る中央・総武線各駅停車の2系統が停車する。"
  }
 },
 "komagome": {
  "address": "東京都豊島区駒込二丁目1-1",
  "ward": "豊島区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "南北線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "本郷通り"
  ],
  "src": {
   "title": "駒込駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E9%A7%92%E8%BE%BC%E9%A7%85&oldid=111566720",
   "quote": "東京都豊島区駒込二丁目1-1 … JR東日本の山手線、東京メトロの南北線が乗り入れ、接続駅となっている。"
  }
 },
 "koenji": {
  "address": "東京都杉並区高円寺南四丁目48-2",
  "ward": "杉並区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "中央線快速",
     "中央・総武線各駅停車"
    ]
   }
  ],
  "transfer": [],
  "roads": [],
  "src": {
   "title": "高円寺駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E9%AB%98%E5%86%86%E5%AF%BA%E9%A7%85&oldid=111468312",
   "quote": "東京都杉並区高円寺南四丁目48-2 … 急行線を走る中央線快速電車、及び緩行線を走る中央・総武線各駅停車の2系統が停車する。但し中央線快速電車は平日ダイヤ時のみ停車する"
  }
 },
 "nakano": {
  "address": "東京都中野区中野五丁目31-1",
  "ward": "中野区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "中央線快速",
     "中央・総武線各駅停車"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "東西線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "中野通り"
  ],
  "src": {
   "title": "中野駅_(東京都) - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E4%B8%AD%E9%87%8E%E9%A7%85_%28%E6%9D%B1%E4%BA%AC%E9%83%BD%29&oldid=111820294",
   "quote": "東京都中野区中野五丁目31-1 … 東京メトロの東西線が乗り入れ、接続駅となっている。 … 急行線を走る中央線快速電車、および緩行線を走る中央線各駅停車の2系統が停車する。"
  }
 },
 "nishiogikubo": {
  "address": "東京都杉並区西荻南三丁目25-1",
  "ward": "杉並区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "中央線快速",
     "中央・総武線各駅停車"
    ]
   }
  ],
  "transfer": [],
  "roads": [],
  "src": {
   "title": "西荻窪駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E8%A5%BF%E8%8D%BB%E7%AA%AA%E9%A7%85&oldid=111468298",
   "quote": "東京都杉並区西荻南三丁目25-1 … 急行線を走る中央線快速電車および緩行線を走る中央・総武線各駅停車の2系統が停車する。ただし、中央線快速電車は平日ダイヤ時のみ停車する"
  }
 },
 "ochanomizu": {
  "address": "東京都千代田区神田駿河台二丁目6-1",
  "ward": "千代田区・文京区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "中央線快速",
     "中央・総武線各駅停車"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "丸ノ内線"
    ]
   }
  ],
  "transfer": [
   "新御茶ノ水駅（東京メトロ千代田線）"
  ],
  "roads": [
   "聖橋",
   "本郷通り",
   "外堀通り"
  ],
  "src": {
   "title": "御茶ノ水駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E5%BE%A1%E8%8C%B6%E3%83%8E%E6%B0%B4%E9%A7%85&oldid=111642625",
   "quote": "東京都千代田区・文京区 … 東京都千代田区神田駿河台二丁目6-1 … JR東日本の各線（後述）と、東京メトロの丸ノ内線が乗り入れる接続駅である。 … 急行線には東京駅発着の中央線快速電車が、緩行線には総武本線（錦糸町駅方面）と直通運転を行っている中央・総武線各駅停車が乗り入れる。"
  }
 },
 "ogikubo": {
  "address": "東京都杉並区上荻一丁目7-1",
  "ward": "杉並区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "中央線快速",
     "中央・総武線各駅停車"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "丸ノ内線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "青梅街道"
  ],
  "src": {
   "title": "荻窪駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E8%8D%BB%E7%AA%AA%E9%A7%85&oldid=111457505",
   "quote": "東京都杉並区上荻一丁目7-1 … JR東日本の中央本線および東京メトロの丸ノ内線が乗り入れ … 急行線で運行される中央線快速、および緩行線で運行される中央・総武線各駅停車の2系統が停車する。"
  }
 },
 "okachimachi": {
  "address": "東京都台東区上野五丁目27",
  "ward": "台東区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "京浜東北線",
     "山手線"
    ]
   }
  ],
  "transfer": [
   "上野御徒町駅（都営大江戸線）"
  ],
  "roads": [
   "春日通り",
   "昭和通り",
   "首都高速1号上野線",
   "中央通り"
  ],
  "src": {
   "title": "御徒町駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E5%BE%A1%E5%BE%92%E7%94%BA%E9%A7%85&oldid=111682183",
   "quote": "東京都台東区上野五丁目27 … 当駅には電車線を走行する京浜東北線電車および山手線電車の2系統が停車し … 上野御徒町駅（都営地下鉄大江戸線）"
  }
 },
 "shimbashi": {
  "address": "東京都港区新橋二丁目17",
  "ward": "港区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "東海道線",
     "京浜東北線",
     "山手線",
     "横須賀線"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "銀座線"
    ]
   },
   {
    "operator": "都営地下鉄",
    "lines": [
     "浅草線"
    ]
   },
   {
    "operator": "ゆりかもめ",
    "lines": [
     "ゆりかもめ（東京臨海新交通臨海線）"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "烏森通り",
   "第一京浜",
   "外堀通り",
   "昭和通り",
   "中央通り"
  ],
  "src": {
   "title": "新橋駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E6%96%B0%E6%A9%8B%E9%A7%85&oldid=111743844",
   "quote": "東京都港区新橋二丁目17 … 当駅には以下の4社・局の路線が乗り入れている。 … 線路名称上は東海道本線1路線のみであるが、運転系統としては以下の4系統が停車し"
  }
 },
 "shinagawa": {
  "address": "東京都港区高輪三丁目26-27",
  "ward": "港区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "東海道線",
     "京浜東北線",
     "山手線",
     "横須賀線"
    ]
   },
   {
    "operator": "JR東海",
    "lines": [
     "東海道新幹線"
    ]
   },
   {
    "operator": "京急電鉄",
    "lines": [
     "京急本線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "第一京浜"
  ],
  "src": {
   "title": "品川駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E5%93%81%E5%B7%9D%E9%A7%85&oldid=111806187",
   "quote": "東京都港区高輪三丁目26-27 … JR東日本の在来線各線（後述）、JR東海の東海道新幹線、京浜急行電鉄（京急電鉄）の本線が乗り入れる。 … 旅客列車の運転系統は次の4系統であり"
  }
 },
 "shinjuku": {
  "address": "東京都新宿区新宿三丁目38-1",
  "ward": "新宿区・渋谷区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線",
     "埼京線",
     "湘南新宿ライン",
     "中央線快速",
     "中央・総武線各駅停車"
    ]
   },
   {
    "operator": "京王電鉄",
    "lines": [
     "京王線",
     "京王新線"
    ]
   },
   {
    "operator": "小田急電鉄",
    "lines": [
     "小田原線"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "丸ノ内線"
    ]
   },
   {
    "operator": "都営地下鉄",
    "lines": [
     "新宿線",
     "大江戸線"
    ]
   }
  ],
  "transfer": [
   "西武新宿駅（西武新宿線）",
   "新宿西口駅（都営大江戸線）"
  ],
  "roads": [
   "甲州街道",
   "中央通り",
   "新宿通り"
  ],
  "src": {
   "title": "新宿駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E6%96%B0%E5%AE%BF%E9%A7%85&oldid=111745257",
   "quote": "東京都新宿区新宿三丁目38-1 … JR東日本・京王電鉄・小田急電鉄・東京メトロ・東京都交通局の5社局が乗り入れる巨大ターミナル駅である。 … 都営大江戸線のホームは渋谷区代々木に所在し"
  }
 },
 "sugamo": {
  "address": "東京都豊島区巣鴨一丁目16-1",
  "ward": "豊島区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線"
    ]
   },
   {
    "operator": "都営地下鉄",
    "lines": [
     "三田線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "白山通り"
  ],
  "src": {
   "title": "巣鴨駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E5%B7%A3%E9%B4%A8%E9%A7%85&oldid=110898926",
   "quote": "東京都豊島区巣鴨一丁目16-1 … JR東日本の山手線、都営地下鉄の三田線が乗り入れ、接続駅となっている。"
  }
 },
 "tabata": {
  "address": "東京都北区東田端一丁目17-1",
  "ward": "北区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "京浜東北線",
     "山手線"
    ]
   }
  ],
  "transfer": [],
  "roads": [],
  "src": {
   "title": "田端駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E7%94%B0%E7%AB%AF%E9%A7%85&oldid=111566707",
   "quote": "東京都北区東田端一丁目17-1 … 旅客線としては、旅客案内用の路線名における京浜東北線と山手線が乗り入れをしている。"
  }
 },
 "takadanobaba": {
  "address": "東京都新宿区高田馬場一丁目35-1",
  "ward": "新宿区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線"
    ]
   },
   {
    "operator": "西武鉄道",
    "lines": [
     "新宿線"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "東西線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "早稲田通り"
  ],
  "src": {
   "title": "高田馬場駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E9%AB%98%E7%94%B0%E9%A6%AC%E5%A0%B4%E9%A7%85&oldid=111566814",
   "quote": "東京都新宿区高田馬場一丁目35-1 … JR東日本の山手線、西武鉄道の新宿線、東京メトロの東西線が乗り入れ、接続駅となっている。"
  }
 },
 "tamachi": {
  "address": "東京都港区芝五丁目33-36",
  "ward": "港区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "京浜東北線",
     "山手線"
    ]
   }
  ],
  "transfer": [
   "三田駅（都営浅草線・三田線）"
  ],
  "roads": [
   "第一京浜",
   "日比谷通り"
  ],
  "src": {
   "title": "田町駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E7%94%B0%E7%94%BA%E9%A7%85&oldid=110537377",
   "quote": "東京都港区芝五丁目33-36 … 当駅には電車線を走る京浜東北線電車および山手線電車のみが停車し … 三田駅 … （都営地下鉄浅草線・三田線）"
  }
 },
 "uguisudani": {
  "address": "東京都台東区根岸一丁目4-1",
  "ward": "台東区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "京浜東北線",
     "山手線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "尾竹橋通り",
   "言問通り"
  ],
  "src": {
   "title": "鶯谷駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E9%B6%AF%E8%B0%B7%E9%A7%85&oldid=111063380",
   "quote": "東京都台東区根岸一丁目4-1 … 当駅には電車線を走る京浜東北線電車および山手線電車のみが停車し"
  }
 },
 "ueno": {
  "address": "東京都台東区上野七丁目1-1",
  "ward": "台東区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "東北新幹線",
     "上越新幹線",
     "北陸新幹線",
     "北海道新幹線",
     "山形新幹線",
     "秋田新幹線",
     "宇都宮線",
     "高崎線",
     "京浜東北線",
     "山手線",
     "常磐線",
     "上野東京ライン"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "銀座線",
     "日比谷線"
    ]
   }
  ],
  "transfer": [
   "京成上野駅（京成本線）"
  ],
  "roads": [
   "昭和通り",
   "浅草通り",
   "首都高速1号上野線",
   "中央通り"
  ],
  "src": {
   "title": "上野駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E4%B8%8A%E9%87%8E%E9%A7%85&oldid=111567029",
   "quote": "東京都台東区上野七丁目1-1 … 東北新幹線経由で上越新幹線、北陸新幹線、北海道新幹線、山形新幹線、秋田新幹線が乗り入れている。 … 東京メトロは銀座線と日比谷線の2路線が乗り入れている。"
  }
 },
 "yotsuya": {
  "address": "東京都新宿区四谷一丁目無番地",
  "ward": "新宿区・千代田区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "中央線快速",
     "中央・総武線各駅停車"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "丸ノ内線",
     "南北線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "新宿通り",
   "外堀通り"
  ],
  "src": {
   "title": "四ツ谷駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E5%9B%9B%E3%83%84%E8%B0%B7%E9%A7%85&oldid=111483311",
   "quote": "東京都新宿区四谷一丁目無番地 … 千代田区麹町六丁目1番地などにまたがり … 急行線を走る中央線快速電車および緩行線を走る中央・総武線各駅停車の2系統が停車する。 … 東京メトロは丸ノ内線と南北線の2路線が乗り入れ"
  }
 },
 "yurakucho": {
  "address": "東京都千代田区有楽町二丁目9-17",
  "ward": "千代田区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "京浜東北線",
     "山手線"
    ]
   },
   {
    "operator": "東京メトロ",
    "lines": [
     "有楽町線"
    ]
   }
  ],
  "transfer": [
   "日比谷駅（東京メトロ日比谷線・千代田線、都営三田線）"
  ],
  "roads": [
   "大名小路",
   "外堀通り",
   "晴海通り"
  ],
  "src": {
   "title": "有楽町駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E6%9C%89%E6%A5%BD%E7%94%BA%E9%A7%85&oldid=110936821",
   "quote": "東京都千代田区有楽町二丁目9-17 … JR東日本の各線（後述）と、東京メトロ有楽町線が乗り入れている。 … 運行系統上は京浜東北線および山手線の電車が停車し"
  }
 },
 "osaki": {
  "address": "東京都品川区大崎一丁目21-4",
  "ward": "品川区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線",
     "埼京線",
     "湘南新宿ライン",
     "相鉄線直通列車"
    ]
   },
   {
    "operator": "東京臨海高速鉄道",
    "lines": [
     "りんかい線"
    ]
   }
  ],
  "transfer": [],
  "roads": [
   "山手通り",
   "首都高速中央環状線"
  ],
  "src": {
   "title": "大崎駅 - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E5%A4%A7%E5%B4%8E%E9%A7%85&oldid=111579432",
   "quote": "東京都品川区大崎一丁目21-4 … JR東日本の各線（後述）と東京臨海高速鉄道のりんかい線が乗り入れている。 … 運転系統としては次の4系統が停車し"
  }
 },
 "otsuka": {
  "address": "東京都豊島区南大塚三丁目33-1",
  "ward": "豊島区",
  "lines": [
   {
    "operator": "JR東日本",
    "lines": [
     "山手線"
    ]
   }
  ],
  "transfer": [
   "大塚駅前停留場（都電荒川線〔東京さくらトラム〕）"
  ],
  "roads": [
   "宮仲公園通り",
   "プラタナス通り"
  ],
  "src": {
   "title": "大塚駅_(東京都) - Wikipedia",
   "url": "https://ja.wikipedia.org/w/index.php?title=%E5%A4%A7%E5%A1%9A%E9%A7%85_%28%E6%9D%B1%E4%BA%AC%E9%83%BD%29&oldid=111049997",
   "quote": "東京都豊島区南大塚三丁目33-1 … 大塚駅にJR東日本の山手線、大塚駅前停留所に東京都交通局の都電荒川線が乗り入れ、接続駅となっている。"
  }
 }
};

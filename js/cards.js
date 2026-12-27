// タグの一覧(しぼりこみ画面に、グループごとに並ぶ)
//   グループ: 種類・色・種族・コスト・効果
//   タグの id は一度付けたら変えないこと(カードの tags がこの id を使う)。
//   label は画面に表示する名前で、いつでも変えてよい。
// ここは仮のタグです。本物のタグに書き換えてください。
const TAG_GROUPS = [
  { id: 'type',   label: '種類',   tags: [{ id: 'type_ace', label: 'エーススペック' }, { id: 'type_anima', label: 'アニマ' }, { id: 'type_unit', label: 'ユニット' }, { id: 'type_spell', label: 'スペル' }, { id: 'type_support', label: 'サポート' }, { id: 'type_weapon', label: 'ウェポン' }, { id: 'type_token', label: 'トークン' }] },
  { id: 'color',  label: '色',     tags: [{ id: 'color_none', label: '無色' }, { id: 'color_white', label: '白' }, { id: 'color_black', label: '黒' }, { id: 'color_red', label: '赤' }, { id: 'color_blue', label: '青' }, { id: 'color_yellow', label: '黄' }, { id: 'color_green', label: '緑' }] },
  { id: 'race',   label: '種族',   tags: [{ id: 'race_human',  label: '人間' },  { id: 'race_knight', label: '騎士' }, { id: 'race_adventurer', label: '冒険者' }, { id: 'race_warrior', label: '戦士' }, { id: 'race_mage', label: '魔導士' }, { id: 'race_ghost', label: 'ゴースト' }, { id: 'race_vampire', label: '吸血鬼' }, { id: 'race_obsession', label: '愛執' }] },
  { id: 'cost',   label: 'コスト', tags: [{ id: 'cost_0', label: '0' }, { id: 'cost_1', label: '1' }, { id: 'cost_2', label: '2' }, { id: 'cost_3', label: '3' }, { id: 'cost_4', label: '4' }, { id: 'cost_5', label: '5' }, { id: 'cost_6plus', label: '6以上' }] },
  { id: 'effect', label: '効果',   tags: [{ id: 'effect_haste', label: '速効' }, { id: 'effect_guard', label: '守護' }, { id: 'effect_taunt', label: '挑発' }, { id: 'effect_snipe', label: '狙撃' }, { id: 'effect_chain', label: 'チェーン' }] }
];

// カードのデータ
//   id     : カードを見分けるための番号。一度付けたら変えないこと。
//            持っているカードやデッキの記録には、この id を使う。
//   number : 図鑑などに表示する順番(小さい順)。いつでも付け替えてよい。
//   name   : カードの名前
//   tags   : 付いているタグの id の一覧(TAG_GROUPS のタグ。複数付けてよい)
//   cost   : コスト(数字)。戦闘で使う。なければ仮のランダム値
//   atk    : ATK(数字)。戦闘で使う。なければ仮のランダム値
//   hp     : HP(数字)。戦闘で使う。なければ仮のランダム値
//   hit    : ヒット(数字)。なければ1
//   効果   : tags に effect_haste(速効: 召喚酔いを受けない) / effect_guard(守護: アタックラインにいる間、相手はライフにアタックできない) /
//            effect_taunt(挑発: アタックラインにいる間、相手はこのカード以外を攻撃対象にできない) / effect_snipe(狙撃: 相手のスタンバイラインのユニットにも攻撃できる。持っていないユニットは、スタンバイラインの相手ユニットを攻撃できない) を付ける
//   チェーン: スペルだけに付ける tags の effect_chain。アニマの上のチェーンゾーンに、裏向きで1枚だけセットできる(セットにも発動と同じコストを払う)。セット中は、相手のアタックに対して、コストなしで発動できる(効果は onCast)
//   text   : 能力の文章。絵がないときは、名前の下に文字で表示する
//   image  : 絵のファイル(例: 'images/cards/card_001.png')。できたらここに入れるだけで表示される
//   evolveFrom : エーススペックだけが持つ。進化前ユニットのカードid。デッキに最低1枚そのカードが必要
//   entrance : エーススペックだけが持つ。画面中央のアップ演出のあと、カードが実際に場に置かれたときに、カードの上に重ねる演出の名前。下の ACE_ENTRANCES にある名前(例: 'crestRise' = 紋章が浮かび上がる)
//   back   : アニマだけが持つ。裏(オリジン)の面の情報(name、weaponType、atkBonus、hitBonus、text)
//   trigger : true にすると、ライフトリガーを持つ(ライフが減って手札に入るとき、無償で発動するか、手札に加えるかを選べる)。効果の中身は、これから実装
//   castRequires : 使える条件(コストを払う前に確認する)。いまは { ace: true }(エーススペックが自分の場にいるときだけ使える)
//   onCast : スペル・サポートの効果(戦闘で動く)。{ draw: 枚数 } か { graveToMana: true }(墓地から1枚を選んで、レスト状態でマナゾーンに置く)か { reshuffleDraw: 枚数 }(手札をすべて山札に戻してシャッフルし、その枚数ドロー)か { compass: { look: 枚数 } }(山札の上から見て、1枚を手札へ、残りを山札の一番下へ)か { lookAdd: { look, race, max } }(山札の上から look 枚を見て、その種族のカードを max 枚まで手札に加え、残りを山札に戻してシャッフル)か { negateAttack: true }(チェーン専用: 相手のアタックを1度無効化する。アタックしたユニットはレストのまま)か { atkBuff: { amount, race, exceptType } }(自分の場のユニット1体を選んで、次の自分のターンまでATKを上げる)。手札から発動したときと、トリガーで無償発動したときに動く
//   ignoreFoeAbilities: true = このユニットのアタックは、常に相手の能力を受けない(チェーン・みちづれなど、アタックされたときの効果が働かない)(狂愛イリス)
//   enter  : 登場時の効果(戦闘で動く)。{ lover: true }(味方1体を愛人にして、ATK・HPを奪う。愛人のATKは0。どちらかが場を離れると、もう一方も離れる)/ { draw: 枚数 }(ドロー)/ { heal: 回復量 }(自分の場のユニット1体を選んで回復。最大HPまで)/ { search: 'type_spell' など }(山札から、そのタグのカードを1枚選んで手札に加え、山札をシャッフル)/ { healFull: 人数 }(自分の場のダメージを受けたユニットを、その人数まで全回復。対象が人数以下なら全員、多ければ自分で選ぶ)/ { summonRace, ... }(山札の上から見て召喚)。自分も相手も、場に出たときに発動する
//   onDestroy : 破壊されたときの効果(戦闘で動く)。いまは { toMana: true }(墓地へ行かず、レスト状態でマナゾーンに置かれる)だけ
//   hpBonus   : ウェポンだけが持つ。装備したユニットの最大HPが、この分だけ上がる(なければ0)
//   grantHaste: ウェポンだけが持つ。true なら、装備したユニットに速攻を与える(召喚したばかりでも、すぐにアタックできる)
//   equipRace : ウェポンだけが持つ。装備できる種族のタグid(例: 'race_knight')。未設定なら制限なし
//   lore      : エーススペックの「設定」(図鑑で見られる)。{ blessing: '天恵の名前', reward: 設定を初めて開いたときの夢晶石(任意), story: '詳細設定の文章', profile: [['項目','内容'], …](任意) }
//   pairEquip : ウェポンだけが持つ。true なら、2枚同時に発動して、2体のユニットに1枚ずつ装備する(エンゲージリング)
//   weaponType : エーススペックが装備できるオリジンの武器種(例: '剣')。アニマの back.weaponType と同じときだけ装備できる(どちらかが未設定なら制限なし)
// カードの一覧。新しいカードは、この配列の最後に { ... }, を足していきます。
//   id は一度付けたら変えないこと。カードを足すときは、まだ使っていない次の番号にします。
const CARDS = [
  { id: 'card_001', number: 1, name: '見習い兵士',
    tags: ['type_unit', 'color_none', 'race_human', 'race_knight', 'cost_1'],
    cost: 1, atk: 500, hp: 700,
    image: 'images/見習い兵士.png' },
  { id: 'card_002', number: 2, name: '書架を駆ける少女',
    tags: ['type_unit', 'color_blue', 'race_human', 'cost_2'],
    cost: 2, atk: 500, hp: 800,
    enter: { draw: 1 },
    text: '登場時、1枚ドローする。',
    image: 'images/書架を駆ける少女.png' },
  { id: 'card_003', number: 3, name: '王国の守護剣士',
    tags: ['type_unit', 'color_none', 'race_human', 'race_knight', 'cost_2'],
    cost: 2, atk: 900, hp: 1200,
    image: 'images/王国の守護剣士.png' },
  { id: 'card_004', number: 4, name: '鉄壁の番兵',
    tags: ['type_unit', 'color_none', 'race_human', 'race_knight', 'cost_3', 'effect_taunt'],
    cost: 3, atk: 800, hp: 2800,
    image: 'images/鉄壁の番兵.png' },
  { id: 'card_005', number: 5, name: '水鏡の精霊術師',
    tags: ['type_unit', 'color_blue', 'race_human', 'cost_4'],
    cost: 4, atk: 1600, hp: 1700,
    onDestroy: { toMana: true },
    text: '破壊されたとき、マナゾーンに置かれる。',
    image: 'images/水鏡の精霊術師.png' },
  { id: 'card_006', number: 6, name: '未完の英雄アルス',
    tags: ['type_unit', 'color_none', 'race_human', 'race_knight', 'cost_5'],
    cost: 5, atk: 1800, hp: 2000,
    image: 'images/未完の英雄アルス.png' },   // エーススペック「暁光の英雄アルス」の進化前ユニット
  { id: 'card_007', number: 7, name: '戦陣の華エステリア',
    tags: ['type_unit', 'color_none', 'race_human', 'race_knight', 'cost_6plus'],
    cost: 7, atk: 2800, hp: 4800,
    enter: { summonRace: 'race_knight', maxAtk: 2000, rested: true, look: 10 },
    text: '登場時、山札の上から10枚を見て、その中からATK2000以下の種族「騎士」を1枚まで選び、レスト状態で召喚してもよい。残りは山札に戻してシャッフルする。',
    image: 'images/戦陣の華エステリア.png' },
  { id: 'card_008', number: 8, name: '暁光の英雄アルス',
    tags: ['type_ace', 'color_none', 'race_human', 'race_knight', 'cost_6plus'],
    cost: 8, atk: 3500, hp: 5200, hit: 2,
    evolveFrom: 'card_006',
    atkPerOther: { race: 'race_human', per: 200 },
    weaponType: '剣',
    text: '「希望」自分の場にいる、このカード以外の人間ユニット1体につきATK+200。 ヒット2:このカードがライフに攻撃したときライフを2減らす。',
    image: 'images/暁光の英雄アルス.png',
    lore: { blessing: '先導', reward: 500, story: '王国最強の騎士として王国の民を守る者。その解釈は”人々を導く”こと。人々により光をもたらすその姿は、のちに英雄として語られるようになる。' },
    entrance: 'crestRise' },
  { id: 'card_009', number: 9, name: '創世の女神ルミナ',
    tags: ['type_anima', 'color_none'],
    atk: 3800, hp: 4600,
    back: { name: '黎明の剣アルヴェリア', weaponType: '剣', atkBonus: 2500, text: '装備時、ATK+2500。' } },
  // ---- スペル ----
  { id: 'card_010', number: 10, name: '知識の探求',
    tags: ['type_spell', 'color_none', 'cost_1'],
    cost: 1, trigger: true,
    onCast: { draw: 2 },
    text: '2枚ドローする。' },
  { id: 'card_011', number: 11, name: '運命の再編',
    tags: ['type_spell', 'color_blue', 'cost_3'],
    cost: 3,
    onCast: { reshuffleDraw: 5 },
    text: '手札をすべて山札に戻して、シャッフルして、5枚ドローする。' },
  { id: 'card_012', number: 12, name: '勇者の結束',
    tags: ['type_spell', 'color_none', 'cost_6plus'],
    cost: 10,
    castRequires: { ace: true },
    onCast: { atkBuff: { amount: 2000, race: 'race_human', exceptType: 'type_ace' } },
    text: 'エーススペックが場にいるときしか使えない。エーススペック以外の場にいる人間ユニット1体のATKを、次の自分のターンまで+2000する。' },
  { id: 'card_016', number: 16, name: '備えの一手',
    tags: ['type_spell', 'color_none', 'effect_chain', 'cost_1'],
    cost: 1,
    onCast: { draw: 1 },
    text: 'チェーン。1枚ドローする。' },
  // ---- サポート(いつもコスト0・1ターンに1枚まで) ----
  { id: 'card_013', number: 13, name: '運命の羅針盤',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { compass: { look: 2, shuffle: false } },   // shuffle: true にすると、戻したあとにシャッフルする(説明文は「一番下に置く」なので、いまは false)
    text: '山札の上から2枚を見て、1枚を手札に加え、もう1枚を山札の一番下に置く。' },
  { id: 'card_014', number: 14, name: '魔力回収の護符',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { graveToMana: true },
    text: '墓地から1枚をマナゾーンに置く。' },
  { id: 'card_017', number: 17, name: '闘志の角笛',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { turnAtk: { amount: 200 } },
    text: '自分のターン終了時まで、自分のユニット1体のATK+200。' },
  { id: 'card_018', number: 18, name: '英雄たちの道標',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { bounce: true },
    text: '自分の場のユニット1体を、手札に戻す。' },
  { id: 'card_019', number: 19, name: '再編の号令',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { shift: true },
    text: '自分の場のユニット1体を、アタックラインとスタンバイラインの間で移動させる(移動先にユニットがいたら、場所を入れ替える)。' },
  { id: 'card_020', number: 20, name: '生命還元',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { sacDraw: { draw: 3 } },
    text: '自分の場のユニット1体を破壊して、3枚ドローする。' },
  { id: 'card_021', number: 21, name: '知識の選別',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { trashDraw: { draw: 3 } },
    text: '手札から1枚を墓地に置いて、3枚ドローする。' },
  { id: 'card_022', number: 22, name: '生命の呼応',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { search: { type: 'type_unit', maxCost: 3 } },
    text: '山札からコスト3以下のユニットを1枚相手に公開して、手札に加える。' },
  { id: 'card_023', number: 23, name: '知識の追想',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { search: { type: 'type_spell', maxCost: 3 } },
    text: '山札からコスト3以下のスペルを1枚相手に公開して、手札に加える。' },
  { id: 'card_024', number: 24, name: '武器錬成',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { search: { type: 'type_weapon', maxCost: 3 } },
    text: '山札からコスト3以下のウェポンを1枚相手に公開して、手札に加える。' },
  { id: 'card_025', number: 25, name: '魔力の還流',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { manaSwap: true },
    text: '手札を1枚選び、マナゾーンの好きなカード1枚と交換する。' },
  { id: 'card_026', number: 26, name: '生命の泉',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0, heal: 300,
    text: '自分の場のユニット1体のHPを300回復する(最大HPは超えない)。' },
  { id: 'card_027', number: 27, name: '禁則の足枷',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { lockOpp: true },
    text: '相手のユニット1体を、次の相手のターン終了まで移動不可にする(スタンドフェイズの自主的な移動ができなくなるだけで、カード効果による移動はできる)。' },
  { id: 'card_028', number: 28, name: '生命転換',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { lifeSwap: true },
    text: '手札を1枚選び、ライフ1枚と入れ替える。' },
  { id: 'card_029', number: 29, name: 'クイックチャージ',
    tags: ['type_support', 'color_none', 'cost_0'],
    cost: 0,
    onCast: { quickCharge: true },
    text: 'このカードは使用するとマナゾーンにスタンド状態で置かれ、無色マナとして使える。このマナは、そのターンの終了時に墓地に置かれる。' },
  { id: 'card_030', number: 30, name: '新米冒険者',
    tags: ['type_unit', 'color_white', 'race_human', 'race_adventurer', 'race_warrior', 'cost_1'],
    cost: 1, atk: 700, hp: 500 },
  { id: 'card_031', number: 31, name: '新米白魔導士',
    tags: ['type_unit', 'color_white', 'race_human', 'race_adventurer', 'race_mage', 'cost_1'],
    cost: 1, atk: 200, hp: 700,
    enter: { heal: 500 },
    text: '登場時、自分の場のユニット1体のHPを500回復させる。' },
  { id: 'card_032', number: 32, name: '駆け出しの斥候',
    tags: ['type_unit', 'color_white', 'race_human', 'race_adventurer', 'race_warrior', 'cost_2', 'effect_haste'],
    cost: 2, atk: 700, hp: 400 },
  { id: 'card_033', number: 33, name: '怪しい魔法屋店主',
    tags: ['type_unit', 'color_white', 'race_human', 'cost_2'],
    cost: 2, atk: 500, hp: 1200,
    enter: { search: 'type_spell' },
    text: '登場時、山札から1枚スペルを手札に加え、山札をシャッフルする。' },
  { id: 'card_034', number: 34, name: '影の錬金術師',
    tags: ['type_unit', 'color_white', 'race_human', 'cost_3'],
    cost: 3, atk: 800, hp: 1900,
    enter: { search: 'type_weapon' },
    text: '登場時、山札から1枚ウェポンを手札に加え、山札をシャッフルする。' },
  { id: 'card_035', number: 35, name: '堅牢なる重戦士',
    tags: ['type_unit', 'color_white', 'race_human', 'race_adventurer', 'race_warrior', 'cost_5', 'effect_taunt'],
    cost: 5, atk: 1200, hp: 5800 },
  { id: 'card_036', number: 36, name: 'ギルドマスターバルド',
    tags: ['type_unit', 'color_white', 'race_human', 'race_adventurer', 'race_warrior', 'cost_6plus'],
    cost: 7, atk: 3000, hp: 4500, hit: 2,
    text: 'ヒット2:このカードがライフに攻撃したときライフを2減らす。' },
  { id: 'card_037', number: 37, name: '受付嬢の招集',
    tags: ['type_spell', 'color_white', 'cost_4'],
    cost: 4,
    onCast: { lookAdd: { look: 10, race: 'race_adventurer', max: 2 } },
    text: '山札の上から10枚を見て、その中から種族「冒険者」のカードを2枚まで手札に加えてもよい。そのあと、山札をシャッフルする。' },
  { id: 'card_038', number: 38, name: 'ヒール',
    tags: ['type_spell', 'color_white', 'cost_2'],
    cost: 2, heal: 500,
    text: '自分の場のユニット1体のHPを500回復する(最大HPは超えない)。' },
  { id: 'card_039', number: 39, name: '防護障壁',
    tags: ['type_spell', 'color_white', 'effect_chain', 'cost_3'],
    cost: 3,
    onCast: { negateAttack: true },
    text: 'チェーン。相手のアタックを1度無効化する。' },
  { id: 'card_040', number: 40, name: '希望の勇者ルーク',
    tags: ['type_unit', 'color_white', 'race_human', 'cost_5'],
    cost: 5, atk: 1500, hp: 2300,
    image: 'images/希望の勇者ルーク.png' },   // エーススペック「永劫の勇者ルーク」の進化前ユニット
  { id: 'card_041', number: 41, name: '永劫の勇者ルーク',
    tags: ['type_ace', 'color_white', 'race_human', 'cost_6plus'],
    cost: 8, atk: 3500, hp: 6000,
    evolveFrom: 'card_040',
    entrance: 'swordWings',   // 登場演出: 光の剣がカードに刺さる(ACE_ENTRANCES)
    passive: { allyDestroyedAtk: 300, halfHpHeal: 500 },   // 自分の場のユニットが破壊されるたびATK+300(ずっと) / HPが半分をきるたびHP+500(回復)
    text: '自分の場にいるユニットが破壊されるたび、自分のATK+300。自分のHPが半分をきるたび、自分のHP+500。',
    image: 'images/永劫の勇者ルーク.png',
    lore: { blessing: '灯火', story: '人々の希望を集め世界の光と平和のために戦う青年。その解釈は”希望を紡ぐ”こと。人々が抱く希望を受け取り、次の世代に紡いでいく。それが彼の考える勇者としての在り方である。' } },
  { id: 'card_042', number: 42, name: '挑発の鐘',
    tags: ['type_spell', 'color_white', 'cost_5'],
    cost: 5,
    onCast: { tauntSelect: true },   // 自分の場のユニット1体を選び、相手は次のターン、そのユニット以外に攻撃できなくなる(戦闘での動きは、これから実装)
    text: '自分のバトルゾーンのユニット1体を選ぶ。相手は次のターン、選ばれたそのユニット以外に攻撃ができなくなる。' },
  { id: 'card_047', number: 47, name: '盟友の守護騎士レオン',
    tags: ['type_unit', 'color_white', 'race_human', 'race_knight', 'cost_6plus', 'effect_taunt'],
    cost: 8, atk: 3200, hp: 7800 },
  { id: 'card_048', number: 48, name: '祝福の聖女フィオナ',
    tags: ['type_unit', 'color_white', 'race_human', 'cost_6plus'],
    cost: 8, atk: 1500, hp: 4500,
    enter: { healFull: 3 },
    text: '登場時、自分の場のユニット3体のHPを全回復させる。' },
  { id: 'card_049', number: 49, name: '紅蓮の魔導士フレア',
    tags: ['type_unit', 'color_white', 'race_human', 'race_mage', 'cost_6plus', 'effect_snipe'],
    cost: 9, atk: 6900, hp: 4100 },
  { id: 'card_050', number: 50, name: '深謀の斥候シエラ',
    tags: ['type_unit', 'color_white', 'race_human', 'cost_6plus', 'effect_haste'],
    cost: 7, atk: 5800, hp: 3300 },
  // エーススペック「紅に咲く狂愛イリス」(進化前は「一途な少女イリス」card_068)
  { id: 'card_073', number: 73, name: '紅に咲く狂愛イリス',
    tags: ['type_ace', 'color_black', 'race_human', 'race_obsession', 'cost_6plus'],   // 種族は進化前と同じにしている(仮。決まったら差し替える)
    cost: 8, atk: 4800, hp: 5200, hit: 2,
    evolveFrom: 'card_068',
    entrance: 'roseBloom',                // 登場演出: 赤い薔薇が開花する光のアニメ(ACE_ENTRANCES。images/魔法の赤い薔薇、開花アニメーション.gif)
    enter: { lover: true },               // 登場時: 味方ユニット1体を愛人にして、ATKとHPを奪う(愛人のATKは0)
    ignoreFoeAbilities: true,             // 常に相手の能力を受けない(アタックしたとき、相手のチェーンやみちづれなどが働かない)
    lore: { blessing: '離れぬ思い' },
    text: 'ヒット2。登場時、味方ユニット1体を「愛人」にする。愛人のATKとHPを奪って自分に加算し、愛人のATKは0になる(HPはそのまま)。愛人かこのカードのどちらかが場を離れると、もう一方も場を離れる。常に相手の能力を受けない。',
    image: 'images/紅に咲く狂愛イリス.png' },
  // ---- ウェポン ----
  { id: 'card_015', number: 15, name: 'ロングソード',
    tags: ['type_weapon', 'color_none', 'cost_2'],
    cost: 2, atkBonus: 800, equipRace: 'race_knight',
    text: '装備可能:騎士。装備時、ATK+800。' },
  // ウェポンの atkBonus を書かないと、仮にATK+1000になる。ATKが変わらないウェポンは atkBonus: 0 と書くこと
  { id: 'card_043', number: 43, name: '守護の大盾',
    tags: ['type_weapon', 'color_white', 'cost_4'],
    cost: 4, atkBonus: -500, hpBonus: 2000,
    text: '装備時、ATK-500、HP+2000。' },
  { id: 'card_044', number: 44, name: 'アタックパッチ',
    tags: ['type_weapon', 'color_white', 'cost_1'],
    cost: 1, atkBonus: 400,
    text: '装備時、ATK+400。' },
  { id: 'card_045', number: 45, name: 'ブロックパッチ',
    tags: ['type_weapon', 'color_white', 'cost_2'],
    cost: 2, atkBonus: 0, hpBonus: 400,
    text: '装備時、HP+400。' },
  { id: 'card_046', number: 46, name: 'スピードパッチ',
    tags: ['type_weapon', 'color_white', 'cost_2'],
    cost: 2, atkBonus: 0, grantHaste: true,
    text: '装備時、そのユニットに速攻を与える(装備したターンから、すぐにアタックできる)。' },
  // ---- 黒(第1弾) ----
  { id: 'card_051', number: 51, name: '夜更かしの魔女ルシェ',
    tags: ['type_unit', 'color_black', 'race_human', 'cost_2'],
    cost: 2, atk: 300, hp: 900,
    enter: { summonToken: { id: 'card_063', n: 1 } },
    text: '登場時、「影の使い魔」を場に1体召喚する。',
    image: 'images/夜更かしの魔女ルシェ.png' },
  { id: 'card_052', number: 52, name: 'まんまるゴースト',
    tags: ['type_unit', 'color_black', 'race_ghost', 'cost_2'],
    cost: 2, atk: 1000, hp: 1800,
    onDestroy: { summonToken: { id: 'card_063', n: 2 } },
    text: '退場時、場に「影の使い魔」を2体召喚する。',
    image: 'images/まんまるゴースト.png' },
  { id: 'card_053', number: 53, name: '冥灯の墓守',
    tags: ['type_unit', 'color_black', 'race_ghost', 'cost_3'],
    cost: 3, atk: 600, hp: 600,
    graveRacePer: { race: 'race_ghost', atk: 150, hp: 150 },   // 自分の墓地のゴースト1枚につき、ATK+150・HP+150(墓地の枚数に合わせて、いつも変わる)
    text: '自分の墓地にあるゴーストのカード1枚につき、ATK+150、HP+150する。',
    image: 'images/冥灯の墓守.png' },
  { id: 'card_054', number: 54, name: '墓標',
    tags: ['type_unit', 'color_black', 'race_ghost', 'cost_4', 'effect_taunt'],
    cost: 4, atk: 0, hp: 3500,
    endPhase: { graveToHand: 1 },
    text: '挑発。エンドフェイズ時、墓地から好きなカードを1枚、手札に加える。',
    image: 'images/墓標.png' },
  { id: 'card_055', number: 55, name: '呪縛の怨霊',
    tags: ['type_unit', 'color_black', 'race_ghost', 'cost_5'],
    cost: 5, atk: 500, hp: 500,
    enter: { curse: true },
    onDestroyedByUnit: { destroyAttacker: true },
    text: '登場時、次のうちどちらかを選ぶ。①相手の場のユニット1体を使用不可にする。②相手のマナゾーンから好きな2枚を使用不可にする。このカードが相手ユニットに破壊されたとき、破壊した相手ユニットをみちずれで破壊する。',
    image: 'images/呪縛の怨霊.png' },
  { id: 'card_056', number: 56, name: '霊装の魔女ルシェ',
    tags: ['type_unit', 'color_black', 'race_human', 'race_ghost', 'cost_6plus'],
    cost: 6, atk: 5000, hp: 8000,
    deckMax: 2,
    evolveUnit: { from: 'card_051', exile: { id: 'card_063', n: 5 } },
    enter: { destroyAtkMax: 3000 },
    text: 'このカードは、デッキに2枚までしか入れられない。墓地から「影の使い魔」を5体除外して、「夜更かしの魔女ルシェ」の上に重ねて進化召喚する。登場時、相手のATK3000以下のユニットを1体選び、破壊する。',
    image: 'images/霊装の魔女ルシェ.png' },
  { id: 'card_057', number: 57, name: '夜駆けの吸血鬼',
    tags: ['type_unit', 'color_black', 'race_vampire', 'cost_2', 'effect_haste'],
    cost: 2, atk: 800, hp: 300,
    text: '速攻。' },
  { id: 'card_058', number: 58, name: '紅血の吸血鬼',
    tags: ['type_unit', 'color_black', 'race_vampire', 'cost_3'],
    cost: 3, atk: 800, hp: 1900,
    lifesteal: true,
    text: '与えたダメージ分、HPを回復する。' },
  { id: 'card_059', number: 59, name: '血脈の操者',
    tags: ['type_unit', 'color_black', 'race_vampire', 'cost_3'],
    cost: 3, atk: 1100, hp: 1300,
    enter: { summonToken: { id: 'card_064', n: 1 } },
    text: '登場時、「血の眷属」を場に1体召喚する。' },
  { id: 'card_060', number: 60, name: '血染めの王',
    tags: ['type_unit', 'color_black', 'race_vampire', 'cost_4'],
    cost: 4, atk: 3500, hp: 4500,
    sacrifice: 2,
    text: '自分の場にあるユニット2体を生贄にして、召喚する。' },
  { id: 'card_061', number: 61, name: '血追いの狩人',
    tags: ['type_unit', 'color_black', 'race_vampire', 'cost_3'],
    cost: 3, atk: 1700, hp: 2400,
    sacrifice: 1, noLifeDamage: true, doubleVsDamaged: true,
    text: '自分の場にあるユニット1体を生贄にして、召喚する。このユニットは、ライフにダメージを与えられない。傷を負ったユニットをアタックすると、ダメージが2倍になる。' },
  { id: 'card_062', number: 62, name: '不滅の夜ヴァルシア',
    tags: ['type_unit', 'color_black', 'race_vampire', 'cost_5'],
    cost: 5, atk: 4000, hp: 3600,
    onDestroy: { surviveBySacrifice: 'race_vampire' },
    text: '破壊されたとき、このカード以外の場にいる「吸血鬼」を生贄にして、場にとどまる。' },
  // ---- 黒のスペル ----
  { id: 'card_065', number: 65, name: '影の呼び鈴',
    tags: ['type_spell', 'color_black', 'cost_2'],
    cost: 2,
    onCast: { summonToken: { id: 'card_063', n: 2 } },   // 「影の使い魔」(card_063)を2体、場に召喚する
    text: '「影の使い魔」を2体、場に召喚する。' },
  { id: 'card_066', number: 66, name: '怨嗟の波動',
    tags: ['type_spell', 'color_black', 'cost_2'],
    cost: 2,
    onCast: { allDamage: 200 },   // 敵味方問わず、場のユニット全体に200ダメージ(戦闘での動きは、これから実装)
    text: '敵味方問わず、全体に200ダメージを与える。' },
  { id: 'card_067', number: 67, name: '影の奪還',
    tags: ['type_spell', 'color_black', 'cost_3'],
    cost: 3,
    onCast: { manaToGraveThenGraveToHand: { mana: 1, take: 3 } },   // マナ1枚を墓地に送り、墓地から3枚を選んで手札に加える(戦闘での動きは、これから実装)
    text: 'マナ1枚を墓地に送り、墓地から3枚を手札に加える。' },
  { id: 'card_074', number: 74, name: '行き過ぎた愛',
    tags: ['type_spell', 'color_black', 'cost_9'],
    cost: 9,
    onCast: { inheritAbilities: true },   // 自分の場のユニット1体を破壊し、破壊したユニットの持つ能力を、自分の場のユニット1体に引き継ぐ(効果キーワード・退場時・エンドフェイズ時などを、場にいる間ずっと。登場時の効果と生贄は引き継がない)
    text: '自分の場のユニット1体を破壊し、破壊したユニットの持つ能力を、自分の場の別のユニット1体に引き継ぐ。(登場時の効果と生贄は引き継がない)' },
  { id: 'card_075', number: 75, name: 'エンゲージリング',
    tags: ['type_weapon', 'color_black', 'cost_6'],
    cost: 6, atkBonus: 3000, hpBonus: 3000, equipRace: 'race_obsession', deckMax: 2,
    pairEquip: true,   // 2枚同時に発動(コスト2枚分)して、自分の場の「愛執」2体に1枚ずつ装備する。片方が破壊されたら両方破壊(リングも墓地へ)。破壊以外で場を離れたら、離れた方はリングと一緒に手札に戻り、もう片方は破壊される
    text: 'このカードはデッキに2枚までしか入れられない。2枚同時に発動することで、自分の場の「愛執」2体に装備できる。装備した2体のATKとHPをそれぞれ3000アップ。どちらかが破壊されたとき、両方とも破壊される。破壊以外で場を離れた場合、このカードと装備したユニットは手札に戻る。' },
  // ---- 愛執(種族「愛執」。色は未設定のため、いまは無色) ----
  { id: 'card_068', number: 68, name: '一途な少女イリス',
    tags: ['type_unit', 'color_black', 'race_human', 'race_obsession', 'cost_5'],
    cost: 5, atk: 1200, hp: 2800,
    enter: { summonRace: 'race_obsession', raceName: '愛執', maxAtk: 99999, look: 10 },   // 登場時、山札の上から10枚を見て、その中の「愛執」を1体まで召喚してもよい(エステリアと同じ仕組み)
    text: '登場時、山札の上から10枚を見て、その中の種族「愛執」を1体まで召喚してもよい。残りは山札に戻してシャッフルする。',
    image: 'images/一途な少女イリス.png' },
  { id: 'card_069', number: 69, name: '溺愛の執着者',
    tags: ['type_unit', 'color_black', 'race_human', 'race_obsession', 'cost_2'],
    cost: 2, atk: 500, hp: 800,
    enter: { peekOppHand: true },   // 登場時、相手の手札をすべて見る(戦闘での動きは、これから実装)
    text: '登場時、相手の手札をすべて見る。',
    image: 'images/溺愛の執着者.png' },
  { id: 'card_070', number: 70, name: '献身の狂護者',
    tags: ['type_unit', 'color_black', 'race_human', 'race_obsession', 'cost_3', 'effect_taunt'],
    cost: 3, atk: 300, hp: 3500,
    image: 'images/献身の狂護者.png' },
  { id: 'card_071', number: 71, name: '恋慕の銃姫',
    tags: ['type_unit', 'color_black', 'race_human', 'race_obsession', 'cost_4', 'effect_snipe'],
    cost: 4, atk: 4000, hp: 2400,
    image: 'images/恋慕の銃姫.png' },
  // ---- トークン(デッキには入れられない・パックにも入らない) ----
  { id: 'card_063', number: 63, name: '影の使い魔',
    tags: ['type_token', 'color_black', 'race_ghost', 'cost_0'],
    cost: 0, atk: 500, hp: 300,
    trickster: true,
    text: '【いたずら】エンドフェイズ時、スタンド状態のときに使える。レスト状態にして、次の自分のスタンドフェイズまで「挑発」を得る。',
    image: 'images/影の使い魔.png' },
  { id: 'card_064', number: 64, name: '血の眷属',
    tags: ['type_token', 'color_black', 'race_vampire', 'cost_0'],
    cost: 0, atk: 300, hp: 800 },
];

// ショップで売る商品(汎用カードの欄に、上から順に並ぶ)
//   id    : 商品の id。一度付けたら変えないこと(購入済みの記録に使う)
//   price : 値段(石)
//   once  : true なら、1人1回しか買えない
//   recipe : true なら、構築済みデッキ。開けると、デッキのレシピ(この cards のとおりのデッキ)がバッグのデッキに残る
//   cards : 買うと手に入るカード。{ カードid: 枚数 } の形
const SHOP_ITEMS = [
  { id: 'starter_deck', name: 'スターターデッキ', image: 'images/starter-deck.png', price: 3000, once: true, recipe: true,
    
    // 中身は固定。ユニット・スペル・サポートは4枚ずつ、エーススペック・アニマは1枚ずつ、ウェポンは2枚(あとからカードを足しても増えない)
    cards: {
      card_001: 4, card_002: 4, card_003: 4, card_004: 4, card_005: 4, card_006: 4, card_007: 4,
      card_008: 1, card_009: 1,
      card_010: 4, card_011: 4, card_016: 4, card_013: 4, card_014: 4,
      card_015: 2 } }
];

// スリーブ(カードの背面の見た目)。ショップのスリーブの欄で売る。買うと、編成の「設定」で、編成ごとに選べる
//   id は一度付けたら変えないこと(購入済みの記録と、編成の設定に使う)。image は背面いっぱいに広げて表示する
const SLEEVES = [
  { id: 'sleeve_white', name: '基本白スリーブ', image: 'images/sleeve-white.png', price: 100 },
  { id: 'sleeve_black', name: '基本黒スリーブ', image: 'images/sleeve-black.png', price: 100 }
];

// ===== CPU戦 =====
// 強さ(reward: 勝ったときにもらえる夢晶石)
const CPU_LEVELS = [
  { id: 'one', name: 'Lv.1', no: 1, reward: 0 },
  { id: 'two', name: 'Lv.2', no: 2, reward: 0 },
  { id: 'three', name: 'Lv.3', no: 3, reward: 0 },
  { id: 'four', name: 'Lv.4', no: 4, reward: 0 },
  { id: 'five', name: 'Lv.5', no: 5, reward: 300 }
];
// CPUが使うデッキ(cards: { カードid: 枚数 }。通常50枚 + エーススペック1枚 + アニマ1枚 = 52枚)
// 新しいデッキは、この一覧に足すと、CPU戦の相手の選択肢とランダムに加わります。
const CPU_DECKS = [
  { id: 'cpu_starter', name: 'スターターデッキ', desc: 'ユニットを並べて攻める、基本のデッキ。', cards: SHOP_ITEMS.find(i => i.id === 'starter_deck').cards },
  // サーチ・ドロー・マナ加速・手札の入れ替えを組み合わせる、むずかしいCPU用のデッキ(「ランダム」で、むずかしいを選ぶと、このデッキになる)
  { id: 'cpu_combo', name: 'コンボデッキ', desc: 'サーチやマナ加速で手札を整える、技巧派のデッキ。', cards: {
    card_001: 4, card_002: 4, card_003: 4, card_004: 4, card_005: 4, card_006: 4, card_007: 4,
    card_008: 1, card_009: 1,
    card_010: 3, card_013: 4, card_014: 2, card_016: 2, card_021: 2, card_022: 3, card_015: 2, card_029: 4 } }
];

// 持っているカードの id の一覧(まだ誰も持っていないので空)
// 今後、Firebaseに保存した所持カードを読み込んでここに入れる予定
let ownedCardIds = [];

// カードパックの一覧(第1弾、第2弾…の順に左のボタンに並ぶ)
// 仮のパックです。本物のパックを追加するときは、この一覧を書き換えます。
//   第1弾: icon=左のボタンの絵、packImage/boxImage=右の宣伝画面の絵。selling を true にすると、買うボタンが押せるようになる(中身のカードが決まってから)
const PACKS = [];
for (let number = 1; number <= 10; number++) {
  PACKS.push({ number: number });
}
Object.assign(PACKS[0], {
  name: '第1弾',
  icon: 'images/パック第1弾表示.png',
  packImage: 'images/パック第1弾.png',
  boxImage: 'images/ボックス第1弾.png',
  boxIcon: 'images/ボックス第1弾表示.png',
  eyebrow: 'NIA OFFICIAL BOOSTER',
  en: 'FIRST COLLECTION',
  kind: 'ブースターパック',
  lines: ['新たな出会いが、物語を動かす。', 'まだ見ぬ仲間を、その手に。'],
  theme: 'はじまりの景色',
  selling: true
});

// 収録カード: カードに pack(弾の番号)が書いてあればその弾、書いていなければ第1弾に収録する
//   (第1弾の終了の指示が出るまでは、新しいカードは pack を書かずに、第1弾に入れる。第2弾に入れるカードだけ pack: 2 と書く)
CARDS.forEach(card => { if (!card.pack) card.pack = 1; });
const packCards = (number) => CARDS.filter(card => card.pack === number && !isTokenCard(card));   // トークンは、パックに入らない

// ===== パックの排出 =====
// レアリティは、カードごとに設定せず、種類とコストで決まる(エーススペック/アニマ=UR、それ以外はコスト: 0〜3=C、4〜5=R、6〜8=SR、9以上=SSR)
const RARITIES = ['C', 'R', 'SR', 'SSR', 'UR'];
function cardRarity(card) {
  if (card.tags.includes('type_ace') || card.tags.includes('type_anima')) return 'UR';
  const cost = card.cost || 0;
  return cost <= 3 ? 'C' : cost <= 5 ? 'R' : cost <= 8 ? 'SR' : 'SSR';
}
// 排出率(%)。slots 枚入り。rareSlot 枚目だけレア枠。毎回 godChance の確率でゴッドパック(全部の枠が god の確率になる)
const PACK_RULES = {
  size: 8, price: 300, boxPacks: 20, boxPrice: 6000,   // boxPacks: ボックス1つに入るパックの数 / boxPrice: ボックスの値段(夢晶石)
  rareSlot: 7,
  normal: { C: 50, R: 30, SR: 15, SSR: 4, UR: 1 },
  rare: { C: 0, R: 0, SR: 85, SSR: 10, UR: 5 },
  godChance: 0.1,
  god: { C: 0, R: 0, SR: 0, SSR: 60, UR: 40 }
};
// 確率の表から、レアリティを1つ選ぶ(完全にランダム)
function rollRarity(rates) {
  let r = Math.random() * RARITIES.reduce((n, k) => n + (rates[k] || 0), 0);
  for (const k of RARITIES) { r -= rates[k] || 0; if (r < 0 && (rates[k] || 0) > 0) return k; }
  return RARITIES.filter(k => rates[k] > 0).pop();
}
// パック1つを開ける。{ ids: 出た順のカードid, cards: {id: 枚数}, god: ゴッドパックか }
//   そのレアリティのカードがまだ1枚もないときは、1つ下のレアリティ(それもなければ上)から選ぶ
function rollPack(number) {
  const pool = packCards(number);
  const god = Math.random() * 100 < PACK_RULES.godChance;
  const ids = [];
  for (let slot = 1; slot <= PACK_RULES.size; slot++) {
    const rates = god ? PACK_RULES.god : (slot === PACK_RULES.rareSlot ? PACK_RULES.rare : PACK_RULES.normal);
    let at = RARITIES.indexOf(rollRarity(rates));
    let cands = [];
    for (let i = at; i >= 0 && !cands.length; i--) cands = pool.filter(c => cardRarity(c) === RARITIES[i]);
    for (let i = at + 1; i < RARITIES.length && !cands.length; i++) cands = pool.filter(c => cardRarity(c) === RARITIES[i]);
    ids.push(cands[Math.floor(Math.random() * cands.length)].id);
  }
  const cards = {};
  ids.forEach(id => { cards[id] = (cards[id] || 0) + 1; });
  return { ids, cards, god };
}

// ===== デッキの決まり =====
// 通常のカード50〜60枚 + エーススペック1枚 + アニマ1枚 = 52〜62枚。同名カードは4枚まで。
// デッキは、途中(52枚未満)でも保存できる。ただし、52〜62枚そろったデッキだけが、
// 「現在の編成」に選べて、マッチに行ける。
//   normalMin / normalMax : 通常のカードの、最少・最多の枚数
//   normalCount           : normalMax と同じ(lobby.js の、編集画面の枠の数・入れられる上限が、この名前を見ている)
const copyLimit = (card) => (card && card.deckMax) || DECK_RULES.maxCopies;   // 同名カードの上限(card.deckMax があればそれ)
const DECK_RULES = { normalMin: 50, normalMax: 60, aceCount: 1, animaCount: 1, maxCopies: 4 };
DECK_RULES.normalCount = DECK_RULES.normalMax;
const DECK_MIN = DECK_RULES.normalMin + DECK_RULES.aceCount + DECK_RULES.animaCount;   // 合計の最少(52枚)
const DECK_MAX = DECK_RULES.normalMax + DECK_RULES.aceCount + DECK_RULES.animaCount;   // 合計の最多(62枚)
const DECK_TOTAL = DECK_MAX;   // lobby.js の「○/62枚」の表示が、この名前を見ている(最多の枚数)

// デッキ(カードidの一覧)の中身を数える
function getDeckStatus(cardIds) {
  const ids = Array.isArray(cardIds) ? cardIds : [];
  let ace = 0, anima = 0, normal = 0, unknown = 0;
  let aceCard = null;
  const copies = {};
  ids.forEach(id => {
    const card = CARDS.find(c => c.id === id);
    if (!card) { unknown++; return; }
    if (card.tags.includes('type_ace')) { ace++; aceCard = card; return; }
    if (card.tags.includes('type_anima')) { anima++; return; }
    normal++;
    copies[id] = (copies[id] || 0) + 1;
  });
  const copiesOk = Object.keys(copies).every(id => copies[id] <= copyLimit(CARDS.find(c => c.id === id)));
  // エーススペックには「進化前ユニット」(evolveFrom)が決まっていて、そのカードがデッキに最低1枚は入っていないと完成しない
  const evolveCard = aceCard && aceCard.evolveFrom ? CARDS.find(c => c.id === aceCard.evolveFrom) : null;
  const evolveOk = !(aceCard && aceCard.evolveFrom) || !!copies[aceCard.evolveFrom];
  return {
    ace, anima, normal,
    evolveOk,
    evolveName: evolveCard ? evolveCard.name : '',
    total: ace + anima + normal,
    complete: unknown === 0 && copiesOk && evolveOk &&
      ace === DECK_RULES.aceCount && anima === DECK_RULES.animaCount &&
      normal >= DECK_RULES.normalMin && normal <= DECK_RULES.normalMax
  };
}

// マッチに行けるか: 現在の編成が52〜62枚そろっているかを調べる
// (本来は lobby.js の checkCurrentDeckReady。大きいファイルなので、枚数が「ちょうど52枚」から「52〜62枚」に変わった分を、ここから後付けで差し替えている。
//  lobby.js 側の checkCurrentDeckReady を直したときは、ここの差し替えを消すこと)
// 結果は { ok: true } または { ok: false, message: 画面に出す文 }
document.addEventListener('DOMContentLoaded', () => {
  if (typeof checkCurrentDeckReady !== 'function' || typeof deckName !== 'function') return;
  window.checkCurrentDeckReady = async function () {
    const deckId = await window.getCurrentDeckId();
    if (deckId === null) {
      return { ok: false, message: 'ログイン処理中です。少し待ってから、もう一度お試しください。' };
    }
    const status = getDeckStatus(await window.getDeck(deckId));
    if (status.complete) return { ok: true };
    if (!status.evolveOk && status.total >= DECK_MIN && status.total <= DECK_MAX) {
      return { ok: false, message: '現在の編成(' + deckName(deckId) + ')に、エーススペックの進化前ユニット「' + status.evolveName + '」が入っていません。' };
    }
    return {
      ok: false,
      message: '現在の編成(' + deckName(deckId) + ')が' + DECK_MIN + '〜' + DECK_MAX + '枚そろっていません。'
        + '(通常 ' + status.normal + '/' + DECK_RULES.normalMin + '〜' + DECK_RULES.normalMax
        + '、エーススペック ' + status.ace + '/' + DECK_RULES.aceCount
        + '、アニマ ' + status.anima + '/' + DECK_RULES.animaCount + ')'
        + '「編成」でデッキを完成させてください。'
    };
  };
});

// カードの種類を返す: 'ace'(エーススペック) / 'anima'(アニマ) / 'normal'(ユニット・スペル・サポート・ウェポン)
// トークン: 効果などで場に出るカード。デッキには入れられない(パックにも入らない)
function isTokenCard(card) {
  return !!card && (card.tags || []).includes('type_token');
}

function getCardType(card) {
  if (card.tags.includes('type_ace')) return 'ace';
  if (card.tags.includes('type_anima')) return 'anima';
  return 'normal';
}

// 鍛冶屋に置ける設備(slot: wall=壁のスペース / floor=床のスペース)
const SMITH_FIXTURES = [
  { id: 'shelf_sword', name: '剣の棚', slot: 'wall' },
  { id: 'shelf_staff', name: '杖の棚', slot: 'wall' },
  { id: 'shelf_gun', name: '銃の棚', slot: 'wall' },
  { id: 'barrel_basic', name: '樽', slot: 'floor', note: '安い商品をまとめて入れられる' }
];
const SMITH_SLOTS = [
  { id: 'wall1', slot: 'wall' }, { id: 'wall2', slot: 'wall' }, { id: 'barrel1', slot: 'floor' }
];

// ===== カードの絵(CARDS の image)を画面に出す =====
// image があるカードは、図鑑・バッグ・開封結果・デッキ編集(左右)・拡大表示で、番号の代わりに絵を貼る。
// image がないカードは、これまでどおりの表示のまま。
// (表示のコードは lobby.js にあるが、大きいファイルなので、ここから後付けで絵を差し込んでいる)
function applyCardArt(el, card, show) {
  if (!el) return;
  const on = !!(show && card && card.image);
  el.classList.toggle('has-art', on);
  el.style.background = on ? 'url("' + encodeURI(card.image) + '") center / 100% 100% no-repeat' : '';
}

// 一覧(図鑑・バッグ・開封結果・デッキ編集の右)と、デッキ編集の左の枠にある、持っているカードの面に絵を貼る
function decorateCardArt(root) {
  const paint = (face, nameEl) => {
    if (!face || !nameEl || face.classList.contains('has-art')) return;
    const card = CARDS.find(c => c.name === nameEl.textContent);
    if (!card || !card.image) return;
    Array.from(face.childNodes).forEach(node => { if (node.nodeType === Node.TEXT_NODE) node.remove(); });   // 番号の文字を消す(「×4」などの枚数の表示は残す)
    applyCardArt(face, card, true);
  };
  root.querySelectorAll('.zukan-item').forEach(item => paint(item.querySelector('.card-face.owned'), item.querySelector('.zukan-name')));
  root.querySelectorAll('.deck-slot.filled').forEach(slot => paint(slot.querySelector('.deck-slot-frame'), slot.querySelector('.deck-slot-name')));
}

document.addEventListener('DOMContentLoaded', () => {
  // 一覧が作り直されるたびに、絵を貼り直す
  ['zukanList', 'ownedCardList', 'bagItems', 'openResultList', 'deckEditDeckArea'].forEach(id => {
    const root = document.getElementById(id);
    if (!root) return;
    new MutationObserver(() => decorateCardArt(root)).observe(root, { childList: true, subtree: true });
  });
  // 拡大表示(カードをクリックしたとき)。絵があるカードは、絵に名前・効果が描いてあるので、下の名前と効果の文字も消す
  if (typeof window.openCardZoom === 'function') {
    const originalZoom = window.openCardZoom;
    window.openCardZoom = function (card, opts) {
      originalZoom.apply(this, arguments);
      const owned = !!(opts && opts.reveal) || (typeof isCardOwned === 'function' && isCardOwned(card));
      const front = document.getElementById('zoomFront');
      applyCardArt(front, card, owned);
      if (front && owned && card.image) front.textContent = '';
      const hideCaption = !!(owned && card.image && !card.back);   // 裏面があるカード(アニマ)は、裏の名前を見られるように残す
      ['zoomName', 'zoomText'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = hideCaption ? 'none' : '';
      });
    };
  }
});

// ===== 戦闘画面の見た目の上書き =====
// (本来は css/style.css に書く内容。大きいファイルなので、ここから後付けで上書きしている。
//  style.css 側の該当の行を直したときは、ここの同じ行を消すこと)
//   .bf-hit  : 場のカードのヒット数(⚔1など)は、カードの右下に出す
//   絵のあるカード(battle.js が has-image を付ける): 絵にコスト・番号・名前・効果が描いてあるので、
//     左上のコストの丸・番号・名前・能力の文字(.bf-card-text)・効果の小さなラベル(.bf-kw)は出さない。絵のないカードは、そのまま出す
//   絵のあるカードの枠線: 絵に枠が描いてあるので、画面側の枠線・背景色・光は消す。角の丸みは、絵の角(幅の約6%)に合わせる
//   .usable : ゲーム中に使えるカード(下の updateUsableCards が付ける)だけ、絵の形に沿った金色の枠線を出す
{
  const style = document.createElement('style');
  style.textContent = `
.bf-hit { left: auto; right: 0.2cqw; }
.has-image .bf-cost,
.has-image .bf-hand-number, .has-image .bf-hand-name,
.has-image .bf-anima-number, .has-image .bf-anima-name,
.has-image .bf-card-text, .has-image .bf-kw { display: none; }

.bf-hand-card.has-image, .bf-slot.filled.has-image, .bf-cast-card.has-image, .bf-fly > div.has-image, .drag-ghost.has-image, .bf-mana-card.has-image { border: 0; background-color: transparent; border-radius: 6.2% / 4.4%; }
.bf-slot.filled.has-image:not(.has-weapon):not(.drop-target):not(.block-candidate) { box-shadow: none; }
.card-face.has-art, .deck-slot.filled .deck-slot-frame.has-art, .zoom-face.has-art { border: 0; border-radius: 6.2% / 4.4%; }

.bf-hand-card.has-image.usable, .bf-slot.filled.has-image.usable {
  outline: 0.25cqw solid #f4d99a; outline-offset: 0;
  filter: drop-shadow(0 0 0.5cqw rgba(244, 217, 154, 0.85));
}
`;
  document.head.appendChild(style);
}

// ===== 戦闘画面で、battle.js が絵を付けないカードにも絵を付ける =====
//   ・山札から手札へ飛んでくるカード(.bf-fly-front)
//   ・手札からドラッグ中についてくるカード(.drag-ghost)
//   ・マナゾーンのカード(.bf-mana-card): 番号の文字の代わりに絵を貼る(番号は data-card-number に控えておく)
function paintBattleArt() {
  const stage = document.getElementById('battleStage');
  if (!stage) return;
  const byName = (el) => {
    const nameEl = el.querySelector('.bf-hand-name, .bf-anima-name');
    return nameEl ? CARDS.find(c => c.name === nameEl.textContent) : null;
  };
  stage.querySelectorAll('.bf-fly-front:not(.has-image), .drag-ghost[data-from~="has-image"]:not(.has-image)').forEach(el => {
    const card = byName(el);
    if (!card || !card.image) return;
    el.style.backgroundImage = 'url("' + encodeURI(card.image) + '")';
    el.style.backgroundSize = 'cover';
    el.classList.add('has-image');
  });
  stage.querySelectorAll('.bf-mana-card:not(.has-image)').forEach(el => {
    const number = el.dataset.cardNumber || el.textContent;
    const card = CARDS.find(c => String(c.number) === number);
    if (!card || !card.image) return;
    el.dataset.cardNumber = number;
    el.textContent = '';
    el.style.backgroundImage = 'url("' + encodeURI(card.image) + '")';
    el.style.backgroundSize = 'cover';
    el.classList.add('has-image');
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const stage = document.getElementById('battleStage');
  if (stage) new MutationObserver(paintBattleArt).observe(stage, { childList: true, subtree: true });
});

// ===== ゲーム中に「使えるカード」を調べて、絵のあるカードに usable を付ける =====
// (戦闘のルールは battle.js の中にあって外から呼べないので、画面に出ている状態から調べている。だいたいの判定)
//   手札   : 自分のターンのメインフェイズで、封印されておらず、レストのマナでコストが払える(色の条件も見る)
//   場     : 自分のターンのアタックフェイズで、アタックラインにいて、レストでも召喚酔いでもない
function updateUsableCards() {
  const bar = document.getElementById('bfPhase');
  const note = document.getElementById('bfPhaseNote');
  const current = document.querySelector('#bfPhaseList span.current');
  const gameOn = !!bar && !bar.classList.contains('hidden');
  const myTurn = gameOn && !!note && note.textContent.indexOf('相手のターン') !== 0;
  const phase = myTurn && current ? current.dataset.phase : '';
  const setUsable = (el, on) => { if (el.classList.contains('usable') !== on) el.classList.toggle('usable', on); };
  const colorsOf = (card) => (card.tags || []).filter(t => t.indexOf('color_') === 0 && t !== 'color_none');

  // レスト中で、まだコストに使っていないマナ(絵のあるマナは、番号を data-card-number に控えてある)
  const rested = Array.from(document.querySelectorAll('#bfMana .bf-mana-card.tapped:not(.locked)'))
    .map(el => CARDS.find(c => String(c.number) === (el.dataset.cardNumber || el.textContent)))
    .filter(Boolean);

  document.querySelectorAll('#bfHand .bf-hand-card.has-image').forEach(el => {
    let ok = false;
    if (phase === 'main' && !el.classList.contains('sealed')) {
      const nameEl = el.querySelector('.bf-hand-name');
      const costEl = el.querySelector('.bf-cost');
      const card = nameEl ? CARDS.find(c => c.name === nameEl.textContent) : null;
      const cost = costEl ? Number(costEl.textContent) : NaN;
      if (card && !isNaN(cost)) {
        const colors = colorsOf(card);
        ok = rested.length >= cost && (!colors.length || rested.some(m => colorsOf(m).some(c => colors.includes(c))));
      }
    }
    setUsable(el, ok);
  });

  document.querySelectorAll('#bfAttack .bf-slot.filled.has-image').forEach(el => {
    setUsable(el, phase === 'attack' && !el.classList.contains('rested') && !el.classList.contains('sick'));
  });
  // アタックライン以外(スタンバイライン)には付けない
  document.querySelectorAll('#bfStandby .bf-slot.filled.usable').forEach(el => setUsable(el, false));
}

document.addEventListener('DOMContentLoaded', () => {
  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; updateUsableCards(); });
  };
  ['bfHand', 'bfMana', 'bfAttack', 'bfStandby', 'bfPhase'].forEach(id => {
    const root = document.getElementById(id);
    if (!root) return;
    new MutationObserver(schedule).observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  });
});

// 画像がまだないカードの面は、カードの色(tags の color_*)で塗り分ける。css の .cc-none / .cc-white / .cc-black / .cc-red / .cc-blue / .cc-yellow / .cc-green
// 画像があるカードは絵が面になるので、色のクラスは付けない
function paintCard(el, card) {
  [...el.classList].filter(c => c.indexOf('cc-') === 0).forEach(c => el.classList.remove(c));
  if (!el || !card || card.image) return;
  const t = (card.tags || []).find(x => x.indexOf('color_') === 0) || 'color_none';
  el.classList.add('cc-' + t.slice(6));
}

// ===== エーススペックが場に置かれたときの、カードごとの追加演出 =====
// 画面中央のアップ演出(battle.js の aceCutin)が終わって、カードが実際に場に置かれたときに、そのカードの上に重ねて出す演出。
// CARDS の entrance に、ここの名前を書くと、そのカードを場に出したときに動く(自分も相手も)。
// 新しいエーススペックの演出は、ここに名前をつけて足す。
//   play(stage, cx, cy, unit): stage=バトル画面全体 / cx, cy=カードの中心の位置(stage の中のpx。カードが降りて着く先の位置) / unit=場のカード1枚の大きさ(px。大きさは、これを基準にする)
//   動き始めは、カードが場に降り始めてすぐ(約0.1秒)。演出の部品は、終わると自分で消える。

// 紋章の絵(透明な背景の png)。画面に出す前に読み込んでおく。まだ読み込めていない・ファイルがないときは、演出を出さない
const aceCrestImages = {};
function loadAceCrest(src) {
  if (!aceCrestImages[src]) {
    const img = new Image();
    img.src = encodeURI(src);
    aceCrestImages[src] = img;
  }
  return aceCrestImages[src];
}
loadAceCrest('images/アルス紋章.png');

// 紋章が、光りながら、ゆっくり浮かび上がる。
//   1. 後ろにほのかな光がにじみ、紋章がすこし回りながら、ぼやけた状態から、はっきりと浮かび上がる(カードが場に着くころに、はっきりする)
//   2. 浮かび切ったところで、ひときわ強く光り、光の輪がやわらかく広がる(光の粒がふわっと立ちのぼる)
//   3. 光がおさまりながら、すっと消えて、カードの絵が見える(全部で約1.15秒)
function playCrest(stage, cx, cy, unit, src, tone) {
  const img = loadAceCrest(src);
  if (!img.complete || !img.naturalWidth) return;
  const S = unit * 1.7;   // 紋章の大きさ(カードより、すこし大きい)
  const T = 1150;         // 全体の長さ(ms)
  const rgb = tone || '255,110,85';   // 光の色(赤)
  const layer = document.createElement('div');
  layer.className = 'bf-ace-emblem';
  layer.style.cssText = 'position:absolute;left:' + cx + 'px;top:' + cy + 'px;width:0;height:0;z-index:85;pointer-events:none;';
  const c = 'translate(-50%,-50%)';   // 部品の中心を、原点(カードの中心)に合わせる
  const part = (css) => {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;opacity:0;' + css;   // 動き出すまでは見えない
    layer.appendChild(d);
    return d;
  };
  const crestCss = 'width:' + S + 'px;height:' + S + 'px;background:url("' + encodeURI(src) + '") center / contain no-repeat;';
  const glowOf = (blur, alpha) => 'drop-shadow(0 0 ' + (S * blur) + 'px rgba(' + rgb + ',' + alpha + '))';

  // 後ろの、ほのかな光
  const halo = part('width:' + (S * 1.5) + 'px;height:' + (S * 1.5) + 'px;border-radius:50%;background:radial-gradient(circle,rgba(' + rgb + ',.7) 0,rgba(' + rgb + ',.3) 35%,rgba(' + rgb + ',0) 70%);');
  halo.animate([
    { transform: c + ' scale(.5)', opacity: 0 },
    { transform: c + ' scale(1)', opacity: 1, offset: 0.38 },
    { transform: c + ' scale(1.2)', opacity: 0.8, offset: 0.7 },
    { transform: c + ' scale(1.5)', opacity: 0 }
  ], { duration: T, easing: 'ease-out', fill: 'forwards' });

  // 紋章の、にじむ光(同じ絵を、ぼかして明るく重ねる。強く光る瞬間だけ見える)
  const bloom = part(crestCss + 'mix-blend-mode:screen;');
  bloom.animate([
    { transform: c + ' scale(.62) rotate(-16deg)', opacity: 0, filter: 'blur(' + (S * 0.05) + 'px) brightness(1.6)' },
    { transform: c + ' scale(1) rotate(0deg)', opacity: 0.1, filter: 'blur(' + (S * 0.04) + 'px) brightness(1.6)', offset: 0.35 },
    { transform: c + ' scale(1.05) rotate(0deg)', opacity: 0.95, filter: 'blur(' + (S * 0.05) + 'px) brightness(2)', offset: 0.55 },
    { transform: c + ' scale(1) rotate(0deg)', opacity: 0.25, filter: 'blur(' + (S * 0.04) + 'px) brightness(1.6)', offset: 0.72 },
    { transform: c + ' scale(1.12) rotate(0deg)', opacity: 0, filter: 'blur(' + (S * 0.05) + 'px) brightness(1.6)' }
  ], { duration: T, easing: 'ease-in-out', fill: 'forwards' });

  // 紋章の本体
  const crest = part(crestCss);
  crest.animate([
    { transform: c + ' scale(.62) rotate(-16deg)', opacity: 0, filter: 'blur(' + (S * 0.04) + 'px) ' + glowOf(0.02, 0) + ' brightness(1)' },
    { transform: c + ' scale(1) rotate(0deg)', opacity: 1, filter: 'blur(0px) ' + glowOf(0.05, 0.95) + ' brightness(1.15)', offset: 0.35 },
    { transform: c + ' scale(1.04) rotate(0deg)', opacity: 1, filter: 'blur(0px) ' + glowOf(0.14, 1) + ' brightness(1.6)', offset: 0.55 },
    { transform: c + ' scale(1) rotate(0deg)', opacity: 1, filter: 'blur(0px) ' + glowOf(0.07, 0.95) + ' brightness(1.1)', offset: 0.72 },
    { transform: c + ' scale(1.12) rotate(0deg)', opacity: 0, filter: 'blur(' + (S * 0.02) + 'px) ' + glowOf(0.1, 0) + ' brightness(1)' }
  ], { duration: T, easing: 'ease-in-out', fill: 'forwards' });

  // ひときわ強く光る瞬間に、光の輪が、やわらかく広がる
  const ring = part('width:' + (S * 0.9) + 'px;height:' + (S * 0.9) + 'px;border-radius:50%;border:' + Math.max(2, S * 0.012) + 'px solid rgba(255,190,160,.8);box-shadow:0 0 ' + (S * 0.08) + 'px rgba(' + rgb + ',.8),inset 0 0 ' + (S * 0.06) + 'px rgba(' + rgb + ',.6);');
  ring.animate([
    { transform: c + ' scale(.6)', opacity: 0.8 },
    { transform: c + ' scale(1.9)', opacity: 0 }
  ], { delay: T * 0.5, duration: 700, easing: 'ease-out', fill: 'forwards' });

  // 光の粒が、ふわっと立ちのぼる
  for (let i = 0; i < 12; i++) {
    const size = Math.max(2, S * (0.012 + (i % 3) * 0.006));
    const x = (((i * 37) % 100) / 100 - 0.5) * S * 0.7;
    const y = (((i * 53) % 100) / 100 - 0.2) * S * 0.4;
    const mote = part('width:' + size + 'px;height:' + size + 'px;border-radius:50%;background:rgb(255,200,170);box-shadow:0 0 ' + (size * 3) + 'px rgba(' + rgb + ',.9);');
    mote.animate([
      { transform: c + ' translate(' + x + 'px,' + y + 'px)', opacity: 0 },
      { transform: c + ' translate(' + x + 'px,' + (y - S * 0.15) + 'px)', opacity: 0.9, offset: 0.4 },
      { transform: c + ' translate(' + (x * 1.1) + 'px,' + (y - S * (0.35 + (i % 4) * 0.05)) + 'px)', opacity: 0 }
    ], { delay: T * 0.3 + i * 40, duration: 800, easing: 'ease-out', fill: 'forwards' });
  }

  stage.appendChild(layer);
  setTimeout(() => layer.remove(), T + 700);
}

// 光の羽(左の羽)。根元は右端の中央で、羽根が左へ扇のように広がる。右の羽は、これを左右反転して使う
function lightWingSvg(id) {
  const root = { x: 192, y: 130 };
  const feather = (len, w, ang, op, fill) =>
    '<path transform="translate(' + root.x + ' ' + root.y + ') rotate(' + ang.toFixed(1) + ')" opacity="' + op + '" fill="' + fill + '" stroke="rgba(255,244,190,0.95)" stroke-width="1.4" stroke-linejoin="round" d="M0 0 C' +
    w.toFixed(1) + ' ' + (-len * 0.2).toFixed(1) + ' ' + (w * 0.9).toFixed(1) + ' ' + (-len * 0.75).toFixed(1) + ' 0 ' + (-len).toFixed(1) + ' C' +
    (-w * 0.9).toFixed(1) + ' ' + (-len * 0.75).toFixed(1) + ' ' + (-w).toFixed(1) + ' ' + (-len * 0.2).toFixed(1) + ' 0 0Z"/>';
  let outer = '', inner = '';
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);                       // 0(上)〜1(下)
    const ang = -28 - t * 124;                   // 上向き 〜 下向き(左側へ扇状)
    const len = 132 - Math.abs(t - 0.38) * 85;   // 真ん中あたりが、いちばん長い
    const w = 20 - Math.abs(t - 0.4) * 7;
    outer += feather(len, w, ang, 0.9, 'url(#lwg' + id + ')');
    inner += feather(len * 0.6, w * 0.85, ang + 5, 0.85, 'url(#lwh' + id + ')');
  }
  return '<svg viewBox="0 0 200 260" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;display:block;overflow:visible"><defs>' +
    '<linearGradient id="lwg' + id + '" gradientUnits="userSpaceOnUse" x1="192" y1="0" x2="20" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#fff1b8"/><stop offset="1" stop-color="#ffdd77" stop-opacity="0.8"/></linearGradient>' +
    '<linearGradient id="lwh' + id + '" gradientUnits="userSpaceOnUse" x1="192" y1="0" x2="80" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ffe591"/></linearGradient>' +
    '</defs>' + outer + inner + '</svg>';
}
loadAceCrest('images/光の剣.png');

// 光の剣がカードに突き刺さり、光の羽が、カードを包むように纏う(全部で約2.1秒)
//   1. 光の剣が上から落ちて、カードの中心に突き刺さる(衝撃の輪と火花、カードが一瞬光る)
//   2. 光の羽が、カードの左右に大きく広がる
//   3. 羽が前へ閉じて、カードを包むように纏い、金色の光がカードにとどまって、すっと消える
function playSwordWings(stage, cx, cy, unit) {
  const img = loadAceCrest('images/光の剣.png');
  if (!img.complete || !img.naturalWidth) return;
  const U = unit;                     // カードの長いほうの辺(px)
  const halfW = U * 0.36;             // カードの横幅の半分
  const layer = document.createElement('div');
  layer.className = 'bf-ace-emblem';
  layer.style.cssText = 'position:absolute;left:' + cx + 'px;top:' + cy + 'px;width:0;height:0;z-index:85;pointer-events:none;perspective:' + (U * 7) + 'px;';
  const c = 'translate(-50%,-50%)';
  const part = (css, host) => {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;opacity:0;' + css;
    (host || layer).appendChild(d);
    return d;
  };
  const impactY = U * 0.16;           // 剣先が刺さる位置(カードの中心より、すこし下)
  // カードのまわりの光
  const aura = part('width:' + (halfW * 2) + 'px;height:' + U + 'px;border-radius:' + (U * 0.06) + 'px;box-shadow:0 0 ' + (U * 0.3) + 'px ' + (U * 0.1) + 'px rgba(255,224,130,.9), inset 0 0 ' + (U * 0.2) + 'px rgba(255,240,180,.7);');
  // 光の剣(剣先を下にして、先端がカードに刺さる)
  const H = U * 1.9, Wd = H * 2 / 3;
  const sword = part('width:' + Wd + 'px;height:' + H + 'px;background:url("' + encodeURI('images/光の剣.png') + '") center / contain no-repeat;filter:drop-shadow(0 0 ' + (U * 0.08) + 'px rgba(255,214,90,.95)) drop-shadow(0 0 ' + (U * 0.2) + 'px rgba(255,240,170,.7));');
  const sw = (y, extra) => 'translate(-50%,-100%) translateY(' + (impactY + y) + 'px)' + (extra || '');
  // 衝撃の輪
  const ring = part('width:' + (U * 0.7) + 'px;height:' + (U * 0.7) + 'px;border-radius:50%;border:' + Math.max(2, U * 0.03) + 'px solid rgba(255,235,160,.95);box-shadow:0 0 ' + (U * 0.14) + 'px rgba(255,220,120,.9), inset 0 0 ' + (U * 0.14) + 'px rgba(255,220,120,.8);');
  stage.appendChild(layer);

  const T0 = 0;                       // ① 剣が落ちる(0.32秒)
  sword.animate([
    { transform: sw(-U * 2.4, ' scale(1.3)'), opacity: 0 },
    { transform: sw(U * 0.05), opacity: 1, offset: 0.85 },
    { transform: sw(0), opacity: 1 }
  ], { delay: T0, duration: 320, easing: 'cubic-bezier(0.55, 0, 1, 0.7)', fill: 'forwards' });
  const tImpact = T0 + 320;           // 刺さった瞬間
  sword.animate([{ filter: 'brightness(2.2) drop-shadow(0 0 ' + (U * 0.1) + 'px #fff)' }, { filter: 'brightness(1)' }], { delay: tImpact, duration: 420 });
  aura.animate([{ transform: c + ' scale(1.06)', opacity: 1 }, { transform: c + ' scale(1)', opacity: 0.4 }], { delay: tImpact, duration: 600, fill: 'forwards' });
  ring.animate([{ transform: 'translate(-50%,-50%) translateY(' + impactY + 'px) scale(.2)', opacity: 1 }, { transform: 'translate(-50%,-50%) translateY(' + impactY + 'px) scale(3.2)', opacity: 0 }], { delay: tImpact, duration: 600, easing: 'ease-out', fill: 'forwards' });
  for (let i = 0; i < 14; i++) {      // 火花
    const size = Math.max(2, U * (0.025 + (i % 3) * 0.012));
    const spark = part('width:' + size + 'px;height:' + size + 'px;border-radius:50%;background:radial-gradient(#fff,rgba(255,220,120,.9) 55%,transparent 70%);box-shadow:0 0 ' + (size * 3) + 'px rgba(255,214,90,.9);');
    const a = (Math.PI * 2 * i) / 14 + (i % 5) * 0.07, d = U * (0.4 + (i % 4) * 0.18);
    spark.animate([
      { transform: c + ' translateY(' + impactY + 'px) scale(1.3)', opacity: 1 },
      { transform: c + ' translate(' + (Math.cos(a) * d) + 'px,' + (impactY + Math.sin(a) * d * 0.8) + 'px) scale(.2)', opacity: 0 }
    ], { delay: tImpact, duration: 520 + (i % 4) * 90, easing: 'ease-out', fill: 'forwards' });
  }
  const tWrap = tImpact + 300;        // 光がカードにとどまって、すっと消える(羽の演出はなし)
  aura.animate([{ transform: c + ' scale(1.08)', opacity: 1 }, { transform: c + ' scale(1)', opacity: 0.7 }, { opacity: 0 }], { delay: tWrap + 450, duration: 700, fill: 'forwards' });
  sword.animate([{ opacity: 1 }, { opacity: 0 }], { delay: tWrap + 600, duration: 450, fill: 'forwards' });
  setTimeout(() => layer.remove(), tWrap + 1300);
}

// ===== GIFアニメの登場演出 =====
// 黒い背景のGIFを、黒が透けるように(mix-blend-mode: screen)カードの上に重ねて、1回だけ再生する。
// GIFは「ずっとくり返す」設定なので、毎回、読み込んだデータから新しい URL を作って、最初のコマから始めて、終わったら消す。
// (同じ URL の GIF を何度も出すと、コマの位置がそろってしまって、途中から始まることがあるため)
// ファイルがまだない・読み込めないときは、何も出さない(ゲームは止まらない)。
const gifEffectBlobs = {};
function loadGifEffect(src) {
  if (!gifEffectBlobs[src]) {
    gifEffectBlobs[src] = fetch(encodeURI(src))
      .then(r => (r.ok ? r.blob() : null))
      .catch(() => null)
      .then(blob => { if (!blob) delete gifEffectBlobs[src]; return blob; });   // 失敗したら、次のときにもう一度読み込む
  }
  return gifEffectBlobs[src];
}
loadGifEffect('images/魔法の赤い薔薇、開花アニメーション.gif');

// GIFの再生を速くする(各コマの表示時間を、speed 倍の速さに書き換える)。
// GIFは、コマごとの表示時間(100分の1秒の単位)をファイルの中に持っているので、その数字だけを書き換える。絵の部分は変えない。
// (ブラウザは 20ms より短い時間を 100ms に直してしまうので、書き換えた後の時間は 2 以上にしてある)
function speedUpGif(buffer, speed) {
  const bytes = new Uint8Array(buffer.slice(0));
  for (let i = 0; i < bytes.length - 7; i++) {
    // コマの表示時間のブロック: 21 F9 04 [フラグ] [時間 下位] [時間 上位] [透明色] 00
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xF9 && bytes[i + 2] === 0x04 && bytes[i + 7] === 0x00) {
      const delay = bytes[i + 4] | (bytes[i + 5] << 8);
      const faster = Math.max(2, Math.round(delay / speed));
      bytes[i + 4] = faster & 0xff;
      bytes[i + 5] = (faster >> 8) & 0xff;
      i += 7;
    }
  }
  return bytes;
}

//   opts.scale   : GIFの横幅(カード1枚の長いほうの辺の何倍か。光が広がるので、カードより大きめ)
//   opts.aspect  : 縦÷横
//   opts.duration: 画面に出している時間(ms)
//   opts.speed   : GIFの再生の速さ(2 なら2倍速。省略すると、もとのGIFのまま)
//   opts.filter  : 色の調整(CSS の filter。例: 'saturate(1.8) brightness(0.85)' で、色を濃く・暗めにする)
function playGifEffect(stage, cx, cy, unit, src, opts) {
  loadGifEffect(src).then(async blob => {
    if (!blob) return;
    const o = opts || {};
    let use = blob;
    if (o.speed && o.speed !== 1) {
      try { use = new Blob([speedUpGif(await blob.arrayBuffer(), o.speed)], { type: 'image/gif' }); } catch (e) { use = blob; }   // 書き換えに失敗したら、もとの速さで出す
    }
    const W = unit * (o.scale || 3.4);
    const H = W * (o.aspect || 388 / 435);
    const T = o.duration || 1980;
    const url = URL.createObjectURL(use);
    const img = document.createElement('img');
    img.src = url;
    img.style.cssText = 'position:absolute;left:' + cx + 'px;top:' + cy + 'px;width:' + W + 'px;height:' + H + 'px;transform:translate(-50%,-50%);z-index:85;pointer-events:none;mix-blend-mode:screen;opacity:0;' + (o.filter ? 'filter:' + o.filter + ';' : '');
    stage.appendChild(img);
    img.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: T + 100, fill: 'forwards' });
    setTimeout(() => { img.remove(); URL.revokeObjectURL(url); }, T + 150);
  });
}

const ACE_ENTRANCES = {
  // 紅に咲く狂愛イリス: 赤い薔薇が開花する光のアニメ(images/魔法の赤い薔薇、開花アニメーション.gif)
  //   もとのGIFは約2秒 → 2倍速にして約1秒。大きさは、カードの2.2倍。色は、濃く(saturate)・すこし暗め(brightness)にしている。
  roseBloom(stage, cx, cy, unit) { playGifEffect(stage, cx, cy, unit, 'images/魔法の赤い薔薇、開花アニメーション.gif', { scale: 2.2, aspect: 388 / 435, duration: 990, speed: 2, filter: 'saturate(1.9) contrast(1.15) brightness(0.85)' }); },
  // 永劫の勇者ルーク: 光の剣(images/光の剣.png)がカードに突き刺さる
  swordWings(stage, cx, cy, unit) { playSwordWings(stage, cx, cy, unit); },
  // 暁光の英雄アルス: 赤い四方向の星の紋章(images/アルス紋章.png)が、光りながら浮かび上がる
  crestRise(stage, cx, cy, unit) { playCrest(stage, cx, cy, unit, 'images/アルス紋章.png', '255,110,85'); }
};

// カードが場に降りてくる途中でも、降りて着いたあとの位置と大きさを測る(降りるアニメーションを、いっとき最後まで進めて、元に戻す)
function measureSettled(el) {
  const anims = el.getAnimations ? el.getAnimations() : [];
  const saved = anims.map(a => a.currentTime);
  anims.forEach(a => { try { a.currentTime = a.effect.getComputedTiming().endTime; } catch (e) { /* 測れなければ、いまの位置のまま */ } });
  const rect = el.getBoundingClientRect();
  anims.forEach((a, i) => { try { a.currentTime = saved[i]; } catch (e) { /* そのまま */ } });
  return rect;
}

document.addEventListener('DOMContentLoaded', () => {
  const stage = document.getElementById('battleStage');
  if (!stage) return;
  // 場にカードが置かれたとき(battle.js が、置いた直後のカードに summoning-ace(自分の進化召喚)か summoning(相手)を付ける)、
  // そのカードに entrance があれば、カードが降り始めてすぐに、追加演出を重ねる
  new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
    if (!(node instanceof HTMLElement) || !node.matches('.bf-slot.filled.summoning-ace, .bf-slot.filled.summoning') || node.dataset.noEntrance) return;   // ウェポン・オリジンの装備で、描き直しただけのときは出さない
    const nameEl = node.querySelector('.bf-anima-name');
    const card = nameEl ? CARDS.find(c => c.name === nameEl.textContent) : null;
    const play = card && ACE_ENTRANCES[card.entrance];
    if (!play) return;
    const box = node.parentElement, zone = node.dataset.zone, index = node.dataset.index;
    setTimeout(() => {
      // 場は何度も描き直されるので、その場所のカードを探し直して、位置を測る
      const slot = box && box.querySelector('.bf-slot.filled[data-zone="' + zone + '"][data-index="' + index + '"]');
      if (!slot) return;
      const r = measureSettled(slot), s = stage.getBoundingClientRect();
      play(stage, r.left + r.width / 2 - s.left, r.top + r.height / 2 - s.top, Math.max(r.width, r.height));   // レスト(横向き)のときも、長いほうをカードの大きさにする
    }, 100);
  }))).observe(stage, { childList: true, subtree: true });
});


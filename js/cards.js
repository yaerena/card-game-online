// タグの一覧(しぼりこみ画面に、グループごとに並ぶ)
//   グループ: 種類・色・種族・コスト・効果
//   タグの id は一度付けたら変えないこと(カードの tags がこの id を使う)。
//   label は画面に表示する名前で、いつでも変えてよい。
// ここは仮のタグです。本物のタグに書き換えてください。
const TAG_GROUPS = [
  { id: 'type',   label: '種類',   tags: [{ id: 'type_ace', label: 'エーススペック' }, { id: 'type_anima', label: 'アニマ' }, { id: 'type_unit', label: 'ユニット' }, { id: 'type_spell', label: 'スペル' }, { id: 'type_support', label: 'サポート' }, { id: 'type_weapon', label: 'ウェポン' }] },
  { id: 'color',  label: '色',     tags: [{ id: 'color_none', label: '無色' }, { id: 'color_white', label: '白' }, { id: 'color_black', label: '黒' }, { id: 'color_red', label: '赤' }, { id: 'color_blue', label: '青' }, { id: 'color_yellow', label: '黄' }, { id: 'color_green', label: '緑' }] },
  { id: 'race',   label: '種族',   tags: [{ id: 'race_human',  label: '人間' },  { id: 'race_knight', label: '騎士' }] },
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
//   entrance : エーススペックだけが持つ。画面中央のアップ演出のあと、カードが実際に場に置かれたときに、カードの上に重ねる演出の名前。下の ACE_ENTRANCES にある名前(例: 'swordShield' = 剣と盾が交差する)
//   back   : アニマだけが持つ。裏(オリジン)の面の情報(name、weaponType、atkBonus、hitBonus、text)
//   trigger : true にすると、ライフトリガーを持つ(ライフが減って手札に入るとき、無償で発動するか、手札に加えるかを選べる)。効果の中身は、これから実装
//   castRequires : 使える条件(コストを払う前に確認する)。いまは { ace: true }(エーススペックが自分の場にいるときだけ使える)
//   onCast : スペル・サポートの効果(戦闘で動く)。{ draw: 枚数 } か { graveToMana: true }(墓地から1枚を選んで、レスト状態でマナゾーンに置く)か { reshuffleDraw: 枚数 }(手札をすべて山札に戻してシャッフルし、その枚数ドロー)か { compass: { look: 枚数 } }(山札の上から見て、1枚を手札へ、残りを山札の一番下へ)か { atkBuff: { amount, race, exceptType } }(自分の場のユニット1体を選んで、次の自分のターンまでATKを上げる)。手札から発動したときと、トリガーで無償発動したときに動く
//   enter  : 登場時の効果(戦闘で動く)。いまは { draw: 枚数 } だけ。自分も相手も、場に出たときに発動する
//   onDestroy : 破壊されたときの効果(戦闘で動く)。いまは { toMana: true }(墓地へ行かず、レスト状態でマナゾーンに置かれる)だけ
//   equipRace : ウェポンだけが持つ。装備できる種族のタグid(例: 'race_knight')。未設定なら制限なし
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
    cost: 2, atk: 900, hp: 1200 },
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
    entrance: 'swordShield' },
  { id: 'card_009', number: 9, name: '創世の女神ルミナ',
    tags: ['type_anima', 'color_none'],
    atk: 3800, hp: 4600,
    back: { name: '聖剣エクスカリバー', weaponType: '剣', atkBonus: 2500, text: '装備時、ATK+2500。' } },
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
    cost: 7,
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
  // ---- ウェポン ----
  { id: 'card_015', number: 15, name: 'ロングソード',
    tags: ['type_weapon', 'color_none', 'cost_2'],
    cost: 2, atkBonus: 800, equipRace: 'race_knight',
    text: '装備可能:騎士。装備時、ATK+800。' }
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
  { id: 'easy', name: 'かんたん', reward: 50 },
  { id: 'normal', name: 'ふつう', reward: 100 },
  { id: 'hard', name: 'むずかしい', reward: 300 }
];
// CPUが使うデッキ(cards: { カードid: 枚数 }。通常50枚 + エーススペック1枚 + アニマ1枚 = 52枚)
// 新しいデッキは、この一覧に足すと、CPU戦の相手の選択肢とランダムに加わります。
const CPU_DECKS = [
  { id: 'cpu_starter', name: 'スターターデッキ', cards: SHOP_ITEMS.find(i => i.id === 'starter_deck').cards }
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
const packCards = (number) => CARDS.filter(card => card.pack === number);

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
  size: 8, price: 300, boxPacks: 10,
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
// 通常のカード50枚 + エーススペック1枚 + アニマ1枚 = 52枚。同名カードは4枚まで。
// デッキは、途中(52枚未満)でも保存できる。ただし、52枚そろったデッキだけが、
// 「現在の編成」に選べて、マッチに行ける。
const DECK_RULES = { normalCount: 50, aceCount: 1, animaCount: 1, maxCopies: 4 };
const DECK_TOTAL = DECK_RULES.normalCount + DECK_RULES.aceCount + DECK_RULES.animaCount;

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
  const copiesOk = Object.values(copies).every(n => n <= DECK_RULES.maxCopies);
  // エーススペックには「進化前ユニット」(evolveFrom)が決まっていて、そのカードがデッキに最低1枚は入っていないと完成しない
  const evolveCard = aceCard && aceCard.evolveFrom ? CARDS.find(c => c.id === aceCard.evolveFrom) : null;
  const evolveOk = !(aceCard && aceCard.evolveFrom) || !!copies[aceCard.evolveFrom];
  return {
    ace, anima, normal,
    evolveOk,
    evolveName: evolveCard ? evolveCard.name : '',
    total: ace + anima + normal,
    complete: unknown === 0 && copiesOk && evolveOk &&
      ace === DECK_RULES.aceCount && anima === DECK_RULES.animaCount && normal === DECK_RULES.normalCount
  };
}

// カードの種類を返す: 'ace'(エーススペック) / 'anima'(アニマ) / 'normal'(ユニット・スペル・サポート・ウェポン)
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
// 画面中央のアップ演出(battle.js の aceCutin)が終わって、カードが実際に場に降りて着いたときに、そのカードの上に重ねて出す演出。
// CARDS の entrance に、ここの名前を書くと、そのカードを場に出したときに動く(自分も相手も)。
// 新しいエーススペックの演出は、ここに名前をつけて足す。
//   play(stage, cx, cy, unit): stage=バトル画面全体 / cx, cy=カードの中心の位置(stage の中のpx) / unit=場のカード1枚の大きさ(px。大きさは、これを基準にする)
//   動き始めは、カードが場に着いた(約0.4秒)ころ。演出の部品は、終わると自分で消える。
const ACE_ENTRANCES = {
  // 剣と盾が交差する: 剣が斜めに突き立ち、盾が上から落ちて重なる。ぶつかった所に、閃光・衝撃の輪・火花が広がり、そのあと、すっと消える
  swordShield(stage, cx, cy, unit) {
    const U = unit;
    const gold = '<linearGradient id="aceGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset=".5" stop-color="#e0b445"/><stop offset="1" stop-color="#a67816"/></linearGradient>';
    const swordSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 400" style="display:block;width:' + (U * 0.42) + 'px;height:' + (U * 1.68) + 'px">' +
      '<defs><linearGradient id="aceBlade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9fb2cc"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#aebdd3"/></linearGradient>' + gold + '</defs>' +
      '<polygon points="50,2 63,44 63,262 37,262 37,44" fill="url(#aceBlade)" stroke="#7d8da8" stroke-width="2"/>' +
      '<line x1="50" y1="34" x2="50" y2="254" stroke="#8ea0bd" stroke-width="3"/>' +
      '<rect x="12" y="262" width="76" height="20" rx="8" fill="url(#aceGold)" stroke="#7a560f" stroke-width="2"/>' +
      '<circle cx="12" cy="272" r="7" fill="url(#aceGold)" stroke="#7a560f" stroke-width="2"/><circle cx="88" cy="272" r="7" fill="url(#aceGold)" stroke="#7a560f" stroke-width="2"/>' +
      '<rect x="43" y="282" width="14" height="62" rx="3" fill="#5a2a2a" stroke="#2a1010" stroke-width="2"/>' +
      '<path d="M43 296H57M43 310H57M43 324H57" stroke="#d9b45a" stroke-width="2"/>' +
      '<circle cx="50" cy="356" r="13" fill="url(#aceGold)" stroke="#7a560f" stroke-width="2"/><circle cx="50" cy="356" r="5" fill="#d33"/></svg>';
    const shieldPath = 'M100 6L190 34V118C190 176 150 212 100 236C50 212 10 176 10 118V34Z';
    const shieldSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240" style="display:block;width:' + (U * 1.0) + 'px;height:' + (U * 1.2) + 'px">' +
      '<defs><linearGradient id="aceShield" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3c6fc4"/><stop offset="1" stop-color="#16346e"/></linearGradient>' + gold + '</defs>' +
      '<path d="' + shieldPath + '" fill="url(#aceShield)" stroke="url(#aceGold)" stroke-width="10" stroke-linejoin="round"/>' +
      '<path d="' + shieldPath + '" transform="translate(100 120) scale(.82) translate(-100 -120)" fill="none" stroke="#f9e6a8" stroke-width="3"/>' +
      '<polygon points="100,50 112,100 162,112 112,124 100,174 88,124 38,112 88,100" fill="url(#aceGold)" stroke="#7a560f" stroke-width="2"/>' +
      '<circle cx="100" cy="112" r="13" fill="#fff6d0" stroke="#c9952b" stroke-width="2"/></svg>';

    // stage の上に、カードの中心を原点にした層を重ねる(カードやボードの動き・傾きとは別に、画面にまっすぐ出す)
    const layer = document.createElement('div');
    layer.className = 'bf-ace-emblem';
    layer.style.cssText = 'position:absolute;left:' + cx + 'px;top:' + cy + 'px;width:0;height:0;z-index:85;pointer-events:none;';
    const c = 'translate(-50%,-50%)';   // 部品の中心を、原点(カードの中心)に合わせる
    const part = (html, css) => {
      const d = document.createElement('div');
      d.style.cssText = 'position:absolute;left:0;top:0;opacity:0;' + css;   // 動き出すまでは見えない
      d.innerHTML = html;
      layer.appendChild(d);
      return d;
    };
    const glow = 'drop-shadow(0 0 ' + (U * 0.06) + 'px rgba(255,233,168,0.8))';
    const sword = part(swordSvg, 'filter:' + glow + ';');
    const shield = part(shieldSvg, 'filter:' + glow + ';');
    const IMPACT = 240;   // 剣と盾がぶつかる時刻(ms)

    // 剣: 左下から、刃の向きに沿って、すっと突き立つ(右上向きの斜め)
    sword.animate([
      { transform: c + ' translate(' + (-U * 1.1) + 'px,' + (U * 1.1) + 'px) rotate(45deg)', opacity: 0 },
      { transform: c + ' rotate(45deg)', opacity: 1 }
    ], { duration: 200, easing: 'cubic-bezier(.15,.8,.3,1)', fill: 'forwards' });
    // 盾: 上から落ちて、剣の上に重なる
    shield.animate([
      { transform: c + ' translateY(' + (-U * 1.6) + 'px) scale(1.5)', opacity: 0, easing: 'ease-in' },
      { transform: c + ' scale(0.95)', opacity: 1, offset: 0.8, easing: 'ease-out' },
      { transform: c + ' scale(1)', opacity: 1 }
    ], { delay: 60, duration: 240, fill: 'forwards' });
    // ぶつかった瞬間: 光る
    [sword, shield].forEach(el => el.animate([
      { filter: 'brightness(2.2) drop-shadow(0 0 ' + (U * 0.2) + 'px #fff3c4)' },
      { filter: 'brightness(1) ' + glow }
    ], { delay: IMPACT, duration: 450, easing: 'ease-out' }));

    // 閃光
    const flash = part('', 'width:' + (U * 2.2) + 'px;height:' + (U * 2.2) + 'px;border-radius:50%;background:radial-gradient(circle,#fff 0,rgba(255,236,170,.9) 25%,rgba(255,200,80,0) 70%);');
    flash.animate([{ transform: c + ' scale(.2)', opacity: 0.95 }, { transform: c + ' scale(1.3)', opacity: 0 }], { delay: IMPACT, duration: 420, easing: 'ease-out', fill: 'forwards' });
    // 衝撃の輪
    const ring = part('', 'width:' + (U * 1.2) + 'px;height:' + (U * 1.2) + 'px;border-radius:50%;border:' + Math.max(2, U * 0.05) + 'px solid #fff3c4;box-shadow:0 0 ' + (U * 0.2) + 'px #ffd36b,inset 0 0 ' + (U * 0.15) + 'px #ffd36b;');
    ring.animate([{ transform: c + ' scale(.25)', opacity: 1 }, { transform: c + ' scale(2.4)', opacity: 0 }], { delay: IMPACT, duration: 620, easing: 'ease-out', fill: 'forwards' });
    // 火花
    for (let i = 0; i < 14; i++) {
      const angle = i * (360 / 14) + (i % 2 ? 6 : -4);
      const reach = U * (1.1 + (i % 3) * 0.25);
      const spark = part('', 'width:' + Math.max(2, U * 0.05) + 'px;height:' + (U * 0.3) + 'px;border-radius:99px;background:linear-gradient(#fff,#ffd36b);');
      spark.animate([
        { transform: c + ' rotate(' + angle + 'deg) translateY(' + (-U * 0.5) + 'px)', opacity: 1 },
        { transform: c + ' rotate(' + angle + 'deg) translateY(' + (-reach) + 'px) scaleY(.3)', opacity: 0 }
      ], { delay: IMPACT, duration: 520, easing: 'ease-out', fill: 'forwards' });
    }
    // しばらく見せたら、カードの絵が見えるように消えて、層ごと取り除く
    const fade = layer.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 900, duration: 320, fill: 'forwards' });
    fade.finished.then(() => layer.remove(), () => layer.remove());
    stage.appendChild(layer);
  }
};

document.addEventListener('DOMContentLoaded', () => {
  const stage = document.getElementById('battleStage');
  if (!stage) return;
  // 場にカードが置かれたとき(battle.js が、置いた直後のカードに summoning-ace(自分の進化召喚)か summoning(相手)を付ける)、
  // そのカードに entrance があれば、場にカードが降りて着いたころに、追加演出を重ねる
  new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
    if (!(node instanceof HTMLElement) || !node.matches('.bf-slot.filled.summoning-ace, .bf-slot.filled.summoning')) return;
    const nameEl = node.querySelector('.bf-anima-name');
    const card = nameEl ? CARDS.find(c => c.name === nameEl.textContent) : null;
    const play = card && ACE_ENTRANCES[card.entrance];
    if (!play) return;
    const box = node.parentElement, zone = node.dataset.zone, index = node.dataset.index;
    setTimeout(() => {
      // 場は何度も描き直されるので、その場所のカードを探し直して、位置を測る
      const slot = box && box.querySelector('.bf-slot.filled[data-zone="' + zone + '"][data-index="' + index + '"]');
      if (!slot) return;
      const r = slot.getBoundingClientRect(), s = stage.getBoundingClientRect();
      play(stage, r.left + r.width / 2 - s.left, r.top + r.height / 2 - s.top, Math.max(r.width, r.height));   // レスト(横向き)のときも、長いほうをカードの大きさにする
    }, 380);
  }))).observe(stage, { childList: true, subtree: true });
});

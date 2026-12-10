// タグの一覧(しぼりこみ画面に、グループごとに並ぶ)
//   グループ: 種類・色・種族・コスト・効果
//   タグの id は一度付けたら変えないこと(カードの tags がこの id を使う)。
//   label は画面に表示する名前で、いつでも変えてよい。
// ここは仮のタグです。本物のタグに書き換えてください。
const TAG_GROUPS = [
  { id: 'type',   label: '種類',   tags: [{ id: 'type_ace', label: 'エーススペック' }, { id: 'type_anima', label: 'アニマ' }, { id: 'type_unit', label: 'ユニット' }, { id: 'type_spell', label: 'スペル' }, { id: 'type_support', label: 'サポート' }, { id: 'type_weapon', label: 'ウェポン' }] },
  { id: 'color',  label: '色',     tags: [{ id: 'color_none', label: '無色' }, { id: 'color_white', label: '白' }, { id: 'color_black', label: '黒' }, { id: 'color_red', label: '赤' }, { id: 'color_blue', label: '青' }, { id: 'color_yellow', label: '黄' }, { id: 'color_green', label: '緑' }] },
  { id: 'race',   label: '種族',   tags: [{ id: 'race_1',   label: '種族1' },   { id: 'race_2',   label: '種族2' },   { id: 'race_3',   label: '種族3' }] },
  { id: 'cost',   label: 'コスト', tags: [{ id: 'cost_1', label: '1' }, { id: 'cost_2', label: '2' }, { id: 'cost_3', label: '3' }, { id: 'cost_4', label: '4' }, { id: 'cost_5', label: '5' }, { id: 'cost_6plus', label: '6以上' }] },
  { id: 'effect', label: '効果',   tags: [{ id: 'effect_haste', label: '速効' }, { id: 'effect_guard', label: '守護' }, { id: 'effect_taunt', label: '挑発' }] }
];

// カードのデータ
//   id     : カードを見分けるための番号。一度付けたら変えないこと。
//            持っているカードやデッキの記録には、この id を使う。
//   number : 図鑑などに表示する順番(小さい順)。いつでも付け替えてよい。
//   name   : カードの名前
//   tags   : 付いているタグの id の一覧(TAG_GROUPS のタグ。複数付けてよい)
//   cost   : コスト(数字)。戦闘で使う。なければ仮のランダム値
//   atk    : ATK(数字)。戦闘で使う。なければ仮のランダム値
//   hit    : ヒット(数字)。なければ1
//   効果   : tags に effect_haste(速効: 召喚酔いを受けない) / effect_guard(守護: アタックラインにいる間、相手はライフにアタックできない) /
//            effect_taunt(挑発: アタックラインにいる間、相手はこのカード以外を攻撃対象にできない) を付ける
//   text   : 能力の文章。絵がないときは、名前の下に文字で表示する
//   image  : 絵のファイル(例: 'images/cards/card_001.png')。できたらここに入れるだけで表示される
//   evolveFrom : エーススペックだけが持つ。進化前ユニットのカードid。デッキに最低1枚そのカードが必要
//   back   : アニマだけが持つ。裏(オリジン)の面の情報(name など)
// 仮のカードです。本物のカードを追加するときは、この一覧を書き換えます。
const TYPE_IDS = TAG_GROUPS.find(g => g.id === 'type').tags.map(t => t.id);
const COLOR_IDS = TAG_GROUPS.find(g => g.id === 'color').tags.map(t => t.id);
const COST_IDS = TAG_GROUPS.find(g => g.id === 'cost').tags.map(t => t.id);
const CARDS = [];
for (let n = 1; n <= 10; n++) {
  CARDS.push({
    id: 'card_' + String(n).padStart(3, '0'),
    number: n,
    name: 'カード' + String(n).padStart(3, '0'),
    tags: [
      TYPE_IDS[n % TYPE_IDS.length],
      COLOR_IDS[n % COLOR_IDS.length],
      'race_' + (((n + 2) % 3) + 1),
      COST_IDS[n % COST_IDS.length],
      ['effect_haste', 'effect_guard', 'effect_taunt'][(n * 2) % 3]
    ]
  });
}
// (仮) エーススペックの進化前ユニット
CARDS.forEach(card => { if (card.tags.includes('type_ace')) card.evolveFrom = 'card_002'; });
// (仮) 回復のカード: card.heal に回復量。発動すると、味方ユニット1体のHPを回復する
[['card_003', 2000, '味方ユニット1体のHPを2000回復する'], ['card_004', 1000, '味方ユニット1体のHPを1000回復する']].forEach(([id, heal, text]) => { const c = CARDS.find(x => x.id === id); if (c) { c.heal = heal; c.text = text; } });
// アニマは表と裏(オリジン)の2つの面を持つ。裏の面の情報は back に持たせる(仮)
CARDS.forEach(card => {
  if (card.tags.includes('type_anima')) {
    card.back = { name: card.name + '(オリジン)' };
  }
});

// 持っているカードの id の一覧(まだ誰も持っていないので空)
// 今後、Firebaseに保存した所持カードを読み込んでここに入れる予定
let ownedCardIds = [];

// カードパックの一覧(第1弾、第2弾…の順に左のボタンに並ぶ)
// 仮のパックです。本物のパックを追加するときは、この一覧を書き換えます。
const PACKS = [];
for (let number = 1; number <= 10; number++) {
  PACKS.push({ number: number });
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

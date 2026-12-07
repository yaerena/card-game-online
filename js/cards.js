// タグの一覧(しぼりこみ画面に、グループごとに並ぶ)
//   グループ: 種類・色・種族・コスト・効果
//   タグの id は一度付けたら変えないこと(カードの tags がこの id を使う)。
//   label は画面に表示する名前で、いつでも変えてよい。
// ここは仮のタグです。本物のタグに書き換えてください。
const TAG_GROUPS = [
  { id: 'type',   label: '種類',   tags: [{ id: 'type_1',   label: '種類1' },   { id: 'type_2',   label: '種類2' },   { id: 'type_3',   label: '種類3' }] },
  { id: 'color',  label: '色',     tags: [{ id: 'color_1',  label: '色1' },     { id: 'color_2',  label: '色2' },     { id: 'color_3',  label: '色3' }] },
  { id: 'race',   label: '種族',   tags: [{ id: 'race_1',   label: '種族1' },   { id: 'race_2',   label: '種族2' },   { id: 'race_3',   label: '種族3' }] },
  { id: 'cost',   label: 'コスト', tags: [{ id: 'cost_1',   label: 'コスト1' }, { id: 'cost_2',   label: 'コスト2' }, { id: 'cost_3',   label: 'コスト3' }] },
  { id: 'effect', label: '効果',   tags: [{ id: 'effect_1', label: '効果1' },   { id: 'effect_2', label: '効果2' },   { id: 'effect_3', label: '効果3' }] }
];

// カードのデータ
//   id     : カードを見分けるための番号。一度付けたら変えないこと。
//            持っているカードやデッキの記録には、この id を使う。
//   number : 図鑑などに表示する順番(小さい順)。いつでも付け替えてよい。
//   name   : カードの名前
//   tags   : 付いているタグの id の一覧(TAG_GROUPS のタグ。複数付けてよい)
// 仮のカードです。本物のカードを追加するときは、この一覧を書き換えます。
const CARDS = [];
for (let n = 1; n <= 10; n++) {
  CARDS.push({
    id: 'card_' + String(n).padStart(3, '0'),
    number: n,
    name: 'カード' + String(n).padStart(3, '0'),
    tags: [
      'type_' + ((n % 3) + 1),
      'color_' + (((n + 1) % 3) + 1),
      'race_' + (((n + 2) % 3) + 1),
      'cost_' + ((n % 3) + 1),
      'effect_' + (((n * 2) % 3) + 1)
    ]
  });
}

// 持っているカードの id の一覧(まだ誰も持っていないので空)
// 今後、Firebaseに保存した所持カードを読み込んでここに入れる予定
let ownedCardIds = [];

// カードパックの一覧(第1弾、第2弾…の順に左のボタンに並ぶ)
// 仮のパックです。本物のパックを追加するときは、この一覧を書き換えます。
const PACKS = [];
for (let number = 1; number <= 10; number++) {
  PACKS.push({ number: number });
}

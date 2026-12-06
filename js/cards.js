// カードのデータ
//   id     : カードを見分けるための番号。一度付けたら変えないこと。
//            持っているカードやデッキの記録には、この id を使う。
//   number : 図鑑などに表示する順番(小さい順)。いつでも付け替えてよい。
//   name   : カードの名前
// 仮のカードです。本物のカードを追加するときは、この一覧を書き換えます。
const CARDS = [];
for (let n = 1; n <= 10; n++) {
  CARDS.push({
    id: 'card_' + String(n).padStart(3, '0'),
    number: n,
    name: 'カード' + String(n).padStart(3, '0')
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

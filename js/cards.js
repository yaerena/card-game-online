// カードのデータ(カード番号の小さい順に図鑑へ表示される)
// 仮のカードです。本物のカードを追加するときは、この一覧を書き換えます。
const CARDS = [];
for (let number = 1; number <= 10; number++) {
  CARDS.push({ number: number, name: 'カード' + String(number).padStart(3, '0') });
}

// 持っているカードの番号の一覧(まだ誰も持っていないので空)
// 今後、Firebaseに保存した所持カードを読み込んでここに入れる予定
let ownedCardNumbers = [];

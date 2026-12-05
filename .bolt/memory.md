# Project memory

## Product intent & audience

- オンライン対戦カードゲーム「天空のクリスタル王国と浮遊島」(ブラウザ版)
- 現状はロビー画面が主体で、対戦・デッキ編成はこれから実装
- 通貨「石(gems)」の概念があり、ショップや対戦報酬での利用を見据えている

## Brand personality & voice

- ファンタジー調(天空・浮遊島・クリスタル王国)の世界観。応答・UI文言は日本語

## Visual design & UX direction

- ロビー右上に石の所持数表示があり、DBと自動同期される
- ルームマッチ用モーダル: ルーム作成 / 合言葉で入室、待機中ルーム一覧をリアルタイム表示
- ルーム作成者には「ルームを解散する」操作を提供

## Decisions, constraints & rationale

- 技術スタック: Firebase (Realtime Database + 匿名認証) でルームマッチ・プレイヤーデータを管理
- 所持石は `players/{userId}/gems` に保存。初回アクセス時に0個で自動登録
- 石の増減は `addGems(n)` 関数 + トランザクションで競合安全に実装。0未満への減算はキャンセル(残高不足防止)
- 合言葉はSHA-256でハッシュ化して保存。同じ合言葉で入室可能
- `firebase.js` 内に未定義だった `$` 関数を追加済み(ルーム一覧表示の修正)
- 構成: `index.html`(ロビー), `html/lobby.html`, `html/room.html`, `js/lobby.js`, `js/firebase.js`

## Open questions & assumptions

- 石の表示更新の実画面での動作確認が未実施
- ショップや対戦報酬と `addGems` をどうつなぐか未確定
- 対戦画面 (`html/room.html`) とデッキ編成の実装方針が未確定
- `html/lobby.html`, `html/room.html`, `js/lobby.js` は未読 — 内容確認が必要
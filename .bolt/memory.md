# Project memory

## Product intent & audience

- オンライン対戦カードゲーム「天空のクリスタル王国と浮遊島」(ブラウザ版)
- 現状はロビー画面が主体で、対戦・デッキ編成はこれから実装
- 通貨「石(gems)」の概念があり、ショップや対戦報酬での利用を見据えている
- ミッション機能を実装済み。初回ミッションとしてデイリーログインボーナス(石500個)を提供

## Brand personality & voice

- ファンタジー調(天空・浮遊島・クリスタル王国)の世界観。応答・UI文言は日本語

## Visual design & UX direction

- ロビー右上に石の所持数表示があり、DBと自動同期される
- ルームマッチ用モーダル: ルーム作成 / 合言葉で入室、待機中ルーム一覧をリアルタイム表示
- ルーム作成者には「ルームを解散する」操作を提供
- ミッション一覧画面はマイページと同じデザインで、ミッションボタンから開き × ボタンで閉じる
- ミッション受取済みの日は「受取済み」表示に切り替える

## Decisions, constraints & rationale

- 技術スタック: Firebase (Realtime Database + 匿名認証) でルームマッチ・プレイヤーデータを管理
- 所持石は `players/{userId}/gems` に保存。初回アクセス時に0個で自動登録
- 石の増減は `addGems(n)` 関数 + トランザクションで競合安全に実装。0未満への減算はキャンセル(残高不足防止)
- 合言葉はSHA-256でハッシュ化して保存。同じ合言葉で入室可能
- ログインボーナス: 受取日をFirebaseに記録し、日付変わで再受取可。端末・ブラウザを変えても二重受取不可(ブラウザ保存は使わない方針)
- `firebase.js` に `$` 関数を追加済み。ログイン完了時に `window.firebaseAuthReady` フラグを立てる実装を導入
- 構成: `index.html`(ロビー), `html/lobby.html`, `html/room.html`, `js/lobby.js`, `js/firebase.js`

## Open questions & assumptions

- ミッション受取の実画面での動作確認が未実施(プレビューで要確認)
- ショップや対戦報酬と `addGems` をどうつなぐか未確定
- 対戦画面 (`html/room.html`) とデッキ編成の実装方針が未確定
- `html/lobby.html`, `html/room.html`, `js/lobby.js` は未読 — 内容確認が必要
# Project memory

## Product intent & audience

- オンライン対戦カードゲーム「天空のクリスタル王国と浮遊島」(Webで遊べる、ブラウザ版)
- コードはGitHubで管理。開発支援(指示通りにコードを書く)が求められている
- 現状はロビー画面が主体で、対戦・デッキ編成はこれから実装

## Brand personality & voice

- ファンタジー調(天空・浮遊島・クリスタル王国)の世界観。応答・UI文言は日本語

## Visual design & UX direction

- ロビー画面(`index.html`): 対戦ボタン、デッキ編成画面、マイページ(プレイヤー名・アイコン編集)
- ルームマッチ用モーダル: ルーム作成 / 合言葉で入室、待機中ルーム一覧をリアルタイム表示
- ルーム作成者には「ルームを解散する」操作を提供

## Decisions, constraints & rationale

- 技術スタック: Firebase (Realtime Database + 匿名認証) でルームマッチを実現
- 合言葉はSHA-256でハッシュ化して保存。同じ合言葉で入室可能
- 既存実装がFirebaseのため継続利用(環境自体はSupabaseも利用可能)
- 構成: `index.html`(ロビー), `html/lobby.html`, `html/room.html`, `js/lobby.js`, `js/firebase.js`

## Open questions & assumptions

- `js/firebase.js` 内で未定義の `$` 関数を使用しており動作未確認
- `html/lobby.html`, `html/room.html`, `js/lobby.js` は未読 — 内容確認が必要
- 対戦画面 (`html/room.html`) とデッキ編成の実装方針が未確定
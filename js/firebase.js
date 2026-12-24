  import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
  import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
  import { getDatabase, ref, set, get, update, remove, onValue, push, runTransaction, onDisconnect, onChildAdded } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";
  import { signInAnonymously, GoogleAuthProvider, linkWithPopup, signInWithPopup, signInWithCredential, signOut, getAdditionalUserInfo } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
  
  const firebaseConfig = {
    apiKey: "AIzaSyCIsv4ovQIbBneCA7iWc9KU_mmgsy-hbf4",
    authDomain: "card-game-online-c1972.firebaseapp.com",
    databaseURL: "https://card-game-online-c1972-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "card-game-online-c1972",
    storageBucket: "card-game-online-c1972.firebasestorage.app",
    messagingSenderId: "598865780925",
    appId: "1:598865780925:web:376165addbd742455597d4"
  };

  const firebaseApp = initializeApp(firebaseConfig);
  let currentUser = null;
  const auth = getAuth(firebaseApp);
  const $ = (id) => document.getElementById(id);

// すでにログイン済み(ゲスト、またはGoogleと連携済み)なら、そのアカウントのまま使う。
// ログインしていないときだけ、新しいゲストアカウントを作る。
// (毎回 signInAnonymously を呼ぶと、Googleと連携したあとのアカウントが、新しいゲストに置き換わってしまうため)
(async () => {
  await auth.authStateReady();
  if (auth.currentUser) return { user: auth.currentUser };
  return signInAnonymously(auth);
})()
  .then(async (result) => {
    currentUser = result.user;
    console.log("ログイン成功:", result.user.uid);
    window.currentUserId = result.user.uid;
    window.addGems = addGems;
    window.firebaseAuthReady = true;

    // プレイヤーごとの所持石を管理
    const gemsRef = ref(database, 'players/' + currentUser.uid + '/gems');

    const playerSnapshot = await get(ref(database, 'players/' + currentUser.uid));
    if (!playerSnapshot.exists()) {
      await set(ref(database, 'players/' + currentUser.uid), {
        name: localStorage.getItem('cardBattlePlayerName') || 'プレイヤー',
        gems: 0,
        createdAt: Date.now()
      });
    }

    // 所持石の変化を画面の表示に反映
    onValue(gemsRef, (snapshot) => {
      const gems = snapshot.val() ?? 0;
      document.querySelectorAll('.gem-count').forEach((el) => {
        el.textContent = gems;
      });
    }, (error) => {
      console.error('所持石の取得エラー:', error);
    });

    // 交換ポイントの変化を画面の表示に反映(未保存なら0pt)
    onValue(ref(database, 'players/' + currentUser.uid + '/exchangePoints'), (snapshot) => {
      const points = snapshot.val() ?? 0;
      document.querySelectorAll('.exchange-point-count').forEach((el) => {
        el.textContent = points;
      });
    }, (error) => {
      console.error('交換ポイントの取得エラー:', error);
    });

  })
  .catch((error) => {
    console.error("ログインエラー:", error);
  });

  const database = getDatabase(firebaseApp);
  // データベース接続確認
console.log("データベース接続準備完了");
  console.log("Firebase接続準備完了");
  
// ===== ルームマッチ =====
// rooms/{id} = { name, passwordHash(なければ null), creatorUid, creatorName, status: 'waiting' | 'playing', createdAt,
//                members/{uid} = { name, at }, slots/{0|1} = { uid, name } }
//   ・入るときは、一覧からルームを選ぶ。あいことば(passwordHash)があるルームは、入力が必要。なければ、誰でも入れる
//   ・バトルの待機枠は2つ。2人が入ると status が 'playing' になる
//   ・ルームを作った人が切断したら、ルームは消える。メンバーが切断したら、そのメンバーと待機枠が消える
const ROOM_MAX_MEMBERS = 8;
window.myUid = () => (currentUser ? currentUser.uid : null);
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}
const roomRef = (id) => ref(database, 'rooms/' + id);
// ルームの一覧(公開で、募集中のものだけ)を見張る。cb(配列) が、変わるたびに呼ばれる。返り値は、見張りをやめる関数
window.roomWatchList = function(cb) {
  return onValue(ref(database, 'rooms'), (snap) => {
    const list = [];
    snap.forEach((r) => {
      const v = r.val();
      if (!v || v.status !== 'waiting' || !v.creatorUid) return;
      list.push({
        id: r.key, creatorName: v.creatorName || 'プレイヤー', hasPassword: !!v.passwordHash,
        count: Object.keys(v.members || {}).length, slots: Object.keys(v.slots || {}).length, at: v.createdAt || 0
      });
    });
    list.sort((a, b) => b.at - a.at);
    cb(list);
  }, (error) => { console.error('ルーム一覧取得エラー:', error); cb(null); });
};
// 1つのルームを見張る。cb(ルーム) が呼ばれる(解散されたら null)。返り値は、見張りをやめる関数
window.roomWatch = function(id, cb) {
  return onValue(roomRef(id), (snap) => cb(snap.exists() ? Object.assign({ id }, snap.val()) : null), (error) => { console.error(error); cb(null); });
};
window.roomCreate = async function({ password }) {
  if (!currentUser) return { ok: false, reason: 'ログイン処理中です。少し待ってください。' };
  try {
    const r = push(ref(database, 'rooms'));
    const me = myName();
    await set(r, {
      name: me + ' のルーム',
      passwordHash: password ? await sha256Hex(password) : null,   // あいことばがなければ、誰でも入れる
      creatorUid: currentUser.uid, creatorName: me,
      status: 'waiting', createdAt: Date.now(),
      members: { [currentUser.uid]: { name: me, at: Date.now() } }
    });
    onDisconnect(r).remove();   // 作った人が切断したら、ルームは消える
    return { ok: true, id: r.key };
  } catch (error) {
    console.error('ルーム作成エラー:', error);
    return { ok: false, reason: 'ルームを作成できませんでした。' };
  }
};
async function roomEnter(id, password) {
  const snap = await get(roomRef(id));
  const v = snap.val();
  if (!v) return { ok: false, reason: 'ルームが見つかりません。' };
  if (v.passwordHash && v.passwordHash !== await sha256Hex(password || '')) return { ok: false, reason: 'あいことばが違います。', wrongPassword: true };
  if (v.status !== 'waiting') return { ok: false, reason: 'このルームは、いま対戦中です。' };
  const members = v.members || {};
  if (!members[currentUser.uid] && Object.keys(members).length >= ROOM_MAX_MEMBERS) return { ok: false, reason: 'このルームは満員です。' };
  const mr = ref(database, 'rooms/' + id + '/members/' + currentUser.uid);
  await set(mr, { name: myName(), at: Date.now() });
  onDisconnect(mr).remove();
  return { ok: true, id };
}
window.roomJoin = async function(id, password) {
  if (!currentUser) return { ok: false, reason: 'ログイン処理中です。少し待ってください。' };
  try { return await roomEnter(id, password); }
  catch (error) { console.error('ルーム入室エラー:', error); return { ok: false, reason: '入室できませんでした。' }; }
};
// 待機枠に入る(先に入った人が優先)。ok / 'taken'(埋まっている)
window.roomTakeSlot = async function(id, index) {
  if (!currentUser || (index !== 0 && index !== 1)) return { ok: false, reason: 'できませんでした。' };
  try {
    const sr = ref(database, 'rooms/' + id + '/slots/' + index);
    const other = (await get(ref(database, 'rooms/' + id + '/slots/' + (1 - index)))).val();
    if (other && other.uid === currentUser.uid) await remove(ref(database, 'rooms/' + id + '/slots/' + (1 - index)));   // 自分が反対の枠にいたら、移る
    let took = false;
    const r = await runTransaction(sr, (cur) => {
      took = false;
      if (cur !== null && cur.uid !== currentUser.uid) return;   // 埋まっている
      took = true;
      return { uid: currentUser.uid, name: myName() };
    });
    if (!r.committed || !took) return { ok: false, reason: 'その枠は、もう埋まっています。' };
    onDisconnect(sr).remove();
    return { ok: true };
  } catch (error) {
    console.error('待機枠エラー:', error);
    return { ok: false, reason: '待機枠に入れませんでした。' };
  }
};
window.roomLeaveSlot = async function(id, index) {
  if (!currentUser) return false;
  try {
    const sr = ref(database, 'rooms/' + id + '/slots/' + index);
    const v = (await get(sr)).val();
    if (v && v.uid === currentUser.uid) await remove(sr);
    return true;
  } catch (error) { console.error(error); return false; }
};
// ルームを出る(作った人が出たら、ルームは解散)
window.roomLeave = async function(id, isHost) {
  if (!currentUser) return false;
  try {
    if (isHost) { await onDisconnect(roomRef(id)).cancel(); await remove(roomRef(id)); return true; }
    for (const i of [0, 1]) await window.roomLeaveSlot(id, i);
    await remove(ref(database, 'rooms/' + id + '/members/' + currentUser.uid));
    return true;
  } catch (error) { console.error('ルーム退出エラー:', error); return false; }
};
// 作った人だけ: 状態を変える('playing' にする / 'waiting' に戻して待機枠を空ける)
window.roomSetStatus = async function(id, status) {
  try {
    if (status === 'waiting') await update(roomRef(id), { status: 'waiting', slots: null, battleId: null });
    else await update(roomRef(id), { status, battleId: status === 'playing' ? Date.now().toString(36) + Math.random().toString(36).slice(2, 6) : null });
    return true;
  } catch (error) { console.error(error); return false; }
};

// ===== 対人バトルの通信 =====
// battles/{roomId}/{battleId}/m/{順番どおりのキー} = { from: uid, d: JSON文字列 }  …… 送った順に、相手へ届く
// battles/{roomId}/{battleId}/gone/{uid} = true  …… つながりが切れた人(onDisconnect で自動で書かれる)
// netOpen(roomId, battleId, onMessage(d), onGone()) → { send(d), close() }。自分が送ったものは onMessage に来ない
window.netOpen = function(roomId, battleId, onMessage, onGone) {
  const base = ref(database, 'battles/' + roomId + '/' + battleId);
  const me = currentUser.uid;
  const goneRef = ref(database, 'battles/' + roomId + '/' + battleId + '/gone/' + me);
  onDisconnect(goneRef).set(true);
  const offMsg = onChildAdded(ref(database, 'battles/' + roomId + '/' + battleId + '/m'), (snap) => {
    const v = snap.val();
    if (!v || v.from === me) return;
    try { onMessage(JSON.parse(v.d)); } catch (error) { console.error('対戦メッセージのエラー:', error); }
  });
  const offGone = onValue(ref(database, 'battles/' + roomId + '/' + battleId + '/gone'), (snap) => {
    const v = snap.val() || {};
    if (Object.keys(v).some(uid => uid !== me)) onGone();
  });
  return {
    send(d) { push(ref(database, 'battles/' + roomId + '/' + battleId + '/m'), { from: me, d: JSON.stringify(d) }).catch(console.error); },
    close() {
      offMsg(); offGone();
      onDisconnect(goneRef).cancel().catch(() => null);
      remove(base).catch(() => null);
    }
  };
};

// ===== 所持石の管理 =====

const getLoginBonusDateRef = () => ref(database, 'players/' + currentUser.uid + '/lastLoginBonusDate');

// ログインボーナスの最終受取日を取得(未受取なら null)
window.getLoginBonusLastDate = async function() {
  if (!currentUser) return null;
  try {
    const snapshot = await get(getLoginBonusDateRef());
    return snapshot.exists() ? snapshot.val() : null;
  } catch (error) {
    console.error('ログインボーナス履歴の取得エラー:', error);
    return null;
  }
};

// ログインボーナスの最終受取日を保存
window.setLoginBonusDate = async function(dateString) {
  if (!currentUser) return;
  try {
    await set(getLoginBonusDateRef(), dateString);
  } catch (error) {
    console.error('ログインボーナス履歴の保存エラー:', error);
  }
};

// ===== デイリーミッション =====
// players/<uid>/dailyMissions = { date: 'YYYY-MM-DD'(日本時間), progress: { play, win, summon, cast, open }, claimed: { play, win, summon, cast, open, bonus } }
// 日付が変わると(日本時間の0時)、自動でゼロからやり直す。ログインの報酬は、これまでどおり lastLoginBonusDate で管理する
const DAILY_GOALS = { play: 1, win: 1, summon: 10, cast: 5, open: 1 };
const DAILY_REWARDS = { play: 100, win: 100, summon: 100, cast: 100, open: 100, bonus: 100 };
const dailyRef = () => ref(database, 'players/' + currentUser.uid + '/dailyMissions');
const dailyFresh = (cur, today) => (cur && cur.date === today) ? { date: today, progress: cur.progress || {}, claimed: cur.claimed || {} } : { date: today, progress: {}, claimed: {} };

// 今日の進み具合と受取状況を返す(取得できなければ null)
window.getDailyMissions = async function() {
  if (!currentUser) return null;
  try {
    const today = todayJst();
    const d = dailyFresh((await get(dailyRef())).val(), today);
    const lastLogin = await get(getLoginBonusDateRef());
    return { date: today, progress: d.progress, claimed: Object.assign({}, d.claimed, { login: lastLogin.exists() && lastLogin.val() === today }) };
  } catch (error) {
    console.error('デイリーミッションの取得エラー:', error);
    return null;
  }
};

// 進み具合を増やす(key: play / win / summon / cast / open)。バトル中に呼ばれるので、失敗しても何もしない
window.addDailyProgress = async function(key, n) {
  if (!currentUser || !(key in DAILY_GOALS)) return;
  const add = Number.isInteger(n) && n > 0 ? n : 1;
  try {
    const today = todayJst();
    await runTransaction(dailyRef(), (cur) => {
      const d = dailyFresh(cur, today);
      d.progress[key] = (d.progress[key] || 0) + add;
      return d;
    });
  } catch (error) {
    console.error('デイリーミッションの記録エラー:', error);
  }
};

// 報酬を受け取る(id: play / win / summon / cast / open / bonus)。戻り値: 'given' | 'already' | 'notyet' | null(失敗)
window.claimDailyMission = async function(id) {
  if (!currentUser || !(id in DAILY_REWARDS)) return null;
  try {
    const today = todayJst();
    const done = (d) => id === 'bonus' ? ['play', 'win', 'summon', 'cast', 'open'].every(k => (d.progress[k] || 0) >= DAILY_GOALS[k]) : (d.progress[id] || 0) >= DAILY_GOALS[id];
    let result = null, committed = false;
    // 最初の1回は、端末に保存の無い状態(cur が null)で呼ばれることがある。ここで「未達成」と決めて中止すると、
    // サーバーの本当の値で判定し直されない。そのため null のときは、何も変えずに返してサーバーの値で再実行させる
    for (let attempt = 0; attempt < 3 && result === null; attempt++) {
      const r = await runTransaction(dailyRef(), (cur) => {
        if (cur === null) return dailyFresh(null, today);   // 判定は、サーバーの値が来てから
        const d = dailyFresh(cur, today);
        if (d.claimed[id]) { result = 'already'; return; }
        if (!done(d)) { result = 'notyet'; return; }
        d.claimed[id] = true;
        result = 'given';
        return d;
      });
      committed = r.committed;
    }
    if (result !== 'given' || !committed) return result;
    if ((await addGems(DAILY_REWARDS[id])) === null) {   // 渡せなかったら、印を戻してやり直せるようにする
      await runTransaction(dailyRef(), (cur) => {
        if (!cur || cur.date !== today) return cur;
        const d = dailyFresh(cur, today);
        delete d.claimed[id];
        return d;
      });
      return null;
    }
    return 'given';
  } catch (error) {
    console.error('デイリーミッションの受取エラー:', error);
    return null;
  }
};

// ===== デッキの管理 =====

const getDeckRef = (deckId) => ref(database, 'players/' + currentUser.uid + '/decks/deck' + deckId);

// チュートリアルを済ませた(または断った)かどうか
window.getTutorialDone = async function() {
  if (!currentUser) return null;
  try { return (await get(ref(database, 'players/' + currentUser.uid + '/tutorialDone'))).val() === true; }
  catch (error) { console.error('チュートリアル状態の取得エラー:', error); return null; }
};
window.setTutorialDone = async function() {
  if (!currentUser) return false;
  try { await set(ref(database, 'players/' + currentUser.uid + '/tutorialDone'), true); return true; }
  catch (error) { console.error('チュートリアル状態の保存エラー:', error); return false; }
};

// チュートリアルのクリア報酬(3,000夢晶石)。最初の1回だけ。'given'(渡した) / 'already'(受け取り済み) / null(失敗)
window.claimTutorialReward = async function() {
  if (!currentUser) return null;
  try {
    let took = false;
    const r = await runTransaction(ref(database, 'players/' + currentUser.uid + '/tutorialRewarded'), (cur) => {
      took = false;
      if (cur === null) { took = true; return true; }
      if (cur === true) return;
      return cur;
    });
    if (!r.committed || !took) return 'already';
    if ((await addGems(3000)) === null) {   // 渡せなかったら、印を戻してやり直せるようにする
      await remove(ref(database, 'players/' + currentUser.uid + '/tutorialRewarded'));
      return null;
    }
    return 'given';
  } catch (error) {
    console.error('チュートリアル報酬エラー:', error);
    return null;
  }
};
// CPU戦に勝ったときの報酬(夢晶石)
// 強さごとに、1日(日本時間)1回まで。'given'(渡した) / 'already'(今日は受け取り済み) / null(失敗)
window.claimCpuReward = async function(level, amount) {
  if (!currentUser || !Number.isInteger(amount) || amount <= 0 || !/^[a-z]+$/.test(level)) return null;
  const r0 = ref(database, 'players/' + currentUser.uid + '/cpuRewards/' + level);
  try {
    const today = todayJst();
    let took = false;
    const r = await runTransaction(r0, (cur) => {
      took = false;
      if (cur === today) return;
      took = true;
      return today;
    });
    if (!r.committed || !took) return 'already';
    if ((await addGems(amount)) === null) {   // 渡せなかったら、印を戻してやり直せるようにする
      await remove(r0);
      return null;
    }
    return 'given';
  } catch (error) {
    console.error('CPU戦の報酬エラー:', error);
    return null;
  }
};
// 今日すでに報酬を受け取った強さの一覧({ easy: true, ... })
window.getCpuRewardsToday = async function() {
  if (!currentUser) return {};
  try {
    const v = (await get(ref(database, 'players/' + currentUser.uid + '/cpuRewards'))).val() || {};
    const today = todayJst(), out = {};
    Object.keys(v).forEach(k => { if (v[k] === today) out[k] = true; });
    return out;
  } catch (error) { console.error(error); return {}; }
};

// ===== エーススペックの設定を読んだ報酬 =====
// players/{uid}/loreClaimed/{カードID} = true …… 受け取り済み。1枚につき1回だけ。'given' / 'already' / null(失敗)
window.getLoreClaimed = async function() {
  if (!currentUser) return {};
  try { return (await get(ref(database, 'players/' + currentUser.uid + '/loreClaimed'))).val() || {}; }
  catch (error) { console.error(error); return {}; }
};
window.claimLoreReward = async function(cardId, amount) {
  if (!currentUser || !Number.isInteger(amount) || amount <= 0 || !/^[a-z0-9_]+$/.test(cardId)) return null;
  const r0 = ref(database, 'players/' + currentUser.uid + '/loreClaimed/' + cardId);
  try {
    let took = false;
    const r = await runTransaction(r0, (cur) => { took = false; if (cur) return; took = true; return true; });
    if (!r.committed || !took) return 'already';
    if ((await addGems(amount)) === null) { await remove(r0); return null; }
    return 'given';
  } catch (error) {
    console.error('設定の報酬エラー:', error);
    return null;
  }
};

// ===== 鍛冶屋 =====
// players/{uid}/smith = { owned:{設備ID:個数}, placed:{スペースID:設備ID} }
window.getSmith = async function() {
  if (!currentUser) return { owned: {}, placed: {} };
  try {
    const v = (await get(ref(database, 'players/' + currentUser.uid + '/smith'))).val() || {};
    return { owned: v.owned || {}, placed: v.placed || {} };
  } catch (error) { console.error(error); return { owned: {}, placed: {} }; }
};
window.saveSmith = async function(smith) {
  if (!currentUser) return false;
  try { await set(ref(database, 'players/' + currentUser.uid + '/smith'), { owned: smith.owned || {}, placed: smith.placed || {} }); return true; }
  catch (error) { console.error(error); return false; }
};

// ===== フレンド =====
// friendIds/{フレンドID} = ユーザーID(検索用)、profiles/{ユーザーID} = { name, friendId }(検索用の公開情報)
// friendRequests/{相手のID}/{申請者のID} = { name, at }、friends/{ユーザーID}/{相手のID} = true
const FRIEND_ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeFriendId() {
  let id = '';
  for (let i = 0; i < 8; i++) id += FRIEND_ID_CHARS[Math.floor(Math.random() * FRIEND_ID_CHARS.length)];
  return id;
}
function todayJst() { return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); }
function myName() { return localStorage.getItem('cardBattlePlayerName') || 'プレイヤー'; }
async function claimFriendId() {
  for (let i = 0; i < 10; i++) {
    const id = makeFriendId();
    let took = false;
    await runTransaction(ref(database, 'friendIds/' + id), (cur) => {
      if (cur) return; // 使用済み
      took = true;
      return currentUser.uid;
    });
    if (took) return id;
  }
  throw new Error('フレンドIDを作れませんでした');
}
// 自分のフレンドIDを返す(なければ作る)。{ friendId, canRegen }
window.ensureFriendId = async function() {
  if (!currentUser) return null;
  try {
    const base = 'players/' + currentUser.uid;
    const snap = await get(ref(database, base));
    const data = snap.val() || {};
    let friendId = data.friendId;
    if (!friendId) {
      friendId = await claimFriendId();
      await update(ref(database, base), { friendId });
    } else {
      // 検索用の登録が欠けていれば直す
      await set(ref(database, 'friendIds/' + friendId), currentUser.uid);
    }
    await set(ref(database, 'profiles/' + currentUser.uid), { name: myName(), friendId });
    return { friendId, canRegen: data.friendIdRegenDate !== todayJst() };
  } catch (error) {
    console.error('フレンドIDの取得エラー:', error);
    return null;
  }
};
// フレンドIDの再生成(1日1回まで)。{ ok, friendId?, reason? }
window.regenerateFriendId = async function() {
  if (!currentUser) return { ok: false, reason: 'ログインしていません。' };
  try {
    const base = 'players/' + currentUser.uid;
    const data = (await get(ref(database, base))).val() || {};
    if (data.friendIdRegenDate === todayJst()) return { ok: false, reason: '再生成は1日1回までです。' };
    const friendId = await claimFriendId();
    await update(ref(database, base), { friendId, friendIdRegenDate: todayJst() });
    await set(ref(database, 'profiles/' + currentUser.uid), { name: myName(), friendId });
    if (data.friendId) await remove(ref(database, 'friendIds/' + data.friendId));
    return { ok: true, friendId };
  } catch (error) {
    console.error('フレンドIDの再生成エラー:', error);
    return { ok: false, reason: '再生成できませんでした。' };
  }
};
window.syncProfileName = async function(name) {
  if (!currentUser) return;
  try { await update(ref(database, 'profiles/' + currentUser.uid), { name }); }
  catch (error) { console.error('プロフィールの更新エラー:', error); }
};
async function getFriendUids() {
  const snap = await get(ref(database, 'friends/' + currentUser.uid));
  return snap.exists() ? Object.keys(snap.val()) : [];
}
async function getProfiles(uids) {
  const list = await Promise.all(uids.map(async (uid) => {
    const v = (await get(ref(database, 'profiles/' + uid))).val();
    return { uid, name: (v && v.name) || 'プレイヤー' };
  }));
  return list;
}
// 検索: フレンドIDは完全一致、名前は部分一致。自分と、すでにフレンドの人は除く。
window.searchPlayers = async function(text) {
  if (!currentUser) return null;
  const q = String(text || '').trim();
  if (!q) return [];
  try {
    const found = new Map();
    const idSnap = await get(ref(database, 'friendIds/' + q.toUpperCase()));
    if (idSnap.exists()) {
      const uid = idSnap.val();
      const p = (await get(ref(database, 'profiles/' + uid))).val();
      found.set(uid, { uid, name: (p && p.name) || 'プレイヤー' });
    }
    const all = (await get(ref(database, 'profiles'))).val() || {};
    const lower = q.toLowerCase();
    Object.keys(all).forEach((uid) => {
      const name = all[uid] && all[uid].name;
      if (typeof name === 'string' && name.toLowerCase().includes(lower)) found.set(uid, { uid, name });
    });
    const friends = new Set(await getFriendUids());
    const rest = [...found.values()].filter((p) => p.uid !== currentUser.uid && !friends.has(p.uid));
    return await Promise.all(rest.map(async (p) => ({
      ...p,
      requested: (await get(ref(database, 'friendRequests/' + p.uid + '/' + currentUser.uid))).exists()
    })));
  } catch (error) {
    console.error('検索エラー:', error);
    return null;
  }
};
window.sendFriendRequest = async function(targetUid) {
  if (!currentUser) return false;
  try {
    await set(ref(database, 'friendRequests/' + targetUid + '/' + currentUser.uid), { name: myName(), at: Date.now() });
    return true;
  } catch (error) {
    console.error('フレンド申請エラー:', error);
    return false;
  }
};
window.getFriendRequests = async function() {
  if (!currentUser) return null;
  try {
    const v = (await get(ref(database, 'friendRequests/' + currentUser.uid))).val() || {};
    return Object.keys(v).map((uid) => ({ uid, name: v[uid].name || 'プレイヤー', at: v[uid].at || 0 }));
  } catch (error) {
    console.error('フレンド申請の取得エラー:', error);
    return null;
  }
};
window.respondFriendRequest = async function(fromUid, accept) {
  if (!currentUser) return false;
  try {
    if (accept) {
      await set(ref(database, 'friends/' + currentUser.uid + '/' + fromUid), true);
      await set(ref(database, 'friends/' + fromUid + '/' + currentUser.uid), true);
    }
    await remove(ref(database, 'friendRequests/' + currentUser.uid + '/' + fromUid));
    return true;
  } catch (error) {
    console.error('フレンド申請の返信エラー:', error);
    return false;
  }
};
window.getFriends = async function() {
  if (!currentUser) return null;
  try { return await getProfiles(await getFriendUids()); }
  catch (error) { console.error('フレンドの取得エラー:', error); return null; }
};

// デイリープレゼント: フレンドへ、100夢晶石つきのメールを送る。同じフレンドには1日1回まで(日本時間)
window.getGiftedToday = async function() {
  if (!currentUser) return null;
  try {
    const v = (await get(ref(database, 'players/' + currentUser.uid + '/dailyGifts'))).val() || {};
    const today = todayJst();
    return Object.keys(v).filter((uid) => v[uid] === today);
  } catch (error) { console.error('デイリープレゼントの取得エラー:', error); return null; }
};
window.sendDailyPresent = async function(friendUid) {
  if (!currentUser) return { ok: false, reason: 'ログインしていません。' };
  try {
    const mark = ref(database, 'players/' + currentUser.uid + '/dailyGifts/' + friendUid);
    if ((await get(mark)).val() === todayJst()) return { ok: false, reason: '今日はもう送りました。' };
    await set(push(ref(database, 'mail/' + friendUid)), {
      from: currentUser.uid, fromName: myName(),
      subject: 'デイリープレゼント', body: 'デイリープレゼントが' + myName() + 'から届きました。',
      gems: 100, at: Date.now(), claimed: false
    });
    await set(mark, todayJst());
    return { ok: true };
  } catch (error) {
    console.error('デイリープレゼントの送信エラー:', error);
    return { ok: false, reason: '送れませんでした。' };
  }
};
// フレンドから削除(お互いの一覧から消す)。自分の側が消えれば成功。相手側はルールで許可されていないと消えないことがある
window.removeFriend = async function(friendUid) {
  if (!currentUser) return false;
  try {
    await remove(ref(database, 'friends/' + currentUser.uid + '/' + friendUid));
  } catch (error) { console.error('フレンド削除エラー:', error); return false; }
  try { await remove(ref(database, 'friends/' + friendUid + '/' + currentUser.uid)); }
  catch (error) { console.error('相手側のフレンド削除エラー(ルール未設定の可能性):', error); }
  return true;
};

// 通知の丸(メール・フレンド申請): 未読のメールの数と、届いているフレンド申請の数を、変わるたびに cb({ mail, requests }) で知らせる
window.watchNotifications = function(cb) {
  if (!currentUser) return;
  const state = { mail: 0, requests: 0 };
  onValue(ref(database, 'mail/' + currentUser.uid), (snap) => {
    const v = snap.val() || {};
    state.mail = Object.keys(v).filter((id) => !v[id].read).length;
    cb({ ...state });
  }, (error) => console.error('メール通知の監視エラー:', error));
  onValue(ref(database, 'friendRequests/' + currentUser.uid), (snap) => {
    state.requests = snap.exists() ? Object.keys(snap.val()).length : 0;
    cb({ ...state });
  }, (error) => console.error('フレンド申請の通知の監視エラー:', error));
};
window.markMailRead = async function(mailId) {
  if (!currentUser) return false;
  try { await set(ref(database, 'mail/' + currentUser.uid + '/' + mailId + '/read'), true); return true; }
  catch (error) { console.error('既読の保存エラー:', error); return false; }
};

// ===== メール =====
// mail/{受け取る人のID}/{メールID} = { from, fromName, subject, body, items:{商品id:個数}, gems, at, claimed }
// 送るとき、添付(バッグの商品・石)は送り主から先に引いておき、失敗したら戻す。受け取り(claimMail)で相手に加える。
async function takeBagItem(itemId, n) {
  let took = false;
  const r = await runTransaction(ref(database, 'players/' + currentUser.uid + '/bag/' + itemId), (cur) => {
    took = false;
    if (cur === null) return cur;
    if (typeof cur !== 'number' || cur < n) return;
    took = true;
    return cur - n > 0 ? cur - n : null;
  });
  return r.committed && took;
}
async function giveBagItem(uid, itemId, n) {
  await runTransaction(ref(database, 'players/' + uid + '/bag/' + itemId), (cur) => (typeof cur === 'number' ? cur : 0) + n);
}
// mail: { to, subject, body, items, gems }。結果 { ok, reason? }
window.sendMail = async function(mail) {
  if (!currentUser) return { ok: false, reason: 'ログインしていません。' };
  const items = {};
  Object.keys(mail.items || {}).forEach((id) => { if (Number.isInteger(mail.items[id]) && mail.items[id] > 0) items[id] = mail.items[id]; });
  const gems = Number.isInteger(mail.gems) && mail.gems > 0 ? mail.gems : 0;
  const taken = [];
  let gemsTaken = false;
  const refund = async () => {
    for (const [id, n] of taken) { try { await giveBagItem(currentUser.uid, id, n); } catch (e) { console.error(e); } }
    if (gemsTaken) { try { await addGems(gems); } catch (e) { console.error(e); } }
  };
  try {
    if (gems) {
      if ((await addGems(-gems)) === null) return { ok: false, reason: '夢晶石が足りません。' };
      gemsTaken = true;
    }
    for (const id of Object.keys(items)) {
      if (!(await takeBagItem(id, items[id]))) { await refund(); return { ok: false, reason: 'バッグの中身が足りません。' }; }
      taken.push([id, items[id]]);
    }
    const body = {
      from: currentUser.uid, fromName: myName(),
      subject: String(mail.subject || '').slice(0, 50), body: String(mail.body || '').slice(0, 1000),
      gems, at: Date.now(), claimed: false
    };
    if (Object.keys(items).length) body.items = items;
    try {
      await set(push(ref(database, 'mail/' + mail.to)), body);
    } catch (e) {
      console.error('メール送信エラー:', e);
      await refund();
      return { ok: false, reason: '送信できませんでした。' };
    }
    return { ok: true };
  } catch (error) {
    console.error('メール送信エラー:', error);
    await refund();
    return { ok: false, reason: '送信できませんでした。' };
  }
};
window.getMails = async function() {
  if (!currentUser) return null;
  try {
    const v = (await get(ref(database, 'mail/' + currentUser.uid))).val() || {};
    return Object.keys(v).map((id) => ({ id, ...v[id], items: v[id].items || {}, gems: v[id].gems || 0 })).sort((a, b) => (b.at || 0) - (a.at || 0));
  } catch (error) {
    console.error('メールの取得エラー:', error);
    return null;
  }
};
// 添付を受け取る。結果 { ok, reason? }
window.claimMail = async function(mailId) {
  if (!currentUser) return { ok: false, reason: 'ログインしていません。' };
  try {
    const mref = ref(database, 'mail/' + currentUser.uid + '/' + mailId);
    let took = false;
    let mail = null;
    const r = await runTransaction(mref, (cur) => {
      took = false;
      if (cur === null) return cur;
      if (cur.claimed) return;
      took = true;
      mail = cur;
      return { ...cur, claimed: true };
    });
    if (!r.committed || !took) return { ok: false, reason: 'すでに受け取っています。' };
    if (mail.gems) await addGems(mail.gems);
    for (const id of Object.keys(mail.items || {})) await giveBagItem(currentUser.uid, id, mail.items[id]);
    return { ok: true };
  } catch (error) {
    console.error('受け取りエラー:', error);
    return { ok: false, reason: '受け取れませんでした。' };
  }
};
window.deleteMail = async function(mailId) {
  if (!currentUser) return false;
  try { await remove(ref(database, 'mail/' + currentUser.uid + '/' + mailId)); return true; }
  catch (error) { console.error('メール削除エラー:', error); return false; }
};

// 編成の一覧 [{ id, name }](未保存なら、デッキ1〜3。取得できないときは null)
// Firebaseの players/{ユーザーID}/deckList に保存。カードの中身は、これとは別に decks/deck{id} にある
window.getDeckList = async function() {
  if (!currentUser) return null;
  const defaults = [1, 2, 3].map((n) => ({ id: String(n), name: 'デッキ' + n }));
  try {
    const snapshot = await get(ref(database, 'players/' + currentUser.uid + '/deckList'));
    if (!snapshot.exists()) return defaults;
    const value = snapshot.val();
    const list = (Array.isArray(value) ? value : Object.values(value))
      .filter((d) => d && d.id !== undefined)
      .map((d) => ({ id: String(d.id), name: typeof d.name === 'string' && d.name ? d.name : 'デッキ' + d.id, sleeve: typeof d.sleeve === 'string' ? d.sleeve : null }));
    return list.length ? list : defaults;
  } catch (error) {
    console.error('編成の一覧の取得エラー:', error);
    return null;
  }
};

// 編成の一覧を保存(成功したら true)
window.saveDeckList = async function(list) {
  if (!currentUser) return false;
  try {
    await set(ref(database, 'players/' + currentUser.uid + '/deckList'), list.map((d) => ({ id: String(d.id), name: d.name, sleeve: d.sleeve || null })));
    return true;
  } catch (error) {
    console.error('編成の一覧の保存エラー:', error);
    return false;
  }
};

// デッキに入れたカードの一覧を取得(未保存なら空配列)
window.getDeck = async function(deckId) {
  if (!currentUser) return [];
  try {
    const snapshot = await get(getDeckRef(deckId));
    return snapshot.exists() ? snapshot.val() : [];
  } catch (error) {
    console.error('デッキの取得エラー:', error);
    return [];
  }
};

// デッキに入れたカードの一覧を保存(成功したら true)
window.saveDeck = async function(deckId, cards) {
  if (!currentUser) return false;
  try {
    await set(getDeckRef(deckId), cards.length > 0 ? cards : null);
    return true;
  } catch (error) {
    console.error('デッキの保存エラー:', error);
    return false;
  }
};

// 対戦で使う「現在の編成」(デッキ番号 '1'〜'3')
// 取得できないとき(ログイン前など)は null、未設定なら '1' を返す
window.getCurrentDeckId = async function() {
  if (!currentUser) return null;
  try {
    const snapshot = await get(ref(database, 'players/' + currentUser.uid + '/currentDeck'));
    return snapshot.exists() ? String(snapshot.val()) : '1';
  } catch (error) {
    console.error('現在の編成の取得エラー:', error);
    return null;
  }
};

// 現在の編成を保存(成功したら true)
window.setCurrentDeckId = async function(deckId) {
  if (!currentUser) return false;
  try {
    await set(ref(database, 'players/' + currentUser.uid + '/currentDeck'), String(deckId));
    return true;
  } catch (error) {
    console.error('現在の編成の保存エラー:', error);
    return false;
  }
};

// 持っているカードの枚数 { カードid: 枚数 }(未保存なら {}、取得できないときは null)
// Firebaseの players/{ユーザーID}/ownedCards に、{カードid: 枚数} の形で入れておく
// (昔の形式の id の配列や {カードid: true} は、1種4枚あるものとして読む)
window.getOwnedCardCounts = async function() {
  if (!currentUser) return null;
  try {
    const snapshot = await get(ref(database, 'players/' + currentUser.uid + '/ownedCards'));
    return normalizeOwnedCards(snapshot.exists() ? snapshot.val() : null);
  } catch (error) {
    console.error('所持カードの取得エラー:', error);
    return null;
  }
};
const LEGACY_COPIES = 4;
function normalizeOwnedCards(value) {
  const counts = {};
  if (Array.isArray(value)) {
    value.forEach((id) => { if (typeof id === 'string') counts[id] = LEGACY_COPIES; });
  } else if (value && typeof value === 'object') {
    Object.keys(value).forEach((id) => {
      const v = value[id];
      if (typeof v === 'number' && v > 0) counts[id] = v;
      else if (v === true) counts[id] = LEGACY_COPIES;
    });
  }
  return counts;
}

// ショップの購入済み商品の id の一覧(取得できないときは null)
window.getPurchasedItemIds = async function() {
  if (!currentUser) return null;
  try {
    const snapshot = await get(ref(database, 'players/' + currentUser.uid + '/purchases'));
    if (!snapshot.exists()) return [];
    const value = snapshot.val();
    return Object.keys(value).filter((id) => value[id]);
  } catch (error) {
    console.error('購入済み商品の取得エラー:', error);
    return null;
  }
};

// ショップで商品を買う。結果は { ok: true } または { ok: false, reason }
//   reason: 'login'(ログイン前) / 'bought'(買い済み) / 'gems'(石が足りない) / 'error'
// once が true の商品は、購入済みの記録を先に取り(二重購入を防ぐ)、石を引いてから、カードを渡す
window.purchaseShopItem = async function(itemId, price, once, count = 1, noBag = false) {   // noBag: スリーブなど、バッグに入れず「購入済み」の記録だけ残す商品   // 買った商品は、バッグに入る
  if (!currentUser) return { ok: false, reason: 'login' };
  const base = 'players/' + currentUser.uid;
  const flagRef = ref(database, base + '/purchases/' + itemId);
  if (!Number.isInteger(count) || count < 1 || (once && count > 1)) return { ok: false, reason: 'error' };
  try {
    if (once) {
      const flag = await runTransaction(flagRef, (current) => (current ? undefined : true));
      if (!flag.committed) return { ok: false, reason: 'bought' };
    }
    const gems = price * count > 0 ? await addGems(-price * count) : 0;   // 0石のときは石を動かさない
    if (gems === null) {
      if (once) await set(flagRef, null);   // 石が足りなかったので、購入済みの記録を戻す
      return { ok: false, reason: 'gems' };
    }
    if (!noBag) await runTransaction(ref(database, base + '/bag/' + itemId), (current) => (typeof current === 'number' ? current : 0) + count);
    return { ok: true };
  } catch (error) {
    console.error('購入エラー:', error);
    return { ok: false, reason: 'error' };
  }
};

// 編成にスリーブをつける/外す(sleeveId が null なら外す)。スリーブは、バッグから1枚ぶん減って、その編成につく。
// 外したり、別のスリーブに替えたりすると、前のスリーブはバッグに戻る。1枚のスリーブで、つけられる編成は1つ
// 結果 { ok, reason? }('none': バッグにそのスリーブがない)
window.setDeckSleeve = async function(deckId, sleeveId) {
  if (!currentUser) return { ok: false, reason: 'login' };
  try {
    const list = await window.getDeckList();
    const deck = list && list.find((d) => d.id === String(deckId));
    if (!deck) return { ok: false, reason: 'error' };
    const old = deck.sleeve || null, next = sleeveId || null;
    if (old === next) return { ok: true };
    if (next && !(await takeBagItem(next, 1))) return { ok: false, reason: 'none' };
    deck.sleeve = next;
    if (!(await window.saveDeckList(list))) {
      if (next) await giveBagItem(currentUser.uid, next, 1);   // 保存できなかったので、バッグに戻す
      return { ok: false, reason: 'error' };
    }
    if (old) await giveBagItem(currentUser.uid, old, 1);
    return { ok: true };
  } catch (error) {
    console.error('スリーブの設定エラー:', error);
    return { ok: false, reason: 'error' };
  }
};

// バッグの中身 { 商品id: 個数 }(取得できないときは null)
window.getBagItems = async function() {
  if (!currentUser) return null;
  try {
    const snapshot = await get(ref(database, 'players/' + currentUser.uid + '/bag'));
    const value = snapshot.exists() ? snapshot.val() : {};
    const items = {};
    Object.keys(value).forEach((id) => { if (typeof value[id] === 'number' && value[id] > 0) items[id] = value[id]; });
    return items;
  } catch (error) {
    console.error('バッグの取得エラー:', error);
    return null;
  }
};

// バッグの商品を1個開けて、中のカードを所持カードに加える。cards: { カードid: 枚数 }
// 結果は { ok: true } または { ok: false, reason }('empty'(もう無い) / 'login' / 'error')
window.openBagItem = async function(itemId, cards, recipe) {   // recipe が true なら、デッキのレシピも残す
  if (!currentUser) return { ok: false, reason: 'login' };
  const base = 'players/' + currentUser.uid;
  try {
    // 最初に手元の記録(まだ空かもしれない)で一度呼ばれ、サーバーの値と違えばもう一度呼ばれる。
    // 手元が空のときに「何もしない」を返すと、そこで終わってしまうので、空のときは空を返して、サーバーの値で呼び直してもらう
    let took = false;
    const taken = await runTransaction(ref(database, base + '/bag/' + itemId), (current) => {
      took = false;
      if (current === null) return current;
      if (typeof current !== 'number' || current < 1) return;
      took = true;
      return current > 1 ? current - 1 : null;
    });
    if (!taken.committed || !took) return { ok: false, reason: 'empty' };
    const ownedRef = ref(database, base + '/ownedCards');
    const snapshot = await get(ownedRef);
    const counts = normalizeOwnedCards(snapshot.exists() ? snapshot.val() : null);
    Object.keys(cards).forEach((id) => { counts[id] = (counts[id] || 0) + cards[id]; });
    await set(ownedRef, counts);
    if (recipe) await set(ref(database, base + '/recipes/' + itemId), true);
    return { ok: true };
  } catch (error) {
    console.error('バッグを開ける処理のエラー:', error);
    return { ok: false, reason: 'error' };
  }
};

// 持っているデッキレシピの商品id一覧(取得できないときは null)
window.getRecipeIds = async function() {
  if (!currentUser) return null;
  try {
    const snapshot = await get(ref(database, 'players/' + currentUser.uid + '/recipes'));
    if (!snapshot.exists()) return [];
    const value = snapshot.val();
    return Object.keys(value).filter((id) => value[id]);
  } catch (error) {
    console.error('レシピの取得エラー:', error);
    return null;
  }
};

// ===== Googleアカウントとの連携 =====

// 連携の状態を返す。ログイン処理中なら null
window.getAccountLinkInfo = function() {
  const user = auth.currentUser;
  if (!user) return null;
  const google = user.providerData.find((info) => info.providerId === 'google.com');
  return { linked: !!google, email: google ? google.email : null };
};

// 【登録】いまのゲストアカウントを、Googleアカウントに結びつける
// (ユーザーIDは変わらないので、石・デッキなどのデータはそのまま使える)
// 結果は { ok: true } または { ok: false, reason: エラーコード }
window.linkGoogleAccount = async function() {
  const user = auth.currentUser;
  if (!user) return { ok: false, reason: 'not-ready' };
  try {
    await linkWithPopup(user, new GoogleAuthProvider());
    return { ok: true };
  } catch (error) {
    console.error('Googleアカウントの登録エラー:', error);
    return { ok: false, reason: error.code || 'unknown' };
  }
};

// 【ログイン】登録済みのGoogleアカウントに切り替える(2段階)
//   1. startGoogleLogin : Googleで認証し、登録済みのアカウントか調べる
//      別のログイン用の入れ物(2つ目のFirebaseアプリ)で行うので、
//      ここまでは、いまのゲストのデータに影響しない
//   2. finishGoogleLogin: 確認のあと、実際にそのアカウントに切り替える(ゲストのデータは使えなくなる)
let loginCheckAuth = null;
let pendingGoogleCredential = null;

window.startGoogleLogin = async function() {
  if (!auth.currentUser) return { ok: false, reason: 'not-ready' };
  try {
    if (!loginCheckAuth) {
      loginCheckAuth = getAuth(initializeApp(firebaseConfig, 'login-check'));
    }
    const result = await signInWithPopup(loginCheckAuth, new GoogleAuthProvider());
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const email = result.user.email;
    const isNewUser = getAdditionalUserInfo(result).isNewUser;
    if (isNewUser) {
      // このGoogleアカウントは登録されていない(いま作られた空のアカウントを消す)
      await result.user.delete().catch((error) => console.error('確認用アカウントの削除エラー:', error));
      await signOut(loginCheckAuth);
      return { ok: false, reason: 'not-registered' };
    }
    await signOut(loginCheckAuth);
    pendingGoogleCredential = credential;
    return { ok: true, email: email };
  } catch (error) {
    console.error('Googleでのログイン確認エラー:', error);
    return { ok: false, reason: error.code || 'unknown' };
  }
};

window.cancelGoogleLogin = function() {
  pendingGoogleCredential = null;
};

window.finishGoogleLogin = async function() {
  if (!pendingGoogleCredential) return { ok: false, reason: 'no-pending' };
  try {
    await signInWithCredential(auth, pendingGoogleCredential);
    pendingGoogleCredential = null;
    return { ok: true };
  } catch (error) {
    console.error('Googleでのログインエラー:', error);
    return { ok: false, reason: error.code || 'unknown' };
  }
};

// 【ログアウト】ログアウトすると、次に開いたときは新しいゲストとして始まる
window.logoutAccount = async function() {
  try {
    await signOut(auth);
    return { ok: true };
  } catch (error) {
    console.error('ログアウトエラー:', error);
    return { ok: false, reason: error.code || 'unknown' };
  }
};

// 石を増減する(買い物・報酬などで使用)
// addGems(100) で100増加、addGems(-50) で50減少
async function addGems(amount) {
  if (!currentUser) {
    console.error('ログイン中のため石を更新できません。');
    return null;
  }
  if (!Number.isInteger(amount) || amount === 0) {
    console.error('石の増減量は0以外の整数で指定してください。');
    return null;
  }

  const gemsRef = ref(database, 'players/' + currentUser.uid + '/gems');
  try {
    const result = await runTransaction(gemsRef, (current) => {
      const value = (typeof current === 'number') ? current : 0;
      const next = value + amount;
      if (next < 0) return; // 所持数が0未満にならないようにする
      return next;
    });
    if (result.committed) {
      return result.snapshot.val();
    }
    console.error('石が不足しているため更新をキャンセルしました。');
    return null;
  } catch (error) {
    console.error('石の更新エラー:', error);
    return null;
  }
};

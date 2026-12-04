  import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
  import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
  import { getDatabase, ref, set, get, update, remove, onValue, push } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";
  import { signInAnonymously } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
  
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

signInAnonymously(auth)
  .then((result) => {
    currentUser = result.user;
    console.log("ログイン成功:", result.user.uid);
   
onValue(ref(database, 'rooms'), (snapshot) => {
  const roomList = $('roomList');
  roomList.replaceChildren();

  if (!snapshot.exists()) {
    roomList.textContent = '現在、募集中のルームはありません。';
    return;
  }

  const displayedCreators = new Set();

snapshot.forEach((roomSnapshot) => {
    const room = roomSnapshot.val();

    if (room.status !== 'waiting') return;

    if (displayedCreators.has(room.creatorUid)) return;
    displayedCreators.add(room.creatorUid);

    const item = document.createElement('div');
    item.style.padding = '12px';
    item.style.margin = '8px 0';
    item.style.border = '1px solid #8bbce8';
    item.style.borderRadius = '8px';
    item.style.color = 'white';

    const name = document.createElement('p');
    name.textContent = (room.creatorName || 'プレイヤー') + ' のルーム';

    const status = document.createElement('p');
    status.textContent = '対戦相手募集中';

    item.append(name, status);
    roomList.appendChild(item);
  });
}, (error) => {
  console.error('ルーム一覧取得エラー:', error);
});

  })
  .catch((error) => {
    console.error("ログインエラー:", error);
  });

  const database = getDatabase(firebaseApp);
  // データベース接続確認
console.log("データベース接続準備完了");
  console.log("Firebase接続準備完了");
  
$('createRoom').addEventListener('click', async () => {
  const password = $('roomPassword').value.trim();
  const message = $('roomMessage');

  if (!currentUser) {
    message.textContent = 'ログイン処理中です。少し待ってください。';
    return;
  }

  if (!password) {
    message.textContent = '合言葉を入力してください。';
    return;
  }

  try {
    const passwordHash = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(password)
    );

    const hashArray = Array.from(new Uint8Array(passwordHash));
    const hashedPassword = hashArray
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    const roomRef = push(ref(database, 'rooms'));

    await set(roomRef, {
      passwordHash: hashedPassword,
      creatorUid: currentUser.uid,
      creatorName: localStorage.getItem('cardBattlePlayerName') || 'プレイヤー',
      status: 'waiting',
      createdAt: Date.now()
    });

currentRoomId = roomRef.key;
$('roomList').hidden = true;
$('roomWaiting').hidden = false;
$('waitingRoomId').textContent = 'ルームID：' + currentRoomId;
message.textContent = 'ルームを作成しました！';
  } catch (error) {
    console.error('ルーム作成エラー:', error);
    message.textContent = 'ルーム作成に失敗しました。';
  }
});
  
$('joinRoom').addEventListener('click', async () => {
  const password = $('roomPassword').value.trim();
  const message = $('roomMessage');

  if (!currentUser) {
    message.textContent = 'ログイン処理中です。少し待ってください。';
    return;
  }

  if (!password) {
    message.textContent = '合言葉を入力してください。';
    return;
  }

  try {
    const passwordHash = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(password)
    );

    const hashArray = Array.from(new Uint8Array(passwordHash));
    const hashedPassword = hashArray
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    const roomsSnapshot = await get(ref(database, 'rooms'));
    let matchedRoom = null;

    roomsSnapshot.forEach((roomSnapshot) => {
      const room = roomSnapshot.val();

      if (
        room.passwordHash === hashedPassword &&
        room.status === 'waiting'
      ) {
        matchedRoom = {
          id: roomSnapshot.key,
          data: room
        };
      }
    });

    if (!matchedRoom) {
      message.textContent = '合言葉が違うか、参加できるルームがありません。';
      return;
    }


currentRoomId = matchedRoom.id;
$('roomList').hidden = true;
$('roomWaiting').hidden = false;
$('waitingRoomId').textContent = 'ルームID：' + currentRoomId;
message.textContent = 'ルームを見つけました！';


  } catch (error) {
    console.error('ルーム入室エラー:', error);
    message.textContent = 'ルームの検索に失敗しました。';
  }
});

let currentRoomId = null;

$('leaveRoom').addEventListener('click', async () => {
  if (!currentRoomId) return;

  if (!confirm('このルームを解散しますか？')) return;

  try {
    await remove(ref(database, 'rooms/' + currentRoomId));

    currentRoomId = null;
    $('roomWaiting').hidden = true;
    $('roomList').hidden = false;
    $('roomMessage').textContent = 'ルームを解散しました。';


} catch (error) {
    console.error('ルーム削除エラー:', error);
    $('roomMessage').textContent =
      'ルームの解散に失敗しました：' + error.message;
}
});

const $ = (id) => document.getElementById(id);
const mainMenu = $('mainMenu');
const battleMenu = $('battleMenu');
let selectedAvatar = localStorage.getItem('cardBattleAvatar') || '♙';

function renderProfile() {
  const name = localStorage.getItem('cardBattlePlayerName') || 'プレイヤー';
  $('playerName').textContent = name;
  $('headerAvatar').textContent = selectedAvatar;
  $('previewName').textContent = name;
  $('previewAvatar').textContent = selectedAvatar;
}
function selectAvatar(avatar) {
  selectedAvatar = avatar;
  $('previewAvatar').textContent = avatar;
  document.querySelectorAll('.avatar-option').forEach(button => {
    button.classList.toggle('selected', button.dataset.avatar === avatar);
  });
}
function openMyPage() {
  $('editPlayerName').value = localStorage.getItem('cardBattlePlayerName') || '';
  $('myPageMessage').textContent = '';
  renderProfile();
  selectAvatar(selectedAvatar);
  $('myPage').classList.remove('hidden');
}
function closeMyPage() { $('myPage').classList.add('hidden'); }

renderProfile();
$('openMyPage').addEventListener('click', openMyPage);
$('closeMyPage').addEventListener('click', closeMyPage);
$('cancelMyPage').addEventListener('click', closeMyPage);
$('saveMyPage').addEventListener('click', () => {
  const name = $('editPlayerName').value.trim();
  if (!name) {
    $('myPageMessage').textContent = 'プレイヤー名を入力してください。';
    $('editPlayerName').focus();
    return;
  }
  localStorage.setItem('cardBattlePlayerName', name);
  localStorage.setItem('cardBattleAvatar', selectedAvatar);
  renderProfile();
  closeMyPage();
  $('welcome').textContent = 'プロフィールを更新しました。';
});
document.querySelectorAll('.avatar-option').forEach(button => {
  button.addEventListener('click', () => selectAvatar(button.dataset.avatar));
});
document.getElementById('battleButton').addEventListener('click', () => {
  mainMenu.classList.add('hidden');
  battleMenu.classList.remove('hidden');
});
document.getElementById('backButton').addEventListener('click', () => {
  battleMenu.classList.add('hidden');
  mainMenu.classList.remove('hidden');
});

// ===== ミッション(ログインボーナス) =====

const LOGIN_BONUS_GEMS = 500;

function todayString() {
  const now = new Date();
  return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
}

async function checkLoginBonus() {
  const claimButton = $('claimLoginBonus');
  const message = $('missionMessage');
  if (!window.firebaseAuthReady || !window.currentUserId) {
    message.textContent = 'ログイン処理中です。少し待ってください。';
    claimButton.disabled = true;
    return;
  }
  const lastClaimed = await window.getLoginBonusLastDate() || '';
  if (lastClaimed === todayString()) {
    claimButton.disabled = true;
    claimButton.textContent = '受取済み';
    message.textContent = '今日のログインボーナスは受取済みです。';
  } else {
    claimButton.disabled = false;
    claimButton.textContent = '受取';
    message.textContent = '';
  }
}

$('claimLoginBonus').addEventListener('click', async () => {
  const claimButton = $('claimLoginBonus');
  const message = $('missionMessage');

  if (!window.firebaseAuthReady || !window.currentUserId) {
    message.textContent = 'ログイン処理中です。少し待ってください。';
    return;
  }

  claimButton.disabled = true;
  const lastClaimed = await window.getLoginBonusLastDate() || '';
  if (lastClaimed === todayString()) {
    message.textContent = '本日は既に受け取っています。';
    claimButton.textContent = '受取済み';
    return;
  }

  const newGems = await window.addGems(LOGIN_BONUS_GEMS);
  if (newGems === null) {
    message.textContent = '受け取りに失敗しました。もう一度お試しください。';
    claimButton.disabled = false;
    return;
  }

  await window.setLoginBonusDate(todayString());
  claimButton.textContent = '受取済み';
  message.textContent = '石を' + LOGIN_BONUS_GEMS + '個受け取りました！';
});

document.querySelectorAll('[data-placeholder]').forEach(button => {
  button.addEventListener('click', () => {
    if (button.dataset.placeholder === 'ルームマッチ') {
      $('roomModal').hidden = false;
      $('roomPassword').value = '';
      $('roomPassword').focus();
    } else if (button.dataset.placeholder === 'ミッション') {
      $('missionScreen').classList.remove('hidden');
      checkLoginBonus();
    } else {
      $('welcome').textContent = button.dataset.placeholder + '画面はこれから実装します。';
    }
  });
});

$('closeMission').addEventListener('click', () => {
  $('missionScreen').classList.add('hidden');
});

$('closeRoom').addEventListener('click', () => {
  $('roomModal').hidden = true;
});

document.querySelector('[data-placeholder="編成"]').addEventListener('click', () => {
  $('mainMenu').classList.add('hidden');
  $('deckScreen').classList.remove('hidden');
});

$('backToLobby').addEventListener('click', () => {
  $('deckScreen').classList.add('hidden');
  $('mainMenu').classList.remove('hidden');
});

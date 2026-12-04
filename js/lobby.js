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

document.querySelectorAll('[data-placeholder]').forEach(button => {
  button.addEventListener('click', () => {
    if (button.dataset.placeholder === 'ルームマッチ') {
      $('roomModal').hidden = false;
      $('roomPassword').value = '';
      $('roomPassword').focus();
    } else {
      $('welcome').textContent = button.dataset.placeholder + '画面はこれから実装します。';
    }
  });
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

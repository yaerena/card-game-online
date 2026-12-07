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
  updateAccountLinkView();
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
    } else if (button.dataset.placeholder === '図鑑') {
      openZukan();
    } else if (button.dataset.placeholder === 'ショップ') {
      openShop();
    } else if (button.dataset.placeholder === '現在の編成') {
      openCurrentDeck();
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

// ===== デッキ編集画面 =====
let editingDeckId = null;
let editingDeckCards = []; // デッキに入れたカード(カード実装後に使用)
let editingDeckLoaded = false; // 保存済みのデッキを読み込めたか

// 所持カード一覧を、検索欄の文字に合わせて表示する(カード実装後に中身を追加)
function renderCardList() {
  const keyword = $('cardSearch').value.trim();
  void keyword;
}

document.querySelectorAll('.deck-edit-btn').forEach(button => {
  button.addEventListener('click', async () => {
    const deckId = button.dataset.deckId;
    const saveButton = $('saveDeckAndBack');
    editingDeckId = deckId;
    editingDeckCards = [];
    editingDeckLoaded = false;
    $('cardSearch').value = '';
    $('deckEditMessage').textContent = '';
    // 保存済みのデッキを読み込むまでは保存できない(空で上書きしないため)
    saveButton.textContent = '保存して戻る';
    saveButton.disabled = true;
    // 画面は先に開き、保存済みのデッキはあとから読み込む
    $('deckEditScreen').classList.remove('hidden');
    renderCardList();
    try {
      const saved = await window.getDeck(deckId);
      if (editingDeckId !== deckId) return;
      editingDeckCards = saved;
      editingDeckLoaded = true;
      saveButton.disabled = false;
      renderCardList();
    } catch (error) {
      console.error('デッキの読み込みに失敗しました:', error);
      if (editingDeckId !== deckId) return;
      $('deckEditMessage').textContent = 'デッキの読み込みに失敗しました。保存はできません。';
      saveButton.textContent = '保存せず戻る';
      saveButton.disabled = false;
    }
  });
});

$('cardSearch').addEventListener('input', renderCardList);

$('openCardFilter').addEventListener('click', () => openTagFilter('deck'));

['closeCardFilter', 'applyCardFilter'].forEach(id => {
  $(id).addEventListener('click', () => {
    $('cardFilterModal').classList.add('hidden');
  });
});

$('saveDeckAndBack').addEventListener('click', async () => {
  const button = $('saveDeckAndBack');
  if (!editingDeckLoaded) {
    // 読み込みに失敗している間は保存せず、そのまま戻る
    $('deckEditScreen').classList.add('hidden');
    return;
  }
  button.disabled = true;
  const saved = await window.saveDeck(editingDeckId, editingDeckCards);
  button.disabled = false;
  if (!saved) {
    $('deckEditMessage').textContent = '保存に失敗しました。もう一度お試しください。';
    return;
  }
  $('deckEditScreen').classList.add('hidden');
});

// ===== 図鑑画面 =====
const UNKNOWN_NAME = '？？？';

// 持っているカードか(持っているカードの記録は、表示順の number ではなく id で見る)
function isCardOwned(card) {
  return ownedCardIds.includes(card.id);
}

// 画面に表示するカードの名前(持っていないカードは「？？？」)
function getDisplayName(card) {
  return isCardOwned(card) ? card.name : UNKNOWN_NAME;
}

// カード番号の早い順に、検索欄の文字に合うカードを表示する
function renderZukan() {
  const keyword = $('zukanSearch').value.trim();
  const list = $('zukanList');
  list.textContent = '';
  CARDS.slice()
    .sort((a, b) => a.number - b.number)
    .filter(card => keyword === '' || getDisplayName(card).includes(keyword))
    .filter(card => cardMatchesTags(card, tagFilters.zukan))
    .forEach(card => {
      const owned = isCardOwned(card);
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'zukan-item';
      const face = document.createElement('div');
      face.className = 'card-face ' + (owned ? 'owned' : 'unowned');
      if (owned) face.textContent = card.number;
      const name = document.createElement('div');
      name.className = 'zukan-name';
      name.textContent = getDisplayName(card);
      item.append(face, name);
      item.addEventListener('click', () => openCardZoom(card));
      list.appendChild(item);
    });
}

function openZukan() {
  $('zukanSearch').value = '';
  renderZukan();
  $('zukanScreen').classList.remove('hidden');
}

function openCardZoom(card) {
  const owned = isCardOwned(card);
  const zoomCard = $('zoomCard');
  zoomCard.className = 'zoom-card ' + (owned ? 'owned' : 'unowned');
  zoomCard.textContent = owned ? card.number : '';
  $('zoomName').textContent = getDisplayName(card);
  $('cardZoom').classList.remove('hidden');
}

function closeCardZoom() {
  $('cardZoom').classList.add('hidden');
}

$('zukanSearch').addEventListener('input', renderZukan);
$('openZukanFilter').addEventListener('click', () => openTagFilter('zukan'));
$('closeZukan').addEventListener('click', () => {
  $('zukanScreen').classList.add('hidden');
});
// 拡大されたカード以外の場所を押すと図鑑に戻る
$('cardZoom').addEventListener('click', (event) => {
  if (!event.target.closest('.zoom-card')) closeCardZoom();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('cardZoom').classList.contains('hidden')) closeCardZoom();
});

// ===== ショップ画面 =====
// 選んだボタンだけを濃い色(active)にして、対応するページを表示する
function selectShopTab(tab) {
  document.querySelectorAll('.shop-tab').forEach(button => {
    const selected = button.dataset.shopTab === tab;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-selected', selected);
  });
  ['shop', 'pack', 'exchange'].forEach(name => {
    $('shopPage-' + name).classList.toggle('hidden', name !== tab);
  });
}

function selectShopCategory(category) {
  document.querySelectorAll('.shop-category').forEach(button => {
    button.classList.toggle('active', button.dataset.shopCategory === category);
  });
  ['general', 'anima', 'icon', 'sleeve'].forEach(name => {
    $('shopItems-' + name).classList.toggle('hidden', name !== category);
  });
}

function openShop() {
  selectShopTab('shop');
  selectShopCategory('general');
  $('shopScreen').classList.remove('hidden');
}

document.querySelectorAll('.shop-tab').forEach(button => {
  button.addEventListener('click', () => selectShopTab(button.dataset.shopTab));
});
document.querySelectorAll('.shop-category').forEach(button => {
  button.addEventListener('click', () => selectShopCategory(button.dataset.shopCategory));
});
$('closeShop').addEventListener('click', () => {
  $('shopScreen').classList.add('hidden');
});

// カードパックの一覧(左のボタン)を表示し、選んだものだけ枠を金色にする
function renderPackList() {
  const list = $('packList');
  list.textContent = '';
  PACKS.forEach(pack => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pack-button';
    button.setAttribute('aria-label', '第' + pack.number + '弾');
    button.addEventListener('click', () => {
      list.querySelectorAll('.pack-button').forEach(b => b.classList.toggle('active', b === button));
    });
    list.appendChild(button);
  });
}
renderPackList();

// カード交換のページ: 検索欄の文字に合うカードを表示する(カードの交換を実装するときに中身を追加)
function renderExchangeList() {
  const keyword = $('exchangeSearch').value.trim();
  void keyword;
}
$('exchangeSearch').addEventListener('input', renderExchangeList);
$('openExchangeFilter').addEventListener('click', () => openTagFilter('exchange'));

// ===== 現在の編成(対戦で使うデッキを3つから選ぶ) =====
let selectedCurrentDeckId = null;

function showCurrentDeck(deckId) {
  selectedCurrentDeckId = deckId;
  document.querySelectorAll('.current-deck-option').forEach(button => {
    const selected = button.dataset.deckId === deckId;
    button.classList.toggle('selected', selected);
    button.querySelector('.current-deck-status').textContent = selected ? '使用中' : '';
  });
}

async function openCurrentDeck() {
  const message = $('currentDeckMessage');
  message.textContent = '';
  showCurrentDeck(null);
  $('currentDeckModal').classList.remove('hidden');
  const saved = await window.getCurrentDeckId();
  if (saved === null) {
    message.textContent = 'ログイン処理中です。少し待ってから、もう一度開いてください。';
    return;
  }
  showCurrentDeck(saved);
}

document.querySelectorAll('.current-deck-option').forEach(button => {
  button.addEventListener('click', async () => {
    const message = $('currentDeckMessage');
    const deckId = button.dataset.deckId;
    if (deckId === selectedCurrentDeckId) return;
    const before = selectedCurrentDeckId;
    showCurrentDeck(deckId);
    message.textContent = '';
    const saved = await window.setCurrentDeckId(deckId);
    if (!saved) {
      showCurrentDeck(before);
      message.textContent = '保存に失敗しました。もう一度お試しください。';
    }
  });
});

$('closeCurrentDeck').addEventListener('click', () => {
  $('currentDeckModal').classList.add('hidden');
});

// ===== タグでのしぼりこみ =====
// 画面ごとに、選んでいるタグ(id)を覚えておく
const tagFilters = { zukan: new Set(), deck: new Set(), exchange: new Set() };
let tagFilterTarget = null; // しぼりこみ画面を開いた元の画面

// 選んだタグに合うカードか
//   選んだタグをすべて持っているカードだけを出す(AND。同じグループの中でも同じ)
//   タグを選んでいるときは、持っていないカード(名前が？？？)は出さない(タグの内容が分からないように)
function cardMatchesTags(card, selected) {
  if (selected.size === 0) return true;
  if (!isCardOwned(card)) return false;
  return [...selected].every(tagId => card.tags.includes(tagId));
}

const tagFilterRenderers = {
  zukan: () => renderZukan(),
  deck: () => renderCardList(),
  exchange: () => renderExchangeList()
};
const tagFilterButtons = { zukan: 'openZukanFilter', deck: 'openCardFilter', exchange: 'openExchangeFilter' };

// 選び直したら、元の画面の一覧を作り直し、三本線のボタンの色も更新する
function onTagFilterChanged() {
  tagFilterRenderers[tagFilterTarget]();
  $(tagFilterButtons[tagFilterTarget]).classList.toggle('active', tagFilters[tagFilterTarget].size > 0);
  renderTagFilterBody();
}

function renderTagFilterBody() {
  const selected = tagFilters[tagFilterTarget];
  const body = $('cardFilterBody');
  body.textContent = '';
  TAG_GROUPS.forEach(group => {
    const section = document.createElement('div');
    section.className = 'tag-group';
    const label = document.createElement('div');
    label.className = 'tag-group-label';
    label.textContent = group.label;
    const chips = document.createElement('div');
    chips.className = 'tag-chips';
    group.tags.forEach(tag => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'tag-chip' + (selected.has(tag.id) ? ' selected' : '');
      chip.textContent = tag.label;
      chip.addEventListener('click', () => {
        if (selected.has(tag.id)) selected.delete(tag.id); else selected.add(tag.id);
        onTagFilterChanged();
      });
      chips.appendChild(chip);
    });
    section.append(label, chips);
    body.appendChild(section);
  });
}

function openTagFilter(target) {
  tagFilterTarget = target;
  renderTagFilterBody();
  $('cardFilterModal').classList.remove('hidden');
}

$('resetCardFilter').addEventListener('click', () => {
  tagFilters[tagFilterTarget].clear();
  onTagFilterChanged();
});

// ===== Googleアカウントとの連携(マイページ) =====
const LINK_ERROR_MESSAGES = {
  'auth/credential-already-in-use': 'このGoogleアカウントは、すでに別のデータと連携されています。',
  'auth/email-already-in-use': 'このGoogleアカウントは、すでに別のデータと連携されています。',
  'auth/popup-closed-by-user': '連携を中止しました。',
  'auth/cancelled-popup-request': '連携を中止しました。',
  'auth/popup-blocked': 'ポップアップがブロックされました。ブラウザの設定で許可してから、もう一度お試しください。',
  'auth/operation-not-allowed': 'Googleでのログインが、まだ有効になっていません(Firebaseの設定が必要です)。',
  'auth/unauthorized-domain': 'このサイトのドメインが、Firebaseの承認済みドメインに登録されていません。',
  'not-ready': 'ログイン処理中です。少し待ってから、もう一度お試しください。'
};

// 連携の状態に合わせて、マイページの表示を更新する
function updateAccountLinkView() {
  const info = window.getAccountLinkInfo ? window.getAccountLinkInfo() : null;
  const button = $('linkGoogleAccount');
  const status = $('accountLinkStatus');
  if (!info) {
    status.textContent = 'ログイン処理中です…';
    button.classList.remove('hidden');
    button.disabled = true;
    return;
  }
  if (info.linked) {
    status.textContent = 'Googleアカウントと連携済み' + (info.email ? '(' + info.email + ')' : '');
    button.classList.add('hidden');
    $('accountLinkHelp').classList.add('hidden');
    return;
  }
  status.textContent = 'ゲストアカウント(未連携)';
  button.classList.remove('hidden');
  button.disabled = false;
  $('accountLinkHelp').classList.remove('hidden');
}

$('linkGoogleAccount').addEventListener('click', async () => {
  const button = $('linkGoogleAccount');
  const message = $('accountLinkMessage');
  message.textContent = '';
  message.classList.remove('success');
  button.disabled = true;
  const result = await window.linkGoogleAccount();
  if (result.ok || result.reason === 'auth/provider-already-linked') {
    updateAccountLinkView();
    message.classList.add('success');
    message.textContent = 'Googleアカウントと連携しました。';
    return;
  }
  button.disabled = false;
  message.textContent = LINK_ERROR_MESSAGES[result.reason] || '連携に失敗しました。もう一度お試しください。';
});
